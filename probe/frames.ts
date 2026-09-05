// Every frame fixture interpolated and drawn, from the TypeScript.
import { readFileSync } from "node:fs";
import { graphFrameSvg, interpolate, prepareFrame, type Frame } from "../src/frames.js";

const cases = JSON.parse(readFileSync("test/fixtures/frames.json", "utf8")) as {
  name: string; first: Frame; second: Frame;
}[];
const out: Record<string, unknown> = {};
for (const each of cases) {
  const first = prepareFrame(each.first);
  const second = prepareFrame(each.second);
  for (const amount of [0.0, 0.2, 0.45, 0.5, 0.8, 1.0]) {
    const drawn = interpolate(first, second, amount, undefined, amount);
    out[`${each.name}@${amount.toFixed(2)}`] = {
      nodes: drawn.nodes.map((n) => ({ ...n, points: n.points.map((p) => [...p]) })),
      edges: drawn.edges,
      viewport: drawn.viewport,
      regions: drawn.regions,
      tray: drawn.tray,
      redex: drawn.redex === null ? null : {
        opacity: drawn.redex.opacity,
        shapes: drawn.redex.shapes.map((s) => ({ ...s, points: s.points.map((p) => [...p]) })),
      },
      svg: graphFrameSvg(drawn, 800, 440),
    };
  }
}
console.log(JSON.stringify(out));
