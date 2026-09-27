/**
 * Purpose: hold the graph frame builder to its recorded frames, and to the
 *   promises it makes whatever it is given.
 * Assumes: `fixtures/graph-frames-expected.json` is what `graph-frames-record.ts`
 *   answered when `npm run record` last ran [tested 2026-09-27T12:26:52+10:00:
 *   every comparison here passed against the file that run rewrote at
 *   2026-09-27T11:40:54+10:00].
 * Guarantees: at effort zero, where the packer keeps its greedy placement, and
 *   at the shipped effort, where it searches, every node, colour, box, camera,
 *   belt item and routed value of every program is compared to the last digit
 *   [tested 2026-09-27T12:26:52+10:00: "what the graph frame builder makes of
 *   a run", each drawn program at each of `EFFORTS`].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "tsmetta";
import { canonicalAtom } from "../src/canonical.js";
import { cellsOf } from "../src/regions.js";
import { open } from "../src/engine.js";
import type { Frame, FrameEdge } from "../src/frames.js";
import {
  functionNames,
  propagationTrails,
  reservedWidths,
  rekey,
  stateValues,
  treeOf,
} from "../src/graph-frames.js";
import { traceFrame, type TraceFrame, type TraceNode } from "../src/graph.js";
import { NODE_H } from "../src/layout.js";
import { propagationTrails as playerTrails } from "../src/browser.js";
import { programReduction } from "../src/program.js";
import { reductionFrameRecord } from "../src/reduce-json.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { firingSlots, frameScales } from "../src/stage.js";
import { OPENING } from "../src/workspace/examples.js";
import { runOf } from "../src/workspace/run.js";
import {
  DRAWN,
  EFFORTS,
  graphFramesAnswer,
  passAnswer,
  PASSES,
} from "./graph-frames-record.js";
import { readFixture } from "./fixture.js";
import { settledAll } from "./programs.js";

const EXPECTED = readFixture<Record<string, Record<string, unknown>>>("graph-frames-expected.json");

let engine: MeTTa;
let SETTLED: ReadonlyMap<string, readonly ReductionFrame[]>;

before(async () => {
  engine = await open();
  SETTLED = await settledAll(DRAWN);
});

after(() => {
  engine.dispose();
});

/** A program's settled frames, refused rather than skipped if it is not drawn. */
function framesOf(name: string): readonly ReductionFrame[] {
  const frames = SETTLED.get(name);
  if (frames === undefined) throw new Error(`the graph lane draws no program named ${name}`);
  return frames;
}

/** The frames the builder measures before it reserves any width. */
function measured(semantic: readonly ReductionFrame[]): Frame[] {
  const fires = firingSlots(semantic);
  const functions = functionNames(semantic);
  return semantic.map((one) =>
    traceFrame(one.frontier.map(canonicalAtom), {
      answer: one.kind === "answer",
      active: one.kind !== "query" && one.kind !== "answer",
      focus: one.focus,
      slots: one.slots,
      scales: frameScales(one, fires),
      functions,
    }),
  );
}

describe("what the graph frame builder makes of a run", () => {
  for (const [section, effort] of Object.entries(EFFORTS)) {
    for (const name of DRAWN) {
      test(`${name}, ${section} (effort ${effort})`, () => {
        assert.deepEqual(
          JSON.parse(JSON.stringify(graphFramesAnswer(framesOf(name), effort))),
          (EXPECTED[section] as Record<string, unknown>)[name],
        );
      });
    }
  }
});

