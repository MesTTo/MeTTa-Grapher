# Block rooms and natural drawing size

The block workspace used the dimensions of a complete raster animation. Every
extra sample spent part of a shared 100-million-pixel allowance, so a longer
export made the live SVG smaller even though its geometry had not changed.
The `collapse` example drew at 682 × 407 pixels for a 1740.3 × 1038.409 canvas.
Separating natural dimensions from the raster allowance alone makes that
drawing 1566 × 934. Lifetime placement then reduces the room the drawing needs.

`blockPlan` now exposes natural dimensions, as the graph lane's `layoutOf`
does. `blockAnimation` and the workspace export functions apply
`withinPixelBudget` to the output they produce. A still picture pays for one
frame; an animation pays for its actual sample count. `drawingSize` uses the
natural dimensions, and `npm run record` regenerates the corresponding
reservations in `examples/boxes.json`.

`stageProgram` supplies each occupant's extent on every turn to the existing
allocator in `placement.ts`. It excludes overlaps only on turns that show both
occupants. A form retains one anchor, and the entire run retains one
drawing scale. Region extents propagate from children to parents, including
padding, labels and minimum borders. Concurrent branches retain their ordered
columns, including ordinary `superpose` heads that have no split region. Each
call family is placed as one occupant. A frontier per turn separates coexisting
heads down each column and columns across. Every number of heads per column is
considered; the largest
uniform fit wins, then the smaller envelope. A single row would make many
short answers a wide strip. The allocator's candidate grid also includes the
target projection: without it, a flat-cost interior point was omitted and two
identical forms with disjoint lives could occupy opposite room edges.

Both lanes now use `camera.ts`, extracted from the graph implementation at
`87f1064fe22ed559228e243e0d681ca89ed1f9a2`. An empty turn contributes no span and
keeps the preceding export camera. Export calls frame their union, with the
existing action focus and minimal-travel pan. The workspace keeps a fixed
camera for the whole run.

The fixed camera is a user ruling, recorded as `turn-camera-breathes` and
`block-room-acceptance-ruling`. Fitting every turn would enlarge a small result
after a wide input and make the view zoom between steps. A universal occupancy
comparison also confuses geometry with framing. `stdlib-if-decons-expr` starts
with a block form about 771.78 units wide and ends with a 141.09-unit square;
the fixed camera must preserve the earlier width. Parity is asserted when both
lanes need the same room. Every catalog example remains in the measurement,
including those whose rectangular occupancy decreases after compact placement.

The placement mechanism follows the existing graph design in
[Forms placed once](2026-09-27-forms-placed-once.md), which applies lifetime-aware
graph layout and configuration-space obstacles. A static rectangle packer has
no turn-lifetime input, so it cannot transfer the room-reuse rule here. No new
dependency is needed.

The reported `upto` contraction has a separate measured cause: during transition
4, the arriving body is fitted to its old call slot. Its root goes from
221.34 × 104 to 105.4 × 26 and then regrows; its glyph size goes from 17 to
4.25 and back. The workspace camera stays fixed. The carry correction at
`c43b5cf05b0af9d0dd7a7624f14380528c38d3d4` implements `ruling-body-own-size`
and is merged before the room checks. Its copy-origin lookup in `fittedRegions`,
matching graph ownership change, and transient birth envelope are preserved.
The room fix adds no change to arrivals, landings, `fitBlockInk`, playback
timing or the semantic frame model.

Verification lives at the mechanism boundaries: generated equal-room framing
sequences, fixed anchors and nested containment, disjoint lifetime room reuse,
raster sampling independence, raster export bounds, and independent placement
oracles. Rooms, fixtures and GIFs are regenerated on the merged source.
Focused Node tests and Chrome's visible-card load check verify the room
mechanisms; `tools/drawing-occupancy.mjs` measures every catalog example through
the production service. Its separate metadata engine matters: reflecting on
the execution engine preloads libraries and changes which stored forms an
import draws. Both before and after measurements use the service path.
The parent owns the full integration gate after the remaining branches join.
Two inherited failures from `87f1064` remain owned by the recorded-run repair:
disappearing collected heads in `inserted-beside` and the history-dependent
`stdlib-thin-forms` graph room. The record links the exact verification verdict,
before/after report and Chrome pictures at
`ai-tmp/ai-block-room-occupancy.md` under `block-room-occupancy`.
