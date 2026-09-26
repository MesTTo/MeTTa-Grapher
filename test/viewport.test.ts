/**
 * Purpose: hold the editor's transform and the variable nets to their recorded
 *   answers, and to the two things a view has to be.
 * Assumes: `fixtures/viewport-expected.json` is what `viewport-record.ts`
 *   answered when `npm run record` last ran.
 * Guarantees: every transform, every pan, every zoom and every chain is
 *   compared, and the two laws a view lives by are checked over the cases
 *   rather than assumed.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { atomToGraph } from "../src/model.js";
import { variableLinks } from "../src/variables.js";
import {
  MAX_SCALE,
  MIN_SCALE,
  initialViewport,
  pan,
  toScreen,
  toWorld,
  viewport,
  zoomAt,
} from "../src/viewport.js";
import { CASES, viewportAnswers } from "./viewport-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, unknown>>("viewport-expected.json");

let engine: MeTTa;
let answers: Record<string, unknown>;

before(async () => {
  engine = await open();
  answers = viewportAnswers(engine);
});

after(() => {
  engine.dispose();
});

describe("the transform the editor sees through", () => {
  test("the identity view and the bounds a scale lives in", () => {
    assert.deepEqual(answers["initial"], EXPECTED["initial"]);
    assert.deepEqual(answers["bounds"], EXPECTED["bounds"]);
  });

  test("every point, pan and zoom of every view", () => {
    assert.deepEqual(answers["transforms"], EXPECTED["transforms"]);
  });

  test("what is refused, at both ends", () => {
    assert.deepEqual(answers["refused"], EXPECTED["refused"]);
  });
});

describe("what a view is, whatever it is asked for", () => {
  test("world and screen are inverses at every scale", () => {
    for (const [panX, panY, scale] of CASES.views) {
      const view = viewport(panX, panY, scale);
      for (const [x, y] of CASES.points) {
        const [worldX, worldY] = toWorld(view, x, y);
        const [backX, backY] = toScreen(view, worldX, worldY);
        assert.ok(
          Math.abs(backX - x) < 1e-9 && Math.abs(backY - y) < 1e-9,
          `${panX},${panY},${scale}: ${x},${y} came back as ${backX},${backY}`,
        );
      }
    }
  });

  test("zooming keeps the world point under the cursor exactly where it was", () => {
    // Which is what makes a wheel zoom read as a lens rather than a jump.
    for (const [panX, panY, scale] of CASES.views) {
      const view = viewport(panX, panY, scale);
      for (const [x, y, factor] of CASES.zooms) {
        const before = toWorld(view, x, y);
        const after = toWorld(zoomAt(view, x, y, factor), x, y);
        assert.ok(
          Math.abs(after[0] - before[0]) < 1e-9 && Math.abs(after[1] - before[1]) < 1e-9,
          `${panX},${panY},${scale}: zooming ${factor} at ${x},${y} moved the world point`,
        );
      }
    }
  });

  test("a scale never leaves its bounds however far a zoom is asked to go", () => {
    let view = initialViewport();
    for (let step = 0; step < 40; step += 1) view = zoomAt(view, 400, 220, 3);
    assert.equal(view.scale, MAX_SCALE);
    for (let step = 0; step < 40; step += 1) view = zoomAt(view, 400, 220, 0.3);
    assert.equal(view.scale, MIN_SCALE);
  });

  test("panning moves the screen and leaves the scale alone", () => {
    const view = viewport(40, -25, 2);
    const moved = pan(view, 10, -10);
    assert.equal(moved.scale, view.scale);
    assert.deepEqual([moved.panX, moved.panY], [50, -35]);
  });
});

describe("the variable nets", () => {
  test("every chain, and where its ends sit", () => {
    assert.deepEqual(answers["nets"], EXPECTED["nets"]);
  });

  test("two heads that both write $x are writing two variables", () => {
    const graph = atomToGraph(
      ["(= (f $x) (g $x))", "(= (h $x) (k $x))"].map((source) => engine.parse(source)),
    );
    const links = variableLinks(graph);
    // Two chains of one link each, and neither crosses between the two heads.
    assert.equal(links.length, 2);
    for (const [left, right] of links) {
      const heads = new Set([
        ...graph.findHeads(left).map((node) => node.id),
        ...graph.findHeads(right).map((node) => node.id),
      ]);
      assert.equal(heads.size, 1, `${left} and ${right} are under two heads`);
    }
  });

  test("a variable that occurs once is linked to nothing", () => {
    const graph = atomToGraph([engine.parse("(one $only)")]);
    assert.deepEqual(variableLinks(graph), []);
  });

  test("a chain runs the way the eye does, left to right", () => {
    const graph = atomToGraph([
      engine.parse("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))"),
    ]);
    for (const [left, right] of variableLinks(graph)) {
      const from = graph.nodes.get(left);
      const to = graph.nodes.get(right);
      assert.ok(from !== undefined && to !== undefined);
      assert.ok(
        from.x < to.x || (from.x === to.x && from.y <= to.y),
        `${left} at ${from.x},${from.y} is not before ${right} at ${to.x},${to.y}`,
      );
    }
  });
});
