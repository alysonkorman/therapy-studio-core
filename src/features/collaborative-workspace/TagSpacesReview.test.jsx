import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { BackupTagSpacesReview, TagSpacesReview } from "./AssetManager";

const candidates = [
  { id: "curated-dog", filename: "dog[animal pet].svg", tags: ["animal", "pet"] },
];

describe("TagSpaces review shell", () => {
  it("renders candidates and apply actions", () => {
    render(<TagSpacesReview preview={candidates} onApply={vi.fn()} onChange={vi.fn()} />);
    expect(screen.getByText("dog[animal pet].svg")).toBeVisible();
    expect(screen.getByText("animal")).toBeVisible();
    expect(screen.getByRole("button", { name: "Apply Selected" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Apply All Reviewed" })).toBeVisible();
  });

  it("keeps candidate and tag choices in local review state", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <TagSpacesReview preview={candidates} onApply={vi.fn()} onChange={onChange} />
    );
    await user.click(screen.getByLabelText("Select candidate"));
    await user.click(screen.getByLabelText("animal"));
    expect(onChange).toHaveBeenCalledTimes(2);
    const tagUpdate = onChange.mock.calls[1][0](candidates);
    expect(tagUpdate[0].tags).toEqual(["pet"]);
  });

  it("applies one candidate or all selected review candidates", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<TagSpacesReview preview={candidates} onApply={onApply} onChange={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Apply Selected" }));
    await user.click(screen.getByRole("button", { name: "Apply All Reviewed" }));
    expect(onApply).toHaveBeenNthCalledWith(1, [candidates[0]]);
    expect(onApply).toHaveBeenNthCalledWith(2, candidates);
  });
});

describe("TagSpaces backup review", () => {
  const review = {
    ambiguous: [],
    candidates: [
      {
        allProposedTags: ["places", "buildings"],
        currentTags: ["outdoor"],
        displayName: "Park",
        filename: "park03[places buildings].svg",
        id: "curated-park",
        proposedTags: ["places", "buildings"],
        resultingTags: ["outdoor", "places", "buildings"],
        selected: true,
        status: "matched",
      },
    ],
    stats: {
      ambiguous: 0,
      matched: 1,
      proposedAssignments: 2,
      resourcesWithProposedTags: 1,
      scanned: 1,
      unmatched: 0,
    },
    unmatched: [],
  };

  it("keeps backup tag choices local until an explicit apply action", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onApply = vi.fn();
    render(
      <BackupTagSpacesReview
        onApply={onApply}
        onCancel={vi.fn()}
        onChange={onChange}
        review={review}
      />
    );
    expect(screen.getByText("Backup: park03[places buildings].svg")).toBeVisible();
    await user.click(screen.getByLabelText("places"));
    expect(onApply).not.toHaveBeenCalled();
    const changed = onChange.mock.calls[0][0](review);
    expect(changed.candidates[0].proposedTags).toEqual(["buildings"]);
    await user.click(screen.getByRole("button", { name: "Apply Selected" }));
    expect(onApply).toHaveBeenCalledWith(review.candidates);
  });
});
