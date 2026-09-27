/** Purpose: verify causal bindings and identity-preserving nested rule promotion.
 *   and a slot's outline kept while a value, carried or handed over, arrives in it.
 * Owns resources: each engine is disposed even when an assertion fails [source
 *   2026-09-27T07:44:38+10:00: test/animation-continuity.test.ts, each test's
 *   `finally`].
 * [tested 2026-09-27T08:00:08+10:00: node --test build/test/animation-continuity.test.js]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression } from "tsmetta";
import { open, text } from "../src/engine.js";
import { identities, pathKey, build, place, boxesToPrimitives, interpolate, makePrimitive, SITE_SETTINGS, type Turn } from "../src/blocks.js";
import { programReduction } from "../src/program.js";
import { runOf } from "../src/workspace/run.js";
import { OPENING } from "../src/workspace/examples.js";
import { interpolateSubstitutions, substitutionOverlaySvg, type RouteRecord, type SubstitutionPlacement } from "../src/substitution.js";
import { boxSilhouette } from "../src/shapes.js";
import { real } from "./arbitraries.js";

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
  fc.assert(fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 40 }), real(0, 1), (parents, amount) => {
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

test("a binding is drawn the same on both sides of the turn it settles on", () => {
  // The turn one transition settles on is the turn the next leaves from, so
  // every part of a binding's overlay is drawn as strongly at the end of the
  // one as at the start of the other. The source's light was the source beat's
  // token strength at the end and the route's at the start, which is nothing,
  // so it went out for the first drawings of every transfer and came back with
  // the arrow.
  const ink = [makePrimitive({ kind: "path", key: "b:", identity: "b:", path: "M -9 -6 L 9 -6 L 9 6 L -9 6 Z",
    fill: "none", stroke: "#000000", strokeWidth: 1 })];
  // The silhouette the drawing is outlined with, the square its ink draws.
  const outline = boxSilhouette(18, 12, 0);
  const route = (value: string, source: string, target: string, drawn: boolean): RouteRecord => ({
    variable: "$a", value, sourceKey: source, targetKey: target, cell: "call", path: [], glyphColor: "#000000",
    originX: 0, originY: 0, targetX: 120, targetY: 40, originWidth: 28, targetWidth: 28,
    scale: 1, bend: 6, fill: "#79c0ff", textColor: "#000000", role: "number",
    ...(drawn ? { drawing: { source: { x: 0, y: 0, ink, outline }, target: { x: 120, y: 40, ink, outline } } } : {}),
  });
  // What one placement puts on the page, part by part, and how strongly it
  // lights its source where no outline is drawn.
  const strengths = (placement: SubstitutionPlacement): string[] => [
    ...[...substitutionOverlaySvg([placement]).matchAll(/class="(mg-sub-[a-z-]+)"[^>]*? opacity="([0-9.]+)"/g)]
      .filter((part) => Number(part[2]) > 0.02)
      .map((part) => `${part[1]} ${part[2]}`),
    `highlight ${placement.sourceHighlight.toFixed(3)}`,
  ];
  // The phases a value's routes can be in on three turns running. A value's
  // hops are routed together, so they share a turn's phase; and a value is
  // read, then carried, then gone, never read again once it has set out.
  const after: Record<string, readonly (string | undefined)[]> = {
    none: [undefined, "source", "transfer"], source: ["source", "transfer", undefined], transfer: ["transfer", undefined],
  };
  const next = (from: string | undefined) => fc.constantFrom(...after[from ?? "none"]!);
  const phases = next(undefined).chain((a) => next(a).chain((b) => next(b).map((c) => [a, b, c] as const)));
  const values = fc.array(fc.record({
    hops: fc.array(fc.tuple(fc.nat(), fc.boolean()), { minLength: 1, maxLength: 6 }),
    phases,
  }), { minLength: 1, maxLength: 3 });
  fc.assert(fc.property(values, fc.boolean(), (bound, morph) => {
    const turn = (which: 0 | 1 | 2): RouteRecord[] => bound.flatMap(({ hops, phases }, value) => {
      const phase = phases[which];
      return phase === undefined ? [] : hops.map(([parent, drawn], index) =>
        ({ ...route(String(value), `${value}:${parent % (index + 1)}`, `${value}:${index + 1}`, drawn), phase }));
    });
    const drawn = (placements: readonly SubstitutionPlacement[]) =>
      new Map(placements.map((placement) => [placement.targetKey, strengths(placement)]));
    const settling = drawn(interpolateSubstitutions(turn(0), turn(1), 1, undefined, morph));
    const leaving = drawn(interpolateSubstitutions(turn(1), turn(2), 0, undefined, morph));
    const nothing = ["highlight 0.000"];
    for (const key of new Set([...settling.keys(), ...leaving.keys()])) {
      assert.deepEqual(leaving.get(key) ?? nothing, settling.get(key) ?? nothing, `hop into ${key}`);
    }
  }), { seed: 927, numRuns: 500 });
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
      // The call at `destination` is rewritten, and what the run says replaced
      // it is the rule instance's body, which `blockStage` reads off the match.
      const [names] = identities(
        turns,
        [[], [{ at: destination, from: destination }]],
        [[], [{ at: destination, from: ["h1~m0", 2], whole: true }]],
      );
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

test("a value replacing its call keeps the call's outline while it travels in from the rule", async () => {
  // A slot keeps the container its term had on the step that rewrites it, and
  // the container is the slot's: the call's outline shrinks around the value
  // while the value comes in from the rule's body. Named by the value, the
  // container had no block before it, so the call's faded out as a new one
  // faded in around the value.
  const engine = await open();
  try {
    for (const value of ["cool", "42", "𝔘"]) {
      for (let depth = 0; depth <= 4; depth += 1) {
        const wrap = (term: string) => "(* 3 ".repeat(depth) + term + ")".repeat(depth);
        const turns: Turn[] = [
          [["h1", engine.parse(wrap("(colour blue)"))], ["h1~m0", engine.parse(`(= (colour blue) ${value})`)]],
          [["h1", engine.parse(wrap(value))]],
        ];
        const destination = ["h1", ...Array<number>(depth).fill(2)];
        const [names, held] = identities(
          turns,
          [[], [{ at: destination, from: destination }]],
          [[], [{ at: destination, from: ["h1~m0", 2], whole: true }]],
        );
        const drawn = turns.map((turn, index) => turn.flatMap(([cell, atom], position) => {
          const box = build(atom, 0, [cell], false, SITE_SETTINGS, names[index], held[index]);
          place(box, 0, position * 200);
          return boxesToPrimitives([box]);
        }));
        const call = names[0]!.get(pathKey(destination))!;
        const body = names[0]!.get(pathKey(["h1~m0", 2]))!;
        const kept = drawn[1]!.filter((p) => p.kind === "path" && p.key === `b:${pathKey(destination)}`);
        assert.deepEqual(kept.map((p) => p.identity), [call], `the slot keeps the call's container, depth ${depth}`);
        const glyph = drawn[1]!.find((p) => p.kind === "text" && p.key === `t:${pathKey(destination)}`);
        assert.equal(glyph?.identity, body, "the value is the rule's body");
        for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
          const tween = interpolate(drawn[0]!, drawn[1]!, fraction);
          const drawnAs = (kind: string, identity: string) =>
            tween.filter((p) => p.kind === kind && p.identity === identity).map((p) => p.opacity);
          assert.deepEqual(drawnAs("path", call), [1], `${value}: the call's outline is one block throughout, depth ${depth}`);
          assert.deepEqual(drawnAs("text", body), [1], `${value}: the value travels whole, depth ${depth}`);
        }
      }
    }
  } finally { engine.dispose(); }
});

test("a leaf a form hands over keeps the form's outline while it rises into the form's place", async () => {
  // The same rule for a part a form hands over inside its own cell, as
  // `if-error` hands over an operand and `if` a branch: the slot's outline is
  // the form's, shrinking around the value, and the value is the leaf that
  // stood in the form. Named by the leaf's place in the form, where a leaf has
  // no outline of its own, the form's outline faded out as a new one faded in.
  const engine = await open();
  try {
    for (const [written, selected] of [
      ["(if-error (Error x y) refused answered)", 2],
      ["(if False yes no)", 3],
      ["(if-error 5 caught 𝔘)", 3],
    ] as const) {
      const leaf = text((engine.parse(written) as Expression).items[selected]!);
      for (let depth = 0; depth <= 3; depth += 1) {
        const wrap = (term: string) => "(* 3 ".repeat(depth) + term + ")".repeat(depth);
        const turns: Turn[] = [[["h1", engine.parse(wrap(written))]], [["h1", engine.parse(wrap(leaf))]]];
        const destination = ["h1", ...Array<number>(depth).fill(2)];
        const origin = [...destination, selected];
        const [names, held] = identities(
          turns,
          [[], [{ at: destination, from: origin }]],
          [[], [{ at: destination, from: origin, whole: true }]],
        );
        const drawn = turns.map((turn, index) => turn.flatMap(([cell, atom], position) => {
          const box = build(atom, 0, [cell], false, SITE_SETTINGS, names[index], held[index]);
          place(box, 0, position * 200);
          return boxesToPrimitives([box]);
        }));
        const form = names[0]!.get(pathKey(destination))!;
        const value = names[0]!.get(pathKey(origin))!;
        const kept = drawn[1]!.filter((p) => p.kind === "path" && p.key === `b:${pathKey(destination)}`);
        assert.deepEqual(kept.map((p) => p.identity), [form], `${written}: the slot keeps the form's container, depth ${depth}`);
        const glyph = drawn[1]!.find((p) => p.kind === "text" && p.key === `t:${pathKey(destination)}`);
        assert.equal(glyph?.identity, value, `${written}: the value is the leaf that stood at ${JSON.stringify(origin)}`);
        for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
          const tween = interpolate(drawn[0]!, drawn[1]!, fraction);
          const drawnAs = (kind: string, identity: string) =>
            tween.filter((p) => p.kind === kind && p.identity === identity).map((p) => p.opacity);
          assert.deepEqual(drawnAs("path", form), [1], `${written}: the form's outline is one block throughout, depth ${depth}`);
          assert.deepEqual(drawnAs("text", value), [1], `${written}: the leaf travels whole, depth ${depth}`);
        }
      }
    }
  } finally { engine.dispose(); }
});
