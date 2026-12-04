import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export function createCollectionStore(dataFile) {
  let pendingWrites = Promise.resolve();

  async function readCollections() {
    try {
      const contents = await readFile(dataFile, "utf8");
      const collections = JSON.parse(contents);
      if (!Array.isArray(collections)) {
        throw new Error("Collection data must contain a JSON array.");
      }
      return collections;
    } catch (error) {
      if (error.code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }

  async function saveCollections(collections) {
    await mkdir(path.dirname(dataFile), { recursive: true });
    const temporaryFile = `${dataFile}.${randomUUID()}.tmp`;
    await writeFile(temporaryFile, `${JSON.stringify(collections, null, 2)}\n`, "utf8");
    await rename(temporaryFile, dataFile);
  }

  return {
    async getAll() {
      await pendingWrites;
      return readCollections();
    },

    update(mutator) {
      const update = pendingWrites.then(async () => {
        const collections = await readCollections();
        const result = await mutator(collections);
        await saveCollections(collections);
        return result;
      });

      // Reset the queue after a failure; the returned update still rejects for its caller.
      pendingWrites = update.catch(() => {});
      return update;
    },
  };
}
