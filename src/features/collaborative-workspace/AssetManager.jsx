import {
  Archive,
  CheckSquare,
  Heart,
  ImagePlus,
  PencilLine,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { savedSceneRepository } from "./savedSceneRepository";
import { sceneAssetManagerRepository } from "./sceneAssetManagerRepository";
import WorkspaceAssetImage from "./WorkspaceAssetImage";
import {
  RESOURCE_LIBRARY_BROAD_CLASSIFICATIONS,
  RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY,
  resourceLibraryRepository,
} from "../../lib/data/resourceLibraryRepository";
import { getCuratedIconIdentityEntries } from "../../services/icons";
import { scanTagSpacesBackupFiles } from "../resources/tagSpacesBackupImport";

const pageSize = 500;

function tagsText(tags) {
  return (tags ?? []).join(", ");
}

export default function AssetManager({ onClose, onAssetsChanged }) {
  const inputRef = useRef(null);
  const backupInputRef = useRef(null);
  const organizationRestoreInputRef = useRef(null);
  const [assets, setAssets] = useState([]);
  const [filterValues, setFilterValues] = useState({
    categories: [],
    styles: [],
    tags: [],
    types: [],
  });
  const [filters, setFilters] = useState({
    archived: false,
    categoryId: "all",
    favorite: "",
    query: "",
    style: "",
    tag: "",
    assetType: "",
    organizationStatus: "all",
  });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedAssetsById, setSelectedAssetsById] = useState(() => new Map());
  const [status, setStatus] = useState("");
  const [metadataDraft, setMetadataDraft] = useState(null);
  const [view, setView] = useState("grid");
  const lastSelectedIndex = useRef(null);
  const [taxonomy, setTaxonomy] = useState([]);
  const [tagSpacesPreview, setTagSpacesPreview] = useState([]);
  const [backupTagSpacesReview, setBackupTagSpacesReview] = useState(null);
  const [isScanningBackup, setIsScanningBackup] = useState(false);
  const [organizationExport, setOrganizationExport] = useState(null);
  const [organizationRestore, setOrganizationRestore] = useState(null);
  const [organizationRestoreConfirmed, setOrganizationRestoreConfirmed] = useState(false);

  const selected = useMemo(
    () =>
      selectedIds
        .map(
          (id) => assets.find((asset) => asset.id === id) ?? selectedAssetsById.get(id)
        )
        .filter(Boolean),
    [assets, selectedAssetsById, selectedIds]
  );
  const inspectorAsset = selected.length === 1 ? selected[0] : null;
  const taggingTagSuggestions = useMemo(() => {
    const counts = new Map();
    assets.forEach((asset) =>
      asset.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1))
    );
    const values = new Set([
      ...filterValues.tags,
      ...taxonomy
        .filter((item) => item.kind === "tag" && !item.archived)
        .map((item) => item.name),
    ]);
    return [...values].sort(
      (left, right) =>
        (counts.get(right) ?? 0) - (counts.get(left) ?? 0) || left.localeCompare(right)
    );
  }, [assets, filterValues.tags, taxonomy]);

  const refresh = useCallback(
    async (nextFilters = filters) => {
      const favorite =
        nextFilters.favorite === "" ? undefined : nextFilters.favorite === "yes";
      const [result, values] = await Promise.all([
        sceneAssetManagerRepository.browse({
          ...nextFilters,
          favorite,
          limit: pageSize,
          offset: (page - 1) * pageSize,
        }),
        sceneAssetManagerRepository.listFilterValues(),
      ]);
      setAssets(result.assets);
      setTotal(result.total);
      setFilterValues(values);
    },
    [filters, page]
  );

  useEffect(() => {
    // This asynchronously reads the browser's persistent asset tables when filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh().catch(() => setStatus("Asset library unavailable"));
  }, [refresh]);
  const refreshTaxonomy = useCallback(
    () => resourceLibraryRepository.ensureBroadClassifications().then(setTaxonomy),
    []
  );
  useEffect(() => {
    void refreshTaxonomy();
  }, [refreshTaxonomy]);

  useEffect(() => {
    // Set this DOM-only directory capability explicitly so Chromium returns every
    // chosen folder file before React's input event is released.
    backupInputRef.current?.setAttribute("webkitdirectory", "");
  }, []);

  useEffect(() => {
    // The inspector intentionally resets its editable draft when selection changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMetadataDraft(inspectorAsset ? { ...inspectorAsset } : null);
  }, [inspectorAsset]);

  function changeFilter(name, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function updateSelection({
    assetId,
    checked,
    shiftKey = false,
    metaKey = false,
    ctrlKey = false,
    additive = false,
  }) {
    const index = assets.findIndex((asset) => asset.id === assetId);
    if (index === -1) return;
    setSelectedAssetsById((current) => {
      const next = new Map(current);
      assets.forEach((asset) => next.set(asset.id, asset));
      return next;
    });
    const anchorIndex = lastSelectedIndex.current;

    setSelectedIds((ids) => {
      const nextChecked = checked ?? !ids.includes(assetId);
      if (shiftKey && anchorIndex !== null) {
        const [start, end] = [anchorIndex, index].sort((a, b) => a - b);
        return Array.from(
          new Set([...ids, ...assets.slice(start, end + 1).map(({ id }) => id)])
        );
      }
      if (additive || metaKey || ctrlKey) {
        return nextChecked
          ? Array.from(new Set([...ids, assetId]))
          : ids.filter((id) => id !== assetId);
      }
      return nextChecked ? [assetId] : ids.filter((id) => id !== assetId);
    });
    lastSelectedIndex.current = index;
  }

  function selectAsset(asset, event) {
    updateSelection({
      assetId: asset.id,
      checked: true,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
    });
  }

  function selectCheckbox({ assetId, checked, shiftKey, metaKey, ctrlKey }) {
    updateSelection({
      assetId,
      checked,
      shiftKey,
      metaKey,
      ctrlKey,
      additive: true,
    });
  }

  function selectNextMatchingResource(matches, emptyMessage) {
    const candidates = assets
      .map((asset, index) => ({ asset, index }))
      .filter(({ asset }) => matches(asset));
    if (!candidates.length) {
      setStatus(emptyMessage);
      return;
    }
    const currentIndex = candidates.findIndex(({ asset }) =>
      selectedIds.includes(asset.id)
    );
    const next = candidates[(currentIndex + 1) % candidates.length];
    setSelectedAssetsById((current) => new Map(current).set(next.asset.id, next.asset));
    setSelectedIds([next.asset.id]);
    lastSelectedIndex.current = next.index;
    document.getElementById(`resource-${next.asset.id}`)?.focus();
  }

  function selectNextUntagged() {
    selectNextMatchingResource(
      (asset) => !asset.tags.length,
      "No untagged resources in this view"
    );
  }

  function selectNextUncategorized() {
    selectNextMatchingResource(
      (asset) => !asset.categoryId || asset.categoryId === "uncategorized",
      "No uncategorized resources in this view"
    );
  }

  async function importFiles(event) {
    const files = event.target.files;
    if (!files?.length) return;
    setStatus("Adding assets…");
    try {
      await sceneAssetManagerRepository.importFiles(files);
      setStatus(`${files.length} asset${files.length === 1 ? "" : "s"} added`);
      await refresh();
      onAssetsChanged?.();
    } catch (error) {
      setStatus(error.message || "Couldn’t add those assets");
    } finally {
      event.target.value = "";
    }
  }

  async function saveInspector() {
    if (!inspectorAsset || !metadataDraft) return;
    await sceneAssetManagerRepository.saveMetadata(inspectorAsset, {
      assetType: metadataDraft.assetType,
      background: metadataDraft.background,
      categoryId: metadataDraft.categoryId,
      displayName: metadataDraft.displayName,
      favorite: metadataDraft.favorite,
      subcategoryId: metadataDraft.subcategoryId,
      style: metadataDraft.style,
      tags: metadataDraft.tags,
      roles: metadataDraft.roles,
      notes: metadataDraft.notes,
      archived: metadataDraft.archived,
    });
    setStatus("Asset details saved");
    await refresh();
    onAssetsChanged?.();
  }

  async function safeBulkEdit(changes) {
    if (!selected.length) return;
    await resourceLibraryRepository.bulkEdit(selected, changes);
    setSelectedAssetsById((current) => {
      const next = new Map(current);
      selected.forEach((asset) => {
        const tags = new Set(asset.tags ?? []);
        changes.addTags?.forEach((tag) => tags.add(tag));
        changes.removeTags?.forEach((tag) => tags.delete(tag));
        const roles = new Set(asset.roles ?? []);
        changes.addRoles?.forEach((role) => roles.add(role));
        changes.removeRoles?.forEach((role) => roles.delete(role));
        next.set(asset.id, { ...asset, ...changes, tags: [...tags], roles: [...roles] });
      });
      return next;
    });
    setStatus(`${selected.length} selected resources updated`);
    await refresh();
    onAssetsChanged?.();
  }

  function startOrganizationDrag(asset, event) {
    const ids = selectedIds.includes(asset.id) ? selectedIds : [asset.id];
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(
      "application/x-therapy-studio-resource-ids",
      JSON.stringify(ids)
    );
    event.dataTransfer.setData("text/plain", asset.id);
  }

  async function dropIntoOrganization(event, categoryId, subcategoryId = null) {
    event.preventDefault();
    let ids;
    try {
      ids = JSON.parse(
        event.dataTransfer.getData("application/x-therapy-studio-resource-ids") || "[]"
      );
    } catch {
      ids = [];
    }
    if (!ids.length) {
      const id = event.dataTransfer.getData("text/plain");
      if (id) ids = [id];
    }
    const available = new Map(
      [...selected, ...assets].map((resource) => [resource.id, resource])
    );
    const moved = ids.map((id) => available.get(id)).filter(Boolean);
    if (!moved.length) return;
    await resourceLibraryRepository.bulkEdit(moved, { categoryId, subcategoryId });
    setSelectedIds(moved.map(({ id }) => id));
    setStatus(
      `${moved.length} resource${moved.length === 1 ? "" : "s"} moved to ${subcategoryId || categoryId}`
    );
    await refresh();
    onAssetsChanged?.();
  }

  async function applyTagSet(tagSet) {
    if (!selected.length) return;
    await resourceLibraryRepository.applyTagSet(selected, tagSet);
    setStatus(`Applied ${tagSet.name} to ${selected.length} selected resources`);
    await refresh();
    onAssetsChanged?.();
  }

  async function createTags(tags) {
    const known = new Set(
      taxonomy.filter((item) => item.kind === "tag").map((item) => item.name)
    );
    const newTags = tags.filter((tag) => !known.has(tag));
    if (!newTags.length) return;
    await Promise.all(
      newTags.map((name) => resourceLibraryRepository.saveTaxonomy({ kind: "tag", name }))
    );
    await refreshTaxonomy();
  }

  async function runTagSpacesPreview() {
    setTagSpacesPreview(
      await resourceLibraryRepository.previewTagSpaces(selected.map(({ id }) => id))
    );
  }

  async function applyTagSpaces(preview = tagSpacesPreview) {
    await resourceLibraryRepository.applyTagSpacesPreview(preview);
    setTagSpacesPreview([]);
    await refresh();
  }

  async function scanTagSpacesBackup(files) {
    if (!files.length) {
      setStatus("No SVG files were received from that backup folder.");
      return;
    }
    setIsScanningBackup(true);
    setStatus("Scanning TagSpaces backup by SVG content…");
    try {
      const [response, currentLibrary] = await Promise.all([
        fetch("/resource-library-curated-content-identities.json"),
        resourceLibraryRepository.browse(),
      ]);
      if (!response.ok)
        throw new Error("The curated content-identity index is unavailable.");
      const review = await scanTagSpacesBackupFiles({
        files,
        curatedEntries: getCuratedIconIdentityEntries(),
        identityIndex: await response.json(),
        resources: currentLibrary.items,
      });
      setBackupTagSpacesReview(review);
      setStatus(
        `${review.stats.matched} exact matches found; review before applying any metadata.`
      );
    } catch (error) {
      setStatus(error.message || "Couldn’t scan that backup folder.");
    } finally {
      setIsScanningBackup(false);
    }
  }

  function selectTagSpacesBackup(event) {
    // Copy the native FileList immediately. The browser may release its folder
    // selection as soon as the chooser closes, while hashing runs asynchronously.
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    void scanTagSpacesBackup(files);
  }

  async function applyTagSpacesBackup(candidates) {
    await resourceLibraryRepository.applyTagSpacesBackupReview(candidates);
    await refresh();
    setStatus("Approved backup tags added to Resource Library metadata.");
  }

  async function deleteSelected() {
    const userAssets = selected.filter(({ origin }) => origin === "user");
    if (!userAssets.length) {
      setStatus("Built-in curated assets can be archived, not deleted.");
      return;
    }
    const [scenes, templates] = await Promise.all([
      savedSceneRepository.listScenes("scene"),
      savedSceneRepository.listScenes("template"),
    ]);
    const references = new Set(
      [...scenes, ...templates].flatMap(({ workspaceDocument }) =>
        workspaceDocument.objects.map(({ assetId }) => assetId)
      )
    );
    const referenced = userAssets.filter(({ id }) => references.has(id));
    await Promise.all(
      userAssets.map((asset) =>
        references.has(asset.id)
          ? sceneAssetManagerRepository.saveMetadata(asset, { archived: true })
          : sceneAssetManagerRepository.deleteUserAsset(asset.id)
      )
    );
    setStatus(
      referenced.length
        ? `${referenced.length} referenced asset${referenced.length === 1 ? " was" : "s were"} archived instead`
        : `${userAssets.length} imported asset${userAssets.length === 1 ? " deleted" : "s deleted"}`
    );
    setSelectedIds([]);
    await refresh();
    onAssetsChanged?.();
  }

  async function previewOrganizationExport() {
    try {
      setOrganizationExport(await resourceLibraryRepository.createOrganizationBackup());
      setStatus("Organization backup ready to review.");
    } catch (error) {
      setStatus(error.message || "Couldn’t prepare the organization backup.");
    }
  }

  function downloadOrganizationExport() {
    if (!organizationExport) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(organizationExport, null, 2)], {
        type: "application/json",
      })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `therapy-studio-resource-library-organization-${organizationExport.exportedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Organization metadata backup downloaded.");
  }

  async function selectOrganizationRestore(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setOrganizationRestore(null);
    setOrganizationRestoreConfirmed(false);
    setStatus("Validating organization backup…");
    try {
      const input = JSON.parse(await file.text());
      const preview = await resourceLibraryRepository.previewOrganizationRestore(input);
      setOrganizationRestore(preview);
      setStatus("Backup validated. Review the proposed restore before applying it.");
    } catch (error) {
      setStatus(error.message || "That file is not a valid organization backup.");
    }
  }

  async function applyOrganizationRestore() {
    if (!organizationRestore || !organizationRestoreConfirmed) return;
    try {
      await resourceLibraryRepository.applyOrganizationRestore(
        organizationRestore.backup
      );
      setOrganizationRestore(null);
      setOrganizationRestoreConfirmed(false);
      await Promise.all([refresh(), refreshTaxonomy()]);
      onAssetsChanged?.();
      setStatus("Resource Library organization metadata restored.");
    } catch (error) {
      setStatus(error.message || "Couldn’t restore the organization backup.");
    }
  }

  return (
    <section className="scene-asset-manager" aria-label="Resource Library">
      <header className="scene-asset-manager__header">
        <div>
          <p className="eyebrow">Shared app-managed library</p>
          <h2>Resource Library</h2>
          <p>
            Imports are app-managed copies; curated source files always stay unchanged.
          </p>
        </div>
        <div className="scene-asset-manager__header-actions">
          <input
            accept="image/svg+xml,image/png,image/jpeg,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            hidden
            multiple
            onChange={importFiles}
            ref={inputRef}
            type="file"
          />
          <input
            accept="image/svg+xml"
            hidden
            multiple
            onChange={selectTagSpacesBackup}
            ref={backupInputRef}
            type="file"
            webkitdirectory=""
          />
          <input
            accept="application/json,.json"
            hidden
            onChange={selectOrganizationRestore}
            ref={organizationRestoreInputRef}
            type="file"
          />
          <button onClick={() => inputRef.current?.click()} type="button">
            <ImagePlus aria-hidden="true" size={16} /> Add Assets
          </button>
          <button onClick={() => backupInputRef.current?.click()} type="button">
            Review TagSpaces backup
          </button>
          {onClose ? (
            <button className="button--quiet" onClick={onClose} type="button">
              <X aria-hidden="true" size={16} /> Close
            </button>
          ) : null}
        </div>
      </header>

      <div className="scene-asset-manager__filters">
        <label>
          <span className="sr-only">Search assets</span>
          <input
            onChange={(event) => changeFilter("query", event.target.value)}
            placeholder="Search name, tags, or style"
            type="search"
            value={filters.query}
          />
        </label>
        <select
          aria-label="Primary group"
          onChange={(event) => changeFilter("categoryId", event.target.value)}
          value={filters.categoryId}
        >
          <option value="all">All categories</option>
          {filterValues.categories.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <input
          aria-label="Asset subcategory"
          placeholder="Subcategory"
          value={filters.subcategoryId ?? ""}
          onChange={(event) => changeFilter("subcategoryId", event.target.value)}
        />
        <select
          aria-label="Resource role"
          onChange={(event) => changeFilter("role", event.target.value)}
          value={filters.role ?? ""}
        >
          <option value="">All roles</option>
          {[
            "icon",
            "image",
            "background",
            "worksheet",
            "handout",
            "reference",
            "activity",
            "template",
            "session resource",
          ].map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>
        <select
          aria-label="File type"
          onChange={(event) => changeFilter("mimeType", event.target.value)}
          value={filters.mimeType ?? ""}
        >
          <option value="">All file types</option>
          {[
            "image/svg+xml",
            "image/png",
            "image/jpeg",
            "image/webp",
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "text/plain",
            "text/markdown",
          ].map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <select
          aria-label="Asset tag"
          onChange={(event) => changeFilter("tag", event.target.value)}
          value={filters.tag}
        >
          <option value="">All tags</option>
          {filterValues.tags.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          aria-label="Asset style"
          onChange={(event) => changeFilter("style", event.target.value)}
          value={filters.style}
        >
          <option value="">All styles</option>
          {filterValues.styles.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          aria-label="Asset type"
          onChange={(event) => changeFilter("assetType", event.target.value)}
          value={filters.assetType}
        >
          <option value="">All types</option>
          {filterValues.types.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          aria-label="Favorites"
          onChange={(event) => changeFilter("favorite", event.target.value)}
          value={filters.favorite}
        >
          <option value="">Any favorite status</option>
          <option value="yes">Favorites</option>
          <option value="no">Not favorites</option>
        </select>
        <label className="scene-asset-manager__archived">
          <input
            checked={filters.archived}
            onChange={(event) => changeFilter("archived", event.target.checked)}
            type="checkbox"
          />{" "}
          Archived
        </label>
        <label className="scene-asset-manager__archived">
          <input
            checked={filters.recentlyAdded ?? false}
            onChange={(event) => changeFilter("recentlyAdded", event.target.checked)}
            type="checkbox"
          />{" "}
          Recently added
        </label>
        <label className="scene-asset-manager__archived">
          <input
            checked={filters.untagged ?? false}
            onChange={(event) => changeFilter("untagged", event.target.checked)}
            type="checkbox"
          />{" "}
          Untagged
        </label>
        <label className="scene-asset-manager__archived">
          <input
            checked={filters.uncategorized ?? false}
            onChange={(event) => changeFilter("uncategorized", event.target.checked)}
            type="checkbox"
          />{" "}
          Uncategorized
        </label>
      </div>

      <div className="scene-asset-organization-status" aria-label="Organization status">
        {[
          ["all", "All"],
          ["needs-organization", "Needs Organization"],
          ["organized", "Organized"],
        ].map(([value, label]) => (
          <button
            aria-pressed={filters.organizationStatus === value}
            key={value}
            onClick={() => changeFilter("organizationStatus", value)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      <nav className="scene-asset-groups" aria-label="Broad classifications">
        <span className="scene-asset-groups__label">Broad</span>
        {RESOURCE_LIBRARY_BROAD_CLASSIFICATIONS.map((name) => (
          <details className="scene-asset-group" key={name}>
            <summary
              aria-label={`${name} Broad group; expand for subfolders or drop resources here`}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => void dropIntoOrganization(event, name)}
            >
              {name}
            </summary>
            <div className="scene-asset-group__destinations">
              <button
                aria-label={`${name} Broad group; drop resources here`}
                className={filters.categoryId === name ? "is-active" : ""}
                onClick={() => changeFilter("categoryId", name)}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => void dropIntoOrganization(event, name)}
                type="button"
              >
                {name} (top level)
              </button>
              {RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY[name].map((subcategory) => (
                <button
                  aria-label={`${subcategory} subfolder under ${name}; drop resources here`}
                  key={subcategory}
                  onClick={() => {
                    setPage(1);
                    setFilters((current) => ({
                      ...current,
                      categoryId: name,
                      subcategoryId: subcategory,
                    }));
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                  }}
                  onDrop={(event) => void dropIntoOrganization(event, name, subcategory)}
                  type="button"
                >
                  {subcategory}
                </button>
              ))}
            </div>
          </details>
        ))}
      </nav>

      <div className="scene-asset-manager__body">
        <div className="scene-asset-manager__library">
          <div className="scene-asset-manager__bulkbar">
            <span>
              {total
                ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`
                : "0 assets"}{" "}
              · {selected.length} selected
            </span>
            <button
              onClick={() => {
                setSelectedAssetsById((current) => {
                  const next = new Map(current);
                  assets.forEach((asset) => next.set(asset.id, asset));
                  return next;
                });
                setSelectedIds((ids) => [
                  ...new Set([...ids, ...assets.map(({ id }) => id)]),
                ]);
              }}
              type="button"
            >
              Select page
            </button>
            <button onClick={() => setSelectedIds([])} type="button">
              Clear selection
            </button>
            <button onClick={selectNextUntagged} type="button">
              Next untagged
            </button>
            <button onClick={selectNextUncategorized} type="button">
              Next uncategorized
            </button>
            <button
              disabled={!selected.length}
              onClick={() => void runTagSpacesPreview()}
              type="button"
            >
              Review TagSpaces tags
            </button>
            <button
              onClick={() => setView((current) => (current === "grid" ? "list" : "grid"))}
              type="button"
            >
              {view === "grid" ? "List view" : "Grid view"}
            </button>
            <button
              disabled={!selected.length}
              onClick={() => void safeBulkEdit({ favorite: true })}
              type="button"
            >
              <Heart aria-hidden="true" size={15} /> Favorite
            </button>
            <button
              disabled={!selected.length}
              onClick={() => void safeBulkEdit({ archived: !filters.archived })}
              type="button"
            >
              <Archive aria-hidden="true" size={15} />{" "}
              {filters.archived ? "Restore" : "Archive"}
            </button>
            <button
              disabled={!selected.length}
              onClick={() => void deleteSelected()}
              type="button"
            >
              <Trash2 aria-hidden="true" size={15} /> Delete imported
            </button>
          </div>
          <div className={`scene-asset-manager__grid scene-asset-manager__grid--${view}`}>
            {assets.map((asset) => (
              <article
                className={selectedIds.includes(asset.id) ? "is-selected" : ""}
                draggable
                key={asset.id}
                onDragStart={(event) => startOrganizationDrag(asset, event)}
              >
                <label className="scene-asset-manager__select">
                  <input
                    checked={selectedIds.includes(asset.id)}
                    onClick={(event) => {
                      selectCheckbox({
                        assetId: asset.id,
                        checked: event.currentTarget.checked,
                        shiftKey: event.shiftKey,
                        metaKey: event.metaKey,
                        ctrlKey: event.ctrlKey,
                      });
                    }}
                    onChange={() => {}}
                    type="checkbox"
                  />
                  <span className="sr-only">Select {asset.label}</span>
                  <CheckSquare aria-hidden="true" size={16} />
                </label>
                <button
                  id={`resource-${asset.id}`}
                  onClick={(event) => selectAsset(asset, event)}
                  type="button"
                >
                  <WorkspaceAssetImage
                    assetId={asset.id}
                    decorative
                    label={asset.label}
                  />
                  <strong>{asset.label}</strong>
                </button>
                <small>
                  {asset.origin === "built-in" ? "Curated" : "Imported"}
                  {asset.background ? " · Background" : ""}
                </small>
                <small
                  className={`scene-asset-manager__metadata-status ${
                    !asset.categoryId || asset.categoryId === "uncategorized"
                      ? "is-needs-organization"
                      : asset.tags.length
                        ? "is-organized-tagged"
                        : "is-organized-untagged"
                  }`}
                >
                  {asset.categoryId && asset.categoryId !== "uncategorized"
                    ? `Organized · ${asset.categoryId}${asset.subcategoryId ? ` / ${asset.subcategoryId}` : ""}`
                    : "Needs organization"}
                  {asset.tags.length
                    ? ` · ${asset.tags.length} tag${asset.tags.length === 1 ? "" : "s"}`
                    : " · Untagged"}
                </small>
              </article>
            ))}
          </div>
          <nav className="scene-asset-pagination" aria-label="Asset pages">
            <button
              disabled={page === 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <button
              disabled={page >= Math.max(1, Math.ceil(total / pageSize))}
              onClick={() => setPage((current) => current + 1)}
              type="button"
            >
              Next
            </button>
          </nav>
        </div>

        <aside className="scene-asset-inspector" aria-label="Asset details">
          {selected.length ? (
            <BulkInspector
              broadHierarchy={RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY}
              onApply={(changes) => void safeBulkEdit(changes)}
              onTags={(tags, remove) =>
                void safeBulkEdit(remove ? { removeTags: tags } : { addTags: tags })
              }
              onCreateTags={(tags) => void createTags(tags)}
              tagSets={taxonomy.filter(
                (item) => item.kind === "tag-set" && !item.archived
              )}
              onApplyTagSet={(tagSet) => void applyTagSet(tagSet)}
              roleSuggestions={[
                "icon",
                "image",
                "background",
                "worksheet",
                "handout",
                "reference",
                "activity",
                "template",
                "session resource",
                ...taxonomy
                  .filter((item) => item.kind === "role" && !item.archived)
                  .map((item) => item.name),
              ]}
              selected={selected}
              styleSuggestions={filterValues.styles}
              tagSuggestions={taggingTagSuggestions}
            />
          ) : metadataDraft ? (
            <>
              <div className="scene-asset-inspector__heading">
                <PencilLine aria-hidden="true" size={18} />
                <h3>Details</h3>
              </div>
              <label>
                Name
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      displayName: event.target.value,
                    }))
                  }
                  value={metadataDraft.displayName}
                />
              </label>
              <label>
                Primary Group
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      categoryId: event.target.value,
                    }))
                  }
                  value={metadataDraft.categoryId}
                />
              </label>
              <label>
                Subcategory
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      subcategoryId: event.target.value,
                    }))
                  }
                  value={metadataDraft.subcategoryId ?? ""}
                />
              </label>
              <label>
                Tags (cross-listing)
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      tags: event.target.value
                        .split(",")
                        .map((tag) => tag.trim())
                        .filter(Boolean),
                    }))
                  }
                  value={tagsText(metadataDraft.tags)}
                />
              </label>
              <label>
                Style
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      style: event.target.value,
                    }))
                  }
                  value={metadataDraft.style}
                />
              </label>
              <label>
                Asset type
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      assetType: event.target.value,
                    }))
                  }
                  value={metadataDraft.assetType}
                />
              </label>
              <label>
                Notes
                <textarea
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      notes: event.target.value,
                    }))
                  }
                  value={metadataDraft.notes ?? ""}
                />
              </label>
              <label>
                Roles
                <input
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      roles: event.target.value
                        .split(",")
                        .map((role) => role.trim())
                        .filter(Boolean),
                    }))
                  }
                  value={tagsText(metadataDraft.roles ?? [])}
                />
              </label>
              <label>
                <input
                  checked={metadataDraft.favorite}
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      favorite: event.target.checked,
                    }))
                  }
                  type="checkbox"
                />{" "}
                Favorite
              </label>
              <label>
                <input
                  checked={metadataDraft.background}
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      background: event.target.checked,
                    }))
                  }
                  type="checkbox"
                />{" "}
                Reusable background
              </label>
              <label>
                <input
                  checked={metadataDraft.archived ?? false}
                  onChange={(event) =>
                    setMetadataDraft((current) => ({
                      ...current,
                      archived: event.target.checked,
                    }))
                  }
                  type="checkbox"
                />{" "}
                Archived
              </label>
              <p className="scene-asset-inspector__source">
                {metadataDraft.origin === "built-in"
                  ? "Built-in curated asset — original file stays unchanged."
                  : "App-managed imported copy — stored in this browser."}
              </p>
              <button onClick={() => void saveInspector()} type="button">
                Save details
              </button>
            </>
          ) : (
            <p>Select one asset to edit its details, or several for a bulk update.</p>
          )}
        </aside>
      </div>
      {status ? (
        <p className="scene-asset-manager__status" role="status">
          {status}
        </p>
      ) : null}
      {isScanningBackup ? (
        <p className="scene-asset-manager__status" role="status">
          Scanning backup… This can take a little while for a large folder.
        </p>
      ) : null}
      <TaxonomyManager
        taxonomy={taxonomy}
        onRefresh={refreshTaxonomy}
        selected={selected}
        onApplyTagSet={(tagSet) => void applyTagSet(tagSet)}
      />
      <OrganizationBackupPanel
        exportBackup={organizationExport}
        onApplyRestore={() => void applyOrganizationRestore()}
        onConfirmRestore={setOrganizationRestoreConfirmed}
        onDownload={downloadOrganizationExport}
        onPreviewExport={() => void previewOrganizationExport()}
        onSelectRestore={() => organizationRestoreInputRef.current?.click()}
        restoreConfirmed={organizationRestoreConfirmed}
        restorePreview={organizationRestore}
      />
      {tagSpacesPreview.length ? (
        <TagSpacesReview
          preview={tagSpacesPreview}
          onApply={applyTagSpaces}
          onChange={setTagSpacesPreview}
        />
      ) : null}
      {backupTagSpacesReview ? (
        <BackupTagSpacesReview
          review={backupTagSpacesReview}
          onApply={(candidates) => void applyTagSpacesBackup(candidates)}
          onCancel={() => setBackupTagSpacesReview(null)}
          onChange={setBackupTagSpacesReview}
        />
      ) : null}
    </section>
  );
}

