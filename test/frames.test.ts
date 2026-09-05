/**
 * Purpose: hold the animation between two frames to what the Python it was
 *   ported from produces, and to the things a step is supposed to say.
 * Assumes: `test/fixtures/frames.json` is the input and `frames-expected.json`
 *   what the Python answered for it.
 * Guarantees: the DRAWN SVG is compared character for character; the raw
 *   sampled outlines are compared to a tolerance, because V8's cosine and the
 *   platform's libm disagree in the last bit and a coordinate is written to
 *   three decimals.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { CASES as PLAYER_CASES } from "./player-record.js";
import { fileURLToPath } from "node:url";
import {
  DEPARTURE,
  graphFrameSvg,
  interpolate,
  leaving,
  prepareFrame,
  type PreparedFrame,
  rankedPairs,
  type Frame,
} from "../src/frames.js";

const read = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));

const CASES = read("frames.json") as { name: string; first: Frame; second: Frame }[];
const EXPECTED = read("frames-expected.json") as Record<string, { svg: string; nodes: unknown[] }>;
const AMOUNTS = [0.0, 0.2, 0.45, 0.5, 0.8, 1.0];
/** A whole reduction, for the invariants that need one. */
const PLAYER = PLAYER_CASES as unknown as Record<string, { frames: readonly unknown[] }>;

/**
 * Numbers within a tolerance, everything else exactly.
 *
 * The tolerance is for the sampled outlines only: V8's `Math.cos` and the
 * platform's libm disagree in the 16th significant digit, which moves 287 of
 * the coordinates across these 30 frames and none of the drawings.
 */
function close(left: unknown, right: unknown, where: string): void {
  if (typeof left === "number" && typeof right === "number") {
    assert.ok(
      Math.abs(left - right) <= 1e-9 * Math.max(1, Math.abs(left)),
      `${where}: ${left} vs ${right}`,
    );
    return;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    assert.equal(left.length, right.length, `${where}: length`);
    left.forEach((item, index) => close(item, right[index], `${where}[${index}]`));
    return;
  }
  if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
    const a = left as Record<string, unknown>;
    const b = right as Record<string, unknown>;
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), `${where}: keys`);
    for (const key of Object.keys(a)) close(a[key], b[key], `${where}.${key}`);
    return;
  }
  assert.deepEqual(left, right, where);
}

const drawn = (each: { first: Frame; second: Frame }, amount: number) =>
  interpolate(prepareFrame(each.first), prepareFrame(each.second), amount, undefined, amount);

