/**
 * Purpose: hold the graph lane to drawing the line into an argument its form
 *   takes as written as held, and every other line solid, in the frames a run
 *   settles on and in the drawings between them.
 * Assumes: TSMeTTa types `if` `(-> Bool Atom Atom $t)`, so it evaluates its
 *   condition and takes its branches as written, and `let` holds its pattern
 *   and body [tested 2026-09-27T18:13:28+10:00: test/held-arguments.test.ts].
 * Owns resources: one engine, disposed after the suite [source
 *   2026-09-27T18:27:00+10:00: test/held-edges.test.ts `before` and `after`].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { graphFrameSvg, interpolate, prepareFrame, type Frame, type FrameNode } from "../src/frames.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { cellsOf } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { OPENING } from "../src/workspace/examples.js";
import type { Run } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { frameAt, runOf } from "../src/workspace/run.js";
import { CASES } from "./frames-record.js";

let engine: MeTTa;
const runs = new Map<string, { readonly semantic: readonly ReductionFrame[]; readonly run: Run }>();

before(async () => {
  engine = await open();
  for (const title of ["Factorial", "Types, state"]) {
    const source = (OPENING.find(([name]) => name.startsWith(title)) as readonly [string, string])[1];
    const semantic = reduceWorkspace(engine, source, () => {});
    runs.set(title, { semantic, run: runOf(semantic, DEFAULT_GRAPHER_SETTINGS) });
  }
});

after(() => {
  engine.dispose();
});

/** Each line of a frame, by the node it leads out of and the node it leads into. */
function lines(frame: Frame): { readonly from: FrameNode; readonly into: FrameNode; readonly held: boolean }[] {
  const byKey = new Map(frame.nodes.map((node) => [node.key, node]));
  return frame.edges.map((edge) => ({
    from: byKey.get(edge.a) as FrameNode,
    into: byKey.get(edge.b) as FrameNode,
    held: edge.held === true,
  }));
}

describe("a line into an argument its form takes as written", () => {
  test("is held exactly where its frame says a form holds that argument", () => {
    // By cell and path alone, so no name decides it.
    for (const [title, { semantic, run }] of runs) {
      semantic.forEach((made, index) => {
        const cells = cellsOf(made);
        const [offset] = made.focus ?? [0];
        const wanted = made.held.map(([head, path]) => `${cells[offset + head]}|${path.join(",")}`).sort();
        const drawn = lines(run.frames[index]!)
          .filter(({ held }) => held)
          .map(({ into }) => `${into.cell}|${(into.at ?? []).join(",")}`)
          .sort();
        assert.deepEqual(drawn, wanted, `${title}, frame ${index}`);
      });
    }
  });

  test("is held into an if's branches and a let's pattern and body, and nowhere else", () => {
    let seen = 0;
    for (const [title, { semantic, run }] of runs) {
      // A stored atom is the one term no frame is about: its cell is never in
      // any frame's focus.
      const focused = new Set(semantic.flatMap((made) => {
        const [offset, count] = made.focus ?? [0, made.frontier.length];
        return (made.slots ?? []).slice(offset, offset + count);
      }));
      for (const frame of run.frames) {
        for (const { from, into, held } of lines(frame)) {
          // Which argument of its parent's term the node the line leads into is.
          const place = into.at?.[into.at.length - 1];
          const branch = from.name === "if" && (place === 2 || place === 3);
          const bound = from.name === "let" && (place === 1 || place === 3);
          const stored = !focused.has(String(into.cell));
          if (stored) {
            assert.equal(held, false, `${title}: a stored atom's line into ${into.name} is held`);
          } else if (branch || bound) {
            assert.equal(held, true, `${title}: the line from ${from.name} into its argument ${place} is not held`);
            seen += 1;
          } else if (from.name === "if" || from.name === "let") {
            assert.equal(held, false, `${title}: the line from ${from.name} into its argument ${place} is held`);
          }
        }
      }
    }
    assert.ok(seen > 0, "no held line was drawn");
  });

  test("is held while its call waits as when its turn comes", () => {
    // The runtime example's last call waits through the three before it.
    const { semantic } = runs.get("Types, state")!;
    const heldOf = (made: ReductionFrame, slot: string): string[] => {
      const [offset] = made.focus ?? [0];
      const at = (made.slots ?? []).indexOf(slot) - offset;
      return made.held.filter(([head]) => head === at).map(([, path]) => path.join(",")).sort();
    };
    const slot = semantic[0]!.slots![semantic[0]!.slots!.length - 1]!;
    const waiting = heldOf(semantic[0]!, slot);
    const turn = semantic.find((made) => {
      const [offset, count] = made.focus ?? [0, 0];
      return (made.slots ?? []).slice(offset, offset + count).includes(slot);
    });
    assert.ok(turn !== undefined && waiting.length > 0, `${slot} holds ${waiting.length} arguments while it waits`);
    assert.deepEqual(heldOf(turn, slot), waiting);
  });

  test("is drawn dotted, and a frame with none draws no dashed line", () => {
    const { run } = runs.get("Factorial")!;
    let dotted = 0;
    for (let drawing = 0; drawing < run.count; drawing += 7) {
      const frame = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
      for (const edge of frame.edges) {
        const held = edge.held ?? 0;
        assert.ok(held >= 0 && held <= 1, `drawing ${drawing}: a line is ${held} held`);
      }
      const svg = graphFrameSvg(frame, 700, 350);
      dotted += (svg.match(/stroke-dasharray="1\.4 3\.1"/g) ?? []).length;
      if (!frame.edges.some((edge) => (edge.held ?? 0) > 0)) {
        assert.ok(!/<line[^>]*stroke-dasharray/.test(svg), `drawing ${drawing}: a solid frame drew a dashed line`);
      }
    }
    assert.ok(dotted > 0, "no line was drawn dotted");
  });

  test("that a step makes held eases from solid to dotted, never back", () => {
    // One recorded case, the second frame the first with one line held.
    const still = CASES.find((each) => each.name === "nothing moves") as (typeof CASES)[number];
    const [line] = still.first.edges;
    assert.ok(line !== undefined, "the case draws no line");
    const second: Frame = { ...still.first, edges: still.first.edges.map((edge) => (edge === line ? { ...edge, held: true } : edge)) };
    const amounts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
    const helds = amounts.map((amount) =>
      interpolate(prepareFrame(still.first), prepareFrame(second), amount).edges.find((edge) => edge.into === line.b)?.held ?? 0,
    );
    assert.equal(helds[0], 0);
    assert.equal(helds[helds.length - 1], 1);
    helds.slice(1).forEach((held, at) => assert.ok(held >= helds[at]!, `held went back from ${helds[at]} to ${held}`));
  });
});