function OrganizationBackupPanel({
  exportBackup,
  onApplyRestore,
  onConfirmRestore,
  onDownload,
  onPreviewExport,
  onSelectRestore,
  restoreConfirmed,
  restorePreview,
}) {
  return (
    <details className="scene-asset-organization-backup">
      <summary>Back up or restore library organization</summary>
      <div className="scene-asset-organization-backup__content">
        <p>
          This metadata-only JSON includes curated organization, taxonomy, and saved tag
          sets. Imported asset file bytes are not portable and are not included.
        </p>
        <div className="scene-asset-organization-backup__actions">
          <button onClick={onPreviewExport} type="button">
            Preview JSON export
          </button>
          <button onClick={onSelectRestore} type="button">
            Select JSON to restore
          </button>
        </div>
        {exportBackup ? (
          <section aria-label="Organization export preview">
            <h3>Export preview</h3>
            <p>
              {exportBackup.curatedMetadata.length} curated metadata record
              {exportBackup.curatedMetadata.length === 1 ? "" : "s"};{" "}
              {exportBackup.importedMetadata.length} imported metadata record
              {exportBackup.importedMetadata.length === 1 ? "" : "s"};{" "}
              {exportBackup.taxonomy.length} taxonomy entr
              {exportBackup.taxonomy.length === 1 ? "y" : "ies"}, including{" "}
              {exportBackup.taxonomy.filter(({ kind }) => kind === "tag-set").length}{" "}
              saved tag set
              {exportBackup.taxonomy.filter(({ kind }) => kind === "tag-set").length === 1
                ? ""
                : "s"}
              .
            </p>
            <button onClick={onDownload} type="button">
              Download JSON backup
            </button>
          </section>
        ) : null}
        {restorePreview ? (
          <section aria-label="Organization restore preview">
            <h3>Restore preview</h3>
            <ul>
              <li>
                {restorePreview.matchedCurated.length} curated records will restore.
              </li>
              <li>
                {restorePreview.clearedCuratedOverrideIds.length} stale curated override
                {restorePreview.clearedCuratedOverrideIds.length === 1 ? "" : "s"} will
                clear to bundled defaults.
              </li>
              <li>
                {restorePreview.taxonomyCount} taxonomy entries will replace the current
                vocabulary.
              </li>
              <li>{restorePreview.savedTagSetCount} saved tag sets are included.</li>
              <li>
                {restorePreview.matchedImported.length} imported metadata records match
                local assets; {restorePreview.missingImported.length} cannot restore
                because their local file bytes are absent.
              </li>
              <li>
                {restorePreview.unmatchedCurated.length} curated IDs are not present in
                this app version and will be skipped.
              </li>
            </ul>
            <label className="scene-asset-organization-backup__confirmation">
              <input
                checked={restoreConfirmed}
                onChange={(event) => onConfirmRestore(event.target.checked)}
                type="checkbox"
              />
              I reviewed these changes and want to apply this restore.
            </label>
            <button disabled={!restoreConfirmed} onClick={onApplyRestore} type="button">
              Apply organization restore
            </button>
          </section>
        ) : null}
      </div>
    </details>
  );
}

