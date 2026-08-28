import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("./sceneAssetManagerRepository", () => ({
  sceneAssetManagerRepository: {
    browse: vi.fn().mockResolvedValue({
      assets: ["one", "two", "three"].map((id) => ({
        id,
        label: id,
        displayName: id,
        tags: [],
        origin: "built-in",
        roles: ["icon"],
        categoryId: id === "three" ? "Animals" : "uncategorized",
      })),
      total: 3,
    }),
    listFilterValues: vi
      .fn()
      .mockResolvedValue({ categories: [], styles: [], tags: [], types: [] }),
  },
}));
vi.mock("../../lib/data/resourceLibraryRepository", () => ({
  RESOURCE_LIBRARY_BROAD_CLASSIFICATIONS: ["Person", "Animal"],
  RESOURCE_LIBRARY_SUBFOLDER_HIERARCHY: {
    Person: ["Child"],
    Animal: ["Pet / Domestic"],
  },
  resourceLibraryRepository: {
    bulkEdit: vi.fn().mockResolvedValue(undefined),
    ensureBroadClassifications: vi.fn().mockResolvedValue([]),
    listTaxonomy: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock("./WorkspaceAssetImage", () => ({
  default: ({ label }) => <span>{label}</span>,
}));

import AssetManager from "./AssetManager";
import { sceneAssetManagerRepository } from "./sceneAssetManagerRepository";
import { resourceLibraryRepository } from "../../lib/data/resourceLibraryRepository";

describe("Resource Library selection", () => {
  it("selects visible resources and clears selection", async () => {
    const user = userEvent.setup();
    render(<AssetManager />);
    await screen.findAllByText("one");
    await user.click(screen.getByRole("button", { name: "Select page" }));
    expect(screen.getByText(/3 selected/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByText(/0 selected/)).toBeVisible();
  });

  it("uses checkbox Shift and Ctrl selection from either anchor", async () => {
    render(<AssetManager />);
    await screen.findAllByText("one");
    const one = screen.getByLabelText("Select one");
    const two = screen.getByLabelText("Select two");
    const three = screen.getByLabelText("Select three");
    fireEvent.click(one);
    fireEvent.click(three, { shiftKey: true });
    expect(one).toBeChecked();
    expect(two).toBeChecked();
    expect(three).toBeChecked();
    fireEvent.click(two, { ctrlKey: true });
    expect(one).toBeChecked();
    expect(two).not.toBeChecked();
    expect(three).toBeChecked();
  });

  it("adds and removes checkbox selections without requiring a modifier key", async () => {
    const user = userEvent.setup();
    render(<AssetManager />);
    await screen.findAllByText("one");
    const one = screen.getByLabelText("Select one");
    const two = screen.getByLabelText("Select two");

    await user.click(one);
    await user.click(two);
    expect(one).toBeChecked();
    expect(two).toBeChecked();
    expect(screen.getByText(/2 selected/)).toBeVisible();

    await user.click(one);
    expect(one).not.toBeChecked();
    expect(two).toBeChecked();
    expect(screen.getByText(/1 selected/)).toBeVisible();
  });

  it("shows the visual selected-assets tagging workspace for one asset", async () => {
    const user = userEvent.setup();
    render(<AssetManager />);
    await screen.findAllByText("one");
    await user.click(screen.getByLabelText("Select one"));

    expect(screen.getByText("1 asset selected")).toBeVisible();
    expect(screen.getByLabelText("Broad group choices")).toBeVisible();
    expect(screen.getByLabelText("Tag choices")).toBeVisible();
  });

  it("moves a dragged resource into a Broad group by updating organization metadata", async () => {
    render(<AssetManager />);
    await screen.findAllByText("one");
    const card = screen.getByText("one", { selector: "strong" }).closest("article");
    const group = screen.getByLabelText(
      "Animal Broad group; expand for subfolders or drop resources here"
    );
    const data = new Map();
    const dataTransfer = {
      dropEffect: "none",
      effectAllowed: "none",
      getData: (type) => data.get(type) ?? "",
      setData: (type, value) => data.set(type, value),
    };

    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.drop(group, { dataTransfer });

    await vi.waitFor(() =>
      expect(resourceLibraryRepository.bulkEdit).toHaveBeenCalledWith(
        [expect.objectContaining({ id: "one" })],
        { categoryId: "Animal", subcategoryId: null }
      )
    );
  });

  it("moves a dragged resource into a subfolder and sets both organization levels", async () => {
    render(<AssetManager />);
    await screen.findAllByText("one");
    const card = screen.getByText("one", { selector: "strong" }).closest("article");
    await userEvent.click(screen.getByText("Animal", { selector: "summary" }));
    const subfolder = screen.getByRole("button", {
      name: "Pet / Domestic subfolder under Animal; drop resources here",
    });
    const data = new Map();
    const dataTransfer = {
      dropEffect: "none",
      effectAllowed: "none",
      getData: (type) => data.get(type) ?? "",
      setData: (type, value) => data.set(type, value),
    };

    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.drop(subfolder, { dataTransfer });

    await vi.waitFor(() =>
      expect(resourceLibraryRepository.bulkEdit).toHaveBeenCalledWith(
        [expect.objectContaining({ id: "one" })],
        { categoryId: "Animal", subcategoryId: "Pet / Domestic" }
      )
    );
  });

  it("moves through uncategorized resources and wraps without changing filters", async () => {
    const user = userEvent.setup();
    render(<AssetManager />);
    await screen.findAllByText("one");
    const one = screen.getByLabelText("Select one");
    const two = screen.getByLabelText("Select two");
    await user.click(screen.getByRole("button", { name: "Next uncategorized" }));
    expect(one).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Next uncategorized" }));
    expect(two).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Next uncategorized" }));
    expect(one).toBeChecked();
    expect(screen.getByLabelText("Uncategorized")).not.toBeChecked();
  });

  it("paginates 500 at a time, preserves selection, and resets filters to page one", async () => {
    const user = userEvent.setup();
    const pageOne = {
      assets: [
        {
          id: "page-one",
          label: "page-one",
          displayName: "page-one",
          tags: [],
          origin: "built-in",
          roles: ["icon"],
          categoryId: "uncategorized",
        },
      ],
      total: 501,
    };
    const pageTwo = {
      assets: [
        {
          id: "page-two",
          label: "page-two",
          displayName: "page-two",
          tags: ["reviewed"],
          origin: "built-in",
          roles: ["icon"],
          categoryId: "Animal",
          subcategoryId: "Pet / Domestic",
        },
      ],
      total: 501,
    };
    vi.mocked(sceneAssetManagerRepository.browse).mockImplementation(
      async ({ offset, organizationStatus }) => {
        if (organizationStatus === "organized") return { ...pageTwo, total: 1 };
        return offset === 500 ? pageTwo : pageOne;
      }
    );

    render(<AssetManager />);
    await screen.findByText(/1–500 of 501/);
    await user.click(screen.getByLabelText("Select page-one"));
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText(/501–501 of 501/)).toBeVisible();
    expect(screen.getByText(/1 selected/)).toBeVisible();
    expect(screen.getByText(/Organized · Animal \/ Pet \/ Domestic/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Organized" }));

    await vi.waitFor(() =>
      expect(sceneAssetManagerRepository.browse).toHaveBeenLastCalledWith(
        expect.objectContaining({
          limit: 500,
          offset: 0,
          organizationStatus: "organized",
        })
      )
    );
    expect(screen.getByText(/1 selected/)).toBeVisible();
  });
});
