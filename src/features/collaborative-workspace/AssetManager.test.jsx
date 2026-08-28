import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { BulkInspector } from "./AssetManager";

const selected = [
  {
    id: "one",
    categoryId: "Person",
    subcategoryId: "Adult",
    tags: ["portrait"],
    roles: ["icon"],
    style: "curated",
  },
  {
    id: "two",
    categoryId: "Person",
    subcategoryId: "Adult",
    tags: ["portrait", "calming"],
    roles: ["icon", "background"],
    style: "curated",
  },
];

describe("Resource Library selected-assets workspace", () => {
  it("shows selection scope and applies Broad or subfolder organization to all", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <BulkInspector
        broadHierarchy={{ Person: ["Adult", "Child"], Animal: ["Pet / Domestic"] }}
        onApply={onApply}
        onTags={vi.fn()}
        selected={selected}
      />
    );

    expect(screen.getByText("2 assets selected")).toBeVisible();
    expect(screen.getByText("Changes apply to all selected")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Animal" }));
    expect(onApply).toHaveBeenCalledWith({ categoryId: "Animal", subcategoryId: null });
    await user.click(screen.getByRole("button", { name: "Child" }));
    expect(onApply).toHaveBeenCalledWith({
      categoryId: "Person",
      subcategoryId: "Child",
    });
  });

  it("searches and toggles descriptive tag chips without changing organization", async () => {
    const user = userEvent.setup();
    const onTags = vi.fn();
    render(
      <BulkInspector
        onApply={vi.fn()}
        onTags={onTags}
        selected={selected}
        tagSuggestions={["portrait", "calming", "outdoor"]}
      />
    );

    expect(screen.getByRole("button", { name: "portrait" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await user.click(screen.getByRole("button", { name: "portrait" }));
    expect(onTags).toHaveBeenCalledWith(["portrait"], true);
    await user.type(screen.getByLabelText("Search tags"), "out");
    expect(screen.getByRole("button", { name: "outdoor" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "calming" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "outdoor" }));
    expect(onTags).toHaveBeenLastCalledWith(["outdoor"], false);
  });

  it("adds new tags and toggles role and style chips", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onTags = vi.fn();
    const onCreateTags = vi.fn();
    render(
      <BulkInspector
        onApply={onApply}
        onCreateTags={onCreateTags}
        onTags={onTags}
        roleSuggestions={["icon", "background", "worksheet"]}
        selected={selected}
        styleSuggestions={["curated", "playful"]}
      />
    );

    await user.type(screen.getByLabelText("Tag to add or remove"), "new-tag{Enter}");
    await user.click(screen.getByRole("button", { name: "Add to all selected" }));
    expect(onCreateTags).toHaveBeenCalledWith(["new-tag"]);
    expect(onTags).toHaveBeenCalledWith(["new-tag"], false);
    await user.click(screen.getByRole("button", { name: "icon" }));
    expect(onApply).toHaveBeenCalledWith({ removeRoles: ["icon"] });
    await user.click(screen.getByRole("button", { name: "worksheet" }));
    expect(onApply).toHaveBeenCalledWith({ addRoles: ["worksheet"] });
    await user.click(screen.getByRole("button", { name: "playful" }));
    expect(onApply).toHaveBeenCalledWith({ style: "playful" });
  });

  it("keeps saved sets and secondary lifecycle actions available", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onApplyTagSet = vi.fn();
    render(
      <BulkInspector
        onApply={onApply}
        onApplyTagSet={onApplyTagSet}
        onTags={vi.fn()}
        selected={selected}
        tagSets={[{ id: "dog-set", name: "Dog", tags: ["animal", "dog"] }]}
      />
    );
    await user.click(screen.getByRole("button", { name: "+ Dog" }));
    expect(onApplyTagSet).toHaveBeenCalledWith({
      id: "dog-set",
      name: "Dog",
      tags: ["animal", "dog"],
    });
    await user.click(screen.getByText("More bulk actions"));
    await user.click(screen.getByRole("button", { name: "Favorite selected" }));
    await user.click(screen.getByRole("button", { name: "Archive selected" }));
    expect(onApply).toHaveBeenCalledWith({ favorite: true });
    expect(onApply).toHaveBeenCalledWith({ archived: true });
  });
});