export function BulkInspector({
  broadHierarchy = {},
  onApply,
  onTags,
  onCreateTags,
  onApplyTagSet,
  roleSuggestions = [],
  selected = [],
  styleSuggestions = [],
  tagSets = [],
  tagSuggestions = [],
}) {
  const [tagInput, setTagInput] = useState("");
  const [tagDraft, setTagDraft] = useState([]);
  const [tagSearch, setTagSearch] = useState("");
  const commonCategory =
    selected.length &&
    selected.every(({ categoryId }) => categoryId === selected[0].categoryId)
      ? selected[0].categoryId
      : "";
  const commonSubcategory =
    selected.length &&
    selected.every(({ subcategoryId }) => subcategoryId === selected[0].subcategoryId)
      ? selected[0].subcategoryId
      : "";
  const visibleTags = tagSuggestions.filter((tag) =>
    tag.toLocaleLowerCase().includes(tagSearch.toLocaleLowerCase())
  );

  function allSelectedHave(field, value) {
    return Boolean(
      selected.length &&
      selected.every((asset) =>
        Array.isArray(asset[field])
          ? asset[field].includes(value)
          : asset[field] === value
      )
    );
  }

  function addDraftTag(value = tagInput) {
    const tag = value.trim();
    if (!tag) return;
    setTagDraft((current) => (current.includes(tag) ? current : [...current, tag]));
    setTagInput("");
  }

  function applyTags(remove) {
    if (!tagDraft.length) return;
    if (!remove) onCreateTags?.(tagDraft);
    onTags(tagDraft, remove);
    setTagDraft([]);
  }

  return (
    <div className="scene-asset-tagging-workspace">
      <header>
        <div>
          <p className="eyebrow">Selected-assets workspace</p>
          <h3>
            {selected.length || "Multiple"} asset{selected.length === 1 ? "" : "s"}{" "}
            selected
          </h3>
        </div>
        <strong>Changes apply to all selected</strong>
      </header>

      <section className="scene-asset-tagging-workspace__organization">
        <div className="scene-asset-tagging-workspace__section-heading">
          <span>Organization</span>
          <small>Broad → Subfolder</small>
        </div>
        <div className="scene-asset-choice-chips" aria-label="Broad group choices">
          {Object.keys(broadHierarchy).map((broad) => (
            <button
              aria-pressed={commonCategory === broad}
              key={broad}
              onClick={() => onApply({ categoryId: broad, subcategoryId: null })}
              type="button"
            >
              {broad}
            </button>
          ))}
        </div>
        {commonCategory && broadHierarchy[commonCategory] ? (
          <div
            className="scene-asset-choice-chips scene-asset-choice-chips--subfolders"
            aria-label={`${commonCategory} subfolder choices`}
          >
            {broadHierarchy[commonCategory].map((subcategory) => (
              <button
                aria-pressed={commonSubcategory === subcategory}
                key={subcategory}
                onClick={() =>
                  onApply({ categoryId: commonCategory, subcategoryId: subcategory })
                }
                type="button"
              >
                {subcategory}
              </button>
            ))}
          </div>
        ) : (
          <p>Choose a Broad group to reveal its approved subfolders.</p>
        )}
      </section>

      <section className="scene-asset-tagging-workspace__metadata">
        <div className="scene-asset-tagging-workspace__section-heading">
          <span>Descriptive metadata</span>
          <small>Does not control location</small>
        </div>
        <label className="scene-asset-tag-search">
          Search tags
          <input
            onChange={(event) => setTagSearch(event.target.value)}
            placeholder="Find a tag"
            type="search"
            value={tagSearch}
          />
        </label>
        <div className="scene-asset-choice-chips" aria-label="Tag choices">
          {visibleTags.slice(0, 80).map((tag) => {
            const selectedForAll = allSelectedHave("tags", tag);
            return (
              <button
                aria-pressed={selectedForAll}
                key={tag}
                onClick={() => onTags([tag], selectedForAll)}
                type="button"
              >
                {tag}
              </button>
            );
          })}
        </div>
        <label className="scene-asset-new-tag">
          New tag
          <input
            aria-label="Tag to add or remove"
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addDraftTag();
              }
            }}
            placeholder="Type and press Enter"
            value={tagInput}
          />
        </label>
        {tagDraft.length ? (
          <div className="scene-asset-tag-chips" aria-label="Tags ready to apply">
            {tagDraft.map((tag) => (
              <button
                aria-label={`Remove ${tag}`}
                key={tag}
                onClick={() =>
                  setTagDraft((current) => current.filter((value) => value !== tag))
                }
                type="button"
              >
                {tag} <X aria-hidden="true" size={12} />
              </button>
            ))}
            <button onClick={() => applyTags(false)} type="button">
              Add to all selected
            </button>
          </div>
        ) : null}
        {styleSuggestions.length ? (
          <div>
            <h4>Style</h4>
            <div className="scene-asset-choice-chips" aria-label="Style choices">
              {styleSuggestions.map((style) => (
                <button
                  aria-pressed={allSelectedHave("style", style)}
                  key={style}
                  onClick={() => onApply({ style })}
                  type="button"
                >
                  {style}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div>
          <h4>Roles</h4>
          <div className="scene-asset-choice-chips" aria-label="Role choices">
            {[...new Set(roleSuggestions)].map((role) => {
              const selectedForAll = allSelectedHave("roles", role);
              return (
                <button
                  aria-pressed={selectedForAll}
                  key={role}
                  onClick={() =>
                    onApply(
                      selectedForAll ? { removeRoles: [role] } : { addRoles: [role] }
                    )
                  }
                  type="button"
                >
                  {role}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {tagSets.length ? (
        <div className="scene-asset-tag-sets" aria-label="Saved tag sets">
          <span>Saved sets</span>
          {tagSets.map((tagSet) => (
            <button key={tagSet.id} onClick={() => onApplyTagSet?.(tagSet)} type="button">
              + {tagSet.name}
            </button>
          ))}
        </div>
      ) : null}
      <details className="scene-asset-tagging-workspace__quick-actions">
        <summary>More bulk actions</summary>
        <div>
          <button onClick={() => onApply({ favorite: true })} type="button">
            Favorite selected
          </button>
          <button onClick={() => onApply({ favorite: false })} type="button">
            Unfavorite selected
          </button>
          <button onClick={() => onApply({ archived: true })} type="button">
            Archive selected
          </button>
          <button onClick={() => onApply({ archived: false })} type="button">
            Unarchive selected
          </button>
        </div>
      </details>
    </div>
  );
}

function TaxonomyManager({ taxonomy, onRefresh, selected, onApplyTagSet }) {
  const [kind, setKind] = useState("category");
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editName, setEditName] = useState("");
  const [editTags, setEditTags] = useState("");
  const [removal, setRemoval] = useState(null);
  const [replacement, setReplacement] = useState("");

  function tagList(value) {
    return value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
  }

  async function add() {
    if (!name.trim()) return;
    await resourceLibraryRepository.saveTaxonomy({
      kind,
      name,
      tags: tagList(tags),
    });
    setName("");
    setTags("");
    await onRefresh();
  }

  function beginEdit(item) {
    setEditingId(item.id);
    setEditName(item.name);
    setEditTags((item.tags ?? []).join(", "));
  }

  async function saveEdit(item) {
    const nextName = editName.trim();
    if (!nextName) return;
    await resourceLibraryRepository.saveTaxonomy({
      ...item,
      name: nextName,
      tags: item.kind === "tag-set" ? tagList(editTags) : item.tags,
    });
    setEditingId("");
    await onRefresh();
  }

  async function requestRemoval(item) {
    const usage = await resourceLibraryRepository.getTaxonomyUsage(item.id);
    if (!usage.count) {
      await resourceLibraryRepository.deleteTaxonomy(item.id, {
        archive: item.kind !== "tag-set",
      });
      await onRefresh();
      return;
    }
    setReplacement("");
    setRemoval(usage);
  }

  async function resolveRemoval(action) {
    if (!removal?.item) return;
    if (action === "reassign")
      await resourceLibraryRepository.reassignTaxonomy(removal.item.id, replacement);
    else await resourceLibraryRepository.removeTaxonomyAssignments(removal.item.id);
    setRemoval(null);
    await onRefresh();
  }

  const activeItems = taxonomy.filter((item) => !item.archived);
  const canReassign = ["category", "subcategory", "style"].includes(removal?.item?.kind);

  return (
    <details className="scene-asset-taxonomy">
      <summary>Manage library vocabulary &amp; saved tag sets</summary>
      <div className="scene-asset-taxonomy__content" aria-label="Taxonomy manager">
        <p>Organization is stored as library metadata; original files never change.</p>
        <div className="scene-asset-taxonomy__create">
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            {["category", "subcategory", "tag", "style", "role", "tag-set"].map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              )
            )}
          </select>
          <input
            aria-label="New taxonomy item"
            placeholder={kind === "tag-set" ? "Tag set name" : "New value"}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {kind === "tag-set" ? (
            <input
              aria-label="New tag set tags"
              placeholder="Tags, comma separated"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
            />
          ) : null}
          <button onClick={() => void add()} type="button">
            Add
          </button>
        </div>
        <ul className="scene-asset-taxonomy__list">
          {activeItems.map((item) => (
            <li key={item.id}>
              <span className="scene-asset-taxonomy__kind">{item.kind}</span>
              {editingId === item.id ? (
                <>
                  <input
                    aria-label={`Rename ${item.name}`}
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                  />
                  {item.kind === "tag-set" ? (
                    <input
                      aria-label={`Tags for ${item.name}`}
                      value={editTags}
                      onChange={(event) => setEditTags(event.target.value)}
                    />
                  ) : null}
                  <button onClick={() => void saveEdit(item)} type="button">
                    Save
                  </button>
                  <button onClick={() => setEditingId("")} type="button">
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span>{item.name}</span>
                  {item.kind === "tag-set" && item.tags?.length ? (
                    <small>{item.tags.join(", ")}</small>
                  ) : null}
                  <button onClick={() => beginEdit(item)} type="button">
                    Edit
                  </button>
                  {item.kind === "tag-set" && selected.length ? (
                    <button onClick={() => onApplyTagSet(item)} type="button">
                      Apply
                    </button>
                  ) : null}
                  <button onClick={() => void requestRemoval(item)} type="button">
                    {item.kind === "tag-set" ? "Delete" : "Archive"}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        {removal ? (
          <section className="scene-asset-taxonomy__removal" role="dialog">
            <strong>
              {removal.item.name} is used by {removal.count} resources.
            </strong>
            <p>
              {canReassign
                ? "Reassign those resources before archiving this value."
                : "Remove this value from the affected resources before archiving it."}
            </p>
            {canReassign ? (
              <>
                <input
                  aria-label="Replacement taxonomy value"
                  list={`taxonomy-${removal.item.kind}-values`}
                  placeholder="Replacement value"
                  value={replacement}
                  onChange={(event) => setReplacement(event.target.value)}
                />
                <datalist id={`taxonomy-${removal.item.kind}-values`}>
                  {activeItems
                    .filter(
                      (item) =>
                        item.kind === removal.item.kind && item.id !== removal.item.id
                    )
                    .map((item) => (
                      <option key={item.id} value={item.name} />
                    ))}
                </datalist>
                <button onClick={() => void resolveRemoval("reassign")} type="button">
                  Reassign and archive
                </button>
              </>
            ) : (
              <button onClick={() => void resolveRemoval("remove")} type="button">
                Remove from resources and archive
              </button>
            )}
            <button onClick={() => setRemoval(null)} type="button">
              Cancel
            </button>
          </section>
        ) : null}
      </div>
    </details>
  );
}

export function TagSpacesReview({ preview, onApply, onChange }) {
  return (
    <section className="scene-asset-taxonomy" aria-label="TagSpaces review">
      <h3>TagSpaces recovery review</h3>
      <p>Review only — no files or metadata are changed here.</p>
      {preview.map((item, index) => (
        <article key={item.id}>
          <label>
            <input
              checked={item.selected !== false}
              onChange={(event) =>
                onChange((items) =>
                  items.map((candidate, candidateIndex) =>
                    candidateIndex === index
                      ? { ...candidate, selected: event.target.checked }
                      : candidate
                  )
                )
              }
              type="checkbox"
            />{" "}
            Select candidate
          </label>
          <strong>{item.filename}</strong>
          <div>
            {item.tags.map((tag) => (
              <label key={tag}>
                <input
                  checked={item.tags.includes(tag)}
                  onChange={() =>
                    onChange((items) =>
                      items.map((candidate, candidateIndex) =>
                        candidateIndex === index
                          ? {
                              ...candidate,
                              tags: candidate.tags.filter((value) => value !== tag),
                            }
                          : candidate
                      )
                    )
                  }
                  type="checkbox"
                />{" "}
                {tag}
              </label>
            ))}
          </div>
          <button onClick={() => void onApply([item])} type="button">
            Apply Selected
          </button>
        </article>
      ))}
      <button
        onClick={() => void onApply(preview.filter((item) => item.selected !== false))}
        type="button"
      >
        Apply All Reviewed
      </button>
    </section>
  );
}

export function BackupTagSpacesReview({ review, onApply, onCancel, onChange }) {
  const { ambiguous, candidates, stats, unmatched } = review;
  function updateCandidate(index, changes) {
    onChange((current) => {
      const nextCandidates = current.candidates.map((candidate, candidateIndex) => {
        if (candidateIndex !== index) return candidate;
        const next = { ...candidate, ...changes };
        return {
          ...next,
          resultingTags: Array.from(
            new Set([...(next.currentTags ?? []), ...(next.proposedTags ?? [])])
          ),
        };
      });
      return { ...current, candidates: nextCandidates };
    });
  }

  const selected = candidates.filter((candidate) => candidate.selected !== false);
  return (
    <section
      className="scene-asset-taxonomy scene-asset-backup-review"
      aria-label="TagSpaces backup review"
    >
      <h3>TagSpaces backup tag review</h3>
      <p>
        Metadata-only review. Backup and curated SVG files remain untouched until you
        explicitly apply approved tags.
      </p>
      <div className="scene-asset-backup-review__counts">
        <span>{stats.scanned} scanned</span>
        <span>{stats.matched} matched</span>
        <span>{stats.unmatched} unmatched</span>
        <span>{stats.ambiguous} ambiguous</span>
        <span>{stats.resourcesWithProposedTags} resources with tags</span>
        <span>{stats.proposedAssignments} proposed assignments</span>
      </div>
      <div className="scene-asset-backup-review__list">
        {candidates.map((candidate, index) => (
          <article key={`${candidate.id}-${candidate.filename}`}>
            <label>
              <input
                checked={candidate.selected !== false}
                onChange={(event) =>
                  updateCandidate(index, { selected: event.target.checked })
                }
                type="checkbox"
              />{" "}
              Include resource
            </label>
            <WorkspaceAssetImage
              assetId={candidate.id}
              decorative
              label={candidate.displayName}
            />
            <div>
              <strong>{candidate.displayName}</strong>
              <small>Backup: {candidate.filename}</small>
              <small>Existing: {candidate.currentTags.join(", ") || "None"}</small>
              <div
                className="scene-asset-tag-chips"
                aria-label={`Proposed tags for ${candidate.displayName}`}
              >
                {(candidate.allProposedTags ?? candidate.proposedTags).map((tag) => (
                  <label key={tag}>
                    <input
                      checked={candidate.proposedTags.includes(tag)}
                      onChange={(event) => {
                        const proposedTags = event.target.checked
                          ? Array.from(new Set([...candidate.proposedTags, tag]))
                          : candidate.proposedTags.filter((value) => value !== tag);
                        updateCandidate(index, { proposedTags });
                      }}
                      type="checkbox"
                    />{" "}
                    {tag}
                  </label>
                ))}
              </div>
              <small>Result: {candidate.resultingTags.join(", ") || "None"}</small>
            </div>
          </article>
        ))}
      </div>
      {unmatched.length || ambiguous.length ? (
        <details className="scene-asset-backup-review__exceptions">
          <summary>Unmatched and ambiguous backup files</summary>
          {unmatched.map((item) => (
            <p key={`unmatched-${item.filename}`}>Unmatched: {item.filename}</p>
          ))}
          {ambiguous.map((item) => (
            <p key={`ambiguous-${item.filename}`}>Ambiguous: {item.filename}</p>
          ))}
        </details>
      ) : null}
      <div className="scene-asset-bulk-inspector__actions">
        <button
          disabled={!selected.length}
          onClick={() => onApply(selected)}
          type="button"
        >
          Apply Selected
        </button>
        <button
          disabled={!selected.length}
          onClick={() => onApply(selected)}
          type="button"
        >
          Apply All Reviewed
        </button>
        <button onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </section>
  );
}
