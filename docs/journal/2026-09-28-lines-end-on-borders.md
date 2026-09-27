# Lines end on borders

Reported over the graph view of the closure example, four times in a few
minutes: of the lit `(+ $x 10)`, "the yellow should not overlap like that on
the plus, it should be the borders"; of `$x`, "it shouldn't be in the middle
but at the top touching the border"; of a value landing, "when it gets
substituted, the yellow border should be on top, and THEN fade out", meaning
the value should cover `$x` and stay under the yellow; and of an arrow, "the
yellow arrow should not be on the actual node, it should be outside of the
node, and when pointing to a node, it points to the border of the node".

## One cause, drawn four ways

Every line was drawn to the centres of what it joined. `interpolate` gave an
edge its two nodes' centres and relied on the nodes painted over it, which a
variable, drawn without a fill, does not do. `graphBindingDrawing` gave a
value's drawing its lines the same way, and the yellow outline strokes every
path of that drawing over the nodes, lines included. And a binding's route
started at its source's centre, since `sourceAnchorRatio` was 0, and ended on
an ellipse of the target's width and height 22 rather than on its outline.
Measured over every third drawing of the eight catalog examples, all 31,896
lines 02ee12c drew ended off the border of the node they led into, the worst
118 units in.

Graphviz clips an edge to its end nodes by default, `headclip` and `tailclip`
("If true, the head of an edge is clipped to the boundary of the head node",
https://graphviz.org/docs/attrs/headclip/), and Cytoscape.js ends an edge where
the line from a node's centre meets its polygon (`polygonIntersectLine` in
`src/math.mjs`). That is the rule taken here, in `src/shapes.ts`: `clipLine`
ends a straight line where the ray between two centres leaves each outline,
which `raycast` already found for sampling, and every outline `shapes.ts`
builds is left once by every ray from its centre. `clipQuadratic` cuts a
route's curve as Graphviz's `bezier_clip` does, halving the curve's parameter
between a point inside the outline and one outside, and keeps the part
between the two cuts as a quadratic of its own, by blossoming, so it is the
same curve.

`bezier_clip` halves the whole curve and so assumes it crosses the outline
once. A generated case broke that: a block sampled about a glyph one unit from
its edge, and a route leaving at a shallow angle, crossed the outline twice and
kept part of the curve inside it. The curve is now scanned every 2 units first,
to bracket the last point inside the origin and the first inside the target,
and only then halved.

## What each end is

A route ends on what is drawn at each end. At the origin that is the
silhouette the value is outlined with, which every binding drawing now carries
(`BindingDrawing.outline`); at the destination it is
the hole, morphing into the value's silhouette as the destination is shaped,
since the hole is what is drawn there until then and the value's outline
after. The graph view gives each end the node drawn under its key; the block
view gives it the block drawn round the glyph, whose rectangle and corner a
block's path primitive now carries (`w`, `h`, `radius`). The value itself still
travels from centre to centre.

A drawing carries its silhouette as what builds it, a `Silhouette`: the kind of
its ends, its half extents, its scale and where its centre stands from the
point it is drawn about. Carried as the forty points a route is cut against,
it grew the frames the hosted player is given from 1.47 MB to 1.81 MB; the
points are sampled from it where a route is drawn.

## Layers

A drawing is a stack, and the yellow a binding lights is an annotation of
what it carries, so it goes over it: the graph view draws the boxes, the
rewrite's glow, the lines and routes, the nodes, what the bindings carry and
then the yellow, the lit borders among it (`litBorderSvg`). The routes go
under the nodes, as edges do, so an arrow passing a node goes behind it. The
block view cannot put its routes under its blocks, which nest and would hide
them, so it draws the routes, the values and the yellow over the blocks, and
its lit holes moved out of the blocks into that yellow. In the catalog's block
drawings, 206 lit a hole under the value landing in it on 02ee12c, and none
do now.

`test/borders.test.ts` holds the geometry to its borders over 3,000 generated
outlines and blocks each, every catalog drawing's lines to the nodes they
join, and the order of the layers in both views.
