import { parseTagSpacesFilename } from "../../lib/data/resourceLibraryRepository";

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

export async function sha256File(file) {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer()
  );
  return toHex(digest);
}

async function mapWithConcurrency(values, worker, limit = 12) {
  const results = Array(values.length);
  let nextIndex = 0;
  async function run() {
    while (nextIndex < values.length) {
      const index = nextIndex++;
      results[index] = await worker(values[index]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, () => run())
  );
  return results;
}

export function parseBackupFilename(filename) {
  // The existing parser intentionally considers only bracketed TagSpaces text.
  return parseTagSpacesFilename(filename).tags;
}

export async function scanTagSpacesBackupFiles({
  files,
  curatedEntries,
  identityIndex,
  resources,
  hashFile = sha256File,
}) {
  const entryByPath = new Map(
    curatedEntries.map((entry) => [entry.relativePath, entry])
  );
  const resourceById = new Map(resources.map((resource) => [resource.id, resource]));
  const svgFiles = Array.from(files ?? []).filter(
    (file) => file.name.toLowerCase().endsWith(".svg")
  );
  const results = await mapWithConcurrency(svgFiles, async (file) => {
      const filename = file.name;
      const proposedTags = parseBackupFilename(filename);
      const paths = identityIndex.hashes?.[await hashFile(file)] ?? [];
      if (!paths.length)
        return { filename, proposedTags, status: "unmatched", selected: false };
      if (paths.length !== 1)
        return { filename, proposedTags, status: "ambiguous", selected: false };
      const entry = entryByPath.get(paths[0]);
      const resource = entry ? resourceById.get(entry.id) : null;
      if (!entry || !resource)
        return { filename, proposedTags, status: "unmatched", selected: false };
      const tags = Array.from(new Set(proposedTags));
      return {
        id: resource.id,
        filename,
        currentTags: resource.tags ?? [],
        displayName: resource.displayName,
        allProposedTags: tags,
        proposedTags: tags,
        resultingTags: Array.from(new Set([...(resource.tags ?? []), ...tags])),
        selected: tags.length > 0,
        sourcePath: entry.relativePath,
        status: "matched",
      };
  });
  const matched = results.filter((item) => item.status === "matched");
  const review = matched.filter((item) => item.proposedTags.length);
  return {
    candidates: review,
    unmatched: results.filter((item) => item.status === "unmatched"),
    ambiguous: results.filter((item) => item.status === "ambiguous"),
    stats: {
      scanned: svgFiles.length,
      matched: matched.length,
      unmatched: results.filter((item) => item.status === "unmatched").length,
      ambiguous: results.filter((item) => item.status === "ambiguous").length,
      resourcesWithProposedTags: new Set(review.map((item) => item.id)).size,
      proposedAssignments: review.reduce(
        (total, item) => total + item.proposedTags.length,
        0
      ),
    },
  };
}
