/**
 * Purpose: hold retained connections to one stroke with continuous colour and
 *   no opacity dip, through generated replacements and every catalog and
 *   recorded program drawing in both lanes.
 * Owns resources: settledSource disposes each run's engine; only one run is
 *   retained at a time [source 2026-09-29T18:12:36+10:00:
 *   test/programs.ts settledSource and the awaited corpus subtests below].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import fc from "fast-check";
import { lerpColor } from "../src/color.js";
import { interpolate, prepareFrame, type DrawnEdge, type Frame, type FrameNode } from "../src/frames.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { clipCoveredLine, sampleShape, SHAPE_POINTS } from "../src/shapes.js";
import { interpolateSubstitutions, substitutionLayers, type RouteRecord, type SubstitutionPlacement } from "../src/substitution.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { sampleAt, stepDrawing } from "../src/workspace/model.js";
import { blockAt, blocksOf, frameAt, runOf } from "../src/workspace/run.js";
import { real } from "./arbitraries.js";
import { PROGRAMS, settledSource } from "./programs.js";

/** A source-over composite, so two faint strokes cannot pass as one whole stroke. */
const composite = (alphas: readonly number[]): number => 1 - alphas.reduce((clear, alpha) => clear * (1 - alpha), 1);

/** Index once per drawing: O(E) time/space, then O(1) per tree connection. */
function byChild(edges: readonly DrawnEdge[]): Map<string, DrawnEdge[]> {
  const found = new Map<string, DrawnEdge[]>();
  for (const edge of edges) {
    const group = found.get(edge.into);
    if (group === undefined) found.set(edge.into, [edge]);
    else group.push(edge);
  }
  return found;
}

/** A separated pair leaves an exposed connector at every generated position. */
function node(key: string, y: number, x = 0, width = 40): FrameNode {
  return { key, x, y, width, text: key, role: "symbol", fill: "#454c5a", border: "#454c5a",
    borderOpacity: 1, textColor: "#ffffff", hollow: true, active: false, control: false,
    label: "", leaf: true, at: y === 0 ? [] : [1] };
}

const edge = (b: string, color: string) => ({ key: `parent>${b}`, a: "parent", b,
  colorA: "#f2cc60", colorB: color });

for (const replaced of [false, true]) {
  test(`${replaced ? "a recorded replacement" : "retained endpoint identities"} keeps one opaque OKLab colour tween`, () => {
    fc.assert(fc.property(real(0, 1), real(-30, 30), real(28, 90), (amount, x, width) => {
      const into = replaced ? "answer" : "argument";
      const first: Frame = { nodes: [node("parent", 0), node("argument", 140)],
        edges: [edge("argument", "#ff7b72")], viewport: { panX: 0, panY: 0, scale: 1 },
        ...(replaced ? { emerges: { answer: "argument" } } : {}) };
      const second: Frame = { ...first, nodes: [node("parent", 0), node(into, 140, x, width)],
        edges: [edge(into, "#39c5cf")] };
      const drawn = interpolate(prepareFrame(first), prepareFrame(second), amount);
      assert.equal(drawn.edges.length, 1);
      const line = drawn.edges[0]!;
      assert.equal(line.opacity, 1);
      assert.equal(line.colorA, "#f2cc60");
      assert.equal(line.colorB, lerpColor("#ff7b72", "#39c5cf", amount));
      assert.ok(["argument", into].includes(line.into));
    }), { seed: 290929, numRuns: 1000 });
  });
}

