"""Purpose: generate the self-contained structural MeTTa editor port.
The browser owns editing, serialization, drawing, playback, and GIF export.
Evaluation stays on the supplied PeTTa engine and is only available when the
page is hosted by pettagrapher.serve, and so does every PLACEMENT decision a
reduction makes: during playback the page draws the placement that travels
with the trace rather than deciding one of its own.
Assumes: a trace payload carries one blocks record per frame, in frame order,
with the editor's own frame at the front carrying none.
Guarantees: graph and block rendering follow the current MeTTaLingo editor;
Play adopts the reduction scene into that same canvas, while every evaluation
and data-driven visual mapper stays on PeTTa. One block is drawn from one atom
identically here and in `blocks._build`, which
tests/test_graph_parity.py::test_block_geometry_matches_between_python_and_the_editor
runs both ways and compares. The Blocks transition reads the same named
animation curves the GIF reads, through one sampler, so a lane cannot quietly
morph on a different clock.
Decides: the panel FITS the stage rather than panning across it, because the
stage carries furniture that has to stay on screen -- the answer belt along its
bottom and each space's name along the top of its box -- and any resting zoom
crops exactly those two edges.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/editor.ts; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
[source: https://github.com/pbeshai/d3-interpolate-path/blob/293005eccefffaeff7b132a7c49ebd6f5e187c0f/src/interpolatePath.js; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
[source: https://github.com/w3c/csswg-drafts/blob/8fe035fe18fe98a62becff96df0e55dc3a5c1033/css-view-transitions-1/Overview.bs#L145-L154; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
[source: https://github.com/material-components/material-components-android/blob/ac7e18efeefb331850c561faf9ab8bf81d27ba68/lib/java/com/google/android/material/transition/MaterialSharedAxis.java#L30-L38; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements:
    - The BLOCKS lane draws no propagation hop. Saying that a value a later
      binding takes is the value an earlier rewrite carried there needs the
      two drawings of it to be the same drawing, and this lane pairs glyphs by
      their structural path, so a value that MOVED is a different glyph to it.
      The graph lane has that identity because `anim._rekey` reconciles frame
      to frame and `anim._carry_values` feeds it `ReductionFrame.moves`; the
      blocks lane would need the same reconciliation, which is a change to how
      it morphs rather than an addition to what it draws. The trace lane the
      editor embeds IS the player, so a hop is on screen there.
"""

from __future__ import annotations

import html
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from metta import Space

from .anim import (
    _OKLAB_INTERPOLATION_SCRIPT,
    frames_payload,
    reduction_payload,
    reduction_template,
    trace_payload,
)
from .color import (
    ASYNC,
    CONTROL,
    JOIN,
    OPERATORS,
    PARALLEL,
    region_style_records,
    role_style_records,
)
from .completions import STDLIB
from .model import Graph, atom_to_graph
from .reduction import Reduction, ReductionFrame
from .serialize import parse_program, parse_program_tops, split_directives, to_json
from .settings import (
    DEFAULT_GRAPHER_SETTINGS,
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    override_settings,
    require_grapher_settings,
    settings_from_space,
)
from .substitution import SUBSTITUTION_SCRIPT, SubstitutionMotion

_EDITOR_STYLE = r"""
:root { color-scheme: dark; --bg: #0d1117; --panel: #161b22; --panel-raised: #1c222b;
  --canvas: #1b1d23; --line: #30363d; --line-soft: #252b34; --text: #e6edf3;
  --muted: #8b949e; --accent: #58a6ff; --accent-soft: #1f3b5b; --danger: #f85149;
  }
* { box-sizing: border-box; }
html, body { min-height: 100%; }
body { margin: 0; background: var(--bg); color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
button, input, textarea, select { font: inherit; }
button { border: 1px solid var(--line); border-radius: 6px; background: #21262d;
  color: var(--text); padding: 6px 10px; cursor: pointer; transition: 120ms ease;
  transition-property: background, border-color, color, opacity; }
button:hover { border-color: #526071; background: #29313b; }
button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent);
  outline-offset: 2px; }
button:disabled { cursor: default; opacity: 0.45; }
/* A definite height, so the studio row's `1fr` resolves against the WINDOW
   rather than against its own content. With only a minimum, a tall sidebar
   grew the row, the row grew the page, and the whole app scrolled behind a
   canvas that was supposed to fill the window. A window too short for the
   minimums still scrolls, which is the right fallback. */
/* Every FLEXIBLE row here has a minimum of zero, and that is the whole point.
   A grid row whose item demands more than the row can give does not shrink it:
   the item overflows the row and, if it is positioned, paints over whatever is
   below. That is what hid the playback buttons -- the drawing area asked for
   430px inside a row that had 378px to give, so it covered the transport bar
   underneath it, and Play and Prev were simply gone. It showed up on programs
   with long source because the source panel is sized from the program and left
   the studio at its floor. So the rows that CAN give way (the studio, and the
   drawing area inside it) give way, and the rows that cannot (the transport,
   the source panel) always get their room. */
.pe-shell { height: 100vh; display: grid; grid-template-rows: 58px minmax(0, 1fr) auto; }
.pe-appbar { display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 0 16px; border-bottom: 1px solid var(--line); background: #12171e; }
.pe-brand { min-width: 0; display: flex; align-items: center; gap: 11px; }
.pe-brand-mark { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 9px;
  color: #dbeafe; background: linear-gradient(145deg, #284f79, #192c43); border: 1px solid #3e648c;
  box-shadow: inset 0 1px #ffffff12, 0 5px 18px #00000032; }
.pe-brand-mark svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.5; }
.pe-brand-copy { min-width: 0; }
.pe-brand-copy h1 { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 14px; line-height: 1.25; font-weight: 650; }
.pe-brand-copy small { display: block; margin-top: 2px; color: var(--muted); font-size: 10px;
  letter-spacing: 0.06em; text-transform: uppercase; }
.pe-runtime { display: inline-flex; align-items: center; gap: 7px; color: #a9b4c0; font-size: 11px; }
.pe-runtime::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #3fb950;
  box-shadow: 0 0 0 3px #3fb95018; }
.pe-studio { min-height: 0; display: grid; grid-template-columns: 184px minmax(0, 1fr);
  overflow: hidden; background: var(--canvas); }
/* On a window too short for the tools AND a usable list, the SIDEBAR scrolls
   rather than crushing the list to a few rows. */
.pe-sidebar { position: relative; z-index: 4; min-width: 0; min-height: 0; overflow: auto; padding: 12px 10px;
  border-right: 1px solid var(--line); background: #141920; box-shadow: 6px 0 20px #00000018; }
.pe-view-switch { display: grid; grid-template-columns: 1fr 1fr; margin-bottom: 16px; padding: 3px;
  border: 1px solid var(--line); border-radius: 8px; background: #0f141a; }
.pe-view-switch button { border: 0; padding: 7px 5px; background: transparent; color: var(--muted);
  font-size: 11px; font-weight: 650; }
.pe-view-switch button[aria-pressed="true"] { color: #f3f7fb; background: #26364a;
  box-shadow: inset 0 0 0 1px #3d5875; }
/* A tool section never shrinks, so a short sidebar SCROLLS rather than
   letting the examples list keep its floor and spill over the tools below
   it, which drew Delete and Tidy on top of the list. */
.pe-tool-section { flex: 0 0 auto; margin: 0 0 18px; }
.pe-tool-title { margin: 0 6px 7px; color: #687583; font-size: 9px; font-weight: 700;
  letter-spacing: 0.12em; text-transform: uppercase; }
/* Two across. The tools are recognised by their icons, and stacking six of
   them one per row spent the height the examples list needs. */
.pe-tool-list { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
.pe-tool { width: 100%; min-height: 42px; display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  align-items: center; gap: 6px; padding: 5px 6px; text-align: left;
  border-color: transparent; background: transparent; }
.pe-tool:hover { border-color: var(--line); background: #1d242d; }
.pe-tool-icon { width: 27px; height: 27px; display: grid; place-items: center; border-radius: 6px;
  color: #b8c7d9; background: #202832; border: 1px solid #34404c; }
.pe-tool-icon svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.5;
  stroke-linecap: round; stroke-linejoin: round; }
.pe-tool-copy { min-width: 0; }
.pe-tool-copy strong { display: block; overflow: hidden; color: #dce5ee;
  font-size: 10.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.pe-tool-copy small { display: block; margin-top: 2px; overflow: hidden; color: #707d8a;
  font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.pe-tool.danger:hover .pe-tool-icon { color: #ff938a; border-color: #713c3c; background: #331f22; }
.pe-studio.tracing .pe-edit-tools { opacity: 0.38; pointer-events: none; }
/* The examples browser stays live while a reduction plays, because clicking
   the next program mid-playback is the whole point of browsing a corpus. */
.pe-studio.has-examples { grid-template-columns: 258px minmax(0, 1fr); }
.pe-sidebar { display: flex; flex-direction: column; }
.pe-examples { flex: 1 1 auto; min-height: 168px; overflow: hidden;
  display: flex; flex-direction: column; margin-bottom: 10px; }
#pe-examples-count { color: #566472; font-weight: 600; letter-spacing: 0; }
#pe-examples-filter { width: 100%; margin: 0 0 6px; padding: 5px 7px; border-radius: 6px;
  border: 1px solid var(--line); background: #0f141a; color: var(--text); font-size: 10px; }
/* The list owns its own scroll and takes whatever the sidebar has left, so a
   238-program corpus cannot stretch the studio row past the window. */
.pe-ex-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
  overscroll-behavior: contain; display: grid; align-content: start; gap: 1px; }
.pe-ex-chapter { margin: 8px 2px 3px; color: #566472; font-size: 8.5px; font-weight: 700;
  letter-spacing: 0.06em; text-transform: uppercase; overflow-wrap: anywhere; }
.pe-ex-chapter:first-child { margin-top: 0; }
.pe-ex { width: 100%; display: flex; align-items: center; gap: 6px; padding: 4px 6px;
  border-color: transparent; border-radius: 5px; background: transparent; text-align: left;
  font-size: 10px; line-height: 1.35; }
.pe-ex:hover { border-color: var(--line); background: #1d242d; }
.pe-ex.open { color: #f3f7fb; background: #26364a; box-shadow: inset 0 0 0 1px #3d5875; }
.pe-ex.refused .pe-ex-name { color: #a8737a; text-decoration: line-through; }
.pe-ex-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; color: #c3ced9; }
.pe-ex.open .pe-ex-name { color: #f3f7fb; }
.pe-ex-mark { flex: none; width: 6px; height: 6px; border-radius: 50%; background: #3d4650; }
.pe-ex-mark.drew { background: #3fb950; }
.pe-ex-mark.failed { background: var(--danger); }
.pe-ex-heads { display: grid; gap: 1px; margin: 1px 0 4px 8px;
  border-left: 1px solid #2c3742; padding-left: 5px; }
.pe-ex-head { width: 100%; display: flex; align-items: center; gap: 6px; padding: 3px 5px;
  border-color: transparent; border-radius: 4px; background: transparent; text-align: left;
  color: #79c0ff; font-size: 9.5px; }
.pe-ex-head:hover { border-color: var(--line); background: #1b222b; }
.pe-ex-head.current { background: #1f3b5b; color: #cfe6ff; }
.pe-ex-head-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.pe-main { min-width: 0; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
.pe-work { position: relative; min-height: 0; overflow: hidden; }
.pe-panel { position: absolute; inset: 0; }
.pe-hidden { display: none !important; }
#pe-graph { width: 100%; height: 100%; display: block; background: var(--canvas);
  touch-action: none; user-select: none; }
.pe-grid { fill: url(#pe-grid-major); }
.pe-edge { fill: none; stroke-width: 1.6; }
.pe-edge:hover { stroke: var(--danger); stroke-width: 3; cursor: pointer; }
.pe-node { cursor: grab; }
.pe-node:active { cursor: grabbing; }
.pe-node-shape { stroke-width: 1.6; vector-effect: non-scaling-stroke; }
.pe-bang { fill: #f2cc60; font-size: 13px; font-weight: 700; }
.pe-node text { text-anchor: middle; dominant-baseline: central;
  font-size: 12px; pointer-events: none; }
.pe-node.selected .pe-node-shape { stroke-width: 3; stroke-opacity: 1; }
.pe-node.highlighted .pe-node-shape { stroke: #f2cc60; stroke-width: 4; }
.pe-node text.pe-result { text-anchor: middle; fill: #7ee787; font-size: 11px; }
.pe-node text.pe-result.error { fill: #ff7b72; }
.pe-port { fill: #cbd5e1; stroke: #1b1d23; stroke-width: 1; cursor: crosshair; }
.pe-port:hover { fill: var(--accent); stroke: #ffffff; }
.pe-selection { fill: #58a6ff22; stroke: var(--accent); stroke-dasharray: 5 4; }
.pe-connect { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 5 4; }
/* The overlay layer is feedback only. Without this, the connect gesture's
   rubber-band line sits under the cursor at drop time, elementFromPoint
   answers the line instead of the in-port beneath it, and the connection
   is refused whenever the endpoint lands on a dash rather than a gap. The
   original grapher carries the same rule on its overlay layer. */
#pe-overlay { pointer-events: none; }
#pe-blocks { overflow: auto; padding: 28px; background-color: #1b1d23;
  background-image:
    linear-gradient(#303945 1px, transparent 1px),
    linear-gradient(90deg, #303945 1px, transparent 1px),
    linear-gradient(#242a33 1px, transparent 1px),
    linear-gradient(90deg, #242a33 1px, transparent 1px);
  background-size: 120px 120px, 120px 120px, 24px 24px, 24px 24px;
  background-position: -1px -1px;
  --pe-block-0: #21262d; --pe-block-1: #2b313b; --pe-block-2: #252b34; --pe-leaf: #30363d; }
.pe-program { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 20px; }
.pe-block-canvas { position: relative; min-width: 100%; min-height: 100%; }
.pe-block-canvas > .pe-program { position: absolute; left: 0; top: 0; width: 100%; height: 100%;
  transform-origin: 0 0; }
.pe-block-svg { width: 100%; height: 100%; display: block; overflow: clip;
  background: transparent;
  font-family: Iosevka, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.pe-block-svg text { text-anchor: middle; dominant-baseline: central; pointer-events: none; }
/* A region's own name is set beside its border, not centred in it, and the
   attributes that say so lose to the rule above. */
.pe-block-regions text { text-anchor: start; dominant-baseline: auto; }
.pe-block-regions text.pe-region-name { dominant-baseline: central; }
.blk-block { stroke-width: 1; }
.blk-hole-text { font-weight: 600; }
.blk-hit { fill: transparent; }
.blk-sel { fill: none; stroke-width: 2; }
.pe-block-svg path.selected, .pe-block-svg text.selected { filter: drop-shadow(0 0 2px #f2cc60); }
.pe-substitution-scene { pointer-events: none; }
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
.pe-work.tracing .pe-node { cursor: default; }
.pe-work.tracing #pe-graph.pe-camera-ready, .pe-work.tracing #pe-blocks.pe-camera-ready { cursor: grab; }
.pe-work.tracing #pe-graph.pe-camera-held, .pe-work.tracing #pe-blocks.pe-camera-held { cursor: grabbing; }
#pe-trace-surface { display: none; }
#mg-trace.pe-reduction-scene { pointer-events: none; }
.pe-transport { min-height: 52px; display: flex; align-items: center; gap: 7px; padding: 8px 12px;
  border-top: 1px solid var(--line); background: #151b22; }
.pe-transport button { min-height: 32px; padding: 6px 11px; font-size: 11px; font-weight: 600; }
.pe-transport .primary { color: #f4f8fc; border-color: #3d6a95; background: #28517a; }
.pe-transport .primary:hover { background: #326390; }
.pe-transport .transport-icon { display: inline-block; width: 10px; height: 10px; margin-right: 5px;
  vertical-align: -1px; fill: currentColor; }
.pe-transport-spacer { flex: 1; }
.pe-status { min-width: 150px; max-width: 38%; overflow: hidden; color: var(--muted); font-size: 10px;
  text-align: right; text-overflow: ellipsis; white-space: nowrap; }
.pe-status.error { color: #ff7b72; }
.pe-source { border-top: 1px solid var(--line); background: #10151b; padding: 0 12px 12px;
  display: grid; grid-template-rows: auto minmax(80px, auto); gap: 7px; }
.pe-source-head { min-height: 39px; display: flex; align-items: center; justify-content: space-between;
  gap: 12px; }
.pe-source-title { display: flex; align-items: baseline; gap: 8px; color: #cbd5df; font-size: 11px;
  font-weight: 650; }
.pe-source-title small { color: #667381; font-size: 9px; font-weight: 500; }
#pe-source { width: 100%; min-height: 86px; resize: vertical; color: #dbe4ed; line-height: 1.45;
  background: #0b1015; border: 1px solid #28313b; border-radius: 7px; padding: 9px 10px; }
.pe-source-actions { display: flex; gap: 6px; }
.pe-source-actions button { padding: 5px 9px; font-size: 10px; }
.pe-editor { position: absolute; z-index: 10; display: none; min-width: 150px; }
#pe-name { width: 100%; color: var(--text); background: #0d1117; border: 2px solid var(--accent);
  border-radius: 4px; padding: 5px 7px; outline: 0; }
#pe-completions { margin: 2px 0 0; padding: 3px; list-style: none; max-height: 210px;
  overflow: auto; border: 1px solid var(--line); border-radius: 5px; background: #161b22; }
#pe-completions:empty { display: none; }
#pe-completions button { width: 100%; text-align: left; border: 0; background: transparent; padding: 4px 6px; }
#pe-completions button.active { background: #26364a; }
@media (max-width: 760px) {
  .pe-shell { grid-template-rows: 52px minmax(0, 1fr) auto; }
  .pe-appbar { padding: 0 10px; }
  .pe-brand-copy small, .pe-runtime { display: none; }
  .pe-studio { grid-template-columns: 64px minmax(0, 1fr); }
  .pe-sidebar { padding: 9px 7px; }
  .pe-view-switch { grid-template-columns: 1fr; }
  .pe-view-switch button { padding: 6px 2px; font-size: 9px; }
  .pe-tool-title, .pe-tool-copy { display: none; }
  .pe-tool { display: grid; grid-template-columns: 1fr; justify-items: center; padding: 5px; }
  .pe-tool-icon { width: 31px; height: 31px; }
  .pe-transport { flex-wrap: wrap; }
  .pe-status { order: 5; max-width: none; width: 100%; text-align: left; }
}
"""


