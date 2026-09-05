/**
 * Purpose: derive every answer the editor's transform and the variable nets give
 *   for the cases in `fixtures/viewport-cases.json`, in one shape, so the test
 *   and the probe that compared this against the Python ask for the same things.
 * Assumes: the caller hands in a booted engine, because a program is named as
 *   source text.
 * Guarantees: the shape here is the shape of `fixtures/viewport-expected.json`,
 *   which is what the Python answered. A refusal is recorded as a BOOLEAN: a
 *   `ValueError` in Python is a `RangeError` here, and that is a language
 *   spelling rather than a difference in what was refused.
 * [source: ai-tmp/port/viewport_py.py, which writes the same document from
 *   `pettagrapher/viewport.py` and `pettagrapher/variables.py`; commit=65a9fc32472b90a44867369a7cb0d0f704604f61]
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "metta-node";
import { atomToGraph, type GraphNode } from "../src/model.js";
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

export interface Cases {
  readonly views: readonly (readonly [number, number, number])[];
  readonly points: readonly (readonly [number, number])[];
  readonly pans: readonly (readonly [number, number])[];
  readonly zooms: readonly (readonly [number, number, number])[];
  readonly programs: readonly (readonly string[])[];
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/viewport-cases.json", import.meta.url), "utf8"),
) as Cases;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/viewport-expected.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

function refusal(body: () => unknown): { refused: boolean; value: unknown } {
  try {
    return { refused: false, value: body() };
  } catch {
    return { refused: true, value: null };
  }
}

/** Every answer, in the shape the frozen record is written in. */
export function viewportAnswers(engine: MeTTa): Record<string, unknown> {
  const transforms: Record<string, unknown> = {};
  for (const [panX, panY, scale] of CASES.views) {
    const view = viewport(panX, panY, scale);
    transforms[`${panX},${panY},${scale}`] = {
      view: { ...view },
      toWorld: Object.fromEntries(
        CASES.points.map(([x, y]) => [`${x},${y}`, [...toWorld(view, x, y)]]),
      ),
      toScreen: Object.fromEntries(
        CASES.points.map(([x, y]) => [`${x},${y}`, [...toScreen(view, x, y)]]),
      ),
      pan: Object.fromEntries(
        CASES.pans.map(([dx, dy]) => [`${dx},${dy}`, { ...pan(view, dx, dy) }]),
      ),
      zoomAt: Object.fromEntries(
        CASES.zooms.map(([x, y, factor]) => [
          `${x},${y},${factor}`,
          { ...zoomAt(view, x, y, factor) },
        ]),
      ),
    };
  }

  const nets: Record<string, unknown> = {};
  for (const sources of CASES.programs) {
    const graph = atomToGraph(sources.map((source) => engine.parse(source)));
    const links = variableLinks(graph);
    nets[sources.join(" ")] = {
      links: links.map((link) => [...link]),
      places: links.map(([left, right]) => {
        const from = graph.nodes.get(left) as GraphNode;
        const to = graph.nodes.get(right) as GraphNode;
        return [from.x, from.y, to.x, to.y];
      }),
    };
  }

  return {
    bounds: [MIN_SCALE, MAX_SCALE],
    initial: { ...initialViewport() },
    transforms,
    refused: {
      "a scale of zero": refusal(() => ({ ...viewport(0, 0, 0) })),
      "a negative scale": refusal(() => ({ ...viewport(0, 0, -1) })),
      "an infinite pan": refusal(() => ({ ...viewport(Number.POSITIVE_INFINITY, 0, 1) })),
      "a pan that is not a number": refusal(() => ({ ...viewport(Number.NaN, 0, 1) })),
      "a zoom factor of zero": refusal(() => ({ ...zoomAt(initialViewport(), 0, 0, 0) })),
      "a negative zoom factor": refusal(() => ({
        ...zoomAt(initialViewport(), 0, 0, -2),
      })),
      "an infinite zoom factor": refusal(() => ({
        ...zoomAt(initialViewport(), 0, 0, Number.POSITIVE_INFINITY),
      })),
    },
    nets,
  };
}
