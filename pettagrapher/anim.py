"""Purpose: animate completed PeTTa evaluations as semantic frontiers using
MeTTaLingo's shape, motion, ring, and coalescence vocabulary.
Guarantees: reduction_page completes ``Space.eval`` before deriving frames;
rule silhouettes, substitution transfers, and branches come from the shared
reduction model.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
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

from .canonical import canonical_atom
from .color import ANSWER_COLOR, CANVAS_BG, RUNNING_BG
from .gif import GIFENC_JS
from .graph import trace_frame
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
.mg-var-link {{ stroke: #ffa657; stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.45; }}
.mg-node text {{ font-size: 12px; text-anchor: middle; dominant-baseline: central; }}
.mg-node-shape {{ vector-effect: non-scaling-stroke; }}
.mg-active-ring {{ fill: none; stroke: #38bdf8; stroke-width: 2.5; }}
.mg-control-ring {{ fill: none; stroke: #f2cc60; stroke-width: 2.5; }}
.mg-answer-label {{ font-size: 11px; fill: #f87171; text-anchor: middle;
  dominant-baseline: central; }}
.mg-sub-arrow {{ fill: none; stroke: #f2cc60;
  stroke-linecap: round; }}
.mg-sub-token text, .mg-sub-source text {{ fill: #0d1117; font-size: 12px; font-weight: 650;
  text-anchor: middle; dominant-baseline: central; }}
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
  if (role === "operator" || role === "control") {
    return [[0, -halfHeight], [halfWidth, 0], [0, halfHeight], [-halfWidth, 0]];
  }
  if (role === "parallel") {
    return [[-halfWidth+6,-halfHeight],[halfWidth-6,-halfHeight],[halfWidth,0],
      [halfWidth-6,halfHeight],[-halfWidth+6,halfHeight],[-halfWidth,0]];
  }
  if (role === "async") return roundedRect(halfWidth, halfHeight, halfHeight);
  if (role === "variable") return ellipse(halfWidth, halfHeight);
  if (role === "number" || role === "string") return roundedRect(halfWidth, halfHeight, halfHeight);
  if (role === "boolean") return roundedRect(halfWidth, halfHeight, 3);
  if (role === "list") {
    return [
      [-halfWidth + 7, -halfHeight], [halfWidth - 7, -halfHeight], [halfWidth, 0],
      [halfWidth - 7, halfHeight], [-halfWidth + 7, halfHeight], [-halfWidth, 0],
    ];
  }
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

const pointsAttr = (points) => points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

function pointsRadius(points) {
  let radius = 0;
  for (const [x, y] of points) radius = Math.max(radius, Math.hypot(x, y));
  return radius;
}

function prepareFrame(frame) {
  return {
    ...frame,
    substitutions: Array.isArray(frame.substitutions) ? frame.substitutions : [],
    slots: frame.nodes.map((node) => {
      const points = shapePoints(node, SHAPE_N);
      return { ...node, points, radius: pointsRadius(points) };
    }),
  };
}

function interpolateSubstitutions(first, second, amount) {
  const source = second.length > 0 ? second : first;
  if (source.length === 0) return [];
  const progress = second.length > 0 ? amount : 1;
  const opacity = second.length > 0
    ? Math.min(1, amount / motion.enterFraction)
    : Math.max(0, 1 - amount / motion.exitFraction);
  if (opacity <= 0.02) return [];
  return source.map((item) => ({ ...item, progress, op: opacity }));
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
    texts: [{ text: slot.text, color: slot.textColor, op: 1 }],
    active: slot.active,
    control: slot.control,
    label: slot.label,
    labelOp: opacity,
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
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const slot of from.slots) {
    if (slot.key !== root.key && !slot.key.startsWith(prefix)) continue;
    minX = Math.min(minX, slot.x - slot.radius);
    maxX = Math.max(maxX, slot.x + slot.radius);
    minY = Math.min(minY, slot.y - slot.radius);
    maxY = Math.max(maxY, slot.y + slot.radius);
  }
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    rx: (maxX - minX) / 2 + 8,
    ry: (maxY - minY) / 2 + 8,
    op: opacity,
    color: root.fill,
  };
}

function interpolateTrace(from, to, t) {
  const fromByKey = new Map(from.slots.map((slot) => [slot.key, slot]));
  const toByKey = new Map(to.slots.map((slot) => [slot.key, slot]));
  const used = new Set();
  const matches = new Map();
  for (const slot of to.slots) {
    const previous = fromByKey.get(slot.key);
    if (previous !== undefined && !(previous.leaf && !slot.leaf)) {
      matches.set(slot.key, previous);
      used.add(previous);
    }
  }
  const byTo = new Map();
  const byFrom = new Map();
  const nodes = [];
  for (const slot of to.slots) {
    const previous = matches.get(slot.key);
    const placement = previous !== undefined
      ? morphPlacement(previous, slot, t)
      : singlePlacement(slot, t);
    byTo.set(slot.key, placement);
    if (previous !== undefined) byFrom.set(previous.key, placement);
    nodes.push(placement);
  }
  for (const slot of from.slots) {
    if (used.has(slot)) continue;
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
    viewport: {
      panX: lerp(from.viewport.panX, to.viewport.panX, t),
      panY: lerp(from.viewport.panY, to.viewport.panY, t),
      scale: lerp(from.viewport.scale, to.viewport.scale, t),
    },
    substitutions: interpolateSubstitutions(from.substitutions, to.substitutions, t),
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

function renderSubstitutions(substitutions) {
  const output = [];
  const sourceKeys=new Set();
  for(const item of substitutions){
    const sourceKey=`${item.originX}:${item.originY}:${item.value}`;
    if(sourceKeys.has(sourceKey))continue;sourceKeys.add(sourceKey);
    const width=Math.max(28,item.originWidth||28);
    const source=element("g",{class:"mg-sub-source",transform:`translate(${item.originX} ${item.originY})`,opacity:item.op*motion.sourceOpacity});
    source.appendChild(element("rect",{x:-width/2,y:-11,width,height:22,rx:11,fill:item.fill,stroke:"#d29922","stroke-width":0.8}));
    const label=element("text",{x:0,y:0});label.textContent=item.value;source.appendChild(label);output.push(source);
  }
  for (const item of substitutions) {
    const dx=item.targetX-item.originX,dy=item.targetY-item.originY;
    const distance=Math.max(1,Math.hypot(dx,dy)),px=-dy/distance,py=dx/distance;
    const overlapLimit=Math.max((item.originWidth||28)/2,11)+Math.max((item.targetWidth||26)/2,11)+motion.overlapPadding;
    if(distance<=overlapLimit)continue;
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
    const startX=item.originX+startUx*sourceRadius,startY=item.originY+startUy*sourceRadius;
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
    const path = element("path", {
      class: "mg-sub-arrow", d:`M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`,
      opacity: routeOpacity,pathLength:1,"stroke-dasharray":1,"stroke-dashoffset":1-item.progress,
      "stroke-width":motion.strokeWidth,
    });
    const arrowhead=element("polygon",{
      class:"mg-sub-arrowhead",
      points:`${endX},${endY} ${baseX+headPx},${baseY+headPy} ${baseX-headPx},${baseY-headPy}`,
      fill:"#f2cc60",opacity:arrowheadOpacity,
    });
    const width = Math.max(28, item.value.length * 7.44 + 14);
    const token = element("g", {
      class: "mg-sub-token", transform: `translate(${x} ${y})`, opacity: item.op,
    });
    token.appendChild(element("rect", {
      x: -width / 2, y: -11, width, height: 22, rx: 11,
      fill: item.fill, stroke: "#d29922", "stroke-width": 0.8,
    }));
    const text = element("text", { x: 0, y: 0 }); text.textContent = item.value;
    token.appendChild(text); output.push(path,arrowhead,token);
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
    const haloColor = haloTint(
      redex.color,
      playing ? payload.colors.running : payload.colors.canvas,
    );
    const gradient = element("radialGradient", { id: "mg-halo-gradient" });
    gradient.append(
      element("stop", { offset: "0%", "stop-color": haloColor, "stop-opacity": "0.5" }),
      element("stop", { offset: "55%", "stop-color": haloColor, "stop-opacity": "0.2" }),
      element("stop", { offset: "100%", "stop-color": haloColor, "stop-opacity": "0" }),
    );
    haloG.replaceChildren(
      gradient,
      element("ellipse", {
        cx: redex.x.toFixed(2), cy: redex.y.toFixed(2),
        rx: redex.rx.toFixed(2), ry: redex.ry.toFixed(2),
        fill: "url(#mg-halo-gradient)", opacity: redex.op.toFixed(3),
      }),
    );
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
  for (const edge of frame.edges) {
    if (edge.colorA === "") {
      edgeElements.push(element("line", {
        class: "mg-var-link", x1: edge.x1, y1: edge.y1,
        x2: edge.x2, y2: edge.y2, opacity: edge.op,
      }));
    } else {
      edgeElements.push(...blendEdge(edge));
    }
  }
  edgesG.replaceChildren(...edgeElements);

  const substitutionTargets = new Set((frame.substitutions || []).map((item) => item.targetKey));
  const nodeElements = [];
  for (const placement of frame.nodes) {
    const group = element("g", {
      class: "mg-node",
      transform: `translate(${placement.x} ${placement.y})`,
      opacity: placement.op,
    });
    const bounds = shapeBounds(placement.points);
    if ((placement.control || placement.active) && substitutionTargets.size === 0) {
      group.appendChild(element("rect", {
        class: placement.active ? "mg-active-ring" : "mg-control-ring",
        x: bounds.minX - 5,
        y: bounds.minY - 5,
        width: bounds.maxX - bounds.minX + 10,
        height: bounds.maxY - bounds.minY + 10,
        rx: 9,
      }));
    }
    if (!placement.merging) {
      const targeted = substitutionTargets.has(placement.key);
      group.appendChild(element("polygon", {
        class: "mg-node-shape",
        points: pointsAttr(placement.points),
        fill: placement.fill,
        "fill-opacity": placement.fillOp.toFixed(3),
        stroke: targeted ? "#f2cc60" : placement.fill,
        "stroke-opacity": targeted ? 1 : (1 - placement.fillOp * 0.7).toFixed(3),
        "stroke-width": targeted ? motion.targetStrokeWidth : 1.6,
      }));
    }
    for (const textSpec of placement.texts) {
      const text = element("text", { x: 0, y: 0, fill: textSpec.color, opacity: textSpec.op });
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
        "settings": settings.to_json(),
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
    prior_nodes: list[dict[str, Any]] = []
    for semantic_frame in reduction.frames:
        frame = trace_frame(
            tuple(canonical_atom(atom) for atom in semantic_frame.frontier),
            answer=semantic_frame.kind == "answer",
            active=semantic_frame.kind not in ("query", "answer"),
        )
        frame["substitutions"] = list(
            geometry_records(
                semantic_frame.binding_sets,
                frame["nodes"],
                prior_nodes,
                fallback_x=400,
                fallback_y=40,
                motion=motion,
            )
        )
        frames.append(frame)
        prior_nodes.extend(frame["nodes"])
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
