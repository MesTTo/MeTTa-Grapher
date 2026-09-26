/**
 * Purpose: read and write a recorded fixture, name the signature every record
 *   module's recorders share, so the tests and `tools/record-fixtures.mjs` mean
 *   the same thing by a recorded file, and spell a refusal the one way every
 *   record writes it.
 * Assumes: fixtures sit in `fixtures/` beside the compiled module, where
 *   `tools/copy-fixtures.mjs` copies them on every build.
 * Guarantees: a record module computes its answers in one function that both
 *   its test and its `RECORDED` recorder call, so what `npm run record` writes is
 *   what the test compares; `canonicalJson` parses back to exactly the value it
 *   was given, and refuses what JSON cannot hold
 *   [tested 2026-09-26T18:19:54+10:00: test/fixture.test.ts].
 * Decides: a fixture's layout, which is `JSON.stringify(value, null, 2)`'s with
 *   keys sorted by code point, `-0` kept, and a closing newline added by the
 *   writer. [measured 2026-09-26T17:53:56+10:00: 14,617,931 bytes over the
 *   recorded values, against 13,450,005 for a 100-column compact layout, which
 *   saves too little to carry a layout rule of its own]
 */

import { readFileSync } from "node:fs";
import { byCodePoint, type MeTTa } from "tsmetta";

/**
 * What one recorded file holds, computed from a freshly booted engine.
 *
 * `tools/record-fixtures.mjs` boots an engine for each recorder and disposes it
 * afterwards, so a recorder never sees another recorder's atoms. A recorder
 * that needs an engine per case opens its own and ignores this one. The answer
 * may be a promise.
 */
export type Recorder = (engine: MeTTa) => unknown;

/** Every file a record module writes, keyed by its name under `test/fixtures`. */
export type Recorded = Readonly<Record<string, Recorder>>;

/** A fixture file, parsed. */
export function readFixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as T;
}

/** A refusal as a record spells it: the error's class and its message. */
export function refusalText(error: unknown): string {
  const named = error instanceof Error ? error : new Error(String(error));
  return `${named.name}: ${named.message}`;
}

/**
 * A value as the canonical JSON a fixture holds, or a refusal naming the first
 * thing JSON cannot hold exactly: a non-finite number, `undefined`, a function,
 * a symbol, a bigint, a hole in an array, or an object that is not plain data.
 * `JSON.stringify` would write `null` for the first, drop the second, and write
 * a class instance as whatever it exposes, and the fixture would then no longer
 * be what the test compares.
 *
 * Time and space: linear in the size of the value.
 */
export function canonicalJson(value: unknown, path = "$", indent = ""): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) throw new TypeError(`${path} is ${value}, which JSON cannot hold`);
      return Object.is(value, -0) ? "-0" : JSON.stringify(value);
    case "object":
      break;
    default:
      throw new TypeError(`${path} is ${typeof value}, which JSON cannot hold`);
  }
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const items: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) throw new TypeError(`${path}[${index}] is a hole, which JSON cannot hold`);
      items.push(`${inner}${canonicalJson(value[index], `${path}[${index}]`, inner)}`);
    }
    return `[\n${items.join(",\n")}\n${indent}]`;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) {
    const name = (value as { constructor?: { name?: string } }).constructor?.name;
    throw new TypeError(
      `${path} is a ${name ?? "non-plain object"}, which a recorder must turn into JSON data first`,
    );
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort(byCodePoint);
  if (keys.length === 0) return "{}";
  const entries = keys.map(
    (key) =>
      `${inner}${JSON.stringify(key)}: ${canonicalJson(record[key], `${path}[${JSON.stringify(key)}]`, inner)}`,
  );
  return `{\n${entries.join(",\n")}\n${indent}}`;
}
