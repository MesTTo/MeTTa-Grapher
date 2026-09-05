/**
 * Purpose: check what the editor is asked for before anything acts on it, and
 *   read the two things a request needs from the corpus and from the engine.
 * Assumes: a request body is UTF-8 JSON; a mapper function and a mapper node are
 *   each one MeTTa top form with no `!`.
 * Guarantees: a request that names a field nothing reads is refused rather than
 *   ignored, and so is one that repeats a field, because a duplicate key silently
 *   takes the last value and a client that sent two meant one of them.
 * Fails when: any of the above, each with the field named. Every refusal here is
 *   a client's mistake and says which field it is in.
 * Decides: at most 64 mapper functions and 10,000 mapper nodes in one request,
 *   which is what stops a browser asking for a million engine evaluations.
 * [source: pettagrapher/server.py, the Python this was ported from;
 *   commit=9158e4002e1c9ca5c397aa5633d484dafac3fcf6]
 * [tested: build/test/requests.test.js; commit=9158e4002e1c9ca5c397aa5633d484dafac3fcf6]
 */

import { Expression, Sym, type Atom, type MeTTa } from "metta-node";
import { bySlug, type Example } from "./corpus.js";
import { text } from "./engine.js";
import { compareText } from "./field.js";
import { parseProgramTops } from "./serialize.js";

/** The visual directives a program may write, and how many parts each takes. */
const DIRECTIVES: ReadonlyMap<string, number> = new Map([
  ["background", 2],
  ["color", 3],
  ["highlight", 2],
  ["focus", 2],
  ["label", 3],
  ["shade", 3],
  ["shade-by", 2],
  ["size", 3],
  ["size-by", 2],
]);

/** At most this many mapper functions in one request. */
export const MAX_MAPPER_FUNCTIONS = 64;
/** And this many nodes for them to be evaluated against. */
export const MAX_MAPPER_NODES = 10_000;

/**
 * A request body as JSON, refusing a repeated field.
 *
 * `JSON.parse` takes the last value for a duplicated key, silently. A client
 * that sent two meant one of them, and which one it meant is not knowable, so
 * the request is refused rather than half-honoured.
 */
export function strictJson(data: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch (error) {
    throw new SyntaxError(`request body must be valid JSON: ${(error as Error).message}`);
  }
  // Read off the TEXT, because by the time `JSON.parse` has answered the repeat
  // is gone. Python's `json.loads` takes an `object_pairs_hook` that sees each
  // key as it is read and can refuse there; `JSON.parse`'s reviver is called
  // after each object is built, with the duplicate already collapsed, so it
  // cannot see one. This is the whole of the difference.
  duplicateFieldsRefused(data);
  return parsed;
}

