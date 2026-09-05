// Every corpus program's imported graph, as JSON, from the TypeScript.
import { readFileSync } from "node:fs";
import type { Atom } from "metta-node";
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
    x: Math.round(n.x * 1e6) / 1e6, y: Math.round(n.y * 1e6) / 1e6,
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
