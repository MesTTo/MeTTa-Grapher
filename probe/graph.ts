// Every corpus program's imported graph, as JSON, from the TypeScript.
import { readFileSync } from "node:fs";
import type { Atom } from "metta-node";

// The exact double, so a comparison cannot be decided by how each side rounds.
function hex(value: number): string {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  if (value === 0) return "0x0.0p+0";
  const sign = value < 0 ? "-" : "";
  const exponent = Number((bits >> 52n) & 0x7ffn) - 1023;
  const mantissa = (bits & 0xfffffffffffffn).toString(16).padStart(13, "0");
  return `${sign}0x1.${mantissa}p${exponent >= 0 ? "+" : ""}${exponent}`;
}
import { open } from "../src/engine.js";
import { atomToGraph } from "../src/model.js";
import { nodeRole } from "../src/color.js";
import { displayText, nodeWidth } from "../src/layout.js";

const engine = await open();
for (const path of process.argv.slice(2)) {
  const forms = engine.forms(readFileSync(path, "utf8"));
  const graph = atomToGraph(forms.map((f: { atom: Atom; kind: string }) => f.atom), {
    bangs: forms.map((f: { atom: Atom; kind: string }) => f.kind === "runnable"),
  });
  const nodes = [...graph.nodes.values()].map((n) => ({
    id: n.id, name: n.name, kind: n.kind,
    x: hex(n.x), y: hex(n.y),
    at: [...n.at], bang: n.bang,
    role: nodeRole(n), text: displayText(n), width: nodeWidth(n),
  }));
  const edges: [string, string][] = [];
  for (const parent of graph.nodes.keys()) {
    for (const child of graph.childrenOf(parent)) edges.push([parent, child]);
  }
  edges.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  console.log(JSON.stringify({ nodes, edges, paths: Object.fromEntries(graph.pathKeys()) }));
}
engine.dispose();
