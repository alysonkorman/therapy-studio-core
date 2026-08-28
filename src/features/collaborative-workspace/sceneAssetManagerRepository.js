import Dexie from "dexie";
import { nanoid } from "nanoid";

import { getTherapyStudioDatabase } from "../../lib/data/database";
import { resourceLibraryRepository } from "../../lib/data/resourceLibraryRepository";
import { getIconManifest } from "../../services/icons";
import { getSceneAssetCategoryId } from "./sceneAssetLibrary";

export const SCENE_USER_ASSET_PREFIX = "scene-user-";
export const sceneAssetSupportedMimeTypes = Object.freeze([
  "image/jpeg",
  "image/png",
  "image/svg+xml",
  "image/webp",
]);
const MAX_SCENE_ASSET_BYTES = 15 * 1024 * 1024;

async function ensureOpen(database) {
  if (database.isOpen()) return;
  try {
    await database.open();
  } catch (error) {
    if (error instanceof Dexie.MissingAPIError || error?.name === "MissingAPIError") {
      throw new Error("Scene assets are unavailable in this browser.", { cause: error });
    }
    throw error;
  }
}

function cleanList(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : String(values ?? "").split(","))
        .map((value) => String(value).trim())
        .filter(Boolean)
    )
  ).slice(0, 24);
}

function defaultMetadata({ id, label, group, origin }) {
  return {
    id,
    origin,
    displayName: label,
    group: group ?? "User imports",
    categoryId:
      origin === "built-in" ? getSceneAssetCategoryId({ group }) : "user-imports",
    tags: [],
    style: origin === "built-in" ? "curated" : "imported",
    assetType: "illustration",
    favorite: false,
    archived: false,
    background: false,
  };
}

function normalizeMetadata(metadata, defaults, timestamp) {
  return {
    ...defaults,
    ...metadata,
    id: defaults.id,
    origin: defaults.origin,
    displayName:
      String(metadata?.displayName ?? defaults.displayName).trim() ||
      defaults.displayName,
    group: String(metadata?.group ?? defaults.group).trim() || defaults.group,
    categoryId:
      String(metadata?.categoryId ?? defaults.categoryId).trim() || defaults.categoryId,
    tags: cleanList(metadata?.tags),
    style: String(metadata?.style ?? defaults.style).trim() || defaults.style,
    assetType:
      String(metadata?.assetType ?? defaults.assetType).trim() || defaults.assetType,
    favorite: Boolean(metadata?.favorite),
    archived: Boolean(metadata?.archived),
    background: Boolean(metadata?.background),
    updatedAt: timestamp,
  };
}

