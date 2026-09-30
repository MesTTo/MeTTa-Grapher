/**
 * Purpose: move source-backed graphs between execution spaces or into comments.
 * Assumes: TSMeTTa forms retain verbatim source in order, excluding a runnable !
 *   [tested 2026-09-27T09:39:47+10:00: test/space-placement.test.ts "reader
 *   positions ignore quoted forms in comments and preserve inter-form
 *   source"].
 * Guarantees: edits preserve surrounding source and refuse reader disagreement.
 *   Inactive fragments are comments, so a plain MeTTa runner also skips them.
 *   putGraph returns the inserted slot and structural path for both renderers.
 *   A state's value is never taken out of its state (`takeGraph` refuses its
 *   cell) [source 2026-10-01T01:23:40+10:00: `takeGraph` below, and
 *   src/workspace/app/input.ts `release`, which puts a dragged value back].
 * [tested: test/space-placement.test.ts inserted identity; commit=0c8215d338fc897fec4857e55c53c5213b3859c4]
 * [source: https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/extensions/python/metta/_source_forms.py]
 */
import { Expression, Sym, alphaEqual, mapTerm, sym, type Atom, type MeTTa } from "tsmetta";
import { text } from "../engine.js";
import { cellsOf, isStateCell } from "../regions.js";
import { callCell, slotOf } from "../cells.js";
import { parseProgramTops, splitDirectives, type TopForm } from "../serialize.js";
import type { SourceProgram } from "./model.js";
import { pieces } from "./syntax.js";

export interface Fragment { readonly atom: string; readonly kind: "call" | "stored"; readonly space: string }
export interface Aside extends Fragment { readonly id: string; readonly x: number; readonly y: number }
interface Located extends TopForm { readonly start: number; readonly end: number }
export interface Taken { readonly fragment: Fragment; readonly source: string; readonly at: number }
export interface Inserted { readonly source: string; readonly cell: string; readonly prefix: readonly number[] }
const ASIDE = "; @mettagrapher-aside ";

/** Skip only inter-form trivia; the engine remains the parser. Time: O(source length). */
function skip(source: string, at: number): number {
  while (at < source.length) {
    if (/\s/u.test(source[at]!)) at += 1;
    else if (source[at] === ";") {
      const end = source.indexOf("\n", at);
      at = end < 0 ? source.length : end + 1;
    } else break;
  }
  return at;
}

export function locatedForms(engine: MeTTa, source: string): Located[] {
  let cursor = 0;
  return parseProgramTops(engine, source).map((form) => {
    const start = skip(source, cursor);
    cursor = start;
    if (form.bang) {
      if (source[cursor] !== "!") throw new RangeError(`reader expected ! at ${cursor}`);
      cursor = skip(source, cursor + 1);
    }
    if (!source.startsWith(form.source, cursor)) throw new RangeError(`reader/source disagreement at ${cursor}`);
    cursor += form.source.length;
    return { ...form, start, end: cursor };
  });
}

/** Read only comment tokens, so an annotation quoted in a string stays data. */
export function asides(source: string): Aside[] {
  const found: Aside[] = [];
  const ids = new Set<string>();
  for (const piece of pieces(source)) {
    if (piece.ink !== "comment" || !piece.text.startsWith(ASIDE)) continue;
    const value: unknown = JSON.parse(piece.text.slice(ASIDE.length));
    if (value === null || typeof value !== "object") throw new RangeError("invalid set-aside fragment");
    const one = value as Record<string, unknown>;
    if (typeof one["id"] !== "string" || ids.has(one["id"]) || typeof one["atom"] !== "string" ||
        typeof one["space"] !== "string" || !["call", "stored"].includes(String(one["kind"])) ||
        typeof one["x"] !== "number" || !Number.isFinite(one["x"]) || typeof one["y"] !== "number" || !Number.isFinite(one["y"])) {
      throw new RangeError("invalid or duplicate set-aside fragment");
    }
    ids.add(one["id"]);
    found.push(value as Aside);
  }
  return found;
}

export function asideComment(one: Aside): string { return ASIDE + JSON.stringify(one); }

export function changeAside(source: string, id: string, replacement: string): string {
  let found = false;
  const changed = pieces(source).map((piece) => {
    if (piece.ink !== "comment" || !piece.text.startsWith(ASIDE)) return piece.text;
    const one = JSON.parse(piece.text.slice(ASIDE.length)) as Aside;
    if (one.id !== id) return piece.text;
    if (found) throw new RangeError(`duplicate set-aside fragment ${id}`);
    found = true;
    return replacement;
  }).join("");
  if (!found) throw new RangeError(`no set-aside fragment ${id}`);
  return changed;
}

function head(atom: Atom, name: string, count: number): atom is Expression {
  return atom instanceof Expression && atom.items.length === count && text(atom.items[0]!) === name;
}

/**
 * The atom with every symbol or space handle spelled `from` spelled `into`,
 * rebuilt by TSMeTTa's `mapTerm`, which does not recurse, so a term deeper than
 * the JS call stack is rebuilt too; it agrees with the grapher's own rebuild on
 * 5,000 generated terms [measured 2026-09-27T09:38:03+10:00:
 * ai-tmp/ai-probe-renamers.mjs, against the rebuild's last build, 95f6354].
 */