describe("what the builder promises whatever it is given", () => {
  test("nothing it was given is written into, and every frame comes back new", () => {
    for (const name of DRAWN) {
      const semantic = framesOf(name);
      const before_ = JSON.stringify(semantic.map(reductionFrameRecord));
      const first = graphFramesAnswer(semantic, 0);
      assert.equal(
        JSON.stringify(semantic.map(reductionFrameRecord)),
        before_,
        `${name}: the run it was given came back changed`,
      );
      // Built twice from the same run: equal frames, and not one shared object,
      // which is what lets a caller draw the same run twice.
      const second = graphFramesAnswer(semantic, 0);
      assert.deepEqual(
        JSON.parse(JSON.stringify(first)),
        JSON.parse(JSON.stringify(second)),
      );
      first.forEach((frame, index) => {
        const other = second[index] as Frame;
        assert.notEqual(frame, other, `${name}: frame ${index} is the same object twice`);
        frame.nodes.forEach((node, at) => {
          assert.notEqual(
            node,
            other.nodes[at],
            `${name}: frame ${index} node ${at} is the same object twice`,
          );
        });
      });
    }
  });

  test("every edge joins two nodes of its own frame, under the keys it was rekeyed to", () => {
    for (const name of DRAWN) {
      const frames = graphFramesAnswer(framesOf(name), 0);
      frames.forEach((frame, index) => {
        const keys = new Set(frame.nodes.map((node) => node.key));
        assert.equal(
          keys.size,
          frame.nodes.length,
          `${name} frame ${index}: two nodes share a key`,
        );
        for (const node of frame.nodes) {
          const parent = node.parent ?? null;
          assert.ok(
            parent === null || keys.has(parent),
            `${name} frame ${index}: ${node.key} names a parent this frame does not draw`,
          );
        }
        for (const edge of frame.edges) {
          assert.ok(keys.has(edge.a) && keys.has(edge.b), `${name}: ${edge.key} dangles`);
          assert.equal(edge.key, `${edge.a}>${edge.b}`);
        }
      });
    }
  });

  test("what emerges is named on the frame it leaves, from a node that frame drew", () => {
    // One map per TRANSITION, keyed by the ARRIVING node of the next frame and
    // valued by the node of this one it is produced from. Both ends have to be
    // real, or the player draws a node growing out of a point holding nothing.
    for (const name of DRAWN) {
      const frames = graphFramesAnswer(framesOf(name), 0);
      frames.forEach((frame, index) => {
        assert.notEqual(frame.emerges, undefined, `${name} frame ${index}: no emergences`);
        const mine = new Set(frame.nodes.map((node) => node.key));
        const next = new Set((frames[index + 1] ?? frame).nodes.map((node) => node.key));
        for (const [arriving, from] of Object.entries(frame.emerges ?? {})) {
          assert.ok(next.has(arriving), `${name} frame ${index}: ${arriving} arrives nowhere`);
          assert.ok(mine.has(from), `${name} frame ${index}: ${from} was never drawn`);
        }
      });
      assert.deepEqual(
        (frames[frames.length - 1] as Frame).emerges,
        {},
        `${name}: the last frame says something emerges after it`,
      );
    }
  });

  test("a run whose frames share a shape reserves a width for them", () => {
    // The second measuring pass exists only for these. Rebuilt here the way the
    // builder rebuilds it, because the reservation is decided on the frames as
    // they measure and nothing downstream still carries that number.
    const reserving: string[] = [];
    for (const name of DRAWN) {
      const reservations = reservedWidths(measured(framesOf(name)));
      if (reservations.some((reservation) => reservation !== null)) reserving.push(name);
    }
    assert.ok(
      reserving.includes("a-recursive-call"),
      `the recursive call reserved no width; only ${reserving.join(", ")} did`,
    );
  });

  test("a state cell says what it holds only from the frame its write is gone", () => {
    const semantic = framesOf("a-state-cell-that-is-written");
    const held = stateValues(semantic);
    assert.equal(held.length, semantic.length);
    // The first frame is the program before anything ran, so the cell is named
    // and holds what it was made with; the value it is written to arrives later.
    assert.deepEqual([...(held[0] as Map<string, string>)], [["&counter", "0"]]);
    assert.deepEqual([...(held[held.length - 1] as Map<string, string>)], [["&counter", "5"]]);
    const frames = graphFramesAnswer(semantic, 0);
    const saying = frames.filter((frame) =>
      frame.nodes.some((node) => node.state !== undefined),
    );
    assert.ok(saying.length > 0, "no node ever said what its cell holds");
  });
});