test("new connections and copies still enter, and removed connections still leave", () => {
  const first: Frame = { nodes: [node("parent", 0), node("argument", 140)],
    edges: [edge("argument", "#ff7b72")], viewport: { panX: 0, panY: 0, scale: 1 },
    emerges: { copy: "argument" } };
  const second: Frame = { ...first, nodes: [...first.nodes, node("copy", 140, 180)],
    edges: [...first.edges, edge("copy", "#39c5cf")] };
  const middle = interpolate(prepareFrame(first), prepareFrame(second), .25);
  assert.equal(middle.edges.find(one => one.into === "argument")?.opacity, 1);
  assert.ok(middle.edges.find(one => one.into === "copy")!.opacity < 1);
  const empty: Frame = { ...first, nodes: [first.nodes[0]!], edges: [] };
  const leaving = interpolate(prepareFrame(first), prepareFrame(empty), .1);
  assert.ok(leaving.edges[0]!.opacity > 0 && leaving.edges[0]!.opacity < 1);
});

test("a connector ends on the outer visible replacement border", () => {
  fc.assert(fc.property(real(20, 100), real(20, 100), (oldWidth, newWidth) => {
    const points = (width: number) => sampleShape("symbol", width, SHAPE_POINTS);
    const parent = { x: -200, y: 0, points: points(30) };
    const target = { x: 0, y: 0, points: points(newWidth) };
    const cover = { x: 0, y: 0, points: points(oldWidth) };
    const clipped = clipCoveredLine(parent, target, [cover])!;
    assert.ok(Math.abs(clipped.ends[2] + Math.max(oldWidth, newWidth) / 2) < 1e-8);
    assert.equal(clipped.ends[3], 0);
    assert.equal(clipped.cover, oldWidth > newWidth ? 0 : undefined);
    assert.equal(clipCoveredLine(parent, target, [{ ...parent, points: points(50) }]), null);
  }), { seed: 290930, numRuns: 500 });
});

/** The route's two recorded identities, independent of its colour or position. */
const routeKey = (one: SubstitutionPlacement): string => JSON.stringify([one.sourceKey, one.targetKey]);

/** Each painted route's opacity, including duplicated strokes in one connection. */
function routes(placements: readonly SubstitutionPlacement[]): Map<string, number> {
  const groups = new Map<string, number>();
  for (const one of placements) {
    const alpha = one.opacity * settings.substitutionMotion.routeOpacity;
    // A route covered by its endpoint outlines has no exposed stroke. Its
    // geometric absence must not be mistaken for a lower opacity attribute.
    const ink = substitutionLayers([one], { motion: settings.substitutionMotion }).lines;
    if (ink !== "") assert.ok(ink.includes(`opacity="${alpha.toFixed(3)}"`));
    const key = routeKey(one);
    groups.set(key, 1 - (1 - (groups.get(key) ?? 0)) * (1 - alpha));
  }
  return groups;
}

test("a continuing binding route retains one full stroke in both lane render modes", () => {
  fc.assert(fc.property(real(0, 1), real(-50, 50), (amount, bend) => {
    const route: RouteRecord = { variable: "$x", value: "2", sourceKey: "source", targetKey: "target",
      cell: "call", path: [], originX: 0, originY: 0, targetX: 200, targetY: 80,
      originWidth: 28, targetWidth: 28, scale: 1, bend, fill: "#79c0ff", textColor: "#000000", glyphColor: "#000000", role: "number" };
    for (const morph of [false, true]) {
      const drawn = interpolateSubstitutions([route], [route], amount, settings.substitutionMotion, morph);
      assert.equal(drawn.length, 1);
      assert.equal(routes(drawn).get(routeKey(drawn[0]!)), settings.substitutionMotion.routeOpacity);
    }
  }), { seed: 290955, numRuns: 500 });
});

