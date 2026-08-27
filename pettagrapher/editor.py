"""Purpose: generate the self-contained structural MeTTa editor port.
The browser owns editing, layout, serialization, block rendering, playback,
and GIF export. Evaluation stays on the supplied PeTTa engine and is only
available when the page is hosted by pettagrapher.serve.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import html
from collections.abc import Iterable
from typing import Any

from metta.atoms import Expression, Symbol

from .anim import reduction_template, trace_payload
from .completions import STDLIB
from .model import Graph, atom_to_graph
from .serialize import parse_program, to_json

_EDITOR_STYLE = r"""
:root { color-scheme: dark; --bg: #0d1117; --panel: #161b22; --line: #30363d;
  --text: #e6edf3; --muted: #8b949e; --accent: #58a6ff; --danger: #f85149; }
* { box-sizing: border-box; }
html, body { min-height: 100%; }
body { margin: 0; background: var(--bg); color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
button, input, textarea, select { font: inherit; }
button { border: 1px solid var(--line); border-radius: 5px; background: #21262d;
  color: var(--text); padding: 6px 10px; cursor: pointer; }
button:hover, button[aria-pressed="true"] { border-color: var(--accent); background: #26364a; }
button:disabled { cursor: default; opacity: 0.45; }
.pe-shell { min-height: 100vh; display: grid; grid-template-rows: auto minmax(430px, 1fr) auto; }
.pe-toolbar { display: flex; align-items: center; gap: 7px; padding: 10px 12px;
  border-bottom: 1px solid var(--line); background: var(--panel); flex-wrap: wrap; }
.pe-toolbar h1 { font-size: 14px; margin: 0 8px 0 0; font-weight: 650; }
.pe-separator { width: 1px; height: 25px; background: var(--line); margin: 0 2px; }
.pe-work { position: relative; min-height: 430px; overflow: hidden; }
.pe-panel { position: absolute; inset: 0; }
.pe-hidden { display: none !important; }
#pe-graph { width: 100%; height: 100%; display: block; background: #11161d;
  touch-action: none; user-select: none; }
.pe-grid { fill: url(#pe-grid-pattern); }
.pe-edge { fill: none; stroke: #6e7681; stroke-width: 1.7; }
.pe-edge:hover { stroke: var(--danger); stroke-width: 3; cursor: pointer; }
.pe-node { cursor: grab; }
.pe-node:active { cursor: grabbing; }
.pe-node-shape { stroke: #768390; stroke-width: 1.5; }
.pe-node text { text-anchor: middle; dominant-baseline: central; fill: #e6edf3;
  font-size: 12px; pointer-events: none; }
.pe-node.selected .pe-node-shape { stroke: var(--accent); stroke-width: 3; }
.pe-node.highlighted .pe-node-shape { stroke: #f2cc60; stroke-width: 4; }
.pe-node text.pe-result { text-anchor: middle; fill: #7ee787; font-size: 11px; }
.pe-node text.pe-result.error { fill: #ff7b72; }
.pe-port { fill: #11161d; stroke: #8c959f; stroke-width: 1.5; cursor: crosshair; }
.pe-port:hover { fill: var(--accent); stroke: #ffffff; }
.pe-selection { fill: #58a6ff22; stroke: var(--accent); stroke-dasharray: 5 4; }
.pe-connect { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 5 4; }
/* The overlay layer is feedback only. Without this, the connect gesture's
   rubber-band line sits under the cursor at drop time, elementFromPoint
   answers the line instead of the in-port beneath it, and the connection
   is refused whenever the endpoint lands on a dash rather than a gap. The
   original grapher carries the same rule on its overlay layer. */
#pe-overlay { pointer-events: none; }
#pe-blocks { overflow: auto; padding: 28px; background: #11161d;
  --pe-block-0: #21262d; --pe-block-1: #2b313b; --pe-block-2: #252b34; --pe-leaf: #30363d; }
#pe-blocks[data-palette="teal"] { --pe-block-0: #12373a; --pe-block-1: #185054;
  --pe-block-2: #164448; --pe-leaf: #1c5f62; }
.pe-program { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 20px; }
.pe-block-canvas { position: relative; min-width: 100%; min-height: 100%; }
.pe-block-canvas > .pe-program { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.pe-block-root { display: inline-flex; flex-direction: column; align-items: center; gap: 7px; }
.pe-block-result { color: #7ee787; font-size: 11px; max-width: 280px; overflow-wrap: anywhere; }
.pe-block { border: 1px solid #3d444d; border-radius: 7px; padding: 7px;
  display: inline-flex; align-items: center; gap: 5px; min-height: 34px; background: var(--pe-block-0); }
.pe-block.depth-1 { background: var(--pe-block-1); }
.pe-block.depth-2 { background: var(--pe-block-2); }
.pe-leaf { border: 1px solid #4c5663; border-radius: 5px; padding: 5px 8px;
  background: var(--pe-leaf); color: var(--text); min-width: 24px; text-align: center; }
.pe-leaf[data-role="variable"] { color: #ffa657; }
.pe-leaf[data-role="number"] { color: #79c0ff; }
.pe-leaf[data-role="string"] { color: #a5d6ff; }
.pe-leaf[data-role="operator"], .pe-leaf[data-role="control"] { color: #ff7b72; }
.pe-leaf.selected, .pe-block.selected { outline: 2px solid var(--accent); outline-offset: 2px; }
#pe-trace { width: 100%; height: 100%; border: 0; background: var(--bg); }
.pe-source { border-top: 1px solid var(--line); background: var(--panel); padding: 10px 12px;
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
#pe-source { width: 100%; min-height: 92px; resize: vertical; color: var(--text);
  background: #0d1117; border: 1px solid var(--line); border-radius: 5px; padding: 8px; }
.pe-source-actions { display: flex; flex-direction: column; gap: 7px; }
.pe-status { grid-column: 1 / -1; min-height: 18px; color: var(--muted); font-size: 12px; }
.pe-status.error { color: #ff7b72; }
.pe-editor { position: absolute; z-index: 10; display: none; min-width: 150px; }
#pe-name { width: 100%; color: var(--text); background: #0d1117; border: 2px solid var(--accent);
  border-radius: 4px; padding: 5px 7px; outline: 0; }
#pe-completions { margin: 2px 0 0; padding: 3px; list-style: none; max-height: 210px;
  overflow: auto; border: 1px solid var(--line); border-radius: 5px; background: #161b22; }
#pe-completions:empty { display: none; }
#pe-completions button { width: 100%; text-align: left; border: 0; background: transparent; padding: 4px 6px; }
#pe-completions button.active { background: #26364a; }
@media (max-width: 700px) {
  .pe-shell { grid-template-rows: auto minmax(360px, 1fr) auto; }
  .pe-work { min-height: 360px; }
  .pe-source { grid-template-columns: 1fr; }
  .pe-source-actions { flex-direction: row; }
}
"""


_EDITOR_SCRIPT = r"""
"use strict";
const payload = JSON.parse(document.getElementById("pe-data").textContent);
const SVG_NS = "http://www.w3.org/2000/svg";
const STDLIB = payload.stdlib;
const OPERATOR = new Set(["+","-","*","/","%","==","!=","<",">","<=",">="]);
const CONTROL = new Set(["if","case","let","let*","match","superpose","collapse","empty",
  "unify","quote","sealed"]);
const COLORS = { symbol: "#58a6ff", operator: "#ff7b72", control: "#f2cc60",
  variable: "#ffa657", number: "#79c0ff", string: "#a5d6ff", list: "#bc8cff",
  dot: "#8b949e", boolean: "#7ee787", spaceref: "#ffa657" };
const DIRECTIVE_COLORS = { red: "#f85149", green: "#3fb950", blue: "#58a6ff",
  yellow: "#f2cc60", orange: "#ffa657", purple: "#d2a8ff", cyan: "#39c5cf",
  pink: "#f778ba", white: "#ffffff", black: "#0d1117", gray: "#8b949e",
  grey: "#8b949e" };

const svg = document.getElementById("pe-graph");
const world = document.getElementById("pe-world");
const edgesLayer = document.getElementById("pe-edges");
const nodesLayer = document.getElementById("pe-nodes");
const overlayLayer = document.getElementById("pe-overlay");
const blocksPanel = document.getElementById("pe-blocks");
const tracePanel = document.getElementById("pe-trace");
const sourceInput = document.getElementById("pe-source");
const status = document.getElementById("pe-status");
const editor = document.getElementById("pe-editor");
const nameInput = document.getElementById("pe-name");
const completionList = document.getElementById("pe-completions");
const graphButton = document.getElementById("pe-view-graph");
const blocksButton = document.getElementById("pe-view-blocks");
const addDotButton = document.getElementById("pe-add-dot");
const stopButton = document.getElementById("pe-stop");
const exportGifButton = document.getElementById("pe-export-gif");

const state = {
  graph: cloneGraph(payload.graph),
  nextId: 0,
  viewport: { panX: 0, panY: 0, scale: 1 },
  selected: new Set(),
  blockPath: null,
  view: "graph",
  gesture: null,
  edit: null,
  completionIndex: 0,
  directives: [],
  sourceDirectives: [...payload.sourceDirectives],
  remoteDirectives: [...payload.directives],
  overlays: new Map(),
  results: new Map(),
  blockScale: 1,
  blockPan: null,
  pendingPlay: null,
  directiveVersion: null,
  pollId: 0,
  spaceDown: false,
};

function fail(message) {
  status.classList.add("error");
  status.textContent = message;
}

function inform(message) {
  status.classList.remove("error");
  status.textContent = message;
}

function cloneGraph(graph) {
  return {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: graph.edges.map((edge) => [edge[0], edge[1]]),
  };
}

function resetCounter() {
  let maximum = -1;
  for (const node of state.graph.nodes) {
    const match = /^n(\d+)$/.exec(node.id);
    if (match !== null) maximum = Math.max(maximum, Number(match[1]));
  }
  state.nextId = maximum + 1;
}

function freshId() {
  const used = new Set(state.graph.nodes.map((node) => node.id));
  while (used.has(`n${state.nextId}`)) state.nextId += 1;
  return `n${state.nextId++}`;
}

function nodeById(id) {
  const node = state.graph.nodes.find((candidate) => candidate.id === id);
  if (node === undefined) throw new Error(`graph has no node ${JSON.stringify(id)}`);
  return node;
}

function childrenIds(id) {
  return state.graph.edges.filter((edge) => edge[0] === id).map((edge) => edge[1]);
}

function parentIds(id) {
  return state.graph.edges.filter((edge) => edge[1] === id).map((edge) => edge[0]);
}

function sortedChildren(id) {
  return childrenIds(id).map(nodeById).sort((left, right) => {
    const delta = Math.abs(left.x - right.x) < 0.01 ? left.y - right.y : left.x - right.x;
    return delta;
  });
}

function heads() {
  return state.graph.nodes.filter((node) => parentIds(node.id).length === 0);
}

function reaches(start, target) {
  const seen = new Set();
  const stack = [start];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === target) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...childrenIds(current));
  }
  return false;
}

function connect(parent, child) {
  if (parent === child || !state.graph.nodes.some((node) => node.id === parent)
      || !state.graph.nodes.some((node) => node.id === child)
      || state.graph.edges.some((edge) => edge[0] === parent && edge[1] === child)
      || reaches(child, parent)) return false;
  state.graph.edges.push([parent, child]);
  changed("Connected nodes");
  return true;
}

function disconnect(parent, child) {
  const index = state.graph.edges.findIndex((edge) => edge[0] === parent && edge[1] === child);
  if (index < 0) return false;
  state.graph.edges.splice(index, 1);
  changed("Disconnected nodes");
  return true;
}

class ProgramReader {
  constructor(source) { this.source = source; this.position = 0; }
  done() { return this.position >= this.source.length; }
  skipTrivia() {
    while (!this.done()) {
      const character = this.source[this.position];
      if (/\s/.test(character)) { this.position += 1; continue; }
      if (character === ";") {
        const newline = this.source.indexOf("\n", this.position);
        this.position = newline < 0 ? this.source.length : newline + 1;
        continue;
      }
      return;
    }
  }
  bangPrefix() {
    if (this.source[this.position] !== "!") return false;
    const following = this.source[this.position + 1];
    return following === undefined || following === "(" || following === ";" || /\s/.test(following);
  }
  readAtom(depth = 0) {
    this.skipTrivia();
    if (this.done()) throw new Error("expected a MeTTa atom after the query marker");
    const character = this.source[this.position];
    if (character === ")") throw new Error("unexpected right bracket in MeTTa source");
    if (character === "(") {
      if (depth >= 4096) throw new Error("MeTTa expression nesting is deeper than 4096");
      this.position += 1;
      const children = [];
      while (true) {
        this.skipTrivia();
        if (this.done()) throw new Error("unbalanced '(' in MeTTa source");
        if (this.source[this.position] === ")") {
          this.position += 1;
          return { kind: "expr", children };
        }
        children.push(this.readAtom(depth + 1));
      }
    }
    if (character === '"') return { kind: "atom", text: this.readString() };
    return { kind: "atom", text: this.readWord() };
  }
  readString() {
    const start = this.position++;
    let escaped = false;
    while (!this.done()) {
      const character = this.source[this.position++];
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') return this.source.slice(start, this.position);
    }
    throw new Error("unterminated string literal in MeTTa source");
  }
  readWord() {
    const start = this.position;
    let word = "";
    while (!this.done()) {
      const character = this.source[this.position];
      const delimiter = character === "(" || character === ")" || /\s/.test(character)
        || (character === ";" && !word.startsWith("$")) || (character === '"' && word === "");
      if (delimiter) break;
      word += character;
      this.position += 1;
    }
    if (word === "") throw new Error(`could not read a MeTTa token at source offset ${start}`);
    return word;
  }
}

function parseProgram(source) {
  if (typeof source !== "string") throw new TypeError("source must be a string");
  const reader = new ProgramReader(source);
  const atoms = [];
  while (true) {
    reader.skipTrivia();
    if (reader.done()) return atoms;
    if (reader.bangPrefix()) { reader.position += 1; reader.skipTrivia(); }
    atoms.push(reader.readAtom());
  }
}

function atomSource(atom) {
  if (atom.kind === "atom") return atom.text;
  return `(${atom.children.map(atomSource).join(" ")})`;
}

function graphNodeToAtom(id, seen = new Set()) {
  if (seen.has(id)) throw new Error(`cycle reached while serializing node ${id}`);
  const nextSeen = new Set(seen);
  nextSeen.add(id);
  const node = nodeById(id);
  const children = sortedChildren(id).map((child) => graphNodeToAtom(child.id, nextSeen));
  if (node.kind === "list") return { kind: "expr", children };
  if (node.kind === "dot") {
    if (children.length === 0) return null;
    return children.length === 1 ? children[0] : { kind: "expr", children };
  }
  const leaf = { kind: "atom", text: node.name === "" ? "?" : node.name };
  return children.length === 0 ? leaf : { kind: "expr", children: [leaf, ...children] };
}

function graphToAtoms() {
  return heads().map((head) => graphNodeToAtom(head.id)).filter((atom) => atom !== null);
}

function programSource() {
  return graphToAtoms().map(atomSource).join("\n");
}

function graphToSource() {
  const program = programSource();
  if (state.sourceDirectives.length === 0) return program;
  const style = `(style\n${state.sourceDirectives.map((source) => `  ${source}`).join("\n")}\n)`;
  return program === "" ? style : `${program}\n\n${style}`;
}

function parseEditorSource(source) {
  const content = [];
  const directives = [];
  for (const atom of parseProgram(source)) {
    if (atom.kind === "expr" && atom.children[0]?.kind === "atom" && atom.children[0].text === "style") {
      directives.push(...atom.children.slice(1).map(atomSource));
    } else if (atom.kind === "expr" && atom.children.length === 3
        && atom.children[0]?.kind === "atom" && atom.children[0].text === "add-atom"
        && atom.children[1]?.kind === "atom" && atom.children[1].text === "&grapher") {
      directives.push(atomSource(atom.children[2]));
    } else content.push(atom);
  }
  return { content, directives };
}

function widthFor(node) {
  const text = node.kind === "list" ? "( )" : node.kind === "dot" ? "•" : node.name || "?";
  return Math.max(24, [...text].length * 7 + 12);
}

function tidyGraph(graph) {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const children = (id) => graph.edges.filter((edge) => edge[0] === id).map((edge) => edge[1]);
  const parents = (id) => graph.edges.some((edge) => edge[1] === id);
  let cursor = 0;
  const visited = new Set();
  const place = (id, depth) => {
    const node = nodes.get(id);
    if (node === undefined) throw new Error(`layout edge refers to unknown node ${id}`);
    if (visited.has(id)) return node.x;
    visited.add(id);
    node.y = depth * 48;
    const childIds = children(id);
    if (childIds.length === 0) {
      const scale = state.overlays.get(id)?.size || 1;
      node.x = cursor + widthFor(node) * scale / 2;
      cursor += widthFor(node) * scale + 14;
      return node.x;
    }
    const positions = childIds.map((child) => place(child, depth + 1));
    node.x = (Math.min(...positions) + Math.max(...positions)) / 2;
    return node.x;
  };
  for (const node of graph.nodes) {
    if (!parents(node.id)) { place(node.id, 0); cursor += 66; }
  }
}

function atomsToGraph(atoms) {
  const graph = { nodes: [], edges: [] };
  let counter = 0;
  const add = (name, kind = "symbol") => {
    const node = { id: `n${counter++}`, name, kind, x: 0, y: 0 };
    graph.nodes.push(node);
    return node.id;
  };
  const build = (atom) => {
    if (atom.kind === "expr") {
      if (atom.children.length >= 2 && atom.children[0].kind === "atom") {
        const id = add(atom.children[0].text);
        for (const child of atom.children.slice(1)) graph.edges.push([id, build(child)]);
        return id;
      }
      const id = add("", "list");
      for (const child of atom.children) graph.edges.push([id, build(child)]);
      return id;
    }
    return add(atom.text);
  };
  for (const atom of atoms) build(atom);
  tidyGraph(graph);
  return graph;
}

function roleFor(node) {
  if (node.kind !== "symbol") return node.kind;
  if (node.name.startsWith("$")) return "variable";
  if (node.name.startsWith("&")) return "spaceref";
  if (/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(node.name)) return "number";
  if (/^"(?:[^"\\]|\\.)*"$/.test(node.name)) return "string";
  if (node.name === "True" || node.name === "False") return "boolean";
  if (OPERATOR.has(node.name)) return "operator";
  if (CONTROL.has(node.name)) return "control";
  return "symbol";
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function setViewport() {
  world.setAttribute("transform", `translate(${state.viewport.panX} ${state.viewport.panY}) scale(${state.viewport.scale})`);
}

function overlayFor(node) {
  return state.overlays.get(node.id) || { color: null, highlight: false, size: 1 };
}

function renderGraph() {
  edgesLayer.replaceChildren();
  nodesLayer.replaceChildren();
  overlayLayer.replaceChildren();
  for (const [parentId, childId] of state.graph.edges) {
    const parent = nodeById(parentId);
    const child = nodeById(childId);
    const edge = svgElement("path", {
      class: "pe-edge", "data-parent": parentId, "data-child": childId,
      d: `M ${parent.x} ${parent.y + 12} C ${parent.x} ${parent.y + 30} ${child.x} ${child.y - 30} ${child.x} ${child.y - 12}`,
    });
    edge.addEventListener("dblclick", () => disconnect(parentId, childId));
    edgesLayer.appendChild(edge);
  }
  for (const node of state.graph.nodes) {
    const role = roleFor(node);
    const visual = overlayFor(node);
    const group = svgElement("g", {
      class: `pe-node${state.selected.has(node.id) ? " selected" : ""}${visual.highlight ? " highlighted" : ""}`,
      transform: `translate(${node.x} ${node.y}) scale(${visual.size})`, "data-id": node.id,
      tabindex: "0", role: "button", "aria-label": `node ${node.name || node.kind}`,
    });
    const width = widthFor(node);
    let shape;
    if (role === "operator" || role === "control") {
      shape = svgElement("polygon", { class: "pe-node-shape", points: `0,-12 ${width / 2},0 0,12 ${-width / 2},0` });
    } else if (role === "variable") {
      shape = svgElement("ellipse", { class: "pe-node-shape", cx: 0, cy: 0, rx: width / 2, ry: 12 });
    } else {
      shape = svgElement("rect", { class: "pe-node-shape", x: -width / 2, y: -12,
        width, height: 24, rx: role === "number" || role === "string" ? 12 : 5 });
    }
    shape.setAttribute("fill", visual.color || COLORS[role] || COLORS.symbol);
    group.appendChild(shape);
    const label = svgElement("text", { x: 0, y: 0 });
    label.textContent = node.kind === "list" ? "( )" : node.kind === "dot" ? "•" : node.name || "?";
    group.appendChild(label);
    group.appendChild(svgElement("circle", { class: "pe-port in", cx: 0, cy: -17, r: 4, "data-id": node.id }));
    group.appendChild(svgElement("circle", { class: "pe-port out", cx: 0, cy: 17, r: 4, "data-id": node.id }));
    const result = state.results.get(node.id);
    if (result !== undefined) {
      const resultText = svgElement("text", { class: `pe-result${result.error ? " error" : ""}`, x: 0, y: 31 });
      resultText.textContent = result.text;
      group.appendChild(resultText);
    }
    nodesLayer.appendChild(group);
  }
  setViewport();
}

function renderAtom(atom, path, depth) {
  if (atom.kind === "atom") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `pe-leaf${state.blockPath === path ? " selected" : ""}`;
    button.dataset.path = path;
    button.dataset.role = roleFor({ kind: "symbol", name: atom.text });
    button.textContent = atom.text;
    button.draggable = true;
    return button;
  }
  const block = document.createElement("div");
  block.className = `pe-block depth-${depth % 3}${state.blockPath === path ? " selected" : ""}`;
  block.dataset.path = path;
  block.draggable = true;
  for (let index = 0; index < atom.children.length; index++) {
    block.appendChild(renderAtom(atom.children[index], `${path}.${index}`, depth + 1));
  }
  return block;
}

function renderBlocks() {
  const canvas = document.createElement("div");
  canvas.className = "pe-block-canvas";
  const program = document.createElement("div");
  program.className = "pe-program";
  const atoms = graphToAtoms();
  const graphHeads = heads();
  atoms.forEach((atom, index) => {
    const root = document.createElement("div");
    root.className = "pe-block-root";
    root.appendChild(renderAtom(atom, String(index), 0));
    const result = state.results.get(graphHeads[index].id);
    if (result !== undefined) {
      const output = document.createElement("output");
      output.className = `pe-block-result${result.error ? " error" : ""}`;
      output.textContent = result.text;
      root.appendChild(output);
    }
    program.appendChild(root);
  });
  canvas.appendChild(program);
  blocksPanel.replaceChildren(canvas);
  applyBlockTransform();
}

function applyBlockTransform() {
  const canvas = blocksPanel.querySelector(".pe-block-canvas");
  const program = blocksPanel.querySelector(".pe-program");
  if (canvas === null || program === null) return;
  program.style.transform = `scale(${state.blockScale})`;
  canvas.style.width = `${Math.max(blocksPanel.clientWidth, program.offsetWidth * state.blockScale)}px`;
  canvas.style.height = `${Math.max(blocksPanel.clientHeight, program.offsetHeight * state.blockScale)}px`;
}

function syncSource() {
  sourceInput.value = graphToSource();
}

function changed(message, relayoutDirectives = false) {
  state.results.clear();
  applyDirectives(
    [...state.sourceDirectives, ...state.remoteDirectives],
    false,
    relayoutDirectives,
  );
  syncSource();
  renderGraph();
  if (state.view === "blocks") renderBlocks();
  inform(message);
}

function replaceFromSource(source, message = "Loaded source") {
  const parsed = parseEditorSource(source);
  state.graph = atomsToGraph(parsed.content);
  state.sourceDirectives = parsed.directives;
  state.selected.clear();
  state.blockPath = null;
  resetCounter();
  changed(message, true);
  fitGraph();
}

function graphBounds() {
  if (state.graph.nodes.length === 0) return null;
  const xs = state.graph.nodes.map((node) => node.x);
  const ys = state.graph.nodes.map((node) => node.y);
  return { minX: Math.min(...xs) - 50, maxX: Math.max(...xs) + 50,
    minY: Math.min(...ys) - 42, maxY: Math.max(...ys) + 42 };
}

function fitGraph() {
  if (state.view === "blocks") {
    state.blockScale = 1;
    renderBlocks();
    blocksPanel.scrollTo(0, 0);
    return;
  }
  const bounds = graphBounds();
  if (bounds === null) {
    state.viewport = { panX: svg.clientWidth / 2, panY: svg.clientHeight / 2, scale: 1 };
    setViewport();
    return;
  }
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const scale = Math.max(0.1, Math.min(4, Math.min((svg.clientWidth - 60) / width, (svg.clientHeight - 60) / height)));
  state.viewport = {
    scale,
    panX: svg.clientWidth / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
    panY: svg.clientHeight / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
  };
  setViewport();
}

function tidy() {
  tidyGraph(state.graph);
  changed("Laid out graph");
  fitGraph();
}

function worldPoint(event) {
  const rect = svg.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - state.viewport.panX) / state.viewport.scale,
    y: (event.clientY - rect.top - state.viewport.panY) / state.viewport.scale,
  };
}

function screenPoint(event) {
  const rect = svg.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function selectOnly(id) {
  state.selected.clear();
  if (id !== null) state.selected.add(id);
  renderGraph();
}

function addNode(kind = "symbol") {
  const center = {
    x: (svg.clientWidth / 2 - state.viewport.panX) / state.viewport.scale,
    y: (svg.clientHeight / 2 - state.viewport.panY) / state.viewport.scale,
  };
  const node = { id: freshId(), name: kind === "symbol" ? "?" : "", kind, x: center.x, y: center.y };
  state.graph.nodes.push(node);
  state.selected = new Set([node.id]);
  changed(`Added ${kind} node`);
  if (kind === "symbol") startNodeEdit(node.id);
  return node.id;
}

function deleteSelection() {
  if (state.view === "blocks" && state.blockPath !== null) {
    deleteBlockPath(state.blockPath);
    return;
  }
  if (state.selected.size === 0) return;
  state.graph.nodes = state.graph.nodes.filter((node) => !state.selected.has(node.id));
  state.graph.edges = state.graph.edges.filter((edge) => !state.selected.has(edge[0]) && !state.selected.has(edge[1]));
  state.selected.clear();
  changed("Deleted selected nodes");
}

function candidateNames() {
  const pool = new Set([...STDLIB, ...payload.knownNames]);
  for (const atom of graphToAtoms()) collectAtomNames(atom, pool);
  return [...pool];
}

function collectAtomNames(atom, pool) {
  if (atom.kind === "atom") { pool.add(atom.text); return; }
  for (const child of atom.children) collectAtomNames(child, pool);
}

function isSubsequence(query, name) {
  let position = 0;
  for (const character of name) if (position < query.length && character === query[position]) position += 1;
  return position === query.length;
}

function completionsFor(prefix, limit = 9) {
  const query = prefix.toLowerCase();
  if (query === "") return [];
  return candidateNames().map((name) => {
    const lowered = name.toLowerCase();
    const score = lowered === query ? 100 : lowered.startsWith(query) ? 80
      : lowered.includes(query) ? 50 : isSubsequence(query, lowered) ? 20 : 0;
    return { name, score };
  }).filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.name.length - right.name.length
      || left.name.localeCompare(right.name))
    .slice(0, limit).map((item) => item.name);
}

function positionEditor(clientX, clientY) {
  const bounds = document.querySelector(".pe-work").getBoundingClientRect();
  editor.style.left = `${Math.max(4, Math.min(bounds.width - 190, clientX - bounds.left - 70))}px`;
  editor.style.top = `${Math.max(4, Math.min(bounds.height - 70, clientY - bounds.top + 16))}px`;
}

function openNameEditor(rect, select) {
  positionEditor(rect.left + rect.width / 2, rect.top + rect.height / 2);
  editor.style.display = "block";
  updateCompletions();
  nameInput.focus();
  if (select) nameInput.select();
}

function startNodeEdit(id, event = null) {
  const node = nodeById(id);
  state.edit = { type: "node", id, original: node.name };
  nameInput.value = node.name;
  const rect = event === null
    ? nodesLayer.querySelector(`[data-id="${CSS.escape(id)}"]`).getBoundingClientRect()
    : { left: event.clientX, top: event.clientY, width: 0, height: 0 };
  openNameEditor(rect, true);
}

function startBlockEdit(path, initial = null) {
  const atoms = graphToAtoms();
  const atom = atomAtPath(atoms, path);
  if (atom === null || atom.kind !== "atom") return;
  state.edit = { type: "block", path, original: atom.text };
  nameInput.value = initial === null ? atom.text : initial;
  const target = blocksPanel.querySelector(`[data-path="${CSS.escape(path)}"]`);
  openNameEditor(target.getBoundingClientRect(), initial === null);
}

function finishEdit(commit) {
  if (state.edit === null) return;
  const current = state.edit;
  const value = nameInput.value.trim();
  editor.style.display = "none";
  completionList.replaceChildren();
  state.edit = null;
  if (!commit) return;
  if (value === "" || /[()\s]/.test(value) && !/^"(?:[^"\\]|\\.)*"$/.test(value)) {
    fail("A node name must be one complete non-expression MeTTa atom");
    return;
  }
  if (current.type === "node") {
    nodeById(current.id).name = value;
    changed("Renamed node");
  } else {
    const atoms = graphToAtoms();
    const atom = atomAtPath(atoms, current.path);
    if (atom === null || atom.kind !== "atom") throw new Error("edited block no longer exists");
    atom.text = value;
    state.graph = atomsToGraph(atoms);
    resetCounter();
    changed("Edited block", true);
  }
}

function updateCompletions() {
  const values = completionsFor(nameInput.value);
  state.completionIndex = Math.min(state.completionIndex, Math.max(0, values.length - 1));
  completionList.replaceChildren();
  values.forEach((value, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = index === state.completionIndex ? "active" : "";
    button.textContent = value;
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
      nameInput.value = value;
      finishEdit(true);
    });
    item.appendChild(button);
    completionList.appendChild(item);
  });
}

function atomAtPath(atoms, path) {
  const parts = path.split(".").map(Number);
  let atom = atoms[parts[0]];
  if (atom === undefined) return null;
  for (const index of parts.slice(1)) {
    if (atom.kind !== "expr" || atom.children[index] === undefined) return null;
    atom = atom.children[index];
  }
  return atom;
}

function parentForPath(atoms, path) {
  const parts = path.split(".").map(Number);
  if (parts.length === 1) return { list: atoms, index: parts[0] };
  const parent = atomAtPath(atoms, parts.slice(0, -1).join("."));
  if (parent === null || parent.kind !== "expr") return null;
  return { list: parent.children, index: parts[parts.length - 1] };
}

function deleteBlockPath(path) {
  const atoms = graphToAtoms();
  const parent = parentForPath(atoms, path);
  if (parent === null || parent.list[parent.index] === undefined) throw new Error("selected block no longer exists");
  parent.list.splice(parent.index, 1);
  state.graph = atomsToGraph(atoms);
  state.blockPath = null;
  resetCounter();
  changed("Deleted block", true);
}

function addBlock(kind) {
  const atoms = graphToAtoms();
  const fresh = kind === "list" ? { kind: "expr", children: [] } : { kind: "atom", text: "?" };
  if (state.blockPath === null) atoms.push(fresh);
  else {
    const selected = atomAtPath(atoms, state.blockPath);
    if (selected === null) throw new Error("selected block no longer exists");
    if (selected.kind === "expr") selected.children.push(fresh);
    else {
      const parent = parentForPath(atoms, state.blockPath);
      parent.list[parent.index] = { kind: "expr", children: [selected, fresh] };
    }
  }
  state.graph = atomsToGraph(atoms);
  resetCounter();
  changed(`Added ${kind} block`, true);
}

function moveBlock(fromPath, toPath) {
  if (fromPath === toPath || toPath.startsWith(`${fromPath}.`)) return false;
  const atoms = graphToAtoms();
  const from = parentForPath(atoms, fromPath);
  const moving = from?.list[from.index];
  const target = atomAtPath(atoms, toPath);
  if (moving === undefined) return false;
  if (target === null) return false;
  from.list.splice(from.index, 1);
  const to = findAtomContainer(atoms, target);
  if (to === null) return false;
  to.list.splice(to.index, 0, moving);
  state.graph = atomsToGraph(atoms);
  state.blockPath = null;
  resetCounter();
  changed("Moved block", true);
  return true;
}

function findAtomContainer(atoms, target) {
  for (let index = 0; index < atoms.length; index++) {
    if (atoms[index] === target) return { list: atoms, index };
    if (atoms[index].kind === "expr") {
      const found = findAtomContainer(atoms[index].children, target);
      if (found !== null) return found;
    }
  }
  return null;
}

function composedNode(id) {
  const atom = graphNodeToAtom(id);
  return atom === null ? "" : atomSource(atom);
}

function targetMatches(node, target) {
  return node.name === target || composedNode(node.id) === target;
}

function directiveRecord(source) {
  const atoms = parseProgram(source);
  if (atoms.length !== 1 || atoms[0].kind !== "expr") throw new Error(`invalid grapher directive: ${source}`);
  const items = atoms[0].children;
  const word = (item) => item.kind === "atom" ? item.text : atomSource(item);
  const operation = items[0]?.kind === "atom" ? items[0].text : "";
  if (operation === "color" && items.length === 3) return { operation, target: word(items[1]), value: word(items[2]) };
  if ((operation === "highlight" || operation === "focus") && items.length === 2) {
    return { operation, target: word(items[1]), value: null };
  }
  if (operation === "size" && items.length === 3) return { operation, target: word(items[1]), value: word(items[2]) };
  throw new Error(`unsupported grapher directive: ${source}`);
}

function applyDirectives(sources, focus = true, relayout = true) {
  const records = sources.map(directiveRecord);
  const overlays = new Map();
  const focusNodes = [];
  const sizeValues = [];
  for (const node of state.graph.nodes) overlays.set(node.id, { color: null, highlight: false, size: 1 });
  for (const record of records) {
    const matches = state.graph.nodes.filter((node) => targetMatches(node, record.target));
    for (const node of matches) {
      const overlay = overlays.get(node.id);
      if (record.operation === "color") {
        const source = record.value.replace(/^"|"$/g, "");
        const color = DIRECTIVE_COLORS[source.toLowerCase()] || (/^#[0-9a-fA-F]{3,8}$/.test(source) ? source : null);
        if (color === null) throw new Error(`invalid grapher color in directive: ${record.value}`);
        overlay.color = color;
      } else if (record.operation === "highlight") overlay.highlight = true;
      else if (record.operation === "size") {
        const size = Number(record.value);
        if (!Number.isFinite(size)) throw new Error(`size directive needs a finite number: ${record.value}`);
        sizeValues.push([node.id, size]);
      } else if (record.operation === "focus" && !focusNodes.some((candidate) => candidate.id === node.id)) {
        focusNodes.push(node);
      }
    }
  }
  if (sizeValues.length > 0) {
    const values = sizeValues.map((entry) => entry[1]);
    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    const span = maximum - minimum;
    for (const [id, value] of sizeValues) {
      overlays.get(id).size = span === 0 ? 1.4 : 0.8 + ((value - minimum) / span) * 1.2;
    }
  }
  state.directives = [...sources];
  state.overlays = overlays;
  if (relayout && records.some((record) => record.operation === "size")) tidyGraph(state.graph);
  if (focus && focusNodes.length > 0 && svg.clientWidth > 0) {
    const xs = focusNodes.map((node) => node.x);
    const ys = focusNodes.map((node) => node.y);
    const minX = Math.min(...xs) - 80, maxX = Math.max(...xs) + 80;
    const minY = Math.min(...ys) - 60, maxY = Math.max(...ys) + 60;
    const scale = Math.min(1.5, Math.max(0.2, Math.min(
      (svg.clientWidth - 96) / Math.max(1, maxX - minX),
      (svg.clientHeight - 96) / Math.max(1, maxY - minY),
    )));
    state.viewport = { scale, panX: svg.clientWidth / 2 - ((minX + maxX) / 2) * scale,
      panY: svg.clientHeight / 2 - ((minY + maxY) / 2) * scale };
  }
  renderGraph();
}

function setEditorDirectives(sources) {
  if (!Array.isArray(sources)) throw new TypeError("directives must be an array of MeTTa source strings");
  state.remoteDirectives = [...sources];
  applyDirectives([...state.sourceDirectives, ...state.remoteDirectives]);
}

function setView(view) {
  if (view !== "graph" && view !== "blocks") throw new Error(`unknown editor view ${view}`);
  state.view = view;
  graphButton.setAttribute("aria-pressed", String(view === "graph"));
  blocksButton.setAttribute("aria-pressed", String(view === "blocks"));
  svg.classList.toggle("pe-hidden", view !== "graph");
  blocksPanel.classList.toggle("pe-hidden", view !== "blocks");
  addDotButton.disabled = view === "blocks";
  tracePanel.classList.add("pe-hidden");
  stopButton.disabled = true;
  if (view === "blocks") renderBlocks();
  else window.requestAnimationFrame(fitGraph);
  inform(view === "graph" ? "Graph view" : "Blocks view");
}

function setBlockPalette(palette) {
  if (palette === "site" || palette === "teal") {
    blocksPanel.dataset.palette = palette;
    for (const name of ["--pe-block-0", "--pe-block-1", "--pe-block-2", "--pe-leaf"]) {
      blocksPanel.style.removeProperty(name);
    }
  } else if (palette !== null && typeof palette === "object" && !Array.isArray(palette)) {
    const keys = { outer: "--pe-block-0", inner: "--pe-block-1", nested: "--pe-block-2", leaf: "--pe-leaf" };
    for (const [key, property] of Object.entries(keys)) {
      const value = palette[key];
      if (typeof value !== "string" || !CSS.supports("color", value)) {
        throw new Error(`custom block palette ${key} must be a CSS color`);
      }
      blocksPanel.style.setProperty(property, value);
    }
    blocksPanel.dataset.palette = "custom";
  } else throw new Error(`unknown block palette ${String(palette)}`);
  const selector = document.getElementById("pe-palette");
  if (typeof palette === "string") selector.value = palette;
  if (state.view === "blocks") renderBlocks();
}

function safeJson(value) {
  return JSON.stringify(value).replaceAll("&", "\\u0026").replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
}

function showTrace(trace) {
  if (!payload.playerTemplate.includes(payload.playerMarker)) throw new Error("reduction player template marker was not found");
  const source = payload.playerTemplate.replace(payload.playerMarker, safeJson(trace));
  tracePanel.srcdoc = source;
  svg.classList.add("pe-hidden");
  blocksPanel.classList.add("pe-hidden");
  tracePanel.classList.remove("pe-hidden");
  stopButton.disabled = false;
  inform("Reduction ready");
}

async function api(path, request) {
  const response = await fetch(`${payload.apiBase}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
  });
  let body;
  try { body = await response.json(); }
  catch (error) { throw new Error(`${path} returned non-JSON HTTP ${response.status}`); }
  if (!response.ok) throw new Error(body.error || `${path} failed with HTTP ${response.status}`);
  return body;
}

async function play() {
  try {
    if (payload.apiBase !== null) {
      inform("Running on the local PeTTa engine");
      const response = await api("/api/trace", { source: programSource() });
      showTrace(response.trace);
      return;
    }
    if (payload.trace !== null) { showTrace(payload.trace); return; }
    fail("Evaluation needs python -m pettagrapher serve.");
  } catch (error) { fail(`Evaluation failed: ${error instanceof Error ? error.message : String(error)}`); }
}

function beginPlay() {
  state.pendingPlay = play();
  return state.pendingPlay;
}

async function evaluate() {
  if (payload.apiBase === null) { fail("Evaluation needs python -m pettagrapher serve."); return; }
  try {
    inform("Running on the local PeTTa engine");
    const response = await api("/api/evaluate", { source: programSource() });
    state.results.clear();
    const graphHeads = heads();
    const used = new Set();
    response.queries.forEach((query, index) => {
      const answers = response.groups[index] || [];
      if (answers.length === 0 || (answers.length === 1 && answers[0] === query)) return;
      const head = graphHeads.find((candidate) => !used.has(candidate.id) && composedNode(candidate.id) === query);
      if (head === undefined) return;
      used.add(head.id);
      const joined = answers.join(", ");
      state.results.set(head.id, { text: joined.length > 80 ? `${joined.slice(0, 79)}…` : joined, error: false });
    });
    renderGraph();
    if (state.view === "blocks") renderBlocks();
    inform(response.answers.length === 0 ? "Evaluation returned no answers" : response.answers.join(" | "));
  } catch (error) { fail(`Evaluation failed: ${error instanceof Error ? error.message : String(error)}`); }
}

function stopTrace() {
  tracePanel.srcdoc = "";
  tracePanel.classList.add("pe-hidden");
  stopButton.disabled = true;
  setView(state.view);
}

async function exportGif() {
  if (tracePanel.classList.contains("pe-hidden")) throw new Error("Start a reduction before exporting a GIF");
  await reductionPlayerReady();
  const button = tracePanel.contentDocument?.getElementById("mg-export");
  if (button === null || button === undefined || button.tagName !== "BUTTON") {
    throw new Error("The reduction player is not ready for GIF export");
  }
  const reduction = tracePanel.contentWindow?.pettagrapherReduction;
  if (reduction === null || reduction === undefined || typeof reduction.exportGif !== "function") {
    throw new Error("The reduction GIF API is not ready");
  }
  return reduction.exportGif();
}

function reductionPlayerReady() {
  const ready = () => typeof tracePanel.contentWindow?.pettagrapherReduction?.exportGif === "function";
  if (ready()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      tracePanel.removeEventListener("load", loaded);
      reject(new Error("The reduction player did not load within 10 seconds"));
    }, 10000);
    const loaded = () => {
      if (!ready()) return;
      window.clearTimeout(timeout);
      tracePanel.removeEventListener("load", loaded);
      resolve();
    };
    tracePanel.addEventListener("load", loaded);
    window.queueMicrotask(loaded);
  });
}

function downloadSource() {
  const url = URL.createObjectURL(new Blob([graphToSource() + "\n"], { type: "text/plain;charset=utf-8" }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = "program.metta";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally { URL.revokeObjectURL(url); }
}

async function pollDirectives() {
  try {
    const response = await api("/api/directives", {});
    if (response.version !== state.directiveVersion) {
      state.directiveVersion = response.version;
      state.remoteDirectives = [...response.directives];
      applyDirectives([...state.sourceDirectives, ...state.remoteDirectives]);
      inform(`Applied ${response.directives.length} grapher directives`);
    }
  } catch (error) {
    window.clearInterval(state.pollId);
    state.pollId = 0;
    fail(`Directive watch stopped: ${error instanceof Error ? error.message : String(error)}`);
  }
}

svg.addEventListener("pointerdown", (event) => {
  if (!(event.target instanceof Element)) return;
  svg.setPointerCapture(event.pointerId);
  const port = event.target.closest(".pe-port");
  const group = event.target.closest(".pe-node");
  const screen = screenPoint(event);
  const point = worldPoint(event);
  if (port !== null && port.classList.contains("out")) {
    state.gesture = { type: "connect", pointer: event.pointerId, parent: port.dataset.id, point };
    return;
  }
  if (group !== null) {
    const id = group.dataset.id;
    if (event.shiftKey) {
      if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id);
    } else if (!state.selected.has(id)) state.selected = new Set([id]);
    const starts = new Map([...state.selected].map((selected) => {
      const node = nodeById(selected);
      return [selected, { x: node.x, y: node.y }];
    }));
    state.gesture = { type: "drag", pointer: event.pointerId, start: point, starts };
    renderGraph();
    return;
  }
  const panGesture = event.button === 1 || event.button === 2 || event.shiftKey || state.spaceDown;
  state.gesture = panGesture
    ? { type: "pan", pointer: event.pointerId, start: screen, viewport: { ...state.viewport } }
    : { type: "select", pointer: event.pointerId, start: point, point };
  if (!event.shiftKey && !panGesture) state.selected.clear();
  renderGraph();
});

svg.addEventListener("pointermove", (event) => {
  const gesture = state.gesture;
  if (gesture === null || gesture.pointer !== event.pointerId) return;
  const point = worldPoint(event);
  if (gesture.type === "drag") {
    for (const [id, start] of gesture.starts) {
      const node = nodeById(id);
      node.x = start.x + point.x - gesture.start.x;
      node.y = start.y + point.y - gesture.start.y;
    }
    renderGraph();
  } else if (gesture.type === "pan") {
    const screen = screenPoint(event);
    state.viewport = { ...gesture.viewport, panX: gesture.viewport.panX + screen.x - gesture.start.x,
      panY: gesture.viewport.panY + screen.y - gesture.start.y };
    setViewport();
  } else {
    gesture.point = point;
    overlayLayer.replaceChildren();
    if (gesture.type === "select") {
      overlayLayer.appendChild(svgElement("rect", { class: "pe-selection",
        x: Math.min(gesture.start.x, point.x), y: Math.min(gesture.start.y, point.y),
        width: Math.abs(point.x - gesture.start.x), height: Math.abs(point.y - gesture.start.y) }));
    } else if (gesture.type === "connect") {
      const parent = nodeById(gesture.parent);
      overlayLayer.appendChild(svgElement("line", { class: "pe-connect",
        x1: parent.x, y1: parent.y + 17, x2: point.x, y2: point.y }));
    }
  }
});

svg.addEventListener("pointerup", (event) => {
  const gesture = state.gesture;
  if (gesture === null || gesture.pointer !== event.pointerId) return;
  const point = worldPoint(event);
  if (gesture.type === "select") {
    const left = Math.min(gesture.start.x, point.x), right = Math.max(gesture.start.x, point.x);
    const top = Math.min(gesture.start.y, point.y), bottom = Math.max(gesture.start.y, point.y);
    for (const node of state.graph.nodes) if (node.x >= left && node.x <= right && node.y >= top && node.y <= bottom) state.selected.add(node.id);
    renderGraph();
  } else if (gesture.type === "connect") {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const target = hit instanceof Element ? hit.closest(".pe-port.in") : null;
    if (target === null || !connect(gesture.parent, target.dataset.id)) inform("Connection was not added");
  } else if (gesture.type === "drag") changed("Moved nodes");
  overlayLayer.replaceChildren();
  state.gesture = null;
});

svg.addEventListener("pointercancel", () => { overlayLayer.replaceChildren(); state.gesture = null; });
svg.addEventListener("contextmenu", (event) => event.preventDefault());
svg.addEventListener("dblclick", (event) => {
  if (!(event.target instanceof Element)) return;
  const input = event.target.closest(".pe-port.in");
  if (input !== null) {
    for (const parent of parentIds(input.dataset.id)) disconnect(parent, input.dataset.id);
    return;
  }
  const group = event.target.closest(".pe-node");
  if (group !== null) startNodeEdit(group.dataset.id, event);
});
svg.addEventListener("wheel", (event) => {
  event.preventDefault();
  const screen = screenPoint(event);
  const worldBefore = { x: (screen.x - state.viewport.panX) / state.viewport.scale,
    y: (screen.y - state.viewport.panY) / state.viewport.scale };
  const scale = Math.max(0.1, Math.min(4, state.viewport.scale * Math.exp(-event.deltaY * 0.0015)));
  state.viewport = { scale, panX: screen.x - worldBefore.x * scale, panY: screen.y - worldBefore.y * scale };
  setViewport();
}, { passive: false });

blocksPanel.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const target = event.target.closest("[data-path]");
  if (target === null) return;
  event.stopPropagation();
  state.blockPath = target.dataset.path;
  renderBlocks();
});
blocksPanel.addEventListener("dblclick", (event) => {
  if (!(event.target instanceof Element)) return;
  const target = event.target.closest(".pe-leaf");
  if (target !== null) startBlockEdit(target.dataset.path);
});
blocksPanel.addEventListener("dragstart", (event) => {
  const target = event.target instanceof Element ? event.target.closest("[data-path]") : null;
  if (target !== null) event.dataTransfer.setData("text/x-pettagrapher-path", target.dataset.path);
});
blocksPanel.addEventListener("dragover", (event) => {
  if (event.target instanceof Element && event.target.closest("[data-path]") !== null) event.preventDefault();
});
blocksPanel.addEventListener("drop", (event) => {
  const target = event.target instanceof Element ? event.target.closest("[data-path]") : null;
  if (target === null) return;
  event.preventDefault();
  moveBlock(event.dataTransfer.getData("text/x-pettagrapher-path"), target.dataset.path);
});
blocksPanel.addEventListener("wheel", (event) => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const bounds = blocksPanel.getBoundingClientRect();
  const screenX = event.clientX - bounds.left;
  const screenY = event.clientY - bounds.top;
  const worldX = (blocksPanel.scrollLeft + screenX) / state.blockScale;
  const worldY = (blocksPanel.scrollTop + screenY) / state.blockScale;
  state.blockScale = Math.max(0.25, Math.min(3, state.blockScale * Math.exp(-event.deltaY * 0.0015)));
  applyBlockTransform();
  blocksPanel.scrollLeft = worldX * state.blockScale - screenX;
  blocksPanel.scrollTop = worldY * state.blockScale - screenY;
}, { passive: false });
blocksPanel.addEventListener("pointerdown", (event) => {
  if (event.button !== 1 && event.button !== 2) return;
  blocksPanel.setPointerCapture(event.pointerId);
  state.blockPan = { pointer: event.pointerId, x: event.clientX, y: event.clientY,
    left: blocksPanel.scrollLeft, top: blocksPanel.scrollTop };
});
blocksPanel.addEventListener("pointermove", (event) => {
  const pan = state.blockPan;
  if (pan === null || pan.pointer !== event.pointerId) return;
  blocksPanel.scrollLeft = pan.left - (event.clientX - pan.x);
  blocksPanel.scrollTop = pan.top - (event.clientY - pan.y);
});
blocksPanel.addEventListener("pointerup", () => { state.blockPan = null; });
blocksPanel.addEventListener("pointercancel", () => { state.blockPan = null; });
blocksPanel.addEventListener("contextmenu", (event) => event.preventDefault());

nameInput.addEventListener("input", () => { state.completionIndex = 0; updateCompletions(); });
nameInput.addEventListener("keydown", (event) => {
  const count = completionList.children.length;
  if (event.key === "ArrowDown" && count > 0) {
    event.preventDefault(); state.completionIndex = (state.completionIndex + 1) % count; updateCompletions();
  } else if (event.key === "ArrowUp" && count > 0) {
    event.preventDefault(); state.completionIndex = (state.completionIndex + count - 1) % count; updateCompletions();
  } else if (event.key === "Tab" && count > 0) {
    event.preventDefault(); nameInput.value = completionList.children[state.completionIndex].textContent; finishEdit(true);
  } else if (event.key === "Enter") { event.preventDefault(); finishEdit(true); }
  else if (event.key === "Escape") { event.preventDefault(); finishEdit(false); }
});
nameInput.addEventListener("blur", () => window.setTimeout(() => finishEdit(true), 0));

document.addEventListener("keydown", (event) => {
  if (state.edit !== null || event.target === sourceInput) return;
  if (event.code === "Space" && state.view === "graph") { state.spaceDown = true; event.preventDefault(); }
  else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); deleteSelection(); }
  else if (state.view === "blocks" && event.key === "Enter" && state.blockPath !== null) {
    event.preventDefault(); startBlockEdit(state.blockPath);
  } else if (state.view === "blocks" && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && state.blockPath !== null) {
    event.preventDefault(); startBlockEdit(state.blockPath, event.key);
  } else if (state.view === "blocks" && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
    const paths = [...blocksPanel.querySelectorAll(".pe-leaf")].map((item) => item.dataset.path);
    if (paths.length === 0) return;
    let index = Math.max(0, paths.indexOf(state.blockPath));
    index = Math.max(0, Math.min(paths.length - 1, index + (event.key === "ArrowRight" ? 1 : -1)));
    state.blockPath = paths[index]; renderBlocks(); event.preventDefault();
  }
});
document.addEventListener("keyup", (event) => { if (event.code === "Space") state.spaceDown = false; });

graphButton.addEventListener("click", () => setView("graph"));
blocksButton.addEventListener("click", () => setView("blocks"));
document.getElementById("pe-add-node").addEventListener("click", () => state.view === "blocks" ? addBlock("symbol") : addNode("symbol"));
document.getElementById("pe-add-list").addEventListener("click", () => state.view === "blocks" ? addBlock("list") : addNode("list"));
addDotButton.addEventListener("click", () => addNode("dot"));
document.getElementById("pe-delete").addEventListener("click", deleteSelection);
document.getElementById("pe-tidy").addEventListener("click", tidy);
document.getElementById("pe-fit").addEventListener("click", fitGraph);
document.getElementById("pe-palette").addEventListener("change", (event) => setBlockPalette(event.target.value));
document.getElementById("pe-play").addEventListener("click", () => { void beginPlay(); });
document.getElementById("pe-evaluate").addEventListener("click", () => { void evaluate(); });
stopButton.addEventListener("click", stopTrace);
exportGifButton.addEventListener("click", () => {
  void exportGif().catch((error) => fail(`GIF export failed: ${error instanceof Error ? error.message : String(error)}`));
});
document.getElementById("pe-apply-source").addEventListener("click", () => {
  try { replaceFromSource(sourceInput.value); }
  catch (error) { fail(`Source error: ${error instanceof Error ? error.message : String(error)}`); }
});
document.getElementById("pe-save-source").addEventListener("click", downloadSource);

const editorApi = Object.freeze({
  source: graphToSource,
  graph: () => cloneGraph(state.graph),
  loadSource: replaceFromSource,
  setView,
  addNode,
  deleteSelection,
  connect,
  disconnect,
  tidy,
  fit: fitGraph,
  setBlockPalette,
  completionsFor,
  applyDirectives: setEditorDirectives,
  play,
  evaluate,
});
window.pettagrapherEditor = editorApi;

const fluent = {
  grapher: editorApi,
  load(source) { replaceFromSource(source); return fluent; },
  atoms(atoms) {
    if (!Array.isArray(atoms)) throw new TypeError("atoms must be an array");
    const parsed = atoms.flatMap((atom) => {
      if (typeof atom === "string") return parseProgram(atom);
      if (atom !== null && typeof atom === "object" && (atom.kind === "atom" || atom.kind === "expr")) {
        return [structuredClone(atom)];
      }
      const stringifier = atom === null || atom === undefined ? null : atom.toString;
      if (typeof stringifier === "function" && stringifier !== Object.prototype.toString) {
        return parseProgram(stringifier.call(atom));
      }
      throw new TypeError("each atom must be MeTTa source, an editor AST, or an object with a custom toString()");
    });
    state.graph = atomsToGraph(parsed); state.sourceDirectives = []; resetCounter(); changed("Loaded atoms", true); return fluent;
  },
  graph() { setView("graph"); return fluent; },
  blocks() { setView("blocks"); return fluent; },
  palette(choice) { setBlockPalette(choice); return fluent; },
  fit() { tidy(); return fluent; },
  evaluate() { void evaluate(); return fluent; },
  play() { void beginPlay(); return fluent; },
  source: graphToSource,
  async gif() {
    if (state.pendingPlay !== null) await state.pendingPlay;
    return exportGif();
  },
  destroy() {
    if (state.pollId !== 0) window.clearInterval(state.pollId);
    tracePanel.srcdoc = "";
    document.querySelector(".pe-shell").remove();
  },
};
window.grapher = (target = document.querySelector(".pe-shell")) => {
  const element = typeof target === "string" ? document.querySelector(target) : target;
  if (!(element instanceof HTMLElement)) throw new Error(`grapher: no element matches ${JSON.stringify(target)}`);
  if (element !== document.querySelector(".pe-shell") && !element.contains(document.querySelector(".pe-shell"))) {
    throw new Error("grapher: this self-contained page already owns its editor mount");
  }
  return fluent;
};

try {
  resetCounter();
  syncSource();
  setBlockPalette(payload.palette);
  applyDirectives([...state.sourceDirectives, ...state.remoteDirectives]);
  setView(payload.initialView);
  window.requestAnimationFrame(fitGraph);
  if (payload.apiBase !== null) state.pollId = window.setInterval(() => { void pollDirectives(); }, 400);
} catch (error) {
  fail(`Editor initialization failed: ${error instanceof Error ? error.message : String(error)}`);
  throw error;
}
"""


_EDITOR_SHELL = """<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>__PETTAGRAPHER_TITLE__</title>
<style>__PETTAGRAPHER_STYLE__</style>
</head>
<body>
<div class="pe-shell">
<header class="pe-toolbar">
  <h1>__PETTAGRAPHER_TITLE__</h1>
  <button id="pe-view-graph" type="button" aria-pressed="true">Graph</button>
  <button id="pe-view-blocks" type="button" aria-pressed="false">Blocks</button>
  <span class="pe-separator"></span>
  <button id="pe-add-node" type="button">Add Node</button>
  <button id="pe-add-list" type="button">Add List</button>
  <button id="pe-add-dot" type="button">Add Dot</button>
  <button id="pe-delete" type="button">Delete</button>
  <button id="pe-tidy" type="button">Tidy</button>
  <button id="pe-fit" type="button">Fit</button>
  <select id="pe-palette" aria-label="block palette"><option value="site">Site palette</option>
    <option value="teal">Teal palette</option></select>
  <span class="pe-separator"></span>
  <button id="pe-evaluate" type="button">Evaluate</button>
  <button id="pe-play" type="button">Play</button>
  <button id="pe-stop" type="button" disabled>Stop</button>
  <button id="pe-export-gif" type="button">Export GIF</button>
</header>
<main class="pe-work">
  <svg id="pe-graph" class="pe-panel" xmlns="http://www.w3.org/2000/svg" role="application"
       aria-label="structural MeTTa graph editor">
    <defs><pattern id="pe-grid-pattern" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="1" cy="1" r="1" fill="#30363d"/></pattern></defs>
    <rect class="pe-grid" width="100%" height="100%"/>
    <g id="pe-world"><g id="pe-edges"></g><g id="pe-nodes"></g><g id="pe-overlay"></g></g>
  </svg>
  <div id="pe-blocks" class="pe-panel pe-hidden" tabindex="0"></div>
  <iframe id="pe-trace" class="pe-panel pe-hidden" title="reduction player"></iframe>
  <div id="pe-editor" class="pe-editor">
    <input id="pe-name" type="text" autocomplete="off" spellcheck="false" aria-label="node name">
    <ul id="pe-completions" role="listbox"></ul>
  </div>
</main>
<section class="pe-source">
  <textarea id="pe-source" spellcheck="false" aria-label="MeTTa source"></textarea>
  <div class="pe-source-actions">
    <button id="pe-apply-source" type="button">Apply Source</button>
    <button id="pe-save-source" type="button">Save Source</button>
  </div>
  <output id="pe-status" class="pe-status" aria-live="polite"></output>
</section>
</div>
<script id="pe-data" type="application/json">__PETTAGRAPHER_PAYLOAD__</script>
<script>__PETTAGRAPHER_SCRIPT__</script>
</body>
</html>
"""


def _bool(value: Any, name: str) -> bool:
    if not isinstance(value, bool):
        raise TypeError(f"{name} must be bool, got {type(value).__name__}")
    return value


def _safe_json(value: Any) -> str:
    import json

    return (
        json.dumps(value, ensure_ascii=True, separators=(",", ":"))
        .replace("&", "\\u0026")
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
    )


def _strings(values: Iterable[Any], name: str) -> list[str]:
    if isinstance(values, (str, bytes)):
        raise TypeError(f"{name} must be an iterable of values, not a string")
    result: list[str] = []
    for index, value in enumerate(values):
        if not isinstance(value, str):
            raise TypeError(f"{name}[{index}] must be str")
        result.append(value)
    return result


def _directive_sources(directives: Any) -> list[str]:
    if directives is None:
        return []
    if isinstance(directives, str):
        return [str(atom) for atom in parse_program(directives)]
    try:
        values = list(directives)
    except TypeError as error:
        raise TypeError("directives must be MeTTa source or an iterable of atoms") from error
    return [str(value) for value in values]


def _editor_program(source: str) -> tuple[Graph, list[str]]:
    content = []
    directives: list[str] = []
    for atom in parse_program(source):
        if (
            isinstance(atom, Expression)
            and atom.children
            and isinstance(atom.children[0], Symbol)
            and str(atom.children[0]) == "style"
        ):
            directives.extend(str(child) for child in atom.children[1:])
        elif (
            isinstance(atom, Expression)
            and len(atom.children) == 3
            and isinstance(atom.children[0], Symbol)
            and str(atom.children[0]) == "add-atom"
            and isinstance(atom.children[1], Symbol)
            and str(atom.children[1]) == "&grapher"
        ):
            directives.append(str(atom.children[2]))
        else:
            content.append(atom)
    return atom_to_graph(content), directives


def editor_page(
    source: str = "",
    title: str = "MeTTa editor",
    *,
    trace: Any | None = None,
    autoplay: bool = True,
    loop: bool = False,
    known_names: Iterable[str] = (),
    directives: Any = None,
    served: bool = False,
    view: str = "graph",
    palette: str | dict[str, str] = "site",
) -> str:
    """Build one offline-capable structural editor page.

    ``served=True`` enables the same-origin evaluation and directive routes.
    Callers should normally get that mode from :func:`pettagrapher.serve`.
    """
    if not isinstance(source, str):
        raise TypeError(f"source must be str, got {type(source).__name__}")
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    autoplay = _bool(autoplay, "autoplay")
    loop = _bool(loop, "loop")
    served = _bool(served, "served")
    if view not in ("graph", "blocks"):
        raise ValueError(f"view must be graph or blocks, got {view!r}")
    if isinstance(palette, str):
        if palette not in ("site", "teal"):
            raise ValueError(f"palette must be site, teal, or a custom mapping, got {palette!r}")
    elif isinstance(palette, dict):
        if set(palette) != {"outer", "inner", "nested", "leaf"} or not all(
            isinstance(value, str) for value in palette.values()
        ):
            raise ValueError("a custom palette needs string outer, inner, nested, and leaf colors")
        palette = dict(palette)
    else:
        raise TypeError("palette must be site, teal, or a custom mapping")
    graph, source_directives = _editor_program(source)
    embedded = None if trace is None else trace_payload(trace, autoplay=autoplay, loop=loop)
    payload = {
        "graph": to_json(graph),
        "trace": embedded,
        "apiBase": "" if served else None,
        "knownNames": sorted(set(_strings(known_names, "known_names"))),
        "directives": _directive_sources(directives),
        "sourceDirectives": source_directives,
        "initialView": view,
        "palette": palette,
        "stdlib": list(STDLIB),
        "playerTemplate": reduction_template("Reduction"),
        "playerMarker": "__PETTAGRAPHER_TRACE_PAYLOAD__",
    }
    escaped_title = html.escape(title)
    return (
        _EDITOR_SHELL.replace("__PETTAGRAPHER_TITLE__", escaped_title)
        .replace("__PETTAGRAPHER_STYLE__", _EDITOR_STYLE, 1)
        .replace("__PETTAGRAPHER_PAYLOAD__", _safe_json(payload), 1)
        .replace("__PETTAGRAPHER_SCRIPT__", _EDITOR_SCRIPT, 1)
    )
