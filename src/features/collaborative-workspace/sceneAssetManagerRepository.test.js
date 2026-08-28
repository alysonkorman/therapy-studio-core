import { afterEach, describe, expect, it } from "vitest";

import { createTherapyStudioDatabase } from "../../lib/data/database";
import { IDBKeyRange, indexedDB } from "../../test/indexedDb";
import { createSceneAssetManagerRepository } from "./sceneAssetManagerRepository";

const databases = [];

function createRepository() {
  const database = createTherapyStudioDatabase({
    name: `scene-assets-${crypto.randomUUID()}`,
    indexedDB,
    IDBKeyRange,
  });
  databases.push(database);
  return createSceneAssetManagerRepository({
    database,
    createId: () => "asset-one",
    now: () => "2026-08-27T00:00:00.000Z",
  });
}

afterEach(async () => {
  await Promise.all(
    databases.splice(0).map(async (database) => {
      database.close();
      await database.delete();
    })
  );
});

describe("sceneAssetManagerRepository", () => {
  it("keeps curated IDs stable while storing editable metadata separately", async () => {
    const repository = createRepository();
    const initial = await repository.browse({ query: "dog", limit: 1 });
    const asset = initial.assets[0];
    await repository.saveMetadata(asset, {
      displayName: "My therapy dog",
      favorite: true,
      tags: ["calm", "animal"],
    });
    const updated = await repository.browse({ query: "therapy dog", limit: 4 });
    expect(updated.assets[0]).toMatchObject({
      id: asset.id,
      label: "My therapy dog",
      favorite: true,
      origin: "built-in",
      tags: ["calm", "animal"],
    });
  });

  it("imports and archives a user asset without treating it as a curated file", async () => {
    const repository = createRepository();
    const [asset] = await repository.importFiles([
      new File(["<svg xmlns='http://www.w3.org/2000/svg'/>"], "star.svg", {
        type: "image/svg+xml",
      }),
    ]);
    expect(asset).toMatchObject({ id: "scene-user-asset-one", origin: "user" });
    await repository.saveMetadata(asset, { archived: true, background: true });
    expect((await repository.browse()).assets.some(({ id }) => id === asset.id)).toBe(
      false
    );
    const archived = await repository.browse({ archived: true, query: "star" });
    expect(archived.assets[0]).toMatchObject({ id: asset.id, background: true });
  });
});
