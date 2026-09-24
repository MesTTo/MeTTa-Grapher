"""Purpose: animate completed PeTTa evaluations as semantic frontiers using
MeTTaLingo's shape, motion, ring, and coalescence vocabulary, and decide the
placement both lanes and both renderers draw.
Guarantees: reduction_page completes ``Space.eval`` before deriving frames;
rule silhouettes, substitution transfers, and branches come from the shared
reduction model. `program_regions` is the ONE place either lane asks which box
a form belongs in, so the two cannot answer differently.
A drawn frame is the WHOLE program: the calls hold the middle
in source order and each keeps a slot as wide as the widest it ever is, the
data and definitions are lifted into the margin and sunk toward the canvas, and
a settled answer comes off the line into the answer belt, which shows what fits
the viewport and counts what scrolled off. What a call WRITES to a space is on
screen in the frame that answers, because by then it has written it, while an
equation the ENGINE minted for itself is not: a specialization is real content
of the space and is not something the program says. The equation a call is matching gets
a cell of its own beside that call, named for the reduction path it belongs to,
and `binding_groups` names the two cells each match's values move between so
neither lane has to work it out from a position.
Decides: a call still waiting brightens as its turn approaches, and a parallel
call splits the belt the way its fan splits, in observed completion order,
because PeTTa's public trace carries no branch identity.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=804bb865a9f8b0d611ccb2f636606966a019d2e9]
[tested: tests/test_graph_parity.py, test/rewrite-containment.test.ts; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import html
import json
import statistics
from collections.abc import Callable, Collection, Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Any

from metta import Atom, Expression, Space
from metta.errors import MettaError

from .activation import ActivationGlow, require_activation_glow
from .analysis import ANALYSIS_SPACE, generated as engine_generated
from .align import Tree, descendants, numbering, pair, transplant
from .blocks import Staging, box_marks, stage_program, union
from .canonical import atom_key, canonical_atom
from .color import (
    ANSWER_COLOR,
    CANVAS_BG,
    RUNNING_BG,
    TRAY_BORDER,
    lerp_color,
    region_style_records,
    role_style_records,
)
from .gif import GIFENC_JS
from .graph import trace_frame
from .frames import fit_regions
from .field import (
    beside,
    CAMERA_RELEASE,
    MAX_ZOOM,
    released,
    REGION_LABEL,
    REGION_PAD,
    STAGE_HEIGHT,
    STAGE_WIDTH,
    Arrangement,
    Form,
    Region,
    Step,
    arrange,
)
from .layout import CHAR_W, MIN_W, NODE_H, PAD_X, shorten
from .reduction import (
    Collected,
    DEFAULT_MAX_EVENTS,
    Reduction,
    ReductionFrame,
    _machine_variables,
    reduction_trace,
)
from .serialize import (
    TopForm,
    DIRECTIVE_SPACE,
    head_index,
    prepare_source_query,
    program_forms,
    query_indexes,
    store_forms,
    traced_claim,
)
from .settings import (
    DEFAULT_GRAPHER_SETTINGS,
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    override_settings,
    require_grapher_settings,
    settings_from_space,
)
from .substitution import (
    SUBSTITUTION_SCRIPT,
    SubstitutionMotion,
    geometry_records,
    substitution_records,
)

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
/* No font-size here: each node states its own, because a form drawn smaller
   than another needs smaller text too, and a stylesheet rule beats the
   presentation attribute that carries it. */
.mg-node text {{ text-anchor: middle; dominant-baseline: central; }}
.mg-node-shape {{ vector-effect: non-scaling-stroke; }}
.mg-answer-label {{ fill: #f87171; text-anchor: middle;
  dominant-baseline: central; }}
.mg-sub-arrow {{ fill: none; stroke: #f2cc60;
  stroke-linecap: round; }}
.mg-sub-trail {{ fill: none; stroke: #f2cc60;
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
const roleTextColor = (role) =>
  (payload.roleStyles[role] || payload.roleStyles.symbol).text;
document.getElementById("mg-activation-expand").setAttribute("radius", activation.expansion);
document.getElementById("mg-activation-blur").setAttribute("stdDeviation", activation.blur);
const svg = document.getElementById("mg-trace");
const canvas = document.getElementById("mg-canvas");
const viewportG = document.getElementById("mg-viewport");
const regionsG = document.getElementById("mg-regions");
const haloG = document.getElementById("mg-halo");
const edgesG = document.getElementById("mg-edges");
const nodesG = document.getElementById("mg-nodes");
const substitutionsG = document.getElementById("mg-substitutions");
const trayG = document.getElementById("mg-tray");
const status = document.getElementById("mg-status");
const prevButton = document.getElementById("mg-prev");
const nextButton = document.getElementById("mg-next");
const playButton = document.getElementById("mg-play");
const exportButton = document.getElementById("mg-export");
const SHAPE_N = 40;
const CORNER_SEG = 6;

const lerp = (a, b, t) => a + (b - a) * t;
const sampleCurve = (curve, amount) => {
  const bounded = Math.max(0, Math.min(1, amount));
  const position = bounded * (curve.length - 1);
  const left = Math.min(curve.length - 2, Math.floor(position));
  return lerp(curve[left], curve[left + 1], position - left);
};
const progressCurve = payload.settings.animation.progressCurve;
const ease = (amount) => sampleCurve(progressCurve, amount);
// How a form TRAVELS, which is a different law from how the rest of a step is
// timed: it is allowed to go past where it is going and come back, so a form
// arrives with give in it instead of stopping dead. Overshooting an opacity or
// a colour blend would mean nothing, so those keep `ease`.
const settleCurve = payload.settings.animation.settleCurve || progressCurve;
const travelEase = (amount) => sampleCurve(settleCurve, amount);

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

// `scale` sizes the whole shape, not just its width, so a form drawn smaller
// than another is smaller in both directions.
function shapePolygon(role, width, scale) {
  const halfWidth = width / 2;
  const halfHeight = 11 * scale;
  const style = payload.roleStyles[role] || payload.roleStyles.symbol;
  if (style.shape === "diamond") {
    return [[0, -halfHeight], [halfWidth, 0], [0, halfHeight], [-halfWidth, 0]];
  }
  if (style.shape === "hexagon") {
    return [[-halfWidth+6*scale,-halfHeight],[halfWidth-6*scale,-halfHeight],[halfWidth,0],
      [halfWidth-6*scale,halfHeight],[-halfWidth+6*scale,halfHeight],[-halfWidth,0]];
  }
  if (style.shape === "pill") return roundedRect(halfWidth, halfHeight, halfHeight);
  if (style.shape === "ellipse") return ellipse(halfWidth, halfHeight);
  if (style.shape === "rounded-tight") return roundedRect(halfWidth, halfHeight, 3*scale);
  return roundedRect(halfWidth, halfHeight, 5*scale);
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
  const polygon = shapePolygon(node.role, node.width, node.scale === undefined ? 1 : node.scale);
  const points = [];
  for (let index = 0; index < count; index++) {
    points.push(raycast(polygon, 2 * Math.PI * index / count));
  }
  return points;
}

// A travelling token wears the VALUE'S OWN shape. Drawing every token as one
// rounded pill made a `+` leave an operator diamond, cross the picture as a
// pill and land back in a diamond, so the frame after the transfer had nothing
// to say but the shape coming back.
function tokenPoints(role, width, count, scale) {
  const polygon = shapePolygon(role, width, scale === undefined ? 1 : scale);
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

__PETTAGRAPHER_SUBSTITUTION_MOTION__

function outgoingSubstitutionTargets(first, second) {
  if (second.length > 0) return new Map();
  return new Map(first.filter((item) => item.targetKey).map((item) => [item.targetKey, item.variable]));
}

function morphPlacement(from, to, t, travel) {
  const point = arcPoint(from.x, from.y, to.x, to.y, travel);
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
    // The size the label is drawn at. `frames.py` has always interpolated
    // this and the player did not, so a node that MORPHED -- which is most of
    // them once two frames pair up -- drew its outline at the size it had
    // been given and its text at font-size 12 regardless. Every label in a
    // form drawn at 0.71 came out 1.4x too wide for its own box and ran into
    // the label beside it [measured 2026-09-01 in the DOM: `descendants-of`
    // 101.1 units of text in a 78.4 unit shape, colliding by 6.6].
    scale: lerp(from.scale === undefined ? 1 : from.scale,
                to.scale === undefined ? 1 : to.scale, t),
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
    name: to.name ?? to.text,
    state: to.state,
  };
}

function singlePlacement(slot, opacity) {
  return {
    key: slot.key,
    x: slot.x,
    y: slot.y,
    op: opacity,
    points: slot.points,
    scale: slot.scale === undefined ? 1 : slot.scale,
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
    // What a reader cannot see by looking. A label is shortened to fit and a
    // state cell is drawn as its name whatever it holds, so both travel with
    // the node for the hover to say.
    name: slot.name ?? slot.text,
    state: slot.state,
  };
}

function sourceHandoffPlacement(slot, record, amount) {
  const scale = slot.scale === undefined ? 1 : slot.scale;
  const width = scale * Math.max(28, String(record.value).length * 7.44 + 14);
  const targetPoints = tokenPoints(record.role ?? "symbol", width, SHAPE_N, scale);
  return {
    key: slot.key,
    x: slot.x,
    y: slot.y,
    op: 1,
    // `slot`, because this function has no `to`: it morphs ONE node into the
    // transfer token rather than pairing two frames. Naming `to` here threw a
    // ReferenceError every time a binding handed off, which took the whole
    // player down with it and is why the binding arrows stopped appearing.
    scale: scale,
    points: targetPoints.map((target, index) => {
      const source = slot.points[index] || target;
      return [lerp(source[0], target[0], amount), lerp(source[1], target[1], amount)];
    }),
    fill: lerpColor(slot.fill, record.fill, amount),
    fillOp: lerp(slot.hollow ? 0 : 1, 1, amount),
    border: lerpColor(slot.border, "#d29922", amount),
    borderOp: lerp(slot.borderOpacity, 1, amount),
    // The value's own role the whole way, so the border and the text keep the
    // treatment the value has at both ends of the journey.
    role: record.role ?? slot.role,
    texts: [{ text: slot.text, color: lerpColor(slot.textColor,
      record.textColor ?? roleTextColor(record.role), amount), op: 1 }],
    active: false,
    control: slot.control,
    label: "",
    labelOp: 0,
  };
}

// Hierarchy is read along parent links, never off the key. A key is an
// identity that outlives a rewrite, so once a lifted subtree keeps the key it
// had, the key says WHO a node is and the parent says WHERE it sits.
function slotDepth(slot, byKey) {
  let depth = 0;
  let current = slot.parent;
  while (current !== null && current !== undefined && depth <= byKey.size) {
    depth += 1;
    current = byKey.get(current)?.parent;
  }
  return depth;
}

function slotUnder(slot, rootKey, byKey) {
  let current = slot.key;
  let steps = 0;
  while (current !== undefined && current !== null && current !== rootKey && steps <= byKey.size) {
    steps += 1;
    current = byKey.get(current)?.parent;
  }
  return current === rootKey;
}

// A node with nowhere to go, fading where it stands. Only for a node whose
// whole form is leaving: when anything above a node survives the rewrite there
// is a point the node belongs to and absorbPlacement takes it there, so this
// is what is left when the walk up finds nothing.
// How much of a step a node that is LEAVING gets. It used to get all of it,
// fading straight down across the whole transition, and a parent going away hung
// about at half strength while its replacement was already arriving underneath
// it. Leaving inside the first part of the step reads as one thing happening and
// then the next, which is what the step IS: emergePlacement opens over the first
// 0.7, so the two overlap without the outgoing one shadowing the whole beat.
const DEPARTURE = 0.45;

// How present a node that is going still is, at this point in the step.
const leaving = (t) => Math.max(0, 1 - t / DEPARTURE);

function departingPlacement(slot, t) {
  return {
    ...singlePlacement(slot, leaving(t)),
    texts: [{ text: slot.text, color: slot.textColor, op: 1 }],
    active: false,
    control: slot.control,
    label: "",
    labelOp: 0,
  };
}

// How small an absorbing node is by the time it lands. Not zero, because a
// node that reaches nothing is gone a moment before it arrives and the eye
// loses where it went; emergePlacement opens from the same size to match.
const ABSORB_FLOOR = 0.06;

// A node being taken back into the point where it stopped being: the mirror of
// emergePlacement. What the rule adds is produced at the gluing point and opens
// out of it, so what the rule consumes travels back into that same point and
// closes. It shrinks on the way, because a node that only slides under its
// parent at full size reads as passing behind it rather than being absorbed by
// it. `anchor` is the anchor's LIVE placement, so a child follows a parent that
// is itself still moving.
function absorbPlacement(slot, anchor, t, travel) {
  const placement = departingPlacement(slot, t);
  // It arrives exactly as it goes. Travelling on the whole step while fading on
  // part of it left a node sliding on after it could no longer be seen.
  const carried = Math.max(0, Math.min(1, travel / DEPARTURE));
  const close = Math.max(ABSORB_FLOOR, leaving(t));
  placement.x = lerp(slot.x, anchor.x, carried);
  placement.y = lerp(slot.y, anchor.y, carried);
  placement.points = slot.points.map(([x, y]) => [x * close, y * close]);
  return placement;
}

// The other half of a rewrite span. What the rule deletes is consumed at the
// gluing point by collapsePlacement, and what it adds is PRODUCED from that
// same point here: it opens from a dot where the redex stood and grows into
// its own place. Fading a new node up already at its destination reads as a
// cross-fade between two pictures rather than as a replacement, which is what
// a flip is reaching for when it swaps faces, without the moment in the
// middle where a flip shows nothing at all.
function emergePlacement(slot, origin, t, travel) {
  const placement = singlePlacement(slot, Math.min(1, t * 1.4));
  const spread = Math.max(0, Math.min(1, t / 0.7));
  const carried = Math.max(0, Math.min(1, travel / 0.7));
  const grow = Math.max(0.06, spread);
  placement.x = lerp(origin.x, slot.x, carried);
  placement.y = lerp(origin.y, slot.y, carried);
  placement.points = slot.points.map(([x, y]) => [x * grow, y * grow]);
  return placement;
}

function findRedex(from, used, targets, t) {
  const opacity = Math.max(0, 1 - t * 1.7);
  if (opacity <= 0.01) return undefined;
  const byKey = new Map(from.slots.map((slot) => [slot.key, slot]));
  let root;
  let depth = Infinity;
  for (const slot of from.slots) {
    const target = targets.get(slot.key);
    const changed = !used.has(slot) || (target !== undefined && target.text !== slot.text);
    const candidateDepth = slotDepth(slot, byKey);
    if (changed && candidateDepth < depth) {
      depth = candidateDepth;
      root = slot;
    }
  }
  if (root === undefined) return undefined;
  return {
    op: opacity,
    shapes: from.slots.filter((slot) => slotUnder(slot, root.key, byKey))
      .map((slot) => ({ x: slot.x, y: slot.y, points: slot.points, color: slot.fill })),
  };
}

// Which node becomes which, closest pair first. Two top-level forms are
// independent, so a node of one never becomes a node of another however alike
// they look. Within what may pair, the closest pair is taken, then the closest
// of what is left -- the rule this wants rather than a lowest-total assignment,
// because a node should morph into its NEAREST twin instead of being sent
// somewhere else to shorten another node's journey. By CELL, not by the program
// slot: a call and the equation instance beside it share a slot and are two
// separate boxes, and pairing across them flew the instance's body into the
// call's place. Ranked once and walked,
// because rebuilding the whole product on every pass to take one pair out of it
// is cubic in the movable nodes. Its own function because both renderers have to
// agree about it exactly, and tests/test_graph_parity.py runs this against the
// Python.
function rankedPairs(sources, targets) {
  const groups=new Map();
  const group=(slot,side)=>{const key=`${slot.cell}\u0000${slot.text}\u0000${slot.role}`;
    let pair=groups.get(key);if(pair===undefined){pair=[[],[]];groups.set(key,pair);}pair[side].push(slot);};
  for(const slot of sources)group(slot,0);
  for(const slot of targets)group(slot,1);
  const ranked=[];
  for(const [groupSources,groupTargets] of groups.values())
    for(const source of groupSources)for(const target of groupTargets)
      ranked.push([Math.hypot(source.x-target.x,source.y-target.y),source.key,target.key]);
  ranked.sort((left,right)=>left[0]-right[0]||(left[1]<right[1]?-1:left[1]>right[1]?1:0)
    ||(left[2]<right[2]?-1:left[2]>right[2]?1:0));
  const freeSources=new Set(sources.map((slot)=>slot.key));
  const freeTargets=new Set(targets.map((slot)=>slot.key));
  const taken=[];
  for(const [,sourceKey,targetKey] of ranked){
    if(!freeSources.has(sourceKey)||!freeTargets.has(targetKey))continue;
    freeSources.delete(sourceKey);freeTargets.delete(targetKey);
    taken.push([sourceKey,targetKey]);
  }
  return taken;
}

function interpolateTrace(from, to, t, travel) {
  // A settled frame and the GIF exporter have one clock, not two.
  if (travel === undefined) travel = t;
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
  // Only for the transition it hands off IN. A node that handed off in the
  // PREVIOUS transition has done so: the token is away travelling and the node
  // is a node again.
  const available=(previous)=>!used.has(previous)&&sourceHandoffs.get(previous.key)?.value!==previous.text;
  const retain=(slot,previous)=>{matches.set(slot.key,previous);used.add(previous);};
  for (const slot of to.slots) {
    const previous = fromByKey.get(slot.key);
    if(previous!==undefined&&available(previous)&&previous.text===slot.text&&
      previous.role===slot.role&&previous.leaf===slot.leaf)retain(slot,previous);
  }
  const movableTargets=to.slots.filter((slot)=>!matches.has(slot.key)&&!slot.leaf);
  const movableSources=from.slots.filter((slot)=>!slot.leaf&&available(slot));
  const sourceByKey=new Map(movableSources.map((slot)=>[slot.key,slot]));
  const targetByKey=new Map(movableTargets.map((slot)=>[slot.key,slot]));
  for(const [sourceKey,targetKey] of rankedPairs(movableSources,movableTargets))
    retain(targetByKey.get(targetKey),sourceByKey.get(sourceKey));
  for(const slot of to.slots){if(matches.has(slot.key))continue;const previous=fromByKey.get(slot.key);
    if(previous!==undefined&&available(previous)&&!(previous.leaf&&!slot.leaf))retain(slot,previous);
  }
  const children=new Map();
  for(const slot of to.slots){const parent=slot.parent??null;const siblings=children.get(parent)??[];siblings.push(slot);children.set(parent,siblings);}
  const groups=new Map(), queue=[...(children.get(null)??[])];
  for(let i=0;i<queue.length;i++){
    const slot=queue[i], old=matches.get(slot.key), inherited=groups.get(slot.parent??"");
    if(inherited!==undefined)groups.set(slot.key,inherited);
    else if(old?.parent!=null&&fromByKey.has(old.parent)&&!used.has(fromByKey.get(old.parent)))groups.set(slot.key,slot.key);
    for(const child of children.get(slot.key)??[])queue.push(child);
  }
  const afterDeparture=(value)=>Math.max(0,(value-DEPARTURE)/(1-DEPARTURE));
  const phase=(key)=>groups.has(key)?afterDeparture(t):t;
  const promotedTravel=t<=DEPARTURE?0:afterDeparture(t)*travel/t;
  const byTo = new Map();
  const byFrom = new Map();
  const handoffs = outgoingSubstitutionTargets(from.substitutions, to.substitutions);
  const nodes = [];
  for (const slot of to.slots) {
    const previous = matches.get(slot.key);
    // A node handing its value off is the SAME node either side of the beat and
    // is drawn once, as itself turning into the token. Drawn twice -- the
    // handoff at full strength and this arriving copy fading in from nothing --
    // the edges follow the arriving key and fade in with the copy, so the line
    // joining a call to its own argument vanishes for a frame.
    const standing = previous === undefined ? fromByKey.get(slot.key) : undefined;
    const handing = standing === undefined ? undefined : sourceHandoffs.get(standing.key);
    if (handing !== undefined && handing.value === standing.text) {
      const placement = sourceHandoffPlacement(standing, handing, t);
      used.add(standing);
      byTo.set(slot.key, placement);
      byFrom.set(standing.key, placement);
      nodes.push(placement);
      continue;
    }
    const origin = previous === undefined ? fromByKey.get(from.emerges?.[slot.key]) : undefined;
    const placement = previous !== undefined
      ? morphPlacement(previous, slot, phase(slot.key), groups.has(slot.key)?promotedTravel:travel)
      : origin !== undefined
        ? emergePlacement(slot, origin, t, travel)
        : singlePlacement(slot, t);
    const group=groups.get(slot.key);
    if(previous!==undefined&&group!==undefined){
      const root=toByKey.get(group), was=matches.get(group), distance=promotedTravel;
      const {x,y}=arcPoint(was.x,was.y,root.x,root.y,distance);
      placement.x=x+lerp(previous.x-was.x,slot.x-root.x,distance);
      placement.y=y+lerp(previous.y-was.y,slot.y-root.y,distance);
    }
    const obsoleteLabel = handoffs.get(slot.key);
    if (previous !== undefined && previous.text === obsoleteLabel) {
      placement.texts = placement.texts.filter((item) => item.text !== obsoleteLabel);
    }
    // The equation being applied beats once, in the middle of the step and gone
    // by the end of it, so a settled drawing is untouched and the only thing
    // the firing does is happen.
    if (slot.firing === true) {
      const beat = Math.sin(Math.PI * Math.max(0, Math.min(1, t)));
      if (beat > 0) {
        const swell = 1 + 0.12 * beat;
        placement.points = placement.points.map(([x, y]) => [x * swell, y * swell]);
        placement.borderOp = lerp(placement.borderOp, 1, beat);
      }
    }
    byTo.set(slot.key, placement);
    if (previous !== undefined) byFrom.set(previous.key, placement);
    nodes.push(placement);
  }
  // Which node stands where a departing one used to. `emerges` is keyed by the
  // arriving node and valued by the node it was produced from, so reversing it
  // says, for a node that is going, what took its place.
  //
  // A whole subtree can name the same origin, and only one of them can stand
  // where it stood. The ROOT of what replaced it does -- a rewrite glues its
  // replacement in at one place -- so the shallowest arrival wins, by its own
  // path inside its term. Keeping whichever came last instead made the answer
  // depend on the order the map happened to be in, and that order is not
  // preserved [reported 2026-09-06, frames 297 to 304].
  const replacements = new Map();
  const depthOf = (key) => {
    const at = toByKey.get(key)?.at;
    return at === undefined ? Infinity : at.length;
  };
  const shallowest = new Map();
  for (const [arriving, origin] of Object.entries(from.emerges ?? {})) {
    if (byTo.get(arriving) === undefined) continue;
    const standing = shallowest.get(origin);
    if (standing === undefined || depthOf(arriving) < depthOf(standing) ||
      (depthOf(arriving) === depthOf(standing) && arriving < standing)) {
      shallowest.set(origin, arriving);
    }
  }
  for (const [origin, arriving] of shallowest) replacements.set(origin, byTo.get(arriving));
  // The point a departing node belongs to, or undefined if it has none. A
  // rewrite glues its replacement in at ONE place and everything the rewrite
  // consumed belongs to that place, so a node that is leaving looks up its own
  // parent chain for the first node still on screen. The walk starts at the
  // node itself, because a redex root replaced in place is consumed at its own
  // position. Nothing above it surviving means the whole form is being cut off,
  // and then there is no point to travel to.
  const anchorOf = (slot) => {
    let current = slot;
    let steps = 0;
    while (current !== undefined && steps <= fromByKey.size) {
      const replacement = replacements.get(current.key);
      if (replacement !== undefined) {
        const promoted=fromByKey.get(replacement.key);
        if(promoted===undefined||!slotUnder(promoted,current.key,fromByKey))return replacement;
        if(current.parent==null)return singlePlacement(current,1);
      }
      if (used.has(current)) return byFrom.get(current.key);
      const parentKey = current.parent;
      current = parentKey === null || parentKey === undefined ? undefined : fromByKey.get(parentKey);
      steps += 1;
    }
    return undefined;
  };
  for (const slot of from.slots) {
    if (used.has(slot)) continue;
    const sourceHandoff=sourceHandoffs.get(slot.key);
    if(sourceHandoff?.value===slot.text){
      const placement=sourceHandoffPlacement(slot,sourceHandoff,t);byFrom.set(slot.key,placement);nodes.push(placement);continue;
    }
    const target = anchorOf(slot);
    const placement = target === undefined
      ? departingPlacement(slot, t)
      : absorbPlacement(slot, target, t, travel);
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
    pushEdge(edge, byTo.get(edge.a), byTo.get(edge.b), fromKeys.has(edge.key) ? 1 : Math.min(phase(edge.a),phase(edge.b)));
  }
  for (const edge of from.edges) {
    if (!toKeys.has(edge.key)) {
      pushEdge(edge, byFrom.get(edge.a), byFrom.get(edge.b), 1 - t);
    }
  }
  const ownership={...from.containment?.nodes,...to.containment?.nodes};
  const parents={...from.containment?.parents,...to.containment?.parents};
  const bounds=nodes.filter(node=>node.op>.02).map(node=>{
    let left=node.x,top=node.y,right=node.x,bottom=node.y;
    for(const [x,y] of node.points){left=Math.min(left,node.x+x);right=Math.max(right,node.x+x);top=Math.min(top,node.y+y);bottom=Math.max(bottom,node.y+y);}
    return [ownership[node.key],[left,top,right,bottom]];
  });
  const regions=fitRegions(interpolateRegions(from.regions,to.regions,t,travel),parents,bounds);
  const stage=from.stage??to.stage??{width:800,height:440};
  const tray=interpolateTray(from.tray,to.tray,t,travel);
  return {
    // A drawing is a stack, and what is happening belongs on top of it: a node
    // that is leaving is pushed last and was drawn over the call that is
    // reducing. A stable sort, so everything keeps the order it was built in
    // within its own layer.
    nodes: nodes.filter((node) => node.op > 0.02)
      .sort((left, right) => (left.active ? 1 : 0) - (right.active ? 1 : 0)),
    edges,
    viewport:fitViewport(from,to,viewport,regions,stage,tray),
    // One size for the whole run, so it is carried rather than blended. The
    // same field `frames.interpolate` carries in the GIF lane; without it here
    // the player never learned the stage had grown and drew a magnified
    // arrangement into the nominal 800x440 box.
    stage: from.stage ?? to.stage,
    substitutions: interpolateSubstitutions(from.substitutions, to.substitutions, t, motion, true),
    redex: findRedex(from, used, toByKey, t),
    tray,
    regions,
  };
}

function fitViewport(first,second,viewport,regions,stage,tray){
  if(first.fixedViewport||second.fixedViewport||(!first.containment&&!second.containment))return viewport;
  const contains=frame=>(frame.regions??[]).every(r=>(r.opacity??1)<=.02||
    (frame.viewport.panX+r.x*frame.viewport.scale>=-1e-6&&frame.viewport.panY+r.y*frame.viewport.scale>=-1e-6&&
     frame.viewport.panX+(r.x+r.width)*frame.viewport.scale<=stage.width+1e-6&&
     frame.viewport.panY+(r.y+r.height)*frame.viewport.scale<=(frame.tray?.y??stage.height)+1e-6));
  if(!contains(first)||!contains(second))return viewport;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const r of regions){if((r.opacity??1)<=.02)continue;left=Math.min(left,r.x);top=Math.min(top,r.y);right=Math.max(right,r.x+r.width);bottom=Math.max(bottom,r.y+r.height);}
  if(left===Infinity)return viewport;
  const height=tray?.y??stage.height,scale=Math.min(viewport.scale,stage.width/(right-left),height/(bottom-top));
  return{scale,panX:Math.max(-left*scale,Math.min(stage.width-right*scale,viewport.panX)),panY:Math.max(-top*scale,Math.min(height-bottom*scale,viewport.panY))};
}

function fitRegions(regions,parents,contents){
  const boxes=new Map(regions.map(region=>[region.key,{...region}]));
  const include=(key,edges)=>{
    const box=boxes.get(key);if(box===undefined)return;
    const left=Math.min(box.x,edges[0]-__REGION_PAD__),top=Math.min(box.y,edges[1]-__REGION_PAD__-__REGION_LABEL__);
    const right=Math.max(box.x+box.width,edges[2]+__REGION_PAD__),bottom=Math.max(box.y+box.height,edges[3]+__REGION_PAD__);
    Object.assign(box,{x:left,y:top,width:right-left,height:bottom-top});
  };
  for(const [key,edges] of contents)include(key,edges);
  const remaining=new Map([...boxes.keys()].map(key=>[key,0]));
  for(const key of boxes.keys()){const parent=parents[key];if(boxes.has(parent))remaining.set(parent,remaining.get(parent)+1);}
  const ready=[...remaining].filter(([,count])=>count===0).map(([key])=>key);
  for(let i=0;i<ready.length;i++){
    const key=ready[i],parent=parents[key];if(!boxes.has(parent))continue;
    const box=boxes.get(key);if((box.opacity??1)>.02)include(parent,[box.x,box.y,box.x+box.width,box.y+box.height]);
    const count=remaining.get(parent)-1;remaining.set(parent,count);if(count===0)ready.push(parent);
  }
  if(ready.length!==boxes.size)throw new RangeError("cyclic region containment");
  return [...boxes.values()];
}

// The boxes the forms live in: one per atomspace, one per hyperpose call, and
// the collapse rule. A box is keyed by what it IS, so a space that survives a
// recomposition glides to its new size instead of being torn down and rebuilt.
// A box only one side has fades, because a space that a program has just bound
// did not exist a frame ago.
function interpolateRegions(from, to, t, travel) {
  const previous = new Map((from ?? []).map((region) => [region.key, region]));
  const next = new Map((to ?? []).map((region) => [region.key, region]));
  const out = [];
  for (const region of to ?? []) {
    const was = previous.get(region.key);
    if (was === undefined) { out.push({ ...region, op: t }); continue; }
    out.push({
      ...region,
      x: lerp(was.x, region.x, travel),
      y: lerp(was.y, region.y, travel),
      width: lerp(was.width, region.width, travel),
      height: lerp(was.height, region.height, travel),
      op: 1,
    });
  }
  for (const region of from ?? []) {
    if (!next.has(region.key)) out.push({ ...region, op: 1 - t });
  }
  return out;
}

// The answer belt. An item that is new in this frame ARRIVES: it travels from
// where its call last stood on screen down into its slot, which is what makes
// the belt read as a conveyor rather than a list that grew. Everything already
// on the belt slides to its new slot, because the belt scrolls as one belt.
function interpolateTray(from, to, t, travel) {
  if (to === undefined || to === null) return null;
  const settled = t >= 0.999;
  const previous = new Map((from?.items ?? []).map((item) => [item.key, item]));
  const items = to.items.map((item) => {
    const was = previous.get(item.key);
    if (was !== undefined) {
      return { ...item, x: lerp(was.x, item.x, travel), y: lerp(was.y, item.y, travel), op: 1 };
    }
    if (settled || item.originX === undefined) return { ...item, op: settled ? 1 : t };
    // An arriving answer travels from the call it came out of. Where that was
    // is recorded when the frames are built, while a key is still the program
    // slot that names it.
    return {
      ...item,
      x: lerp(item.originX, item.x, travel),
      y: lerp(item.originY, item.y, travel),
      op: Math.min(1, t * 1.6),
    };
  });
  return { ...to, items };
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


// The control point of one already-made hop, and its length. The same
// arithmetic as substitution.trail_arc: bent AGAINST the live route, so the
// two arcs read as one path that changes direction rather than two parallel
// strokes.
function trailArc(hop, toX, toY, bend) {
  const dx=toX-hop.x,dy=toY-hop.y,distance=Math.max(1,Math.hypot(dx,dy));
  return [(hop.x+toX)/2+(dy/distance)*bend,(hop.y+toY)/2-(dx/distance)*bend,distance];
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
    // The hops this value already made, drawn first so the live route lies
    // over them. Each is complete rather than running: it happened in an
    // earlier frame and says where the value came in from. The bend is the
    // OPPOSITE of the live route's, so the pair reads as one path changing
    // direction rather than two parallel strokes.
    const trailOpacity=routeOpacity*motion.trailOpacity;
    for(const hop of item.trail||[]){
      const [hopControlX,hopControlY,hopDistance]=trailArc(hop,item.originX,item.originY,item.bend);
      if(hopDistance<=overlapLimit||trailOpacity<=0.02)continue;
      output.push(element("path",{
        class:"mg-sub-trail",d:`M ${hop.x} ${hop.y} Q ${hopControlX} ${hopControlY} ${item.originX} ${item.originY}`,
        opacity:trailOpacity,"stroke-width":motion.strokeWidth,"stroke-dasharray":"3 2.5",
      }));
      const ghostScale=hop.scale??1;
      const ghostWidth=ghostScale*Math.max(28,String(hop.value).length*7.44+14);
      const ghost=element("g",{class:"mg-sub-token mg-sub-ghost",
        transform:`translate(${hop.x} ${hop.y})`,opacity:item.tokenOp*motion.trailGhostOpacity});
      ghost.appendChild(element("polygon",{
        points:pointsAttr(tokenPoints(hop.role??"symbol",ghostWidth,SHAPE_N,ghostScale)),
        fill:item.fill,stroke:"#d29922","stroke-width":0.8,
      }));
      const ghostText=element("text",{x:0,y:0,fill:item.textColor??roleTextColor(hop.role),
        "font-size":12*ghostScale,"font-weight":400});
      ghostText.textContent=hop.value;ghost.appendChild(ghostText);output.push(ghost);
    }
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
    // Measured unscaled and then scaled as a whole, so the pill, its text and
    // its padding keep the proportions they were designed in. The same
    // arithmetic as substitution.substitution_overlay_svg.
    const scale = item.scale ?? 1;
    const width = scale * Math.max(28, item.value.length * 7.44 + 14);
    tokenItems.push({...item,x,y,width,scale,opacity:item.tokenOp});
  }
  for (const item of fanoutTokens(tokenItems, motion)) {
    const token = element("g", {
      class: "mg-sub-token", transform: `translate(${item.x} ${item.y})`, opacity: item.opacity,
    });
    const tokenScale = item.scale ?? 1;
    if (item.shape) {
      // A compound value travels as the SUBGRAPH it is. Carrying its source
      // text across in a pill and landing as several nodes joined by lines
      // meant the thing that travelled was not the thing that arrived.
      const places = item.shape.nodes;
      for (const [left, right] of item.shape.edges) {
        token.appendChild(element("line", {
          x1: places[left].x * tokenScale, y1: places[left].y * tokenScale,
          x2: places[right].x * tokenScale, y2: places[right].y * tokenScale,
          stroke: "#d29922", "stroke-width": 1, opacity: 0.8,
        }));
      }
      for (const place of places) {
        const one = element("g", {
          transform: `translate(${place.x * tokenScale} ${place.y * tokenScale})`,
        });
        one.appendChild(element("polygon", {
          points: pointsAttr(tokenPoints(place.role, place.w, SHAPE_N, tokenScale)),
          fill: item.fill, stroke: "#d29922", "stroke-width": 0.8,
        }));
        const glyph = element("text", {
          x: 0, y: 0, fill: item.textColor ?? roleTextColor(item.role),
          "font-size": 12 * tokenScale * 0.72, "font-weight": 400,
        }); glyph.textContent = place.text;
        one.appendChild(glyph); token.appendChild(one);
      }
      output.push(token);
      continue;
    }
    token.appendChild(element("polygon", {
      points: pointsAttr(tokenPoints(item.role ?? "symbol", item.width, SHAPE_N, tokenScale)),
      fill: item.fill, stroke: "#d29922", "stroke-width": 0.8,
    }));
    const text = element("text", {
      x: 0, y: 0, fill: item.textColor ?? roleTextColor(item.role),
      "font-size": 12 * tokenScale, "font-weight": 400,
    }); text.textContent = item.value;
    token.appendChild(text); output.push(token);
  }
  substitutionsG.replaceChildren(...output);
}

function renderTray(tray) {
  if (!tray) { trayG.replaceChildren(); return; }
  const parts = [element("rect", {
    class: "mg-tray-well", x: tray.x, y: tray.y, width: tray.width, height: tray.height,
    rx: 9, fill: payload.colors.canvas, stroke: payload.colors.trayBorder, "stroke-width": 1,
    "fill-opacity": 0.86,
  })];
  // One divider per extra lane: a parallel call splits the belt the same
  // number of ways the fan above it splits.
  for (let lane = 1; lane < tray.lanes; lane++) {
    const y = tray.y + 7 + lane * tray.laneHeight;
    parts.push(element("line", {
      class: "mg-tray-lane", x1: tray.x + 7, x2: tray.x + tray.width - 7, y1: y, y2: y,
      stroke: payload.colors.trayBorder, "stroke-width": 1, "stroke-opacity": 0.45,
      "stroke-dasharray": "3 4",
    }));
  }
  const note = tray.note !== undefined ? tray.note
    : (tray.hidden > 0 ? `+${tray.hidden} earlier` : "");
  if (note) {
    const label = element("text", {
      class: "mg-tray-hidden", x: tray.x + 5, y: tray.y - 4,
      fill: payload.colors.trayBorder, "font-size": 9, "text-anchor": "start",
    });
    label.textContent = note;
    parts.push(label);
  }
  for (const item of tray.items) {
    const opacity = item.op === undefined ? 1 : item.op;
    if (opacity <= 0.02) continue;
    const group = element("g", { class: "mg-tray-item", opacity: opacity.toFixed(3) });
    group.appendChild(element("rect", {
      x: item.x - item.width / 2, y: item.y - tray.itemHeight / 2,
      width: item.width, height: tray.itemHeight, rx: tray.itemHeight / 2,
      fill: payload.colors.answer, stroke: payload.colors.answer,
    }));
    const text = element("text", {
      x: item.x, y: item.y, fill: payload.colors.canvas,
      "font-size": tray.fontSize === undefined ? 12 : tray.fontSize,
      "text-anchor": "middle", "dominant-baseline": "central",
    });
    text.textContent = item.text;
    group.appendChild(text);
    parts.push(group);
  }
  trayG.replaceChildren(...parts);
}

function renderRegions(regions) {
  const elements = [];
  for (const region of regions ?? []) {
    if (region.op <= 0.02) continue;
    const style = payload.regionStyles[region.style] || payload.regionStyles.space;
    elements.push(element("rect", {
      x: region.x, y: region.y, width: region.width, height: region.height,
      rx: style.radius, fill: "none", stroke: style.stroke,
      "stroke-width": 1.25, "stroke-dasharray": style.dash,
      "stroke-opacity": (style.opacity * region.op).toFixed(3),
    }));
    if (!region.label) continue;
    const label = element("text", {
      x: region.x + 12, y: region.y + 12, fill: style.label,
      "font-size": 11, "text-anchor": "start",
      opacity: (style.labelOpacity * region.op).toFixed(3),
    });
    label.textContent = region.label;
    elements.push(label);
  }
  regionsG.replaceChildren(...elements);
}

function render(frame) {
  const viewport = frame.viewport;
  // The stage this run was laid out on, which is larger than the nominal one
  // when the drawing had to be magnified to keep a node readable. Set on the
  // SVG rather than folded into the camera so the picture keeps its size and
  // the view is simply a window onto it.
  const stage = frame.stage;
  if (stage !== undefined && stage !== null) {
    const box = `0 0 ${stage.width} ${stage.height}`;
    if (svg.getAttribute("viewBox") !== box) {
      svg.setAttribute("viewBox", box);
      // Only when this page owns the element's size. Embedded in the editor it
      // is sized in percentages by its host, and writing pixels here would take
      // that away and leave the scene at whatever the stage happens to be.
      if (!String(svg.getAttribute("width") ?? "").includes("%")) {
        svg.setAttribute("width", stage.width);
        svg.setAttribute("height", stage.height);
      }
    }
  }
  viewportG.setAttribute("transform", `translate(${viewport.panX} ${viewport.panY}) scale(${viewport.scale})`);
  renderTray(frame.tray === undefined ? null : frame.tray);
  renderRegions(frame.regions);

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
    // What hovering says, and nothing when it says nothing new: a label is
    // shortened to fit its box, and a state cell is drawn as its NAME whatever
    // it holds, which makes it the one thing on screen whose value cannot be
    // read off the drawing.
    {
      const lines = [];
      const drawn = placement.texts?.[0]?.text ?? "";
      if (placement.name && placement.name !== drawn) lines.push(placement.name);
      if (placement.state !== undefined && placement.state !== null) {
        lines.push(`holds ${placement.state}`);
      }
      if (lines.length) {
        const told = element("title", {});
        told.textContent = lines.join("\n");
        group.appendChild(told);
      }
    }
    const bounds = shapeBounds(placement.points);
    {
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
        "font-size": 12 * (placement.scale === undefined ? 1 : placement.scale) });
      text.textContent = textSpec.text;
      group.appendChild(text);
    }
    if (placement.label && placement.labelOp > 0.02) {
      const size = placement.scale === undefined ? 1 : placement.scale;
      const label = element("text", {
        class: "mg-answer-label", x: 0, y: bounds.maxY + 14 * size,
        "font-size": 11 * size, opacity: placement.labelOp,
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
    render(interpolateTrace(from, to, ease(progress), travelEase(progress)));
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
            interpolateTrace(frames[target - 1], frames[target],
              ease(step / perStep), travelEase(step / perStep)),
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
).replace("__PETTAGRAPHER_SUBSTITUTION_MOTION__", SUBSTITUTION_SCRIPT).replace(
    "__REGION_PAD__", str(REGION_PAD)
).replace("__REGION_LABEL__", str(REGION_LABEL))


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


def compacted(payload: dict[str, Any]) -> dict[str, Any]:
    """Shorten every identity in this payload, in place, keeping its shape.

    A form is named by its whole source text, and every node of every frame
    carries four of those names. Over `04-specialize` they were 54.8% of the
    node payload -- `key` 14.7%, `cell` 13.4%, `slot` 13.4%, `parent` 13.3% --
    and one `06-peano` frame holding 45,520 nodes came to 93 MB
    [measured 2026-09-04].

    Only the SOURCE TEXT goes. What is left says the same things about a name
    that its spelling already did: the leading letter, because a slot beginning
    `s` is a space where one beginning `h` is a call, and the dotted tail,
    because a substitution's target names the cell it lands in as its prefix.
    Both are read, here and by tests, so shortening a name to an opaque number
    would take structure off the wire along with the weight.

    Done on the way OUT rather than in `frames_payload`, so what the Python
    surface answers still says what each form is.
    """
    frames = payload.get("frames") or []
    cells: dict[str, str] = {}

    def cell_name(value: str) -> str:
        name = cells.get(value)
        if name is None:
            # The leading letter is kept and the rest replaced, so `s1:(= ...)`
            # becomes `s4` and stays distinguishable from a call's `h0`.
            head = value[:1] if value[:1].isalpha() else "c"
            name = f"{head}{len(cells)}"
            cells[value] = name
        return name

    keys: dict[str, str] = {}

    def key_name(value: str | None, cell: str) -> str | None:
        """A node key is its cell, then the path under it. Only the cell part
        is replaced, so the tail a reader splits on is still there."""
        if value is None:
            return None
        known = keys.get(value)
        if known is not None:
            return known
        renamed = (
            cell_name(cell) + value[len(cell) :]
            if cell and value.startswith(cell)
            else value
        )
        keys[value] = renamed
        return renamed

    for frame in frames:
        for node in frame["nodes"]:
            cell = str(node.get("cell", ""))
            node["key"] = key_name(node["key"], cell)
            node["parent"] = key_name(node.get("parent"), cell)
            if "cell" in node:
                node["cell"] = cell_name(cell)
            if node.get("slot"):
                node["slot"] = cell_name(str(node["slot"]))
        for edge in frame["edges"]:
            edge["a"] = keys.get(edge["a"], edge["a"])
            edge["b"] = keys.get(edge["b"], edge["b"])
            edge["key"] = f"{edge['a']}>{edge['b']}"
        for record in frame.get("substitutions", ()):
            for field in ("sourceKey", "targetKey"):
                if record.get(field):
                    record[field] = keys.get(record[field], record[field])
            if record.get("cell"):
                record["cell"] = cell_name(str(record["cell"]))
        emerges = frame.get("emerges")
        if emerges:
            frame["emerges"] = {
                keys.get(arriving, arriving): keys.get(origin, origin)
                for arriving, origin in emerges.items()
            }
    return payload


def _player_payload(
    events: list[dict[str, Any]],
    frames: list[dict[str, Any]],
    frontiers: list[list[str]],
    *,
    settings: GrapherSettings,
    synthetic_boundary: bool,
    blocks: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    output_width = round(settings.width * settings.scale)
    return {
        "events": events,
        "frames": frames,
        "frontiers": frontiers,
        # One entry per frame, or nothing at all for a trace of bare terms that
        # never had program slots to place.
        "blocks": blocks,
        # The stage before any magnification. A player compares a frame's own
        # stage against this to know how far the drawing was magnified, and so
        # how much larger than its panel the picture is meant to be.
        "nominalStage": {"width": STAGE_WIDTH, "height": STAGE_HEIGHT},
        "duration": settings.morph_ms,
        "autoplay": settings.autoplay,
        "loop": settings.loop,
        "syntheticBoundary": synthetic_boundary,
        "loopHold": settings.hold_ms,
        "substitutionMotion": settings.substitution_motion.to_json(),
        "activationGlow": settings.activation_glow.to_json(),
        "settings": settings.to_json(),
        "roleStyles": role_style_records(),
        "regionStyles": region_style_records(),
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
            "trayBorder": TRAY_BORDER,
        },
    }


def _lane_count(frames: Sequence[ReductionFrame]) -> int:
    """How many ways one call ran at once, or 1 when it ran the one way.

    A hyperpose call starts every source lane together, and its first parallel
    frame IS those lanes, so the belt below splits the same number of ways the
    fan above does.
    """
    for frame in frames:
        if frame.kind == "parallel":
            return max(1, len(frame.frontier))
    return 1


def program_reduction(
    space: Space,
    source: str,
    *,
    head: int | None = None,
    max_steps: int = 300,
    show_pruned: bool = False,
    max_events: int = DEFAULT_MAX_EVENTS,
    max_inferences: int = 2_000_000,
    bounds: Callable[[], tuple[int, bool, int, int]] | None = None,
    configuration: str = DIRECTIVE_SPACE,
) -> tuple[list[ReductionFrame], list[Atom], list[str], bool]:
    """Reduce a whole program, one ``!`` call after another, in source order.

    A program is a sequence of calls, and this walks them the way PeTTa's own
    ``Space.run`` does: one answer group per ``!`` directive, in order, each
    call seeing what the calls before it left behind. Every frame drawn is the
    WHOLE program, so the calls that have not run yet stay on screen while the
    current one reduces.

    Only a SETTLED answer reaches the tray. The steps a call passes through on
    the way are reductions, not results: what lands is what the call answered,
    which is the term it stopped reducing at. The call then leaves the program,
    so the last frame shows every answer the program produced, in order, and
    nothing still waiting to run.

    ``head`` narrows this to one call, which is what the corpus browser asks
    for when a single head is selected; the rest of the program is still drawn
    around it and still holds still.

    The answers and their order are the engine's. The only evaluation added is
    running each call for the effects the next one may depend on, which is what
    makes this a program run rather than a list of independent traces;
    ``reduction_trace`` decides answers on a copy, so nothing it did has
    reached this space.

    ``bounds`` is re-read before each call, so a program that writes its own
    trace policy into a configuration space configures the calls that follow
    the line that wrote it. Reading the policy once before the program ran left
    a program unable to configure itself at all.
    """
    forms = program_forms(source)
    indexes, explicit = query_indexes(forms, configuration)
    if not indexes:
        raise ValueError("source has no query; add a non-definition atom")
    chosen = indexes if head is None else [head_index(forms, head, configuration)[0]]

    # The CALLS still to run. Everything else a program says is an atom, and an
    # atom lives in the space, so it is drawn from the space rather than from
    # the source: a definition appears when the program loads it and a fact
    # appears when a call adds it.
    standing: list[tuple[str, Atom]] = [
        (f"h{position}", forms[position].atom) for position in indexes
    ]
    frames: list[ReductionFrame] = []
    collected: list[Collected] = []
    skipped: list[str] = []
    refusals: list[str] = []
    queries: list[Atom] = []
    boundary = False

    def ran(form: TopForm) -> None:
        try:
            space.eval(form.atom)
        except MettaError as error:
            skipped.append(f"{form.atom}: {type(error).__name__}: {error}")

    def stored() -> tuple[str, ...]:
        """What every space the program can reach is holding, right now.

        As the engine's own content DIGESTS, one call per space, which is what
        a canonical comparison needs anyway: two reads of the same atom are two
        Atom objects and the engine renames a stored equation's variables
        between them, so comparing the atoms as text never matches a space that
        holds one.
        """
        try:
            names = [
                name
                for name in space.space_names()
                if name not in (LIBRARY_SPACE, ANALYSIS_SPACE)
            ]
        except MettaError:
            return ()
        seen: list[str] = []
        for name in names:
            try:
                seen.append(f"{name}={space.metta.space(name).digest()}")
            except (MettaError, ValueError, TypeError):
                continue
        return tuple(sorted(seen))

    for position, form in enumerate(forms):
        slot = f"h{position}"
        if position not in chosen:
            if explicit and form.bang:
                ran(form)
            else:
                store_forms(space, (form,))
            continue
        at = next(
            index for index, (key, _atom) in enumerate(standing) if key == slot
        )
        # The space AS IT STANDS. It grows while the program runs, so the field
        # the calls sit in fills as they add to it.
        field = _field(space, configuration)
        query = traced_claim(form.atom)
        queries.append(query)
        steps, pruned, events, budget = (
            (max_steps, show_pruned, max_events, max_inferences)
            if bounds is None
            else bounds()
        )
        # What the spaces held before the call was ANALYSED. The analysis runs
        # in a scratch space of its own and is meant to leave nothing behind;
        # `Space.derivation` is the one channel that writes past it, into the
        # engine's root `&self`, and `reduction.isolated` photographs the
        # spaces around the whole call to take that back out. Asking the spaces
        # rather than assuming keeps this right whichever way the engine
        # settles: a fact applied by the analysis AND by the run below would
        # put two of it in the field, which reads as the program playing twice
        # on top of itself.
        held = stored()
        try:
            reduction = reduction_trace(
                space,
                query,
                max_steps=steps,
                show_pruned=pruned,
                max_events=events,
                max_inferences=budget,
            )
        except (MettaError, ValueError) as error:
            # One call refusing is not the program failing. It answered
            # nothing, so nothing reaches the belt; it still comes off the
            # line, and the reason travels with the trace. A program whose
            # only call refuses has nothing to draw, and that refusal is
            # raised below rather than swallowed.
            refusals.append(f"{query}: {type(error).__name__}: {error}")
            skipped.append(refusals[-1])
            del standing[at]
            # Not run again for effects: reduction_trace decides answers on a
            # copy, so this call raised without leaving anything behind, and
            # running it a second time would only report the same refusal.
            if position == chosen[-1]:
                break
            continue
        boundary = boundary or reduction.boundary_only
        # A corroborating channel that refused costs DETAIL, not the call. It
        # travels with the drawing so a three-frame animation of a program that
        # ran for six seconds says why it is three frames.
        skipped.extend(f"{query}: {reason}" for reason in reduction.missing)
        # How far each call still standing is from its own turn, which is
        # what says where the attention belongs.
        remaining = chosen[chosen.index(position) :]
        turns = {
            f"h{other}": remaining.index(other)
            for other in remaining
            if any(key == f"h{other}" for key, _atom in standing)
        }
        # The call has answered, so its EFFECTS have happened.
        # `reduction_trace` decides answers on a copy, so nothing it did
        # reached this space; running the call here is what makes
        # `!(add-atom &self (parent tom bob))` put an atom in the field.
        # Reading the field before this ran it one call late: every atom
        # appeared in the frame after the call that added it, and the last
        # call's writes never appeared at all, because the loop broke first.
        # Run it only if the analysis did not already leave the effects
        # behind, asking the spaces rather than assuming either way, so this
        # stays right whichever way the engine settles.
        if stored() == held:
            ran(form)
        settled = _field(space, configuration)

        def compose(
            shown: Sequence[ReductionFrame],
            around: Sequence[tuple[str, Atom, str]],
        ) -> list[ReductionFrame]:
            return frames_in_program(
                shown,
                [*around, *standing[:at]],
                standing[at + 1 :],
                slot,
                collected,
                turns,
                _spaces(around, standing, (slot, form.atom)),
            )

        # The field the call ran IN, and then the field it LEAVES. A call that
        # writes to a space has done so by the time it answers, so the atom it
        # added is on screen in the frame that answers rather than a beat
        # after: `!(add-atom &self (parent tom bob))` used to answer `True`
        # over an empty canvas and produce the atom only once the call had
        # come off the line. Most calls write nothing and the two fields are
        # the same, so nothing moves.
        frames.extend(compose(reduction.frames[:-1], field))
        frames.extend(compose(reduction.frames[-1:], settled))
        lanes = _lane_count(reduction.frames)
        for index, answer in enumerate(reduction.answers):
            collected.append(
                Collected(f"{slot}#{index}", answer, index % lanes, lanes)
            )
        del standing[at]
        frames.append(
            ReductionFrame(
                frontier=tuple(
                    [atom for _key, atom, _space in settled]
                    + [atom for _key, atom in standing]
                ),
                kind="answer",
                label=_collected_label(collected),
                focus=(0, 0),
                slots=tuple(
                    [key for key, _atom, _space in settled]
                    + [key for key, _atom in standing]
                ),
                collected=tuple(collected),
                turns=tuple(
                    sorted(
                        (f"h{other}", index)
                        for index, other in enumerate(
                            chosen[chosen.index(position) + 1 :]
                        )
                        if any(key == f"h{other}" for key, _atom in standing)
                    )
                ),
                spaces=_spaces(settled, standing, None),
            )
        )
        if position == chosen[-1]:
            # Nothing after the last call being animated runs. A query observes
            # only the stored forms and earlier query side effects that precede
            # it, so the calls still on screen are calls that have not run.
            break
    if not frames:
        raise ValueError(
            refusals[0] if refusals else f"no call in this program reduces: {source!r}"
        )
    return frames, queries, skipped, boundary


#: How many of a space's atoms are drawn behind the calls. A space can hold a
#: bajillion atoms and a canvas cannot, so the most recent are shown: those
#: are the ones the program has just been working with.
FIELD_LIMIT = 32

#: The library space, which every program has and no program wrote. It holds
#: the engine's own definitions, so drawing a box round it would draw a box
#: round the language.
LIBRARY_SPACE = "&metta"

#: How many spaces are drawn at once. Each is a box on a finite canvas, and a
#: program that binds a dozen of them gets the ones it has most recently
#: written to; `&self` is always among them because it is where a program
#: that says nothing about spaces puts everything.
FIELD_SPACES = 4


def _defined_heads(space: Space, names: Sequence[str]) -> set[str]:
    """Every name these spaces DEFINE, which is what can have been generated.

    A generated equation is stored like any other, so the candidates are the
    heads of the equations and declarations a space holds; nothing else can be
    a specialization.
    """
    heads: set[str] = set()
    for name in names:
        try:
            atoms = _held(space.metta.space(name))
        except (MettaError, ValueError, TypeError):
            continue
        for atom in atoms:
            defined = _defines(atom)
            if defined is not None:
                heads.add(defined)
    return heads


def _defines(atom: Atom) -> str | None:
    """The name an equation or declaration DEFINES, if it defines one."""
    if not isinstance(atom, Expression):
        return None
    children = atom.children
    if len(children) < 2 or str(children[0]) not in ("=", ":"):
        return None
    defined = children[1]
    if isinstance(defined, Expression) and defined.children:
        defined = defined.children[0]
    return None if isinstance(defined, Expression) else str(defined)


def _engine_written(atom: Atom, generated: frozenset[str]) -> bool:
    """Whether this atom is one the ENGINE defined, rather than the program.

    A specialization is stored as an ordinary equation whose head is a name
    the specializer minted, so what marks it is the NAME, and the names come
    from the engine's own table rather than from their shape: `analysis.pl`
    says why, and `(origin-of ...)` is the reflection that cannot tell one
    from the function it specializes.
    """
    if not generated:
        return False
    defined = _defines(atom)
    return defined is not None and defined in generated


def _field(space: Space, configuration: str = DIRECTIVE_SPACE) -> list[tuple[str, Atom, str]]:
    """Every atomspace the program has, and what is in it, newest last.

    Keyed by what the atom IS, so an atom that stays in the space keeps its
    place in the field for the whole run and an atom a call adds appears where
    there is room, rather than everything shuffling each time the space grows.

    Reading only `&self` drew nothing at all for a program whose content is in
    a space it bound: `ch19-spaces-backed-by-anything` leaves `&self` empty
    and puts all nine atoms in `&family-parent` and `&family-child`
    [measured 2026-09-01, ai-tmp/probe_spaces.py].

    A space is named as the PROGRAM names it. A program is usually reduced in
    a copy of `&self`, and the engine calls that copy `&pyspace_1`, then
    `&pyspace_2` for the next one: labelling boxes with the engine's handle
    put a different name on the same box every time the same program was
    drawn [measured 2026-09-01, ai-tmp/probe_motion.py].
    """
    own = str(getattr(space, "name", "&self") or "&self")
    # The matcher's own space is this library's, not the program's: it holds
    # the declaration a rewrite is read through and nothing a program wrote.
    hidden = {LIBRARY_SPACE, ANALYSIS_SPACE, configuration}
    if own != "&self":
        # The program is running in a copy, and the copy IS its `&self`. The
        # original is still registered and holds whatever the last program
        # left in it, which is nothing this program said.
        hidden.add("&self")
    try:
        names = [name for name in space.space_names() if name not in hidden]
    except MettaError:
        names = [own]
    if not names:
        names = [own]
    field: list[tuple[str, Atom, str]] = []
    seen: dict[str, int] = {}
    shown = _shown_spaces(space, names)
    # What the engine wrote for itself while the program ran, asked about the
    # heads this field actually holds. `lib_reflect` answers per name, and a
    # program defines few enough of them that one pass over the field costs
    # less than a millisecond.
    generated = engine_generated(space, _defined_heads(space, shown))
    for name in shown:
        shown = "&self" if name == own else name
        try:
            atoms = _held(space.metta.space(name))
        except (MettaError, ValueError, TypeError):
            continue
        for atom in atoms:
            if _engine_written(atom, generated):
                continue
            # A stored equation carries the machine names the engine gave its
            # variables, and those differ from run to run: drawing them made
            # the same program render differently twice. Read them as a reader
            # would.
            readable, _names = _machine_variables(canonical_atom(atom))
            text = str(readable)
            seen[text] = seen.get(text, 0) + 1
            field.append((f"s{seen[text]}:{text}", readable, shown))
    return field


#: The last read of each space, by name, with the content hash it was read at.
#: A space is read once per head to draw it, and the same head reads it twice;
#: on `ch12/04-peanofast.metta` those reads were 45.7 of the drawing's 115
#: seconds, decoding 7,500 atoms each time to show the 32 that fit
#: [measured 2026-09-03, ai-tmp/profile_drawing.py]. The engine's own content
#: hash is one crossing and settles whether the last read still stands.
_HELD: dict[str, tuple[str, list[Atom]]] = {}


def _held(handle: Space) -> list[Atom]:
    """The atoms one space is drawn from, re-read only when it has changed."""
    name = str(getattr(handle, "name", "") or "")
    try:
        digest = handle.digest()
    except (MettaError, ValueError, TypeError):
        # A space holding a live host object has no content hash, so it is
        # read every time rather than cached against nothing.
        return list(handle.atoms())[-FIELD_LIMIT:]
    seen = _HELD.get(name)
    if seen is not None and seen[0] == digest:
        return seen[1]
    atoms = list(handle.atoms())[-FIELD_LIMIT:]
    _HELD[name] = (digest, atoms)
    return atoms


def _shown_spaces(space: Space, names: Sequence[str]) -> list[str]:
    """Which spaces get a box, when a program has bound more than fit."""
    if len(names) <= FIELD_SPACES:
        return list(names)
    populated = []
    for name in names:
        try:
            # Counted rather than READ: `len` is one crossing and decodes
            # nothing, where reading the atoms to count them decoded every one
            # of a growing space on every head.
            populated.append((len(space.metta.space(name)), name))
        except (MettaError, ValueError, TypeError):
            populated.append((0, name))
    # The fullest spaces, then back into the engine's own sorted order so the
    # boxes are laid out the same way whichever ones were chosen.
    chosen = {name for _count, name in sorted(populated, reverse=True)[:FIELD_SPACES]}
    return [name for name in names if name in chosen]


def _call_space(atom: Atom) -> str:
    """Which atomspace a call addresses.

    The first space it names, which is what a reader sees: `(match &kb ...)`
    is a question about `&kb` however deeply the reference is buried. A call
    that names none is about `&self`, which is where a program that says
    nothing about spaces puts everything.
    """
    pending = [atom]
    while pending:
        current = pending.pop(0)
        text = str(current)
        if not isinstance(current, Expression):
            if text.startswith("&"):
                return text
            continue
        pending.extend(current.children)
    return "&self"


def _spaces(
    field: Sequence[tuple[str, Atom, str]],
    standing: Sequence[tuple[str, Atom]],
    running: tuple[str, Atom] | None,
) -> tuple[tuple[str, str], ...]:
    """Which space each slot on screen belongs to.

    A stored atom belongs to the space it was read out of, which cannot be
    recovered from the atom: `(parent tom bob)` names no space at all. A call
    belongs to the space it addresses. The call being reduced is named
    separately because it has been lifted out of the standing calls.
    """
    placed = {key: name for key, _atom, name in field}
    for key, atom in standing:
        placed[key] = _call_space(atom)
    if running is not None:
        placed[running[0]] = _call_space(running[1])
    return tuple(sorted(placed.items()))


def _collected_label(collected: Sequence[Collected]) -> str:
    """What the status line says once a call has come off the line."""
    count = len(collected)
    joined = ", ".join(str(canonical_atom(item.atom)) for item in collected)
    if len(joined) > 60:
        joined = f"{joined[:59]}\u2026"
    lanes = max((item.lanes for item in collected), default=1)
    parallel = "" if lanes < 2 else f" across {lanes} lanes in observed order"
    return f"{count} answer{'' if count == 1 else 's'}{parallel}: {joined}"


def frames_in_program(
    frames: Sequence[ReductionFrame],
    before: Sequence[tuple[str, Atom] | tuple[str, Atom, str]],
    after: Sequence[tuple[str, Atom]],
    slot: str,
    collected: Sequence[Collected],
    turns: Mapping[str, int],
    spaces: tuple[tuple[str, str], ...] = (),
) -> list[ReductionFrame]:
    """Each frame as the WHOLE program, with one call at its current step.

    ``before`` and ``after`` are the program's other calls as ``(slot, atom)``
    pairs, in source order. They are the same atoms frame after frame, so they
    key the same, hold still, and read as what they are: other calls waiting
    their turn. Drawing only the reduced call let the player pair its nodes
    with an unrelated call's and morph one into the other.

    Each head is named by the program slot it came from rather than by its
    position, so a call that finishes and leaves does not rename the rest.
    """
    # What a parallel call shows is two different lists at two moments: its
    # BRANCHES, once, and then the answers observed so far, growing. They are
    # named apart because they are not each other. Sharing one name made cell
    # `h0~0` the first branch in one frame and the first answer in the next,
    # so it reserved room for the larger and its pane came out three times its
    # siblings'; naming a lone completion after the call itself instead put a
    # seventh thing beside six branches [measured 2026-09-01].
    kinds = [frame.kind for frame in frames]
    marks = []
    for index, kind in enumerate(kinds):
        if kind == "join-wait":
            # The alternatives a collapse is gathering are separate terms and
            # have to be named apart, or all of them share the call's one name
            # and a reconciler pairs the first with the second.
            marks.append("c")
        elif kind != "parallel":
            marks.append("")
        elif index and kinds[index - 1] == "parallel":
            marks.append("a")
        else:
            marks.append("b")
    composed: list[ReductionFrame] = []
    for position, frame in enumerate(frames):
        heads = len(frame.frontier)
        # The equation instances are the LAST heads of the frontier. They go
        # with the call they are matching and are part of what the frame is
        # about, so they stay inside the focus rather than joining the calls
        # waiting their turn.
        calls = heads - len(frame.matches)
        mark = marks[position]
        composed.append(
            replace(
                frame,
                frontier=(
                    *(item[1] for item in before),
                    *frame.frontier,
                    *(atom for _key, atom in after),
                ),
                focus=(len(before), heads),
                slots=(
                    *(item[0] for item in before),
                    # A fan names EVERY branch, including the first. Letting
                    # branch zero keep the call's own name made it share a
                    # placement cell with the call, so it was measured at the
                    # size of the whole `(collapse (hyperpose ...))` term and
                    # its pane came out four times the size of its siblings'
                    # for a branch drawn identically to them.
                    #
                    # An ordinary WIDENING is the other way round: the call is
                    # gone and its alternatives stand where it stood, so the
                    # first keeps its name and the rest are new cells. They
                    # have to be named apart at all -- `(coin)` widening to
                    # `Heads` and `Tails` gave both heads the cell `h2` and
                    # both drew as the one node key `h2~m1.1`, so one of the
                    # two answers was not on screen [measured 2026-09-03].
                    *(
                        f"{slot}~{mark}{index}"
                        if mark
                        else (slot if index == 0 else f"{slot}~{index}")
                        for index in range(calls)
                    ),
                    # Named after the PATH the instance belongs to, which is
                    # what `matches` carries, so an instance keeps one cell for
                    # as long as its path is matching.
                    *(f"{slot}~m{match.path}" for match in frame.matches),
                    *(key for key, _atom in after),
                ),
                collected=tuple(collected),
                turns=tuple(sorted(turns.items())),
                spaces=spaces,
            )
        )
    return composed


def frames_payload(
    frames: Sequence[ReductionFrame],
    *,
    settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
    synthetic_boundary: bool = False,
    autoplay: bool | None = None,
    loop: bool | None = None,
) -> dict[str, Any]:
    """Encode already-composed frames for the shared player.

    A frame's frontier may be a whole program, so what it REPORTS is the call
    it is about, which ``focus`` names. Reporting the program as the answer
    would say the other calls had just answered too.
    """
    settings = override_settings(
        require_grapher_settings(settings), autoplay=autoplay, loop=loop
    )

    def call(frame: ReductionFrame) -> tuple[Atom, ...]:
        if frame.focus is None:
            return frame.frontier
        offset, count = frame.focus
        if count == 0:
            # The call has come off the line, so what this frame is about is
            # what the belt now holds rather than anything still on screen.
            return tuple(item.atom for item in frame.collected)
        return frame.frontier[offset : offset + count]

    events = []
    for frame in frames:
        terms = [str(canonical_atom(atom)) for atom in call(frame)]
        events.append(
            {
                "kind": frame.kind,
                "label": frame.label,
                "terms": terms,
                "answer": terms if frame.kind == "answer" else None,
                # Each match's bindings with the two cells they move between,
                # so a renderer that recomputes the geometry cannot route a
                # context into an equation it does not belong to.
                "substitutions": list(binding_groups(frame)),
            }
        )
    frontiers = [
        [str(canonical_atom(atom)) for atom in frame.frontier] for frame in frames
    ]
    return _player_payload(
        events,
        reduction_graph_frames(
            frames,
            settings.substitution_motion,
            min_scale=settings.min_scale,
            max_growth=settings.max_stage_growth,
            camera_release=settings.camera_release,
            drift=settings.drift,
            effort=settings.pack_effort,
        ),
        frontiers,
        settings=settings,
        synthetic_boundary=synthetic_boundary,
        blocks=block_stage(
            frames,
            min_scale=settings.min_scale,
            max_growth=settings.max_stage_growth,
        )[1],
    )


def block_stage(
    frames: Sequence[ReductionFrame],
    *,
    min_scale: float | None = None,
    max_growth: float | None = None,
    camera_release: float = CAMERA_RELEASE,
) -> tuple[Staging, list[dict[str, Any]]]:
    """Lay a run's blocks out, and say it in the shape a renderer can draw.

    The browser used to decide this itself, and deciding it twice is what let
    the two renderers disagree: the GIF named a block by the program slot it
    came from while the browser named it by its POSITION in the frontier, so a
    stored atom joining the program renumbered every block below it and the
    browser cross-faded forms that nothing had touched. The browser also had no
    idea a space or a hyperpose was a box at all.

    So the placement is computed once, here, and travels with the trace. What
    is left in the browser is drawing one block from one atom, which is a pure
    function of that atom and is pinned against this lane by
    tests/test_graph_parity.py.
    """
    tree, places, named = program_regions(frames)
    # What each turn DID to the one before it, as block positions: the block at
    # the rewritten place now, and the block whose place it took. Read off the
    # run's own `redexes` rather than left to the alignment, which cannot pair a
    # three-child expression with the leaf that replaced it.
    rewrites: list[list[tuple[tuple[int | str, ...], tuple[int | str, ...]]]] = []
    for cells, frame in zip(named, frames, strict=True):
        offset = 0 if frame.focus is None else frame.focus[0]
        pairs: list[tuple[tuple[int | str, ...], tuple[int | str, ...]]] = []
        for head, at, promoted in frame.redexes:
            if offset + head >= len(cells):
                continue
            cell = cells[offset + head]
            pairs.append(
                (
                    (cell, *at),
                    (cell, *(at if promoted is None else promoted)),
                )
            )
        rewrites.append(pairs)
    staged = stage_program(
        [
            tuple(zip(cells, frame.frontier, strict=True))
            for cells, frame in zip(named, frames, strict=True)
        ],
        places,
        tree,
        min_scale=min_scale,
        max_growth=max_growth,
        rewrites=rewrites,
    )
    # What each turn HOLDS, which is what the camera frames. The staging lays
    # the whole run out once so a form keeps its place, and most turns use only
    # part of it; framing the stage instead drew every turn at the size the
    # busiest one needed. The renderer this view comes from frames each state
    # exactly -- its first `!(f 3)` frame is a 122x78 viewBox round one block
    # where this lane's was the whole 800x508 stage
    # [measured 2026-09-02, ai-tmp/blockcmp].
    held: list[tuple[float, float, float, float]] = []
    for placed in staged.frames:
        span = staged.stage
        first = True
        for record in placed.regions:
            edges = (
                float(record["x"]) - 1.0,
                float(record["y"]) - 1.0,
                float(record["width"]) + 2.0,
                float(record["height"]) + 2.0,
            )
            span = edges if first else union(span, edges)
            first = False
        for box in placed.boxes:
            edges = (box.x, box.y, box.w, box.h)
            span = edges if first else union(span, edges)
            first = False
        held.append(span)
    # One aspect for the whole run, because the picture is one canvas; only how
    # much of the stage it shows may change.
    aspect = staged.stage[2] / max(1e-6, staged.stage[3])
    fits = [
        min(
            MAX_ZOOM,
            staged.stage[2]
            / max(1e-6, max(span[2], span[3] * aspect)),
        )
        for span in held
    ]
    views = []
    for span, scale in zip(held, released(fits, camera_release), strict=True):
        width = staged.stage[2] / max(1e-6, scale)
        height = width / max(1e-6, aspect)
        views.append(
            (
                span[0] + span[2] / 2 - width / 2,
                span[1] + span[3] / 2 - height / 2,
                width,
                height,
            )
        )
    records = []
    for cells, frame, placed, view in zip(
        named, frames, staged.frames, views, strict=True
    ):
        regions = list(placed.regions)
        by_cell = dict(zip(placed.cells, placed.boxes, strict=True))
        identities, contained = box_marks(placed.boxes)
        records.append(
            {
                "stage": {"width": staged.stage[2], "height": staged.stage[3]},
                "view": {"x": view[0], "y": view[1], "width": view[2], "height": view[3]},
                "scale": staged.scale,
                # In FRONTIER order, so a renderer holding the frame's terms can
                # pair them off by position without knowing the staging order.
                "spots": [
                    {"cell": cell, "x": by_cell[cell].x, "y": by_cell[cell].y}
                    for cell in cells
                ],
                "regions": [dict(record) for record in regions],
                # What the browser cannot work out from one turn's terms: which
                # block is which across a rewrite, and which slots keep the
                # container the term in them had.
                "identities": identities,
                "contained": contained,
            }
        )
    # The same count the graph lane says, so a reader switching lanes is told
    # the same fact: which firing of the equation this box is.
    for record, turn in zip(
        records,
        _firings([record["regions"] for record in records]),
        strict=True,
    ):
        for region in record["regions"]:
            at = turn.get(region["key"])
            if at is not None:
                region["label"] = f"{region.get('label', '')} {at}".strip()
    return staged, records


def reduction_payload(
    reduction: Reduction,
    *,
    autoplay: bool | None = None,
    loop: bool | None = None,
    settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
    before: Sequence[Atom] = (),
    after: Sequence[Atom] = (),
) -> dict[str, Any]:
    """Encode one call's completed reduction for the shared player.

    ``before`` and ``after`` are the rest of the program the call sits in, in
    source order, drawn unchanged in every frame. A program is a sequence of
    independent calls: `!(+ 40 2)` and `!(+ 2 (* 2 20))` are two of them, and
    drawing only the reduced one left the player pairing the first call's nodes
    with the third call's and morphing `+` into `*` across the canvas.
    """
    if not isinstance(reduction, Reduction):
        raise TypeError(
            f"reduction must be a Reduction, got {type(reduction).__name__}"
        )
    slot = f"h{len(before)}"
    return frames_payload(
        frames_in_program(
            reduction.frames,
            [(f"h{index}", atom) for index, atom in enumerate(before)],
            [
                (f"h{len(before) + 1 + index}", atom)
                for index, atom in enumerate(after)
            ],
            slot,
            (),
            {slot: 0},
        ),
        settings=settings,
        synthetic_boundary=reduction.boundary_only,
        autoplay=autoplay,
        loop=loop,
    )

#: The answer belt, in the player's own 800x440 stage coordinates. It is drawn
#: OUTSIDE the camera, so it holds still while the program above it is panned
#: and scaled, the way a status bar does.
TRAY_MARGIN = 12.0
TRAY_LANE_HEIGHT = 30.0
TRAY_PADDING = 7.0
TRAY_GAP = 7.0
TRAY_ITEM_HEIGHT = 22.0
#: The most of the stage the belt's whole band may take, margins included. One
#: lane is 15.5% of it, which is what a sequential program costs and is fine; a
#: six-way `hyperpose` at the full lane height wants 49.5%, which is half the
#: picture given to the answers rather than to the program that produced them
#: [measured 2026-09-01, ai-notes/ai-open-items.md]. At 0.36 every hyperpose up
#: to six ways still shows every lane.
TRAY_BUDGET = 0.36
#: A lane may be squeezed to here before lanes start being hidden instead.
#: This is where the answer text, which shrinks with its lane, reaches 8 point;
#: five readable lanes say more than six unreadable ones.
TRAY_LANE_MIN = 23.0
#: How much shorter an item is than the lane holding it.
TRAY_LANE_INSET = TRAY_LANE_HEIGHT - TRAY_ITEM_HEIGHT
#: The answer text at the full lane height. It scales WITH the item rather than
#: being inset by a fixed amount, because a fixed inset collapses: at a 12 unit
#: item it left 2 point type.
TRAY_TEXT_SIZE = 12.0


def _tray_label(item: Collected) -> str:
    """The text a belt item draws, shortened the way a node's label is."""
    return shorten(str(canonical_atom(item.atom)))


