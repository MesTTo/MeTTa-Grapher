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

`fitBlockInk` maps every backing, glyph and hit area between the same measured
rectangles. Horizontal text scale is explicit, so a wide expression can fit a
narrow variable slot without its glyphs sliding inside its backing. This uses
the endpoint-ratio and common-origin construction of
[Svelte's FLIP transform](https://github.com/sveltejs/svelte/blob/803f59b171e1f962c0b0acb20dba2074bc9d2e84/packages/svelte/src/animate/index.js).
It applies because both endpoint rooms are measured and the carried subtree
shares one transform. It would not apply to descendants laid out independently
during flight.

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
ordered `let*` bindings, `case` and later-cell handovers. The generated fit and
inverse property in `test/block-fit.test.ts` checks both axes over 300 pairs of
rectangles. An 80-case identity property keeps the enclosing terms stable while
a nested call is replaced. The continuity and rigid-subtree suites exercise
these sources too, including dependent bindings and recursive nested calls.
The opacity property covers absent, shared, renamed and incompatible primitives
over 300 generated endpoint strengths, including exact transition endpoints.

`tools/workspace-carries.mjs`, called by the Chrome page check, compares the
rendered bounds at departure, flight, landing, reflow and settle, saves the
pictures, and repeats each measurement under reduced motion. It measures SVG
path bounds: a pill's minimum drawn height can exceed its layout metadata.

The graph lane retains its motion. Applying the same fit there could keep a
large carried subgraph inside a small variable node, but would also compress
its internal edges and labels. That would be a separate visual choice.
The shared path parser now accepts scientific notation, which fitted paths
can produce. This also repairs malformed interpolated outlines in the graph
lane: the old parser could turn a near-zero coordinate into `8.02e-15.95`.
The regenerated `two-spaces-graph.gif` and `runtime-graph.gif` include that
coordinate correction.
