/**
 * Purpose: draw the frames between each pair of settled frames in
 *   `fixtures/frames.json` at six points of the step, in the shape of
 *   `fixtures/frames-expected.json`.
 * Guarantees: a recorded frame is the placement as JSON carries it, with the SVG
 *   drawn from it at 800 by 440.
 */

import {
  graphFrameSvg,
  interpolate,
  prepareFrame,
  type DrawnFrame,
  type Frame,
} from "../src/frames.js";
import { readFixture, type Recorded } from "./fixture.js";

export interface FrameCase {
  readonly name: string;
  readonly first: Frame;
  readonly second: Frame;
}

export const CASES = readFixture<FrameCase[]>("frames.json");

/** Where in the step each recorded frame is drawn. */
export const AMOUNTS = [0.0, 0.2, 0.45, 0.5, 0.8, 1.0];

/** The frame `amount` of the way from one settled frame to the next. */
export function drawn(each: FrameCase, amount: number): DrawnFrame {
  return interpolate(prepareFrame(each.first), prepareFrame(each.second), amount, undefined, amount);
}

/** The key a frame is recorded under. */
export function frameKey(each: FrameCase, amount: number): string {
  return `${each.name}@${amount.toFixed(2)}`;
}

/** One frame's placement as JSON carries it, and the SVG drawn from it. */
export function frameAnswer(each: FrameCase, amount: number): Record<string, unknown> {
  const frame = drawn(each, amount);
  return {
    ...(JSON.parse(
      JSON.stringify({
        nodes: frame.nodes,
        edges: frame.edges,
        viewport: frame.viewport,
        regions: frame.regions,
        tray: frame.tray,
        redex: frame.redex,
      }),
    ) as Record<string, unknown>),
    svg: graphFrameSvg(frame, 800, 440),
  };
}

/** Every case at every amount. */
export function framesAnswers(): Record<string, Record<string, unknown>> {
  const answers: Record<string, Record<string, unknown>> = {};
  for (const each of CASES) {
    for (const amount of AMOUNTS) answers[frameKey(each, amount)] = frameAnswer(each, amount);
  }
  return answers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "frames-expected.json": () => framesAnswers(),
};
