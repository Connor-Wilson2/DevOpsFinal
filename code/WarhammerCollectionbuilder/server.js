import { createServer as createHttpServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCollectionStore } from "./src/collection-store.js";

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const publicDirectory = path.join(projectDirectory, "public");
const defaultDataFile = path.join(projectDirectory, "data", "collections.json");
const maximumRequestSize = 1024 * 1024;
const staticFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
]);

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
}

function validateText(value, fieldName) {
  if (typeof value !== "string" || value.trim() === "") {
    throw httpError(400, `${fieldName} must not be blank.`);
  }
  return value.trim();
}

function validateInteger(value, fieldName, minimum) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw httpError(400, `${fieldName} must be a whole number of at least ${minimum}.`);
  }
  return value;
}

function validateListInput(body) {
  return {
    title: validateText(body.title, "Title"),
    faction: validateText(body.faction, "Faction"),
    subFaction: validateText(body.subFaction, "Subfaction"),
  };
}

function validateUnitInput(body) {
  if (!Array.isArray(body.wargearOptions)) {
    throw httpError(400, "Wargear options must be a list.");
  }

  return {
    name: validateText(body.name, "Unit name"),
    unitType: validateText(body.unitType, "Unit type"),
    pointValue: validateInteger(body.pointValue, "Point value", 0),
    modelCount: validateInteger(body.modelCount, "Model count", 1),
    wargearOptions: body.wargearOptions.map((option) => validateText(option, "Wargear option")),
  };
}

async function readRequestBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maximumRequestSize) {
      throw httpError(413, "Request body is too large.");
    }
    chunks.push(chunk);
  }

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw httpError(400, "Request body must be a JSON object.");
    }
    return body;
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw httpError(400, "Request body must contain valid JSON.");
  }
}

function dateToday() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

async function serveStaticFile(request, response, pathname) {
  if (request.method !== "GET" || !staticFiles.has(pathname)) {
    return false;
  }

  const [fileName, contentType] = staticFiles.get(pathname);
  const contents = await readFile(path.join(publicDirectory, fileName));
  response.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  });
  response.end(contents);
  return true;
}

async function handleApiRequest(request, response, pathname, store) {
  if (pathname === "/api/lists" && request.method === "GET") {
    sendJson(response, 200, await store.getAll());
    return;
  }

  if (pathname === "/api/lists" && request.method === "POST") {
    const body = await readRequestBody(request);
    const details = validateListInput(body);
    const list = {
      id: randomUUID(),
      ...details,
      dateCreated: dateToday(),
      units: [],
    };
    await store.update((collections) => collections.push(list));
    sendJson(response, 201, list);
    return;
  }

  const unitRoute = pathname.match(/^\/api\/lists\/([^/]+)\/units(?:\/([^/]+))?$/);
  if (unitRoute) {
    const [, listId, unitId] = unitRoute;
    if (request.method === "POST" && !unitId) {
      const body = await readRequestBody(request);
      const details = validateUnitInput(body);
      const updatedList = await store.update((collections) => {
        const list = collections.find((entry) => entry.id === listId);
        if (!list) {
          throw httpError(404, "Faction list not found.");
        }
        const unit = { id: randomUUID(), ...details };
        list.units.push(unit);
        return list;
      });
      sendJson(response, 201, updatedList);
      return;
    }

    if (request.method === "DELETE" && unitId) {
      const updatedList = await store.update((collections) => {
        const list = collections.find((entry) => entry.id === listId);
        if (!list) {
          throw httpError(404, "Faction list not found.");
        }
        const unitIndex = list.units.findIndex((unit) => unit.id === unitId);
        if (unitIndex < 0) {
          throw httpError(404, "Unit not found.");
        }
        list.units.splice(unitIndex, 1);
        return list;
      });
      sendJson(response, 200, updatedList);
      return;
    }
  }

  const listRoute = pathname.match(/^\/api\/lists\/([^/]+)$/);
  if (listRoute && request.method === "DELETE") {
    const [, listId] = listRoute;
    await store.update((collections) => {
      const listIndex = collections.findIndex((entry) => entry.id === listId);
      if (listIndex < 0) {
        throw httpError(404, "Faction list not found.");
      }
      collections.splice(listIndex, 1);
    });
    response.writeHead(204, { "Cache-Control": "no-store" });
    response.end();
    return;
  }

  throw httpError(404, "Route not found.");
}

export function createServer({ dataFile = defaultDataFile } = {}) {
  const store = createCollectionStore(dataFile);
  return createHttpServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (await serveStaticFile(request, response, pathname)) {
        return;
      }
      await handleApiRequest(request, response, pathname, store);
    } catch (error) {
      if (!response.headersSent) {
        const statusCode = error.statusCode || 500;
        if (statusCode >= 500) {
          console.error("Request failed:", error);
        }
        sendJson(response, statusCode, {
          error: statusCode === 500 ? "An unexpected server error occurred." : error.message,
        });
      } else {
        response.destroy(error);
      }
    }
  });
}

function startServer() {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a whole number between 1 and 65535.");
  }

  const host = process.env.HOST || "127.0.0.1";
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`Warhammer Collection Manager is running at http://localhost:${port}`);
  });
  server.on("error", (error) => {
    console.error("Unable to start the server:", error);
    process.exitCode = 1;
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer();
}
