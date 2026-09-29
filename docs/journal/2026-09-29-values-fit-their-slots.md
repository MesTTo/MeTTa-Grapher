# Values fit their slots during flight

A block value now leaves at its drawn size, fits to its destination during
flight, and lands exactly inside the existing slot. The enclosing expression
then reflows before the value regains its natural size. A shrinking room
constrains the value throughout. The old left-to-right wipe is removed.

For `!(let $x (long-value alpha beta gamma) (pair $x $x))`, the first `$x`
keeps its original room while the value approaches. The landed copy has that
room's width and height. Both later copies leave this fitted drawing together;
they do not jump back to the original size at departure. Their enclosing
expression makes room before they expand.

`fitBlockInk` maps backings, hit areas and glyph anchors between the same
measured rectangles. Text scales uniformly by the smaller of the width and
height ratios, preserving any aspect it already had. Its centre follows the
backing, and its extents grow no more than either backing dimension, so text
that was contained stays contained. Restoration fits the natural drawing anew;
it does not invert the smaller scale.
SVG preserves the fitted font size: rounding it to two decimals made a
1,000-character value 43.4 units wide in a 42-unit slot, although the fitted
geometry measured 41.992. The generated property checks serialized glyphs too.

This separates a container's size change from its children's distortion, as
[Motion's layout animations do](https://motion.dev/docs/react-layout-animations#fixing-child-distortion-during-layout-animations).
Motion's [projection transform](https://github.com/motiondivision/motion/blob/bc8570a6459b127462a56fea86c5534402489e1d/packages/motion-dom/src/projection/styles/transform.ts)
corrects inherited axis scales before applying a child's own scale. Here a
uniform child scale keeps the letters inside the fitted backing. The argument
requires each glyph to start inside its backing and to share its anchor map.

The user's 2026-09-29 12:42 ruling, recorded as `carried-text-proportions`,
replaces stretching the letters to fill the slot. Chrome showed a wide value's
letters at 1.9 by 17.0 pixels and a nested value's at 0.9 by 15.7, making them
read as bars. The user chose uniform shrinking and rejected both stretching
and fading small text. The pill still lands exactly on the slot; the letters
stay small through enclosing reflow and regain their size afterwards.

Routed transfers use the shared arrow and hole preparation, followed by fitting
through the full flight interval. The fitted copy stays opaque through arrival.
The next semantic transition reflows while the keyed block rises beneath that
copy, then restores both to natural size while the copy fades. There is no
separate handover hold. Direct keyed arrivals, including lambda arguments and
promoted bodies, fit during the first half of
their existing transition, reflow during the next quarter and restore during
the last quarter. These are drawing beats, not added evaluations.

The user's 2026-09-29 ruling, recorded as `ruling-resize-in-flight`, replaces
`value-lands-then-covers` and `block-hole-opens`: landing at the value's own
size and then widening over the hole. The former four-quarter block timing
is removed, and the old landing test now asserts exact slot bounds before
reflow. The three value beats are fitting flight, enclosing reflow, then
natural-size restoration.

The run names every transport. A follower hop uses its predecessor's landed
drawing, including a rest pattern's complete sibling span. Copies destined for
later cells park in the original pattern's room and follow that room's manual
placement until reflow. Held outlines follow the fitted glyph metrics. A state
read can land directly in an answer frame and receives the same treatment.

Completed transfers fully open their variables, including the last hop of a
dependent route. Retired hole ink leaves during reflow beneath the opaque
landed copy and is discarded once its strength reaches zero. A fork is a
birth, even when its first child keeps the parent's cell; it follows the bag
motion instead of entering that cell as a slot. Recorded rewrite and carry
paths also protect unchanged positions from heuristic tree alignment. A nested
call named like its enclosing call cannot take that enclosing head's identity
while its replacement fits into the inner slot.

Materialization changes opacity only: the keyed value and its copy read the
same fitted geometry throughout reflow. Otherwise a bare value paints twice
at different sizes. Interpolation multiplies each endpoint's existing opacity,
so an opened variable cannot reappear while the representation changes.

`test/block-carry-fit.test.ts` measures actual carried SVG ink at departure,
three points in flight and exact landing, then checks reflow and settled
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
The rigid-subtree check measures the backing's axis scales independently of
glyph size, then checks common anchor motion, uniform glyph scale and unchanged
glyph aspect. A glyph's size no longer stands for its backing's two ratios.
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