_EDITOR_SCRIPT = r"""
"use strict";
const payload = JSON.parse(document.getElementById("pe-data").textContent);
const SVG_NS = "http://www.w3.org/2000/svg";
const STDLIB = payload.stdlib;
const OPERATOR = new Set(payload.visualRoles.operators);
const CONTROL = new Set(payload.visualRoles.controls);
const PARALLEL = new Set(payload.visualRoles.parallel);
const JOIN = new Set(payload.visualRoles.join);
const ASYNC = new Set(payload.visualRoles.async);
const ROLE_STYLES = payload.visualRoles.styles;
const REGION_STYLES = payload.visualRoles.regions;
const roleGlyphColor = (role) => (ROLE_STYLES[role] || ROLE_STYLES.symbol).glyphColor;
const COLORS = Object.fromEntries(Object.entries(ROLE_STYLES).map(([role,style])=>[role,style.fill]));
const TEXT_COLORS = Object.fromEntries(Object.entries(ROLE_STYLES).map(([role,style])=>[role,style.text]));
const GLYPHS = { "*": "×", "-": "−", "/": "÷", "%": "mod", ">=": "≥", "<=": "≤",
  "!=": "≠", "->": "→", "=": "≡", and: "∧", or: "∨", not: "¬", xor: "⊕", superpose: "∪", hyperpose: "∥" };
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
const traceSurface = document.getElementById("pe-trace-surface");
const workPanel = document.querySelector(".pe-work");
const studioPanel = document.querySelector(".pe-studio");
const sourceInput = document.getElementById("pe-source");
const status = document.getElementById("pe-status");
const editor = document.getElementById("pe-editor");
const nameInput = document.getElementById("pe-name");
const completionList = document.getElementById("pe-completions");
const graphButton = document.getElementById("pe-view-graph");
const blocksButton = document.getElementById("pe-view-blocks");
const addDotButton = document.getElementById("pe-add-dot");
const playButton = document.getElementById("pe-play");
const prevButton = document.getElementById("pe-prev");
const nextButton = document.getElementById("pe-next");
const stopButton = document.getElementById("pe-stop");
const exportGifButton = document.getElementById("pe-export-gif");
const editButtons = ["pe-add-node", "pe-add-list", "pe-add-dot", "pe-delete", "pe-tidy", "pe-apply-source"]
  .map((id) => document.getElementById(id));

const state = {
  graph: cloneGraph(payload.graph),
  nextId: 0,
  viewport: { panX: 0, panY: 0, scale: 1 },
  selected: new Set(),
  blockPath: null,
  blockRegions: [],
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
  blockFrame: [],
  blockPending: null,
  blockRect: null,
  blockRaf: 0,
  blockSubstitutions: [],
  pendingPlay: null,
  trace: null,
  directiveVersion: null,
  mapperGeneration: 0,
  pollId: 0,
  spaceDown: false,
  // Which of the program's heads to animate, or null for its last one. A
  // program holds as many heads as it has `!` lines.
  headIndex: null,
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
    let bang = false;
    if (reader.bangPrefix()) { bang = true; reader.position += 1; reader.skipTrivia(); }
    // A trailing marker, including one followed only by comments, is an
    // incomplete form to PeTTa rather than an atom.
    if (bang && reader.done()) return atoms;
    const atom = reader.readAtom();
    if (bang) atom.bang = true;
    atoms.push(atom);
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

function graphHeads(graph) {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const children = (id) => graph.edges.filter((edge) => edge[0] === id).map((edge) => byId.get(edge[1]))
    .filter((node) => node !== undefined).sort((left, right) => Math.abs(left.x - right.x) < 0.01 ? left.y - right.y : left.x - right.x);
  const build = (id, seen = new Set()) => {
    if (seen.has(id)) throw new Error(`cycle reached while serializing node ${id}`);
    const node = byId.get(id); if (node === undefined) throw new Error(`graph has no node ${JSON.stringify(id)}`);
    const next = new Set(seen); next.add(id); const nested = children(id).map((child) => build(child.id, next));
    if (node.kind === "list") return { kind: "expr", children: nested };
    if (node.kind === "dot") return nested.length === 0 ? null : nested.length === 1 ? nested[0] : { kind: "expr", children: nested };
    const leaf = { kind: "atom", text: node.name === "" ? "?" : node.name };
    return nested.length === 0 ? leaf : { kind: "expr", children: [leaf, ...nested] };
  };
  const childIds = new Set(graph.edges.map((edge) => edge[1]));
  return graph.nodes.filter((node) => !childIds.has(node.id))
    .map((node) => ({ node, atom: build(node.id) })).filter((head) => head.atom !== null);
}

function graphAtoms(graph) {
  return graphHeads(graph).map((head) => head.atom);
}

function graphToAtoms() {
  return graphAtoms(state.graph);
}

function programSource() {
  return graphHeads(state.graph)
    .map((head) => (head.node.bang ? `!${atomSource(head.atom)}` : atomSource(head.atom)))
    .join("\n");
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
        && atom.children[1]?.kind === "atom" && atom.children[1].text === "&mettagrapher") {
      directives.push(atomSource(atom.children[2]));
    } else content.push(atom);
  }
  return { content, directives };
}

// The same limit and the same measurement as pettagrapher.layout, because a
// node drawn here has to be the size the animation will draw it. A label with
// no upper bound becomes a box wider than the stage, which is read as a
// horizontal line rather than as text and shrinks every other graph to fit.
const MAX_TEXT = 48;

function textUnits(text) {
  let units = 0;
  for (const character of text) units += character.codePointAt(0) > 0xffff ? 2 : 1;
  return units;
}

function shorten(text) {
  if (textUnits(text) <= MAX_TEXT) return text;
  const headBudget = Math.floor(((MAX_TEXT - 1) * 2) / 3);
  const take = (characters, budget) => {
    const kept = [];
    let used = 0;
    for (const character of characters) {
      const cost = character.codePointAt(0) > 0xffff ? 2 : 1;
      if (used + cost > budget) break;
      kept.push(character);
      used += cost;
    }
    return kept;
  };
  const head = take([...text], headBudget).join("");
  const tail = take([...text].reverse(), MAX_TEXT - 1 - headBudget).reverse().join("");
  return head + "\u2026" + tail;
}

function displayText(node) {
  if (node.kind === "list") return "( )";
  if (node.kind === "dot") return "•";
  return shorten(GLYPHS[node.name] || node.name || "?");
}

function widthFor(node) {
  return Math.max(24, textUnits(displayText(node)) * 7 + 12);
}

function tidyGraph(graph, overlays = state.overlays) {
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
      const scale = overlays.get(id)?.size || 1;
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

function atomsToGraph(atoms, overlays = state.overlays) {
  const graph = { nodes: [], edges: [] };
  let counter = 0;
  const add = (name, kind = "symbol") => {
    const node = { id: `n${counter++}`, name, kind, x: 0, y: 0 };
    graph.nodes.push(node);
    return node.id;
  };
  const build = (atom) => {
    if (atom.kind === "expr") {
      if (atom.children.length >= 2 && headsExpression(atom.children[0])) {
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
  for (const atom of atoms) {
    const id = build(atom);
    if (atom.bang) graph.nodes.find((node) => node.id === id).bang = true;
  }
  tidyGraph(graph, overlays);
  return graph;
}

function activeGraph() {
  return state.trace === null ? state.graph : state.trace.graphs[state.trace.index];
}

// Whether this atom can HEAD an expression, so the expression is a call.
// `(len (1 2 3))` is a call whose argument is a list of three values, and was
// drawn as `1` applied to `2` and `3` because any atom head was taken as a
// function position. A number, a string and a boolean are values: nothing
// applies them. `model.heads` is the same question in Python.
const LITERAL_ROLES = new Set(["number", "string", "boolean"]);
function headsExpression(atom) {
  return atom.kind === "atom"
    && !LITERAL_ROLES.has(roleFor({ kind: "symbol", name: atom.text }));
}

function roleFor(node) {
  if (node.kind !== "symbol") return node.kind;
  if (node.name.startsWith("$")) return "variable";
  if (node.name.startsWith("&")) return "spaceref";
  if (node.name.startsWith("@")) return "at";
  if (/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(node.name)) return "number";
  if (/^"(?:[^"\\]|\\.)*"$/.test(node.name)) return "string";
  if (node.name === "True" || node.name === "False") return "boolean";
  if (OPERATOR.has(node.name)) return "operator";
  if (CONTROL.has(node.name)) return "control";
  if (PARALLEL.has(node.name)) return "parallel";
  if (JOIN.has(node.name)) return "join";
  if (ASYNC.has(node.name)) return "async";
  return "symbol";
}

__PETTAGRAPHER_OKLAB_INTERPOLATION__

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function setViewport() {
  world.setAttribute("transform", `translate(${state.viewport.panX} ${state.viewport.panY}) scale(${state.viewport.scale})`);
}

function playbackCamera(view) {
  return state.trace?.cameras[view] ?? null;
}

function restingCamera() {
  // Where the camera sits when nobody is dragging it: showing the whole stage.
  //
  // A drawing magnified to keep its nodes readable is drawn on a LARGER stage,
  // and fitting that stage back into the same panel undoes the magnification
  // exactly, so it is tempting to rest at the magnification instead and let
  // the view pan, which is what a minimum zoom means for a plain drawing.
  //
  // This stage is not a plain drawing. It carries FURNITURE that has to stay
  // on screen: the answer belt along the bottom, where every answer the
  // program produces ends up, and each space's own name along the top of its
  // box. Any resting zoom above 1 crops exactly those two edges. Measured on
  // `ch05/06-specializecyclic.metta`, a rest of 1.34 put the scene's top 79
  // pixels above the panel and took the whole belt off the bottom.
  //
  // So the editor fits, and for a fitted view the floor cannot change how
  // large a node is drawn at all: magnifying scales the stage and the drawing
  // by the same number. What changes it is a bigger panel, or the wheel. The
  // floor does its work where a drawing is shown at its own size, which is the
  // exported GIF.
  return { scale: 1, panX: 0, panY: 0 };
}

function restPlaybackCamera(view) {
  const camera = playbackCamera(view);
  if (camera === null) return;
  Object.assign(camera, restingCamera());
  applyPlaybackCamera(view);
}

function applyPlaybackCamera(view) {
  const camera = playbackCamera(view);
  if (camera === null) return;
  // SVG and CSS both use translate-before-scale for x*k+tx camera matrices.
  // https://d3js.org/d3-zoom#zoomTransform
  const transform = `translate(${camera.panX} ${camera.panY}) scale(${camera.scale})`;
  if (view === "graph") state.trace?.cameraLayer?.setAttribute("transform", transform);
  else applyBlockTransform();
}

function cancelPlaybackCameraReturn(view) {
  const camera = playbackCamera(view);
  if (camera === null) return;
  if (camera.returnTimer !== 0) window.clearTimeout(camera.returnTimer);
  if (camera.returnRaf !== 0) window.cancelAnimationFrame(camera.returnRaf);
  camera.returnTimer = 0;
  camera.returnRaf = 0;
}

function returnPlaybackCamera(view) {
  const trace = state.trace;
  const camera = playbackCamera(view);
  if (trace === null || camera === null) return;
  cancelPlaybackCameraReturn(view);
  const start = { panX: camera.panX, panY: camera.panY, scale: camera.scale };
  const rest = restingCamera();
  if (Math.abs(start.panX - rest.panX) < 0.01 && Math.abs(start.panY - rest.panY) < 0.01
      && Math.abs(start.scale - rest.scale) < 0.001) {
    restPlaybackCamera(view); return;
  }
  const started = performance.now();
  const step = (now) => {
    if (state.trace !== trace) return;
    const progress = Math.min(1, (now - started) / 420);
    const remainder = (1 - progress) ** 3;
    camera.panX = rest.panX + (start.panX - rest.panX) * remainder;
    camera.panY = rest.panY + (start.panY - rest.panY) * remainder;
    camera.scale = rest.scale + (start.scale - rest.scale) * remainder;
    applyPlaybackCamera(view);
    if (progress < 1) camera.returnRaf = window.requestAnimationFrame(step);
    else { camera.returnRaf = 0; restPlaybackCamera(view); }
  };
  camera.returnRaf = window.requestAnimationFrame(step);
}

function schedulePlaybackCameraReturn(view) {
  const camera = playbackCamera(view);
  if (camera === null) return;
  cancelPlaybackCameraReturn(view);
  // Only while it is RUNNING. The camera returns to the playback framing so an
  // animation is not watched through a view the last gesture left behind, but a
  // paused viewer is looking at something: pulling them back 180 milliseconds
  // after every zoom made a paused drawing impossible to inspect
  // [reported 2026-09-05]. Playing again returns it, because starting playback
  // is what asks for the playback framing.
  if (!state.trace?.playing) return;
  camera.returnTimer = window.setTimeout(() => { camera.returnTimer = 0; returnPlaybackCamera(view); }, 180);
}

function zoomPlaybackCamera(view, screen, factor) {
  const camera = playbackCamera(view);
  if (camera === null) return;
  cancelPlaybackCameraReturn(view);
  const before = { x: (screen.x - camera.panX) / camera.scale, y: (screen.y - camera.panY) / camera.scale };
  const scale = Math.max(0.25, Math.min(4, camera.scale * factor));
  camera.scale = scale;
  camera.panX = screen.x - before.x * scale;
  camera.panY = screen.y - before.y * scale;
  applyPlaybackCamera(view);
}

function overlayFor(node) {
  return state.overlays.get(node.id) || { color: null, highlight: false, size: 1 };
}

/*
 * The colour a node is DRAWN in, which is not always its role's. An overlay
 * recolours a node, and the lines leaving it asked the role instead, so a node
 * a reader had coloured kept role-coloured wires and the blend along the line
 * said the wrong thing about one of its ends. A hollow node counts as drawn in
 * its own colour: it is an outline of it [reported 2026-09-06].
 */
function drawnFill(node) {
  const style = ROLE_STYLES[roleFor(node)] || ROLE_STYLES.symbol;
  const painted = state.trace === null ? overlayFor(node).color : null;
  return painted || style.fill;
}

function renderGraph() {
  const graph = activeGraph();
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  edgesLayer.replaceChildren();
  nodesLayer.replaceChildren();
  overlayLayer.replaceChildren();
  for (const [parentId, childId] of graph.edges) {
    const parent = byId.get(parentId);
    const child = byId.get(childId);
    if (parent === undefined || child === undefined) continue;
    const parentColor = drawnFill(parent);
    const childColor = drawnFill(child);
    for (let index = 0; index < 8; index++) {
      const start = index / 8; const end = (index + 1) / 8;
      const edge = svgElement("line", {
        class: "pe-edge", "data-parent": parentId, "data-child": childId,
        x1: parent.x + (child.x - parent.x) * start,
        y1: parent.y + (child.y - parent.y) * start,
        x2: parent.x + (child.x - parent.x) * end,
        y2: parent.y + (child.y - parent.y) * end,
        stroke: lerpColor(parentColor, childColor, (index + 0.5) / 8),
      });
      if (state.trace === null) edge.addEventListener("dblclick", () => disconnect(parentId, childId));
      edgesLayer.appendChild(edge);
    }
  }
  const parented = new Set(graph.edges.map((edge) => edge[1]));
  for (const node of graph.nodes) {
    const role = roleFor(node);
    const style = ROLE_STYLES[role] || ROLE_STYLES.symbol;
    const visual = state.trace === null ? overlayFor(node) : { color: null, highlight: false, size: 1, label: null };
    const group = svgElement("g", {
      class: `pe-node${state.trace === null && state.selected.has(node.id) ? " selected" : ""}${visual.highlight ? " highlighted" : ""}`,
      transform: `translate(${node.x} ${node.y}) scale(${visual.size})`, "data-id": node.id,
      tabindex: "0", role: "button", "aria-label": `node ${node.name || node.kind}`,
    });
    const width = widthFor(node);
    let shape;
    if (style.shape === "diamond") {
      shape = svgElement("polygon", { class: "pe-node-shape", points: `0,-12 ${width / 2},0 0,12 ${-width / 2},0` });
    } else if (style.shape === "hexagon") {
      shape = svgElement("polygon", { class: "pe-node-shape", points:
        `${-width/2+6},-12 ${width/2-6},-12 ${width/2},0 ${width/2-6},12 ${-width/2+6},12 ${-width/2},0` });
    } else if (style.shape === "ellipse") {
      shape = svgElement("ellipse", { class: "pe-node-shape", cx: 0, cy: 0, rx: width / 2, ry: 12 });
      shape.setAttribute("fill", "none");
    } else {
      shape = svgElement("rect", { class: "pe-node-shape", x: -width / 2, y: -12,
        width, height: 24, rx: style.shape === "pill" ? 12 : style.shape === "rounded-tight" ? 3 : 5 });
    }
    if (style.shape !== "ellipse") shape.setAttribute("fill", drawnFill(node));
    shape.setAttribute("stroke", visual.color || style.border);
    shape.setAttribute("stroke-opacity", visual.highlight ? 1 : style.borderOpacity);
    group.appendChild(shape);
    const label = svgElement("text", { x: 0, y: 0 });
    label.textContent = displayText(node);
    label.setAttribute("fill", style.text);
    group.appendChild(label);
    if (state.trace === null) group.appendChild(svgElement("circle", { class: "pe-port in out", cx: 0, cy: -17, r: 4, "data-id": node.id }));
    const result = state.trace === null ? state.results.get(node.id) : undefined;
    if (result !== undefined) {
      const resultText = svgElement("text", { class: `pe-result${result.error ? " error" : ""}`, x: 0, y: 31 });
      resultText.textContent = result.text;
      group.appendChild(resultText);
    }
    if (visual.label) {
      const visualLabel = svgElement("text", { class: "pe-viz-label", x: 0, y: -24, fill: "#f2cc60" });
      visualLabel.textContent = visual.label;
      group.appendChild(visualLabel);
    }
    // The query marker is a property of a HEAD, so it is drawn only where it
    // still speaks. Give a node a parent and its marker goes quiet; make it a
    // head again and the marker comes back.
    if (node.bang && !parented.has(node.id)) {
      const marker = svgElement("text", { class: "pe-bang", x: -width / 2 - 8, y: 0 });
      marker.textContent = "!";
      group.appendChild(marker);
    }
    nodesLayer.appendChild(group);
  }
  setViewport();
}

const BLOCK_SITE = { canvas: "#1b1d23", bkg: "#21262d", block: "#2b313b", outline: "#3d444d",
  form: "#e6edf3", identifier: "#e6edf3", literal: "#79c0ff", string: "#a5d6ff",
  operator: "#ff7b72", spaceref: "#ffa657", at: "#d2a8ff", hole: "#ffa657", holeText: "#1b1d23" };
const IF_LIKE = new Set(["if", "and", "or"]);
const LAMBDA_LIKE = new Set(["=", "let", "let*", "match", "function", "lambda", "|->", "sealed", "chain"]);
const COND_LIKE = new Set(["case","cond","superpose","hyperpose","collapse","unify",
  "par-map","par-filter","par-forall","par-any","race"]);

function blockSettings(scale = 1) {
  // Every length a block is built from is one of these, and `cutoff` counts
  // characters rather than units, so scaling them scales the whole box tree
  // exactly and decides every stacking question the same way. This mirrors
  // `blocks._resized`.
  return { ...BLOCK_SITE, scale, font: 17 * scale, unit: 10 * scale, row: 26 * scale,
    radius: 12 * scale, radiusAdj: 9 * scale, cutoff: 14 };
}

function blockRole(atom) { return roleFor({ kind: "symbol", name: atom.text }); }
function blockGlyphColor(atom, head, settings) {
  const role = blockRole(atom);
  if (role === "number") return settings.literal;
  if (role === "string") return settings.string;
  if (role === "operator" || role === "control") return settings.operator;
  if (role === "parallel") return "#39c5cf";
  if (role === "join") return "#39c5cf";
  if (role === "async") return settings.at;
  if (role === "spaceref") return settings.spaceref;
  if (role === "at") return settings.at;
  return head ? settings.form : settings.identifier;
}
function blockClass(head, unit) {
  if (IF_LIKE.has(head)) return { count: 2, indent: unit, exception: false };
  if (LAMBDA_LIKE.has(head)) return { count: 2, indent: unit, exception: true };
  if (COND_LIKE.has(head)) return { count: 1, indent: unit, exception: false };
  return null;
}
function layoutBlockRow(boxes, start, unit) {
  let x = start; let height = 0; let right = start;
  for (const box of boxes) { box.x = x; box.y = 0; right = x + box.w; height = Math.max(height, box.h); x = right + unit; }
  return { right, height };
}
function buildBlock(atom, depth, path, head, settings, marks) {
  const unit = settings.unit;
  if (atom.kind === "atom" && atom.text.startsWith("$")) {
    // Cut to the same limit as a graph node and measured in the same UTF-16
    // units, because `blocks._build` does: counting JavaScript string length
    // instead drew an astral character one unit wide where Python drew two,
    // and cutting nothing at all drew a 48-unit atom at full width.
    const text = shorten(atom.text);
    return { kind: "hole", path, x: 0, y: 0, w: textUnits(text) * unit + unit, h: settings.row, depth, text };
  }
  if (atom.kind === "atom") {
    const text = shorten(GLYPHS[atom.text] || atom.text);
    // A value standing where a term stood keeps that term's container, and is
    // drawn with the room a container needs rather than flush. Which slots
    // those are is read from the whole run, so it travels with the placement.
    const contained = marks !== null && marks !== undefined && marks.contained.has(blockKey(path));
    const fill = contained ? (depth % 2 === 0 ? settings.block : settings.bkg) : "";
    return { kind: "atom", path, x: 0, y: 0, w: textUnits(text) * unit + (contained ? unit : 0),
      h: settings.row, depth, text, role: blockRole(atom), color: blockGlyphColor(atom, head, settings),
      contained, fill, outline: contained ? settings.outline : "" };
  }
  const items = atom.children;
  const fill = depth % 2 === 0 ? settings.block : settings.bkg;
  if (items.length === 0) return { kind: "expr", path, x: 0, y: 0, w: 3 * unit, h: settings.row,
    depth, orient: "h", fill, outline: settings.outline, exception: false, children: [],
    right: [{ x: 3 * unit, h: settings.row }], left: [{ x: 0, h: settings.row }] };
  const headed = items.length >= 2 && headsExpression(items[0]);
  const children = items.map((child, index) => buildBlock(child, headed && index === 0 ? depth : depth + 1,
    [...path, index], headed && index === 0, settings, marks));
  const cls = headed && children.length >= 2 ? blockClass(items[0].text, unit) : null;
  const stacks = cls !== null && children.reduce((sum, child) => sum + child.w, 0) / unit >= settings.cutoff
    && children.length > cls.count;
  if (!stacks) {
    const row = layoutBlockRow(children, unit, unit); const last = children.at(-1);
    const width = row.right + (last.kind === "expr" ? 0 : unit);
    return { kind: "expr", path, x: 0, y: 0, w: width, h: row.height, depth, orient: "h", fill,
      outline: settings.outline, exception: false, children,
      right: [{ x: width, h: row.height }], left: [{ x: 0, h: row.height }] };
  }
  const header = children.slice(0, cls.count); const body = children.slice(cls.count);
  const row = layoutBlockRow(header, unit, unit); const last = header.at(-1);
  const right = [{ x: row.right + (last.kind === "expr" ? 0 : unit), h: row.height }];
  const left = [{ x: 0, h: row.height }]; let cursor = row.height;
  for (const child of body) { child.x = cls.indent; child.y = cursor; cursor += child.h;
    right.push({ x: cls.indent + child.w + (child.kind === "expr" ? 0 : unit), h: child.h });
    left.push({ x: 0, h: child.h }); }
  return { kind: "expr", path, x: 0, y: 0, w: Math.max(...right.map((row) => row.x)), h: cursor,
    depth, orient: "v", fill, outline: settings.outline, exception: cls.exception, children, right, left };
}
function placeBlock(box, ox, oy) { box.x += ox; box.y += oy; if (box.kind === "expr") for (const child of box.children) placeBlock(child, box.x, box.y); }
function placeBlocks(atoms, settings, spots = null, marks = null) {
  // Given a placement, the layout is Python's: each form is named by the
  // program slot it came from and sits where `blocks.stage_program` put it,
  // for the whole run. Without one -- the live editor, which has no run to
  // lay out -- they stack in source order.
  if (spots !== null && spots !== undefined) {
    if (spots.length !== atoms.length) {
      throw new Error(`reduction placed ${spots.length} forms where ${atoms.length} are on screen`);
    }
    return atoms.map((atom, index) => {
      const box = buildBlock(atom, 0, [spots[index].cell], false, settings, marks);
      placeBlock(box, spots[index].x, spots[index].y);
      return box;
    });
  }
  const boxes = []; let y = 0;
  atoms.forEach((atom, index) => { const box = buildBlock(atom, 0, [index], false, settings); placeBlock(box, 0, y);
    boxes.push(box); y += box.h + settings.row; });
  return boxes;
}
const trimBlock = (number) => String(Math.round(number * 100) / 100);
function blockRot(x, y, degrees) { const angle = degrees * Math.PI / 180;
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) }; }
function blockPulledPath(points) {
  if (points.length === 0) return ""; let result = `M ${trimBlock(points[0].x)} ${trimBlock(points[0].y)}`;
  points.forEach((previous, index) => { const current = points[(index + 1) % points.length];
    const vx = current.x - previous.x; const vy = current.y - previous.y;
    const first = blockRot(vx, vy, previous.ra); const second = blockRot(-vx, -vy, current.la);
    result += ` C ${trimBlock(previous.x + previous.rp * first.x)} ${trimBlock(previous.y + previous.rp * first.y)}`
      + ` ${trimBlock(current.x + current.lp * second.x)} ${trimBlock(current.y + current.lp * second.y)}`
      + ` ${trimBlock(current.x)} ${trimBlock(current.y)}`; }); return `${result} Z`;
}
function blockRectPath(width, height, initial) {
  const radius = width < 2 * initial ? Math.floor(width / 2) : Math.round(initial); const sx = Math.max(0, width - 2 * radius);
  const sy = Math.max(0, height - 2 * radius); const T = 0.39; const point = (lp, la, x, y, rp, ra) => ({ lp, la, x, y, rp, ra });
  return blockPulledPath([point(T,0,0,radius,T,-45),point(T,45,radius,0,0,0),point(0,0,radius+sx,0,T,-45),
    point(T,45,2*radius+sx,radius,0,0),point(0,0,2*radius+sx,radius+sy,T,-45),
    point(T,45,radius+sx,2*radius+sy,0,0),point(0,0,radius,2*radius+sy,T,-45),point(T,45,0,radius+sy,T,0)]);
}
const blockSign = (a, b, polarity) => a > b ? polarity : a === b ? 0 : -polarity;
function blockAugment(polarity, initial, rows) {
  let previous = initial; const output = rows.map((row) => { const item = { ...row, previous: blockSign(row.x, previous, polarity), next: 0 }; previous = row.x; return item; });
  let following = initial; for (let index = output.length - 1; index >= 0; index--) { output[index].next = blockSign(output[index].x, following, polarity); following = output[index].x; }
  return output;
}
function blockFour(polarity, row, offset, previous, next, initial, final, radius) { const T = 0.39;
  const y1=2*row*radius+initial,y2=y1+polarity*radius,y3=2*row*radius+polarity*radius+final,y4=2*row*radius+polarity*2*radius+final;
  const x1=offset-polarity*previous*radius,x4=offset-polarity*next*radius;
  return [{lp:T,la:0,x:x1,y:y1,rp:T,ra:previous*-45},{lp:T,la:previous*45,x:offset,y:y2,rp:T,ra:0},
    {lp:T,la:0,x:offset,y:y3,rp:T,ra:next*-45},{lp:T,la:next*45,x:x4,y:y4,rp:T,ra:0}]; }
function blockBackingPath(box, radius) {
  const right = box.right.map((row) => ({x:row.x,h:row.h-2*radius})); const left = box.left.map((row) => ({x:row.x,h:row.h-2*radius}));
  let row = 0; let total = 0; const points = []; const first = blockAugment(1,0,right); if (box.exception && first.length) first[0].next=Math.abs(first[0].next);
  for (const item of first) { points.push(...blockFour(1,row,item.x,item.previous,item.next,total,total+item.h,radius)); row++; total+=item.h; }
  for (const item of blockAugment(-1,Infinity,[...left].reverse())) { points.push(...blockFour(-1,row,item.x,item.previous,item.next,total,total-item.h,radius)); row--; total-=item.h; }
  return blockPulledPath(points);
}
// One grammar for a block's key, shared with `blocks._path_key`. The root
// component names a program slot, which is not a number and may itself hold
// the comma the parts are joined with, so it is percent-encoded rather than
// substituted: `(f a, b)` and `(f a; b)` must not become one key and therefore
// one block.
function blockEscape(part){return String(part).replaceAll("%","%25").replaceAll(",","%2C");}
function blockUnescape(part){return part.replaceAll("%2C",",").replaceAll("%25","%");}
function blockKey(path){return "["+path.map(blockEscape).join(",")+"]";}
function blockPathParts(key){
  const body=key.startsWith("[")&&key.endsWith("]")?key.slice(1,-1):key;
  return body===""?[]:body.split(",").map(blockUnescape);
}
function blockPrimitives(boxes, settings, selectedPath, marks) {
  const output=[];
  // WHERE it sits names the primitive, because hit-testing, selection and the
  // substitution lane all read a position back out of that name. WHO it is
  // rides alongside for the transition, which has to find the same block in the
  // turn before even when a rewrite renumbered its path.
  const who=(path)=>marks?.identities?.[path]??path;
  const draw=(box)=>{const path=blockKey(box.path);const identity=who(path);
    if(box.kind==="expr"){output.push({t:"path",key:`b:${path}`,identity,d:box.orient==="h"?blockRectPath(box.w,box.h,settings.radius):blockBackingPath(box,settings.radius),tx:box.x,ty:box.y,fill:box.fill,stroke:box.outline,op:1,dataPath:path});
      if(box.children.length===0)output.push({t:"text",key:`t:${path}`,identity,x:box.x+box.w/2,y:box.y+box.h/2,text:"()",fill:settings.identifier,size:settings.font,weight:false,op:1});
      for(const child of box.children)draw(child);return;}
    if(box.kind==="hole"){const height=settings.font+6*settings.scale,y=box.y+(box.h-height)/2;
      output.push({t:"path",key:`b:${path}`,identity,d:blockRectPath(box.w,height,height/2),tx:box.x,ty:y,fill:settings.hole,stroke:"none",op:1,dataPath:path});
      output.push({t:"text",key:`t:${path}`,identity,x:box.x+box.w/2,y:box.y+box.h/2,text:box.text,fill:settings.holeText,size:settings.font,weight:true,op:1});return;}
    if(box.contained)output.push({t:"path",key:`b:${path}`,identity,d:blockRectPath(box.w,box.h,settings.radius),tx:box.x,ty:box.y,fill:box.fill,stroke:box.outline,op:1,dataPath:path});
    output.push({t:"hit",key:`r:${path}`,identity,x:box.x,y:box.y,w:box.w,h:box.h,dataPath:path});
    output.push({t:"text",key:`t:${path}`,identity,x:box.x+box.w/2,y:box.y+box.h/2,text:box.text,fill:box.color,size:settings.font,weight:false,op:1});};
  for(const box of boxes)draw(box);
  if(selectedPath!==null){const stack=[...boxes];let selected=null;while(stack.length){const box=stack.pop();if(blockKey(box.path)===selectedPath){selected=box;break;}if(box.kind==="expr")stack.push(...box.children);}
    if(selected!==null){const d=selected.kind==="expr"?(selected.orient==="h"?blockRectPath(selected.w,selected.h,settings.radius):blockBackingPath(selected,settings.radius)):blockRectPath(selected.w,selected.h,selected.kind==="hole"?settings.radiusAdj:settings.radius);
      output.push({t:"path",key:"sel",d,tx:selected.x,ty:selected.y,fill:"none",stroke:"#f2cc60",op:1});}}
  return output;
}
const BLOCK_NUM=/-?\d+(?:\.\d+)?/g;
// One sampler for every named animation curve, so a lane cannot quietly use a
// different clock from the one the GIF uses. `progressCurve` is the morph and
// `settleCurve` is the travel; a curve a program has not written falls back to
// the morph, which is what the player script does with the same names.
function animationCurves(){return state.trace?.payload.settings?.animation??payload.settings.animation;}
function animationCurve(name,amount){const curves=animationCurves(),samples=curves[name]??curves.progressCurve,
  bounded=Math.max(0,Math.min(1,amount)),position=bounded*(samples.length-1),
  left=Math.min(samples.length-2,Math.floor(position));
  return samples[left]+(samples[left+1]-samples[left])*(position-left);}
// The block transition, in the four rules the renderer this view comes from
// gives it. Ported alongside `blocks.interpolate`; the two are compared by
// tests/test_graph_parity.py.
// [source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/animate.ts]
const BLOCK_NUMBER=/-?\d+(\.\d+)?/g;
function blockNumbers(d){return d.match(BLOCK_NUMBER)??[];}
function blockLerpPath(first,second,amount){
  const before=blockNumbers(first),after=blockNumbers(second);
  if(before.length!==after.length)return second;
  let index=0;
  return second.replace(BLOCK_NUMBER,()=>{
    const value=Number(before[index])+(Number(after[index])-Number(before[index]))*amount;
    index++;
    return trimBlock(value);
  });
}
function blockMorphable(before,item){
  if(before.t!==item.t)return false;
  if(before.t==="path")return blockNumbers(before.d).length===blockNumbers(item.d).length;
  if(before.t==="text")return before.text===item.text;
  return true;
}
// How much of a step a block that is LEAVING gets, matching the graph lane's
// DEPARTURE. A block going away used to fade across the whole transition, so a
// container being removed was still half there while what replaced it was
// arriving underneath.
const BLOCK_DEPARTURE = 0.45;
const blockLeaving = (amount) => Math.max(0, 1 - amount / BLOCK_DEPARTURE);
function blockFaded(item,op){return item.t==="hit"?item:{...item,op};}
function blockMorph(before,item,amount){
  if(item.t==="path")return{...item,d:blockLerpPath(before.d,item.d,amount),
    tx:before.tx+(item.tx-before.tx)*amount,ty:before.ty+(item.ty-before.ty)*amount,
    op:before.op+(item.op-before.op)*amount};
  // Straight into place: an arc bows a short horizontal move sideways and
  // looks like a hop rather than settling in.
  if(item.t==="text")return{...item,x:before.x+(item.x-before.x)*amount,
    y:before.y+(item.y-before.y)*amount,size:before.size+(item.size-before.size)*amount,
    op:before.op+(item.op-before.op)*amount};
  return item;
}
function interpolateBlocks(previous,next,amount){
  // Paired on WHO a block is, not where it sits. A path is a position, and
  // removing a wrapper renumbers everything under it: keyed on the path, a
  // subtree that a rewrite did not touch was a set of different blocks and the
  // whole of it cross-faded [reported 2026-09-04].
  const nameOf=(item)=>`${item.t}:${item.identity??item.key}`;
  const previousMap=new Map(previous.map((item)=>[nameOf(item),item]));
  const nextKeys=new Set(next.map(nameOf));
  const push=(map,key,value)=>map.set(key,[...(map.get(key)||[]),value]);
  const exiting=new Map(),entering=new Map();
  for(const item of previous)
    if(item.t==="text"&&!item.weight&&!nextKeys.has(nameOf(item)))push(exiting,item.text,item);
  for(const item of next)
    if(item.t==="text"&&!item.weight&&!previousMap.has(nameOf(item)))push(entering,item.text,item);
  // A glyph that persists but moved glides from where it was, matched only
  // when its text is unique on both sides so there is no question which went
  // where.
  const glide=new Map(),glided=new Set();
  for(const[text,arrivals]of entering){
    const departures=exiting.get(text);
    if(arrivals.length===1&&departures!==undefined&&departures.length===1){
      glide.set(nameOf(arrivals[0]),departures[0]);glided.add(nameOf(departures[0]));
    }
  }
  const output=[],going=new Set();
  const leave=(item)=>{going.add(item);output.push(item);};
  for(const item of next){
    if(item.t==="hit")continue;
    const before=previousMap.get(nameOf(item))??glide.get(nameOf(item));
    if(before===undefined)output.push(blockFaded(item,amount));
    else if(blockMorphable(before,item))output.push(blockMorph(before,item,amount));
    else{output.push(blockFaded(item,amount));
      leave(blockFaded({...before,key:`${before.key}:x`},blockLeaving(amount)));}
  }
  for(const item of previous)
    if(item.t!=="hit"&&!nextKeys.has(nameOf(item))&&!glided.has(nameOf(item)))
      leave(blockFaded(item,blockLeaving(amount)));
  // A drawing is a stack of NESTED boxes and the deeper one is painted later,
  // because a container's fill covers what is inside it. A block that is
  // leaving was appended after all of them, so a container being removed was
  // painted over the body that had arrived inside it. By depth first: every
  // departing block first instead would bury a leaving CHILD under its own
  // parent's fill and it would vanish rather than fade.
  return output.map((item,index)=>[item,index]).sort((left,right)=>{
    const under=blockDepth(left[0].key),over=blockDepth(right[0].key);
    if(under!==over)return under-over;
    const off=Number(going.has(right[0]))-Number(going.has(left[0]));
    return off!==0?off:left[1]-right[1];
  }).map(([item])=>item);
}
// How deeply nested a block is, read off its structural key the way
// `blocks.structural_path` does.
function blockDepth(key){
  if(key.length<4||!"btr".includes(key[0])||key.slice(1,3)!==":[")return 0;
  const end=key.indexOf("]",3);
  if(end<0)return 0;
  return key.slice(3,end).split(",").filter((part)=>part!=="").length;
}
function paintBlocks(scene,primitives){const output=[];for(const item of primitives){if(item.t==="path")output.push(svgElement("path",{class:item.key==="sel"?"blk-sel":"blk-block",d:item.d,transform:`translate(${item.tx} ${item.ty})`,fill:item.fill,stroke:item.stroke,"stroke-width":item.strokeWidth??1,opacity:item.op,...(item.dataPath===undefined?{}:{"data-path":item.dataPath})}));else if(item.t==="text"){const text=svgElement("text",{class:item.weight?"blk-hole-text":"blk-glyph",x:item.x,y:item.y,"font-size":item.size,fill:item.fill,opacity:item.op});text.textContent=item.text;output.push(text);}else output.push(svgElement("rect",{class:"blk-hit","data-path":item.dataPath,x:item.x,y:item.y,width:item.w,height:item.h}));}scene.replaceChildren(...output);}
function blockViewRect(boxes,settings){const maxWidth=Math.max(1,...boxes.map((box)=>box.x+box.w));const maxHeight=Math.max(1,...boxes.map((box)=>box.y+box.h));return{x:-settings.row,y:-settings.row,w:maxWidth+2*settings.row,h:maxHeight+2*settings.row};}
function setBlockRect(svgBlock,rect){svgBlock.setAttribute("viewBox",`${rect.x} ${rect.y} ${rect.w} ${rect.h}`);svgBlock.setAttribute("preserveAspectRatio","xMidYMid meet");}
function paintBlockRegions(layer,regions){
  // The same boxes `frames.regions_svg` draws, from the same records: a space
  // is a labelled dashed rectangle, a hyperpose the same in cyan, and the
  // collapse barrier a plain rule because it divides rather than encloses.
  const output=[];
  for(const region of regions??[]){
    const shown=region.op??1;
    if(shown<=0.02)continue;
    const style=REGION_STYLES[region.style]??REGION_STYLES.space;
    output.push(svgElement("rect",{x:region.x,y:region.y,width:region.width,height:region.height,
      rx:style.radius,fill:"none",stroke:style.stroke,"stroke-width":1.25,
      "stroke-dasharray":style.dash,"stroke-opacity":(style.opacity*shown).toFixed(3)}));
    if(!region.label)continue;
    const label=svgElement("text",{class:"pe-region-name",x:region.x+12,y:region.y+12,fill:style.label,
      "font-size":11,"font-family":"ui-monospace,monospace",
      opacity:(style.labelOpacity*shown).toFixed(3)});
    label.textContent=region.label;output.push(label);
  }
  layer.replaceChildren(...output);
}
// A settle law overshoots, so it moves a box but must not set its opacity:
// `amount` is presence and `travel` is movement, which is how the Graph lane
// and `frames.interpolate_regions` already separate them.
function interpolateBlockRegions(previous,next,amount,travel){
  // Keyed the way the graph player keys them: a box that is in both turns
  // moves, one that is only in the new turn fades in, and one that is only in
  // the old turn fades out. A hyperpose box exists for the turns its call has
  // fanned and for no others, so this is how it opens and closes.
  const was=new Map((previous??[]).map((region)=>[region.key,region]));
  const now=new Map((next??[]).map((region)=>[region.key,region]));
  const output=[];
  for(const region of next??[]){
    const before=was.get(region.key);
    if(before===undefined){output.push({...region,op:amount});continue;}
    output.push({...region,
      x:before.x+(region.x-before.x)*travel,
      y:before.y+(region.y-before.y)*travel,
      width:before.width+(region.width-before.width)*travel,
      height:before.height+(region.height-before.height)*travel,
      op:1});
  }
  for(const region of previous??[]){
    if(!now.has(region.key))output.push({...region,op:1-amount});
  }
  return output;
}
function blockStructuralPath(key){
  // Components as WRITTEN, the way `blocks._structural_path` reads them: the
  // root one names a program slot rather than a position, so it is not a
  // number, and the path is only ever compared and re-joined.
  if(key.length>3&&"btr".includes(key[0])&&key.slice(1).startsWith(":[")){
    const end=key.indexOf("]",3);
    if(end>=0)return blockPathParts(key.slice(2,end+1));
  }
  return[key];
}
function blockDestinationFill(targetKey,future){const path=blockStructuralPath(targetKey);
  const paths=new Map(future.filter((item)=>item.t==="path").map((item)=>[item.key,item.fill]));
  for(let length=path.length-1;length>=0;length--){const key=`b:${blockKey(path.slice(0,length))}`;
    if(paths.has(key))return paths.get(key);}
  return "#2b313b";
}
function substitutionMotion() {
  return state.trace?.payload.substitutionMotion ?? payload.settings.substitutionMotion;
}
function blockSubstitutionSpecs(primitives, rect, settings) {
  if (state.trace === null) return [];
  let contexts = state.trace.payload.events[state.trace.index]?.substitutions,phase="transfer";
  if(!Array.isArray(contexts)||contexts.length===0){const following=state.trace.payload.events[state.trace.index+1];
    if(following?.kind==="substitute"&&Array.isArray(following.substitutions)&&following.substitutions.length>0){
      contexts=following.substitutions;phase="source";}}
  if (!Array.isArray(contexts)) return [];
  const futureIndex=Math.min(state.trace.index+1,state.trace.graphs.length-1);
  const future=blockPrimitives(placeBlocks(graphAtoms(state.trace.graphs[futureIndex]),settings,blockPlacement(futureIndex)?.spots??null),settings,null);
  const motion=substitutionMotion();
  const output=[];
  const cell=(item)=>blockStructuralPath(item.key)[0];
  // Where a block glyph sits inside its form. A block draws the head as its
  // own child, so the key path IS the atom path, which is what a binding's
  // recorded position is compared against.
  const at=(item)=>blockStructuralPath(item.key).slice(1).join(",");
  const glyphs=primitives.filter((item)=>item.t==="text");
  // Both ends are cells of THIS turn: `from` holds the call the values leave
  // and `into` the equation instance drawn beside it that they arrive in. They
  // travel with the group rather than with the turn because one call can be
  // matched against two equations at once, and because the same position means
  // different things in each -- at [1] the call `(f 1)` has the `1` and the
  // instance `(= (f $a) ...)` has `(f $a)`.
  for(const group of contexts){for(const binding of group.bindings){
    // A hole outside the equation being applied is not a destination, however
    // it is spelled: a program whose equations share variable names fired a
    // token into every one of them, most of them stored equations drawn
    // receded precisely because they are not what is happening.
    const targets=glyphs.filter((item)=>item.text===binding.variable&&cell(item)===group.into);
    // And a value comes from WHERE IT SAT in the call. Unification is
    // positional, so the binding carries that position and the node is looked
    // up rather than searched for: a node carrying the same text is a
    // different value spelled the same way, and the middle of the frame is not
    // a place in the program at all.
    const wanted=(binding.path??[]).join(",");
    const origin=glyphs.find((item)=>cell(item)===group.from&&at(item)===wanted);
    if(origin===undefined)continue;
    targets.forEach((target,targetIndex)=>{const originX=origin.x,originY=origin.y;
      const distance=Math.hypot(target.x-originX,target.y-originY),direction=target.x<originX?-1:1;
      const spread=(targetIndex-(targets.length-1)/2)*motion.fanSpacing;
      output.push({variable:binding.variable,value:binding.value,originX,originY,sourceKey:origin.key,phase,
        role:binding.role??"symbol",
        targetX:target.x,targetY:target.y,targetKey:target.key,
        originWidth:origin.width??Math.max(28,binding.value.length*7.44+14),
        targetWidth:Math.max(26,binding.variable.length*10+10),
        bend:direction*Math.min(motion.curveMaxBend,motion.curveMinBend+distance*motion.curveDistanceRatio)+spread,
        fill:blockDestinationFill(target.key,future),textColor:binding.glyphColor??roleGlyphColor(binding.role)});});
  }}
  return output;
}
__PETTAGRAPHER_SUBSTITUTION_MOTION__
function outgoingBlockTargets(previous,next){return next.length>0?new Set():new Set(previous.map((item)=>item.targetKey).filter(Boolean));}
function alignBlockMaterialization(primitives,previous,next,substitutions){const targets=outgoingBlockTargets(previous,next);if(targets.size===0)return substitutions;
  const byKey=new Map(primitives.filter((item)=>item.t==="text").map((item)=>[item.key,item])),motion=substitutionMotion();
  return substitutions.map((item)=>{const primitive=byKey.get(item.targetKey);if(primitive===undefined||!targets.has(item.targetKey))return item;
    const progress=Math.max(0,1-(item.tokenOp??0)),linear=Math.min(1,Math.max(0,(progress-motion.materializeMoveStart)/(1-motion.materializeMoveStart)));
    const move=linear*linear*(3-2*linear);return{...item,targetX:item.targetX+(primitive.x-item.targetX)*move,targetY:item.targetY+(primitive.y-item.targetY)*move};});}
function withoutOutgoingBlockHoles(primitives,previous,next,substitutions){
  const sources=new Map(substitutions.filter((item)=>item.phase==="source"&&item.sourceKey)
    .map((item)=>[item.sourceKey,item]));
  const targets=outgoingBlockTargets(previous,next);if(targets.size===0&&sources.size===0)return primitives;
  const motion=substitutionMotion(),targetBlocks=new Map([...targets].map((key)=>[key.replace("t:","b:"),key]));
  const glows=new Map(substitutions.filter((item)=>item.targetKey?.startsWith("t:"))
    .map((item)=>[item.targetKey.replace("t:","b:"),item.targetOp]));
  const materialization=new Map(substitutions.filter((item)=>item.targetKey)
    .map((item)=>[item.targetKey,item]));
  const output=[];for(const item of primitives){const source=sources.get(item.key),sourceOpacity=source?.tokenOp??0;
    // A value being read out of a block LIGHTS THE BLOCK UP. The glyph used to
    // fade out while a pill of the same value faded in at the same point, so
    // the middle of every transition drew both and the block read as having two
    // of everything [reported 2026-09-04]. A block cannot morph into the token
    // the way a graph node does, so it keeps its glyph and brightens instead.
    if(sourceOpacity>0.02){output.push(item.t==="text"
      ?{...item,fill:lerpColor(item.fill,"#f2cc60",sourceOpacity)}:item);continue;}
    if(targets.has(item.key.replace(/:x$/,"")))continue;
    const target=targetBlocks.get(item.key);
    if(target!==undefined){const glow=glows.get(item.key)||0;if(glow>0.02)output.push({...item,key:`${item.key}:glow`,
      fill:"none",stroke:"#f2cc60",strokeWidth:motion.targetStrokeWidth*glow,dataPath:undefined});continue;}
    if(item.t==="text"&&targets.has(item.key)){const placement=materialization.get(item.key),progress=placement===undefined?1:Math.max(0,1-(placement.tokenOp??0));
      const scale=motion.materializeScaleStart+(1-motion.materializeScaleStart)*progress;
      output.push({...item,
        x:placement===undefined?item.x:placement.targetX,
        y:placement===undefined?item.y:placement.targetY,
        size:item.size*scale});continue;}
    output.push(item);}return output;
}
function paintBlockSubstitutions(svgBlock, substitutions, settings) {
  const motion=substitutionMotion();
  let layer=svgBlock.querySelector(".pe-substitution-scene");
  if(layer===null){layer=svgElement("g",{class:"pe-substitution-scene"});svgBlock.appendChild(layer);}
  const output=[],tokenItems=[];
  for(const item of substitutions){
    const dx=item.targetX-item.originX,dy=item.targetY-item.originY,distance=Math.max(1,Math.hypot(dx,dy));
    const overlapLimit=Math.max((item.originWidth||28)/2,11)+Math.max((item.targetWidth||26)/2,11)+motion.overlapPadding;
    const px=-dy/distance,py=dx/distance,controlX=(item.originX+item.targetX)/2+px*item.bend,controlY=(item.originY+item.targetY)/2+py*item.bend;
    const startDx=controlX-item.originX,startDy=controlY-item.originY,startLength=Math.max(1,Math.hypot(startDx,startDy));
    const endDx=item.targetX-controlX,endDy=item.targetY-controlY,endLength=Math.max(1,Math.hypot(endDx,endDy));
    const startUx=startDx/startLength,startUy=startDy/startLength,endUx=endDx/endLength,endUy=endDy/endLength;
    const sourceRx=Math.max(14,(item.originWidth||28)/2),sourceRadius=1/Math.sqrt((startUx/sourceRx)**2+(startUy/11)**2);
    const startX=item.originX+startUx*sourceRadius*motion.sourceAnchorRatio;
    const startY=item.originY+startUy*sourceRadius*motion.sourceAnchorRatio;
    const targetRx=Math.max(13,(item.targetWidth||26)/2),targetRadius=1/Math.sqrt((endUx/targetRx)**2+(endUy/11)**2);
    const endX=item.targetX-endUx*targetRadius,endY=item.targetY-endUy*targetRadius;
    const inverse=1-item.progress,x=inverse*inverse*item.originX+2*inverse*item.progress*controlX+item.progress*item.progress*item.targetX;
    const y=inverse*inverse*item.originY+2*inverse*item.progress*controlY+item.progress*item.progress*item.targetY;
    let routeLength=0,previousX=startX,previousY=startY;
    for(let sample=1;sample<=motion.pathSamples;sample++){const amount=sample/motion.pathSamples,inverseAmount=1-amount;
      const routeX=inverseAmount*inverseAmount*startX+2*inverseAmount*amount*controlX+amount*amount*endX;
      const routeY=inverseAmount*inverseAmount*startY+2*inverseAmount*amount*controlY+amount*amount*endY;
      routeLength+=Math.hypot(routeX-previousX,routeY-previousY);previousX=routeX;previousY=routeY;}
    const arrow=Math.min(motion.arrowMaxLength,Math.max(motion.arrowMinLength,routeLength*motion.arrowLengthRatio)),half=arrow*motion.arrowWidthRatio;
    const baseX=endX-endUx*arrow,baseY=endY-endUy*arrow,headPx=-endUy*half,headPy=endUx*half,routeOpacity=item.op*motion.routeOpacity;
    const arrowheadOpacity=routeOpacity*Math.min(1,Math.max(0,(item.progress-motion.arrowRevealStart)/(1-motion.arrowRevealStart)));
    if(distance>overlapLimit&&routeOpacity>0.02){output.push(svgElement("path",{d:`M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`,
      fill:"none",stroke:"#f2cc60","stroke-width":motion.strokeWidth,"stroke-linecap":"round",opacity:routeOpacity,
      pathLength:1,"stroke-dasharray":1,"stroke-dashoffset":1-item.progress}));
      output.push(svgElement("polygon",{points:`${endX},${endY} ${baseX+headPx},${baseY+headPy} ${baseX-headPx},${baseY-headPy}`,fill:"#f2cc60",opacity:arrowheadOpacity}));}
    const width=Math.max(28,[...item.value].length*settings.unit+10);
    tokenItems.push({...item,x,y,width,opacity:item.phase==="source"?0:item.tokenOp});
  }
  for(const item of fanoutTokens(tokenItems,motion)){
    const token=svgElement("g",{class:"mg-sub-token",transform:`translate(${item.x} ${item.y})`,opacity:item.opacity});
    token.appendChild(svgElement("rect",{x:-item.width/2,y:-11,width:item.width,height:22,rx:11,fill:item.fill,stroke:"#d29922","stroke-width":0.8}));
    const label=svgElement("text",{x:0,y:0,fill:item.textColor??roleGlyphColor(item.role),"font-size":settings.font,
      "font-weight":400,"font-family":"Iosevka, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"});label.textContent=item.value;
    token.appendChild(label);output.push(token);
  }
  layer.replaceChildren(...output);
  const scene=svgBlock.querySelector(".pe-block-scene");
  const targets=new Map();for(const item of substitutions){if(item.targetKey?.startsWith("t:")){
    const path=item.targetKey.slice(2);targets.set(path,Math.max(targets.get(path)||0,item.targetOp));}}
  for(const [path,glow] of targets){const target=scene?.querySelector(`[data-path="${CSS.escape(path)}"]`);
    if(target!==null&&target!==undefined){const baseStroke=target.getAttribute("stroke")||"none";
      const baseWidth=Number(target.getAttribute("stroke-width")||1);
      const visibleWidth=baseStroke==="none"?0:baseWidth;
      target.style.stroke=baseStroke==="none"?"#f2cc60":lerpColor(baseStroke,"#f2cc60",glow);
      target.style.strokeWidth=String(visibleWidth+(motion.targetStrokeWidth-visibleWidth)*glow);}}
}
function blockPlacement(index) {
  // What Python decided about this turn: the stage, the scale, where every
  // form goes and what boxes are drawn round them. `null` for the editor's own
  // frame and for a trace of bare terms, neither of which is a program with
  // slots to place.
  const blocks = state.trace?.payload.blocks;
  return Array.isArray(blocks) ? blocks[index] ?? null : null;
}
function renderBlocks(animate=false) {
  const placement=state.trace===null?null:blockPlacement(state.trace.index);
  const settings=blockSettings(placement?.scale??1);
  const marks=placement===null?null:{identities:placement.identities??{},contained:new Set(placement.contained??[])};
  const boxes=placeBlocks(graphAtoms(activeGraph()),settings,placement?.spots??null,marks);
  const next=blockPrimitives(boxes,settings,state.trace===null?state.blockPath:null,marks);
  const nextRect=placement===null?blockViewRect(boxes,settings):{
    x:placement.view.x,y:placement.view.y,w:placement.view.width,h:placement.view.height};
  const nextRegions=placement?.regions??[];
  const nextSubstitutions=blockSubstitutionSpecs(next,nextRect,settings);
  let svgBlock=blocksPanel.querySelector(".pe-block-svg"),scene=svgBlock?.querySelector(".pe-block-scene");
  let regionLayer=svgBlock?.querySelector(".pe-block-regions");
  if(svgBlock===null||scene===null||regionLayer===null||regionLayer===undefined){svgBlock=svgElement("svg",{class:"pe-block-svg",xmlns:SVG_NS});regionLayer=svgElement("g",{class:"pe-block-regions"});scene=svgElement("g",{class:"pe-block-scene"});svgBlock.appendChild(regionLayer);svgBlock.appendChild(scene);const canvas=document.createElement("div");canvas.className="pe-block-canvas";const program=document.createElement("div");program.className="pe-program";program.appendChild(svgBlock);canvas.appendChild(program);blocksPanel.replaceChildren(canvas);}
  svgBlock.style.background="transparent";
  if(state.blockRaf!==0){cancelAnimationFrame(state.blockRaf);state.blockRaf=0;state.blockPending=null;}
  if(!animate||state.blockFrame.length===0||state.blockRect===null||window.matchMedia("(prefers-reduced-motion: reduce)").matches){paintBlocks(scene,next);paintBlockRegions(regionLayer,nextRegions);paintBlockSubstitutions(svgBlock,interpolateSubstitutions(nextSubstitutions,nextSubstitutions,1,substitutionMotion(),false),settings);setBlockRect(svgBlock,nextRect);state.blockFrame=next;state.blockRect=nextRect;state.blockRegions=nextRegions;state.blockSubstitutions=nextSubstitutions;state.blockPending=null;applyBlockTransform();return;}
  const previous=state.blockFrame,previousRect=state.blockRect,previousSubstitutions=state.blockSubstitutions,previousRegions=state.blockRegions;state.blockPending=next;const duration=state.trace?.payload.duration??payload.settings.animation.morphMs;const start=performance.now();const step=(now)=>{const elapsed=Math.min(1,(now-start)/duration),progress=animationCurve("progressCurve",elapsed),travel=animationCurve("settleCurve",elapsed),interpolated=interpolateBlocks(previous,next,progress),substitutions=alignBlockMaterialization(interpolated,previousSubstitutions,nextSubstitutions,interpolateSubstitutions(previousSubstitutions,nextSubstitutions,progress,substitutionMotion(),false)),currentRect={x:previousRect.x+(nextRect.x-previousRect.x)*travel,y:previousRect.y+(nextRect.y-previousRect.y)*travel,w:previousRect.w+(nextRect.w-previousRect.w)*travel,h:previousRect.h+(nextRect.h-previousRect.h)*travel};paintBlocks(scene,withoutOutgoingBlockHoles(interpolated,previousSubstitutions,nextSubstitutions,substitutions));paintBlockRegions(regionLayer,interpolateBlockRegions(previousRegions,nextRegions,progress,travel));paintBlockSubstitutions(svgBlock,substitutions,settings);setBlockRect(svgBlock,currentRect);state.blockFrame=interpolated;state.blockRect=currentRect;state.blockSubstitutions=substitutions;if(elapsed<1)state.blockRaf=requestAnimationFrame(step);else{state.blockRaf=0;paintBlocks(scene,next);paintBlockRegions(regionLayer,nextRegions);paintBlockSubstitutions(svgBlock,interpolateSubstitutions(nextSubstitutions,nextSubstitutions,1,substitutionMotion(),false),settings);setBlockRect(svgBlock,nextRect);state.blockFrame=next;state.blockRect=nextRect;state.blockRegions=nextRegions;state.blockSubstitutions=nextSubstitutions;state.blockPending=null;}};state.blockRaf=requestAnimationFrame(step);applyBlockTransform();
}
function applyBlockTransform() {
  const canvas=blocksPanel.querySelector(".pe-block-canvas"); const program=blocksPanel.querySelector(".pe-program");
  if (canvas===null||program===null)return;
  const camera=playbackCamera("blocks");
  if(camera!==null){program.style.transform=`translate(${camera.panX}px,${camera.panY}px) scale(${camera.scale})`;
    canvas.style.width=`${blocksPanel.clientWidth}px`;canvas.style.height=`${blocksPanel.clientHeight}px`;return;}
  program.style.transform=`scale(${state.blockScale})`;
  canvas.style.width=`${Math.max(blocksPanel.clientWidth,program.offsetWidth*state.blockScale)}px`;
  canvas.style.height=`${Math.max(blocksPanel.clientHeight,program.offsetHeight*state.blockScale)}px`;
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
  const graph = activeGraph();
  if (graph.nodes.length === 0) return null;
  const xs = graph.nodes.map((node) => node.x);
  const ys = graph.nodes.map((node) => node.y);
  return { minX: Math.min(...xs) - 50, maxX: Math.max(...xs) + 50,
    minY: Math.min(...ys) - 42, maxY: Math.max(...ys) + 42 };
}

function fitGraph() {
  if (state.trace !== null) {
    cancelPlaybackCameraReturn(state.view);
    restPlaybackCamera(state.view);
    return;
  }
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
  const parts = blockPathParts(path).map(Number);
  let atom = atoms[parts[0]];
  if (atom === undefined) return null;
  for (const index of parts.slice(1)) {
    if (atom.kind !== "expr" || atom.children[index] === undefined) return null;
    atom = atom.children[index];
  }
  return atom;
}

function parentForPath(atoms, path) {
  const parts = blockPathParts(path).map(Number);
  if (parts.length === 1) return { list: atoms, index: parts[0] };
  const parent = atomAtPath(atoms, blockKey(parts.slice(0, -1)));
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
  if ((operation === "size" || operation === "shade" || operation === "label") && items.length === 3) {
    return { operation, target: word(items[1]), value: word(items[2]) };
  }
  if (operation === "background" && items.length === 2) return { operation, target: null, value: word(items[1]) };
  if ((operation === "size-by" || operation === "shade-by") && items.length === 2) {
    return { operation, target: null, value: word(items[1]) };
  }
  throw new Error(`unsupported grapher directive: ${source}`);
}

function applyRange(overlays, values, property) {
  if (values.length === 0) return;
  const numbers = values.map((entry) => entry[1]);
  const minimum = Math.min(...numbers); const maximum = Math.max(...numbers); const span = maximum - minimum;
  for (const [id, value] of values) {
    const amount = span === 0 ? 0.5 : (value - minimum) / span;
    if (property === "shade") {
      overlays.get(id).color = amount < 0.5 ? lerpColor("#3fb950", "#f2cc60", amount * 2)
        : lerpColor("#f2cc60", "#f85149", (amount - 0.5) * 2);
    } else overlays.get(id).size = 0.8 + amount * 1.2;
  }
}

async function requestDirectiveMappers(sources, records, generation, focus, relayout) {
  const mappers = records.filter((record) => record.operation === "size-by" || record.operation === "shade-by");
  try {
    const response = await api("/api/map", {
      source: programSource(), functions: mappers.map((record) => record.value),
      nodes: state.graph.nodes.map((node) => composedNode(node.id)),
    });
    if (generation !== state.mapperGeneration) return;
    applyDirectives(sources, focus, relayout, response.values, generation);
  } catch (error) {
    if (generation === state.mapperGeneration) {
      fail(`Visual mapper failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

function applyDirectives(sources, focus = true, relayout = true, mapperValues = null, generation = null) {
  const records = sources.map(directiveRecord);
  const mapperRecords = records.filter((record) => record.operation === "size-by" || record.operation === "shade-by");
  if (generation === null) {
    state.mapperGeneration += 1;
    generation = state.mapperGeneration;
  }
  if (mapperValues !== null) {
    if (!Array.isArray(mapperValues) || mapperValues.length !== mapperRecords.length) {
      throw new Error("PeTTa returned the wrong number of visual mapper result sets");
    }
  }
  const overlays = new Map();
  const focusNodes = [];
  const sizeValues = [];
  const shadeValues = [];
  let background = "#1b1d23";
  for (const node of state.graph.nodes) overlays.set(node.id, { color: null, highlight: false, size: 1, label: null });
  if (mapperValues !== null) {
    mapperRecords.forEach((record, mapperIndex) => {
      const values = mapperValues[mapperIndex];
      if (!Array.isArray(values) || values.length !== state.graph.nodes.length) {
        throw new Error(`PeTTa returned the wrong number of values for ${record.operation}`);
      }
      const pairs = [];
      values.forEach((value, nodeIndex) => {
        if (value === null) return;
        if (typeof value !== "number" || !Number.isFinite(value)) {
          throw new Error(`PeTTa returned a non-finite value for ${record.operation}`);
        }
        pairs.push([state.graph.nodes[nodeIndex].id, value]);
      });
      applyRange(overlays, pairs, record.operation === "shade-by" ? "shade" : "size");
    });
  }
  for (const record of records) {
    if (record.operation === "background") {
      const source = record.value.replace(/^"|"$/g, "");
      background = DIRECTIVE_COLORS[source.toLowerCase()] || (/^#[0-9a-fA-F]{3,8}$/.test(source) ? source : null);
      if (background === null) throw new Error(`invalid grapher color in directive: ${record.value}`);
      continue;
    }
    if (record.operation === "size-by" || record.operation === "shade-by") continue;
    const matches = state.graph.nodes.filter((node) => targetMatches(node, record.target));
    for (const node of matches) {
      const overlay = overlays.get(node.id);
      if (record.operation === "color") {
        const source = record.value.replace(/^"|"$/g, "");
        const color = DIRECTIVE_COLORS[source.toLowerCase()] || (/^#[0-9a-fA-F]{3,8}$/.test(source) ? source : null);
        if (color === null) throw new Error(`invalid grapher color in directive: ${record.value}`);
        overlay.color = color;
      } else if (record.operation === "highlight") overlay.highlight = true;
      else if (record.operation === "label") overlay.label = record.value.replace(/^"|"$/g, "");
      else if (record.operation === "size") {
        const size = Number(record.value);
        if (!Number.isFinite(size)) throw new Error(`size directive needs a finite number: ${record.value}`);
        sizeValues.push([node.id, size]);
      } else if (record.operation === "shade") {
        const shade = Number(record.value);
        if (!Number.isFinite(shade)) throw new Error(`shade directive needs a finite number: ${record.value}`);
        shadeValues.push([node.id, shade]);
      } else if (record.operation === "focus" && !focusNodes.some((candidate) => candidate.id === node.id)) {
        focusNodes.push(node);
      }
    }
  }
  applyRange(overlays, shadeValues, "shade");
  applyRange(overlays, sizeValues, "size");
  state.directives = [...sources];
  state.overlays = overlays;
  svg.style.background = background;
  blocksPanel.style.backgroundColor = background;
  if (relayout && records.some((record) => record.operation === "size" || record.operation === "size-by")) tidyGraph(state.graph);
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
  if (mapperRecords.length > 0 && mapperValues === null) {
    if (payload.apiBase === null) throw new Error("shade-by and size-by need python -m mettagrapher serve");
    void requestDirectiveMappers(sources, records, generation, focus, relayout);
  }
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
  addDotButton.disabled = view === "blocks" || state.trace !== null;
  if (state.trace !== null) renderTraceStep(false);
  else if (view === "blocks") renderBlocks();
  else window.requestAnimationFrame(fitGraph);
  if (state.trace === null) inform(view === "graph" ? "Graph view" : "Blocks view");
}

function safeJson(value) {
  return JSON.stringify(value).replaceAll("&", "\\u0026").replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
}

function editorTraceFrame(graph) {
  const children = (id) => graph.edges.filter((edge) => edge[0] === id).map((edge) => edge[1]);
  const parents = (id) => graph.edges.filter((edge) => edge[1] === id).map((edge) => edge[0]);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const ordered = (id) => children(id).map((child) => byId.get(child)).filter(Boolean).sort((left, right) => {
    const delta = Math.abs(left.x - right.x) < 0.01 ? left.y - right.y : left.x - right.x;
    return delta;
  });
  const keys = new Map();
  const visit = (id, key) => {
    keys.set(id, key);
    ordered(id).forEach((child, index) => visit(child.id, `${key}.${index}`));
  };
  graph.nodes.filter((node) => parents(node.id).length === 0).forEach((head, index) => visit(head.id, `h${index}`));
  const nodes = graph.nodes.map((node) => {
    const role = roleFor(node),style=ROLE_STYLES[role]||ROLE_STYLES.symbol;
    return {
      key: keys.get(node.id), leaf: children(node.id).length === 0,
      x: node.x, y: node.y, name: node.name, kind: node.kind, role,
      width: widthFor(node), text: displayText(node),
      fill: style.fill, textColor: style.text, border: style.border, borderOpacity: style.borderOpacity,
      hollow: role === "variable", active: false, control: ["control","parallel","async"].includes(role), label: "",
    };
  });
  // The colour each node is DRAWN, looked up rather than worked out again, so
  // the two cannot drift apart the way the graph lane's did.
  const fills = new Map(nodes.map((node) => [node.key, node.fill]));
  const edges = graph.edges.map(([parentId, childId]) => {
    const a = keys.get(parentId), b = keys.get(childId);
    return {
      key: `${a}>${b}`, a, b,
      colorA: fills.get(a) || COLORS.symbol,
      colorB: fills.get(b) || COLORS.symbol,
    };
  });
  const width = Math.max(1, svg.clientWidth), height = Math.max(1, svg.clientHeight);
  const fit = Math.min(width / 800, height / 440);
  const offsetX = (width - 800 * fit) / 2, offsetY = (height - 440 * fit) / 2;
  return { nodes, edges, viewport: {
    scale: state.viewport.scale / fit,
    panX: (state.viewport.panX - offsetX) / fit,
    panY: (state.viewport.panY - offsetY) / fit,
  } };
}

function withEditorFrame(trace) {
  const terms = graphAtoms(state.graph).map(atomSource);
  return {
    ...trace,
    events: [{ kind: "edit", label: "editable program", terms, answer: null, substitutions: [] }, ...trace.events],
    frontiers: [terms, ...trace.frontiers],
    frames: [editorTraceFrame(state.graph), ...trace.frames],
    // The edit frame is the program as typed, which no reduction placed, so it
    // has NO placement and falls back to the plain stack. Leaving it out of
    // this array instead would slide every later frame's placement onto the
    // frame before it.
    blocks: Array.isArray(trace.blocks) ? [null, ...trace.blocks] : trace.blocks,
  };
}

function seamlessPlayerSource(trace) {
  if (!payload.playerTemplate.includes(payload.playerMarker)) throw new Error("reduction player template marker was not found");
  const seamless = `<style>
    html, body { width: 100%; height: 100%; overflow: hidden; }
    body { margin: 0; padding: 0; background: #1b1d23; }
    body > h1, .mg-controls { display: none !important; }
    .mg-stage { width: 100%; height: 100%; }
    #mg-trace { width: 100%; height: 100%; border-radius: 0; }
  </style>`;
  return payload.playerTemplate.replace("</head>", `${seamless}</head>`)
    .replace(payload.playerMarker, safeJson(trace));
}

function traceText(event) {
  if (typeof event.label === "string") return event.label;
  return event.kind === "exit" ? `exit depth ${event.depth}: ${event.term} = ${event.answer}`
    : `call depth ${event.depth}: ${event.term}`;
}

function traceWorker() {
  return traceSurface.contentWindow?.pettagrapherReduction;
}

function cancelTraceTimer() {
  if (state.trace !== null && state.trace.syncTimer !== 0) window.clearInterval(state.trace.syncTimer);
  if (state.trace !== null) state.trace.syncTimer = 0;
}

function updateTraceControls() {
  const trace = state.trace;
  const active = trace !== null;
  workPanel.classList.toggle("tracing", active);
  studioPanel.classList.toggle("tracing", active);
  for (const button of editButtons) button.disabled = active;
  addDotButton.disabled = active || state.view === "blocks";
  playButton.disabled = active && (!trace.workerReady || trace.stopping);
  stopButton.disabled = !active || trace.stopping;
  prevButton.disabled = !active || trace.index === 0;
  nextButton.disabled = !active || trace.index === trace.graphs.length - 1;
  playButton.textContent = !active ? "Play" : trace.playing ? "Pause" : trace.index === trace.graphs.length - 1 ? "Replay" : "Play";
}

function renderTraceStep(animate = true) {
  const trace = state.trace;
  if (trace === null) return;
  svg.classList.toggle("pe-hidden", state.view !== "graph");
  blocksPanel.classList.toggle("pe-hidden", state.view !== "blocks");
  world.style.visibility = state.view === "graph" && trace.scene !== null ? "hidden" : "";
  if (trace.scene !== null) trace.scene.style.display = state.view === "graph" ? "" : "none";
  if (state.view === "blocks") renderBlocks(animate);
  applyPlaybackCamera(state.view);
  updateTraceControls();
  inform(`${trace.index + 1}/${trace.graphs.length}  ${traceText(trace.payload.events[trace.index])}`);
}

function toggleTracePlayback() {
  const trace = state.trace;
  if (trace === null) return;
  const worker = traceWorker();
  if (typeof worker?.togglePlayback !== "function") return;
  worker.togglePlayback();
  syncTraceWorker();
  // Starting again is what asks for the playback framing, so a view the last
  // gesture left behind is returned here rather than 180 milliseconds after
  // that gesture. Pausing leaves the view where the viewer put it.
  if (state.trace?.playing) {
    returnPlaybackCamera("graph");
    returnPlaybackCamera("blocks");
  }
}

function syncTraceWorker() {
  const trace = state.trace;
  const worker = traceWorker();
  if (trace === null || typeof worker?.playbackState !== "function") return;
  const snapshot = worker.playbackState();
  const changed = trace.index !== snapshot.index;
  trace.workerReady = true;
  trace.index = snapshot.index;
  trace.playing = snapshot.playing;
  if (changed && state.view === "blocks") renderTraceStep(true);
  else {
    updateTraceControls();
    inform(`${trace.index + 1}/${trace.graphs.length}  ${traceText(snapshot.event)}`);
  }
}

function showTrace(trace) {
  if (!Array.isArray(trace.events) || trace.events.length === 0) throw new Error("PeTTa returned no reduction frames");
  if (!Array.isArray(trace.frontiers) || trace.frontiers.length !== trace.events.length) throw new Error("PeTTa reduction frontiers do not match their frame labels");
  cancelTraceTimer();
  // The outer Play action owns startup. Disabling iframe autoplay prevents a
  // configured autoplay timer from racing the one explicit start command.
  const playerTrace = { ...withEditorFrame(trace), autoplay: false };
  const graphs = [cloneGraph(state.graph), ...trace.frontiers.map((frontier, index) => {
    // An EMPTY frontier is a program whose every call has come off the line
    // into the answer belt. There is nothing left above it, and saying so is
    // the point of the frame.
    if (!Array.isArray(frontier) || !frontier.every((source) => typeof source === "string")) {
      throw new Error(`PeTTa reduction frontier ${index} has no display Atoms`);
    }
    return atomsToGraph(frontier.flatMap((source) => parseProgram(source)), new Map());
  })];
  const camera = () => ({ panX: 0, panY: 0, scale: 1, returnTimer: 0, returnRaf: 0 });
  // Settled onto the magnified stage once the trace is in state, below.
  const blockScroll = { left: blocksPanel.scrollLeft, top: blocksPanel.scrollTop };
  state.trace = { payload: playerTrace, graphs, index: 0, playing: false, workerReady: false,
    syncTimer: 0, scene: null, cameraLayer: null, cameras: { graph: camera(), blocks: camera() },
    blockScroll, playOnReady: true, stopping: false };
  // Both cameras start on the stage this run was laid out on, which is larger
  // than the nominal one when the drawing had to be magnified to stay readable.
  restPlaybackCamera("blocks");
  blocksPanel.scrollTo(0, 0);
  state.gesture = null;
  editor.style.display = "none";
  traceSurface.onload = () => {
    if (state.trace === null) return;
    const scene = traceSurface.contentDocument?.getElementById("mg-trace");
    if (scene === null || scene.namespaceURI !== SVG_NS) { fail("Reduction player did not provide an SVG scene"); return; }
    scene.classList.add("pe-reduction-scene");
    scene.setAttribute("x", "0"); scene.setAttribute("y", "0");
    scene.setAttribute("width", "100%"); scene.setAttribute("height", "100%");
    scene.style.width = "100%"; scene.style.height = "100%";
    const embeddedStyle = document.createElementNS(SVG_NS, "style");
    embeddedStyle.textContent = ".mg-trace-svg{background:transparent!important}#mg-canvas{fill:transparent!important}";
    scene.prepend(embeddedStyle);
    const cameraLayer = svgElement("g", { id: "pe-trace-camera" });
    cameraLayer.appendChild(scene);
    svg.appendChild(cameraLayer);
    state.trace.scene = scene;
    state.trace.cameraLayer = cameraLayer;
    restPlaybackCamera("graph");
    world.style.visibility = state.view === "graph" ? "hidden" : "";
    syncTraceWorker();
    const worker = traceWorker();
    if (state.trace.playOnReady && typeof worker?.togglePlayback === "function") {
      state.trace.playOnReady = false;
      worker.togglePlayback();
      syncTraceWorker();
    }
    state.trace.syncTimer = window.setInterval(syncTraceWorker, 40);
  };
  traceSurface.srcdoc = seamlessPlayerSource(playerTrace);
  renderTraceStep(false);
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
    if (state.trace !== null) { toggleTracePlayback(); return; }
    if (payload.apiBase !== null) {
      inform("Running on the local PeTTa engine");
      // The open example's slug travels with the buffer so the server can
      // resolve the program's own relative imports against the directory it
      // came from. An unopened buffer is text with no directory.
      const response = await api("/api/trace",
        { source: programSource(), head: state.headIndex, slug: examples.open ?? null });
      showTrace(response.trace);
      // Say what was animated. An assertion wrapper is unwrapped to the
      // computation it is about, so `!(test (fact 5) 120)` draws `(fact 5)`,
      // and the head being drawn is not always the last one.
      const raised = response.skipped.length === 0 ? "" :
        ` (${response.skipped.length} thing${response.skipped.length === 1 ? "" : "s"} missing from this drawing)`;
      inform(`Reducing ${response.query}${raised}`);
      return;
    }
    if (payload.trace !== null) { showTrace(payload.trace); return; }
    fail("Evaluation needs python -m mettagrapher serve.");
  } catch (error) { fail(`Evaluation failed: ${error instanceof Error ? error.message : String(error)}`); }
}

function beginPlay() {
  const pending = play();
  state.pendingPlay = pending;
  void pending.finally(() => { if (state.pendingPlay === pending) state.pendingPlay = null; });
  return pending;
}

async function evaluate() {
  if (payload.apiBase === null) { fail("Evaluation needs python -m mettagrapher serve."); return; }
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

async function stopTrace() {
  if (state.trace === null) return;
  const trace = state.trace;
  if (trace.stopping) return;
  trace.stopping = true;
  updateTraceControls();
  const worker = traceWorker();
  if (typeof worker?.returnToStart === "function") await worker.returnToStart();
  if (state.trace !== trace) return;
  cancelTraceTimer();
  cancelPlaybackCameraReturn("graph");
  cancelPlaybackCameraReturn("blocks");
  traceSurface.onload = null;
  trace.cameraLayer?.remove();
  traceSurface.srcdoc = "";
  world.style.visibility = "";
  state.trace = null;
  blocksPanel.scrollTo(trace.blockScroll.left, trace.blockScroll.top);
  updateTraceControls();
  if (state.view === "blocks") renderBlocks(); else {
    svg.classList.remove("pe-hidden"); renderGraph(); fitGraph();
  }
  inform("Returned to the editable program");
}

function reductionWorkerReady(worker) {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      worker.removeEventListener("load", loaded);
      reject(new Error("The reduction player did not load within 10 seconds"));
    }, 10000);
    const loaded = () => {
      if (typeof worker.contentWindow?.pettagrapherReduction?.renderGif !== "function") return;
      window.clearTimeout(timeout);
      worker.removeEventListener("load", loaded);
      resolve();
    };
    worker.addEventListener("load", loaded);
  });
}

async function renderTraceGif(download = false) {
  if (state.pendingPlay !== null) await state.pendingPlay;
  if (state.trace === null) { await beginPlay(); }
  if (state.trace === null) throw new Error("Start a reduction before exporting a GIF");
  if (!payload.playerTemplate.includes(payload.playerMarker)) throw new Error("reduction player template marker was not found");
  const worker = document.createElement("iframe");
  worker.hidden = true;
  worker.title = "reduction GIF encoder";
  document.body.appendChild(worker);
  try {
    const ready = reductionWorkerReady(worker);
    const tracePayload = state.trace.payload.events[0]?.kind === "edit"
      ? { ...state.trace.payload, events: state.trace.payload.events.slice(1), frames: state.trace.payload.frames.slice(1), frontiers: state.trace.payload.frontiers.slice(1),
          blocks: Array.isArray(state.trace.payload.blocks) ? state.trace.payload.blocks.slice(1) : state.trace.payload.blocks }
      : state.trace.payload;
    worker.srcdoc = payload.playerTemplate.replace(payload.playerMarker, safeJson({ ...tracePayload, autoplay: false, loop: false }));
    await ready;
    const blob = await worker.contentWindow.pettagrapherReduction.renderGif();
    if (download) {
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a"); link.href = url; link.download = "reduction.gif";
        document.body.appendChild(link); link.click(); link.remove();
      } finally { URL.revokeObjectURL(url); }
    }
    return blob;
  } finally { worker.remove(); }
}

function exportGif() { return renderTraceGif(true); }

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
      payload.settings = response.settings;
      applyDirectives([...state.sourceDirectives, ...state.remoteDirectives]);
      if (state.trace === null && state.view !== response.settings.editor.view) {
        setView(response.settings.editor.view);
      }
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
  if (state.trace !== null) {
    if (event.button !== 0 || !state.spaceDown) return;
    // Pointer capture preserves manual camera ownership outside the canvas.
    // https://www.w3.org/TR/pointerevents4/#pointer-capture
    svg.setPointerCapture(event.pointerId);
    cancelPlaybackCameraReturn("graph");
    const camera = playbackCamera("graph");
    state.gesture = { type: "trace-pan", pointer: event.pointerId, start: screenPoint(event),
      camera: { panX: camera.panX, panY: camera.panY, scale: camera.scale } };
    svg.classList.add("pe-camera-held");
    event.preventDefault();
    return;
  }
  svg.setPointerCapture(event.pointerId);
  if (event.button === 0 && state.spaceDown) {
    const screen = screenPoint(event);
    state.gesture = { type: "pan", pointer: event.pointerId, start: screen,
      viewport: { ...state.viewport } };
    event.preventDefault();
    return;
  }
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
  if (gesture.type === "trace-pan") {
    const screen = screenPoint(event),camera=playbackCamera("graph");
    if(camera===null)return;
    camera.panX=gesture.camera.panX+screen.x-gesture.start.x;
    camera.panY=gesture.camera.panY+screen.y-gesture.start.y;
    applyPlaybackCamera("graph");
    return;
  }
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
  if (gesture.type === "trace-pan") {
    state.gesture = null;
    svg.classList.remove("pe-camera-held");
    returnPlaybackCamera("graph");
    return;
  }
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

svg.addEventListener("pointercancel", () => {
  const returning = state.gesture?.type === "trace-pan";
  overlayLayer.replaceChildren(); state.gesture = null; svg.classList.remove("pe-camera-held");
  if (returning) returnPlaybackCamera("graph");
});
svg.addEventListener("contextmenu", (event) => event.preventDefault());
svg.addEventListener("dblclick", (event) => {
  if (state.trace !== null) return;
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
  if (state.trace !== null) {
    zoomPlaybackCamera("graph", screen, Math.exp(-event.deltaY * 0.0015));
    if (state.gesture?.type !== "trace-pan") schedulePlaybackCameraReturn("graph");
    return;
  }
  const worldBefore = { x: (screen.x - state.viewport.panX) / state.viewport.scale,
    y: (screen.y - state.viewport.panY) / state.viewport.scale };
  const scale = Math.max(0.1, Math.min(4, state.viewport.scale * Math.exp(-event.deltaY * 0.0015)));
  state.viewport = { scale, panX: screen.x - worldBefore.x * scale, panY: screen.y - worldBefore.y * scale };
  setViewport();
}, { passive: false });

blocksPanel.addEventListener("click", (event) => {
  if (state.trace !== null) return;
  if (!(event.target instanceof Element)) return;
  const target = event.target.closest("[data-path]");
  if (target === null) return;
  event.stopPropagation();
  state.blockPath = target.dataset.path;
  renderBlocks();
});
blocksPanel.addEventListener("dblclick", (event) => {
  if (state.trace !== null) return;
  if (!(event.target instanceof Element)) return;
  const target = event.target.closest(".pe-leaf");
  if (target !== null) startBlockEdit(target.dataset.path);
});
blocksPanel.addEventListener("dragstart", (event) => {
  if (state.trace !== null) { event.preventDefault(); return; }
  const target = event.target instanceof Element ? event.target.closest("[data-path]") : null;
  if (target !== null) event.dataTransfer.setData("text/x-pettagrapher-path", target.dataset.path);
});
blocksPanel.addEventListener("dragover", (event) => {
  if (event.target instanceof Element && event.target.closest("[data-path]") !== null) event.preventDefault();
});
blocksPanel.addEventListener("drop", (event) => {
  if (state.trace !== null) return;
  const target = event.target instanceof Element ? event.target.closest("[data-path]") : null;
  if (target === null) return;
  event.preventDefault();
  moveBlock(event.dataTransfer.getData("text/x-pettagrapher-path"), target.dataset.path);
});
blocksPanel.addEventListener("wheel", (event) => {
  if (state.trace !== null) {
    event.preventDefault();
    const bounds=blocksPanel.getBoundingClientRect(),canvas=blocksPanel.querySelector(".pe-block-canvas");
    const originX=canvas?.offsetLeft??0,originY=canvas?.offsetTop??0;
    zoomPlaybackCamera("blocks",{x:event.clientX-bounds.left-originX+blocksPanel.scrollLeft,
      y:event.clientY-bounds.top-originY+blocksPanel.scrollTop},Math.exp(-event.deltaY*0.0015));
    if (state.blockPan?.type !== "trace-pan") schedulePlaybackCameraReturn("blocks");
    return;
  }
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
  if(state.trace!==null){if(event.button!==0||!state.spaceDown)return;blocksPanel.setPointerCapture(event.pointerId);
    cancelPlaybackCameraReturn("blocks");const camera=playbackCamera("blocks");
    state.blockPan={type:"trace-pan",pointer:event.pointerId,x:event.clientX,y:event.clientY,
      camera:{panX:camera.panX,panY:camera.panY,scale:camera.scale}};
    blocksPanel.classList.add("pe-camera-held");event.preventDefault();return;}
  if (event.button !== 1 && event.button !== 2 && !(event.button === 0 && state.spaceDown)) return;
  blocksPanel.setPointerCapture(event.pointerId);
  state.blockPan = { pointer: event.pointerId, x: event.clientX, y: event.clientY,
    left: blocksPanel.scrollLeft, top: blocksPanel.scrollTop };
  event.preventDefault();
});
blocksPanel.addEventListener("pointermove", (event) => {
  const pan = state.blockPan;
  if (pan === null || pan.pointer !== event.pointerId) return;
  if(pan.type==="trace-pan"){const camera=playbackCamera("blocks");if(camera===null)return;
    camera.panX=pan.camera.panX+event.clientX-pan.x;camera.panY=pan.camera.panY+event.clientY-pan.y;
    applyPlaybackCamera("blocks");return;}
  blocksPanel.scrollLeft = pan.left - (event.clientX - pan.x);
  blocksPanel.scrollTop = pan.top - (event.clientY - pan.y);
});
blocksPanel.addEventListener("pointerup", () => {const returning=state.blockPan?.type==="trace-pan";
  state.blockPan=null;blocksPanel.classList.remove("pe-camera-held");if(returning)returnPlaybackCamera("blocks");});
blocksPanel.addEventListener("pointercancel", () => {const returning=state.blockPan?.type==="trace-pan";
  state.blockPan=null;blocksPanel.classList.remove("pe-camera-held");if(returning)returnPlaybackCamera("blocks");});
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
  if(event.code==="Space"){state.spaceDown=true;svg.classList.add("pe-camera-ready");blocksPanel.classList.add("pe-camera-ready");event.preventDefault();return;}
  if (state.trace !== null) return;
  if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); deleteSelection(); }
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
function releaseCameraModifier() { state.spaceDown = false;
  svg.classList.remove("pe-camera-ready");blocksPanel.classList.remove("pe-camera-ready"); }
document.addEventListener("keyup", (event) => { if (event.code === "Space") releaseCameraModifier(); });
window.addEventListener("blur", releaseCameraModifier);

graphButton.addEventListener("click", () => setView("graph"));
blocksButton.addEventListener("click", () => setView("blocks"));
document.getElementById("pe-add-node").addEventListener("click", () => state.view === "blocks" ? addBlock("symbol") : addNode("symbol"));
document.getElementById("pe-add-list").addEventListener("click", () => state.view === "blocks" ? addBlock("list") : addNode("list"));
addDotButton.addEventListener("click", () => addNode("dot"));
document.getElementById("pe-delete").addEventListener("click", deleteSelection);
document.getElementById("pe-tidy").addEventListener("click", tidy);
document.getElementById("pe-fit").addEventListener("click", fitGraph);
document.getElementById("pe-play").addEventListener("click", () => { void beginPlay(); });
prevButton.addEventListener("click", () => {
  const worker = traceWorker(); if (typeof worker?.previousFrame !== "function") return;
  worker.previousFrame(); window.setTimeout(syncTraceWorker, 0);
});
nextButton.addEventListener("click", () => {
  const worker = traceWorker(); if (typeof worker?.nextFrame !== "function") return;
  worker.nextFrame(); window.setTimeout(syncTraceWorker, 0);
});
stopButton.addEventListener("click", () => { void stopTrace(); });
exportGifButton.addEventListener("click", () => {
  void exportGif().catch((error) => fail(`GIF export failed: ${error instanceof Error ? error.message : String(error)}`));
});
document.getElementById("pe-apply-source").addEventListener("click", () => {
  try { replaceFromSource(sourceInput.value); }
  catch (error) { fail(`Source error: ${error instanceof Error ? error.message : String(error)}`); }
});
document.getElementById("pe-save-source").addEventListener("click", downloadSource);

// The corpus browser. Selecting a program loads it into THIS editor and
// animates one of its heads, so browsing a corpus and editing one program are
// the same surface: every transport control, the frame stepper and the GIF
// export all work on whatever is open.
const examplesPanel = document.getElementById("pe-examples");
const examplesList = document.getElementById("pe-examples-list");
const examplesFilter = document.getElementById("pe-examples-filter");
const examplesCount = document.getElementById("pe-examples-count");
const examples = {
  index: Array.isArray(payload.examples) ? payload.examples : [],
  filter: "",
  open: null,
  heads: [],
  head: null,
  // What happened last time each head was drawn, keyed "slug#head", so
  // walking the corpus accumulates a report of the renderer as you watch it.
  outcomes: new Map(),
};

function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

function visibleExamples() {
  const needle = examples.filter.trim().toLowerCase();
  if (needle === "") return examples.index;
  return examples.index.filter((entry) =>
    `${entry.chapter}/${entry.name}`.toLowerCase().includes(needle));
}

function outcomeMark(key) {
  const mark = document.createElement("span");
  const known = examples.outcomes.has(key);
  mark.className = `pe-ex-mark${known ? (examples.outcomes.get(key) === null ? " drew" : " failed") : ""}`;
  if (known && examples.outcomes.get(key) !== null) mark.title = examples.outcomes.get(key);
  return mark;
}

function fileOutcome(slug) {
  let seen = false;
  for (const [key, value] of examples.outcomes) {
    if (!key.startsWith(`${slug}#`)) continue;
    if (value !== null) return "failed";
    seen = true;
  }
  return seen ? "drew" : "";
}

function renderExamples() {
  if (examples.index.length === 0) return;
  const visible = visibleExamples();
  examplesCount.textContent = visible.length === examples.index.length
    ? `${examples.index.length}` : `${visible.length}/${examples.index.length}`;
  examplesList.replaceChildren();
  let chapter = null;
  for (const entry of visible) {
    if (entry.chapter !== chapter) {
      chapter = entry.chapter;
      const heading = document.createElement("div");
      heading.className = "pe-ex-chapter";
      heading.textContent = chapter;
      examplesList.appendChild(heading);
    }
    const open = entry.slug === examples.open;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `pe-ex${open ? " open" : ""}${entry.refusal ? " refused" : ""}`;
    button.title = entry.refusal
      ? `${entry.slug}: ${entry.refusal}`
      : `${entry.slug} (${entry.heads} head${entry.heads === 1 ? "" : "s"})`;
    const name = document.createElement("span");
    name.className = "pe-ex-name";
    name.textContent = entry.name;
    button.appendChild(name);
    const mark = document.createElement("span");
    mark.className = `pe-ex-mark ${fileOutcome(entry.slug)}`.trimEnd();
    button.appendChild(mark);
    button.addEventListener("click", () => { void openExample(entry.slug); });
    examplesList.appendChild(button);
    if (!open || examples.heads.length === 0) continue;
    const heads = document.createElement("div");
    heads.className = "pe-ex-heads";
    examples.heads.forEach((head, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = `pe-ex-head${index === examples.head ? " current" : ""}`;
      item.title = head;
      const label = document.createElement("span");
      label.className = "pe-ex-head-text";
      label.textContent = head;
      item.appendChild(label);
      item.appendChild(outcomeMark(`${entry.slug}#${index}`));
      item.addEventListener("click", () => { void openHead(index); });
      heads.appendChild(item);
    });
    examplesList.appendChild(heads);
    window.requestAnimationFrame(() => button.scrollIntoView({ block: "nearest" }));
  }
}

async function openExample(slug, head = null) {
  try {
    inform(`Loading ${slug}`);
    const answer = await api("/api/example", { slug });
    examples.open = slug;
    examples.heads = answer.heads;
    examples.head = null;
    if (answer.refusal !== null) {
      renderExamples();
      fail(`${slug}: ${answer.refusal}`);
      return;
    }
    if (state.trace !== null) await stopTrace();
    replaceFromSource(answer.source, slug);
    // Opening a program RUNS it: every call in turn, answers collecting on the
    // belt. Picking a head from the list narrows to that one call.
    await openHead(head);
  } catch (error) {
    fail(`Could not open ${slug}: ${errorText(error)}`);
  }
}

async function openHead(index) {
  examples.head = index;
  state.headIndex = index;
  renderExamples();
  if (state.trace !== null) await stopTrace();
  await beginPlay();
  if (examples.open !== null) {
    // `whole` is the program run rather than any one of its calls.
    examples.outcomes.set(
      `${examples.open}#${index === null ? "whole" : index}`,
      state.trace === null ? status.textContent : null,
    );
    renderExamples();
  }
}

// One repeated keypress walks the whole corpus: through the open program's
// heads, then on into the next program.
function walkExamples(delta) {
  const visible = visibleExamples();
  if (visible.length === 0) return;
  const position = visible.findIndex((entry) => entry.slug === examples.open);
  if (position < 0) {
    void openExample(visible[delta > 0 ? 0 : visible.length - 1].slug);
    return;
  }
  const nextHead = (examples.head === null ? -1 : examples.head) + delta;
  if (nextHead === -1 && delta < 0) { void openHead(null); return; }
  if (nextHead >= 0 && nextHead < examples.heads.length) {
    void openHead(nextHead);
    return;
  }
  const nextFile = position + delta;
  if (nextFile < 0 || nextFile >= visible.length) return;
  void openExample(visible[nextFile].slug, delta > 0 ? 0 : null);
}

if (examples.index.length > 0) {
  examplesPanel.hidden = false;
  document.querySelector(".pe-studio").classList.add("has-examples");
  examplesFilter.addEventListener("input", () => {
    examples.filter = examplesFilter.value;
    renderExamples();
  });
  examplesFilter.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const visible = visibleExamples();
    if (visible.length > 0) void openExample(visible[0].slug);
  });
  document.addEventListener("keydown", (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    walkExamples(event.key === "ArrowDown" ? 1 : -1);
  });
}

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
  fit() { tidy(); return fluent; },
  evaluate() { void evaluate(); return fluent; },
  play() { void beginPlay(); return fluent; },
  source: graphToSource,
  async gif() {
    if (state.pendingPlay !== null) await state.pendingPlay;
    return renderTraceGif(false);
  },
  destroy() {
    if (state.pollId !== 0) window.clearInterval(state.pollId);
    cancelTraceTimer();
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
  renderExamples();
  applyDirectives([...state.sourceDirectives, ...state.remoteDirectives]);
  setView(payload.initialView);
  window.requestAnimationFrame(fitGraph);
  if (payload.apiBase !== null) state.pollId = window.setInterval(() => { void pollDirectives(); }, 400);
} catch (error) {
  fail(`Editor initialization failed: ${error instanceof Error ? error.message : String(error)}`);
  throw error;
}
"""
_EDITOR_SCRIPT = _EDITOR_SCRIPT.replace(
    "__PETTAGRAPHER_OKLAB_INTERPOLATION__", _OKLAB_INTERPOLATION_SCRIPT
).replace("__PETTAGRAPHER_SUBSTITUTION_MOTION__", SUBSTITUTION_SCRIPT)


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
<header class="pe-appbar">
  <div class="pe-brand">
    <span class="pe-brand-mark" aria-hidden="true"><svg viewBox="0 0 20 20">
      <circle cx="5" cy="5" r="2.2"/><circle cx="15" cy="5" r="2.2"/>
      <circle cx="10" cy="15" r="2.2"/><path d="M6.9 6.2 9.1 13M13.1 6.2 10.9 13M7.2 5h5.6"/>
    </svg></span>
    <div class="pe-brand-copy"><h1>__PETTAGRAPHER_TITLE__</h1><small>Structural MeTTa editor</small></div>
  </div>
  <span class="pe-runtime">PeTTa workspace</span>
