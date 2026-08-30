"""Purpose: animate completed PeTTa evaluations as semantic frontiers using
MeTTaLingo's shape, motion, ring, and coalescence vocabulary.
Guarantees: reduction_page completes ``Space.eval`` before deriving frames;
rule silhouettes, substitution transfers, and branches come from the shared
reduction model.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import html
import json
from dataclasses import dataclass
from typing import Any

from metta import Atom, Space

from .activation import ActivationGlow, require_activation_glow
from .canonical import canonical_atom
from .color import ANSWER_COLOR, CANVAS_BG, RUNNING_BG, role_style_records
from .gif import GIFENC_JS
from .graph import trace_frame
from .join import graph_join_phase
from .reduction import Reduction, reduction_trace
from .serialize import prepare_source_query
from .settings import (
    DEFAULT_GRAPHER_SETTINGS,
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    override_settings,
    require_grapher_settings,
    settings_from_space,
)
from .substitution import SubstitutionMotion, geometry_records, substitution_records

_OKLAB_INTERPOLATION_SCRIPT = r"""
const srgbToLinear = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
const linearToSrgb = (c) => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;

function hexToOklab(hex) {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (match === null) throw new Error(`color must use #rrggbb syntax: ${hex}`);
  const value = parseInt(match[1], 16);
  const red = srgbToLinear(((value >> 16) & 255) / 255);
  const green = srgbToLinear(((value >> 8) & 255) / 255);
  const blue = srgbToLinear((value & 255) / 255);
  const light = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * light + 0.793617785 * medium - 0.0040720468 * short,
    1.9779984951 * light - 2.428592205 * medium + 0.4505937099 * short,
    0.0259040371 * light + 0.7827717662 * medium - 0.808675766 * short,
  ];
}