function retarget(atom: Atom, from: string, into: string): Atom {
  return mapTerm(atom, (leaf) => ((leaf instanceof Sym || leaf.kind === "space") && text(leaf) === from ? sym(into) : leaf));
}

/** Keep the evaluation context explicit, including calls with no space argument. */
export function placedSource(engine: MeTTa, fragment: Fragment, destination: string): string {
  const parsed = parseProgramTops(engine, fragment.atom);
  if (parsed.length !== 1 || parsed[0]!.bang) throw new RangeError("a fragment must hold exactly one atom");
  const reference = parseProgramTops(engine, destination);
  if (reference.length !== 1 || (!(reference[0]!.atom instanceof Sym) && reference[0]!.atom.kind !== "space") || !destination.startsWith("&")) throw new RangeError("invalid destination space");
  let atom = retarget(parsed[0]!.atom, fragment.space, destination);
  if (fragment.kind === "stored") return `!(add-atom ${destination} ${text(atom)})`;
  if (head(atom, "evalc", 3)) atom = atom.items[1]!;
  return `!(evalc ${text(atom)} ${destination})`;
}

/** Find a graph's source by its recorded slot, never by its screen position. */
export function takeGraph(engine: MeTTa, program: SourceProgram, step: number, cell: string): Taken {
  if (isStateCell(cell)) throw new RangeError(`${cell} is what a state holds, which moves with its state and is never taken out of it`);
  const run = program.run;
  const semantic = run?.semantic[step];
  if (run === null || run === undefined || semantic === undefined) throw new RangeError("no graph at this step");
  const all = locatedForms(engine, program.source);
  const forms = splitDirectives(all).content as Located[];
  const owner = new Map(semantic.spaces).get(slotOf(cell)) ?? "&self";
  const call = /^h(\d+)(?:~(?!m).*)?$/.exec(cell);
  if (call !== null) {
    const form = forms[Number(call[1])];
    if (form === undefined) throw new RangeError(`no source for ${cell}`);
    return { fragment: { kind: "call", atom: text(form.atom), space: owner },
      source: program.source.slice(0, form.start) + program.source.slice(form.end), at: form.start };
  }
  // A rule instance retains its slot through substitution; its first appearance
  // still holds the unbound equation needed to identify the stored source.
  const first = callCell(cell)?.[1].startsWith("m") ? run.semantic.find((frame) => cellsOf(frame).includes(cell))! : semantic;
  const atom = first.frontier[cellsOf(first).indexOf(cell)];
  if (atom === undefined) throw new RangeError(`no atom for ${cell}`);
  const candidates = forms.filter((form) => {
    if (!form.bang) return owner === "&self" && alphaEqual(form.atom, atom);
    return head(form.atom, "add-atom", 3) && text(form.atom.items[1]!) === owner && alphaEqual(form.atom.items[2]!, atom);
  });
  const prior = cellsOf(semantic).slice(0, cellsOf(semantic).indexOf(cell));
  const occurrence = prior.filter((key, index) => key.startsWith("s") &&
    (new Map(semantic.spaces).get(key) ?? "&self") === owner && alphaEqual(semantic.frontier[index]!, atom)).length;
  const form = candidates[occurrence];
  const fragment: Fragment = { kind: "stored", atom: text(atom), space: owner };
  if (form !== undefined) return { fragment, source: program.source.slice(0, form.start) + program.source.slice(form.end), at: form.start };
  // A computed write has no source atom to cut out. Record the removal after
  // the latest call reached by this trace, preserving the computation that made it.
  const reached = new Set(run.semantic.slice(0, step + 1).flatMap((frame) =>
    frame.focus === null ? [] : cellsOf(frame).slice(frame.focus[0], frame.focus[0] + frame.focus[1])));
  const indexes = [...reached].map((key) => /^h(\d+)/.exec(key)).filter((key) => key !== null).map((key) => Number(key![1]));
  const at = indexes.length === 0 ? program.source.length : (forms[Math.max(...indexes)]?.end ?? program.source.length);
  const removal = `\n!(remove-atom ${owner} ${text(atom)})\n`;
  return { fragment, source: program.source.slice(0, at) + removal + program.source.slice(at), at: at + removal.length };
}

/** Insert after space setup and before the next call the reader is looking at. */
export function putGraph(engine: MeTTa, source: string, fragment: Fragment, destination: string, preferred = source.length): Inserted {
  const forms = locatedForms(engine, source);
  let at = preferred;
  for (const form of forms) {
    if (head(form.atom, "bind!", 3) && text(form.atom.items[1]!) === destination) at = Math.max(at, form.end);
  }
  const placed = placedSource(engine, fragment, destination);
  const changed = source.slice(0, at) + `\n${placed}\n` + source.slice(at);
  const content = splitDirectives(locatedForms(engine, changed)).content as Located[];
  const index = content.findIndex((form) => form.start === at + 1);
  if (index < 0) throw new RangeError("inserted graph has no executable source slot");
  const original = parseProgramTops(engine, fragment.atom)[0]!.atom;
  const prefix = fragment.kind === "stored" ? [2] : head(original, "evalc", 3) ? [] : [1];
  return { source: changed, cell: `h${index}`, prefix };
}
