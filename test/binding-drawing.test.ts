/**
 * Purpose: check indexed block spans against direct selection in drawing order.
 * Guarantees: generated snapshots exercise escaped cells, duplicate paths,
 * missing subtrees, sibling runs and independent snapshots with identical keys.
 * [source 2026-09-29T06:45:08+10:00: src/binding-drawing.ts: blockBindingDrawing]
 *   Original ink keeps its source order and fields; an added enclosing
 *   surface supplies the inherited background of a bare value's glyphs
 *   [source 2026-09-29T20:46:25+10:00: src/binding-drawing.ts:blockBindingDrawing].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { blockBindingDrawing } from "../src/binding-drawing.js";
import { makePrimitive, pathKey, SITE_SETTINGS, structuralPath, type Primitive } from "../src/blocks.js";

const cells = ["h", "stored:(a,b;%[c]💧)", "__proto__"] as const;
const rows = fc.array(fc.record({
  cell: fc.constantFrom(...cells),
  at: fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 5 }),
  kind: fc.constantFrom("text", "path", "hit"),
  x: fc.integer({ min: -100, max: 100 }),
  y: fc.integer({ min: -100, max: 100 }),
}), { maxLength: 40 });

test("block spans retain exactly the selected ink in source order", () => {
  fc.assert(fc.property(rows, fc.nat(), fc.option(fc.integer({ min: 0, max: 4 }), { nil: undefined }), (input, selector, run) => {
    const chosen = input[selector % input.length];
    const cell = chosen?.cell ?? cells[0];
    const path = chosen?.at.slice(0, selector % (chosen.at.length + 1)) ?? [];
    const primitives = Object.freeze(input.map((row, index) => Object.freeze(makePrimitive({
      kind: row.kind, key: `${row.kind === "text" ? "t" : row.kind === "path" ? "b" : "h"}:${pathKey([row.cell, ...row.at])}`,
      x: row.x, y: row.y, tx: row.x - 7, ty: row.y - 8, w: 14, h: 16,
      text: String(index), fill: `fixture-${index}`, size: SITE_SETTINGS.fontSize,
    }))));
    const selected = primitives.filter((primitive) => {
      const at = structuralPath(primitive.key)!;
      if (at[0] !== cell || primitive.kind === "hit") return false;
      if (run === undefined) return at.length >= path.length + 1 && path.every((part, index) => String(part) === at[index + 1]);
      if (path.length === 0 || run === 0 || at.length < path.length + 1) return false;
      const sibling = Number(at[path.length]);
      return path.slice(0, -1).every((part, index) => String(part) === at[index + 1]) &&
        sibling >= path.at(-1)! && sibling < path.at(-1)! + run;
    });
    const root = selected.find((primitive) => primitive.kind === "text");
    const drawing = blockBindingDrawing(primitives, cell, path, run);
    if (root === undefined) { assert.equal(drawing, null); return; }
    assert.ok(drawing);
    assert.deepEqual([drawing.x, drawing.y], [root.x, root.y]);
    const expected = selected.map((primitive) => {
      const at = structuralPath(primitive.key)!.slice(1).map(Number);
      const relative = run === undefined ? at.slice(path.length) :
        [at[path.length - 1]! - path.at(-1)!, ...at.slice(path.length)];
      const key = `${primitive.kind}:${relative.join(".")}`;
      // A relative key spells no structural path, so the copy carries none.
      return { ...primitive, key, identity: key, at: null, dataPath: null,
        x: primitive.x - root.x, y: primitive.y - root.y, tx: primitive.tx - root.x, ty: primitive.ty - root.y };
    });
    // Source membership and its enclosing paint have separate obligations.
    // The contrast sweep checks role colours; this oracle retains every
    // original primitive and checks where an added background is painted.
    const keys = new Set(expected.map((primitive) => primitive.key));
    const enclosing = drawing.ink.filter((primitive) => !keys.has(primitive.key));
    assert.ok(enclosing.length <= 1, "a span adds at most one enclosing surface");
    for (const surface of enclosing) {
      assert.deepEqual([surface.kind, surface.key, surface.identity, surface.dataPath], ["path", "path:", "path:", null]);
      assert.equal(drawing.ink[0], surface, "the enclosing surface lies behind the original ink");
    }
    const background = enclosing.find((primitive) => primitive.fill !== "none")?.fill;
    assert.deepEqual(drawing.ink.filter((primitive) => keys.has(primitive.key)).map(({ backing, ...primitive }) => {
      assert.equal(backing, primitive.kind === "text" ? background : undefined, "glyphs inherit the added surface");
      return primitive;
    }), expected);
    assert.equal(blockBindingDrawing(primitives, "missing", path, run), null);
    assert.deepEqual(blockBindingDrawing(primitives, cell, path, run), drawing);
    const translated = primitives.map((primitive) => ({ ...primitive,
      x: primitive.x + 13, y: primitive.y - 7, tx: primitive.tx + 13, ty: primitive.ty - 7 }));
    const moved = blockBindingDrawing(translated, cell, path, run)!;
    assert.deepEqual([moved.x, moved.y], [drawing.x + 13, drawing.y - 7]);
    assert.deepEqual(moved.ink, drawing.ink);
    assert.deepEqual(moved.outline, drawing.outline);
  }), { seed: 290945, numRuns: 300 });
});

test("querying every disjoint subtree reads only a linear number of input keys", () => {
  for (const count of [16, 64, 256]) {
    let reads = 0;
    const primitives: Primitive[] = [];
    for (let index = 0; index < count; index++) {
      const key = `t:${pathKey([cells[1], index])}`;
      const primitive = makePrimitive({ kind: "text", key, text: String(index), x: index, size: SITE_SETTINGS.fontSize });
      Object.defineProperty(primitive, "key", { enumerable: true, get() { reads++; return key; } });
      primitives.push(Object.freeze(primitive));
    }
    Object.freeze(primitives);
    for (let index = count - 1; index >= 0; index--) {
      const drawing = blockBindingDrawing(primitives, cells[1], [index]);
      assert.equal(drawing?.ink[0]?.text, String(index));
    }
    assert.ok(reads <= 3 * count, `${count} disjoint values required ${reads} input key reads`);
  }
});

test("a structural path can exceed the JavaScript call stack without recursive indexing", () => {
  const at = Array.from({ length: 20_000 }, () => 0);
  const primitives = [makePrimitive({ kind: "text", key: `t:${pathKey(["h", ...at])}`, text: "deep" })];
  assert.equal(blockBindingDrawing(primitives, "h", at)?.ink[0]?.text, "deep");
});