describe("what one frontier flattens to", () => {
  test("a frontier with nothing left in it draws nothing", () => {
    assert.deepEqual(traceFrame([], { answer: false, active: true }), {
      nodes: [],
      edges: [],
      viewport: { scale: 1, panX: 0, panY: 0 },
    });
  });

  test("a focus has to name heads the frontier has", () => {
    const atoms = [engine.parse("(+ 1 2)"), engine.parse("(+ 3 4)")];
    assert.throws(
      () => traceFrame(atoms, { answer: false, active: true, focus: [1, 2] }),
      /does not name heads of a 2-head frontier/,
    );
    assert.equal(
      traceFrame(atoms, { answer: true, active: false, focus: [1, 1] }).nodes.filter(
        (node) => node.label === "answer",
      ).length,
      1,
    );
  });

  test("a frontier must hold atoms", () => {
    assert.throws(
      () => traceFrame([42 as unknown as never], { answer: false, active: true }),
      /must contain metta Atoms/,
    );
  });

  test("one atom is a frontier of one", () => {
    const one = traceFrame(engine.parse("(+ 1 2)"), { answer: false, active: true });
    const listed = traceFrame([engine.parse("(+ 1 2)")], { answer: false, active: true });
    assert.deepEqual(one, listed);
  });

  test("a reserved width is spent before the form's own scale, not after", () => {
    // `traceFrame` multiplies a reserved width by the form's scale, so what is
    // reserved is the unscaled width. Reserving the drawn width applied the
    // scale twice and the label then hung past both ends of its own box.
    const atom = engine.parse("(f a)");
    const plain = traceFrame([atom], { answer: false, active: true });
    const scaled = traceFrame([atom], {
      answer: false,
      active: true,
      slots: ["h0"],
      scales: new Map([["h0", 0.5]]),
      reserved: new Map((plain.nodes as readonly TraceNode[]).map((node) => [node.key, 100])),
    });
    for (const node of scaled.nodes) assert.equal(node.width, 50);
  });

  test("the fitted camera frames each node at the size it is drawn", () => {
    // Scaled up, a program's nodes are wider and taller than their own width,
    // and the frame's own camera has to hold every one of them inside the
    // 800 by 440 stage it fits to.
    const atom = engine.parse("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))");
    for (const scale of [1, 2.5, 4]) {
      const frame = traceFrame([atom], {
        answer: false,
        active: true,
        slots: ["h0"],
        scales: new Map([["h0", scale]]),
      });
      const { scale: zoom, panX, panY } = frame.viewport;
      for (const node of frame.nodes) {
        const tall = NODE_H * (node.scale ?? 1);
        const left = panX + zoom * (node.x - node.width / 2);
        const right = panX + zoom * (node.x + node.width / 2);
        const top = panY + zoom * (node.y - tall / 2);
        const bottom = panY + zoom * (node.y + tall / 2);
        const inside = left >= -1e-9 && right <= 800 + 1e-9 && top >= -1e-9 && bottom <= 440 + 1e-9;
        assert.ok(inside, `scale ${scale}: ${node.key} spans ${left}..${right} by ${top}..${bottom}`);
      }
    }
  });
});

describe("an edge key that holds a > keeps its edges", () => {
  test("a form whose slot names a term with a > is still one tree", () => {
    // `treeOf` reads each edge's own two ends rather than splitting `edge.key`
    // at its first `>`. A slot is named for the form it holds, so
    // `(= (fact $a) (if (> $a 0) ...))` puts a `>` inside every key of that form,
    // and a split at the first `>` would name no node, drop the edge, and leave
    // every node reading as a root.
    const node = (key: string, parent: string | null): TraceNode => ({
      key,
      slot: "s0:(> $a 0)",
      cell: "s0:(> $a 0)",
      parent,
      at: [],
      scale: 1,
      leaf: parent !== null,
      x: 0,
      y: 0,
      name: key,
      kind: "symbol",
      role: "symbol",
      width: 24,
      text: key,
      fill: "#454c5a",
      textColor: "#e6edf3",
      border: "#454c5a",
      borderOpacity: 0.3,
      hollow: false,
      active: false,
      control: false,
      label: "",
    });
    const holding: TraceFrame = {
      nodes: [node("s0:(> $a 0)", null), node("s0:(> $a 0).0", "s0:(> $a 0)")],
      edges: [
        {
          key: "s0:(> $a 0)>s0:(> $a 0).0",
          a: "s0:(> $a 0)",
          b: "s0:(> $a 0).0",
          colorA: "#454c5a",
          colorB: "#454c5a",
        },
      ],
      viewport: { scale: 1, panX: 0, panY: 0 },
    };
    const read = treeOf(holding);
    assert.deepEqual(read.roots, ["s0:(> $a 0)"]);
    assert.deepEqual(read.children.get("s0:(> $a 0)"), ["s0:(> $a 0).0"]);
    // What a split at the first `>` would take, spelled out.
    const at = "s0:(> $a 0)>s0:(> $a 0).0".indexOf(">");
    assert.equal("s0:(> $a 0)>s0:(> $a 0).0".slice(0, at), "s0:(");
  });
});

