import { describe, expect, it } from "vitest";

import {
  parseBackupFilename,
  scanTagSpacesBackupFiles,
} from "./tagSpacesBackupImport";

const curatedEntries = [
  { id: "curated-park", label: "Park", relativePath: "Places/park03.svg" },
  { id: "curated-rangoli", label: "Rangoli", relativePath: "Culture/rangoli01.svg" },
];
const resources = [
  { id: "curated-park", displayName: "Park", tags: ["outdoor"] },
  { id: "curated-rangoli", displayName: "Rangoli", tags: [] },
];

describe("TagSpaces backup metadata scanner", () => {
  it("parses only bracketed TagSpaces tags, never the base filename", () => {
    expect(parseBackupFilename("park03[places buildings].svg")).toEqual([
      "places",
      "buildings",
    ]);
    expect(parseBackupFilename("comicbook01.svg")).toEqual([]);
  });

  it("uses exact content identity, preserves tags, and leaves uncertain files out of review", async () => {
    const files = [
      new File(["park"], "park03[places outdoor].svg", { type: "image/svg+xml" }),
      new File(["rangoli"], "rangoli01[culture].svg", { type: "image/svg+xml" }),
      new File(["none"], "comicbook01[school work].svg", { type: "image/svg+xml" }),
      new File(["same"], "duplicate[ignored].svg", { type: "image/svg+xml" }),
    ];
    const review = await scanTagSpacesBackupFiles({
      files,
      curatedEntries,
      identityIndex: {
        hashes: {
          park: ["Places/park03.svg"],
          rangoli: ["Culture/rangoli01.svg"],
          same: ["Places/park03.svg", "Culture/rangoli01.svg"],
        },
      },
      resources,
      hashFile: async (file) => (await file.text()),
    });
    expect(review.candidates).toHaveLength(2);
    expect(review.candidates[0]).toMatchObject({
      id: "curated-park",
      proposedTags: ["places", "outdoor"],
      resultingTags: ["outdoor", "places"],
    });
    expect(review.stats).toMatchObject({
      scanned: 4,
      matched: 2,
      unmatched: 1,
      ambiguous: 1,
      resourcesWithProposedTags: 2,
      proposedAssignments: 3,
    });
    expect(review.unmatched[0].filename).toContain("comicbook01");
    expect(review.ambiguous[0].filename).toContain("duplicate");
  });
});
