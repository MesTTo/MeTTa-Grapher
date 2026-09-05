// The whole chain from TypeScript: a program, its graph, frames between two
// layouts of it, and an animated GIF of the lot.
import { writeFileSync } from "node:fs";
import { open } from "../src/engine.js";
import { programForms } from "../src/serialize.js";
import { atomToGraph } from "../src/model.js";
import { nodeRole, colorFor } from "../src/color.js";
import { displayText, nodeWidth } from "../src/layout.js";
import { framesPerStep, DEFAULT_STEP_MS, DEFAULT_HOLD_MS } from "../src/gif.js";
import {
  DEFAULT_STAGE, graphFrameSvg, interpolate, prepareFrame,
  type Frame, type FrameNode,
} from "../src/frames.js";
import { encodeGif } from "../src/raster.js";
import type { Graph } from "../src/model.js";

/** One laid-out graph as a settled frame. */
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
const source = "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)";
const forms = programForms(engine, source);
const first = prepareFrame(settled(atomToGraph(forms.map((f) => f.atom)), 40));
const second = prepareFrame(settled(atomToGraph([engine.parse("(* 3 (fact 2))")]), 240));

const per = framesPerStep(1);
const svgs: { svg: string; delay: number }[] = [];
for (let step = 0; step <= per; step += 1) {
  const amount = step / per;
  svgs.push({
    svg: graphFrameSvg(interpolate(first, second, amount, undefined, amount), 800, 440),
    delay: step === per ? DEFAULT_HOLD_MS : DEFAULT_STEP_MS,
  });
}
const bytes = await encodeGif({ frames: svgs, width: 800, height: 440, background: "#1b1d23" });
writeFileSync("ai-tmp/port/reduction.gif", bytes);
console.log(`${svgs.length} frames -> ${bytes.length} bytes of GIF`);
console.log("header:", Buffer.from(bytes.slice(0, 6)).toString("latin1"));
engine.dispose();