/** A frame of `count` nodes: one root per cell, the rest hung off it in order. */
function synthetic(cells: readonly string[], texts: readonly string[]): TraceFrame {
  const nodes: TraceNode[] = [];
  const edges: FrameEdge[] = [];
  cells.forEach((cell, index) => {
    const root = `${cell}.r${index}`;
    const make = (key: string, parent: string | null, label: string): TraceNode => ({
      key,
      slot: cell,
      cell,
      parent,
      at: parent === null ? [] : [0],
      scale: 1,
      leaf: parent !== null,
      x: 0,
      y: 0,
      name: label,
      kind: "symbol",
      role: "symbol",
      width: 24,
      text: label,
      fill: "#454c5a",
      textColor: "#e6edf3",
      border: "#454c5a",
      borderOpacity: 0.3,
      hollow: false,
      active: false,
      control: false,
      label: "",
    });
    nodes.push(make(root, null, texts[index % texts.length] as string));
    texts.forEach((label, at) => {
      const child = `${root}.${at}`;
      nodes.push(make(child, root, label));
      edges.push({
        key: `${root}>${child}`,
        a: root,
        b: child,
        colorA: "#454c5a",
        colorB: "#454c5a",
      });
    });
  });
  return { nodes, edges, viewport: { scale: 1, panX: 0, panY: 0 } };
}

describe("rekeying, over generated runs", () => {
  test("every frame keeps its shape and names only nodes it draws", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            cells: fc.uniqueArray(fc.constantFrom("h0", "h1", "h2", "h3"), {
              minLength: 1,
              maxLength: 4,
            }),
            texts: fc.uniqueArray(fc.constantFrom("a", "b", "c", "d", "e"), {
              minLength: 1,
              maxLength: 5,
            }),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        (shapes) => {
          const frames = shapes.map(({ cells, texts }) => synthetic(cells, texts));
          const sizes = frames.map((one) => [one.nodes.length, one.edges.length]);
          rekey(frames);
          frames.forEach((one, index) => {
            assert.deepEqual([one.nodes.length, one.edges.length], sizes[index]);
            const keys = new Set(one.nodes.map((node) => node.key));
            assert.equal(keys.size, one.nodes.length);
            for (const node of one.nodes) {
              assert.ok(node.parent === null || keys.has(node.parent as string));
            }
            for (const edge of one.edges) {
              assert.ok(keys.has(edge.a) && keys.has(edge.b));
              assert.equal(edge.key, `${edge.a}>${edge.b}`);
            }
            const arriving = new Set(
              (frames[index + 1] ?? one).nodes.map((node) => node.key),
            );
            for (const [into, from] of Object.entries(one.emerges ?? {})) {
              assert.ok(arriving.has(into));
              assert.ok(keys.has(from));
            }
          });
        },
      ),
      { numRuns: 300, seed: 0x9e3779b9 },
    );
  });
});

describe("the two passes no program here reaches", () => {
  for (const [name, each] of Object.entries(PASSES)) {
    test(`${name}, to the last digit`, () => {
      assert.deepEqual(
        JSON.parse(JSON.stringify(passAnswer(each))),
        (EXPECTED["passes"] as Record<string, unknown>)[name],
      );
    });
  }

  test("a frame with nothing active holds the framing the action asked for", () => {
    const answered = passAnswer(
      PASSES["the camera frames the action when the drawing is too wide to read"] as never,
    ) as { viewports: { scale: number; panX: number; panY: number }[] };
    // The first frame cannot be read whole, so the camera goes to the call and
    // the equation beside it; the second has nothing active and KEEPS that
    // framing rather than pulling out to show the whole drawing again; the third
    // holds nothing at all and is shown flat.
    assert.deepEqual(answered.viewports[0], answered.viewports[1]);
    assert.ok((answered.viewports[0] as { scale: number }).scale > 0.6);
    assert.deepEqual(answered.viewports[2], { scale: 1, panX: 0, panY: 0 });
  });

  test("a form wider than its box is centred on it, by the median of what stayed", () => {
    const answered = passAnswer(
      PASSES["a form wider than the box holding it is centred on it"] as never,
    ) as { nodes: [string, number, number][][] };
    const moved = new Map((answered.nodes[1] as [string, number, number][]).map(
      ([key, x, y]) => [key, [x, y]] as const,
    ));
    // Three nodes of `h1` moved by 0, 10 and 100. The MEDIAN is 10 and the mean
    // is 36.67, and neither is what lands: the form is 220 wide inside a 100-wide
    // box, so no offset keeps both edges in and it is centred on the impossible
    // interval instead, which is 240.
    assert.deepEqual(moved.get("h1"), [60, 189]);
    // A cell no box holds is left exactly where the layout put it.
    assert.deepEqual(moved.get("h2"), [900, 250]);
  });
});