</header>
<div class="pe-studio">
  <aside class="pe-sidebar" aria-label="Editor tools">
    <div class="pe-view-switch" aria-label="Editor view">
      <button id="pe-view-graph" type="button" aria-pressed="true">Graph</button>
      <button id="pe-view-blocks" type="button" aria-pressed="false">Blocks</button>
    </div>
    <section class="pe-tool-section pe-edit-tools">
      <h2 class="pe-tool-title">Insert</h2>
      <div class="pe-tool-list">
        <button id="pe-add-node" class="pe-tool" type="button" title="Add a symbol node">
          <span class="pe-tool-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><rect x="4" y="5" width="12" height="10" rx="2"/><circle cx="10" cy="2.5" r="1"/><circle cx="10" cy="17.5" r="1"/></svg></span>
          <span class="pe-tool-copy"><strong>Add node</strong><small>symbol or value</small></span>
        </button>
        <button id="pe-add-list" class="pe-tool" type="button" title="Add an expression list">
          <span class="pe-tool-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M6 3C3.5 5.2 3.5 14.8 6 17M14 3c2.5 2.2 2.5 11.8 0 14"/><circle cx="8" cy="10" r=".8"/><circle cx="10" cy="10" r=".8"/><circle cx="12" cy="10" r=".8"/></svg></span>
          <span class="pe-tool-copy"><strong>Add list</strong><small>empty expression</small></span>
        </button>
        <button id="pe-add-dot" class="pe-tool" type="button" title="Add a structural dot">
          <span class="pe-tool-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><circle cx="5" cy="10" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="15" cy="15" r="2"/><path d="m7 9 6-3M7 11l6 3"/></svg></span>
          <span class="pe-tool-copy"><strong>Add dot</strong><small>structural junction</small></span>
        </button>
      </div>
    </section>
    <section class="pe-tool-section pe-examples" id="pe-examples" hidden>
      <h2 class="pe-tool-title">Examples <span id="pe-examples-count"></span></h2>
      <input id="pe-examples-filter" type="search" autocomplete="off" spellcheck="false"
             placeholder="filter" aria-label="filter examples">
      <div id="pe-examples-list" class="pe-ex-list" aria-label="example programs"></div>
    </section>
    <section class="pe-tool-section pe-edit-tools">
      <h2 class="pe-tool-title">Edit</h2>
      <div class="pe-tool-list">
        <button id="pe-delete" class="pe-tool danger" type="button" title="Delete the selection">
          <span class="pe-tool-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M4 6h12M8 3h4l1 3M6 6l1 11h6l1-11M9 9v5M11 9v5"/></svg></span>
          <span class="pe-tool-copy"><strong>Delete</strong><small>selected nodes</small></span>
        </button>
        <button id="pe-tidy" class="pe-tool" type="button" title="Tidy the graph layout">
          <span class="pe-tool-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><rect x="7" y="2" width="6" height="4" rx="1"/><rect x="2" y="14" width="6" height="4" rx="1"/><rect x="12" y="14" width="6" height="4" rx="1"/><path d="M10 6v4M5 14v-4h10v4"/></svg></span>
          <span class="pe-tool-copy"><strong>Tidy</strong><small>arrange the program</small></span>
        </button>
        <button id="pe-fit" class="pe-tool" type="button" title="Fit the program in the workspace">
          <span class="pe-tool-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5"/></svg></span>
          <span class="pe-tool-copy"><strong>Fit</strong><small>frame all nodes</small></span>
        </button>
      </div>
    </section>
  </aside>
  <div class="pe-main">
    <main class="pe-work">
      <svg id="pe-graph" class="pe-panel" xmlns="http://www.w3.org/2000/svg" role="application"
           aria-label="structural MeTTa graph editor">
        <defs>
          <pattern id="pe-grid-fine" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M24 0H0V24" fill="none" stroke="#242a33" stroke-width="1"/>
          </pattern>
          <pattern id="pe-grid-major" width="120" height="120" patternUnits="userSpaceOnUse">
            <rect width="120" height="120" fill="url(#pe-grid-fine)"/>
            <path d="M120 0H0V120" fill="none" stroke="#303945" stroke-width="1"/>
          </pattern>
        </defs>
        <rect class="pe-grid" width="100%" height="100%"/>
        <g id="pe-world"><g id="pe-edges"></g><g id="pe-nodes"></g><g id="pe-overlay"></g></g>
      </svg>
      <div id="pe-blocks" class="pe-panel pe-hidden" tabindex="0"></div>
      <iframe id="pe-trace-surface" class="pe-panel pe-hidden" title="reduction animation"></iframe>
      <div id="pe-editor" class="pe-editor">
        <input id="pe-name" type="text" autocomplete="off" spellcheck="false" aria-label="node name">
        <ul id="pe-completions" role="listbox"></ul>
      </div>
    </main>
    <div class="pe-transport" aria-label="Evaluation and playback">
      <button id="pe-play" class="primary" type="button"><svg class="transport-icon" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.5 11 6 2.5 10.5Z"/></svg>Play</button>
      <button id="pe-prev" type="button" disabled>Prev</button>
      <button id="pe-next" type="button" disabled>Next</button>
      <button id="pe-stop" type="button" disabled>Reset</button>
      <span class="pe-transport-spacer"></span>
      <output id="pe-status" class="pe-status" aria-live="polite"></output>
      <button id="pe-export-gif" type="button">Export GIF</button>
    </div>
  </div>
