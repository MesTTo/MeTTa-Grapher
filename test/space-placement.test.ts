/** Purpose: verify rigid space motion and source-backed graph transfers.
 * Owns resources: source edits share a metadata engine, disposed after the
 *   suite; each document runs in its own engine through settledSource.
 * [source 2026-09-29T05:40:40+10:00: test/programs.ts settledSource]
 * [tested 2026-09-29T10:29:53+10:00: 15 checks in ai-page-109-test.log,
 *   including a transferred unresolved call against a fresh native run.]
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "tsmetta";
import { open, text } from "../src/engine.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { positionGraphSpaces } from "../src/graph-frames.js";
import { spacePlacement } from "../src/space-placement.js";
import { cellOf } from "../src/stage.js";
import { cellsOf } from "../src/regions.js";
import { structuralPath } from "../src/blocks.js";
import { blocksOf, frameAt, positionedRun, runOf } from "../src/workspace/run.js";
import { program } from "../src/workspace/model.js";
import { positionBlockSpaces } from "../src/workspace/spaces.js";
import { engineService } from "../src/workspace/service.js";
import { asideComment, asides, changeAside, locatedForms, placedSource, putGraph, takeGraph } from "../src/workspace/transfer.js";
import { settledSource } from "./programs.js";

let engine: MeTTa;
before(async () => { engine = await open(); });
after(() => engine.dispose());

async function loaded(source: string) {
  const one = program("test", "test", source, { x: 0, y: 0 });
  one.run = runOf((await settledSource(source)));
  return one;
}

test("space translation preserves other spaces, cameras and topology in both views", async () => {
  const one = (await loaded("(= (f $x) (+ $x 1))\n!(bind! &other (new-space))\n!(add-atom &other (fact 7))\n!(f 3)\n!(match &other (fact $x) $x)"));
  const base = one.run!;
  const blocks = blocksOf(base, settings);
  const original = JSON.stringify({ frames: base.frames, blocks });
  fc.assert(fc.property(fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }), (x, y) => {
    const offsets = new Map([["space:&self", { x, y }]]);
    const owns = spacePlacement(base.semantic, offsets);
    const moved = positionGraphSpaces(base.frames, base.semantic, settings.substitutionMotion, offsets);
    const movedBlocks = positionBlockSpaces(blocks, base.semantic, offsets);
    moved.forEach((frame, i) => {
      assert.deepEqual(frame.viewport, base.frames[i]!.viewport);
      assert.deepEqual(frame.edges, base.frames[i]!.edges);
      frame.nodes.forEach((node, j) => {
        const prior = base.frames[i]!.nodes[j]!;
        const delta = owns.cell(i, cellOf(prior));
        assert.equal(node.x, prior.x + delta.x);
        assert.equal(node.y, prior.y + delta.y);
      });
      frame.regions?.forEach((region, j) => {
        const before = base.frames[i]!.regions![j]!;
        const delta = owns.region(region.key);
        assert.equal(region.x, before.x + delta.x);
        assert.equal(region.y, before.y + delta.y);
      });
      frame.substitutions?.forEach((route, j) => {
        const prior = base.frames[i]!.substitutions![j]!;
        const delta = owns.cell(i, prior.cell);
        assert.equal(route.originX, prior.originX + delta.x);
        assert.equal(route.originY, prior.originY + delta.y);
        assert.equal(route.targetX, prior.targetX + delta.x);
        assert.equal(route.targetY, prior.targetY + delta.y);
      });
    });
    movedBlocks.primitives.forEach((frame, i) => frame.forEach((primitive, j) => {
      const prior = blocks.primitives[i]![j]!;
      const delta = owns.cell(i, structuralPath(prior.key)?.[0] ?? "");
      assert.equal(primitive.x, prior.x + delta.x);
      assert.equal(primitive.tx, prior.tx + delta.x);
      assert.equal(primitive.y, prior.y + delta.y);
      assert.equal(primitive.ty, prior.ty + delta.y);
    }));
    movedBlocks.arrivals.forEach((arrival, i) => arrival?.parked.forEach((primitive, j) => {
      const prior = blocks.arrivals[i]!.parked[j]!;
      // This program's direct arrivals stay in their own cells. Their parked
      // expression still occupies the preceding frame's space arrangement.
      const delta = owns.cell(i - 1, structuralPath(prior.key)?.[0] ?? "");
      assert.equal(primitive.x, prior.x + delta.x);
      assert.equal(primitive.tx, prior.tx + delta.x);
      assert.equal(primitive.y, prior.y + delta.y);
      assert.equal(primitive.ty, prior.ty + delta.y);
    }));
    assert.deepEqual(movedBlocks.views, blocks.views);
    assert.equal(JSON.stringify({ frames: base.frames, blocks }), original, "translation must not mutate cached geometry");
  }), { numRuns: 30, seed: 3457 });
});

test("a placed run is drawn with its unplaced run's camera, its graph carried rigidly under it", async () => {
  // At every drawing, mid-transition included: a graph the reader grabs must
  // move exactly with the pointer, so placing it may not move the view.
  const base = (await loaded("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)")).run!;
  fc.assert(fc.property(
    fc.integer({ min: -400, max: 400 }),
    fc.integer({ min: -400, max: 400 }),
    fc.integer({ min: 0, max: base.count - 1 }),
    (x, y, drawing) => {
      const placed = positionedRun(base, new Map([["space:&self", { x, y }]]), settings);
      const was = frameAt(base, drawing, settings);
      const now = frameAt(placed, drawing, settings);
      assert.deepEqual(now.viewport, was.viewport);
      const before = new Map(was.nodes.map((node) => [node.key, node]));
      assert.equal(now.nodes.length, was.nodes.length);
      for (const node of now.nodes) {
        const prior = before.get(node.key)!;
        assert.ok(Math.abs(node.x - prior.x - x) < 1e-6 && Math.abs(node.y - prior.y - y) < 1e-6,
          `${node.key} moved by ${node.x - prior.x}, ${node.y - prior.y} for a placement of ${x}, ${y}`);
      }
    },
  ), { numRuns: 200, seed: 1227 });
});

test("manual cell placement composes with space movement in both renderers", async () => {
  const base = (await loaded("(left 1)\n(right 2)\n!(+ 3 4)")).run!;
  const blocks = blocksOf(base, settings);
  const keys = [...new Set(base.frames[0]!.nodes.map(cellOf))];
  fc.assert(fc.property(fc.constantFrom(...keys), fc.integer({ min: -400, max: 400 }), fc.integer({ min: -400, max: 400 }), (key, x, y) => {
    const spaces = new Map([["space:&self", { x: 71, y: -29 }]]);
    const cells = new Map([[key, { x, y }]]);
    const owners = spacePlacement(base.semantic, spaces);
    const graph = positionGraphSpaces(base.frames, base.semantic, settings.substitutionMotion, spaces, cells);
    const moved = positionBlockSpaces(blocks, base.semantic, spaces, cells);
    // Summed as the passes sum them, the offsets first, since placed positions
    // are not whole numbers and addition in floating point does not associate.
    graph.forEach((frame, index) => frame.nodes.forEach((node, j) => {
      const before = base.frames[index]!.nodes[j]!;
      const owner = owners.cell(index, cellOf(before));
      assert.equal(node.x, before.x + (owner.x + (cellOf(before) === key ? x : 0)));
      assert.equal(node.y, before.y + (owner.y + (cellOf(before) === key ? y : 0)));
    }));
    moved.primitives.forEach((frame, index) => frame.forEach((one, j) => {
      const before = blocks.primitives[index]![j]!;
      const cell = structuralPath(one.key)?.[0] ?? "";
      const owner = owners.cell(index, cell);
      assert.equal(one.x, before.x + (owner.x + (cell === key ? x : 0)));
      assert.equal(one.y, before.y + (owner.y + (cell === key ? y : 0)));
    }));
    assert.deepEqual(moved.regions, positionBlockSpaces(blocks, base.semantic, spaces).regions, "moving a cell leaves its container fixed");
  }), { numRuns: 40, seed: 987 });
});

test("reader positions ignore quoted forms in comments and preserve inter-form source", () => {
  const source = "; !(f)\n(foo   1) ; (foo 1)\n! ; note\n (f)\n";
  const forms = locatedForms(engine, source);
  assert.equal(source.slice(forms[0]!.start, forms[0]!.end), "(foo   1)");
  assert.equal(source.slice(forms[1]!.start, forms[1]!.end), "! ; note\n (f)");
});

test("a moved executable graph runs in the destination even without a space argument", async () => {
  const one = (await loaded("!(bind! &other (new-space))\n!(add-atom &other (= (f) 17))\n!(f)"));
  const taken = takeGraph(engine, one, 0, "h2");
  const { source } = putGraph(engine, taken.source, taken.fragment, "&other", taken.at);
  assert.match(source, /!\(evalc \(f\) &other\)/);
  const result = (await settledSource(source));
  assert.equal(text(result.at(-1)!.collected.at(-1)!.atom), "17");
  assert.ok(result.some((frame) => frame.spaces.some(([, space]) => space === "&other")));
  assert.equal(placedSource(engine, { atom: '(match &self (literal "&self") $x)', kind: "call", space: "&self" }, "&other"),
    '!(evalc (match &other (literal "&self") $x) &other)');
});

test("moving a stored fact removes it from its old space and inserts after destination setup", async () => {
  const one = (await loaded("(fact 7)\n!(bind! &other (new-space))\n!(match &self (fact $x) $x)\n!(match &other (fact $x) $x)"));
  const first = one.run!.semantic[0]!;
  const cell = cellsOf(first).find((key) => key.startsWith("s"))!;
  const taken = takeGraph(engine, one, 0, cell);
  const { source } = putGraph(engine, taken.source, taken.fragment, "&other", taken.at);
  assert.ok(source.indexOf("bind!") < source.indexOf("add-atom"));
  const result = (await settledSource(source));
  const last = result.at(-1)!;
  const facts = last.frontier.flatMap((atom, index) => text(atom) === "(fact 7)" ? [cellsOf(last)[index]!] : []);
  assert.equal(facts.length, 1);
  assert.equal(new Map(last.spaces).get(facts[0]!), "&other");
});

test("a transferred unresolved call preserves the native answer without a drawing diagnostic", async () => {
  const { source } = putGraph(engine, "(unrelated 1)",
    { atom: "(fact 3)", kind: "call", space: "&self" }, "&self");
  const native = await open();
  try {
    const answers = native.runStatus(source).flatMap(group => group
      .filter(row => row.status !== "empty").map(row => text(row.answer)));
    assert.deepEqual(answers, ["(evalc (fact 3) &self)"]);
    const result = await engineService(engine).reduce(source);
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual(result.layout.semantic.at(-1)!.collected.map(one => text(one.atom)), answers);
  } finally { native.dispose(); }
});

test("setting aside the last call disables it, survives source round trips, and can be reactivated", async () => {
  const one = (await loaded("; keep me\n!(+ 20 22)\n"));
  const taken = takeGraph(engine, one, 0, "h0");
  const aside = { ...taken.fragment, id: "parked", x: 125, y: -30 };
  const source = taken.source + asideComment(aside);
  assert.deepEqual(asides(source), [aside]);
  const inactive = (await settledSource(source));
  assert.equal(inactive.length, 1);
  assert.deepEqual(inactive[0]!.frontier, []);
  assert.deepEqual(inactive[0]!.collected, []);
  const { source: active } = putGraph(engine, changeAside(source, "parked", ""), aside, "&self");
  assert.match(active, /; keep me/);
  assert.equal(text((await settledSource(active)).at(-1)!.collected.at(-1)!.atom), "42");
});

test("aside encoding round trips arbitrary source text and is never parsed from a string", () => {
  fc.assert(fc.property(fc.string(), (atom) => {
    const aside = { atom, id: "x", x: 0, y: 2, space: "&self", kind: "stored" as const };
    assert.deepEqual(asides(asideComment(aside)), [aside]);
    assert.deepEqual(asides(JSON.stringify(asideComment(aside))), []);
  }), { numRuns: 100, seed: 23 });
  assert.throws(() => asides('; @mettagrapher-aside {"id":"x"}'), /invalid/);
});

test("inserted identity locates the moved atom in both drawings across spaces and wrappers", async () => {
  await fc.assert(fc.asyncProperty(fc.integer({ min: -1000, max: 1000 }), fc.boolean(), fc.constantFrom("stored", "call", "wrapped"), async (value, named, kind) => {
    const destination = named ? "&other" : "&self";
    const atom = kind === "stored" ? `(fact ${value})` : `(+ ${value} 1)`;
    const fragment = { atom: kind === "wrapped" ? `(evalc ${atom} &self)` : atom,
      kind: kind === "stored" ? "stored" as const : "call" as const, space: "&self" };
    const prior = `; duplicate text ${atom}\n!(bind! &other (new-space))\n(fact ${value})\n`;
    const inserted = putGraph(engine, prior, fragment, destination, 0);
    const run = (await loaded(inserted.source)).run!;
    const path = [...inserted.prefix, ...(kind === "wrapped" ? [1] : []), 1];
    const node = run.frames[0]!.nodes.find((node) => cellOf(node) === inserted.cell && node.at?.join(",") === path.join(","));
    assert.equal(node?.text, String(value));
    const glyph = blocksOf(run, settings).primitives[0]!.find((one) => one.kind === "text" && structuralPath(one.key)?.join(",") === [inserted.cell, ...path].join(","));
    assert.ok(glyph, "inserted atom has the same structural identity in blocks");
  }), { numRuns: 24, seed: 948 });
});

test("workspace reruns do not retain named-space writes", async () => {
  const source = "!(bind! &isolated (new-space))\n!(add-atom &isolated (fact 7))\n!(match &isolated (fact $x) $x)";
  const service = engineService(engine);
  service.ready();
  const before = engine.spaces().map((id) => engine.space(id).name).sort();
  for (let i = 0; i < 2; i += 1) assert.equal(text((await service.reduce(source)).layout.semantic.at(-1)!.collected.at(-1)!.atom), "7");
  const after = engine.spaces().map((id) => engine.space(id).name).sort();
  assert.deepEqual(after, before);
});

test("duplicate stored atoms move one occurrence, preserving neighbouring comments", async () => {
  const one = (await loaded("(same 7) ; first\n(same 7) ; second\n!(match &self (same $x) $x)"));
  const cells = cellsOf(one.run!.semantic[0]!).filter((key) => key.startsWith("s"));
  assert.equal(cells.length, 2);
  const taken = takeGraph(engine, one, 0, cells[1]!);
  assert.match(taken.source, /\(same 7\) ; first\n ; second/);
  assert.equal(taken.source.match(/\(same 7\)/g)?.length, 1);
});

test("a computed stored atom is removed after its producing call", async () => {
  const one = (await loaded("!(let $x (+ 2 5) (add-atom &self (computed $x)))\n!(match &self (computed $v) $v)"));
  const step = one.run!.semantic.findIndex((frame) => frame.frontier.some((atom) => text(atom) === "(computed 7)"));
  assert.ok(step >= 0);
  const semantic = one.run!.semantic[step]!;
  const cell = cellsOf(semantic)[semantic.frontier.findIndex((atom) => text(atom) === "(computed 7)")]!;
  const taken = takeGraph(engine, one, step, cell);
  assert.ok(taken.source.indexOf("remove-atom") > taken.source.indexOf("let $x"));
  assert.ok(taken.source.indexOf("remove-atom") < taken.source.indexOf("match &self"));
  const result = (await settledSource(taken.source));
  assert.ok(!result.at(-1)!.frontier.some((atom) => text(atom) === "(computed 7)"));
});

test("a transferred rule uses its destination for self references", async () => {
  const fragment = { atom: "(= (value-from-store) (match &self (value $x) $x))", kind: "stored" as const, space: "&self" };
  const { source } = putGraph(engine,
    "!(bind! &rules (new-space))\n!(add-atom &rules (value 31))\n!(evalc (value-from-store) &rules)", fragment, "&rules", 0);
  assert.match(source, /match &rules/);
  assert.equal(text((await settledSource(source)).at(-1)!.collected.at(-1)!.atom), "31");
});

test("parking the last query leaves its facts stored and unexecuted", async () => {
  const one = (await loaded("(fact 7)\n!(match &self (fact $x) $x)"));
  const taken = takeGraph(engine, one, 0, "h1");
  const result = (await settledSource(taken.source + asideComment({ ...taken.fragment, id: "last", x: 0, y: 0 })));
  assert.deepEqual(result[0]!.frontier.map(text), ["(fact 7)"]);
  assert.deepEqual(result[0]!.collected, []);
});
