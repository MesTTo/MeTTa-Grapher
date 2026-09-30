/**
 * Purpose: hold what a reader sees at a hole a value is carried into in the
 *   block lane: the hole opens onto the colour its value keeps where it lands,
 *   and the yellow at a hole the value leaves again is the hole's one ring
 *   [reported 2026-09-30 13:54: "why does it turn black in subsitution";
 *   14:02: "i dont like how there is like, two circles"].
 * Assumes: a filled hole is drawn under its variable's key with a `:bound`
 *   identity (src/animation.ts, materializing a landing), a binding's source
 *   ring is an `mg-sub-source-outline` group of translated paths
 *   (src/substitution.ts, src/blocks.ts primitiveSvg), and the block paths
 *   here, pills and rounded rectangles, have every control point on their box.
 * Owns resources: one engine per program, through `settledSource`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { DOMParser } from "@xmldom/xmldom";
import { blockDrawingAt } from "../src/animation.js";
import { pathBounds, type Primitive } from "../src/blocks.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { sampleAt } from "../src/workspace/model.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

type Box = readonly [number, number, number, number];

const beneath = (path: readonly (string | number)[], root: readonly (string | number)[]): boolean =>
  root.length <= path.length && root.every((part, i) => String(part) === String(path[i]));
const holds = ([x0, y0, x1, y1]: Box, x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const same = (a: Box, b: Box): boolean => a.every((value, i) => Math.abs(value - b[i]!) < .5);

/** Every source ring an overlay draws, as its box in the drawing's coordinates. */
function sourceRings(svg: string): Box[] {
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  const rings: Box[] = [];
  for (const group of Array.from(document.getElementsByTagName("g"))) {
    if (group.getAttribute("class") !== "mg-sub-source-outline") continue;
    const [, gx, gy, scale] = /translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)/.exec(group.getAttribute("transform") ?? "") ?? [];
    for (const path of Array.from(group.getElementsByTagName("path"))) {
      const [, tx, ty] = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(path.getAttribute("transform") ?? "") ?? [];
      const numbers = (path.getAttribute("d") ?? "").match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)!.map(Number);
      const xs = numbers.filter((_, i) => i % 2 === 0), ys = numbers.filter((_, i) => i % 2 === 1);
      const [s, ox, oy] = [Number(scale), Number(gx), Number(gy)];
      rings.push([ox + (Number(tx) + Math.min(...xs)) * s, oy + (Number(ty) + Math.min(...ys)) * s,
        ox + (Number(tx) + Math.max(...xs)) * s, oy + (Number(ty) + Math.max(...ys)) * s]);
    }
  }
  return rings;
}

/** The fill a reader sees under a point of a settled drawing: the last visible path over it. */
function fillUnder(primitives: readonly Primitive[], x: number, y: number): string | undefined {
  return primitives.filter(p => p.kind === "path" && p.opacity > 0 && p.fill !== "none" && holds(pathBounds(p), x, y)).at(-1)?.fill;
}

/**
 * Check every drawing of a run where a hole is filled, and answer how many
 * holes and rings were read, so a property is known to have been exercised.
 */
async function check(source: string): Promise<{ faces: number; rings: number }> {
  const run = runOf(await settledSource(source), settings), plan = blocksOf(run, settings);
  let faces = 0, rings = 0;
  for (let drawing = 1; drawing < run.count; drawing++) {
    const sample = sampleAt(run, drawing)!;
    let ink: readonly Primitive[] = [];
    const svg = blockDrawingAt(plan, sample, undefined, (primitives) => { ink = primitives; }, "run");
    const filled = ink.filter(p => p.kind === "path" && p.opacity > 0 && (p.identity ?? "").endsWith(":bound"));
    if (filled.length === 0) continue;
    // The state the step lands in, and what a value filling each hole sits on there.
    const settled = plan.primitives[sample.index]!;
    for (const hole of filled) {
      const glyph = settled.find(p => p.kind === "text" && beneath(p.at ?? [], hole.at ?? []));
      if (glyph === undefined) continue;
      const under = fillUnder(settled, glyph.x, glyph.y);
      assert.equal(hole.fill, under, `${source}\ndrawing ${drawing}: hole ${hole.identity} opens onto ${hole.fill}, its value sits on ${under}`);
      faces++;
    }
    const drawn = sourceRings(svg);
    for (const hole of filled) {
      const box = pathBounds(hole);
      const inside = drawn.filter(ring => holds(box, (ring[0] + ring[2]) / 2, (ring[1] + ring[3]) / 2));
      for (const ring of inside) {
        assert.ok(same(ring, box), `${source}\ndrawing ${drawing}: a ring ${ring.map(v => v.toFixed(1))} inside hole ${hole.identity} ${box.map(v => v.toFixed(1))} is not the hole's own`);
        rings++;
      }
    }
  }
  return { faces, rings };
}

test("factorial: every hole a value fills opens onto the colour it keeps, with one ring", async () => {
  const { faces, rings } = await check(CATALOG.find(one => one.id === "factorial")!.source);
  assert.ok(faces > 0 && rings > 0, `read ${faces} faces and ${rings} rings`);
});

test("generated rules whose variable fans out fill every hole onto its value's colour, each with one ring", async context => {
  let faces = 0, rings = 0;
  await fc.assert(fc.asyncProperty(
    fc.constantFrom("7", "-3", '"word"', "name", "(a b)"), fc.integer({ min: 1, max: 4 }),
    async (value, uses) => {
      const read = await check(`(= (f $x) (g ${Array.from({ length: uses }, () => "$x").join(" ")}))\n!(f ${value})\n`);
      faces += read.faces;
      rings += read.rings;
    }), { seed: 301430, numRuns: 20 });
  assert.ok(faces > 0 && rings > 0, `read ${faces} faces and ${rings} rings`);
  context.diagnostic(`${faces} filled-hole faces and ${rings} rings across 20 generated programs`);
});