test("every catalog and recorded drawing retains connection opacity in both lanes", async context => {
  let graphChecks = 0, routeChecks = 0, routeComparisons = 0, drawings = 0;
  for (const [name, source] of [...CATALOG.map(one => [`catalog/${one.id}`, one.source] as const),
    ...Object.entries(PROGRAMS).map(([name, source]) => [`recorded/${name}`, source] as const)]) {
    await context.test(name, async () => {
      const run = runOf(await settledSource(source), settings);
      const blocks = blocksOf(run, settings);
      // Include the opening drawing even for a program with no transition.
      frameAt(run, 0, settings);
      blockAt(run, 0, settings);
      let covered = 1;
      for (let step = 1; step < run.frames.length; step++) {
        const start = stepDrawing(run, step - 1), end = stepDrawing(run, step);
        assert.equal(start, covered - 1, `${name}: a drawing was skipped between steps`);
        const before = run.frames[step - 1]!, after = run.frames[step]!;
        const first = frameAt(run, start, settings), last = frameAt(run, end, settings);
        const firstEdges = byChild(first.edges), lastEdges = byChild(last.edges);
        const parent = new Map(before.edges.map(one => [one.b, one.a]));
        const oldKeys = new Set(before.nodes.map(one => one.key)), newKeys = new Set(after.nodes.map(one => one.key));
        const retained = after.edges.flatMap(edge => {
          const origin = before.emerges?.[edge.b];
          // A kept child or a consumed root in the same parent's argument
          // port. This oracle uses the recorded edge endpoints directly.
          const from = oldKeys.has(edge.b) ? edge.b : origin !== undefined && !newKeys.has(origin) &&
            parent.get(origin) === edge.a ? origin : undefined;
          if (from === undefined || parent.get(from) !== edge.a) return [];
          const minimum = Math.min(composite((firstEdges.get(from) ?? []).map(one => one.opacity)),
            composite((lastEdges.get(edge.b) ?? []).map(one => one.opacity)));
          return minimum === 0 ? [] : [{ from, to: edge.b, minimum }];
        });
        const routeAt = (amount: number) => routes(interpolateSubstitutions(blocks.routed[step - 1]!,
          blocks.routed[step]!, blocks.progressCurve.at(amount), blocks.motion));
        const blockFirst = routeAt(0), blockLast = routeAt(1);
        const graphFirst = routes(first.substitutions), graphLast = routes(last.substitutions);
        for (let drawing = start + 1; drawing <= end; drawing++) {
          const drawn = frameAt(run, drawing, settings);
          const edges = byChild(drawn.edges);
          covered++;
          for (const { from, to, minimum } of retained) {
            const lines = from === to ? edges.get(to) ?? [] : [...edges.get(from) ?? [], ...edges.get(to) ?? []];
            assert.equal(lines.length, 1, `${name} drawing ${drawing}: expected one retained connection ${from} -> ${to}`);
            assert.ok(composite(lines.map(one => one.opacity)) + 1e-10 >= minimum,
              `${name} drawing ${drawing}: ${from} -> ${to} dipped to ${lines[0]!.opacity}, minimum ${minimum}`);
            graphChecks++;
          }
          const sample = sampleAt(run, drawing)!.amount;
          // Execute both production render paths, then check the placements
          // whose opacity their shared substitution renderer writes.
          blockAt(run, drawing, settings);
          for (const [was, now, current] of [[graphFirst, graphLast, routes(drawn.substitutions)],
            [blockFirst, blockLast, routeAt(sample)]]) {
            for (const [key, beforeAlpha] of was!) {
              const alpha = current!.get(key) ?? 0;
              const minimum = Math.min(beforeAlpha, now!.get(key) ?? 0);
              assert.ok(alpha + 1e-10 >= minimum, `${name} drawing ${drawing}: route ${key} dipped to ${alpha}, minimum ${minimum}`);
              routeComparisons++;
              if (minimum > 0) routeChecks++;
            }
          }
        }
      }
      assert.equal(covered, run.count, `${name}: the property did not visit every drawing`);
      drawings += covered;
    });
    // Yield between independent native runs so the runner can publish each
    // verdict and release the completed run's job-local references.
    await setImmediate();
  }
  context.diagnostic(`${drawings} drawings, ${graphChecks} retained graph strokes, ${routeComparisons} binding-route comparisons, ${routeChecks} binding routes visible at both step endpoints`);
  // The recordings can introduce and retire every route within a step. The
  // generated continuing-route property supplies that otherwise absent case.
  assert.ok(graphChecks > 0 && routeComparisons > 0 && drawings > 0);
});
