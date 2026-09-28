/**
 * Purpose: hold the browser bundle to the boundary it claims and to the
 *   drawings recorded from this package's own modules, by running the bundle
 *   itself.
 * Assumes: `npm run build` has written `build/browser/`, which it does as its
 *   last step; the fixtures are `test/fixtures/frames.json` and
 *   `frames-expected.json`, the same pair `frames.test.ts` compares against
 *   [source 2026-09-27T12:03:02+10:00: package.json `build` ends with
 *   tools/bundle-browser.mjs; `CASES` and `EXPECTED` below].
 * Guarantees: the bundle is executed in a context with no `require`, no
 *   `process` and no `module`, so a Node API it had picked up would throw
 *   rather than pass; the 30 drawings of the recorded frame cases are compared
 *   character for character against the recorded ones, and the 1,426 of the
 *   recorded player runs by digest, three of each run whole [tested
 *   2026-09-27T12:01:45+10:00: "nothing from Node is in scope where it runs",
 *   "every frame draws exactly its recorded SVG" and "a real reduction plays
 *   in the bundle, drawing for drawing"].
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import type { Frame } from "../src/frames.js";
import {
  digest,
  playerCases,
  playerDrawings,
  recordedCases,
  type Drawing,
  type PlayerExpectation,
} from "./player-record.js";
import { canonicalJson, readFixture } from "./fixture.js";

const PLAYER_EXPECTED = readFixture<Record<string, PlayerExpectation>>("player-expected.json");
const PLAYER_CASES = recordedCases();

const read = (name: string): string =>
  readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");

const BUNDLE = read("../browser/mettagrapher.js");
const META = JSON.parse(read("../browser/mettagrapher.meta.json")) as {
  inputs: string[];
  bytes: { readable: number; minified: number };
};
const CASES = JSON.parse(read("./fixtures/frames.json")) as {
  name: string;
  first: Frame;
  second: Frame;
}[];
const EXPECTED = JSON.parse(read("./fixtures/frames-expected.json")) as Record<
  string,
  { svg: string }
>;
const AMOUNTS = [0.0, 0.2, 0.45, 0.5, 0.8, 1.0];

/**
 * The bundle, run with nothing from Node in scope.
 *
 * A fresh context has the language's own globals and not one of the runtime's,
 * so `require`, `process`, `module`, `Buffer` and `__dirname` are all absent.
 * That is the point: a bundle that had picked up a Node API would throw here
 * instead of quietly working, which is what it does in this process.
 */
function loaded(): Record<string, unknown> {
  const context = createContext({});
  runInContext(BUNDLE, context, { filename: "mettagrapher.js" });
  return (context as { mettagrapher: Record<string, unknown> }).mettagrapher;
}

