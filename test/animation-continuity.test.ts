/** Purpose: verify causal bindings and identity-preserving nested rule promotion.
 * Owns resources: each engine is disposed even when an assertion fails.
 * [tested: node --test build/test/animation-continuity.test.js; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { open } from "../src/engine.js";
import { identities, pathKey, build, place, boxesToPrimitives, interpolate, SITE_SETTINGS, type Turn } from "../src/blocks.js";
import { programReduction } from "../src/program.js";
import { runOf } from "../src/workspace/run.js";
import { OPENING } from "../src/workspace/examples.js";
import { interpolateSubstitutions, type RouteRecord } from "../src/substitution.js";

test("recursive argument reaches each source before its copies depart in both views", async () => {
  const engine = await open();
  const space = engine.space("&continuity");
  try {
    const run = runOf(programReduction(engine, space, OPENING[0]![1]).frames);
    const first = run.prepared[8]!.substitutions;
    const second = run.prepared[9]!.substitutions;
    assert.equal(second.length, 4);
    for (const morph of [false, true]) {
      const sources = interpolateSubstitutions([], first, 1, undefined, morph);
      assert.ok(sources.every((p) => p.sourceKey === second[0]!.sourceKey));
      for (let tick = 0; tick <= 100; tick += 1) {
        const drawn = interpolateSubstitutions(first, second, tick / 100, undefined, morph);
        for (const child of drawn) {
          const parent = second.find((p) => p.targetKey === child.sourceKey);
          if (parent === undefined || child.progress === 0) continue;
          assert.equal(drawn.find((p) => p.targetKey === parent.targetKey)?.progress, 1);
        }
      }
    }
  } finally { space.release(); engine.dispose(); }
});

test("generated propagation trees respect dependencies despite route order", () => {
  const route = (source: string, target: string): RouteRecord => ({
    variable: "$a", value: "2", sourceKey: source, targetKey: target, cell: "rule", path: [], glyphColor: "#000000",
    originX: 0, originY: 0, targetX: 10, targetY: 10, originWidth: 28, targetWidth: 28,
    scale: 1, bend: 6, fill: "#79c0ff", textColor: "#000000", role: "number",
  });
  fc.assert(fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 40 }), fc.double({ min: 0, max: 1, noNaN: true }), (parents, amount) => {
    const routes = parents.map((parent, index) => route(String(parent % (index + 1)), String(index + 1))).reverse();
    const drawn = interpolateSubstitutions(routes.map((r) => ({ ...r, phase: "source" })), routes, amount);
    for (const child of drawn) {
      const parent = routes.find((r) => r.targetKey === child.sourceKey);
      if (parent && child.progress > 0) assert.equal(drawn.find((r) => r.targetKey === parent.targetKey)?.progress, 1);
    }
    assert.equal(interpolateSubstitutions([], routes, 1).length, routes.length);
  }), { seed: 310, numRuns: 200 });
  assert.throws(() => interpolateSubstitutions([], [route("a", "b"), route("b", "a")], 0.5), /cyclic/);
});

test("nested rule bodies travel intact while their wrappers fade and parents expand", async () => {
  const engine = await open();
  try {
    const body = "(if (> 2 0) (* 2 (fact (- 2 1))) 1)";
    for (let depth = 0; depth <= 6; depth += 1) {
      const wrap = (term: string) => "(* 3 ".repeat(depth) + term + ")".repeat(depth);
      const turns: Turn[] = [
        [["h1", engine.parse(wrap("(fact 2)"))], ["h1~m0", engine.parse(`(= (fact 2) ${body})`)]],
        [["h1", engine.parse(wrap(body))]],
      ];
      const destination = ["h1", ...Array<number>(depth).fill(2)];
      const [names] = identities(turns, [[], [{ at: destination, from: destination }]]);
      const drawn = turns.map((turn, index) => turn.flatMap(([cell, atom], position) => {
        const box = build(atom, 0, [cell], false, SITE_SETTINGS, names[index]);
        place(box, 0, position * 200);
        return boxesToPrimitives([box]);
      }));
      const from = pathKey(["h1~m0", 2]);
      assert.equal(names[1]!.get(pathKey(destination)), names[0]!.get(from));
      for (const fraction of [0, 0.1, 0.5, 0.9, 1]) {
        const tween = interpolate(drawn[0]!, drawn[1]!, fraction);
        for (const fresh of drawn[1]!) {
          if (fresh.kind === "hit") continue;
          const old = drawn[0]!.find((p) => p.kind === fresh.kind && p.identity === fresh.identity);
          assert.ok(old, `${fresh.key} lost its identity at depth ${depth}`);
          const matches = tween.filter((p) => p.kind === fresh.kind && p.identity === fresh.identity);
          assert.equal(matches.length, 1, `${fresh.key} crossfaded`);
          assert.equal(matches[0]!.opacity, 1);
        }
      }
    }
  } finally { engine.dispose(); }
});
