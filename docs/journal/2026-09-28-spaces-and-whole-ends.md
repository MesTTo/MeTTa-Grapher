# A shape for spaces, and ends that survive a long label

Asked for: "spaces, like &, referring to spaces, that hosuld be a differnet
shape"; and later, of the block view, "some of the borders are like some
different variation.. how can we visually represent meaningfully as much
semantic information as possible, but valuable, and easy to read and
undersatnd".

## The shape

A space is where a program's atoms are stored and matched. ISO 5807 draws
exactly that: "This symbol represents stored data in a form suitable for
processing, the medium being unspecified" (ISO 5807:1985 9.1.1.2), a box
whose two sides curve the same way, bowed out on the left and bent in on the
right. No other role here has a side that curves inward, so the outline alone
tells a space from a symbol, where before only sharing a variable's orange did.

The ends are circular arcs 4 deep, 0.36 of the half height, where Mermaid's
stored-data shape bends 0.34 (`bowTieRect.ts`, rx = ry / (2.5 + h / 50)).
Mermaid bends half an ellipse, and half an ellipse meets the top edge along
it, so a ray from inside crosses the bent-in side twice near each corner.
`clipLine` and `rim` need every ray from the point an outline is drawn about
to leave it once, so the arc is circular and no deeper than (sqrt 2 - 1) of
the smaller half: at that depth the corner's tangent passes through the
centre of the end's square. 20,000 rays cross an arc 0.9 or 0.99 of that
deep at most once, and one 1.1 of it deep twice
(`ai-tmp/ai-space-shape/ai-arc-limit.mjs`).

`End` gained `arc`, whose depth is signed, bowed out when positive and bent
in when negative, and an outline now names its two ends, the left drawn
turned half a turn as before. Every other outline's two ends are one.

In the block view a space's name is drawn inside the same outline at the
height of a hole's pill, unfilled: a filled orange lozenge there already
means a hole a binding fills. The name is a cell wider, as a hole's is.

A label stands in the middle of the room its outline leaves it on the row
through its centre, `labelX`, which is the centre for every outline whose
ends are alike and half the bend toward the bowed side for a space. Centred
on the node, a space's last letter stood 2 units from the bend in the graph
view and 1.1 in the block view, against 6 and 5.3 on the other side.

## What the drawing had been doing to every outline

A node was drawn from its outline sampled at 40 even angles about its
centre, so each end got the samples within atan(halfHeight / halfWidth) of
the axis. Drawn from those samples, the outlines strayed from what they were
built as by up to 12.08 units, and from 10 cells on every role's drawing was
nearer another role's outline than its own
(`ai-tmp/ai-space-shape/ai-deviation.mjs`); at 24 cells a symbol, a control
form, a binder and a space all drew as the same pointed hexagon
(`ai-tmp/ai-space-shape/ai-sampling.png`). In the runtime example `change-state!` and `get-state`
drew chamfers several times their 6-unit cut. The new outline would have
disappeared the same way, so it could not ship without the sampling.

The ends are built as Blockly's Zelos renderer builds a hexagonal block, each
end as tall as the block and no wider than its height makes it, only the flat
middle stretching with the label, as a nine-slice image keeps its corners.
The samples now follow the build: the angles from -90 to 90 degrees are cast
from the centre of the right end's own square, toward that angle's point on
the square's box, and the rest from the left's. Every node draws its ends as
the narrowest node holding them does, within 0.61 units of its outline at
every width, and each role's drawing is nearer its own outline than any
other's by at least 0.125 units.

`rim` found the side a heading crosses from the heading's angle alone, which
held only for even angles. It now halves the samples by angle, ordering two
headings by half turn and then by the sign of their cross product, as an
angular sweep does (cp-algorithms, convex hull). The samples of any blend of
two outlines stay in that order, which a property holds, so a morphing node
clips as before.

## Weighed and not taken

- Even angles of the outline's whole box. The drawings came within 1.41 units
  of their outlines, but a chamfer drawn 8 to 12 cells long was 0.1 nearer
  another outline than its own, the 54 degree sample landing on the flat top
  a quarter of the width in from the corner.
- More samples. The ends' share of the angles shrinks with the label, so no
  fixed count holds at every width, and every point is written into every
  drawing and payload.
- A filled outline for a space in the block view: it would read as a hole.

## Cost

Drawing every example's whole animation in both views costs 113.0 to 114.5
billion instructions against 111.9 to 112.8 before, with 1.45% more output,
the space outlines (`ai-tmp/ai-space-shape/ai-draw-all.mjs` under `perf
stat`, three runs each).

## Held by

- `test/outlines.test.ts`: "draws every role as its own outline at every
  label length", exhaustive to where the ends stand twice a node's height
  apart; "draws each end the same at every width its ends fit in", the
  drawing and the outline a cell longer being the shorter one pulled apart;
  "is the same drawing scaled, at any scale"; "stands its label in the
  middle of the room its outline leaves it". The first two fail on 46fb027,
  at 1 and 6 cells.
- `test/borders.test.ts`: every clipping property over blends of two
  outlines as well as outlines, and "keeps its samples in order of angle from
  the first at angle 0, blended or not".
- `test/blocks.test.ts`: "a space's name is drawn in its node's outline,
  round its glyph".
