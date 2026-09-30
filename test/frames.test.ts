/**
 * Purpose: hold the animation between two frames to its recorded frames, and to
 *   the things a step is supposed to say.
 * Assumes: `fixtures/frames.json` is the input and `fixtures/frames-expected.json`
 *   what `frames-record.ts` drew for it when `npm run record` last ran.
 * Guarantees: the drawn SVG is compared character for character and every
 *   placement to the last bit.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { recordedCases } from "./player-record.js";
import {
  DEPARTURE,
  interpolate,
  leaving,
  prepareFrame,
  type PreparedFrame,
  type Frame,
} from "../src/frames.js";
import { readFixture } from "./fixture.js";
import { AMOUNTS, CASES, drawn, frameAnswer, frameKey } from "./frames-record.js";

const EXPECTED = readFixture<Record<string, Record<string, unknown>>>("frames-expected.json");
/** A whole reduction, for the invariants that need one. */
const PLAYER = recordedCases() as unknown as Record<string, { frames: readonly unknown[] }>;

describe("the frames between two settled ones", () => {
  test("every frame draws exactly its recorded SVG", () => {
    for (const each of CASES) {
      for (const amount of AMOUNTS) {
        const key = frameKey(each, amount);
        assert.equal(frameAnswer(each, amount)["svg"], EXPECTED[key]?.["svg"], key);
      }
    }
  });

  test("every placement matches its recorded one to the last bit", () => {
    for (const each of CASES) {
      for (const amount of AMOUNTS) {
        const key = frameKey(each, amount);
        const { svg: _drawn, ...placed } = frameAnswer(each, amount);
        const { svg: _recorded, ...recorded } = EXPECTED[key] ?? {};
        assert.deepEqual(placed, recorded, key);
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
    const played = PLAYER["a-recursive-call"] as { frames: readonly unknown[] };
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

  test("a redex root turns into its answer while its arguments go into it at their own size", () => {
    // `(+ 1 2)` -> `3` draws the `+` turning into the `3` in its place, whole,
    // and `1` and `2` going into that node as it is drawn at their own size,
    // where all three used to close to a point for the `3` to open out of
    // [reported 2026-09-30 13:52: "it squishes in just to squish back out,
    // rather than morphing to the new result"].
    const answering = CASES.find((each) => each.name === "a redex answers");
    assert.ok(answering !== undefined);
    const early = drawn(answering, 0.2);
    const turned = early.nodes.find((node) => node.key === "z");
    assert.ok(turned !== undefined, "the answer is on screen");
    assert.equal(turned.opacity, 1, "the redex turning into the answer is not drawn whole");
    assert.ok(!early.nodes.some((node) => node.key === "a"), "the redex root is drawn beside the answer it turns into");

    const settled = new Map(prepareFrame(answering.first).slots.map((slot) => [slot.key, slot]));
    const consumed = early.nodes.filter((node) => ["b", "c"].includes(node.key));
    assert.equal(consumed.length, 2, "an argument is gone before it went in");
    for (const node of consumed) {
      const was: (typeof answering.first.nodes)[number] | undefined =
        answering.first.nodes.find((each) => each.key === node.key);
      assert.ok(was !== undefined);
      const started = Math.hypot(was.x - turned.x, was.y - turned.y);
      const now = Math.hypot(node.x - turned.x, node.y - turned.y);
      assert.ok(now < started, `${node.key} did not travel into the answer`);
      assert.deepEqual(node.points, settled.get(node.key)?.points, `${node.key} changed size going in`);
    }
  });

  test("different node identities stay distinct however alike or close they look", () => {
    // The frame builder decided which nodes survive. A second pairing here
    // renamed match-under's trusted node on the first drawing of its step.
    const shape = { role: "number", width: 24, fill: "", border: "", borderOpacity: 0.3,
      textColor: "", hollow: false, active: false, control: false, label: "", leaf: false,
      text: "42", slot: "h1", cell: "h1" } as const;
    fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: -1000, max: 1000 }),
      fc.constantFrom("h1", "h1~m0", "h2"), (x, y, cell) => {
        const first: Frame = { nodes: [{ ...shape, key: "old", x: 0, y: 0 }], edges: [], viewport: { panX: 0, panY: 0, scale: 1 } };
        const second: Frame = { ...first, nodes: [{ ...shape, key: "new", x, y, cell }] };
        const drawn = interpolate(prepareFrame(first), prepareFrame(second), .1);
        assert.equal(drawn.nodes.find(node => node.key === "old")?.opacity, leaving(.1));
        assert.equal(drawn.nodes.find(node => node.key === "new")?.opacity, .1);
      }), { seed: 2836, numRuns: 200 });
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
