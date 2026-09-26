/**
 * Purpose: index a directory of MeTTa programs into browsable examples, and
 *   name every head each one offers the animator.
 * Assumes: reading a program means parsing it, so the engine is needed;
 *   scanning evaluates nothing.
 * Guarantees: every `.metta` file under the root is listed, INCLUDING one that
 *   does not parse, which carries its refusal rather than disappearing; a slug
 *   is the relative path, so it is stable across scans and safe as an id.
 * Fails when: the root is not a directory, or a slug names a path outside it.
 * Decides: `_fixtures` directories are skipped, which is what the corpus's own
 *   runners do with their deliberate negative controls.
 */

import { readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, posix, relative, sep } from "node:path";
import { byCodePoint, type MeTTa } from "tsmetta";
import { canonicalAtom } from "./canonical.js";
import { quoted, text } from "./engine.js";
import {
  parseProgramTops,
  queryIndexes,
  splitDirectives,
  tracedClaim,
  type TopForm,
} from "./serialize.js";

/** One program in a corpus, and the heads it offers the animator. */
export interface Example {
  readonly path: string;
  /** The relative path, "/"-joined. Stable, and the id a browser sends back. */
  readonly slug: string;
  /**
   * The directory the program sits in, relative to the corpus root, and empty
   * for one at the root. The WHOLE directory rather than its first part:
   * PeTTa's corpus nests a chapter into sections, and nine programs whose names
   * all begin `04-01-a-space-is-where-a-program-lives/` are indistinguishable
   * in a sidebar once the row truncates.
   */
  readonly chapter: string;
  /** The file's own name, which is what a reader recognises. */
  readonly name: string;
  readonly source: string;
  /**
   * One entry per traceable head, holding the claim that head is about, so
   * `!(test (fact 5) 120)` reads as `(fact 5)`.
   */
  readonly heads: readonly string[];
  readonly refusal: string | null;
}

/** The index record: everything but the source, which is fetched later. */
export function summary(example: Example): Record<string, unknown> {
  return {
    slug: example.slug,
    chapter: example.chapter,
    name: example.name,
    heads: example.heads.length,
    refusal: example.refusal,
  };
}

/** Index one program, answering its refusal rather than raising it. */
export function read(engine: MeTTa, path: string, slug: string): Example {
  const cut = slug.lastIndexOf("/");
  const chapter = cut === -1 ? "" : slug.slice(0, cut);
  const name = cut === -1 ? slug : slug.slice(cut + 1);
  const bare = { path, slug, chapter, name };
  let source: string;
  try {
    source = readFileSync(path, "utf8");
  } catch (error) {
    return { ...bare, source: "", heads: [], refusal: `${(error as Error).name}: ${(error as Error).message}` };
  }
  let forms;
  try {
    // The program's own forms, which are what the walk numbers its calls over.
    forms = splitDirectives(parseProgramTops(engine, source)).content;
  } catch (error) {
    return { ...bare, source, heads: [], refusal: (error as Error).message };
  }
  const { indexes } = queryIndexes(forms);
  if (indexes.length === 0) {
    return {
      ...bare,
      source,
      heads: [],
      refusal: "the program only defines, so it has no head to reduce",
    };
  }
  return {
    ...bare,
    source,
    // Canonicalised, because a variable the ENGINE named is numbered by how
    // much work the process has done: the same program's head reads `$_15`
    // after scanning a hundred others and `$_8` after scanning ten, so an
    // index that did not do this is not reproducible. The drawing renames them
    // the same way for the same reason.
    heads: indexes.map((at) =>
      text(canonicalAtom(tracedClaim((forms[at] as TopForm).atom))),
    ),
    refusal: null,
  };
}

/** Every `.metta` file under `root`, in corpus order. */
async function programs(root: string): Promise<string[]> {
  const found: string[] = [];
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".metta")) continue;
    const full = join(entry.parentPath, entry.name);
    // The corpus's own runners skip these: they are deliberate negative
    // controls rather than programs to draw.
    if (relative(root, full).split(sep).includes("_fixtures")) continue;
    found.push(full);
  }
  // By code point, with TSMeTTa's `byCodePoint`: JavaScript's default sort
  // compares UTF-16 code units, so a path holding an astral character would
  // index in a different order. `test/fixtures/corpus/ch03-order` holds two.
  return found.sort(byCodePoint);
}

/** Index every `.metta` program under `root`. */
export async function scan(engine: MeTTa, root: string): Promise<Example[]> {
  const found = await programs(root);
  return found.map((path) =>
    read(engine, path, relative(root, path).split(sep).join(posix.sep)),
  );
}

/** The one example a browser asked for, by the id the index gave it. */
export function bySlug(examples: readonly Example[], slug: string): Example {
  const found = examples.find((example) => example.slug === slug);
  if (found === undefined) {
    throw new RangeError(`no example named ${quoted(slug)} in this corpus`);
  }
  return found;
}
