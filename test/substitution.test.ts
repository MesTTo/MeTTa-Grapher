/**
 * Purpose: hold the substitution motion to what the Python it was ported from
 *   answers, over fixtures that exercise every branch of it.
 * Assumes: `test/fixtures/substitution.json` is the input and
 *   `substitution-expected.json` what the Python answered for it.
 * [tested: npm test; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { canonicalAtom } from "../src/canonical.js";
import type { TokenSurface } from "../src/color.js";
import { open } from "../src/engine.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  geometryRecords,
  interpolateSubstitutions,
  miniature,
  substitutionOverlaySvg,
  substitutionRecords,
  trailArc,
  type Binding,
  type DrawnNode,
  type MatchGroup,
  type RouteRecord,
} from "../src/substitution.js";

interface Fixtures {
  miniatures: string[];
  bindings: { name: string; bindings: { name: string; value: string; path: number[] }[] }[];
  routes: {
    name: string;
    surface?: TokenSurface;
    groups: { from: string; into: string; bindings: { name: string; value: string; path: number[] }[] }[];
    nodes: DrawnNode[];
  }[];
  hops: { x: number; y: number; value: string; role: string; width: number; scale: number; toX: number; toY: number; bend: number }[];
}

const read = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));

const FIXTURES = read("substitution.json") as Fixtures;
const EXPECTED = read("substitution-expected.json") as {
  miniature: Record<string, unknown>;
  records: Record<string, unknown>;
  geometry: Record<string, unknown>;
  interpolated: Record<string, unknown>;
  trailArc: unknown[];
};

/** Compared as VALUES, because Python writes a whole float `60.0` and JSON `60`. */
function sameValue(left: unknown, right: unknown, where: string): void {
  if (typeof left === "number" && typeof right === "number") {
    assert.equal(left, right, where);
    return;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    assert.equal(left.length, right.length, `${where}: length`);
    left.forEach((item, index) => sameValue(item, right[index], `${where}[${index}]`));
    return;
  }
  if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
    const a = left as Record<string, unknown>;
    const b = right as Record<string, unknown>;
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), `${where}: keys`);
    for (const key of Object.keys(a)) sameValue(a[key], b[key], `${where}.${key}`);
    return;
  }
  assert.deepEqual(left, right, where);
}

describe("carrying a value into an equation's holes", () => {
  // One engine for the suite, because the only thing asked of it here is
  // `parse`, which reads source and leaves nothing behind. A test that RUNS a
  // program gets its own, since a shared one carries the last program's atoms
  // into the next.
  let engine: Awaited<ReturnType<typeof open>>;

  before(async () => {
    engine = await open();
  });

  after(() => {
    engine.dispose();
  });

  const bind = (b: { name: string; value: string; path: number[] }): Binding => ({
    name: b.name,
    value: engine.parse(b.value),
    path: b.path,
  });
  const routed = (each: Fixtures["routes"][number]): RouteRecord[] => {
    const groups: MatchGroup[] = each.groups.map((g) => ({
      from: g.from,
      into: g.into,
      bindings: substitutionRecords(g.bindings.map(bind)),
    }));
    return geometryRecords(groups, each.nodes, { tokenSurface: each.surface ?? "graph" });
  };

  test("a compound value is the little graph it is, and one atom is not", () => {
    // A token carrying `(S Z)` was a pill with the text `(S Z)` in it, and what
    // landed was two nodes joined by a line.
    for (const source of FIXTURES.miniatures) {
      sameValue(
        miniature(canonicalAtom(engine.parse(source))),
        EXPECTED.miniature[source],
        `miniature ${source}`,
      );
    }
    assert.equal(miniature(engine.parse("Z")), null);
  });

  test("a match's bindings read the same", () => {
    for (const each of FIXTURES.bindings) {
      sameValue(
        substitutionRecords(each.bindings.map(bind)),
        EXPECTED.records[each.name],
        each.name,
      );
    }
  });

  test("each value is routed from where it sat to the holes that take it", () => {
    for (const each of FIXTURES.routes) {
      sameValue(routed(each), EXPECTED.geometry[each.name], each.name);
    }
  });

  test("a binding whose argument is not drawn produces no record at all", () => {
    // An arrow from an invented point claims a propagation the run never made.
    const missing = FIXTURES.routes.find((each) => each.name === "origin not drawn");
    assert.ok(missing !== undefined);
    assert.deepEqual(routed(missing), []);
  });

  test("the motion between two frames, at five points and both morph modes", () => {
    for (const each of FIXTURES.routes) {
      const records = routed(each);
      const first = records.map((r) => ({ ...r, phase: "source" }));
      const second = records.map((r) => ({ ...r, phase: "transfer" }));
      for (const amount of [0.0, 0.25, 0.5, 0.75, 1.0]) {
        for (const morph of [false, true]) {
          const placements = interpolateSubstitutions(
            first,
            second,
            amount,
            DEFAULT_SUBSTITUTION_MOTION,
            morph,
          );
          const key = `${each.name}@${amount.toFixed(2)}/${morph ? "True" : "False"}`;
          sameValue(
            {
              placements: placements.map(({ trail: _trail, ...rest }) => rest),
              svg: substitutionOverlaySvg(placements),
            },
            EXPECTED.interpolated[key],
            key,
          );
        }
      }
    }
  });

  test("bindings set out one behind the next, not all on one beat", () => {
    // A rule binds its variables in the order they are read, so drawing them on
    // one beat says they happened at once when what happened was a sequence.
    const fanned = FIXTURES.routes.find((each) => each.name === "fanned out") as Fixtures["routes"][number];
    const records = routed(fanned);
    const first = records.map((r) => ({ ...r, phase: "source" }));
    const second = records.map((r) => ({ ...r, phase: "transfer" }));
    const early = interpolateSubstitutions(first, second, 0.2, DEFAULT_SUBSTITUTION_MOTION);

    assert.ok(records.length > 1, "the fixture propagates a value through several holes");
    assert.equal(early.length, 1, "only the first hop can be visible before it arrives");
    assert.ok(early[0]!.progress > 0 && early[0]!.progress < 1);
  });

  test("an already-made hop bends against the live route", () => {
    FIXTURES.hops.forEach((hop, index) => {
      sameValue(
        trailArc(
          { x: hop.x, y: hop.y, value: hop.value, role: hop.role, width: hop.width, scale: hop.scale },
          hop.toX,
          hop.toY,
          hop.bend,
        ),
        EXPECTED.trailArc[index],
        `hop ${index}`,
      );
    });
  });
});
