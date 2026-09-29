# Values fit their slots during flight

A block value entering a variable slot leaves at its drawn size, fits during
flight, and lands centred at the largest uniform fit inside the existing slot.
The enclosing expression reflows before the value regains its natural size. A shrinking room
constrains the value throughout. The old left-to-right wipe is removed.

For `!(let $x (long-value alpha beta gamma) (pair $x $x))`, the first `$x`
keeps its original room while the value approaches. The landed copy fits both
dimensions without changing its aspect. Both later copies leave this fitted
drawing together; they do not jump back to the original size at departure. Their enclosing
expression makes room before they expand.

`fitBlockInk` applies one similarity transform to paths, backings, strokes,
dash lengths, hit areas and glyphs. The scale is the smaller of the destination
width and height ratios, and the source and destination centres coincide.
This is SVG's [xMidYMid meet rule](https://www.w3.org/TR/SVG2/coords.html#PreserveAspectRatioAttribute).
Containment and proportions follow from applying that same transform to every
part. The slot can show around the value until reflow. `interpolateCarry`
uses `fit ** ease(flight)` for scale and the flight's own easing for travel.
Geometric interpolation follows the fixed-centre case in
[d3-interpolate's zoom](https://github.com/d3/d3-interpolate/blob/2eeffc0/src/zoom.js).
Restoration fits the natural drawing anew; it does not invert the fit.
SVG preserves the fitted font size: rounding it to two decimals made a
1,000-character value 43.4 units wide in a 42-unit slot, although the fitted
geometry measured 41.992. The generated property checks serialized glyphs too.

The user's 2026-09-29 12:42 ruling, recorded as `carried-text-proportions`,
replaces stretching the letters to fill the slot. Chrome showed a wide value's
letters at 1.9 by 17.0 pixels and a nested value's at 0.9 by 15.7, making them
read as bars. The user chose uniform shrinking and rejected both stretching
and fading small text. That first change kept the pill stretched to the slot.
At 16:30 the user chose “Shrink evenly” for the shapes too, superseding the
exact-slot pill and rejecting a slower stretch. Backings and letters now stay
small together through enclosing reflow and regain their size afterwards.
At 17:08 the user distinguished values entering variables from bodies replacing
calls (`ruling-body-own-size`). A body now travels at its own size while the
expression opens around it. It never shrinks or regrows. The user rejected
fitting a body into the call's old room, even uniformly.

Routed transfers use the shared arrow and hole preparation, followed by fitting
through the full flight interval. The fitted copy stays opaque through arrival.
The next semantic transition reflows while the keyed block rises beneath that
copy, then restores both to natural size while the copy fades. There is no
separate handover hold. A direct keyed value entering a variable fits during
the first half of its transition, reflows during the next quarter and restores
during the last quarter. A keyed body moves and its surroundings reflow together
through the whole transition. These are drawing beats, not added evaluations.

Hop scheduling reads elapsed time before each flight applies its own easing.
Easing the whole step first compressed middle hops: the 42 transfers in
“Generate, prune and collect answers” included 98.23 ms flights. The existing
content-paced schedule already reserves 550 ms per hop at default speed, so
each flight now takes its full third, 183.33 ms. Sequential hops extend the
step; no separate block timeline is needed. Reflow and restoration each use
their own easing within their allotted intervals.

The reported drawings 1241–1256 lie in collect step 40. Its two simultaneous
keyed body moves used to spend 275 ms fitting, 77.31 ms reflowing and 197.69 ms
regrowing. Both bodies now travel at their natural size while reflow runs
alongside them for the full 550 ms. There is no regrowth interval.

The user's 2026-09-29 ruling, recorded as `ruling-resize-in-flight`, replaces
`value-lands-then-covers` and `block-hole-opens`: landing at the value's own
size and then widening over the hole. The former four-quarter block timing
is removed, and the landing test now asserts centred uniform containment before
reflow. The three value beats are fitting flight, enclosing reflow, then
natural-size restoration.

The run names every transport. A follower hop uses its predecessor's landed
drawing, including a rest pattern's complete sibling span. Copies destined for
later cells park in the original pattern's room and follow that room's manual
placement until reflow. Held outlines follow the fitted glyph metrics. A state
read can land directly in an answer frame and receives the same treatment.
Projecting a sibling run into a list introduces a backing the run did not
have. That surface is born with the transported children, using their common
scale. A keyed carry paints as one group above the stationary tree, so a hole
it crosses cannot cover its backing while leaving its letters on top.

A filled variable hole takes the incoming value's `ROLE_STYLES` background
pair and retains orange on its outline. Its text keeps its type colour. The
colour property uses the [WCAG 2.2 SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum)
threshold of 4.5:1 and the specified sRGB relative luminance. Every drawing
checks resting role colours against the fill directly under them. Settled
endpoints also check fully composited colours. Transient fade opacity is
exempt by the user's ruling because a fade passes through every contrast
level; this is not a claim of full WCAG conformance. Invisible glyphs have no
presentation to check. The test also checks later-occluded glyphs' own pairs.
Bare carried values also have their role background, so crossing an unrelated
orange hole cannot change the surface under a blue number. Source highlighting
uses an outline and leaves the glyph's role colour intact.
Each block glyph carries its inherited background as a matte over its measured
text room. At rest that fill matches the enclosing block. During movement it
keeps a neighbouring hole from becoming the glyph's background. Renamed words
crossfade with their own surfaces, measured from each spelling, and independent
cells paint as complete groups. A global depth sort had interleaved forks;
moving a bare glyph alone had separated it from the background that made it
readable. The matte uses the renderer's normal
[source-over composition](https://www.w3.org/TR/2024/CRD-compositing-1-20240321/#simplealphacompositing)
and participates in the same uniform transform as the glyph. It does not change
layout, hit areas or the graph lane.

Completed transfers fully open their variables, including the last hop of a
dependent route. Retired hole ink leaves during reflow beneath the opaque
landed copy and is discarded once its strength reaches zero. A fork is a
birth, even when its first child keeps the parent's cell; it follows the bag
motion instead of entering that cell as a slot. Recorded rewrite and carry
paths also protect unchanged positions from heuristic tree alignment. A nested
call named like its enclosing call cannot take that enclosing head's identity
while its replacement travels into the inner call.

Materialization changes opacity only: the keyed value and its copy read the
same fitted geometry throughout reflow. Otherwise a bare value paints twice
at different sizes. Interpolation multiplies each endpoint's existing opacity,
so an opened variable cannot reappear while the representation changes.

`test/block-carry-fit.test.ts` measures actual carried SVG ink at departure,
five points in flight and exact landing, then checks reflow and settled
geometry, including the copy's absolute glyph alignment with the keyed ink.
Its complete program sources live in `test/block-carry-programs.ts`,
independent of the browser catalog. The tests cover narrow and wide values,
nested expressions, matches, states, lambda parameters, equation bindings,
ordered `let*` bindings, `case` and later-cell handovers. The generated property
in `test/block-fit.test.ts` checks exact backing bounds, unchanged glyph aspect,
uniform width and height scaling, and containment at sampled times over 300
pairs of rectangles with varied glyphs. An 80-case identity property keeps the
enclosing terms stable while a nested call is replaced. The continuity and
rigid-subtree suites exercise these sources too, including dependent bindings
and recursive nested calls.
The earlier animation test also checks the largest uniform scale and equal
centres against the original hole. Its old left-edge and four-edge assertions
encoded the superseded stretch-to-slot rule. The indexed-span property still
compares every original primitive in source order and now checks the added
enclosing surface separately, including its position beneath the glyphs and
their inherited background. A filled surface is part of the carried value;
filtering only unfilled paths had mistaken that new surface for source ink.
The rigid-subtree check independently measures both backing scales and the
glyph scale, requires all three to agree, and checks common anchor motion.
The opacity property covers absent, shared, renamed and incompatible primitives
over 300 generated endpoint strengths, including exact transition endpoints.

`tools/workspace-carries.mjs`, called by the Chrome page check, compares the
rendered bounds at departure, flight, landing, reflow and settle, checks glyph
aspect in flight, at landing and through reflow, saves the pictures, and repeats
each measurement under reduced motion. It measures SVG
path bounds: a pill's minimum drawn height can exceed its layout metadata.

The graph lane retains its motion. Applying the same fit there could keep a
large carried subgraph inside a small variable node, but would also compress
its internal edges and labels. That would be a separate visual choice.
The shared path parser now accepts scientific notation, which fitted paths
can produce. This also repairs malformed interpolated outlines in the graph
lane: the old parser could turn a near-zero coordinate into `8.02e-15.95`.
The regenerated `two-spaces-graph.gif` and `runtime-graph.gif` include that
coordinate correction.
