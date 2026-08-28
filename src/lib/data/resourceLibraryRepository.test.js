import { IDBKeyRange, indexedDB } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";

import { createTherapyStudioDatabase } from "./database";
import { createResourceLibraryRepository } from "./resourceLibraryRepository";

const databases = [];
function setup() {
  const database = createTherapyStudioDatabase({
    name: `resources-${crypto.randomUUID()}`,
    indexedDB,
    IDBKeyRange,
  });
  databases.push(database);
  return createResourceLibraryRepository({ database, icons: () => [] });
}
afterEach(async () => {
  await Promise.all(
    databases.splice(0).map(async (database) => {
      database.close();
      await database.delete();
    })
  );
});

describe("Resource Library taxonomy", () => {
  it("adds the 14 Broad classifications as top-level categories without replacing taxonomy", async () => {
    const library = setup();
    await library.saveTaxonomy({ kind: "tag", name: "calming" });

    const first = await library.ensureBroadClassifications();
    const second = await library.ensureBroadClassifications();
    const broad = second.filter(({ kind }) => kind === "category");

    expect(broad).toHaveLength(14);
    expect(broad.map(({ name }) => name)).toEqual([
      "Person",
      "Animal",
      "Object",
      "Place",
      "Food",
      "Plant",
      "Vehicle",
      "Clothing",
      "Body",
      "Symbol",
      "Shape",
      "Nature",
      "Text",
      "Abstract",
    ]);
    expect(broad.every(({ parentId }) => parentId === null)).toBe(true);
    expect(first.filter(({ kind }) => kind === "tag")).toHaveLength(1);
  });

  it("seeds the approved second-level hierarchy and resolves subfolders to their Broad parent", async () => {
    const library = setup();
    const taxonomy = await library.ensureBroadClassifications();
    const person = taxonomy.find(
      ({ kind, name }) => kind === "category" && name === "Person"
    );
    const baby = taxonomy.find(
      ({ kind, name }) => kind === "subcategory" && name === "Baby"
    );
    expect(taxonomy.filter(({ kind }) => kind === "subcategory")).toHaveLength(191);
    expect(baby.parentId).toBe(person.id);

    const [resource] = await library.importFiles([
      new File(["x"], "portrait.svg", { type: "image/svg+xml" }),
    ]);
    await library.saveMetadata(resource, {
      categoryId: "Animal",
      subcategoryId: "Baby",
      tags: ["portrait", "young"],
    });
    let organized = (await library.browse()).items[0];
    expect(organized).toMatchObject({
      categoryId: "Person",
      subcategoryId: "Baby",
      tags: ["portrait", "young"],
    });

    await library.saveMetadata(organized, {
      categoryId: "Place",
      subcategoryId: "Sports & Recreation",
    });
    organized = (await library.browse()).items[0];
    expect(organized).toMatchObject({
      categoryId: "Place",
      subcategoryId: "Sports & Recreation",
      tags: ["portrait", "young"],
    });

    await library.saveMetadata(organized, {
      categoryId: "Abstract",
      subcategoryId: null,
    });
    expect((await library.browse()).items[0]).toMatchObject({
      categoryId: "Abstract",
      subcategoryId: null,
      tags: ["portrait", "young"],
    });
  });

  it("exports and authoritatively restores organization metadata in an isolated database", async () => {
    const database = createTherapyStudioDatabase({
      name: `resources-${crypto.randomUUID()}`,
      indexedDB,
      IDBKeyRange,
    });
    databases.push(database);
    const icons = () => [
      { id: "curated-one", label: "One", path: "/one.svg" },
      { id: "curated-two", label: "Two", path: "/two.svg" },
    ];
    const library = createResourceLibraryRepository({ database, icons });
    const curated = (await library.browse()).items;
    await library.saveMetadata(curated[0], { tags: ["kept"], favorite: true });
    const imported = (
      await library.importFiles([
        new File(["local bytes"], "local.svg", { type: "image/svg+xml" }),
      ])
    )[0];
    await library.saveMetadata(imported, { categoryId: "Animals", tags: ["pet"] });
    await library.saveTaxonomy({ kind: "category", name: "Animals" });
    await library.saveTaxonomy({
      kind: "tag-set",
      name: "Pets",
      tags: ["pet", "animal"],
    });

    const backup = await library.createOrganizationBackup();
    expect(backup.portability.importedAssetFileBytesIncluded).toBe(false);
    expect(backup.curatedMetadata).toHaveLength(1);
    expect(backup.taxonomy.some(({ kind }) => kind === "tag-set")).toBe(true);

    await library.saveMetadata(curated[1], { tags: ["stale"], notes: "remove me" });
    await library.saveMetadata(curated[0], { tags: ["changed"] });
    await library.saveTaxonomy({ kind: "style", name: "Stale style" });
    const preview = await library.previewOrganizationRestore(backup);
    expect(preview.clearedCuratedOverrideIds).toEqual(["curated-two"]);
    expect(preview.savedTagSetCount).toBe(1);

    await library.applyOrganizationRestore(backup);
    const restored = await library.browse();
    expect(restored.items.find(({ id }) => id === "curated-one")).toMatchObject({
      tags: ["kept"],
      favorite: true,
    });
    expect(restored.items.find(({ id }) => id === "curated-two")).toMatchObject({
      tags: [],
      notes: "",
    });
    expect(
      await database.table("resourceLibraryItems").get("curated-two")
    ).toBeUndefined();
    expect(await database.table("resourceLibraryFiles").get(imported.id)).toBeTruthy();
    expect((await library.listTaxonomy()).map(({ name }) => name).sort()).toEqual([
      "Animals",
      "Pets",
    ]);
  });

  it("matches curated restore records only to existing curated-* IDs", async () => {
    const database = createTherapyStudioDatabase({
      name: `resources-${crypto.randomUUID()}`,
      indexedDB,
      IDBKeyRange,
    });
    databases.push(database);
    const library = createResourceLibraryRepository({
      database,
      icons: () => [{ id: "curated-existing", label: "Existing" }],
    });
    const backup = {
      format: "therapy-studio-resource-library-organization",
      version: 1,
      curatedMetadata: [
        { id: "curated-existing", tags: ["restored"] },
        { id: "curated-missing", tags: ["ignored"] },
      ],
      importedMetadata: [{ id: "resource-user-missing", tags: ["no bytes"] }],
      taxonomy: [],
    };

    const preview = await library.previewOrganizationRestore(backup);
    expect(preview.matchedCurated.map(({ id }) => id)).toEqual(["curated-existing"]);
    expect(preview.unmatchedCurated.map(({ id }) => id)).toEqual(["curated-missing"]);
    expect(preview.missingImported.map(({ id }) => id)).toEqual([
      "resource-user-missing",
    ]);
    await library.applyOrganizationRestore(backup);
    expect(
      await database.table("resourceLibraryItems").get("curated-missing")
    ).toBeUndefined();
    expect(
      await database.table("resourceLibraryItems").get("resource-user-missing")
    ).toBeUndefined();
  });

  it("loads curated assets when an older metadata override omits tags and roles", async () => {
    const database = createTherapyStudioDatabase({
      name: `resources-${crypto.randomUUID()}`,
      indexedDB,
      IDBKeyRange,
    });
    databases.push(database);
    const icon = { id: "curated-existing", label: "Existing icon" };
    const library = createResourceLibraryRepository({ database, icons: () => [icon] });
    await database.open();
    await database.table("resourceLibraryItems").put({
      id: icon.id,
      origin: "built-in",
    });

    const result = await library.browse();

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: icon.id,
      displayName: "Existing icon",
      tags: [],
      roles: ["icon"],
    });
    expect(await database.table("resourceLibraryItems").get(icon.id)).toEqual({
      id: icon.id,
      origin: "built-in",
    });
  });

  it("renames category assignments and archives only unassigned taxonomy", async () => {
    const library = setup();
    const resource = (
      await library.importFiles([new File(["x"], "dog.svg", { type: "image/svg+xml" })])
    )[0];
    const category = await library.saveTaxonomy({ kind: "category", name: "Animals" });
    await library.saveMetadata(resource, { categoryId: "Animals" });
    await library.saveTaxonomy({ ...category, name: "Pets" });
    expect((await library.browse({ categoryId: "Pets" })).total).toBe(1);
    await expect(library.deleteTaxonomy(category.id)).rejects.toThrow(/still assigned/i);
  });

  it("stores editable tag sets and applies their tags to many resources", async () => {
    const library = setup();
    const resources = await library.importFiles([
      new File(["x"], "one.svg", { type: "image/svg+xml" }),
      new File(["x"], "two.svg", { type: "image/svg+xml" }),
    ]);
    const tagSet = await library.saveTaxonomy({
      kind: "tag-set",
      name: "Dog",
      tags: ["animal", "dog"],
    });
    await library.saveMetadata(resources[0], { tags: ["keep"] });
    await library.applyTagSet(resources, tagSet);
    expect((await library.browse({ tag: "dog" })).total).toBe(2);
    expect((await library.browse({ tag: "keep" })).total).toBe(1);
    const edited = await library.saveTaxonomy({
      ...tagSet,
      name: "Dog companions",
      tags: ["animal", "dog", "pet"],
    });
    expect(edited.tags).toEqual(["animal", "dog", "pet"]);
    await library.deleteTaxonomy(tagSet.id, { archive: false });
    expect((await library.listTaxonomy()).map((item) => item.id)).not.toContain(
      tagSet.id
    );
  });

  it("requires safe reassignment or removal before archiving assigned vocabulary", async () => {
    const library = setup();
    const [resource] = await library.importFiles([
      new File(["x"], "one.svg", { type: "image/svg+xml" }),
    ]);
    const category = await library.saveTaxonomy({ kind: "category", name: "Animals" });
    await library.saveMetadata(resource, { categoryId: "Animals" });
    await expect(library.deleteTaxonomy(category.id)).rejects.toThrow(/still assigned/i);
    await library.reassignTaxonomy(category.id, "Pets");
    expect((await library.browse({ categoryId: "Pets" })).total).toBe(1);
    expect(
      (await library.listTaxonomy()).find((item) => item.id === category.id).archived
    ).toBe(true);

    const tag = await library.saveTaxonomy({ kind: "tag", name: "remove-me" });
    const refreshed = (await library.browse({ categoryId: "Pets" })).items[0];
    await library.saveMetadata(refreshed, { tags: ["keep", "remove-me"] });
    await library.removeTaxonomyAssignments(tag.id);
    const updated = (await library.browse({ categoryId: "Pets" })).items[0];
    expect(updated.tags).toEqual(["keep"]);
  });

  it("renames role assignments without changing unrelated roles", async () => {
    const library = setup();
    const [resource] = await library.importFiles([
      new File(["x"], "one.svg", { type: "image/svg+xml" }),
    ]);
    await library.saveMetadata(resource, { roles: ["icon", "therapist"] });
    const role = await library.saveTaxonomy({ kind: "role", name: "therapist" });
    await library.saveTaxonomy({ ...role, name: "clinician" });
    expect((await library.browse()).items[0].roles).toEqual(["icon", "clinician"]);
  });

  it("applies only approved backup-review tags without changing resource identity or metadata", async () => {
    const library = setup();
    const [resource] = await library.importFiles([
      new File(["x"], "park.svg", { type: "image/svg+xml" }),
    ]);
    await library.saveMetadata(resource, {
      categoryId: "Places",
      favorite: true,
      notes: "Keep this note",
      roles: ["icon", "background"],
      style: "curated",
      tags: ["outdoor"],
    });
    const current = (await library.browse()).items[0];
    await library.applyTagSpacesBackupReview([
      {
        id: current.id,
        status: "matched",
        selected: true,
        proposedTags: ["places", "outdoor"],
      },
      {
        id: current.id,
        status: "matched",
        selected: false,
        proposedTags: ["excluded"],
      },
      { id: current.id, status: "unmatched", selected: true, proposedTags: ["nope"] },
      { id: current.id, status: "ambiguous", selected: true, proposedTags: ["nope"] },
    ]);
    const updated = (await library.browse()).items[0];
    expect(updated).toMatchObject({
      id: current.id,
      categoryId: "Places",
      favorite: true,
      notes: "Keep this note",
      roles: ["icon", "background"],
      style: "curated",
      tags: ["outdoor", "places"],
    });
    expect(updated.tags).not.toContain("excluded");
    expect(updated.tags).not.toContain("nope");
  });

  it("merges and removes only requested bulk tags and roles", async () => {
    const library = setup();
    const [resource] = await library.importFiles([
      new File(["x"], "one.svg", { type: "image/svg+xml" }),
    ]);
    await library.saveMetadata(resource, {
      tags: ["keep", "remove"],
      roles: ["icon", "background"],
    });
    const { items } = await library.browse();
    await library.bulkEdit(items, {
      addTags: ["new"],
      removeTags: ["remove"],
      addRoles: ["image"],
      removeRoles: ["background"],
      categoryId: "Animals",
      subcategoryId: "Pets",
      style: "cute",
      favorite: true,
      archived: true,
    });
    const archived = await library.browse({ archived: true });
    expect(archived.items[0]).toMatchObject({
      tags: ["keep", "new"],
      roles: ["icon", "image"],
      categoryId: "Animals",
      subcategoryId: "Pets",
      style: "cute",
      favorite: true,
    });
  });

  it("combines MIME, metadata, search, and lifecycle filters", async () => {
    const library = setup();
    const resources = await library.importFiles([
      new File(["png"], "dog.png", { type: "image/png" }),
      new File(["jpg"], "dog.jpg", { type: "image/jpeg" }),
      new File(["pdf"], "plan.pdf", { type: "application/pdf" }),
    ]);
    await library.saveMetadata(resources[0], {
      tags: ["dog"],
      roles: ["image"],
      categoryId: "Animals",
      style: "cute",
      favorite: true,
    });
    await library.saveMetadata(resources[1], {
      tags: [],
      roles: ["image"],
      categoryId: "uncategorized",
      archived: true,
    });
    expect(
      (
        await library.browse({
          query: "dog",
          mimeType: "image/png",
          tag: "dog",
          role: "image",
          categoryId: "Animals",
          style: "cute",
          favorite: true,
        })
      ).total
    ).toBe(1);
    expect((await library.browse({ mimeType: "image/jpg", archived: true })).total).toBe(
      1
    );
    expect(
      (await library.browse({ untagged: true, archived: true })).items.map(
        (item) => item.filename
      )
    ).toContain("dog.jpg");
    expect(
      (await library.browse({ uncategorized: true, archived: true })).items.map(
        (item) => item.filename
      )
    ).toContain("dog.jpg");
  });

  it("paginates filtered organization results without changing metadata", async () => {
    const library = setup();
    const resources = await library.importFiles([
      new File(["1"], "one.svg", { type: "image/svg+xml" }),
      new File(["2"], "two.svg", { type: "image/svg+xml" }),
      new File(["3"], "three.svg", { type: "image/svg+xml" }),
    ]);
    await library.saveMetadata(resources[0], {
      categoryId: "Person",
      subcategoryId: "Adult",
      tags: ["keep"],
    });
    await library.saveMetadata(resources[1], { categoryId: "Animal" });

    const firstPage = await library.browse({ limit: 1, offset: 0 });
    const secondPage = await library.browse({ limit: 1, offset: 1 });
    expect(firstPage.total).toBe(3);
    expect(secondPage.total).toBe(3);
    expect(secondPage.items[0].id).not.toBe(firstPage.items[0].id);
    expect((await library.browse({ organizationStatus: "organized" })).total).toBe(2);
    expect(
      (await library.browse({ organizationStatus: "needs-organization" })).total
    ).toBe(1);
    expect(
      (await library.browse()).items.find(({ id }) => id === resources[0].id)
    ).toMatchObject({ tags: ["keep"], subcategoryId: "Adult" });
  });
});