</div>
<section class="pe-source">
  <header class="pe-source-head">
    <span class="pe-source-title">Source <small>PeTTa program</small></span>
    <div class="pe-source-actions">
      <button id="pe-apply-source" type="button">Apply</button>
      <button id="pe-save-source" type="button">Save .metta</button>
    </div>
  </header>
  <textarea id="pe-source" spellcheck="false" aria-label="MeTTa source"></textarea>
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


def _visual_roles() -> dict[str, Any]:
    """Serialize the Python classifier vocabulary used by trace frames."""
    return {
        "operators": sorted(OPERATORS),
        "controls": sorted(CONTROL),
        "parallel": sorted(PARALLEL),
        "join": sorted(JOIN),
        "async": sorted(ASYNC),
        "styles": role_style_records(editor_aliases=True),
        # The blocks panel draws the same space and hyperpose boxes the graph
        # lane draws, so the page needs the same contract the player is given.
        "regions": region_style_records(),
    }


def _example_index(examples: Any) -> list[dict[str, Any]]:
    """Validate the corpus index the page will browse."""
    if isinstance(examples, (str, bytes)) or not isinstance(examples, Sequence):
        raise TypeError("examples must be a sequence of example records")
    index: list[dict[str, Any]] = []
    for position, record in enumerate(examples):
        if not isinstance(record, Mapping):
            raise TypeError(f"examples[{position}] must be a mapping")
        missing = {"slug", "chapter", "name", "heads"} - set(record)
        if missing:
            raise ValueError(
                f"examples[{position}] is missing {', '.join(sorted(missing))}"
            )
        heads = record["heads"]
        if isinstance(heads, bool) or not isinstance(heads, int) or heads < 0:
            raise TypeError(f"examples[{position}] heads must be a count")
        index.append(
            {
                "slug": str(record["slug"]),
                "chapter": str(record["chapter"]),
                "name": str(record["name"]),
                "heads": heads,
                "refusal": None
                if record.get("refusal") is None
                else str(record["refusal"]),
            }
        )
    return index