describe("the frames between two settled ones", () => {
  test("every frame draws exactly the SVG the Python draws", () => {
    for (const each of CASES) {
      for (const amount of AMOUNTS) {
        const key = `${each.name}@${amount.toFixed(2)}`;
        assert.equal(
          graphFrameSvg(drawn(each, amount), 800, 440),
          (EXPECTED[key] as { svg: string }).svg,
          key,
        );
      }
    }
  });

  test("every placement matches, outlines to the last bit the drawing can show", () => {
    for (const each of CASES) {
      for (const amount of AMOUNTS) {
        const key = `${each.name}@${amount.toFixed(2)}`;
        const frame = drawn(each, amount);
        close(
          JSON.parse(
            JSON.stringify({
              nodes: frame.nodes,
              edges: frame.edges,
              viewport: frame.viewport,
              regions: frame.regions,
              tray: frame.tray,
              redex: frame.redex,
            }),
          ),
          (() => {
            const { svg: _svg, ...rest } = EXPECTED[key] as Record<string, unknown>;
            return rest;
          })(),
          key,
        );
      }
    }
  });

  /**
   * Both invariants over a REAL run rather than the two-frame fixtures.
   *
   * `frames.json` holds no transition where a node hands its value off, so a
   * duplicate placement on that beat passes unnoticed there. The recursive call
   * hands `3` off four times, which is where it was reported.
   */
  describe("over every transition of a real run", () => {
    const played = PLAYER["a recursive call"] as { frames: readonly unknown[] };
    const prepared = played.frames.map((frame) => prepareFrame(frame as Frame));
    const AT = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

    test("no node is drawn twice in the same frame", () => {
      for (let step = 1; step < prepared.length; step += 1) {
        for (const amount of AT) {
          const frame = interpolate(
            prepared[step - 1] as PreparedFrame,
            prepared[step] as PreparedFrame,
            amount,
            undefined,
            amount,
          );
          const seen = new Set<string>();
          for (const node of frame.nodes) {
            assert.equal(
              seen.has(node.key),
              false,
              `step ${step}@${amount}: ${node.key} is placed twice`,
            );
            seen.add(node.key);
          }
        }
      }
    });

    /**
     * A line joining two nodes that both stay is drawn the whole way.
     *
     * It is what holds a form together: a call losing the line to its own
     * argument for a frame reads as the argument coming loose, and nothing in
     * the run said it did [reported 2026-09-06, drawing 1 of 342 drew 13 edges
     * where the settled frame either side draws 14].
     */
    test("a line joining two nodes that stay never blinks out", () => {
      for (let step = 1; step < prepared.length; step += 1) {
        const before = prepared[step - 1] as PreparedFrame;
        const after = prepared[step] as PreparedFrame;
        const held = new Set(before.edges.map((edge) => edge.key));
        const both = after.edges.filter((edge) => held.has(edge.key)).length;
        if (both === 0) continue;
        for (const amount of AT) {
          const frame = interpolate(before, after, amount, undefined, amount);
          assert.ok(
            frame.edges.length >= both,
            `step ${step}@${amount}: ${both} lines are in both settled frames ` +
              `and only ${frame.edges.length} are drawn`,
          );
        }
      }
    });
  });

  test("a node with nowhere to go is gone before the step is", () => {
    // Leaving inside the first part of the step reads as one thing happening
    // and then the next, rather than a parent hanging about at half strength
    // while its replacement arrives underneath it.
    assert.equal(leaving(0), 1);
    assert.equal(leaving(DEPARTURE), 0);
    assert.equal(leaving(1), 0);
  });

  test("a consumed node travels into the point its answer grows from", () => {
    // `(+ 1 2)` -> `3` draws `+`, `1` and `2` converging on the node `3` grows
    // out of, rather than three labels fading where they stand.
    const answering = CASES.find((each) => each.name === "a redex answers");
    assert.ok(answering !== undefined);
    const early = drawn(answering, 0.2);
    const grown = early.nodes.find((node) => node.key === "z");
    const consumed = early.nodes.filter((node) => ["a", "b", "c"].includes(node.key));

    assert.ok(grown !== undefined, "the answer is on screen");
    assert.equal(consumed.length, 3, "and so is everything it replaced");
    let closed = 0;
    for (const node of consumed) {
      const reach = Math.max(...node.points.map(([x, y]) => Math.sqrt(x * x + y * y)));
      const was: (typeof answering.first.nodes)[number] | undefined =
        answering.first.nodes.find((each) => each.key === node.key);
      assert.ok(was !== undefined);
      const started = Math.sqrt((was.x - grown.x) ** 2 + (was.y - grown.y) ** 2);
      const now = Math.sqrt((node.x - grown.x) ** 2 + (node.y - grown.y) ** 2);
      assert.ok(now <= started + 1e-9, `${node.key} moved AWAY from the answer`);
      if (now < started) closed += 1;
      assert.ok(reach < 20, `${node.key} did not shrink as it went`);
    }
    // The redex ROOT is replaced in place, so it has no distance to close; its
    // arguments do, and they are what has to be seen converging.
    assert.equal(closed, 2, "the arguments did not travel into the answer");
  });

  test("a node never pairs with a node of another box", () => {
    // Matching on text and role alone let an unrelated atom's `42` be claimed
    // by a call's answer and flown across the canvas. The boundary is the CELL:
    // a call and the equation instance drawn beside it share a SLOT and are two
    // separate boxes, and pairing across them flew the instance's body six
    // hundred units into the call's place, stranding its leaves.
    const shape = { role: "number", width: 24, fill: "", border: "", borderOpacity: 0.3,
      textColor: "", hollow: false, active: false, control: false, label: "", leaf: false,
      points: [], radius: 0 } as const;
    const call = { ...shape, key: "s", text: "42", x: 0, y: 0, slot: "h1", cell: "h1" };
    const instance = { ...shape, key: "t", text: "42", x: 5, y: 0, slot: "h1", cell: "h1~m0" };

    // Same slot, different cells: the case that was flying across the picture.
    assert.deepEqual(rankedPairs([call], [instance]), []);
    // Different slots as well, which was the case this always caught.
    assert.deepEqual(rankedPairs([call], [{ ...instance, slot: "h2", cell: "h2" }]), []);
    // The same box, which is the only thing that may pair.
    assert.deepEqual(rankedPairs([call], [{ ...instance, cell: "h1" }]), [["s", "t"]]);
  });

  test("what is happening is drawn over what is not", () => {
    // A drawing is a stack, and a node that is leaving was being appended last
    // and drawn over the call that is reducing.
    const held = CASES.find((each) => each.name === "nothing moves") as (typeof CASES)[number];
    const active: Frame = {
      ...held.first,
      nodes: held.first.nodes.map((node, index) => ({ ...node, active: index === 0 })),
    };
    const frame = interpolate(prepareFrame(held.first), prepareFrame(active), 0.5);
    const order = frame.nodes.map((node) => node.active);

    assert.deepEqual(order, [...order].sort((a, b) => Number(a) - Number(b)));
  });
});