function oklabToHex(color) {
  const [L, A, B] = color;
  const light0 = L + 0.3963377774 * A + 0.2158037573 * B;
  const medium0 = L - 0.1055613458 * A - 0.0638541728 * B;
  const short0 = L - 0.0894841775 * A - 1.291485548 * B;
  const light = light0 * light0 * light0;
  const medium = medium0 * medium0 * medium0;
  const short = short0 * short0 * short0;
  const red = linearToSrgb(4.0767416621 * light - 3.3077115913 * medium + 0.2309699292 * short);
  const green = linearToSrgb(-1.2684380046 * light + 2.6097574011 * medium - 0.3413193965 * short);
  const blue = linearToSrgb(-0.0041960863 * light - 0.7034186147 * medium + 1.707614701 * short);
  const channel = (value) => Math.max(0, Math.min(255, Math.round(value * 255))).toString(16).padStart(2, "0");
  return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

function lerpColor(first, second, amount) {
  const left = hexToOklab(first);
  const right = hexToOklab(second);
  return oklabToHex(left.map((value, index) => value + (right[index] - value) * amount));
}
"""

_TRACE_STYLE = f"""
html, body {{ min-height: 100%; }}
body {{ margin: 0; padding: 24px; box-sizing: border-box; background: #0d1117;
  color: #e6edf3; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }}
h1 {{ margin: 0 0 16px; font-size: 1.1rem; font-weight: 600; }}
.mg-stage {{ width: min(100%, 800px); }}
.mg-trace-svg {{ width: 100%; height: auto; display: block; overflow: hidden;
  background: {CANVAS_BG}; user-select: none; border-radius: 8px;
  font-family: ui-monospace, monospace; }}
.mg-edge {{ stroke-width: 1.6; }}
.mg-node text {{ font-size: 12px; text-anchor: middle; dominant-baseline: central; }}
.mg-node-shape {{ vector-effect: non-scaling-stroke; }}
.mg-answer-label {{ font-size: 11px; fill: #f87171; text-anchor: middle;
  dominant-baseline: central; }}
.mg-sub-arrow {{ fill: none; stroke: #f2cc60;
  stroke-linecap: round; }}
.mg-sub-token text {{ text-anchor: middle; dominant-baseline: central; }}
.mg-controls {{ display: flex; gap: 8px; align-items: center; margin-top: 12px; flex-wrap: wrap; }}
.mg-controls button {{ border: 1px solid #3d444d; border-radius: 5px; padding: 5px 10px;
  background: #21262d; color: #e6edf3; font: inherit; cursor: pointer; }}
.mg-controls button:disabled {{ opacity: 0.45; cursor: default; }}
.mg-status {{ margin-left: 4px; color: #9ca3af; font-size: 12px; }}
"""

_TRACE_SCRIPT = r"""
"use strict";
const SVG_NS = "http://www.w3.org/2000/svg";
const payload = JSON.parse(document.getElementById("mg-trace-data").textContent);
const motion = payload.substitutionMotion;
const activation = payload.activationGlow;
const roleGlyphColor = (role) =>
  (payload.roleStyles[role] || payload.roleStyles.symbol).glyphColor;
document.getElementById("mg-activation-expand").setAttribute("radius", activation.expansion);
document.getElementById("mg-activation-blur").setAttribute("stdDeviation", activation.blur);
const svg = document.getElementById("mg-trace");
const canvas = document.getElementById("mg-canvas");
const viewportG = document.getElementById("mg-viewport");
const haloG = document.getElementById("mg-halo");
const edgesG = document.getElementById("mg-edges");
const mergeG = document.getElementById("mg-merge");
const nodesG = document.getElementById("mg-nodes");
const substitutionsG = document.getElementById("mg-substitutions");
const status = document.getElementById("mg-status");
const prevButton = document.getElementById("mg-prev");
const nextButton = document.getElementById("mg-next");
const playButton = document.getElementById("mg-play");
const exportButton = document.getElementById("mg-export");
const SHAPE_N = 40;
const CORNER_SEG = 6;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function arcPoint(ax, ay, bx, by, t) {
  const mx = lerp(ax, bx, t);
  const my = lerp(ay, by, t);
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: mx, y: my };
  const off = Math.sin(Math.PI * t) * Math.min(dist * 0.16, 36);
  return { x: mx + (-dy / dist) * off, y: my + (dx / dist) * off };
}

__PETTAGRAPHER_OKLAB_INTERPOLATION__

function luminance(hex) {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (match === null) return null;
  const value = parseInt(match[1], 16);
  return 0.299 * ((value >> 16) & 255) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255);
}

function haloTint(color, background) {
  const colorLight = luminance(color);
  const backgroundLight = luminance(background);
  if (colorLight === null || backgroundLight === null || Math.abs(colorLight - backgroundLight) >= 80) {
    return color;
  }
  return lerpColor(color, backgroundLight < 128 ? "#ffffff" : "#000000", 0.55);
}

function ellipse(halfWidth, halfHeight) {
  const points = [];
  for (let index = 0; index < 24; index++) {
    const angle = 2 * Math.PI * index / 24;
    points.push([halfWidth * Math.cos(angle), halfHeight * Math.sin(angle)]);
  }
  return points;
}

function roundedRect(halfWidth, halfHeight, radius) {
  const bounded = Math.min(radius, halfWidth, halfHeight);
  const corners = [
    [halfWidth - bounded, halfHeight - bounded, 0],
    [-(halfWidth - bounded), halfHeight - bounded, Math.PI / 2],
    [-(halfWidth - bounded), -(halfHeight - bounded), Math.PI],
    [halfWidth - bounded, -(halfHeight - bounded), 3 * Math.PI / 2],
  ];
  const points = [];
  for (const [cx, cy, start] of corners) {
    for (let index = 0; index <= CORNER_SEG; index++) {
      const angle = start + (index / CORNER_SEG) * (Math.PI / 2);
      points.push([cx + bounded * Math.cos(angle), cy + bounded * Math.sin(angle)]);
    }
  }
  return points;
}

function shapePolygon(role, width) {
  const halfWidth = width / 2;
  const halfHeight = 11;
  const style = payload.roleStyles[role] || payload.roleStyles.symbol;
  if (style.shape === "diamond") {
    return [[0, -halfHeight], [halfWidth, 0], [0, halfHeight], [-halfWidth, 0]];
  }
  if (style.shape === "hexagon") {
    return [[-halfWidth+6,-halfHeight],[halfWidth-6,-halfHeight],[halfWidth,0],
      [halfWidth-6,halfHeight],[-halfWidth+6,halfHeight],[-halfWidth,0]];
  }
  if (style.shape === "bar") return roundedRect(halfWidth, 4, 2);
  if (style.shape === "pill") return roundedRect(halfWidth, halfHeight, halfHeight);
  if (style.shape === "ellipse") return ellipse(halfWidth, halfHeight);
  if (style.shape === "rounded-tight") return roundedRect(halfWidth, halfHeight, 3);
  return roundedRect(halfWidth, halfHeight, 5);
}

function raycast(polygon, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = Infinity;
  let hit = [0, 0];
  for (let index = 0; index < polygon.length; index++) {
    const [x1, y1] = polygon[index];
    const [x2, y2] = polygon[(index + 1) % polygon.length];
    const edgeX = x2 - x1;
    const edgeY = y2 - y1;
    const determinant = edgeX * dy - dx * edgeY;
    if (Math.abs(determinant) < 1e-9) continue;
    const distance = (edgeX * y1 - edgeY * x1) / determinant;
    const position = (dx * y1 - dy * x1) / determinant;
    if (distance > 0 && position >= -1e-6 && position <= 1 + 1e-6 && distance < best) {
      best = distance;
      hit = [distance * dx, distance * dy];
    }
  }
  return hit;
}

function shapePoints(node, count) {
  const polygon = shapePolygon(node.role, node.width);
  const points = [];
  for (let index = 0; index < count; index++) {
    points.push(raycast(polygon, 2 * Math.PI * index / count));
  }
  return points;
}

function tokenPoints(width, count) {
  const polygon = roundedRect(width / 2, 11, 11);
  const points = [];
  for (let index = 0; index < count; index++) {
    points.push(raycast(polygon, 2 * Math.PI * index / count));
  }
  return points;
}

const pointsAttr = (points) => points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

function pointsRadius(points) {
  let radius = 0;
  for (const [x, y] of points) radius = Math.max(radius, Math.hypot(x, y));
  return radius;
}

function prepareFrame(frame) {
  return {
    ...frame,
    substitutions: [
      ...(Array.isArray(frame.substitutionSources) ? frame.substitutionSources.map((item) => ({...item, phase:"source"})) : []),
      ...(Array.isArray(frame.substitutions) ? frame.substitutions.map((item) => ({...item, phase:"transfer"})) : []),
    ],
    slots: frame.nodes.map((node) => {
      const points = shapePoints(node, SHAPE_N);
      return { ...node, points, radius: pointsRadius(points) };
    }),
  };
}

function interpolateSubstitutions(first, second, amount, viewport) {
  const identity=(item)=>[item.variable,item.value,item.sourceKey||"",item.targetKey||""].join("\u0000");
  const before=new Map(first.map((item)=>[identity(item),item])),after=new Map(second.map((item)=>[identity(item),item]));
  const output=[];for(const key of new Set([...before.keys(),...after.keys()])){const left=before.get(key),right=after.get(key),item=right||left;
    const leftPhase=left?.phase||"",rightPhase=right?.phase||"";let progress,op,tokenOp,targetOp;
    if(rightPhase==="source"){progress=0;op=0;tokenOp=leftPhase==="source"?1:0;targetOp=0;}
    else if(rightPhase==="transfer"){const continuing=leftPhase==="transfer";progress=continuing?1:amount;
      op=continuing?1:Math.min(1,amount/motion.enterFraction);tokenOp=["source","transfer"].includes(leftPhase)?1:
        op*(motion.sourceOpacity+(1-motion.sourceOpacity)*progress);
      targetOp=Math.min(1,Math.max(0,progress-motion.targetGlowStart)/(1-motion.targetGlowStart));}
    else if(leftPhase==="transfer"){progress=1;op=Math.max(0,1-amount/motion.exitFraction);tokenOp=Math.max(0,1-amount);
      targetOp=Math.max(0,1-amount/motion.targetGlowExitFraction);}
    else{progress=0;op=0;tokenOp=Math.max(0,1-amount);targetOp=0;}
    const anchored=item.sourceScreenX!==undefined&&item.sourceScreenY!==undefined
      ?{originX:(item.sourceScreenX-viewport.panX)/viewport.scale,
        originY:(item.sourceScreenY-viewport.panY)/viewport.scale}:{};
    if(Math.max(op,tokenOp,targetOp)>0.02)output.push({...item,...anchored,progress,op,tokenOp,targetOp});}
  return output;
}

function outgoingSubstitutionTargets(first, second) {
  if (second.length > 0) return new Map();
  return new Map(first.filter((item) => item.targetKey).map((item) => [item.targetKey, item.variable]));
}

function morphPlacement(from, to, t) {
  const point = arcPoint(from.x, from.y, to.x, to.y, t);
  const points = to.points.map((target, index) => {
    const source = from.points[index] || target;
    return [lerp(source[0], target[0], t), lerp(source[1], target[1], t)];
  });
  const texts = from.text === to.text
    ? [{ text: to.text, color: lerpColor(from.textColor, to.textColor, t), op: 1 }]
    : [
        { text: from.text, color: from.textColor, op: 1 - t },
        { text: to.text, color: to.textColor, op: t },
      ];
  return {
    key: to.key,
    x: point.x,
    y: point.y,
    op: 1,
    points,
    fill: lerpColor(from.fill, to.fill, t),
    fillOp: lerp(from.hollow ? 0 : 1, to.hollow ? 0 : 1, t),
    border: lerpColor(from.border, to.border, t),
    borderOp: lerp(from.borderOpacity, to.borderOpacity, t),
    role: t < 0.5 ? from.role : to.role,
    texts,
    active: t < 0.5 ? from.active : to.active,
    control: t < 0.5 ? from.control : to.control,
    label: to.label,
    labelOp: to.label ? t : 0,
  };
}

function singlePlacement(slot, opacity) {
  return {
    key: slot.key,
    x: slot.x,
    y: slot.y,
    op: opacity,
    points: slot.points,
    fill: slot.fill,
    fillOp: slot.hollow ? 0 : 1,
    border: slot.border,
    borderOp: slot.borderOpacity,
    role: slot.role,
    texts: [{ text: slot.text, color: slot.textColor, op: 1 }],
    active: slot.active,
    control: slot.control,
    label: slot.label,
    labelOp: opacity,
  };
}

function sourceHandoffPlacement(slot, record, amount, viewport) {
  const width = Math.max(28, String(record.value).length * 7.44 + 14);
  const targetPoints = tokenPoints(width, SHAPE_N);
  return {
    key: slot.key,
    x: record.sourceScreenX===undefined?slot.x:(record.sourceScreenX-viewport.panX)/viewport.scale,
    y: record.sourceScreenY===undefined?slot.y:(record.sourceScreenY-viewport.panY)/viewport.scale,
    op: 1,
    points: targetPoints.map((target, index) => {
      const source = slot.points[index] || target;
      return [lerp(source[0], target[0], amount), lerp(source[1], target[1], amount)];
    }),
    fill: lerpColor(slot.fill, record.fill, amount),
    fillOp: lerp(slot.hollow ? 0 : 1, 1, amount),
    border: lerpColor(slot.border, "#d29922", amount),
    borderOp: lerp(slot.borderOpacity, 1, amount),
    role: amount < 0.5 ? slot.role : "symbol",
    texts: [{ text: slot.text, color: lerpColor(slot.textColor,
      record.textColor ?? roleGlyphColor(record.role), amount), op: 1 }],
    active: false,
    control: slot.control,
    label: "",
    labelOp: 0,
  };
}

function ancestorTarget(key, targets) {
  let current = key;
  for (;;) {
    const dot = current.lastIndexOf(".");
    if (dot < 0) return undefined;
    current = current.slice(0, dot);
    const target = targets.get(current);
    if (target !== undefined) return target;
  }
}

function collapsePlacement(slot, target, t) {
  const distance = Math.hypot(slot.x - target.x, slot.y - target.y);
  const text = [{ text: slot.text, color: slot.textColor, op: 1 }];
  if (distance < slot.radius + target.radius) {
    return {
      ...singlePlacement(slot, 1 - t),
      texts: text,
      active: false,
      control: slot.control,
      label: "",
      labelOp: 0,
    };
  }
  const x = lerp(slot.x, target.x, t);
  const y = lerp(slot.y, target.y, t);
  const merge = Math.max(0, Math.min(1, 1 - ((1 - t) * distance) / (slot.radius + target.radius)));
  const points = merge <= 0 ? slot.points : target.points.map((targetPoint, index) => {
    const sourcePoint = slot.points[index] || targetPoint;
    return [lerp(sourcePoint[0], targetPoint[0], merge), lerp(sourcePoint[1], targetPoint[1], merge)];
  });
  return {
    key: slot.key,
    x,
    y,
    op: merge < 0.7 ? 1 : (1 - merge) / 0.3,
    points,
    fill: lerpColor(slot.fill, target.fill, merge),
    fillOp: slot.hollow ? 0 : 1,
    border: lerpColor(slot.border, target.border, merge),
    borderOp: lerp(slot.borderOpacity, target.borderOpacity, merge),
    role: slot.role,
    texts: text,
    active: false,
    control: slot.control,
    label: "",
    labelOp: 0,
    merging: merge > 0.001,
  };
}

function findRedex(from, used, targets, t) {
  const opacity = Math.max(0, 1 - t * 1.7);
  if (opacity <= 0.01) return undefined;
  let root;
  let depth = Infinity;
  for (const slot of from.slots) {
    const target = targets.get(slot.key);
    const changed = !used.has(slot) || (target !== undefined && target.text !== slot.text);
    const candidateDepth = slot.key.split(".").length;
    if (changed && candidateDepth < depth) {
      depth = candidateDepth;
      root = slot;
    }
  }
  if (root === undefined) return undefined;
  const prefix = `${root.key}.`;
  return {
    op: opacity,
    shapes: from.slots.filter((slot) => slot.key === root.key || slot.key.startsWith(prefix))
      .map((slot) => ({ x: slot.x, y: slot.y, points: slot.points, color: slot.fill })),
  };
}

function interpolateTrace(from, to, t) {
  const viewport={
    panX:lerp(from.viewport.panX,to.viewport.panX,t),
    panY:lerp(from.viewport.panY,to.viewport.panY,t),
    scale:lerp(from.viewport.scale,to.viewport.scale,t),
  };
  const fromByKey = new Map(from.slots.map((slot) => [slot.key, slot]));
  const toByKey = new Map(to.slots.map((slot) => [slot.key, slot]));
  const used = new Set();
  const matches = new Map();
  const sourceHandoffs=new Map(to.substitutions.filter((item)=>item.phase==="source"&&item.sourceKey)
    .map((item)=>[item.sourceKey,item]));
  const firstSourceHandoffs=new Map(from.substitutions.filter((item)=>item.phase==="source"&&item.sourceKey)
    .map((item)=>[item.sourceKey,item]));
  for (const slot of to.slots) {
    const previous = fromByKey.get(slot.key);
    const handedOff=previous!==undefined&&sourceHandoffs.get(previous.key)?.value===previous.text;
    const handedFromSource=previous!==undefined&&firstSourceHandoffs.get(previous.key)?.value===previous.text;
    if (previous !== undefined && !handedOff && !handedFromSource && !(previous.leaf && !slot.leaf)) {
      matches.set(slot.key, previous);
      used.add(previous);
    }
  }
  const byTo = new Map();
  const byFrom = new Map();
  const handoffs = outgoingSubstitutionTargets(from.substitutions, to.substitutions);
  const nodes = [];
  for (const slot of to.slots) {
    const previous = matches.get(slot.key);
    const placement = previous !== undefined
      ? morphPlacement(previous, slot, t)
      : singlePlacement(slot, t);
    const obsoleteLabel = handoffs.get(slot.key);
    if (previous !== undefined && previous.text === obsoleteLabel) {
      placement.texts = placement.texts.filter((item) => item.text !== obsoleteLabel);
    }
    byTo.set(slot.key, placement);
    if (previous !== undefined) byFrom.set(previous.key, placement);
    nodes.push(placement);
  }
  for (const slot of from.slots) {
    if (used.has(slot)) continue;
    const sourceHandoff=sourceHandoffs.get(slot.key);
    if(sourceHandoff?.value===slot.text){
      if(firstSourceHandoffs.get(slot.key)?.value===slot.text)continue;
      const placement=sourceHandoffPlacement(slot,sourceHandoff,t,viewport);byFrom.set(slot.key,placement);nodes.push(placement);continue;
    }
    if(firstSourceHandoffs.get(slot.key)?.value===slot.text)continue;
    const target = toByKey.get(slot.key) || ancestorTarget(slot.key, toByKey);
    const placement = target !== undefined
      ? collapsePlacement(slot, target, t)
      : singlePlacement(slot, 1 - t);
    byFrom.set(slot.key, placement);
    nodes.push(placement);
  }
  const edges = [];
  const toKeys = new Set(to.edges.map((edge) => edge.key));
  const fromKeys = new Set(from.edges.map((edge) => edge.key));
  const pushEdge = (edge, a, b, presence) => {
    if (a === undefined || b === undefined) return;
    const opacity = Math.min(a.op, b.op, presence);
    if (opacity > 0.02) {
      edges.push({
        colorA: edge.colorA,
        colorB: edge.colorB,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        op: opacity,
      });
    }
  };
  for (const edge of to.edges) {
    pushEdge(edge, byTo.get(edge.a), byTo.get(edge.b), fromKeys.has(edge.key) ? 1 : t);
  }
  for (const edge of from.edges) {
    if (!toKeys.has(edge.key)) {
      pushEdge(edge, byFrom.get(edge.a), byFrom.get(edge.b), 1 - t);
    }
  }
  return {
    nodes: nodes.filter((node) => node.op > 0.02),
    edges,
    viewport,
    substitutions: interpolateSubstitutions(from.substitutions, to.substitutions, t, viewport),
    redex: findRedex(from, used, toByKey, t),
  };
}

function element(tag, attributes) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function blendEdge(edge) {
  const elements = [];
  for (let index = 0; index < 8; index++) {
    const start = index / 8;
    const end = (index + 1) / 8;
    elements.push(element("line", {
      class: "mg-edge",
      x1: lerp(edge.x1, edge.x2, start),
      y1: lerp(edge.y1, edge.y2, start),
      x2: lerp(edge.x1, edge.x2, end),
      y2: lerp(edge.y1, edge.y2, end),
      stroke: lerpColor(edge.colorA, edge.colorB, (index + 0.5) / 8),
      opacity: edge.op,
    }));
  }
  return elements;
}

function shapeBounds(points) {
  return {
    minX: Math.min(...points.map((point) => point[0])),
    maxX: Math.max(...points.map((point) => point[0])),
    minY: Math.min(...points.map((point) => point[1])),
    maxY: Math.max(...points.map((point) => point[1])),
  };
}

function fanoutTokens(items) {
  const groups = new Map();
  for (const item of items) {
    const key = JSON.stringify([item.sourceKey || "", item.sourceScreenX ?? item.originX,
      item.sourceScreenY ?? item.originY, item.value]);
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  const output = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      if (group[0].opacity > 0.02) output.push(group[0]);
      continue;
    }
    let separation = 0;
    for (let left = 0; left < group.length; left++) for (let right = left + 1; right < group.length; right++) {
      separation = Math.max(separation, Math.hypot(group[left].x-group[right].x, group[left].y-group[right].y));
    }
    const width = Math.max(...group.map((item) => item.width));
    const ratio = separation / Math.max(1, width);
    const linear = Math.min(1, Math.max(0,
      (ratio-motion.fanoutSplitStartRatio)/(motion.fanoutSplitEndRatio-motion.fanoutSplitStartRatio)));
    const split = linear * linear * (3 - 2 * linear);
    const sharedOpacity = Math.max(...group.map((item) => item.opacity)) * (1 - split);
    if (sharedOpacity > 0.02) output.push({
      ...group[0],
      x: group[0].originX,
      y: group[0].originY,
      width,
      opacity: sharedOpacity,
    });
    for (const item of group) if (item.opacity * split > 0.02) {
      output.push({...item,opacity:item.opacity*split});
    }
  }
  return output;
}

function renderSubstitutions(substitutions) {
  const output = [];
  const tokenItems = [];
  for (const item of substitutions) {
    const dx=item.targetX-item.originX,dy=item.targetY-item.originY;
    const distance=Math.max(1,Math.hypot(dx,dy)),px=-dy/distance,py=dx/distance;
    const overlapLimit=Math.max((item.originWidth||28)/2,11)+Math.max((item.targetWidth||26)/2,11)+motion.overlapPadding;
    const controlX=(item.originX+item.targetX)/2+px*item.bend;
    const controlY=(item.originY+item.targetY)/2+py*item.bend;
    const startDx=controlX-item.originX,startDy=controlY-item.originY;
    const startLength=Math.max(1,Math.hypot(startDx,startDy));
    const endDx=item.targetX-controlX,endDy=item.targetY-controlY;
    const endLength=Math.max(1,Math.hypot(endDx,endDy));
    const startUx=startDx/startLength,startUy=startDy/startLength;
    const endUx=endDx/endLength,endUy=endDy/endLength;
    const sourceRx=Math.max(14,(item.originWidth||28)/2);
    const sourceRadius=1/Math.sqrt((startUx/sourceRx)**2+(startUy/11)**2);
    const startX=item.originX+startUx*sourceRadius*motion.sourceAnchorRatio;
    const startY=item.originY+startUy*sourceRadius*motion.sourceAnchorRatio;
    const targetRx=Math.max(13,(item.targetWidth||26)/2);
    const targetRadius=1/Math.sqrt((endUx/targetRx)**2+(endUy/11)**2);
    const endX=item.targetX-endUx*targetRadius,endY=item.targetY-endUy*targetRadius;
    let routeLength=0,previousX=startX,previousY=startY;
    for(let sample=1;sample<=motion.pathSamples;sample++){const amount=sample/motion.pathSamples,inverseAmount=1-amount;
      const routeX=inverseAmount*inverseAmount*startX+2*inverseAmount*amount*controlX+amount*amount*endX;
      const routeY=inverseAmount*inverseAmount*startY+2*inverseAmount*amount*controlY+amount*amount*endY;
      routeLength+=Math.hypot(routeX-previousX,routeY-previousY);previousX=routeX;previousY=routeY;}
    const head=Math.min(motion.arrowMaxLength,Math.max(motion.arrowMinLength,routeLength*motion.arrowLengthRatio)),half=head*motion.arrowWidthRatio;
    const baseX=endX-endUx*head,baseY=endY-endUy*head;
    const headPx=-endUy*half,headPy=endUx*half;
    const inverse=1-item.progress;
    const x=inverse*inverse*item.originX+2*inverse*item.progress*controlX+item.progress*item.progress*item.targetX;
    const y=inverse*inverse*item.originY+2*inverse*item.progress*controlY+item.progress*item.progress*item.targetY;
    const routeOpacity=item.op*motion.routeOpacity;
    const arrowheadOpacity=routeOpacity*Math.min(1,Math.max(0,(item.progress-motion.arrowRevealStart)/(1-motion.arrowRevealStart)));
    if(distance>overlapLimit&&routeOpacity>0.02){
      output.push(element("path", {
        class: "mg-sub-arrow", d:`M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`,
        opacity: routeOpacity,pathLength:1,"stroke-dasharray":1,"stroke-dashoffset":1-item.progress,
        "stroke-width":motion.strokeWidth,
      }));
      output.push(element("polygon",{
        class:"mg-sub-arrowhead",
        points:`${endX},${endY} ${baseX+headPx},${baseY+headPy} ${baseX-headPx},${baseY-headPy}`,
        fill:"#f2cc60",opacity:arrowheadOpacity,
      }));
    }
    const width = Math.max(28, item.value.length * 7.44 + 14);
    tokenItems.push({...item,x,y,width,opacity:item.tokenOp});
  }
  for (const item of fanoutTokens(tokenItems)) {
    const token = element("g", {
      class: "mg-sub-token", transform: `translate(${item.x} ${item.y})`, opacity: item.opacity,
    });
    token.appendChild(element("rect", {
      x: -item.width / 2, y: -11, width: item.width, height: 22, rx: 11,
      fill: item.fill, stroke: "#d29922", "stroke-width": 0.8,
    }));
    const text = element("text", {
      x: 0, y: 0, fill: item.textColor ?? roleGlyphColor(item.role),
      "font-size": 12, "font-weight": 400,
    }); text.textContent = item.value;
    token.appendChild(text); output.push(token);
  }
  substitutionsG.replaceChildren(...output);
}

function render(frame) {
  const viewport = frame.viewport;
  viewportG.setAttribute("transform", `translate(${viewport.panX} ${viewport.panY}) scale(${viewport.scale})`);

  if (frame.redex === undefined) {
    haloG.replaceChildren();
  } else {
    const redex = frame.redex;
    const background = playing ? payload.colors.running : payload.colors.canvas;
    haloG.replaceChildren(...redex.shapes.map((shape) => element("polygon", {
      class: "mg-activation-silhouette",
      points: pointsAttr(shape.points),
      transform: `translate(${shape.x} ${shape.y})`,
      fill: haloTint(shape.color, background),
      opacity: (redex.op * activation.opacity).toFixed(3),
      filter: "url(#mg-activation-glow)",
    })));
  }

  const mergeElements = [];
  for (const placement of frame.nodes) {
    if (!placement.merging || placement.op <= 0.02) continue;
    mergeElements.push(element("polygon", {
      points: pointsAttr(placement.points),
      transform: `translate(${placement.x.toFixed(1)} ${placement.y.toFixed(1)})`,
      fill: placement.fill,
      opacity: placement.op.toFixed(3),
    }));
  }
  mergeG.replaceChildren(...mergeElements);

  const edgeElements = [];
  for (const edge of frame.edges) if (edge.colorA !== "") edgeElements.push(...blendEdge(edge));
  edgesG.replaceChildren(...edgeElements);

  const substitutionTargets = new Map();
  for (const item of frame.substitutions || []) {
    substitutionTargets.set(item.targetKey, Math.max(substitutionTargets.get(item.targetKey) || 0, item.targetOp));
  }
  const nodeElements = [];
  for (const placement of frame.nodes) {
    const group = element("g", {
      class: `mg-node mg-${placement.role}`,
      transform: `translate(${placement.x} ${placement.y})`,
      opacity: placement.op,
    });
    const bounds = shapeBounds(placement.points);
    if (!placement.merging) {
      const glow = substitutionTargets.get(placement.key) || 0;
      group.appendChild(element("polygon", {
        class: "mg-node-shape",
        points: pointsAttr(placement.points),
        fill: placement.fill,
        "fill-opacity": placement.fillOp.toFixed(3),
        stroke: lerpColor(placement.border, "#f2cc60", glow),
        "stroke-opacity": lerp(placement.borderOp, 1, glow).toFixed(3),
        "stroke-width": lerp(1.6, motion.targetStrokeWidth, glow).toFixed(3),
      }));
    }
    for (const textSpec of placement.texts) {
      const text = element("text", { x: 0, y: 0, fill: textSpec.color, opacity: textSpec.op,
        "font-size": placement.role === "join" ? 9 : 12 });
      text.textContent = textSpec.text;
      group.appendChild(text);
    }
    if (placement.label && placement.labelOp > 0.02) {
      const label = element("text", {
        class: "mg-answer-label", x: 0, y: bounds.maxY + 14, opacity: placement.labelOp,
      });
      label.textContent = placement.label;
      group.appendChild(label);
    }
    nodeElements.push(group);
  }
  nodesG.replaceChildren(...nodeElements);
  renderSubstitutions(frame.substitutions || []);
}

const frames = payload.frames.map(prepareFrame);
let index = 0;
let playing = false;
let animationId = 0;
let holdId = 0;

function eventText(event) {
  if (typeof event.label === "string") return event.label;
  if (event.kind === "exit") return `exit depth ${event.depth}: ${event.term} = ${event.answer}`;
  return `call depth ${event.depth}: ${event.term}`;
}

function updateControls() {
  status.textContent = `${index + 1}/${frames.length}  ${eventText(payload.events[index])}`;
  prevButton.disabled = index === 0;
  nextButton.disabled = index === frames.length - 1;
  playButton.textContent = playing ? "Pause" : index === frames.length - 1 ? "Replay" : "Play";
  canvas.setAttribute("fill", playing ? payload.colors.running : payload.colors.canvas);
  svg.style.background = playing ? payload.colors.running : payload.colors.canvas;
}

function cancelMotion() {
  if (animationId !== 0) cancelAnimationFrame(animationId);
  if (holdId !== 0) clearTimeout(holdId);
  animationId = 0;
  holdId = 0;
}

function settle(targetIndex) {
  index = targetIndex;
  render(interpolateTrace(frames[index], frames[index], 1));
  updateControls();
}

function animateTo(targetIndex, complete) {
  cancelMotion();
  const from = frames[index];
  const to = frames[targetIndex];
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) {
    settle(targetIndex);
    complete();
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / payload.duration);
    render(interpolateTrace(from, to, ease(progress)));
    if (progress < 1) {
      animationId = requestAnimationFrame(step);
    } else {
      animationId = 0;
      settle(targetIndex);
      complete();
    }
  };
  animationId = requestAnimationFrame(step);
}

function advancePlayback() {
  if (!playing) return;
  if (index >= frames.length - 1) {
    if (payload.loop && frames.length > 1) {
      holdId = window.setTimeout(() => {
        holdId = 0;
        if (!playing) return;
        settle(0);
        advancePlayback();
      }, payload.loopHold);
    } else {
      playing = false;
      updateControls();
    }
    return;
  }
  animateTo(index + 1, () => {
    if (!playing) return;
    holdId = window.setTimeout(advancePlayback, 180);
  });
}

function togglePlayback() {
  if (playing) {
    playing = false;
    cancelMotion();
    settle(index);
    return;
  }
  if (index === frames.length - 1) settle(0);
  playing = true;
  updateControls();
  advancePlayback();
}

function previousFrame() {
  playing = false;
  animateTo(Math.max(0, index - 1), updateControls);
}
function nextFrame() {
  playing = false;
  animateTo(Math.min(frames.length - 1, index + 1), updateControls);
}
function pausePlayback() {
  if (!playing) return;
  playing = false;
  cancelMotion();
  settle(index);
}
function returnToStart() {
  playing = false;
  if (index === 0) {
    cancelMotion();
    settle(0);
    return Promise.resolve();
  }
  return new Promise((resolve) => animateTo(0, resolve));
}
function playbackState() {
  return Object.freeze({ index, total: frames.length, playing, event: payload.events[index] });
}
prevButton.addEventListener("click", previousFrame);
nextButton.addEventListener("click", nextFrame);
playButton.addEventListener("click", togglePlayback);

async function svgPixels(width, height) {
  const clone = svg.cloneNode(true);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const source = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const raster = document.createElement("canvas");
    raster.width = width;
    raster.height = height;
    const context = raster.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("the browser did not provide a 2d canvas context");
    context.fillStyle = payload.colors.canvas;
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return context.getImageData(0, 0, width, height).data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const gifRasterReady = new Promise((resolve) => window.setTimeout(resolve, 180));
let cachedGifBlob = null;
let gifEncoding = null;

async function encodeGif(options = {}) {
  await gifRasterReady;
  const previousIndex = index;
  let failure = null;
  let completedBlob;
  playing = false;
  cancelMotion();
  settle(previousIndex);
  exportButton.disabled = true;
  status.textContent = "Rendering GIF frames";
  try {
    if (document.fonts !== undefined) await document.fonts.ready;
    const encoder = globalThis.PETTAGRAPHER_GIFENC;
    if (encoder === undefined) throw new Error("the inline gifenc encoder did not load");
    const width = options.width ?? payload.gif.width;
    const height = options.height ?? payload.gif.height;
    const stepMs = options.stepMs ?? payload.gif.stepMs;
    const holdMs = options.holdMs ?? payload.gif.holdMs;
    const maxFrames = options.maxFrames ?? payload.gif.maxFrames;
    const morphMs = options.morphMs ?? payload.duration;
    const explicitFrames = options.framesPerStep ?? payload.gif.framesPerStep;
    const transitions = Math.max(1, frames.length - 1);
    if (frames.length > maxFrames) {
      throw new Error(`maxFrames=${maxFrames} cannot retain ${frames.length} semantic states`);
    }
    const wanted = explicitFrames ?? Math.max(1, Math.round(morphMs / stepMs));
    const perStep = Math.max(1, Math.min(
      wanted,
      Math.floor((maxFrames - 1) / transitions),
    ));
    const transitionMs = morphMs / Math.max(1, perStep - 1);
    const visitFrames = async (visit) => {
      await visit(interpolateTrace(frames[0], frames[0], 1), holdMs);
      for (let target = 1; target < frames.length; target++) {
        for (let step = 1; step <= perStep; step++) {
          await visit(
            interpolateTrace(frames[target - 1], frames[target], ease(step / perStep)),
            step === perStep ? holdMs : transitionMs,
          );
        }
      }
    };
    // Prime SVG font and filter caches before collecting deterministic frame pixels.
    await visitFrames(async (frame) => {
      render(frame);
      await svgPixels(width, height);
    });
    const gif = encoder.GIFEncoder();
    const append = async (frame, delay) => {
      render(frame);
      const rgba = await svgPixels(width, height);
      const palette = encoder.quantize(rgba, 128);
      gif.writeFrame(
        encoder.applyPalette(rgba, palette),
        width,
        height,
        { palette, delay, repeat: 0 },
      );
    };
    await visitFrames(append);
    gif.finish();
    completedBlob = new Blob([gif.bytes()], { type: "image/gif" });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    console.error(error);
  } finally {
    exportButton.disabled = false;
    settle(previousIndex);
    if (failure !== null) status.textContent = `GIF export failed: ${failure}`;
  }
  if (failure !== null) throw new Error(failure);
  return completedBlob;
}

function downloadGif(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = "reduction.gif";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderGif(options = {}) {
  if (Object.keys(options).length !== 0) return encodeGif(options);
  if (cachedGifBlob === null) {
    if (gifEncoding === null) gifEncoding = encodeGif();
    try {
      cachedGifBlob = await gifEncoding;
    } finally {
      gifEncoding = null;
    }
  }
  return cachedGifBlob;
}

async function exportGif() {
  const blob = await renderGif();
  downloadGif(blob);
  return blob;
}

exportButton.addEventListener("click", () => { void exportGif().catch(() => {}); });
globalThis.pettagrapherReduction = Object.freeze({
  renderGif, exportGif, togglePlayback, pausePlayback, previousFrame, nextFrame,
  returnToStart, playbackState,
});
settle(0);
if (payload.autoplay) window.setTimeout(togglePlayback, 120);
"""
_TRACE_SCRIPT = _TRACE_SCRIPT.replace(
    "__PETTAGRAPHER_OKLAB_INTERPOLATION__", _OKLAB_INTERPOLATION_SCRIPT
)


def _safe_json(value: Any) -> str:
    serialized = json.dumps(value, ensure_ascii=True, separators=(",", ":"))
    return (
        serialized.replace("&", "\\u0026")
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
    )


def _boolean(value: Any, name: str) -> bool:
    if not isinstance(value, bool):
        raise TypeError(f"{name} must be bool, got {type(value).__name__}")
    return value


@dataclass(frozen=True)
class TraceEvent:
    """One reduction step: depth is the nesting level, kind is call or exit,
    term is what reduced, and answer carries an exit's result and stays None
    on a call.

    The four fields ARE the contract, which is why trace_payload reads them
    with getattr rather than checking a type. This record is what a caller
    synthesising legacy call/exit events builds; semantic PeTTa playback uses
    :class:`Reduction` instead.
    """

    depth: int
    kind: str
    term: Atom
    answer: Atom | None = None


def trace_payload(
    raw_events: Any,
    *,
    autoplay: bool | None = None,
    loop: bool | None = None,
    synthetic_boundary: bool = False,
    settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
) -> dict[str, Any]:
    """Validate trace events and return the deterministic player payload."""
    settings = override_settings(
        require_grapher_settings(settings),
        autoplay=autoplay,
        loop=loop,
    )
    synthetic_boundary = _boolean(synthetic_boundary, "synthetic_boundary")
    try:
        events = list(raw_events)
    except TypeError as error:
        raise TypeError("trace events must be an iterable of TraceEvent records") from error
    if not events:
        raise ValueError("trace events must contain at least one call or exit event")

    event_records: list[dict[str, Any]] = []
    frames: list[dict[str, Any]] = []
    for index, event in enumerate(events):
        depth = getattr(event, "depth", None)
        kind = getattr(event, "kind", None)
        term = getattr(event, "term", None)
        answer = getattr(event, "answer", None)
        if isinstance(depth, bool) or not isinstance(depth, int) or depth < 0:
            raise ValueError(f"trace event {index} depth must be a non-negative int")
        if kind not in ("call", "exit"):
            raise ValueError(f"trace event {index} kind must be 'call' or 'exit', got {kind!r}")
        if not isinstance(term, Atom):
            raise TypeError(f"trace event {index} term must be a metta Atom")
        if kind == "call" and answer is not None:
            raise ValueError(f"trace event {index} call must not carry an answer")
        if kind == "exit" and not isinstance(answer, Atom):
            raise TypeError(f"trace event {index} exit answer must be a metta Atom")
        stable_term = canonical_atom(term)
        stable_answer = canonical_atom(answer) if answer is not None else None
        shown = stable_answer if kind == "exit" else stable_term
        event_records.append(
            {
                "depth": depth,
                "kind": kind,
                "term": str(stable_term),
                "answer": str(stable_answer) if stable_answer is not None else None,
                "label": (
                    f"answer {stable_answer}"
                    if stable_answer is not None
                    else f"evaluate {stable_term}"
                ),
            }
        )
        frames.append(trace_frame(shown, answer=kind == "exit", active=kind == "call"))

    return _player_payload(
        event_records,
        frames,
        [[event["answer"] or event["term"]] for event in event_records],
        settings=settings,
        synthetic_boundary=synthetic_boundary,
    )


def _player_payload(
    events: list[dict[str, Any]],
    frames: list[dict[str, Any]],
    frontiers: list[list[str]],
    *,
    settings: GrapherSettings,
    synthetic_boundary: bool,
) -> dict[str, Any]:
    output_width = round(settings.width * settings.scale)
    return {
        "events": events,
        "frames": frames,
        "frontiers": frontiers,
        "duration": settings.morph_ms,
        "autoplay": settings.autoplay,
        "loop": settings.loop,
        "syntheticBoundary": synthetic_boundary,
        "loopHold": settings.hold_ms,
        "substitutionMotion": settings.substitution_motion.to_json(),
        "activationGlow": settings.activation_glow.to_json(),
        "settings": settings.to_json(),
        "roleStyles": role_style_records(),
        "gif": {
            "width": output_width,
            "height": round(output_width * 0.55),
            "stepMs": settings.step_ms,
            "holdMs": settings.hold_ms,
            "maxFrames": settings.max_frames,
            "framesPerStep": settings.frames_per_step,
        },
        "colors": {
            "canvas": CANVAS_BG,
            "running": RUNNING_BG,
            "answer": ANSWER_COLOR,
        },
    }


def reduction_payload(
    reduction: Reduction,
    *,
    autoplay: bool | None = None,
    loop: bool | None = None,
    settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
) -> dict[str, Any]:
    """Encode completed-evaluation reduction frontiers for the shared player."""
    if not isinstance(reduction, Reduction):
        raise TypeError(
            f"reduction must be a Reduction, got {type(reduction).__name__}"
        )
    settings = override_settings(
        require_grapher_settings(settings),
        autoplay=autoplay,
        loop=loop,
    )
    frontiers = [
        [str(canonical_atom(atom)) for atom in frame.frontier]
        for frame in reduction.frames
    ]
    events = [
        {
            "kind": frame.kind,
            "label": frame.label,
            "terms": frontier,
            "answer": frontier if frame.kind == "answer" else None,
            "substitutions": substitution_records(frame.binding_sets),
        }
        for frame, frontier in zip(reduction.frames, frontiers, strict=True)
    ]
    frames = reduction_graph_frames(reduction, settings.substitution_motion)
    return _player_payload(
        events,
        frames,
        frontiers,
        settings=settings,
        synthetic_boundary=reduction.boundary_only,
    )


def reduction_graph_frames(
    reduction: Reduction,
    motion: SubstitutionMotion,
) -> list[dict[str, Any]]:
    """Build graph frames with value origins and variable-hole destinations."""
    frames: list[dict[str, Any]] = []
    for semantic_frame in reduction.frames:
        frame = trace_frame(
            tuple(canonical_atom(atom) for atom in semantic_frame.frontier),
            answer=semantic_frame.kind == "answer",
            active=semantic_frame.kind not in ("query", "answer"),
        )
        if semantic_frame.kind in ("join-wait", "join-pass"):
            frame = graph_join_phase(frame, semantic_frame.kind)
        elif frames and reduction.frames[len(frames) - 1].kind == "join-pass":
            frame["viewport"] = dict(frames[-1]["viewport"])
        frames.append(frame)
    prior_frames: list[list[dict[str, Any]]] = []
    for index, (semantic_frame, frame) in enumerate(
        zip(reduction.frames, frames, strict=True)
    ):
        target_fills: dict[str, str] = {}
        for node in frame["nodes"]:
            for future in frames[index + 1 :]:
                destination = next(
                    (
                        candidate
                        for candidate in future["nodes"]
                        if candidate["key"] == node["key"]
                        and candidate["text"] != node["text"]
                    ),
                    None,
                )
                if destination is not None:
                    target_fills[node["key"]] = destination["fill"]
                    break
        frame["substitutions"] = list(
            geometry_records(
                semantic_frame.binding_sets,
                frame["nodes"],
                prior_frames,
                fallback_x=400,
                fallback_y=40,
                motion=motion,
                target_fills=target_fills,
                target_viewport=frame["viewport"],
            )
        )
        viewport = frame["viewport"]
        prior_frames.append(
            [
                {
                    **node,
                    "screenX": viewport["panX"] + viewport["scale"] * node["x"],
                    "screenY": viewport["panY"] + viewport["scale"] * node["y"],
                }
                for node in frame["nodes"]
            ]
        )
    for index, frame in enumerate(frames):
        if index > 0 and frame["substitutions"]:
            frames[index - 1].setdefault("substitutionSources", []).extend(
                frame["substitutions"]
            )
    return frames


_TRACE_PAYLOAD_MARKER = "__PETTAGRAPHER_TRACE_PAYLOAD__"


def reduction_template(
    title: str = "reduction",
    *,
    autoplay: bool = True,
    loop: bool = False,
) -> str:
    """Return a player with a JSON marker for standalone use or an editor worker."""
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    _boolean(autoplay, "autoplay")
    _boolean(loop, "loop")
    escaped_title = html.escape(title)
    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<link rel="icon" href="data:,">
<title>{escaped_title}</title>
<style>{_TRACE_STYLE}</style>
</head>
<body>
<h1>{escaped_title}</h1>
<main class="mg-stage">
<svg id="mg-trace" class="mg-trace-svg" xmlns="http://www.w3.org/2000/svg"
     width="800" height="440" viewBox="0 0 800 440" role="img"
     aria-label="PeTTa reduction trace">
  <style>{_TRACE_STYLE}</style>
  <defs>
    <filter id="mg-goo" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blurred"/>
      <feColorMatrix in="blurred" type="matrix"
        values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -8" result="goo"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2"
        seed="7" result="noise"/>
      <feDisplacementMap in="goo" in2="noise" scale="14"
        xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="mg-activation-glow" x="-50%" y="-50%" width="200%" height="200%"
            color-interpolation-filters="sRGB">
      <feMorphology id="mg-activation-expand" in="SourceGraphic" operator="dilate"
                    radius="0" result="expanded"/>
      <feGaussianBlur id="mg-activation-blur" in="expanded" stdDeviation="0"/>
    </filter>
  </defs>
  <rect id="mg-canvas" x="0" y="0" width="800" height="440" fill="{CANVAS_BG}"/>
  <g id="mg-viewport">
    <g id="mg-halo"></g>
    <g id="mg-edges"></g>
    <g id="mg-merge" filter="url(#mg-goo)"></g>
    <g id="mg-nodes"></g>
    <g id="mg-substitutions"></g>
  </g>
</svg>
<div class="mg-controls">
  <button id="mg-prev" type="button">Prev</button>
  <button id="mg-play" type="button">Play</button>
  <button id="mg-next" type="button">Next</button>
  <button id="mg-export" type="button">Export GIF</button>
  <output id="mg-status" class="mg-status" aria-live="polite"></output>
</div>
</main>
<script id="mg-trace-data" type="application/json">{_TRACE_PAYLOAD_MARKER}</script>
<script>{GIFENC_JS}
{_TRACE_SCRIPT}</script>
</body>
</html>
"""


def reduction_document(payload: dict[str, Any], title: str = "reduction") -> str:
    """Put one validated trace payload into a self-contained player page."""
    template = reduction_template(title)
    return template.replace(_TRACE_PAYLOAD_MARKER, _safe_json(payload), 1)


def reduction_page(
    m: Any,
    source: Atom | str,
    title: str = "reduction",
    *,
    autoplay: bool | None = None,
    loop: bool | None = None,
    max_steps: int | None = None,
    show_pruned: bool | None = None,
    max_events: int | None = None,
    width: int | None = None,
    scale: float | None = None,
    frames_per_step: int | None = None,
    max_frames: int | None = None,
    hold_ms: float | None = None,
    step_ms: float | None = None,
    morph_ms: float | None = None,
    substitution_motion: SubstitutionMotion | None = None,
    activation_glow: ActivationGlow | None = None,
    settings_space: str = DEFAULT_SETTINGS_SPACE,
) -> str:
    """Run one query to completion, analyse it, and animate the explanation."""
    if not isinstance(source, (Atom, str)):
        raise TypeError(f"source must be Atom or str, got {type(source).__name__}")
    if isinstance(source, str) and not source.strip():
        raise ValueError("source must contain an executable MeTTa query")
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    if autoplay is not None:
        _boolean(autoplay, "autoplay")
    if loop is not None:
        _boolean(loop, "loop")
    if activation_glow is not None:
        require_activation_glow(activation_glow)
    if not isinstance(m, Space):
        raise TypeError(f"m must be a metta Space, got {type(m).__name__}")
    def resolved_settings(context: Space) -> GrapherSettings:
        return override_settings(
            settings_from_space(context, settings_space),
            autoplay=autoplay,
            loop=loop,
            max_steps=max_steps,
            show_pruned=show_pruned,
            max_events=max_events,
            width=width,
            scale=scale,
            frames_per_step=frames_per_step,
            max_frames=max_frames,
            hold_ms=hold_ms,
            step_ms=step_ms,
            morph_ms=morph_ms,
            substitution_motion=substitution_motion,
            activation_glow=activation_glow,
        )

    if isinstance(source, Atom):
        settings = resolved_settings(m)
        reduction = reduction_trace(
            m,
            source,
            max_steps=settings.max_steps,
            show_pruned=settings.show_pruned,
            max_events=settings.max_events,
        )
    else:
        with m.copy() as scratch:
            query = prepare_source_query(scratch, source)
            settings = resolved_settings(scratch)
            reduction = reduction_trace(
                scratch,
                query,
                max_steps=settings.max_steps,
                show_pruned=settings.show_pruned,
                max_events=settings.max_events,
            )
    payload = reduction_payload(reduction, settings=settings)
    return reduction_document(payload, title)