describe("what is refused rather than left dangling", () => {
  test("an edge naming a node its frame does not draw stops the rekeying", () => {
    const shaped = synthetic(["h0"], ["a"]);
    const broken: TraceFrame = {
      ...shaped,
      edges: [
        ...shaped.edges,
        { key: "h0.r0>ghost", a: "h0.r0", b: "ghost", colorA: "#000000", colorB: "#000000" },
      ],
    };
    assert.throws(
      () => rekey([synthetic(["h0"], ["a"]), broken]),
      /names a node its own frame does not draw/,
    );
  });

  test("a run and what its frames mean have to be the same length", () => {
    assert.throws(
      () => propagationTrails([], [synthetic(["h0"], ["a"])]),
      /1 frames and 0 of what they mean/,
    );
  });
});

describe("the one copy of the trails", () => {
  test("a value a rule body carries on is trailed from where it was picked up, and a player is handed the graph lane's trails", async () => {
    // `upto`'s body keeps its keys as it enters the call, so the next firing
    // binds a value out of the very node an earlier binding landed on. The
    // player's own copy of `propagationTrails` followed a value only from the
    // node it was first picked up from, and drew no trail there.
    const engine = await open();
    try {
      const source = (OPENING.find(([title]) => title.startsWith("Generate, prune")) as readonly [string, string])[1];
      const semantic = programReduction(engine, engine.space("&trails"), source).frames;
      const run = runOf(semantic);
      const bare = run.frames.map((frame) => ({
        ...frame,
        substitutions: (frame.substitutions ?? []).map(({ trail: _trail, ...record }) => record),
      }));
      // What the browser bundle hands a player, which was the player's own copy.
      const trailed = playerTrails(semantic, bare);
      assert.deepEqual(
        trailed.map((frame) => frame.substitutions ?? []),
        run.frames.map((frame) => frame.substitutions ?? []),
      );
      const landed = new Set<string>();
      let fromLanded = 0;
      for (const frame of trailed) {
        const records = frame.substitutions ?? [];
        fromLanded += records.filter((record) => record.trail !== undefined && landed.has(record.sourceKey)).length;
        for (const record of records) {
          if ((record.phase ?? "transfer") === "transfer" && record.targetKey !== "") landed.add(record.targetKey);
        }
      }
      assert.ok(fromLanded > 0, "no trail leaves a node a binding landed on");
    } finally {
      engine.dispose();
    }
  });
});

describe("what a rewrite may hand on", () => {
  /**
   * The answer of a form is not one of that form's own children.
   *
   * `pair` reads `(* 1 1)` -> `1` as a contraction onto a surviving descendant,
   * because structurally that is what it looks like, and handed the answer the
   * identity of one of the children. The drawing then slid that child up into
   * the answer's place instead of both of them merging into it [reported
   * 2026-09-06, `!(fact 3)`, frames 297 to 304]. The run records where it
   * rewrote, and that says the whole form went.
   */
  test("the node a rewrite produces does not take a child's identity", async () => {
    const settled = framesOf("a-recursive-call");
    const frames = graphFramesAnswer(settled, EFFORTS.searched);

    let checked = 0;
    for (let index = 1; index < frames.length; index += 1) {
      const semantic = settled[index] as ReductionFrame;
      if (semantic.redexes.length === 0) continue;
      const before = frames[index - 1] as Frame;
      const now = frames[index] as Frame;
      for (const [head, path, promoted] of semantic.redexes) {
        const cell = cellsOf(semantic)[(semantic.focus?.[0] ?? 0) + head];
        // Not what the rewrite PROMOTED. `(if True X 1)` becomes the `X` that
        // was already inside it, and that `X` keeps its identity and moves to
        // where the form stood; the rule is about the parts the rewrite threw
        // away, which is everything else.
        const kept = (node: { at?: readonly number[] }): boolean =>
          promoted !== null && promoted.every((step, deep) => node.at?.[deep] === step);
        const inside = new Set(
          before.nodes
            .filter((node) => node.cell === cell)
            .filter((node) => (node.at?.length ?? 0) > path.length)
            .filter((node) => path.every((step, deep) => node.at?.[deep] === step))
            .filter((node) => !kept(node))
            .map((node) => node.key),
        );
        if (inside.size === 0) continue;
        for (const node of now.nodes) {
          if (node.cell !== cell) continue;
          if ((node.at?.length ?? -1) !== path.length) continue;
          if (!path.every((step, deep) => node.at?.[deep] === step)) continue;
          checked += 1;
          assert.equal(
            inside.has(node.key),
            false,
            `step ${index}: the answer ${node.text} took the identity of a node inside the form it replaced`,
          );
        }
      }
    }
    assert.ok(checked > 0, "the run should have produced something to check");
  });
});
