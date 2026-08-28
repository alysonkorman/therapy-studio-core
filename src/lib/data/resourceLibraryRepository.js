import { nanoid } from "nanoid";

import { getIconManifest, loadIconAsset } from "../../services/icons";
import { getTherapyStudioDatabase } from "./database";

export const RESOURCE_LIBRARY_MIME_TYPES = Object.freeze([
  "image/svg+xml",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
]);

const USER_PREFIX = "resource-user-";
const BACKUP_FORMAT = "therapy-studio-resource-library-organization";
const BACKUP_VERSION = 1;
export const RESOURCE_LIBRARY_BROAD_CLASSIFICATIONS = Object.freeze([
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
export const RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY = Object.freeze({
  Person: [
    "Baby",
    "Child",
    "Teen",
    "Adult",
    "Older Adult",
    "Family",
    "Couple",
    "Group",
    "Professional / Worker",
    "Fantasy / Character",
  ],
  Animal: [
    "Pet / Domestic",
    "Farm Animal",
    "Wild Animal",
    "Bird",
    "Reptile & Amphibian",
    "Fish & Sea Life",
    "Insect & Bug",
    "Dinosaur / Prehistoric",
    "Fantasy Creature",
  ],
  Object: [
    "Household",
    "Furniture",
    "Kitchen & Dining",
    "Bathroom & Hygiene",
    "School & Office",
    "Toys & Games",
    "Sports & Recreation",
    "Electronics & Technology",
    "Tools & Hardware",
    "Medical & Health",
    "Cleaning",
    "Containers & Storage",
    "Money & Shopping",
    "Music & Instruments",
    "Outdoor & Garden",
    "Safety & Emergency",
  ],
  Place: [
    "Home",
    "School",
    "Medical & Healthcare",
    "Store & Shopping",
    "Restaurant & Food Service",
    "Park & Playground",
    "Sports & Recreation",
    "Transportation",
    "Community & Public",
    "Work & Office",
    "Farm & Rural",
    "Nature & Outdoors",
    "Beach & Water",
    "City & Street",
    "Fantasy & Imaginary",
  ],
  Food: [
    "Fruit",
    "Vegetables",
    "Meat & Protein",
    "Dairy & Eggs",
    "Grains & Bread",
    "Snacks & Sweets",
    "Meals & Prepared Food",
    "Fast Food",
    "Drinks",
    "Breakfast",
    "Condiments & Sauces",
    "Baking & Desserts",
    "Ingredients",
    "Baby & Kids Food",
  ],
  Plant: [
    "Tree",
    "Flower",
    "Shrub & Bush",
    "Grass",
    "Crop & Farm Plant",
    "Herb",
    "Houseplant",
    "Cactus & Succulent",
    "Vine",
    "Fern",
    "Mushroom & Fungi",
    "Leaf & Foliage",
  ],
  Vehicle: [
    "Car",
    "Truck",
    "Bus",
    "Motorcycle & Scooter",
    "Bicycle",
    "Train & Rail",
    "Plane & Aircraft",
    "Boat & Watercraft",
    "Construction Vehicle",
    "Farm Vehicle",
    "Emergency Vehicle",
    "Service & Utility Vehicle",
    "Recreational Vehicle",
    "Spacecraft",
  ],
  Clothing: [
    "Tops",
    "Bottoms",
    "Dresses & One-Pieces",
    "Outerwear",
    "Underwear & Sleepwear",
    "Shoes & Footwear",
    "Hats & Headwear",
    "Jewelry",
    "Bags & Backpacks",
    "Glasses & Eyewear",
    "Accessories",
    "Uniforms & Workwear",
    "Costumes & Dress-Up",
    "Sportswear",
  ],
  Body: [
    "Head & Face",
    "Hair",
    "Eyes",
    "Ears",
    "Nose",
    "Mouth & Teeth",
    "Hands & Fingers",
    "Arms",
    "Legs",
    "Feet & Toes",
    "Torso",
    "Bones & Skeleton",
    "Organs",
    "Brain & Nervous System",
    "Heart & Circulatory",
    "Lungs & Respiratory",
    "Digestive System",
    "Reproductive Anatomy",
  ],
  Symbol: [
    "Hearts & Love",
    "Arrows & Direction",
    "Checkmarks & Approval",
    "X Marks & Rejection",
    "Warning & Alert",
    "Information & Help",
    "Communication",
    "Location & Navigation",
    "Time & Calendar",
    "Money & Currency",
    "Math & Numbers",
    "Medical & Health",
    "Accessibility",
    "Safety & Security",
    "Technology & Interface",
    "Social & People",
    "Religion & Spirituality",
    "Flags & Markers",
  ],
  Shape: [
    "Circle & Oval",
    "Square & Rectangle",
    "Triangle",
    "Star",
    "Polygon",
    "Heart Shape",
    "Lines & Curves",
    "Arrows",
    "Borders & Frames",
    "Banners & Ribbons",
    "Labels & Badges",
    "Speech & Thought Bubbles",
    "Decorative Shapes",
    "Organic & Irregular Shapes",
  ],
  Nature: [
    "Mountains & Hills",
    "Rocks & Stones",
    "Water & Bodies of Water",
    "Clouds & Sky",
    "Weather",
    "Sun",
    "Moon",
    "Stars & Space",
    "Fire & Flames",
    "Snow & Ice",
    "Land & Terrain",
    "Natural Landscapes",
    "Natural Materials",
  ],
  Text: [
    "Letters & Alphabet",
    "Numbers & Digits",
    "Words & Phrases",
    "Labels",
    "Speech Bubbles",
    "Thought Bubbles",
    "Signs",
    "Educational Text",
    "Decorative Lettering",
    "Punctuation & Special Characters",
  ],
  Abstract: [
    "Patterns",
    "Textures",
    "Scribbles & Doodles",
    "Blobs & Organic Forms",
    "Geometric Patterns",
    "Decorative Elements",
    "Flourishes & Ornaments",
    "Bursts & Rays",
    "Gradients & Color Effects",
    "Background Elements",
    "Motion & Action Effects",
    "Dividers & Accents",
    "Abstract Symbols",
    "Nonliteral / Conceptual",
  ],
});

function taxonomySlug(value) {
  return value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
const ORGANIZATION_FIELDS = Object.freeze([
  "displayName",
  "categoryId",
  "subcategoryId",
  "tags",
  "roles",
  "style",
  "favorite",
  "archived",
  "notes",
]);

function organizationMetadata(item) {
  return Object.fromEntries(
    ORGANIZATION_FIELDS.filter((field) => Object.hasOwn(item, field)).map((field) => [
      field,
      structuredClone(item[field]),
    ])
  );
}

export function validateResourceLibraryOrganizationBackup(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("This file is not a Resource Library organization backup.");
  if (value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION)
    throw new Error("This backup format or version is not supported.");
  if (!Array.isArray(value.curatedMetadata) || !Array.isArray(value.importedMetadata))
    throw new Error("The backup has invalid Resource Library metadata.");
  if (!Array.isArray(value.taxonomy))
    throw new Error("The backup has invalid Resource Library taxonomy.");

  const ids = new Set();
  for (const record of [...value.curatedMetadata, ...value.importedMetadata]) {
    if (!record || typeof record !== "object" || typeof record.id !== "string")
      throw new Error("The backup contains metadata without a valid stable ID.");
    if (ids.has(record.id))
      throw new Error(`The backup repeats resource ID ${record.id}.`);
    ids.add(record.id);
  }
  if (value.curatedMetadata.some(({ id }) => !id.startsWith("curated-")))
    throw new Error("Curated backup records must use stable curated-* IDs.");
  if (value.importedMetadata.some(({ id }) => id.startsWith("curated-")))
    throw new Error("Imported metadata cannot use a curated-* ID.");
  for (const entry of value.taxonomy) {
    if (
      !entry ||
      typeof entry.id !== "string" ||
      typeof entry.kind !== "string" ||
      typeof entry.name !== "string"
    )
      throw new Error("The backup contains an invalid taxonomy entry.");
  }
  return structuredClone(value);
}

export function normalizeResourceMimeType(mimeType) {
  if (mimeType === "image/jpg") return "image/jpeg";
  return mimeType;
}

function bracketTags(filename) {
  return Array.from(filename.matchAll(/\[([^\]]+)]/g)).flatMap((match) =>
    match[1]
      .split(/[,\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
  );
}

function defaults(icon) {
  return {
    id: icon.id,
    origin: "built-in",
    displayName: icon.label,
    filename: icon.path?.split("/").at(-1) ?? icon.label,
    mimeType: "image/svg+xml",
    categoryId: "uncategorized",
    subcategoryId: null,
    tags: [],
    roles: ["icon"],
    style: "curated",
    notes: "",
    favorite: false,
    archived: false,
    addedAt: null,
    updatedAt: null,
  };
}

// Resource metadata was introduced after curated assets already existed.  Older
// metadata overrides may therefore omit fields that current browse/filter code
// expects. Normalize only the in-memory read model so loading remains safe
// without rewriting an existing library record.
function normalizeReadItem(item, fallback = {}) {
  const resource = { ...fallback, ...item };
  return {
    ...resource,
    displayName:
      String(
        resource.displayName ?? fallback.displayName ?? resource.filename ?? ""
      ).trim() || "Untitled resource",
    tags: Array.isArray(resource.tags) ? resource.tags : [],
    roles: Array.isArray(resource.roles) ? resource.roles : (fallback.roles ?? ["icon"]),
  };
}

async function open(database) {
  if (!database.isOpen()) await database.open();
}

export function parseTagSpacesFilename(filename) {
  return { filename, tags: bracketTags(filename) };
}

export function createResourceLibraryRepository({
  database = getTherapyStudioDatabase(),
  createId = nanoid,
  now = () => new Date().toISOString(),
  icons = getIconManifest,
} = {}) {
  const items = () => database.table("resourceLibraryItems");
  const files = () => database.table("resourceLibraryFiles");
  const taxonomy = () => database.table("resourceLibraryTaxonomy");
  async function all() {
    await open(database);
    const overrides = new Map((await items().toArray()).map((item) => [item.id, item]));
    const manifest = icons();
    const curated = manifest.map((icon) =>
      normalizeReadItem(overrides.get(icon.id), defaults(icon))
    );
    const user = (await items().where("origin").equals("user").toArray())
      .filter((item) => !manifest.some((icon) => icon.id === item.id))
      .map((item) => normalizeReadItem(item));
    return [...curated, ...user];
  }
  function matches(item, query) {
    const text = [
      item.displayName,
      item.filename,
      item.categoryId,
      item.subcategoryId,
      item.style,
      item.notes,
      ...item.tags,
      ...item.roles,
    ]
      .join(" ")
      .toLowerCase();
    return (
      !query ||
      query
        .toLowerCase()
        .split(/\s+/)
        .every((term) => text.includes(term))
    );
  }
  return {
    async createOrganizationBackup() {
      await open(database);
      const storedItems = await items().toArray();
      const curatedIds = new Set(icons().map(({ id }) => id));
      const curatedMetadata = storedItems
        .filter(({ id }) => curatedIds.has(id) && id.startsWith("curated-"))
        .map((item) => ({ id: item.id, ...organizationMetadata(item) }));
      const importedMetadata = storedItems
        .filter(({ origin }) => origin === "user")
        .map((item) => ({ id: item.id, ...organizationMetadata(item) }));
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: now(),
        portability: {
          metadataOnly: true,
          importedAssetFileBytesIncluded: false,
        },
        curatedMetadata,
        importedMetadata,
        taxonomy: await taxonomy().toArray(),
      };
    },
    async previewOrganizationRestore(input) {
      await open(database);
      const backup = validateResourceLibraryOrganizationBackup(input);
      const curatedIds = new Set(icons().map(({ id }) => id));
      const existingItems = await items().toArray();
      const existingImportedIds = new Set(
        existingItems.filter(({ origin }) => origin === "user").map(({ id }) => id)
      );
      const matchedCurated = backup.curatedMetadata.filter(({ id }) =>
        curatedIds.has(id)
      );
      const unmatchedCurated = backup.curatedMetadata.filter(
        ({ id }) => !curatedIds.has(id)
      );
      const matchedImported = backup.importedMetadata.filter(({ id }) =>
        existingImportedIds.has(id)
      );
      const missingImported = backup.importedMetadata.filter(
        ({ id }) => !existingImportedIds.has(id)
      );
      const storedCuratedIds = existingItems
        .filter(({ id }) => curatedIds.has(id))
        .map(({ id }) => id);
      return {
        backup,
        matchedCurated,
        unmatchedCurated,
        matchedImported,
        missingImported,
        clearedCuratedOverrideIds: storedCuratedIds.filter(
          (id) => !matchedCurated.some((record) => record.id === id)
        ),
        taxonomyCount: backup.taxonomy.length,
        savedTagSetCount: backup.taxonomy.filter(({ kind }) => kind === "tag-set").length,
      };
    },
    async applyOrganizationRestore(input) {
      const preview = await this.previewOrganizationRestore(input);
      await database.transaction("rw", items(), taxonomy(), async () => {
        const curatedIds = new Set(icons().map(({ id }) => id));
        const storedCuratedIds = (await items().toArray())
          .filter(({ id }) => curatedIds.has(id))
          .map(({ id }) => id);
        await items().bulkDelete(storedCuratedIds);
        if (preview.matchedCurated.length) {
          await items().bulkPut(
            preview.matchedCurated.map((record) => ({
              id: record.id,
              origin: "built-in",
              ...organizationMetadata(record),
              updatedAt: now(),
            }))
          );
        }
        for (const record of preview.matchedImported) {
          const existing = await items().get(record.id);
          await items().put({
            ...existing,
            ...organizationMetadata(record),
            id: existing.id,
            origin: "user",
            updatedAt: now(),
          });
        }
        await taxonomy().clear();
        if (preview.backup.taxonomy.length)
          await taxonomy().bulkPut(preview.backup.taxonomy);
      });
      return preview;
    },
    async browse({
      archived = false,
      categoryId = "",
      subcategoryId = "",
      role = "",
      tag = "",
      style = "",
      mimeType = "",
      favorite,
      recentlyAdded = false,
      untagged = false,
      uncategorized = false,
      organizationStatus = "all",
      query = "",
      limit,
      offset = 0,
    } = {}) {
      const resources = (await all())
        .filter((item) => item.archived === archived)
        .filter((item) => !categoryId || item.categoryId === categoryId)
        .filter((item) => !subcategoryId || item.subcategoryId === subcategoryId)
        .filter((item) => !role || item.roles.includes(role))
        .filter((item) => !tag || item.tags.includes(tag))
        .filter((item) => !style || item.style === style)
        .filter(
          (item) =>
            !mimeType ||
            normalizeResourceMimeType(item.mimeType) ===
              normalizeResourceMimeType(mimeType)
        )
        .filter((item) => favorite === undefined || item.favorite === favorite)
        .filter((item) => !untagged || !item.tags.length)
        .filter((item) => !uncategorized || item.categoryId === "uncategorized")
        .filter(
          (item) =>
            organizationStatus === "all" ||
            (organizationStatus === "organized"
              ? Boolean(item.categoryId && item.categoryId !== "uncategorized")
              : !item.categoryId || item.categoryId === "uncategorized")
        )
        .filter((item) => matches(item, query))
        .sort(
          (a, b) =>
            (recentlyAdded
              ? String(b.addedAt).localeCompare(String(a.addedAt))
              : Number(b.favorite) - Number(a.favorite)) ||
            a.displayName.localeCompare(b.displayName)
        );
      return {
        items: limit ? resources.slice(offset, offset + limit) : resources,
        total: resources.length,
      };
    },
    async saveMetadata(resource, changes) {
      await open(database);
      const existing = (await items().get(resource.id)) ?? defaults(resource);
      const organization = { ...changes };
      if (organization.subcategoryId) {
        const entries = await taxonomy().toArray();
        const categoriesById = new Map(
          entries
            .filter(({ kind }) => kind === "category")
            .map((entry) => [entry.id, entry])
        );
        const matchingSubfolders = entries.filter(
          (entry) =>
            entry.kind === "subcategory" &&
            entry.name === organization.subcategoryId &&
            !entry.archived
        );
        const requestedBroad = organization.categoryId ?? existing.categoryId;
        const matchingParent = matchingSubfolders.find(
          ({ parentId }) => categoriesById.get(parentId)?.name === requestedBroad
        );
        const subfolder =
          matchingParent ??
          (matchingSubfolders.length === 1 ? matchingSubfolders[0] : null);
        const parent = subfolder ? categoriesById.get(subfolder.parentId) : null;
        if (parent) organization.categoryId = parent.name;
      }
      const record = {
        ...existing,
        ...organization,
        id: resource.id,
        origin: resource.origin,
        tags: Array.from(
          new Set(
            (organization.tags ?? existing.tags ?? [])
              .map((tag) => String(tag).trim())
              .filter(Boolean)
          )
        ),
        roles: Array.from(new Set(organization.roles ?? existing.roles ?? ["icon"])),
        updatedAt: now(),
      };
      await items().put(record);
      return structuredClone(record);
    },
    async updateMany(resources, changes) {
      await Promise.all(resources.map((item) => this.saveMetadata(item, changes)));
    },
    async bulkEdit(resources, changes) {
      await Promise.all(
        resources.map((resource) => {
          const tags = new Set(resource.tags ?? []);
          (changes.addTags ?? []).forEach((tag) => tags.add(tag));
          (changes.removeTags ?? []).forEach((tag) => tags.delete(tag));
          const roles = new Set(resource.roles ?? []);
          (changes.addRoles ?? []).forEach((role) => roles.add(role));
          (changes.removeRoles ?? []).forEach((role) => roles.delete(role));
          return this.saveMetadata(resource, {
            ...changes,
            tags: [...tags],
            roles: [...roles],
          });
        })
      );
    },
    async applyTagSet(resources, tagSet) {
      const currentById = new Map(
        (await all()).map((resource) => [resource.id, resource])
      );
      await this.bulkEdit(
        resources.map((resource) => currentById.get(resource.id) ?? resource),
        { addTags: tagSet?.tags ?? [] }
      );
    },
    async importFiles(fileList) {
      await open(database);
      const imported = [];
      for (const file of Array.from(fileList ?? [])) {
        if (!RESOURCE_LIBRARY_MIME_TYPES.includes(file.type))
          throw new Error(
            "Choose SVG, PNG, JPG, WebP, PDF, DOCX, TXT, or Markdown files."
          );
        if (!file.size || file.size > 15 * 1024 * 1024)
          throw new Error("Choose files smaller than 15 MB.");
        const id = `${USER_PREFIX}${createId()}`;
        const timestamp = now();
        const roles = file.type.startsWith("image/")
          ? ["image"]
          : file.type === "application/pdf"
            ? ["handout"]
            : ["reference"];
        const record = {
          id,
          origin: "user",
          displayName: file.name.replace(/\.[^.]+$/, ""),
          filename: file.name,
          mimeType: file.type,
          categoryId: "uncategorized",
          subcategoryId: null,
          tags: [],
          roles,
          style: "",
          notes: "",
          favorite: false,
          archived: false,
          addedAt: timestamp,
          updatedAt: timestamp,
        };
        await items().put(record);
        await files().put({
          id,
          data: await file.arrayBuffer(),
          mimeType: file.type,
          filename: file.name,
          addedAt: timestamp,
        });
        imported.push(record);
      }
      return imported;
    },
    async loadSource(id) {
      await open(database);
      const file = await files().get(id);
      if (file)
        return URL.createObjectURL(new Blob([file.data], { type: file.mimeType }));
      return loadIconAsset(id);
    },
    async deleteUserResource(id) {
      await open(database);
      const item = await items().get(id);
      if (!item || item.origin !== "user")
        throw new Error("Curated resources cannot be deleted.");
      await database.transaction("rw", items(), files(), async () => {
        await items().delete(id);
        await files().delete(id);
      });
    },
    async previewTagSpaces(ids) {
      const resources = (await all()).filter((item) => ids.includes(item.id));
      return resources.map((item) => ({
        id: item.id,
        ...parseTagSpacesFilename(item.filename),
        currentTags: item.tags,
      }));
    },
    async applyTagSpacesPreview(preview) {
      for (const item of preview) {
        const current = (await all()).find((resource) => resource.id === item.id);
        if (current)
          await this.saveMetadata(current, {
            tags: Array.from(new Set([...current.tags, ...item.tags])),
          });
      }
    },
    async applyTagSpacesBackupReview(candidates) {
      const currentById = new Map(
        (await all()).map((resource) => [resource.id, resource])
      );
      const approvedById = (candidates ?? []).reduce((byId, candidate) => {
        if (
          candidate.status !== "matched" ||
          candidate.selected === false ||
          !candidate.id ||
          !candidate.proposedTags?.length
        )
          return byId;
        byId.set(
          candidate.id,
          new Set([...(byId.get(candidate.id) ?? []), ...candidate.proposedTags])
        );
        return byId;
      }, new Map());
      await Promise.all(
        Array.from(approvedById, ([id, proposedTags]) => {
          const current = currentById.get(id);
          if (!current) return null;
          return this.saveMetadata(current, {
            tags: Array.from(new Set([...current.tags, ...proposedTags])),
          });
        })
      );
    },
    async listTaxonomy() {
      await open(database);
      return taxonomy().orderBy("position").toArray();
    },
    async ensureBroadClassifications() {
      await open(database);
      let existing = await taxonomy().toArray();
      const categoriesByName = new Map(
        existing
          .filter(({ kind }) => kind === "category")
          .map((entry) => [entry.name.toLocaleLowerCase(), entry])
      );
      const additions = RESOURCE_LIBRARY_BROAD_CLASSIFICATIONS.flatMap(
        (name, position) => {
          if (categoriesByName.has(name.toLocaleLowerCase())) return [];
          return [
            {
              id: `resource-broad-${taxonomySlug(name)}`,
              kind: "category",
              parentId: null,
              name,
              position,
              updatedAt: now(),
              tags: [],
            },
          ];
        }
      );
      if (additions.length) await taxonomy().bulkPut(additions);
      existing = additions.length ? [...existing, ...additions] : existing;
      const broadByName = new Map(
        existing
          .filter(({ kind, archived }) => kind === "category" && !archived)
          .map((entry) => [entry.name.toLocaleLowerCase(), entry])
      );
      const existingSubfolders = new Set(
        existing
          .filter(({ kind }) => kind === "subcategory")
          .map(({ name, parentId }) => `${parentId}\u0000${name.toLocaleLowerCase()}`)
      );
      const subfolderAdditions = Object.entries(
        RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY
      ).flatMap(([broadName, names]) => {
        const parent = broadByName.get(broadName.toLocaleLowerCase());
        if (!parent) return [];
        return names.flatMap((name, position) => {
          const key = `${parent.id}\u0000${name.toLocaleLowerCase()}`;
          if (existingSubfolders.has(key)) return [];
          return [
            {
              id: `resource-subfolder-${taxonomySlug(broadName)}-${taxonomySlug(name)}`,
              kind: "subcategory",
              parentId: parent.id,
              name,
              position,
              updatedAt: now(),
              tags: [],
            },
          ];
        });
      });
      if (subfolderAdditions.length) await taxonomy().bulkPut(subfolderAdditions);
      return taxonomy().orderBy("position").toArray();
    },
    async saveTaxonomy(entry) {
      await open(database);
      const timestamp = now();
      const existing = entry.id ? await taxonomy().get(entry.id) : null;
      const record = {
        id: entry.id ?? `resource-taxonomy-${createId()}`,
        kind: entry.kind,
        parentId: entry.parentId ?? null,
        name: entry.name.trim(),
        position: entry.position ?? 0,
        updatedAt: timestamp,
        tags: Array.from(new Set(entry.tags ?? existing?.tags ?? [])),
      };
      await taxonomy().put(record);
      if (existing && existing.name !== record.name) {
        const affected = await all();
        await Promise.all(
          affected.map((resource) => {
            const changes = {};
            if (existing.kind === "category" && resource.categoryId === existing.name)
              changes.categoryId = record.name;
            if (
              existing.kind === "subcategory" &&
              resource.subcategoryId === existing.name
            )
              changes.subcategoryId = record.name;
            if (existing.kind === "style" && resource.style === existing.name)
              changes.style = record.name;
            if (existing.kind === "tag" && resource.tags.includes(existing.name))
              changes.tags = resource.tags.map((tag) =>
                tag === existing.name ? record.name : tag
              );
            if (existing.kind === "role" && resource.roles.includes(existing.name))
              changes.roles = resource.roles.map((role) =>
                role === existing.name ? record.name : role
              );
            return Object.keys(changes).length
              ? this.saveMetadata(resource, changes)
              : null;
          })
        );
      }
      return record;
    },
    async getTaxonomyUsage(id) {
      await open(database);
      const item = await taxonomy().get(id);
      if (!item) return { item: null, resources: [], count: 0 };
      const resources = (await all()).filter(
        (resource) =>
          (item.kind === "category" && resource.categoryId === item.name) ||
          (item.kind === "subcategory" && resource.subcategoryId === item.name) ||
          (item.kind === "style" && resource.style === item.name) ||
          (item.kind === "tag" && resource.tags.includes(item.name)) ||
          (item.kind === "role" && resource.roles.includes(item.name))
      );
      return { item, resources, count: resources.length };
    },
    async reassignTaxonomy(id, replacementName) {
      const { item, resources } = await this.getTaxonomyUsage(id);
      const replacement = replacementName?.trim();
      if (!item) return;
      if (!replacement || replacement === item.name)
        throw new Error("Choose a different value to reassign these resources.");
      if (!["category", "subcategory", "style"].includes(item.kind))
        throw new Error(
          "This taxonomy item should be removed from its resources instead."
        );
      await Promise.all(
        resources.map((resource) =>
          this.saveMetadata(resource, {
            [item.kind === "category"
              ? "categoryId"
              : item.kind === "subcategory"
                ? "subcategoryId"
                : "style"]: replacement,
          })
        )
      );
      await this.deleteTaxonomy(id);
    },
    async removeTaxonomyAssignments(id) {
      const { item, resources } = await this.getTaxonomyUsage(id);
      if (!item) return;
      await Promise.all(
        resources.map((resource) => {
          if (item.kind === "category")
            return this.saveMetadata(resource, { categoryId: "uncategorized" });
          if (item.kind === "subcategory")
            return this.saveMetadata(resource, { subcategoryId: null });
          if (item.kind === "style") return this.saveMetadata(resource, { style: "" });
          if (item.kind === "tag")
            return this.saveMetadata(resource, {
              tags: resource.tags.filter((tag) => tag !== item.name),
            });
          if (item.kind === "role")
            return this.saveMetadata(resource, {
              roles: resource.roles.filter((role) => role !== item.name),
            });
          return null;
        })
      );
      await this.deleteTaxonomy(id);
    },
    async deleteTaxonomy(id, { archive = true } = {}) {
      await open(database);
      const item = await taxonomy().get(id);
      if (!item) return;
      const { resources: assigned } = await this.getTaxonomyUsage(id);
      if (assigned.length)
        throw new Error(
          "This taxonomy item is still assigned. Rename it or reassign resources first."
        );
      if (archive) await taxonomy().put({ ...item, archived: true, updatedAt: now() });
      else await taxonomy().delete(id);
    },
  };
}

export const resourceLibraryRepository = createResourceLibraryRepository();
