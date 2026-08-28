import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { scanTagSpacesBackupFiles } = vi.hoisted(() => ({
  scanTagSpacesBackupFiles: vi.fn(),
}));

vi.mock("./sceneAssetManagerRepository", () => ({
  sceneAssetManagerRepository: {
    browse: vi.fn().mockResolvedValue({ assets: [], total: 0 }),
    listFilterValues: vi
      .fn()
      .mockResolvedValue({ categories: [], styles: [], tags: [], types: [] }),
  },
}));
vi.mock("../../lib/data/resourceLibraryRepository", () => ({
  RESOURCE_LIBRARY_BROAD_CLASSIFICATIONS: [],
  RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY: {},
  resourceLibraryRepository: {
    browse: vi.fn().mockResolvedValue({ items: [] }),
    ensureBroadClassifications: vi.fn().mockResolvedValue([]),
    listTaxonomy: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock("../../services/icons", () => ({
  getCuratedIconIdentityEntries: vi.fn(() => []),
}));
vi.mock("../resources/tagSpacesBackupImport", () => ({ scanTagSpacesBackupFiles }));
vi.mock("./WorkspaceAssetImage", () => ({ default: () => <span /> }));

import AssetManager from "./AssetManager";

describe("TagSpaces backup folder selection", () => {
  it("snapshots chosen folder files and opens the review state", async () => {
    scanTagSpacesBackupFiles.mockResolvedValueOnce({
      ambiguous: [],
      candidates: [],
      stats: {
        ambiguous: 0,
        matched: 1,
        proposedAssignments: 0,
        resourcesWithProposedTags: 0,
        scanned: 1,
        unmatched: 0,
      },
      unmatched: [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ hashes: {} }) })
    );
    const { container } = render(<AssetManager />);
    const input = container.querySelector("input[webkitdirectory]");
    const file = new File(["svg"], "park03[places].svg", { type: "image/svg+xml" });
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByText("TagSpaces backup tag review");
    expect(scanTagSpacesBackupFiles).toHaveBeenCalledWith(
      expect.objectContaining({ files: [file] })
    );
    expect(screen.getByText(/1 exact matches found/i)).toBeVisible();
  });
});