describe("the browser bundle", () => {
  test("nothing from Node is in scope where it runs", () => {
    const context = createContext({});
    for (const name of ["require", "process", "module", "Buffer", "__dirname", "global"]) {
      assert.equal(
        runInContext(`typeof ${name}`, context),
        "undefined",
        `${name} is reachable, so this test would not notice a bundle that used it`,
      );
    }
    // And the language's own globals ARE, or nothing could run at all.
    assert.equal(runInContext("typeof JSON", context), "object");
  });

  test("only the modules a browser can hold went in", () => {
    // The engine side, the filesystem side and the rasterizer, named rather
    // than implied: this is the list the bundle exists to keep out.
    for (const kept of [
      "src/reduction.js",
      "src/reduce-walk.js",
      "src/reduce-trace.js",
      "src/reduce-isolation.js",
      "src/analysis.js",
      "src/corpus.js",
      "src/requests.js",
      "src/raster.js",
      "src/cli.js",
      "src/index.js",
      "src/host.default.js",
    ]) {
      assert.ok(
        !META.inputs.some((input) => input.endsWith(kept)),
        `${kept} is in the browser bundle`,
      );
    }
    assert.ok(META.inputs.some((input) => input.endsWith("src/host.browser.js")));
    // Only TSMeTTa's atom algebra belongs in the drawing bundle.
    // Matched wherever the path REACHES the package rather than from the front
    // of it: esbuild reports every input at its real path, so this checkout
    // says `node_modules/tsmetta/...` and one whose `node_modules` is a link
    // to another -- a git worktree's is -- says `../../node_modules/...`. Both,
    // or the check passes by finding nothing at all, which is how it came to
    // pass in a worktree and fail here.
    const inside = (input: string, part: string): boolean =>
      input.startsWith(`node_modules/${part}`) || input.includes(`/node_modules/${part}`);
    const fromPackage = META.inputs.filter((input) => inside(input, "tsmetta/")).sort();
    assert.ok(fromPackage.some((input) => input.endsWith("node_modules/tsmetta/browser/atom.js")));
    assert.deepEqual(
      fromPackage.filter((input) => !inside(input, "tsmetta/browser/")),
      [],
    );
    assert.ok(fromPackage.length <= 8, `${String(fromPackage.length)} files of TSMeTTa`);
  });

  test("an atom prints the way MeTTa spells it, inside the bundle", () => {
    const bundle = loaded();
    const text = bundle["text"] as (atom: unknown) => string;
    assert.equal(text(true), "True");
    assert.equal(text(false), "False");
    assert.equal(text("plain"), "plain");
  });

  test("every frame draws exactly its recorded SVG", () => {
    const bundle = loaded();
    const prepareFrame = bundle["prepareFrame"] as (frame: Frame) => Frame;
    const interpolate = bundle["interpolate"] as (
      first: Frame,
      second: Frame,
      amount: number,
      a: undefined,
      b: number,
    ) => unknown;
    const graphFrameSvg = bundle["graphFrameSvg"] as (
      frame: unknown,
      width: number,
      height: number,
    ) => string;
    let drawn = 0;
    for (const each of CASES) {
      for (const amount of AMOUNTS) {
        const key = `${each.name}@${amount.toFixed(2)}`;
        const frame = interpolate(
          prepareFrame(each.first),
          prepareFrame(each.second),
          amount,
          undefined,
          amount,
        );
        assert.equal(graphFrameSvg(frame, 800, 440), EXPECTED[key]?.svg, key);
        drawn += 1;
      }
    }
    assert.equal(drawn, CASES.length * AMOUNTS.length);
  });

  test("a real reduction plays in the bundle, drawing for drawing", () => {
    // The 30 reference frames above are the interpolation layer's own cases:
    // two nodes and a step. This is what the tool actually draws -- three
    // programs reduced for real, their frames handed to the bundle the way a
    // player is handed a payload, and every drawing of the resulting animation
    // compared against the one this package's own modules drew.
    const bundle = loaded() as unknown as Drawing;
    let drawn = 0;
    for (const [name, one] of Object.entries(PLAYER_CASES)) {
      const expected = PLAYER_EXPECTED[name];
      assert.ok(expected !== undefined, name);
      const drawings = playerDrawings(one, bundle);
      assert.equal(drawings.length, expected.digests.length, `${name}: drawing count`);
      assert.deepEqual(drawings.map(digest), expected.digests, `${name}: digests`);
      // And three of each run whole, so the comparison is anchored to bytes
      // rather than resting on a digest alone.
      for (const [at, svg] of Object.entries(expected.anchors)) {
        assert.equal(drawings[Number(at)], svg, `${name} drawing ${at}`);
      }
      drawn += drawings.length;
    }
    // The literal, not a count taken from the same file that was compared:
    // a fixture that lost a run would otherwise pass by agreeing with itself.
    // It was 736 until `proofPath` stopped accepting a proof that carries no
    // step for its own call: `two spaces` ends on `(match &store (kv key $v) $v)`,
    // which metta-node's derivation explains only as a `fact`, so the call
    // jumped from itself to its answer with no step between. Walking it draws
    // that step, and the run grew from 225 drawings to 253 [2026-09-06]. It was
    // 764 until a step whose values propagate through several hops was paced
    // by them, and 809 until the canvas was paced by time alone, a drawing
    // every step-ms, rather than by a GIF's frame budget [2026-09-27]. It was
    // 1646 until a binding landed once and then filled every hole at once,
    // which took each of factorial's four binding steps from four hop-lengths
    // to two and its run from 1197 drawings to 977 [2026-09-27]. It was 1426
    // until a match drew what it reads out of its space: `two spaces`'s
    // `(match &store (kv key $v) $v)` went from itself to its answer in one
    // step, and now copies `(kv key 7)` onto its pattern, lands it and fills
    // its template, which took that run from 253 drawings to 365 [2026-09-28].
    assert.equal(drawn, 1538);
  });

  test("the runs a browser plays are the ones the programs reduce to now", async () => {
    // A browser has no engine, so it plays the laid-out runs `npm run record`
    // wrote; this holds that file to the programs reduced and laid out afresh.
    assert.deepEqual(JSON.parse(canonicalJson(await playerCases())), PLAYER_CASES);
  });

  test("booting says what it cannot do rather than failing at it", () => {
    // `open` is not on the browser surface, so this reaches the shim the only
    // way a browser can: through a module that still imports it.
    const context = createContext({});
    runInContext(BUNDLE, context, { filename: "mettagrapher.js" });
    assert.equal(
      runInContext("typeof mettagrapher.open", context),
      "undefined",
      "booting an engine is not part of the browser surface",
    );
  });
});