function assetMatchesQuery(asset, query) {
  if (!query) return true;
  const haystack = [
    asset.label,
    asset.group,
    asset.categoryId,
    asset.style,
    asset.assetType,
    ...asset.tags,
  ]
    .join(" ")
    .toLocaleLowerCase();
  return query
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export function createSceneAssetManagerRepository({
  database = getTherapyStudioDatabase(),
  createId = () => nanoid(),
  now = () => new Date().toISOString(),
} = {}) {
  const metadata = () => database.table("sceneAssetMetadata");
  const userAssets = () => database.table("sceneUserAssets");

  async function assetRecords() {
    await ensureOpen(database);
    const [metadataRecords, imported] = await Promise.all([
      metadata().toArray(),
      userAssets().toArray(),
    ]);
    const metadataById = new Map(metadataRecords.map((record) => [record.id, record]));
    const curated = getIconManifest().map((icon) => {
      const defaults = defaultMetadata({ ...icon, origin: "built-in" });
      const saved = metadataById.get(icon.id);
      return {
        ...normalizeMetadata(saved, defaults, saved?.updatedAt ?? now()),
        assetKind: "icon",
        id: icon.id,
        keywords: icon.keywords,
        label: saved?.displayName ?? icon.label,
      };
    });
    const importedAssets = imported.map((asset) => {
      const defaults = defaultMetadata({
        id: asset.id,
        label: asset.originalName.replace(/\.[^/.]+$/, "") || "Imported asset",
        origin: "user",
      });
      const saved = metadataById.get(asset.id);
      return {
        ...normalizeMetadata(saved, defaults, saved?.updatedAt ?? asset.createdAt),
        assetKind: "icon",
        id: asset.id,
        keywords: `${asset.originalName} ${saved?.tags?.join(" ") ?? ""}`,
        label: saved?.displayName ?? defaults.displayName,
        mimeType: asset.mimeType,
      };
    });
    return [...curated, ...importedAssets];
  }

  return {
    async browse({
      archived = false,
      assetType = "",
      background,
      categoryId = "all",
      favorite,
      limit,
      query = "",
      style = "",
      tag = "",
    } = {}) {
      const assets = (await assetRecords())
        .filter((asset) => asset.archived === archived)
        .filter((asset) => categoryId === "all" || asset.categoryId === categoryId)
        .filter((asset) => !assetType || asset.assetType === assetType)
        .filter((asset) => !style || asset.style === style)
        .filter((asset) => background === undefined || asset.background === background)
        .filter((asset) => favorite === undefined || asset.favorite === favorite)
        .filter((asset) => !tag || asset.tags.includes(tag))
        .filter((asset) => assetMatchesQuery(asset, query))
        .sort(
          (left, right) =>
            Number(right.favorite) - Number(left.favorite) ||
            left.label.localeCompare(right.label)
        );
      return { assets: limit ? assets.slice(0, limit) : assets, total: assets.length };
    },

    async listFilterValues() {
      const assets = await assetRecords();
      return {
        categories: Array.from(
          new Set(assets.map(({ categoryId }) => categoryId))
        ).sort(),
        styles: Array.from(new Set(assets.map(({ style }) => style))).sort(),
        tags: Array.from(new Set(assets.flatMap(({ tags }) => tags))).sort(),
        types: Array.from(new Set(assets.map(({ assetType }) => assetType))).sort(),
      };
    },

    async getMetadata(id) {
      await ensureOpen(database);
      return (await metadata().get(id)) ?? null;
    },

    async saveMetadata(asset, changes) {
      await ensureOpen(database);
      const current = await metadata().get(asset.id);
      const record = normalizeMetadata(
        { ...current, ...changes },
        defaultMetadata(asset),
        now()
      );
      await metadata().put(record);
      return structuredClone(record);
    },

    async updateMany(assets, changes) {
      await Promise.all(assets.map((asset) => this.saveMetadata(asset, changes)));
    },

    async importFiles(files) {
      await ensureOpen(database);
      const imported = [];
      for (const file of Array.from(files ?? [])) {
        if (!sceneAssetSupportedMimeTypes.includes(file.type)) {
          throw new Error("Choose SVG, PNG, JPG, or WebP files.");
        }
        if (!file.size || file.size > MAX_SCENE_ASSET_BYTES) {
          throw new Error("Choose assets smaller than 15 MB each.");
        }
        const id = `${SCENE_USER_ASSET_PREFIX}${createId()}`;
        const record = {
          id,
          mimeType: file.type,
          originalName: file.name || "Imported asset",
          data: await file.arrayBuffer(),
          createdAt: now(),
        };
        await userAssets().put(record);
        const asset = {
          ...defaultMetadata({
            id,
            label: record.originalName.replace(/\.[^/.]+$/, "") || "Imported asset",
            origin: "user",
          }),
          assetKind: "icon",
          label: record.originalName.replace(/\.[^/.]+$/, "") || "Imported asset",
          mimeType: record.mimeType,
        };
        await metadata().put(normalizeMetadata({}, asset, record.createdAt));
        imported.push(asset);
      }
      return imported;
    },

    async loadSource(id) {
      if (!id.startsWith(SCENE_USER_ASSET_PREFIX)) return null;
      await ensureOpen(database);
      const asset = await userAssets().get(id);
      return asset
        ? URL.createObjectURL(new Blob([asset.data], { type: asset.mimeType }))
        : null;
    },

    async deleteUserAsset(id) {
      if (!id.startsWith(SCENE_USER_ASSET_PREFIX)) {
        throw new Error("Built-in assets cannot be deleted.");
      }
      await ensureOpen(database);
      await database.transaction("rw", userAssets(), metadata(), async () => {
        await userAssets().delete(id);
        await metadata().delete(id);
      });
    },
  };
}

// Compatibility facade: Scene Builder keeps its existing assetId references while the
// shared Resource Library becomes the storage and source-resolution authority.
export const sceneAssetManagerRepository = {
  async browse(filters = {}) {
    const { background, ...libraryFilters } = filters;
    const result = await resourceLibraryRepository.browse({
      ...libraryFilters,
      categoryId: libraryFilters.categoryId === "all" ? "" : libraryFilters.categoryId,
      role: background ? "background" : libraryFilters.role,
    });
    return {
      assets: result.items.map((item) => ({
        ...item,
        assetType: item.roles.includes("icon") ? "illustration" : item.roles[0],
        background: item.roles.includes("background"),
      })),
      total: result.total,
    };
  },
  async listFilterValues() {
    const { items } = await resourceLibraryRepository.browse({ archived: false });
    return {
      categories: [...new Set(items.map((item) => item.categoryId))].sort(),
      styles: [...new Set(items.map((item) => item.style).filter(Boolean))].sort(),
      tags: [...new Set(items.flatMap((item) => item.tags))].sort(),
      types: [...new Set(items.map((item) => item.assetType).filter(Boolean))].sort(),
    };
  },
  importFiles: (files) => resourceLibraryRepository.importFiles(files),
  saveMetadata: (asset, changes) => {
    const roles =
      changes.background === undefined
        ? changes.roles
        : Array.from(
            new Set([
              ...(asset.roles ?? ["icon"]).filter((role) => role !== "background"),
              ...(changes.background ? ["background"] : []),
            ])
          );
    return resourceLibraryRepository.saveMetadata(asset, { ...changes, roles });
  },
  updateMany: (assets, changes) =>
    Promise.all(
      assets.map((asset) => sceneAssetManagerRepository.saveMetadata(asset, changes))
    ),
  loadSource: (id) => resourceLibraryRepository.loadSource(id),
  deleteUserAsset: (id) => resourceLibraryRepository.deleteUserResource(id),
};