def _editor_program(source: str) -> tuple[Graph, list[str]]:
    content, directives = split_directives(parse_program_tops(source))
    return (
        atom_to_graph(
            [form.atom for form in content], bangs=[form.bang for form in content]
        ),
        directives,
    )


def editor_page(
    source: str = "",
    title: str = "MeTTa editor",
    *,
    trace: Any | None = None,
    autoplay: bool | None = None,
    loop: bool | None = None,
    known_names: Iterable[str] = (),
    directives: Any = None,
    served: bool = False,
    view: str | None = None,
    space: Space | None = None,
    settings: GrapherSettings | None = None,
    settings_space: str = DEFAULT_SETTINGS_SPACE,
    width: int | None = None,
    scale: float | None = None,
    frames_per_step: int | None = None,
    max_frames: int | None = None,
    hold_ms: float | None = None,
    step_ms: float | None = None,
    morph_ms: float | None = None,
    substitution_motion: SubstitutionMotion | None = None,
    examples: Sequence[Mapping[str, Any]] = (),
) -> str:
    """Build one offline-capable structural editor page.

    ``served=True`` enables the same-origin evaluation and directive routes.
    Callers should normally get that mode from :func:`pettagrapher.serve`.

    ``examples`` is a corpus index, one record per program, which the page
    lists in its sidebar and opens in itself. Only the index travels with the
    page; a program's source is fetched when it is opened.
    """
    if not isinstance(source, str):
        raise TypeError(f"source must be str, got {type(source).__name__}")
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    served = _bool(served, "served")
    if settings is not None:
        base_settings = require_grapher_settings(settings)
    elif space is not None:
        base_settings = settings_from_space(space, settings_space)
    else:
        base_settings = DEFAULT_GRAPHER_SETTINGS
    settings = override_settings(
        base_settings,
        autoplay=autoplay,
        loop=loop,
        editor_view=view,
        width=width,
        scale=scale,
        frames_per_step=frames_per_step,
        max_frames=max_frames,
        hold_ms=hold_ms,
        step_ms=step_ms,
        morph_ms=morph_ms,
        substitution_motion=substitution_motion,
    )
    graph, source_directives = _editor_program(source)
    # A whole PROGRAM run arrives as its frames, one call after another; a
    # single call arrives as its Reduction; a bare event stream is the oldest
    # spelling and still works.
    if trace is None:
        embedded = None
    elif isinstance(trace, Reduction):
        embedded = reduction_payload(trace, settings=settings)
    elif isinstance(trace, Sequence) and all(
        isinstance(frame, ReductionFrame) for frame in trace
    ):
        embedded = frames_payload(trace, settings=settings)
    else:
        embedded = trace_payload(trace, settings=settings)
    payload = {
        "graph": to_json(graph),
        "trace": embedded,
        "apiBase": "" if served else None,
        "knownNames": sorted(set(_strings(known_names, "known_names"))),
        "directives": _directive_sources(directives),
        "sourceDirectives": source_directives,
        "initialView": settings.editor_view,
        "settings": settings.to_json(),
        "visualRoles": _visual_roles(),
        "stdlib": list(STDLIB),
        "playerTemplate": reduction_template("Reduction"),
        "playerMarker": "__PETTAGRAPHER_TRACE_PAYLOAD__",
        "examples": _example_index(examples),
    }
    escaped_title = html.escape(title)
    return (
        _EDITOR_SHELL.replace("__PETTAGRAPHER_TITLE__", escaped_title)
        .replace("__PETTAGRAPHER_STYLE__", _EDITOR_STYLE, 1)
        .replace("__PETTAGRAPHER_PAYLOAD__", _safe_json(payload), 1)
        .replace("__PETTAGRAPHER_SCRIPT__", _EDITOR_SCRIPT, 1)
    )
