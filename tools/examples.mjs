// Purpose: read the example folder the one way every tool reads it, and name a
//   source by its digest.
// Assumes: the chosen directory has index.json metadata by `id` and <id>.metta sources.
// Guarantees: `readExamples` answers index.json's entries in its order, each
//   with its `source` read verbatim; `digest` is the hex SHA-256 of a source's
//   UTF-8 text, so two tools agree on which source a recorded value belongs to
//   [source 2026-09-29T00:28:03+10:00: readExamples reads the selected index and digest hashes UTF-8 source].

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Every example, with its source, in the folder's own order. */
export function readExamples(root, directory = "examples") {
  return JSON.parse(readFileSync(join(root, directory, "index.json"), "utf8")).map((one) => ({
    ...one, source: readFileSync(join(root, directory, `${one.id}.metta`), "utf8"),
  }));
}

/** Which source a recorded value was computed from. */
export function digest(source) {
  return createHash("sha256").update(source, "utf8").digest("hex");
}
