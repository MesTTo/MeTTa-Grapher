// Purpose: read the example folder the one way every tool reads it, and name a
//   source by its digest.
// Assumes: examples/index.json lists each example's metadata by `id`, and each
//   one's source is examples/<id>.metta.
// Guarantees: `readExamples` answers index.json's entries in its order, each
//   with its `source` read verbatim; `digest` is the hex SHA-256 of a source's
//   UTF-8 text, so two tools agree on which source a recorded value belongs to
//   [tested 2026-09-28T12:38:08+10:00: test/catalog.test.ts "the browser catalog
//   is exactly the executable example folder", and test/example-boxes.test.ts,
//   whose boxes reach the catalog only through matching digests].

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Every example, with its source, in the folder's own order. */
export function readExamples(root) {
  return JSON.parse(readFileSync(join(root, "examples", "index.json"), "utf8")).map((one) => ({
    ...one, source: readFileSync(join(root, "examples", `${one.id}.metta`), "utf8"),
  }));
}

/** Which source a recorded value was computed from. */
export function digest(source) {
  return createHash("sha256").update(source, "utf8").digest("hex");
}
