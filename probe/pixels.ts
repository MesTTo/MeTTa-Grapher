// Rasterize each SVG frame with the TypeScript's resvg, and digest the pixels.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { open } from "../src/engine.js";
import { programForms } from "../src/serialize.js";
import { atomToGraph, type Graph } from "../src/model.js";
import { colorFor, nodeRole } from "../src/color.js";
import { displayText, nodeWidth } from "../src/layout.js";
import {
  DEFAULT_STAGE, graphFrameSvg, interpolate, prepareFrame,
  type Frame, type FrameNode,
} from "../src/frames.js";
import { nodeSvgRasterizer } from "../src/raster.js";

function settled(graph: Graph, panX: number): Frame {
  const parents = new Map<string, string>();
  for (const node of graph.nodes.values()) {
    for (const child of graph.childrenOf(node.id)) parents.set(child, node.id);
  }
  const nodes: FrameNode[] = [...graph.nodes.values()].map((node) => {
    const color = colorFor(node);
    return {
      key: node.id, text: displayText(node), role: String(nodeRole(node)),
      width: nodeWidth(node), x: node.x + panX, y: node.y + 60,
      fill: color.fill, border: color.fill, borderOpacity: 0.3,
      textColor: color.text, hollow: false, active: false, control: false,
      label: "", leaf: graph.childrenOf(node.id).length === 0,
      parent: parents.get(node.id) ?? null, slot: "h0",
    };
  });
  const edges = [...graph.nodes.values()].flatMap((node) =>
    graph.childrenOf(node.id).map((child) => ({
      key: `${node.id}-${child}`, a: node.id, b: child,
      colorA: colorFor(node).fill,
      colorB: colorFor(graph.nodes.get(child) as never).fill,
    })),
  );
  return { nodes, edges, viewport: { panX: 0, panY: 0, scale: 1 }, stage: DEFAULT_STAGE };
}

const engine = await open();
const forms = programForms(engine, readFileSync(process.argv[2] as string, "utf8"));
const first = prepareFrame(settled(atomToGraph(forms.map((f) => f.atom)), 40));
const second = prepareFrame(settled(atomToGraph([engine.parse("(* 3 (fact 2))")]), 240));
const svgs: string[] = [];
for (let step = 0; step <= 12; step += 1) {
  const amount = step / 12;
  svgs.push(graphFrameSvg(interpolate(first, second, amount, undefined, amount), 800, 440));
}
writeFileSync("ai-tmp/port/frames.json", JSON.stringify(svgs));
const rasterize = await nodeSvgRasterizer();
const out = [];
for (const svg of svgs) {
  const rgba = await rasterize(svg, 800, 440, "#1b1d23");
  out.push({ bytes: rgba.byteLength, sha: createHash("sha256").update(rgba).digest("hex").slice(0, 16) });
}
console.log(JSON.stringify(out));
engine.dispose();