def _tray_item_width(text: str) -> float:
    """Measure a belt item the way a node is measured, so the two agree."""
    units = len(text.encode("utf-16-le", errors="surrogatepass")) // 2
    return float(max(MIN_W, units * CHAR_W + PAD_X))


def _tray_height(lanes: int, lane_height: float = TRAY_LANE_HEIGHT) -> float:
    return 2 * TRAY_PADDING + lanes * lane_height


def _tray_lanes(lanes: int, band: float) -> tuple[int, float, float, int]:
    """How many lanes are drawn, how tall each is, and how many are left out.

    A wide parallel call must not spend the whole picture on its own answers.
    The lanes are squeezed first, because a shorter lane says the same thing in
    smaller type; only when they would be shorter than their own text are the
    extra ones dropped, with a note, exactly as the belt already drops items
    that have scrolled off the back of it.

    ``band`` is the room for the belt AND its margins, so this is the knob that
    decides the belt's share of the stage rather than a knob that has to be
    converted into one.
    """
    room = max(TRAY_LANE_MIN, band - 2 * TRAY_MARGIN - 2 * TRAY_PADDING)
    if lanes * TRAY_LANE_HEIGHT <= room:
        return lanes, TRAY_LANE_HEIGHT, TRAY_ITEM_HEIGHT, 0
    squeezed = room / lanes
    if squeezed >= TRAY_LANE_MIN:
        return lanes, squeezed, squeezed - TRAY_LANE_INSET, 0
    shown = max(1, int(room // TRAY_LANE_MIN))
    return shown, TRAY_LANE_MIN, TRAY_LANE_MIN - TRAY_LANE_INSET, lanes - shown


def _magnify_tray(tray: dict[str, Any], growth: float) -> None:
    """Grow the answer belt with the stage it is drawn on.

    The belt is measured before the graph is packed, because the graph is
    fitted into what the belt leaves. When the drawing then has to be magnified
    to keep a node readable, the belt is magnified with it rather than staying
    the size it was measured at on a stage that is no longer that size.
    """
    for key in ("x", "y", "width", "height", "laneHeight", "itemHeight", "fontSize"):
        if key in tray:
            tray[key] = float(tray[key]) * growth
    for item in tray.get("items", ()):
        for key in ("x", "y", "width"):
            if key in item:
                item[key] = float(item[key]) * growth


def _tray_view(
    collected: Sequence[Collected],
    *,
    x: float = TRAY_MARGIN,
    bottom: float = STAGE_HEIGHT - TRAY_MARGIN,
    width: float = STAGE_WIDTH - 2 * TRAY_MARGIN,
    band: float = TRAY_BUDGET * STAGE_HEIGHT,
) -> dict[str, Any] | None:
    """The belt at one frame: what fits, where it sits, and what scrolled off.

    The window is sized by the VIEWPORT rather than by the answer count, so a
    program that answers a bajillion times shows the most recent answers that
    fit and says how many are behind them. Filling from the newest backwards is
    what makes it a belt: work comes off the line at the right and the oldest
    falls off the left.

    A parallel call splits the belt the same number of ways the fan above it
    splits, and an item's lane is the order its completion was OBSERVED in.
    PeTTa's public trace carries no branch identity, so the belt does not claim
    one.
    """
    if not collected:
        return None
    # As many lanes as have actually produced. A parallel call that collapses
    # to one answer ran three ways above the belt but put one thing on it, and
    # reserving three empty tracks for that is a taller belt saying less.
    produced = 1 + max(item.lane for item in collected)
    # A wide parallel call must not spend the whole picture on its own answers.
    lanes, lane_height, item_height, hidden_lanes = _tray_lanes(produced, band)
    height = _tray_height(lanes, lane_height)
    inner = width - 2 * TRAY_PADDING
    rows: list[list[Collected]] = [[] for _ in range(lanes)]
    for item in collected:
        # A lane that is not drawn puts its answers on the last one that is,
        # so an answer is never lost, only its track.
        rows[min(item.lane, lanes - 1)].append(item)

    # Every lane shares one window, so the belt scrolls as one belt: the widest
    # lane decides how far back the window reaches.
    def fits(depth: int) -> bool:
        for row in rows:
            used = 0.0
            for item in row[len(row) - depth :] if depth else []:
                used += _tray_item_width(_tray_label(item)) + TRAY_GAP
            if used - TRAY_GAP > inner:
                return False
        return True

    depth = max(len(row) for row in rows)
    while depth > 1 and not fits(depth):
        depth -= 1

    items: list[dict[str, Any]] = []
    top = bottom - height
    hidden = 0
    for lane, row in enumerate(rows):
        shown = row[len(row) - depth :] if depth else []
        hidden += len(row) - len(shown)
        cursor = x + TRAY_PADDING
        centre = top + TRAY_PADDING + lane * lane_height + lane_height / 2
        for item in shown:
            label = _tray_label(item)
            item_width = _tray_item_width(label)
            items.append(
                {
                    "key": item.key,
                    "text": label,
                    "x": cursor + item_width / 2,
                    "y": centre,
                    "width": item_width,
                    "lane": lane,
                }
            )
            cursor += item_width + TRAY_GAP
    return {
        "x": x,
        "y": top,
        "width": width,
        "height": height,
        "lanes": lanes,
        "laneHeight": lane_height,
        "itemHeight": item_height,
        # The text shrinks with its lane rather than being clipped by it.
        "fontSize": TRAY_TEXT_SIZE * item_height / TRAY_ITEM_HEIGHT,
        "items": items,
        "hidden": hidden,
        "hiddenLanes": hidden_lanes,
        # Composed once, so the two renderers cannot word it differently.
        "note": _tray_note(hidden, hidden_lanes),
        "total": len(collected),
    }


def _tray_note(items: int, lanes: int) -> str:
    """What the belt says about the answers and tracks it is not showing."""
    said = []
    if items:
        said.append(f"+{items} earlier")
    if lanes:
        said.append(f"+{lanes} lane{'' if lanes == 1 else 's'}")
    return ", ".join(said)


def _reserved_widths(
    frames: list[dict[str, Any]],
) -> list[dict[str, float] | None]:
    """One width per key for each run of frames that share a shape.

    A frame that differs from its neighbour only in a leaf's TEXT must not
    move anything: the slot a value lands in is the size of that value before
    it arrives, so the binding materializes in place instead of the graph
    settling around it. Widths come from a fixed-width formula with a 24 pixel
    floor, so `(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))` packs each
    $a two pixels wider than the 3 that replaces it, and every node in the
    equation drifted left as the binding landed [measured 2026-08-31: 14 of 14
    nodes moved, the furthest by 8 pixels].

    A run is consecutive frames carrying the same keys, which is exactly when
    one frame's nodes are the next frame's nodes; a frame whose shape differs
    from both neighbours reserves nothing and is laid out as it measures.

    The width reserved is the width BEFORE the form's own scale, because
    `trace_frame` multiplies a reserved width by that scale again. Reserving
    the drawn width applied it twice: at 0.62 a `descendants-of` box came out
    42.3 wide instead of 68.2, while its label was still drawn at font-size
    12 x 0.62 and measured 62.5, so the text hung ten pixels past each end of
    its own box and ran into its neighbour's
    [measured 2026-09-01: 8 of 1167 adjacent same-row pairs overlapped].
    """
    runs: list[tuple[frozenset[str], list[int]]] = []
    for index, frame in enumerate(frames):
        keys = frozenset(node["key"] for node in frame["nodes"])
        if runs and runs[-1][0] == keys:
            runs[-1][1].append(index)
        else:
            runs.append((keys, [index]))

    reservations: list[dict[str, float] | None] = [None] * len(frames)
    for _keys, indexes in runs:
        if len(indexes) < 2:
            continue
        reserved: dict[str, float] = {}
        for index in indexes:
            for node in frames[index]["nodes"]:
                unscaled = node["width"] / max(1e-9, node.get("scale", 1.0))
                reserved[node["key"]] = max(reserved.get(node["key"], 0.0), unscaled)
        for index in indexes:
            reservations[index] = reserved
    return reservations


def _tree(frame: dict[str, Any]) -> Tree:
    marks = {
        node["key"]: (node["text"], node["role"]) for node in frame["nodes"]
    }
    children: dict[str, list[str]] = {key: [] for key in marks}
    # Child ORDER is the edge order, which is the order the graph connected
    # them, so a subtree compares against another one argument by argument.
    for edge in frame["edges"]:
        parent_key, _, child_key = edge["key"].partition(">")
        if parent_key in children and child_key in marks:
            children[parent_key].append(child_key)
    claimed = {child for group in children.values() for child in group}
    roots = [node["key"] for node in frame["nodes"] if node["key"] not in claimed]
    return marks, children, roots


def _at_position(
    frame: dict[str, Any], cell: str, path: tuple[int, ...]
) -> str | None:
    """The key of the node standing at one position of one cell, or None."""
    for node in frame["nodes"]:
        if _cell_of(node) == cell and tuple(node.get("at") or ()) == path:
            return str(node["key"])
    return None


def _carry_values(
    before_frame: dict[str, Any],
    after_frame: dict[str, Any],
    before: Tree,
    after: Tree,
    semantic: ReductionFrame,
    found: dict[str, str],
    emerged: dict[str, str],
) -> None:
    """Carry the values a rewrite HELD across the step that moved them.

    An equation firing replaces a term with a body of a different shape, so
    nothing in `_pair`'s three cases applies to it and every node of the body
    arrives as new. That is wrong about the values: `(f3 + 1)` matching
    `(= (f3 $f $n) (if (== $n 0) finish (f4 $f $n)))` writes the SAME `+` into
    the body, and drawing it as a new node says a `+` appeared out of the
    rewrite while the one that was there was thrown away.

    The move is not guessed from the two pictures. `analysis.Rewrite.carried`
    reads it off the equation's own body: the value bound from one position is
    written at these positions, so the node at the first is the node at the
    second. That is the propagation itself, and once the node carries across
    it, the animation shows the value travelling instead of blinking.

    Only a node the pairing left with NO predecessor is claimed, so this adds
    what `_pair` could not find and never overrides what it did.
    """
    cells = _cells(semantic)
    # A move names a head of the CALLS, and the calls are the focus of the
    # frame rather than the whole of it: a program frame holds its stored
    # equations first, so counting from zero landed on an atomspace form.
    # `binding_groups` reads a match's own head the same way.
    offset = 0 if semantic.focus is None else semantic.focus[0]
    for head, origin, landing in semantic.moves:
        if offset + head >= len(cells):
            continue
        cell = cells[offset + head]
        before_key = _at_position(before_frame, cell, origin)
        after_key = _at_position(after_frame, cell, landing)
        if before_key is None or after_key is None or after_key in found:
            continue
        if before_key in found.values():
            # The pairing already gave this node a successor. A value written
            # twice keeps the first place it landed rather than being claimed
            # by two nodes at once, which would make one node the predecessor
            # of two and morph it into both.
            continue
        transplant(before, after, before_key, after_key, found)
        for key in descendants(after, after_key):
            emerged.pop(key, None)

def _mark_rewrites(
    frames: list[dict[str, Any]], semantic_frames: Sequence[ReductionFrame]
) -> None:
    """Say which nodes a step consumed and which it produced.

    The run records where each rewrite happened -- ``redexes``, a path per
    advancing call, read with the same ``focus[0]`` offset a move's head is.
    What stood at that path went; what stands there now arrived.

    Matched on a node's own ``at``, which is its path inside its term in the
    ATOM's numbering, the same numbering the run records a redex in. Matching
    on the key instead would mean reconstructing how the graph numbers
    children, which folds a head into its parent and so does not agree with the
    atom's indices.
    """

    def under(node: dict[str, Any], path: Sequence[int]) -> bool:
        at = node.get("at")
        if at is None or len(at) < len(path):
            return False
        return all(at[depth] == step for depth, step in enumerate(path))

    for index in range(1, len(frames)):
        semantic = semantic_frames[index] if index < len(semantic_frames) else None
        if semantic is None or not semantic.redexes:
            continue
        cells = _cells(semantic)
        offset = 0 if semantic.focus is None else semantic.focus[0]
        for head, path, promoted in semantic.redexes:
            if offset + head >= len(cells):
                continue
            cell = cells[offset + head]
            # STRICTLY inside what was rewritten, on the way out: a node at the
            # redex's own position is the form being rewritten, and the thing
            # that replaces it may keep its identity, which is what a rewrite in
            # place is. What it may not do is take the identity of one of the
            # form's children.
            #
            # Except the one the rewrite PROMOTED. `(if True X 1)` becomes the
            # `X` that was already inside it, and that `X` keeps its identity
            # and moves to where the form stood; only `if`, the condition and
            # the arm not taken are consumed. Marking the promoted subtree too
            # made the branch fade in as something new
            # [reported 2026-09-06,
            #  test_a_discarded_redex_splits_from_what_replaced_it].
            for node in frames[index - 1]["nodes"]:
                at = node.get("at") or ()
                if (
                    _cell_of(node) == cell
                    and under(node, path)
                    and len(at) > len(path)
                    and not (promoted is not None and under(node, promoted))
                ):
                    node["consumed"] = True
            # And only the ROOT of what arrived, for the same reason.
            for node in frames[index]["nodes"]:
                at = node.get("at") or ()
                if _cell_of(node) == cell and under(node, path) and len(at) == len(path):
                    node["produced"] = True



def _rekey(
    frames: list[dict[str, Any]],
    semantic_frames: list[ReductionFrame] | None = None,
) -> None:
    """Give every frame the keys of the frame before it, where a node survives.

    A key started as a node's PATH, so a step that lifts a subtree renamed
    every node inside it: `(if True (* 3 ...) 1)` -> `(* 3 ...)` moved the
    branch from h0.1 to h0, and the player, which pairs frames by key, then
    morphed `if` into `*`, `True` into `3` and `*` into `fact`. The middle of
    that transition drew `True` hanging off `*` and the 3 adrift, because the
    pairs were between nodes with nothing to do with each other.

    Each frame is therefore aligned to the one before it and keeps ITS keys
    for the nodes that survived, so a lifted subtree stays one subtree and the
    discarded `if`, `True` and `1` leave together. A node with no predecessor
    takes a key that is free, and every node states its parent, so nothing
    downstream has to read a hierarchy out of the spelling.
    """
    if not frames:
        return
    # Which CELL each node belongs to, carried by key so it survives the
    # renaming this function does. The cell rather than the program slot: a
    # call and the equation drawn beside it share a slot and are two separate
    # things in two separate boxes, so pairing across them let the equation's
    # body claim the instance's keys and fly 21 nodes two thousand units out
    # of the rule box into the call's, dragging every edge between them across
    # the picture [reported 2026-09-03, ch05/06-specializecyclic.metta].
    previous_slots = {node["key"]: _cell_of(node) for node in frames[0]["nodes"]}
    previous = _tree(frames[0])
    emergences: list[dict[str, str]] = []
    minted = 0
    semantics = list(semantic_frames or ())
    for index, frame in enumerate(frames[1:], start=1):
        current = _tree(frame)
        # Numbered once for this pair of frames. Every root is tried against
        # every root, so building it inside that search paid for the whole
        # tree once per pair of roots.
        numbers = numbering(previous, current)
        current_slots = {node["key"]: _cell_of(node) for node in frame["nodes"]}
        found: dict[str, str] = {}
        emerged: dict[str, str] = {}
        # A root is spent once something has claimed it, by a match or by the
        # replacement fallback below. Without this, a frontier of several
        # heads with nothing in common let every new head claim the FIRST old
        # one, so one tree was collapsed into repeatedly and the rest were
        # left with nowhere to go.
        consumed: set[str] = set()
        for root in current[2]:
            # Each candidate root is tried on its OWN maps and only a match is
            # kept. Sharing them let a candidate that did not align still
            # record its whole tree as merging into this root, and a later
            # candidate that did align then left those claims standing over
            # nodes that had in fact survived.
            replacement: (
                tuple[str, dict[str, str], dict[str, str], dict[str, str]] | None
            ) = None
            for before_root in previous[2]:
                if before_root in consumed:
                    continue
                # Two cells are independent. Pairing across them made a
                # call's answer `42` claim the key of the unrelated atom
                # `(the-answer 42)`, so the answer flew out of that atom and
                # the atom faded in beside it as something new.
                if previous_slots.get(before_root) != current_slots.get(root):
                    continue
                attempt_found: dict[str, str] = {}
                attempt_emerged: dict[str, str] = {}
                pair(
                    previous,
                    current,
                    before_root,
                    root,
                    attempt_found,
                    attempt_emerged,
                    numbers,
                )
                if root in attempt_found:
                    found.update(attempt_found)
                    emerged.update(attempt_emerged)
                    consumed.add(before_root)
                    replacement = None
                    break
                if replacement is None:
                    replacement = (
                        before_root,
                        attempt_found,
                        attempt_emerged,
                    )
            if replacement is not None:
                # Nothing aligned, so this is one tree replaced by another.
                # The first candidate's reading is kept.
                consumed.add(replacement[0])
                found.update(replacement[1])
                emerged.update(replacement[2])
        # What the run says the step CONSUMED cannot be what something
        # arriving is, and what it PRODUCED cannot be something that was already
        # here. `_pair` cannot tell: `(* 1 1)` -> `1` looks like a contraction
        # onto a surviving child, so the result took one child's identity and
        # the drawing slid that child up into the answer's place instead of both
        # children merging into it [reported 2026-09-06, frames 297 to 304]. The
        # redex says the whole form was rewritten, so neither half of that
        # pairing stands.
        #
        # BEFORE `_carry_values`, not after: a value the rewrite carried lands
        # inside what was produced, and the run names it in `moves`. Dropping the
        # general pairing first and letting the specific fact put it back is what
        # keeps a carried value's trail; the other way round took it away again.
        gone_before = {
            node["key"]
            for node in frames[index - 1]["nodes"]
            if node.get("consumed")
        }
        made_here = {
            node["key"] for node in frame["nodes"] if node.get("produced")
        }
        if gone_before or made_here:
            for arriving, origin in list(found.items()):
                if arriving in made_here and origin in gone_before:
                    del found[arriving]
        if index < len(semantics) and semantics[index].moves:
            _carry_values(
                frames[index - 1],
                frame,
                previous,
                current,
                semantics[index],
                found,
                emerged,
            )
        # Exact instantiated bodies supersede call-argument carry pairings.
        if index < len(semantics):
            semantic = semantics[index]
            here = set(current_slots.values())
            cells = _cells(semantic)
            offset = 0 if semantic.focus is None else semantic.focus[0]
            positions = {(_cell_of(node), tuple(node.get("at", ()))): node["key"] for node in frame["nodes"]}
            proposals: dict[str, list[str]] = {}
            for body in frames[index - 1]["nodes"]:
                cell = _cell_of(body)
                if cell in here or "~m" not in cell or tuple(body.get("at", ())) != (2,):
                    continue
                base = cell.split("~")[0]
                targets = []
                for head, path, _ in semantic.redexes:
                    if offset + head >= len(cells) or cells[offset + head] != base:
                        continue
                    target = positions.get((base, tuple(path)))
                    if target is not None and numbers[0].get(body["key"]) == numbers[1].get(target):
                        targets.append(target)
                if len(targets) != 1:
                    continue
                proposals.setdefault(targets[0], []).append(body["key"])
            for destination, origins in proposals.items():
                if len(origins) != 1:
                    continue
                inherited: dict[str, str] = {}
                pair(previous, current, origins[0], destination, inherited, {}, numbers)
                for target, source in inherited.items():
                    found[target] = source
                    emerged.pop(target, None)
        # Every key the frame before used is spoken for, not just the ones a
        # node was matched through. A key that meant `fact` a moment ago must
        # not be handed to a `*` that has just entered, or the player pairs
        # the two and morphs one into the other.
        taken = set(previous[0]) | set(found.values())
        assigned: dict[str, str] = {}
        for node in frame["nodes"]:
            key = node["key"]
            if key in found:
                assigned[key] = found[key]
                continue
            fresh = key
            while fresh in taken:
                minted += 1
                fresh = f"new{minted}"
            taken.add(fresh)
            assigned[key] = fresh
        for node in frame["nodes"]:
            node["parent"] = (
                None if node["parent"] is None else assigned.get(node["parent"])
            )
            node["key"] = assigned[node["key"]]
        for edge in frame["edges"]:
            # BOTH endpoints, not just the composed key. The renderer looks a
            # placement up by `a` and `b` and drops the edge when either misses,
            # so rewriting the key alone unhooked every edge whose endpoint had
            # been renamed and left the nodes floating unattached.
            edge["a"] = assigned[edge["a"]]
            edge["b"] = assigned[edge["b"]]
            edge["key"] = f"{edge['a']}>{edge['b']}"
        emergences.append(
            {assigned[key]: value for key, value in emerged.items()}
        )
        previous = _tree(frame)
        previous_slots = {node["key"]: _cell_of(node) for node in frame["nodes"]}
    # One map per TRANSITION, held by the frame it leaves: aligning frame i+1
    # against frame i is what discovers which of frame i's nodes are going.
    # Keyed by the ARRIVING node and valued by the node it is produced from,
    # both read while standing on the frame being left, which is the only frame
    # that still holds the departing node's position.
    for index, emerging in enumerate(emergences):
        frames[index]["emerges"] = emerging
    frames[-1]["emerges"] = {}


#: How far a static atom is faded. The banner this borrows from calls the same
#: thing `dim`: the field covers the canvas evenly and recedes, rather than
#: being cut away, so what matters is not buried under the graph.
STATIC_DIM = 0.26
#: And how far a call still waiting its turn is faded. It brightens as its turn
#: approaches, so a program reads as something about to happen rather than a
#: row of equal things.
PENDING_DIM = 0.72
PENDING_STEP = 0.12
#: A call is a call, whether it is reducing now or waiting its turn: they are
#: all drawn the same size, and which one is live is said by its brightness and
#: by its holding the middle. Drawing a waiting call at 0.78 and growing it to
#: 1.0 when its turn came meant the handover resized it by 28%, which is big
#: enough to notice and small enough to read as a wobble rather than as an
#: event [measured 2026-09-01 on ch01/01-hello.metta: 1.191 then 1.5269].
#:
#: The atomspace IS smaller, because it is not a call. Only somewhat: scaling a
#: form scales the gaps between its nodes too, so shrinking it hard turns
#: readable structure into a smear, and at 0.45 two labels sat six pixels apart
#: and read as one word. It is the FADE that says it is context.
CALL_SCALE = 1.0
STATIC_SCALE = 0.62


#: How hard each kind of form seeks the middle of its space. The call being
#: reduced is the thing that is happening, so it takes the centre and pushes
#: everything else out of the way; a call whose turn is coming still wants it
#: more than a stored atom does.
ACTIVE_PULL = 1.0
PENDING_PULL = 0.45
PENDING_PULL_STEP = 0.08
STATIC_PULL = 0.12


def _segments(
    frames: Sequence[dict[str, Any]],
    semantic_frames: Sequence[ReductionFrame],
) -> list[list[int]]:
    """The frames grouped by which CALL they are about.

    A call is the unit that holds still: the picture is composed once for a
    call and holds for as long as that call is reducing, and it is recomposed
    when the next one takes over. That is the one moment the arrangement may
    move, because it is the moment the picture is changing anyway.

    The beat where a call comes off the line into the belt has no active call
    of its own. It belongs to the call that just finished, not to a segment of
    its own: composing it separately made every call end on a frame arranged
    differently from the one before it, so the whole picture shifted and
    shifted back on the way past.

    A call that FANS OUT is composed separately from the same call before it
    fanned, because those are two different pictures: one term, then a branch
    per way it ran. Holding them in one arrangement reserves room for both at
    once, so the six panes of a six-way `hyperpose` were squeezed into a third
    of the stage while the rest was held for the single term they came from,
    empty in every frame after the first.
    """
    shows = _fan_frames(semantic_frames)
    segments: list[list[int]] = []
    previous: tuple[frozenset[str], bool] | None = None
    for index, semantic in enumerate(semantic_frames):
        active = frozenset(_active_slots(semantic))
        fanned = index in shows
        if not active and segments:
            segments[-1].append(index)
            continue
        shape = (active, fanned)
        if previous is None or shape != previous:
            segments.append([index])
            previous = shape
        else:
            segments[-1].append(index)
    return segments


def _extent(node: dict[str, Any]) -> tuple[float, float, float, float]:
    """One node's drawn box, at the size it is drawn."""
    half = NODE_H * node.get("scale", 1.0) / 2
    return (
        node["x"] - node["width"] / 2,
        node["x"] + node["width"] / 2,
        node["y"] - half,
        node["y"] + half,
    )


def _cell_of(node: dict[str, Any]) -> str:
    return str(node.get("cell") or node.get("slot") or str(node["key"]).split(".", 1)[0])


def _region_of(
    cell: str,
    spaces: Mapping[str, str],
    fan: Collection[str],
) -> str:
    """Which box a form belongs in.

    A branch of a hyperpose call is in that call's own box, because the
    branches run at the same time and the box drawn round them is what says
    so. The equation a call is MATCHING gets a box of its own, because it is
    the one thing on screen that is not part of the program: it is the rule
    firing, drawn beside the call the way a graph-rewriting tool draws a rule
    beside the graph it rewrites. Everything else is in the box of the space it
    lives in.
    """
    slot, _, mark = cell.partition("~")
    if cell in fan:
        return f"parallel:{slot}"
    if mark.startswith("m"):
        return f"rule:{slot}"
    return f"space:{spaces.get(slot, '&self')}"


def _fanned(semantic_frames: Sequence[ReductionFrame]) -> set[str]:
    """Every cell that belongs to a hyperpose box, over the whole run.

    A call and the branches it becomes are the same thing at two moments, so
    they share one box and one allocation of room. Giving the space room for
    the call AND the fan room for its branches reserves the same content
    twice: the fan was left a fifth of the space's box and its six panes came
    out unequal, four of them at the smallest a box may be drawn
    [measured 2026-09-01].
    """
    shows = _fan_frames(semantic_frames)
    cells: set[str] = set()
    for index in shows:
        semantic = semantic_frames[index]
        if semantic.focus is None or semantic.slots is None:
            continue
        offset, count = semantic.focus
        if count < 2:
            continue
        cells.update(semantic.slots[offset : offset + count])
    return cells


def _fan_frames(semantic_frames: Sequence[ReductionFrame]) -> set[int]:
    """Which frames show a call's BRANCHES, as opposed to its answers.

    `reduction._parallel_trace_frames` writes one frame holding the branches
    and then one frame per completion observed, each holding the answers so
    far. Only the first is a fan. The completions are a growing list, and
    drawing a pane per entry says six things ran when what is on screen is two
    answers; it also puts a branch and an answer in one placement cell, whose
    sizes then fight and collapse the scale.
    """
    fanned: set[int] = set()
    for index, semantic in enumerate(semantic_frames):
        if semantic.kind != "parallel":
            continue
        if index and semantic_frames[index - 1].kind == "parallel":
            continue
        fanned.add(index)
    return fanned


def _stage(
    frames: list[dict[str, Any]],
    semantic_frames: Sequence[ReductionFrame],
    bottom_inset: float = 0.0,
    min_scale: float | None = None,
    max_growth: float | None = None,
    drift: float | None = None,
    effort: float | None = None,
) -> tuple[float, float]:
    """Put every form in the box it belongs to, with the active call centred.

    A program's data and definitions are the space its calls run in. Nothing
    rewrites them, so they must not move while a call reduces, and they are
    not what to look at, so they must not hold the middle either:
    `(the-answer 42)` sitting in the centre of the frame took the attention of
    a step that never touched it.

    They are therefore drawn inside the box of the space they live in, faded
    the way the field behind a diagram is faded rather than cut away, and
    pushed out of the middle by the call that is reducing.

    The whole run is handed to `field.arrange` at once rather than a turn at a
    time, because what must not change between turns is decided from all of
    them: how the stage divides between the spaces, how much room each form
    reserves, and how far everything is scaled. Only the positions move, and
    only as far as the call taking the middle makes them.
    """
    fires = _firing_slots(semantic_frames)
    available = max(120.0, STAGE_HEIGHT - bottom_inset)
    segments = _segments(frames, semantic_frames)
    measured = [
        _measure(frames, semantic_frames, segment, fires) for segment in segments
    ]
    steps = [step for step, _boxes, _anchors in measured]
    if not any(step.forms for step in steps):
        return (STAGE_WIDTH, STAGE_HEIGHT)
    spaces = {
        form.region: f"space:{dict(semantic_frames[segment[0]].spaces).get(form.cell.split('~', 1)[0], '&self')}"
        for segment, (step, _boxes, _anchors) in zip(segments, measured, strict=True)
        for form in step.forms
        if form.region.startswith("parallel:")
    }
    regions = _regions({form.region for step in steps for form in step.forms}, spaces)
    placements = arrange(
        steps,
        regions,
        width=STAGE_WIDTH,
        height=available,
        min_scale=min_scale,
        max_growth=max_growth,
        drift=DEFAULT_GRAPHER_SETTINGS.drift if drift is None else drift,
        effort=(
            DEFAULT_GRAPHER_SETTINGS.pack_effort if effort is None else effort
        ),
    )
    for segment, (step, boxes, anchors), placed in zip(
        segments, measured, placements, strict=True
    ):
        _apply(frames, segment, step, boxes, anchors, placed)
    _recede(frames, semantic_frames, fires)
    # The stage `arrange` needed, which is the nominal one unless it had to be
    # magnified to keep a node readable. Reported as the whole stage rather
    # than the part the graph got, so everything drawn on it -- the belt
    # included -- is magnified by the same one number.
    growth = placements[0].stage[0] / STAGE_WIDTH if placements else 1.0
    return (STAGE_WIDTH * growth, STAGE_HEIGHT * growth)


def _measure(
    frames: list[dict[str, Any]],
    semantic_frames: Sequence[ReductionFrame],
    segment: Sequence[int],
    fires: set[str],
) -> tuple[Step, dict[str, tuple[float, float]], dict[str, tuple[float, float]]]:
    """What one call's frames hold, how big it gets, and where its roots sit.

    A form is measured at the biggest it gets during the call, and the ROOT is
    what holds still inside that: a term grows out of its root, and pinning
    anything else -- a bounding box centre, a top edge -- slides the whole
    form sideways every time a leaf appears at one end.
    """
    members = [frames[index] for index in segment]
    fan = _fanned(semantic_frames)
    box: dict[str, tuple[float, float]] = {}
    anchor: dict[str, tuple[float, float]] = {}
    largest: dict[str, float] = {}
    for frame in members:
        spans: dict[str, tuple[float, float, float, float]] = {}
        roots: dict[str, tuple[float, float]] = {}
        for node in frame["nodes"]:
            cell = _cell_of(node)
            left, right, top, bottom = _extent(node)
            if cell in spans:
                was = spans[cell]
                spans[cell] = (
                    min(was[0], left), max(was[1], right),
                    min(was[2], top), max(was[3], bottom),
                )
            else:
                spans[cell] = (left, right, top, bottom)
            if node.get("parent") is None:
                roots[cell] = (node["x"], node["y"])
        for cell, (left, right, top, bottom) in spans.items():
            was = box.get(cell, (0.0, 0.0))
            box[cell] = (max(was[0], right - left), max(was[1], bottom - top))
            area = (right - left) * (bottom - top)
            if area >= largest.get(cell, -1.0) and cell in roots:
                largest[cell] = area
                anchor[cell] = (roots[cell][0] - left, roots[cell][1] - top)

    spaces = dict(semantic_frames[segment[0]].spaces)
    pulls = _pulls(semantic_frames, segment, fires)
    active: set[str] = set()
    for index in segment:
        for cell in _focus_slots(semantic_frames[index]):
            if cell in box:
                active.add(cell)
    forms = tuple(
        Form(
            cell=cell,
            region=_region_of(cell, spaces, fan),
            width=box[cell][0],
            height=box[cell][1],
            pull=pulls.get(cell.split("~", 1)[0], STATIC_PULL),
        )
        for cell in sorted(box, key=_cell_order)
        if cell in anchor
    )
    return Step(forms, frozenset(active)), box, anchor


def _apply(
    frames: list[dict[str, Any]],
    segment: Sequence[int],
    step: Step,
    box: dict[str, tuple[float, float]],
    anchor: dict[str, tuple[float, float]],
    placed: Arrangement,
) -> None:
    """Move one call's frames to where the arrangement put them."""
    # Beside the call, before anything is drawn from these centres. Every
    # position downstream is derived from them -- the nodes, the box each
    # region is hugged to, the ends of every substitution arc, and what the
    # camera frames -- so moving the centre moves the whole picture of the
    # equation with it and nothing else has to be told.
    beside(placed, box, {form.cell: form.region for form in step.forms})
    zoom_of = {form.cell: placed.zooms.get(form.region, 1.0) for form in step.forms}
    for index in segment:
        frame = frames[index]
        roots = {
            _cell_of(node): (node["x"], node["y"])
            for node in frame["nodes"]
            if node.get("parent") is None
        }
        for node in frame["nodes"]:
            cell = _cell_of(node)
            centre = placed.centres.get(cell)
            root = roots.get(cell)
            span = box.get(cell)
            offset = anchor.get(cell)
            if centre is None or root is None or span is None or offset is None:
                # A node whose cell was not measured is left where the layout
                # put it rather than taking the drawing down with it. This
                # cannot happen while a call names its heads consistently, and
                # a naming that did not caused `KeyError: 'h5~1'` to abort a
                # whole render for one misplaced node [2026-09-01].
                continue
            zoom = zoom_of.get(cell, 1.0)
            span_x, span_y = span
            offset_x, offset_y = offset
            # Where this form's root goes: the top-left of the room reserved
            # for it, plus the root's own place inside that room.
            root_x = centre[0] - span_x * zoom / 2 + offset_x * zoom
            root_y = centre[1] - span_y * zoom / 2 + offset_y * zoom
            node["x"] = root_x + (node["x"] - root[0]) * zoom
            node["y"] = root_y + (node["y"] - root[1]) * zoom
            node["width"] *= zoom
            node["scale"] = node.get("scale", 1.0) * zoom
        frame["regions"], frame[_HOLDERS] = _hugged(
            placed.boxes, step, frame["nodes"]
        )


def _hugged(
    boxes: Sequence[Mapping[str, Any]],
    step: Step,
    nodes: Sequence[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Each box drawn round WHAT IT HOLDS this frame, inside the room it got.

    A container is its contents plus its padding, which is Fructure's idiom and
    what the Blocks lane already does; the allocation decides how much room a
    box may take, not how much of it to draw.
    [source: https://github.com/disconcision/fructure/blob/master/src/layout/draw-fruct.rkt
     `render-menu`, which sizes a popout from `image-width`/`image-height` of
     its laid-out contents]

    It is also what gives the camera something to frame. Boxes that fill the
    stage ARE the stage, so a frame holding one small form would be framed no
    tighter than a frame holding a whole equation beside its call.

    Returns the boxes and which one each cell is in, because the cell-to-box
    map is a FACT the step carries and nothing downstream can recover it: a box
    is clipped to the room it was allocated, so a form that overflows its own
    container is inside no box by geometry, and `_anchored` guessing by
    containment would find nothing to hold 904 of 2,794 forms
    [measured 2026-09-05, `13-patrick_iterate_quad.metta`].
    """
    records = [dict(record) for record in boxes]
    if not records:
        return records, {}
    where = {form.cell: form.region for form in step.forms}
    keys = {str(record["key"]) for record in records}
    # A split region draws one record per pane, keyed `region/cell`.
    holder = {
        cell: (f"{region}/{cell}" if f"{region}/{cell}" in keys else region)
        for cell, region in where.items()
    }
    span: dict[str, list[float]] = {}
    for node in nodes:
        key = holder.get(_cell_of(node))
        if key not in keys:
            continue
        left, right, top, bottom = _extent(node)
        was = span.get(key)
        span[key] = (
            [left, right, top, bottom]
            if was is None
            else [min(was[0], left), max(was[1], right),
                  min(was[2], top), max(was[3], bottom)]
        )
    empty: set[str] = set()
    # Innermost first, so a box that holds another box holds it at the size it
    # ended up rather than at the room it was allocated.
    order = sorted(
        records,
        key=lambda record: float(record["width"]) * float(record["height"]),
    )
    rooms = {
        str(record["key"]): (
            float(record["x"]), float(record["y"]),
            float(record["x"]) + float(record["width"]),
            float(record["y"]) + float(record["height"]),
        )
        for record in records
    }
    for record in order:
        key = str(record["key"])
        room = rooms[key]
        held = span.get(key)
        for other in order:
            inner = rooms[str(other["key"])]
            if str(other["key"]) == key or not (
                room[0] <= inner[0] and room[1] <= inner[1]
                and inner[2] <= room[2] and inner[3] <= room[3]
            ):
                continue
            edges = [
                float(other["x"]), float(other["x"]) + float(other["width"]),
                float(other["y"]), float(other["y"]) + float(other["height"]),
            ]
            held = (
                edges
                if held is None
                else [min(held[0], edges[0]), max(held[1], edges[1]),
                      min(held[2], edges[2]), max(held[3], edges[3])]
            )
        if held is None:
            # A box holding NOTHING this frame is not drawn. Leaving it at the
            # room it was allocated draws an empty outline the size of its
            # whole allocation, which is the useless space this hugging exists
            # to remove: the box a rule is drawn in was on screen at 299x321
            # before the rule had arrived.
            empty.add(key)
            continue
        left = max(room[0], held[0] - REGION_PAD)
        top = max(room[1], held[2] - REGION_PAD - REGION_LABEL)
        right = min(room[2], held[1] + REGION_PAD)
        bottom = min(room[3], held[3] + REGION_PAD)
        record["x"], record["y"] = left, top
        record["width"] = max(0.0, right - left)
        record["height"] = max(0.0, bottom - top)
        rooms[key] = (left, top, right, bottom)
    return (
        [record for record in records if str(record["key"]) not in empty],
        {
            cell: key
            for cell, key in holder.items()
            if key in keys and key not in empty
        },
    )


def _cell_order(cell: str) -> tuple[int, int, str]:
    """Calls in source order, then everything else by name.

    A stable order is what makes the arrangement reproducible; a call's number
    is what makes it read in the order the program is written in.
    """
    slot, _, branch = cell.partition("~")
    digits = slot[1:] if slot.startswith("h") else ""
    if digits.isdigit():
        return (0, int(digits), branch)
    return (1, 0, cell)


def _pulls(
    semantic_frames: Sequence[ReductionFrame],
    segment: Sequence[int],
    fires: set[str],
) -> dict[str, float]:
    """How hard each slot seeks the middle during one call."""
    semantic = semantic_frames[segment[0]]
    active = set()
    for index in segment:
        active |= _active_slots(semantic_frames[index])
    turns = dict(semantic.turns)
    pulls: dict[str, float] = {}
    for slot in {slot.split("~", 1)[0] for slot in (semantic.slots or ())}:
        if slot in active:
            pulls[slot] = ACTIVE_PULL
        elif slot in fires:
            pulls[slot] = max(
                STATIC_PULL, PENDING_PULL - PENDING_PULL_STEP * max(0, turns.get(slot, 1) - 1)
            )
        else:
            pulls[slot] = STATIC_PULL
    return pulls


def program_regions(
    semantic_frames: Sequence[ReductionFrame],
) -> tuple[list[Region], list[dict[str, str]], list[tuple[str, ...]]]:
    """The boxes a run's forms live in, the box each cell is in per frame, and
    the cell names used.

    Both lanes ask this of the same frames and must get the same answer: a
    space is a box, and a hyperpose is a box inside the space its call belongs
    to. Deriving it separately in each lane is what let the graph lane draw a
    fan as panes while the blocks lane drew the same fan as a stack -- and what
    let the blocks lane look a branch cell `h3~b0` up in a table keyed `h3`,
    put every branch of every fan in `&self`, and draw one box where there
    were two.

    """
    fan = _fanned(semantic_frames)
    named = [_cells(semantic) for semantic in semantic_frames]
    per_frame = [
        {
            cell: _region_of(cell, dict(semantic.spaces), fan)
            for cell in cells
        }
        for semantic, cells in zip(semantic_frames, named, strict=True)
    ]
    # A fan's box, and a rule's, belong INSIDE the box of the space the call
    # addresses: that is where the fan is running, and where the rule is stored.
    parents = {
        region: f"space:{dict(semantic.spaces).get(cell.split('~', 1)[0], '&self')}"
        for semantic, mapping in zip(semantic_frames, per_frame, strict=True)
        for cell, region in mapping.items()
        if region.startswith(("parallel:", "rule:"))
    }
    keys = {region for mapping in per_frame for region in mapping.values()}
    return _regions(keys, parents), per_frame, named


def _regions(
    keys: Collection[str], spaces: Mapping[str, str] | None = None
) -> list[Region]:
    """The tree of boxes these region keys name.

    A space is a box on the stage. A hyperpose is a box INSIDE the space its
    call belongs to, because that is where it is happening: its panes are
    carved out of that space's room rather than competing with it for the
    stage.

    Takes the KEYS rather than the forms, because both lanes ask this same
    question and only one of them has `Form`s to ask it with.
    """
    spaces = spaces or {}
    #: The boxes that live inside another box, by the box they live in.
    inner: dict[str, list[str]] = {}
    seen: list[str] = []
    for key in keys:
        kind, _, _name = key.partition(":")
        if kind in ("parallel", "rule"):
            inner.setdefault(spaces.get(key, ""), []).append(key)
        elif key not in seen:
            seen.append(key)
    for parent in inner:
        if parent and parent not in seen:
            seen.append(parent)
    made: list[Region] = []
    for key in sorted(seen):
        _kind, _, name = key.partition(":")
        made.append(
            Region(
                key,
                name,
                children=tuple(
                    _inner_region(child)
                    for child in sorted(set(inner.get(key, ())))
                ),
            )
        )
    # A box whose space is not known stands on the stage rather than being
    # dropped, so a branch is never placed into a box that does not exist.
    for orphan in sorted(set(inner.get("", ()))):
        made.append(_inner_region(orphan))
    return made


def _inner_region(key: str) -> Region:
    """One box that lives inside a space: a hyperpose fan, or a rule."""
    if key.startswith("rule:"):
        return Region(key, "rule", style="rule")
    return Region(key, "hyperpose", style="parallel", split=True)


def _recede(
    frames: Sequence[dict[str, Any]],
    semantic_frames: Sequence[ReductionFrame],
    fires: set[str],
) -> None:
    """Sink everything that is not the call being reduced toward the canvas."""
    for frame, semantic in zip(frames, semantic_frames, strict=True):
        turns = dict(semantic.turns)
        strengths: dict[str, float] = {}
        for node in frame["nodes"]:
            slot = str(node.get("slot") or "")
            if slot not in fires:
                strengths[slot] = STATIC_DIM
            elif turns.get(slot, 0) > 0:
                strengths[slot] = max(
                    STATIC_DIM, PENDING_DIM - PENDING_STEP * (turns[slot] - 1)
                )
        for node in frame["nodes"]:
            strength = strengths.get(str(node.get("slot") or ""))
            if strength is not None:
                _fade(node, strength)
        # An edge recedes with the nodes it joins, or a faded atom keeps bright
        # wires and reads as something half drawn rather than something behind.
        by_key = {node["key"]: node for node in frame["nodes"]}
        for edge in frame["edges"]:
            parent = by_key.get(edge["a"])
            strength = (
                None if parent is None else strengths.get(str(parent.get("slot") or ""))
            )
            if strength is None:
                continue
            edge["colorA"] = lerp_color(CANVAS_BG, edge["colorA"], strength)
            edge["colorB"] = lerp_color(CANVAS_BG, edge["colorB"], strength)



def _firing_slots(semantic_frames: Sequence[ReductionFrame]) -> set[str]:
    """Every slot that is a CALL somewhere in the run.

    What is left over is the program's data and definitions: the space the
    calls run in rather than anything waiting to happen.
    """
    fires: set[str] = set()
    for semantic in semantic_frames:
        fires.update(slot for slot, _turn in semantic.turns)
        fires.update(_active_slots(semantic))
    return fires


def _frame_scales(
    semantic: ReductionFrame, fires: set[str]
) -> dict[str, float]:
    """How big each form is drawn.

    A call is a call. Which one is reducing is said by its brightness and by
    its holding the middle of its space, not by its size, so nothing resizes
    when the turn passes from one call to the next. What is smaller is the
    atomspace, because it is not a call at all.
    """
    slots = {slot.split("~", 1)[0] for slot in (semantic.slots or ())}
    return {
        slot: CALL_SCALE if slot in fires else STATIC_SCALE for slot in slots
    }


def _cells(semantic: ReductionFrame) -> tuple[str, ...]:
    """What every head on screen is called, one name per frontier head.

    A frame that names no slots is numbered here rather than by each caller,
    so the fallback naming is in one place and every reader of a frame agrees
    on what its heads are called.
    """
    return semantic.slots or tuple(
        f"h{position}" for position in range(len(semantic.frontier))
    )


def _focus_slots(semantic: ReductionFrame) -> set[str]:
    """The cells the call this frame is about occupies, keeping branch names.

    `_active_slots` strips a branch suffix, because a branch of a hyperpose
    call is that call; the barrier is drawn across the actual heads, so it
    needs the names as they are.
    """
    cells = _cells(semantic)
    if semantic.focus is None:
        return set(cells)
    offset, count = semantic.focus
    return set(cells[offset : offset + count])


def binding_groups(semantic: ReductionFrame) -> tuple[dict[str, Any], ...]:
    """What each match on this frame bound, and the two cells it moves between.

    One group per match that bound something, naming the cell holding the call
    the values came out of and the cell holding the equation instance they go
    into. Both ends are named per match rather than once for the frame: `(coin)`
    matches `(= (coin) Heads)` and `(= (coin) Tails)` at the same time, and a
    context belongs to one of them.

    The instances are the last cells inside the focus, in `matches` order,
    which is the order `frames_in_program` names them in.
    """
    if not semantic.matches:
        return ()
    cells = _cells(semantic)
    offset, count = semantic.focus if semantic.focus is not None else (0, len(cells))
    first = offset + count - len(semantic.matches)
    return tuple(
        {
            "from": cells[offset + match.call],
            "into": cells[first + position],
            "bindings": substitution_records(match.bindings),
            # What this rewrite leaves standing in the term it produces. Not
            # geometry: it is the reason a binding two frames later is the
            # SAME value carried on rather than a value that happens to be
            # spelled the same.
            "carried": substitution_records(match.carried),
            # Where this value LANDS, in the order the equation is written,
            # which is the order it propagates down the term.
            "holes": substitution_records(match.holes),
        }
        for position, match in enumerate(semantic.matches)
        if match.bindings
    )


def instances_of(semantic: ReductionFrame) -> tuple[tuple[str, str], ...]:
    """Which cell each equation instance came OUT of, as ``(instance, stored)``.

    An equation is an atom of the program and is already on screen, drawn in
    the box of the space it lives in. The instance beside the call is that same
    atom being applied, so a frame holding both holds one equation twice, and a
    reader has to align two pictures by eye to see they are the same thing
    [reported 2026-09-06, `fact` at rule 4]. This pair is what says so, and it
    lets the drawing grow one out of the other instead of fading a second copy
    in beside it.

    Matched by the ATOM, which is the engine's own identity for a term: while
    an instance is still the equation the two cells hold the same term, and the
    moment its variables are filled they do not. That window is exactly the one
    where the instance is arriving, which is when a birth has somewhere to come
    from; after it, the filled instance is not the stored atom and says so by
    matching nothing.

    Only a cell OUTSIDE the focus can be the stored one. The focus is the call
    this frame is about together with the instances applied to it, and an
    instance is not where another instance came from.

    A space holding the same equation twice gives two cells the atom cannot
    tell apart, and the first wins. Nothing can tell them apart: they are the
    same term, and an instance growing out of either says the same true thing.
    """
    if not semantic.matches:
        return ()
    cells = _cells(semantic)
    offset, count = semantic.focus if semantic.focus is not None else (0, len(cells))
    first = offset + count - len(semantic.matches)
    stored: dict[str, str] = {}
    for at, cell in enumerate(cells):
        if offset <= at < offset + count:
            continue
        if at >= len(semantic.frontier):
            continue
        stored.setdefault(atom_key(semantic.frontier[at]), cell)
    found: list[tuple[str, str]] = []
    for position, match in enumerate(semantic.matches):
        at = first + position
        origin = stored.get(atom_key(match.atom))
        if at >= len(cells) or origin is None:
            continue
        found.append((cells[at], origin))
    return tuple(found)


def _grown_from_equations(
    frames: list[dict[str, Any]], semantic_frames: list[ReductionFrame]
) -> None:
    """Grow each arriving equation instance out of the atom it is an instance
    OF, and pulse that atom to say it fired.

    The equation is already on screen -- it is an atom of the program, drawn in
    the box of the space it lives in -- and the instance beside the call is that
    same atom being applied. Drawn as two independent things, the reader sees
    one equation twice and a second copy fading in beside the first, with
    nothing saying they are the same. Named as a BIRTH rather than as one
    identity, because both are on screen at once and a frame cannot hold one
    node twice: ``emerges`` opens the instance from a point at the equation and
    carries it to its own place, which is what a shared element transition does
    when the element it comes from stays where it is.

    The pulse is a beat on the equation's own nodes, peaking in the middle of
    the step and gone by the end of it, so a settled drawing is untouched and
    the only thing the firing does is happen.

    Runs after `_rekey`, on final keys, because ``emerges`` is read by them.
    Nodes are paired between the two by their path inside the term: the
    instance and the equation are the same term, so the paths correspond
    exactly.
    """

    def path_of(node: dict[str, Any]) -> str:
        return ".".join(str(step) for step in node.get("at") or ())

    for index in range(1, len(frames)):
        if index >= len(semantic_frames):
            break
        pairs = instances_of(semantic_frames[index])
        if not pairs:
            continue
        frame = frames[index]
        before = frames[index - 1]
        standing = {node["key"] for node in before["nodes"]}
        emerges = dict(before.get("emerges") or {})
        grew = False
        for instance, stored in pairs:
            arriving = [node for node in frame["nodes"] if node.get("cell") == instance]
            # Only an instance that is ARRIVING has anywhere to come from. One
            # already on screen is the same instance a step later, and it stays
            # where it is.
            if not arriving or any(node["key"] in standing for node in arriving):
                continue
            equation = [node for node in before["nodes"] if node.get("cell") == stored]
            if not equation:
                continue
            origins = {path_of(node): node["key"] for node in equation}
            for node in arriving:
                origin = origins.get(path_of(node))
                if origin is None:
                    continue
                emerges[node["key"]] = origin
                grew = True
            for node in frame["nodes"]:
                if node.get("cell") == stored:
                    node["firing"] = True
        if grew:
            before["emerges"] = emerges


def _propagation_trails(
    semantic_frames: list[ReductionFrame], frames: list[dict[str, Any]]
) -> None:
    """Link a value the last rewrite CARRIED ON to the binding that takes it.

    A binding is not always the first thing that happened to its value. An
    equation's body can leave a value standing inside the next call --
    `(= (f3 $f $n) (if (== $n 0) finish (f4 $f $n)))` puts `$f`'s value in the
    `f4` call before that call is matched at all -- and the step after binds it
    from there. Drawn as two unrelated transfers that reads as the value
    appearing twice; drawn as a hop and then another hop, it reads as the
    propagation it is.

    Two separate claims have to hold, and the link is only drawn when both do.
    The earlier rewrite must have CARRIED the value on, which is read off the
    equation's own body rather than searched for: `carried` says where each
    bound value stands in the term the rewrite produces
    [see `analysis.Rewrite.carried`]. And the node the later binding leaves
    must be the node the earlier one left, which is the key the frames were
    reconciled under. Together those say the value reached here by being
    carried: a node inside a redex survives the rewrite only by being written
    into the body, and one that did not survive gets a new key and no hop.

    The node's POSITION is deliberately not the link. Between the two
    rewrites the term reduces around the value -- the `if` above collapses to
    its branch -- so `$f` moves from `[3,1]` of the body to `[1]` of the whole
    term while remaining the same value, put there by the same rewrite. Keying
    on the path found two of these in the whole corpus; keying on the identity
    the animation already maintains finds them where they are
    [measured 2026-09-03, ai-tmp/probe_trails.py].

    One hop back, not the whole history. A value threaded through a fold
    propagates at every step, and a frame carrying thirty ghosts says less
    than a frame carrying one. Each frame shows the hop it just made, so
    following the animation still follows the whole chain.
    """
    carried_on: dict[str, dict[str, Any]] = {}
    for semantic, frame in zip(semantic_frames, frames, strict=True):
        drawn = {str(node.get("key", "")) for node in frame["nodes"]}
        # A node the frame stopped drawing ends its chain. Keeping the entry
        # would let a key minted again later inherit a hop from a node that is
        # not the one it names.
        carried_on = {key: hop for key, hop in carried_on.items() if key in drawn}
        records = [
            record
            for record in frame.get("substitutions", ())
            if record.get("phase", "transfer") == "transfer"
        ]
        for record in records:
            hop = carried_on.get(str(record.get("sourceKey", "")))
            if hop is not None and hop["value"] == record["value"]:
                record["trail"] = [hop]
        if not records:
            continue
        # What this frame's rewrites carry on, held at the ORIGIN of the same
        # match: the ghost is drawn where the value was picked up, which is
        # the place it will have left by the time the next hop is drawn.
        # The FIRST hop of each value, which is the one whose source names the
        # node in the call it was picked up from. A value now fills the
        # equation's holes one after another, each hop leaving the hole the one
        # before it filled, so the last hop's source is a hole rather than the
        # place the value came from and a ghost left there points at the wrong
        # thing. A dict comprehension keeps the LAST, so this is built the other
        # way round.
        origins: dict[tuple[str, str], dict[str, Any]] = {}
        for record in records:
            origins.setdefault(
                (str(record.get("cell", "")), str(record.get("variable", ""))), record
            )
        carried_on = dict(carried_on)
        for group in binding_groups(semantic):
            for entry in group["carried"]:
                record = origins.get((str(group["from"]), entry["variable"]))
                if record is None or not record.get("sourceKey"):
                    continue
                carried_on[str(record["sourceKey"])] = {
                    "x": record["originX"],
                    "y": record["originY"],
                    "value": record["value"],
                    "role": record.get("role", "symbol"),
                    "width": record.get("originWidth", 28.0),
                    "scale": record.get("scale", 1.0),
                }
                for landing in records:
                    if landing["cell"] == record["cell"] and landing["variable"] == record["variable"] and landing.get("targetKey"):
                        carried_on[str(landing["targetKey"])] = carried_on[str(record["sourceKey"])]


def _active_slots(semantic: ReductionFrame) -> set[str]:
    """The slots the call being reduced occupies in one frame."""
    if semantic.focus is None or semantic.slots is None:
        return {slot.split("~", 1)[0] for slot in (semantic.slots or ())}
    offset, count = semantic.focus
    return {
        slot.split("~", 1)[0] for slot in semantic.slots[offset : offset + count]
    }


def _fade(node: dict[str, Any], strength: float) -> None:
    """Sink one node toward the canvas, so it recedes rather than vanishing.

    The fade is folded into the node's OWN colours rather than carried as a
    separate opacity, because every placement either renderer builds already
    reads these, and a fade that only one of them applied would put a dim
    atomspace in the browser and a bright one in the GIF.
    """
    node["fill"] = lerp_color(CANVAS_BG, node["fill"], strength)
    node["border"] = lerp_color(CANVAS_BG, node["border"], strength)
    node["textColor"] = lerp_color(CANVAS_BG, node["textColor"], strength)
    node["borderOpacity"] = node["borderOpacity"] * strength


def _tray_origins(
    frames: list[dict[str, Any]],
    trays: list[dict[str, Any] | None],
) -> None:
    """Note where each newly arriving answer was standing a frame ago.

    An answer comes off the line: it travels from the call it came out of down
    into the belt. The call is the head whose SLOT the item is named for, which
    is why the search is by slot and not by key: a key is renamed by `_rekey`
    and moved by `_anchored`, and a slot is neither, so this reads the same
    call whenever it runs. It runs last, once positions are final, because an
    origin read before those passes names a point the drawing never shows.
    """
    for index, tray in enumerate(trays):
        if tray is None or index == 0:
            continue
        was = {item["key"] for item in (trays[index - 1] or {}).get("items", ())}
        for item in tray["items"]:
            if item["key"] in was:
                continue
            wanted = str(item["key"]).split("#")[0]
            standing = [
                node
                for node in frames[index - 1]["nodes"]
                if node.get("parent") is None and str(node.get("slot", "")) == wanted
            ]
            # Exactly one, or none at all. A hyperpose fans one call into
            # several heads that SHARE its slot -- they are told apart by cell,
            # which carries the branch, and an answer's key carries only the
            # slot and its lane. So when more than one head answers to this
            # name the drawing cannot say which of them the value came out of,
            # and an arrow from the wrong branch is a claim the run never made.
            if len(standing) != 1:
                continue
            origin = standing[0]
            item["originX"] = origin["x"]
            item["originY"] = origin["y"]


def _anchored(frames: list[dict[str, Any]]) -> None:
    """Hold a form still where the rewrite did not move it.

    Every frame is laid out on its own, and a tidy layout centres a node over
    its children, so rewriting one subtree moves its ancestors and everything
    under them with it. Over `ch05/04-specialize.metta`, 2,928 surviving nodes
    moved on the 243 transitions that change structure, a median of 55 pixels
    and up to 428 -- and almost all of that is the whole form sliding rather
    than anything inside it rearranging. Each form is therefore put back where
    its surviving nodes were, and what still moves is what the rewrite really
    did move [measured 2026-09-04].

    The MEDIAN offset, not the mean: a form where half the nodes were replaced
    should follow the half that stayed rather than being dragged halfway toward
    the ones that arrived.

    Each frame is anchored to the frame before it AFTER that one was anchored,
    so the whole run holds one thread rather than each step correcting against
    a position the drawing never showed.

    Bounded by the box the form is in, because holding still is a preference
    and staying inside your own space is not: chaining the offsets unbounded
    carried one form 1,528 units from where it started and took nodes outside
    every region from 100 to 1,665 of 59,770 [measured 2026-09-04].

    The box is the one the step SAYS the form is in, taken from `_hugged`, not
    the smallest box the form is seen to sit inside. A box is clipped to the
    room it was allocated, so a form overflowing its container sits inside no
    box at all, and reading the bound off geometry left 904 of 2,794 forms
    unbounded and chained 3,467 nodes off a 3,011-wide stage, one of them to
    x=12,418 [measured 2026-09-05, `13-patrick_iterate_quad.metta`].
    """
    holders = [frame.pop(_HOLDERS, {}) for frame in frames]
    if len(frames) < 2:
        return
    previous = {node["key"]: (node["x"], node["y"]) for node in frames[0]["nodes"]}
    for frame, holder in zip(frames[1:], holders[1:], strict=True):
        staying: dict[str, list[tuple[float, float]]] = {}
        extents: dict[str, list[float]] = {}
        for node in frame["nodes"]:
            cell = str(node.get("cell", ""))
            was = previous.get(node["key"])
            if was is not None:
                staying.setdefault(cell, []).append(
                    (node["x"] - was[0], node["y"] - was[1])
                )
            half = float(node.get("width", 0.0)) / 2
            box = extents.get(cell)
            edges = (node["x"] - half, node["y"] - _ROW_HALF,
                     node["x"] + half, node["y"] + _ROW_HALF)
            if box is None:
                extents[cell] = list(edges)
            else:
                box[0] = min(box[0], edges[0])
                box[1] = min(box[1], edges[1])
                box[2] = max(box[2], edges[2])
                box[3] = max(box[3], edges[3])
        rooms = {
            str(record["key"]): (
                float(record["x"]),
                float(record["y"]),
                float(record["x"]) + float(record["width"]),
                float(record["y"]) + float(record["height"]),
            )
            for record in frame.get("regions", ())
        }
        offsets: dict[str, tuple[float, float]] = {}
        for cell, moves in staying.items():
            wanted = (
                statistics.median([dx for dx, _dy in moves]),
                statistics.median([dy for _dx, dy in moves]),
            )
            offsets[cell] = _within(
                wanted, extents.get(cell), rooms.get(holder.get(cell, ""))
            )
        for node in frame["nodes"]:
            offset = offsets.get(str(node.get("cell", "")))
            if offset is None:
                continue
            node["x"] -= offset[0]
            node["y"] -= offset[1]
        previous = {node["key"]: (node["x"], node["y"]) for node in frame["nodes"]}


#: Half the height a node occupies, for measuring what a form covers.
_ROW_HALF = 11.0

#: Where a frame carries which box each of its cells is in, between `_hugged`
#: working it out and `_anchored` reading it. `_anchored` takes it off every
#: frame it is given, so it never reaches a payload or a renderer.
_HOLDERS = "__holders"


def _within(
    wanted: tuple[float, float],
    extent: list[float] | None,
    box: tuple[float, float, float, float] | None,
) -> tuple[float, float]:
    """As much of ``wanted`` as leaves this form inside the box holding it.

    A form with no box to be held in is left where the layout put it, which is
    an offset of NOTHING. Returning ``wanted`` there is what took a form off
    the stage: the offset is subtracted from every node in the form, so handing
    back the full offset is the largest move available, not the absence of one.
    """
    if extent is None or box is None:
        return (0.0, 0.0)
    return (
        _kept(wanted[0], extent[0], extent[2], box[0], box[2]),
        _kept(wanted[1], extent[1], extent[3], box[1], box[3]),
    )


def _kept(
    wanted: float, near: float, far: float, low: float, high: float
) -> float:
    """``wanted`` on one axis, kept between the two edges of the box.

    The offset is subtracted, so it may not exceed ``near - low`` without
    pushing the near edge out of the box, nor fall below ``far - high`` without
    pushing the far edge out.

    A form WIDER than its box has those two the wrong way round: no offset
    keeps both edges in. It is centred on the box instead, which is the
    midpoint of the impossible interval, so a form that overflows its container
    overflows it evenly rather than being jammed against one edge.
    """
    lowest, highest = far - high, near - low
    if lowest > highest:
        return (lowest + highest) / 2
    return min(max(wanted, lowest), highest)


#: Below this, framing the whole drawing is not worth doing. A node is 22 units
#: tall and its label 12, so at a quarter size the text is three units high and
#: the picture says nothing: `ch15/01-mutex_and_transaction.metta` puts a
#: 45-unit `&temp` box 1,450 units past `&self`, and framing all 3,200 units of
#: that drew the graph at 0.25 [measured 2026-09-04]. A drawing that still fits
#: above this is framed whole, which is nearly every one of them.
FOCUS_BELOW = 0.6


def _acting(frame: dict[str, Any]) -> tuple[float, float, float, float] | None:
    """What the rewrite is happening TO, or None when nothing is reducing.

    Semantic focusing: when a drawing is too big to read whole, what matters is
    where the step is, and an atom off screen is not lost -- it is just not what
    is being watched. The call that is reducing and the equation it matched are
    the two halves of a substitution, so they are what the camera holds; the
    space around them is not, because a space is as wide as everything it ever
    stored [source: Furnas 1986, "Generalized Fisheye Views", which calls this
    the degree of interest].
    """
    live = [node for node in frame["nodes"] if node.get("active")]
    if not live:
        return None
    span: list[float] | None = None
    def take(edges: tuple[float, float, float, float]) -> None:
        nonlocal span
        span = list(edges) if span is None else [
            min(span[0], edges[0]), max(span[1], edges[1]),
            min(span[2], edges[2]), max(span[3], edges[3]),
        ]
    for node in live:
        take(_extent(node))
    # And the equation THIS call is being matched against, which is the other
    # half of what is being watched. Its own box, not the space it sits in, and
    # not every rule box on the turn: a program matching two calls at once has
    # two, and framing both is framing the picture again.
    matching = {f"rule:{str(node.get('cell', ''))}" for node in live}
    for record in frame.get("regions") or ():
        if str(record.get("key", "")) not in matching:
            continue
        box = (
            float(record["x"]),
            float(record["x"]) + float(record["width"]),
            float(record["y"]),
            float(record["y"]) + float(record["height"]),
        )
        take(box)
    assert span is not None
    return (span[0], span[1], span[2], span[3])


def _fitted_cameras(
    frames: Sequence[dict[str, Any]],
    stage: tuple[float, float],
    inset: float,
    release: float | None = None,
) -> None:
    """Frame each turn on what it holds, pulling out at once and easing in.

    The arrangement is ONE drawing for the whole run -- the boxes divide the
    stage once and a form keeps its place -- so this is a camera over it rather
    than a second layout. Everything it does is a similarity: nothing moves
    relative to anything else, the picture is simply framed closer or wider.

    Fitting every frame exactly is what jitters. `!(fact 4)` needs 894 units of
    width for the fifteen frames that show the matched equation beside the call
    and about 400 for the other twenty-five, and it crosses between them five
    times [measured 2026-09-02, ai-tmp/probe_reserved.py]; snapping each way is
    five twitches. Easing only the way IN turns that into one pull-back as the
    term grows and one push-in as it collapses, and the pull-out stays instant
    because a camera that eased outward would crop.

    The belt owns the bottom of the stage and is drawn outside the camera, so
    the room to frame in is the stage less its band.
    """
    eased = CAMERA_RELEASE if release is None else release
    usable = (max(1.0, stage[0]), max(1.0, stage[1] - inset))
    spans: list[tuple[float, float, float, float] | None] = []
    fits: list[float] = []
    #: The last framing the action asked for, so a frame with nothing active
    #: keeps it instead of showing the whole drawing again.
    held: tuple[float, float, float, float] | None = None
    for frame in frames:
        span: list[float] = []
        for record in frame.get("regions") or ():
            edges = (
                float(record["x"]),
                float(record["x"]) + float(record["width"]),
                float(record["y"]),
                float(record["y"]) + float(record["height"]),
            )
            span = list(edges) if not span else [
                min(span[0], edges[0]), max(span[1], edges[1]),
                min(span[2], edges[2]), max(span[3], edges[3]),
            ]
        for node in frame["nodes"]:
            left, right, top, bottom = _extent(node)
            span = [left, right, top, bottom] if not span else [
                min(span[0], left), max(span[1], right),
                min(span[2], top), max(span[3], bottom),
            ]
        if not span:
            spans.append(None)
            fits.append(MAX_ZOOM)
            continue
        whole = min(
            MAX_ZOOM,
            usable[0] / max(1e-6, span[1] - span[0]),
            usable[1] / max(1e-6, span[3] - span[2]),
        )
        # Whole while it can still be read, and only otherwise on the action.
        # A frame with nothing active -- an answer, a pause between calls --
        # HOLDS the last framing rather than pulling all the way out: pulling
        # out is what the camera does when a drawing outgrows the view, and
        # doing it the moment a call answers threw the picture away at exactly
        # the moment there was something to see [reported 2026-09-05].
        if whole < FOCUS_BELOW:
            acting = _acting(frame) or held
            if acting is not None:
                held = acting
                span = list(acting)
                whole = min(
                    MAX_ZOOM,
                    usable[0] / max(1e-6, span[1] - span[0]),
                    usable[1] / max(1e-6, span[3] - span[2]),
                )
        spans.append((span[0], span[1], span[2], span[3]))
        fits.append(whole)
    for frame, scale, span in zip(frames, released(fits, eased), spans, strict=True):
        if span is None:
            frame["viewport"] = {"scale": 1.0, "panX": 0.0, "panY": 0.0}
            continue
        left, right, top, bottom = span
        frame["viewport"] = {
            "scale": scale,
            "panX": (usable[0] - (right - left) * scale) / 2 - left * scale,
            "panY": (usable[1] - (bottom - top) * scale) / 2 - top * scale,
        }

def _target_fills(frames: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Per frame and key, the colour that key's node is on its way to.

    The next frame in which the key is drawn with DIFFERENT text, which is
    where a value that is moving lands. Read in ONE backward pass rather than
    by searching every later frame for every node: the search was
    frames squared times nodes squared, 4.4 million generator steps and 35 of
    a 43-second drawing on `ch22/05-fibadd.metta`, which the small-step walk
    took from 10 frames to 305 [measured 2026-09-03,
    ai-tmp/profile_draw.py].

    Going backwards, a key's answer is the nearest later frame's fill when the
    text there differs, and otherwise the answer that later frame already got,
    because a run of frames holding the same text all land in the same place.
    """
    answers: list[dict[str, str]] = [{} for _ in frames]
    pending: dict[str, str] = {}
    seen: dict[str, str] = {}
    later: dict[str, str] = {}
    for index in range(len(frames) - 1, -1, -1):
        drawn: dict[str, dict[str, Any]] = {}
        for node in frames[index]["nodes"]:
            drawn.setdefault(str(node["key"]), node)
        target = answers[index]
        for key, node in drawn.items():
            text = str(node["text"])
            if key in seen and seen[key] != text:
                landing = later[key]
            else:
                landing = pending.get(key)
            if landing is not None:
                target[key] = landing
        for key, node in drawn.items():
            pending[key] = target.get(key)
            seen[key] = str(node["text"])
            later[key] = str(node["fill"])
    return answers


#: What a state cell is made with, named it with, and written with. A cell is
#: a VALUE in this engine and `bind!` is what gives one a name, so a drawing
#: that wants to say what a name holds has to read all three.
_MAKES_STATE = "new-state"
_NAMES_STATE = "bind!"
_WRITES_STATE = "change-state!"


def _state_values(
    semantic_frames: Sequence[ReductionFrame],
) -> list[dict[str, str]]:
    """Per frame, what each named state cell holds.

    A state cell is the one thing on screen whose value is not written on it:
    `state` is drawn as the word `state` whatever it holds, and the only way to
    know is to have watched the writes go by. So they are watched.

    Read from the RUN and not asked of the engine. Asking would answer what the
    cell holds now, at the end, and put that on every frame including the ones
    before it was written; the frames say when each write happened, which is
    the thing worth showing. A cell whose write is not on screen gets no value
    rather than a guessed one.
    """
    values: dict[str, str] = {}
    per_frame: list[dict[str, str]] = []
    for index, semantic_frame in enumerate(semantic_frames):
        forms = list(semantic_frame.frontier)
        # A name for a cell, which is what makes it findable at all.
        for atom in forms:
            named = _binds_state(atom)
            if named is not None and named[0] not in values:
                values[named[0]] = named[1]
        per_frame.append(dict(values))
        # A write counts once it is GONE, because that is the frame in which
        # the engine answered it and the cell holds what it wrote.
        following = (
            {str(atom) for atom in semantic_frames[index + 1].frontier}
            if index + 1 < len(semantic_frames)
            else set()
        )
        for atom in forms:
            written = _writes_state(atom)
            if written is not None and str(atom) not in following:
                values[written[0]] = written[1]
    return per_frame


def _binds_state(atom: Atom) -> tuple[str, str] | None:
    """`(bind! NAME (new-state VALUE))`, as the name and the value."""
    if not isinstance(atom, Expression) or len(atom.children) != 3:
        return None
    head, name, made = atom.children
    if str(head) != _NAMES_STATE or isinstance(name, Expression):
        return None
    if (
        not isinstance(made, Expression)
        or len(made.children) != 2
        or str(made.children[0]) != _MAKES_STATE
    ):
        return None
    return str(name), str(made.children[1])


def _writes_state(atom: Atom) -> tuple[str, str] | None:
    """`(change-state! NAME VALUE)`, as the name and the value."""
    if not isinstance(atom, Expression) or len(atom.children) != 3:
        return None
    head, name, value = atom.children
    if str(head) != _WRITES_STATE or isinstance(name, Expression):
        return None
    return str(name), str(value)


def _function_names(semantic_frames: Sequence[ReductionFrame]) -> set[str]:
    """Every name the program writes an EQUATION for.

    A function is a thing the program can DO, and that is what an equation
    says. A type declaration is not one: `(: Atom Type)` says what `Atom` is,
    not that it reduces, so a program that declares its types does not turn
    every type into a function.

    Read from what is on screen rather than asked of the engine, and that is a
    decision rather than an oversight. `is-function` is a TYPE predicate --
    `(is-function (-> Number Number))` is True and `(is-function fact)` is
    False -- so it does not answer this. `(origin-of fact)` does, answering
    `(equation <module>)` where `(origin-of the-answer)` answers nothing, but
    only in a space that has `lib_reflect` in it, and importing a library into
    the space being drawn puts the library's own atoms on the canvas beside the
    program's [the mistake `analysis._register` documents]. The equations are
    drawn, so reading them costs nothing and claims nothing the drawing does
    not already show.
    """
    names: set[str] = set()
    for semantic_frame in semantic_frames:
        for atom in semantic_frame.frontier:
            if not isinstance(atom, Expression):
                continue
            children = atom.children
            if len(children) < 2 or str(children[0]) != "=":
                continue
            head = children[1]
            if isinstance(head, Expression) and head.children:
                head = head.children[0]
            if not isinstance(head, Expression):
                names.add(str(head))
    return names



def _firings(
    per_frame: Sequence[Sequence[Mapping[str, Any]]], style: str = "rule"
) -> list[dict[str, int]]:
    """Which firing each box is, frame by frame, for boxes that fire twice or more.

    A box present in a frame and absent in the one before has just begun, so
    counting those beginnings counts the firings. A recursion matches its
    equation again at every level and the box is drawn in the same place each
    time -- the side is chosen once per call, deliberately, because a box that
    moves between frames reads as motion the program did not make
    [docs/journal/2026-09-03] -- so the count is the only thing that can say a
    firing is the third rather than the first.

    A box that fires once is left out: a program matching one equation once has
    nothing to count and should not be made to look as though it has.
    """
    begun: dict[str, int] = {}
    before: set[str] = set()
    turns: list[dict[str, int]] = []
    for regions in per_frame:
        present = {
            region["key"] for region in regions if region.get("style") == style
        }
        turn: dict[str, int] = {}
        for key in present:
            if key not in before:
                begun[key] = begun.get(key, 0) + 1
            turn[key] = begun[key]
        before = present
        turns.append(turn)
    for turn in turns:
        for key in list(turn):
            if begun.get(key, 0) < 2:
                del turn[key]
    return turns

def reduction_graph_frames(
    semantic_frames: Sequence[ReductionFrame],
    motion: SubstitutionMotion,
    *,
    min_scale: float | None = None,
    max_growth: float | None = None,
    camera_release: float | None = None,
    drift: float | None = None,
    effort: float | None = None,
) -> list[dict[str, Any]]:
    """Build graph frames with value origins and variable-hole destinations.

    Takes the FRAMES rather than the Reduction, because the direct GIF path
    animates a list of frames and used to carry its own copy of this whole
    body. The copy drifted the moment either side changed: widths were
    reserved, keys became identities and a rewrite grew its added half in one
    renderer while the other still morphed by path.
    """

    # Which forms ever fire, so the ones that never do can be laid out as the
    # space the calls run in rather than as calls waiting their turn.
    fires = _firing_slots(semantic_frames)

    functions = _function_names(semantic_frames)

    def built(reservations: list[dict[str, float] | None]) -> list[dict[str, Any]]:
        frames: list[dict[str, Any]] = []
        for semantic_frame, reserved in zip(
            semantic_frames, reservations, strict=True
        ):
            frame = trace_frame(
                tuple(canonical_atom(atom) for atom in semantic_frame.frontier),
                answer=semantic_frame.kind == "answer",
                active=semantic_frame.kind not in ("query", "answer"),
                reserved=reserved,
                focus=semantic_frame.focus,
                slots=semantic_frame.slots,
                scales=_frame_scales(semantic_frame, fires),
                functions=functions,
            )
            frames.append(frame)
        return frames

    # Measured first, then laid out again against the widths that measurement
    # found, because a slot's width is only knowable once every frame sharing
    # its shape has been measured.
    frames = built([None] * len(semantic_frames))
    reservations = _reserved_widths(frames)
    if any(reservation is not None for reservation in reservations):
        frames = built(reservations)
    # What a state cell holds, on the node that names it. A cell is drawn as
    # its name whatever it holds, so this is the one thing on screen a reader
    # cannot see by looking at it.
    for frame, values in zip(frames, _state_values(semantic_frames), strict=True):
        if not values:
            continue
        for node in frame["nodes"]:
            held = values.get(str(node.get("name", "")))
            if held is not None:
                node["state"] = held
    # While keys are still paths, because a path is what says which head a node
    # belongs to, and a head's slot has to be reserved before the camera is
    # fitted to what the frames will actually show.
    # The belt is drawn outside the camera and owns the bottom of the stage, so
    # the program above it is packed and then fitted into what is left rather
    # than behind it.
    trays = [_tray_view(semantic.collected) for semantic in semantic_frames]
    reserved_band = max(
        (tray["height"] for tray in trays if tray is not None), default=0.0
    )
    inset = 0.0 if reserved_band == 0 else reserved_band + 2 * TRAY_MARGIN
    # While keys are still paths, because a path is what says which head a node
    # belongs to, and the arrangement has to be settled before the camera is
    # fitted to what the frames will actually show.
    drawn = _stage(
        frames, semantic_frames, inset, min_scale, max_growth, drift, effort
    )
    growth = drawn[0] / STAGE_WIDTH
    if growth > 1.0:
        for tray in trays:
            if tray is not None:
                _magnify_tray(tray, growth)
    for frame in frames:
        frame["stage"] = {"width": drawn[0], "height": drawn[1]}
    # Which firing each rule box is. A recursion matches its equation again at
    # every level, and the box lands in the same place each time, so without the
    # count the four firings of `!(fact 3)` are one event drawn four times.
    for frame, turn in zip(
        frames, _firings([frame.get("regions") or [] for frame in frames]), strict=True
    ):
        if not turn:
            continue
        for region in frame.get("regions") or []:
            at = turn.get(region["key"])
            if at is not None:
                region["label"] = f"{region.get('label', '')} {at}".strip()
    # Where each arriving answer comes FROM, read while keys are still the
    # program slots that say it. After _rekey a key is an identity minted for
    # the alignment, so a name like "h2" is no longer there to look up.
    for frame, tray in zip(frames, trays, strict=True):
        if tray is not None:
            frame["tray"] = tray
    # Before anything below reads a key: the passes that follow pair frames by
    # key, and a path is only a key while the shape holds still.
    # While a key is still a PATH, which is the only window where the run's
    # record of where it rewrote can be matched against one.
    _mark_rewrites(frames, semantic_frames)
    _rekey(frames, semantic_frames)
    # After it, because this adds to what `_rekey` wrote and has to speak in
    # the identities `_rekey` minted.
    _grown_from_equations(frames, semantic_frames)
    holders = [frame.get(_HOLDERS, {}) for frame in frames]
    _anchored(frames)
    roots, places, _ = program_regions(semantic_frames)
    parents = {child.key: region.key for root in roots for region in root.walk() for child in region.children}
    for frame, holder, places_here in zip(frames, holders, places, strict=True):
        nodes = {node["key"]: holder[_cell_of(node)] for node in frame["nodes"] if _cell_of(node) in holder}
        for cell, region in holder.items():
            semantic_region = places_here.get(cell)
            if semantic_region is not None and region == f"{semantic_region}/{cell}":
                parents[region] = parents.get(semantic_region, semantic_region)
        frame["containment"] = {"nodes": nodes, "parents": parents}
        contents = []
        for node in frame["nodes"]:
            left, right, top, bottom = _extent(node)
            contents.append((nodes.get(node["key"]), (left, top, right, bottom)))
        frame["regions"] = fit_regions(frame.get("regions", []), parents, contents)
    # Where each arriving answer comes FROM, read once every pass that moves a
    # node has run, so the belt points at the call as the frame draws it.
    _tray_origins(frames, trays)
    _fitted_cameras(frames, drawn, inset, camera_release)
    # The belt lives in stage coordinates, so an arrival's origin is converted
    # once the camera that will actually be shown is known.
    for frame in frames:
        tray = frame.get("tray")
        if tray is None:
            continue
        viewport = frame["viewport"]
        for item in tray["items"]:
            if "originX" not in item:
                continue
            item["originX"] = viewport["panX"] + viewport["scale"] * item["originX"]
            item["originY"] = viewport["panY"] + viewport["scale"] * item["originY"]
    fills = _target_fills(frames)
    for semantic_frame, frame, target_fills in zip(
        semantic_frames, frames, fills, strict=True
    ):
        frame["substitutions"] = list(
            geometry_records(
                binding_groups(semantic_frame),
                frame["nodes"],
                motion=motion,
                target_fills=target_fills,
            )
        )
    _propagation_trails(semantic_frames, frames)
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
    <filter id="mg-activation-glow" x="-50%" y="-50%" width="200%" height="200%"
            color-interpolation-filters="sRGB">
      <feMorphology id="mg-activation-expand" in="SourceGraphic" operator="dilate"
                    radius="0" result="expanded"/>
      <feGaussianBlur id="mg-activation-blur" in="expanded" stdDeviation="0"/>
    </filter>
  </defs>
  <rect id="mg-canvas" x="0" y="0" width="800" height="440" fill="{CANVAS_BG}"/>
  <g id="mg-viewport">
    <g id="mg-regions"></g>
    <g id="mg-halo"></g>
    <g id="mg-edges"></g>
    <g id="mg-nodes"></g>
    <g id="mg-substitutions"></g>
  </g>
  <g id="mg-tray"></g>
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
    return template.replace(
        _TRACE_PAYLOAD_MARKER, _safe_json(compacted(payload)), 1
    )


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
            query, _skipped = prepare_source_query(scratch, source)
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
