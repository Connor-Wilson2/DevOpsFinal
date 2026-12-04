import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createServer } from "../code/WarhammerCollectionbuilder/server.js";

async function startTestServer(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "collection-manager-"));
  const dataFile = path.join(directory, "collections.json");
  const server = createServer({ dataFile });

  await listen(server);

  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await rm(directory, { recursive: true, force: true });
  });

  return {
    dataFile,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function sendJson(baseUrl, route, method, body) {
  return fetch(`${baseUrl}${route}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("serves the app and persists faction lists and unit changes", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  const pageHtml = await page.text();
  assert.match(pageHtml, /Your army lists/);
  assert.match(pageHtml, /<select id="faction-select" name="faction" required>/);
  assert.match(pageHtml, /<option value="Chaos">Chaos<\/option>/);
  assert.match(pageHtml, /<option value="Aliens">Aliens<\/option>/);
  assert.match(pageHtml, /<select id="subfaction-select" name="subFaction" required disabled>/);
  assert.match(pageHtml, /<select name="unitType" required>/);
  assert.match(pageHtml, /<option value="Battleline Troop">Battleline Troop<\/option>/);
  assert.match(pageHtml, /<option value="Monster">Monster<\/option>/);
  assert.match(pageHtml, /<option value="Transport">Transport<\/option>/);
  assert.match(pageHtml, /<option value="__other__">Other<\/option>/);
  assert.match(pageHtml, /<input name="customUnitType" type="text" maxlength="100" autocomplete="off" disabled>/);
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");

  const invalidList = await sendJson(baseUrl, "/api/lists", "POST", {
    title: " ",
    faction: "Space Marines",
    subFaction: "Ultramarines",
  });
  assert.equal(invalidList.status, 400);

  const createList = await sendJson(baseUrl, "/api/lists", "POST", {
    title: "Strike Force",
    faction: "Space Marines",
    subFaction: "Ultramarines",
  });
  assert.equal(createList.status, 201);
  const list = await createList.json();
  assert.equal(list.title, "Strike Force");
  assert.deepEqual(list.units, []);
  assert.match(list.dateCreated, /^\d{4}-\d{2}-\d{2}$/);

  const invalidUnit = await sendJson(baseUrl, `/api/lists/${list.id}/units`, "POST", {
    name: "Intercessors",
    unitType: "Battleline",
    pointValue: -1,
    modelCount: 5,
    wargearOptions: [],
  });
  assert.equal(invalidUnit.status, 400);

  const addUnit = await sendJson(baseUrl, `/api/lists/${list.id}/units`, "POST", {
    name: "Intercessors",
    unitType: "Battleline",
    pointValue: 100,
    modelCount: 5,
    wargearOptions: ["Boltgun", "Grenade"],
  });
  assert.equal(addUnit.status, 201);
  const listWithUnit = await addUnit.json();
  assert.equal(listWithUnit.units.length, 1);

  const storedLists = await fetch(`${baseUrl}/api/lists`).then((response) => response.json());
  assert.equal(storedLists[0].units[0].wargearOptions[1], "Grenade");
  assert.deepEqual(JSON.parse(await readFile(dataFile, "utf8")), storedLists);

  const restartedServer = createServer({ dataFile });
  await listen(restartedServer);
  t.after(() => close(restartedServer));
  const restoredLists = await fetch(
    `http://127.0.0.1:${restartedServer.address().port}/api/lists`,
  ).then((response) => response.json());
  assert.deepEqual(restoredLists, storedLists);

  const deleteUnit = await fetch(
    `${baseUrl}/api/lists/${list.id}/units/${listWithUnit.units[0].id}`,
    { method: "DELETE" },
  );
  assert.equal(deleteUnit.status, 200);
  assert.deepEqual((await deleteUnit.json()).units, []);

  const deleteList = await fetch(`${baseUrl}/api/lists/${list.id}`, { method: "DELETE" });
  assert.equal(deleteList.status, 204);
  assert.deepEqual(await fetch(`${baseUrl}/api/lists`).then((response) => response.json()), []);
});

test("serializes concurrent list creation without losing data", async (t) => {
  const { baseUrl } = await startTestServer(t);
  const createList = (title) => sendJson(baseUrl, "/api/lists", "POST", {
    title,
    faction: "Tyranids",
    subFaction: "Hive Fleet Leviathan",
  });

  const responses = await Promise.all([
    createList("Vanguard"),
    createList("Swarm"),
    createList("Synapse"),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [201, 201, 201]);

  const lists = await fetch(`${baseUrl}/api/lists`).then((response) => response.json());
  assert.deepEqual(new Set(lists.map((list) => list.title)), new Set(["Vanguard", "Swarm", "Synapse"]));
});