/** Every object in this JSON text, checked for a field written twice. */
function duplicateFieldsRefused(data: string): void {
  const stack: Set<string>[] = [];
  let at = 0;
  while (at < data.length) {
    const character = data[at] as string;
    if (character === '"') {
      const start = at;
      at += 1;
      while (at < data.length) {
        if (data[at] === "\\") at += 2;
        else if (data[at] === '"') break;
        else at += 1;
      }
      const literal = data.slice(start, at + 1);
      at += 1;
      // A string is a FIELD when the next thing that is not space is a colon.
      let after = at;
      while (after < data.length && /\s/.test(data[after] as string)) after += 1;
      if (data[after] === ":" && stack.length > 0) {
        const held = stack[stack.length - 1] as Set<string>;
        const name = JSON.parse(literal) as string;
        if (held.has(name)) throw new SyntaxError(`duplicate JSON field '${name}'`);
        held.add(name);
      }
      continue;
    }
    if (character === "{") stack.push(new Set());
    else if (character === "}") stack.pop();
    at += 1;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function objectOf(value: unknown, what: string): Record<string, unknown> {
  if (!isObject(value)) throw new TypeError(`${what} JSON must be an object`);
  return value;
}

/** A program to evaluate, and nothing else. */
export function sourceRequest(value: unknown): string {
  const body = objectOf(value, "request");
  const fields = Object.keys(body);
  if (fields.length !== 1 || fields[0] !== "source") {
    throw new RangeError("evaluate requests require only the source field");
  }
  if (typeof body["source"] !== "string") {
    throw new TypeError("request source must be a string");
  }
  return body["source"];
}

/** A program to animate, optionally WHICH of its heads, and where it lives. */
export interface TraceRequest {
  readonly source: string;
  /**
   * A program holds as many heads as it has `!` lines. Naming the head is how a
   * browser walks all of them; leaving it out keeps the editor's own meaning,
   * which is the last.
   */
  readonly head: number | null;
  /**
   * The corpus program the buffer was opened from, there for one reason: a
   * program's own relative imports resolve against ITS directory, and the buffer
   * that reaches this door is text. A buffer nobody opened from the corpus has
   * no directory and says so.
   */
  readonly slug: string | null;
}

export function traceRequest(value: unknown): TraceRequest {
  const body = objectOf(value, "request");
  const known = new Set(["source", "head", "slug"]);
  if (!Object.keys(body).every((key) => known.has(key)) || !("source" in body)) {
    throw new RangeError(
      "trace requests require a source field and an optional head and slug",
    );
  }
  if (typeof body["source"] !== "string") {
    throw new TypeError("request source must be a string");
  }
  const head = body["head"] ?? null;
  if (head !== null && (typeof head !== "number" || !Number.isInteger(head))) {
    throw new TypeError("trace head must be an integer index or null");
  }
  const slug = body["slug"] ?? null;
  if (slug !== null && typeof slug !== "string") {
    throw new TypeError("trace slug must be a string or null");
  }
  return { source: body["source"], head, slug };
}

/**
 * One corpus program, by slug.
 *
 * A body that is not an object and one that names the wrong fields are the same
 * refusal, because both are a client that did not send this request at all.
 */
export function exampleRequest(value: unknown): string {
  const body = isObject(value) ? value : null;
  if (body === null || Object.keys(body).length !== 1 || !("slug" in body)) {
    throw new RangeError("example requests require only the slug field");
  }
  if (typeof body["slug"] !== "string") {
    throw new TypeError("example slug must be a string");
  }
  return body["slug"];
}

/** A request that asks for something by asking for nothing. */
export function emptyRequest(value: unknown): void {
  if (!isObject(value) || Object.keys(value).length > 0) {
    throw new RangeError("directive requests require an empty JSON object");
  }
}

/**
 * Where the corpus program a buffer was opened from lives.
 *
 * The buffer may have been edited since; that does not move the file its
 * relative imports are written against. A slug no longer in the corpus, and a
 * buffer that was never opened from one, both answer null, which leaves the
 * engine's own default.
 */
export function exampleDirectory(
  corpus: readonly Example[],
  slug: string | null,
): string | null {
  if (slug === null || slug === "") return null;
  try {
    const path = bySlug(corpus, slug).path;
    const at = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    return at < 0 ? null : path.slice(0, at);
  } catch {
    return null;
  }
}

/** One mapper function or node, parsed through the public forms reader. */
export function singleAtom(
  engine: MeTTa,
  source: unknown,
  field: string,
  index: number,
): Atom {
  if (typeof source !== "string") {
    throw new TypeError(`mapper ${field}[${index}] must be MeTTa source text`);
  }
  const parsed = parseProgramTops(engine, source);
  const only = parsed[0];
  if (parsed.length !== 1 || only === undefined || only.bang) {
    throw new RangeError(`mapper ${field}[${index}] must contain exactly one atom`);
  }
  return only.atom;
}

/** A data-driven visual mapper request, checked and parsed. */
export interface MapperRequest {
  readonly source: string;
  readonly functions: readonly Atom[];
  readonly nodes: readonly Atom[];
}

export function mapperRequest(engine: MeTTa, value: unknown): MapperRequest {
  const body = objectOf(value, "mapper request");
  const fields = new Set(Object.keys(body));
  if (
    fields.size !== 3 ||
    !fields.has("source") ||
    !fields.has("functions") ||
    !fields.has("nodes")
  ) {
    throw new RangeError(
      "mapper requests require only source, functions, and nodes fields",
    );
  }
  const source = body["source"];
  const functions = body["functions"];
  const nodes = body["nodes"];
  if (typeof source !== "string") throw new TypeError("mapper source must be a string");
  if (!Array.isArray(functions) || functions.length === 0) {
    throw new TypeError("mapper functions must be a non-empty JSON array");
  }
  if (!Array.isArray(nodes)) throw new TypeError("mapper nodes must be a JSON array");
  if (functions.length > MAX_MAPPER_FUNCTIONS) {
    throw new RangeError(
      `mapper request may contain at most ${MAX_MAPPER_FUNCTIONS} functions`,
    );
  }
  if (nodes.length > MAX_MAPPER_NODES) {
    throw new RangeError(`mapper request may contain at most ${MAX_MAPPER_NODES} nodes`);
  }
  return {
    source,
    functions: functions.map((one, index) => singleAtom(engine, one, "functions", index)),
    nodes: nodes.map((one, index) => singleAtom(engine, one, "nodes", index)),
  };
}

/**
 * Python's own float grammar, which is not JavaScript's.
 *
 * `Number` reads `0x10` as 16, `0b101` as 5, `0o17` as 15 and the empty string
 * as 0, all of which `float()` refuses; and it refuses `1_000`, which `float()`
 * reads as 1000 because Python allows one underscore between digits. An answer
 * here is an ATOM's text and may be any of those, so reading it JavaScript's way
 * would give a node a size the program never asked for.
 *
 * `inf` and `nan` are left unmatched rather than spelled out: Python reads them
 * and then rejects them as not finite, so both languages skip the answer either
 * way.
 * [source: https://docs.python.org/3/reference/lexical_analysis.html#floating-point-literals
 *   and the `float()` constructor's own grammar; commit=05f99224d374b9fbce799ce7b30fd59b147d63d2]
 */
const PYTHON_FLOAT =
  /^[+-]?(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?$/;

/**
 * The first numeric answer, which is the mapper rule.
 *
 * A visual mapper asks the program a question per node and takes the first
 * answer that is a finite number. An answer that is not one says nothing about
 * that node rather than making it an error, because a program is allowed to
 * define its mapper over only the nodes it knows.
 */
export function firstFiniteNumber(answers: readonly Atom[]): number | null {
  for (const answer of answers) {
    const said = text(answer).trim();
    if (!PYTHON_FLOAT.test(said)) continue;
    const value = Number(said.replaceAll("_", ""));
    if (Number.isFinite(value)) return value;
  }
  return null;
}

/**
 * Every visual directive a configuration space holds, as written.
 *
 * Refused rather than ignored when a stored atom is not one: a directive space
 * is written by hand, and a misspelled directive that is silently dropped draws
 * the program as though nothing had been asked for.
 */
export function directiveSources(name: string, atoms: readonly Atom[]): string[] {
  const found: string[] = [];
  atoms.forEach((atom, index) => {
    if (
      !(atom instanceof Expression) ||
      atom.items.length === 0 ||
      !(atom.items[0] instanceof Sym)
    ) {
      throw new RangeError(`${name} atom ${index} is not a grapher directive: ${text(atom)}`);
    }
    const operation = text(atom.items[0] as Atom);
    if (operation === "=" || operation === ":") return;
    const expected = DIRECTIVES.get(operation);
    if (expected === undefined || atom.items.length !== expected) {
      throw new RangeError(
        `${name} atom ${index} is not a supported grapher directive: ${text(atom)}`,
      );
    }
    if (operation === "size" || operation === "shade") {
      const size = Number(text(atom.items[2] as Atom));
      if (!Number.isFinite(size)) {
        throw new RangeError(
          `${name} size directive must use a finite number: ${text(atom)}`,
        );
      }
    }
    found.push(text(atom));
  });
  return found.sort(compareText);
}
