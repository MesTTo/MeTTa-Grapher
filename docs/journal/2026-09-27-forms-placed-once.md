# Each form placed once, and a camera that holds a call

The Generate, prune and collect example drew its stored equation as a faint
tree at the far right of its space and its queries at the far left, opened each
rule box far from the call it fired for, landed the answers 1, 2 and 3 across
the width, and its export camera zoomed and panned at almost every step. A
probe measured every catalog example and recorded program under both cameras,
the workspace's, which frames the whole run once, and the export camera: the
share of the view the drawn content's box covers, the share the forms
themselves cover, node height, camera pan and zoom per step, how far the nodes
of a form the step leaves as it was move, the gap from a firing call to its
rule box, and the spread of the answers a step gathers. On d73c5b0 collapse's
forms covered 7.8% of the workspace view, its nodes stood 1.6% of the view
high, its rule boxes opened 24.1% of the width from their calls and its
answers came from 31.5% of the width apart; its export camera panned 122.9% of
the view over the run and zoomed 101.8%.

Five mechanisms made that, four in the packer and settler that `arrange`
ran and one in the export camera. Every form was reserved at the largest size it reached anywhere in the
run, so `(upto 1 4)` kept a 373 by 355 room after it had become the answer 1,
33 by 30. A form new in a step was seated at the free contact point nearest
its region's middle, never near what it came out of, so `(upto 2 4)` opened
276 units from the superpose that made it. Whenever the turn passed, the call
being reduced was put in the middle of what its region held and, with the
drift setting at 1, every other form drifted toward it: the stored equation
moved 236 units at step 25. A rule instance was paired with the cell its name
started with, which for a branch's firing is the query's first head, not the
call firing. And the export camera fitted and centred every turn on that
turn's own span.

## What replaced it

Every form, and every rule or hyperpose box as one unit, is placed once for
its whole life at the free position nearest where its content came from, free
meaning clear of everything placed before it at every frame both are drawn, at
the extent each has at that frame. That is Diehl and Görg's foresighted layout
(nothing drawn moves, and what never coexists shares room), placed one unit at
a time nearest its target as the polyomino packer does, with the free
positions found exactly in configuration space: a rectangle collides with
another exactly when its anchor lies in their Minkowski sum, so the nearest
free anchor is the target or lies on an edge line of one sum. A new form is
wanted where the subterm it was carried out of stood the frame before, which
`stepCarries` answers by origin tracking; a rule box beside the call it fires
for, once per set of calls, so a recursion that fires one call again keeps one
box; a head a trace or a join makes beside the form of its slot. Units are
placed family by family, so a call's rule box and branches claim the room
beside it before an unrelated form does; placed in order of appearance,
collapse's waiting `(collapse (upto 1 4))` took that room and pushed the rule
boxes 18.2% of the view away. Among free positions, a unit takes one that
keeps the scale the whole run needs, and only when none is free does the scale
give way, by the least it can. A form with no origin, a stored atom or a
waiting call, goes where the frames it is drawn at stay most compact.

Each form's drawing is held still in its own coordinates by the median move of
the nodes the step did not rewrite, and a form rewritten at its root keeps its
root, since the contractum takes the redex's place; holding every survivor
instead walked factorial's call a row down at every level. The run is drawn at
one zoom, the largest at which the union fits the stage above the belt, so a
node is the same size in every box, where d73c5b0 fitted each box to its own
room and drew two-spaces' `&self` at 1.68 times `&store`.

The export camera frames every turn of a call on everything that call draws
and eases its scale only between calls, panning no further than keeps each
turn in view: the pan is the taut string through the interval of centres that
keeps each turn's span in view, which moves as little as any path through
those intervals in total, in its largest step and in every convex measure at
once.

Two faults surfaced on the way and are fixed. Boxes were padded in the units
forms are placed in, while `fitRegions` pads them in stage units once the run
is scaled, so a run drawn above scale 1 kept room for pads it never drew:
an-equation-firing kept a union 234 units tall where its frames draw 191. The
placement now pads for the scale it will be drawn at, found by passes that
each pad for the scale the last came to. And the nearest free point compared
squared shares of the room against a tolerance meant for drawn units, so a
point two units aside tied with one a unit above and the farther won.

## Decisions defeated and kept

The active call holding the middle, and drift, were defeated: the call being
reduced is already told apart by its brightness, and centring on it moved
every form the step did not touch. Reserving each form at its largest size
kept forms from colliding without moving them; placing each form clear of
everything at every frame both are drawn keeps that without reserving room a
form no longer needs. `anchored` and the separation after it are gone, since
disjointness now holds by construction. The rule side chosen once per call is
kept, as one box per set of calls.

## What was tried and rejected

A pan that stays where it was and moves only as far as it must gave the same
numbers as centring, since at scales fitted to a turn there was no slack; the
taut string over the intervals replaced it. Framing each turn on everything
the run still draws gave runtime's export 22% of the view. Framing each turn on
its own span beat d73c5b0's export share on six of the eight examples but made
the camera breathe round every rule box, 399% of zoom summed over
a-program-that-has-to-be-magnified against 3%. Framing each turn on what its
call will still draw zoomed in within a call as it emptied, 47.9% over
two-spaces. Placing carried subterms where they stood before the scale was
considered, and holding every part of a split still, both grew collapse's
union. Placing forms with no origin where every frame spans the most of the
union raised the share of the view the content's box covers everywhere, but
only by spreading: runtime's forms filled 12% of that box, and collapse's
waiting call and equation went back to the far side with the middle empty.

That last one settled what the space measures mean. At a fixed zoom, the share
of the view the content's box covers times the share of that box the forms
fill is the share of the view the forms cover, so spreading raises the first
exactly as it lowers the second. Space is therefore judged by the forms' own
area and node size, motion by camera pan, camera zoom and how far unchanged
nodes move, and the content box's share is reported beside them.

## What it costs

In the workspace, three examples lose a little node height: pattern-equation
0.3%, by the greedy placement order; fold 1.1% against d73c5b0 and 1.3%
against its parent 55deed9, because its one form's held drawings drift about
45 units across frames, where d73c5b0 moved that context instead; and
a-value-carried-through-two-rewrites 10.5%, because one zoom draws its rule
box at the call's scale where d73c5b0 drew it at two thirds. A fourth,
a-superpose-that-fans-and-collects, has the same settled drawings as before
and its forms cover 17.7% of the view against 18.2% only in the drawings
between them, where d73c5b0's forms travelled farther. Fold's largest single move rose from 9.7% to 10.6% of
the view: it is the siblings of the hole a closure is about to fill making
room for it, and the step's total displacement fell from 76.1% to 72.0% of
the view's width, 19 nodes moving where 8 now do.

The export camera holding each call still draws smaller forms wherever
d73c5b0 zoomed into single turns, factorial's among them, and moves more than
d73c5b0 in four places. Two-spaces zooms 37.2% summed against 18.6%, easing
between its seven calls, whose unions change as `&store` gains and loses
atoms. A-fact-written-during-the-run zooms 17.5% against 5.4%, easing into its
second call, which draws the fact the first one stored; d73c5b0 panned 32.5%
of the view on that call's last step instead. Fold's closure step moves the
siblings as above. And runtime's largest move is 26.0% against 21.0%: at step
19 a `let` makes room for the value it is about to bind, 25.2% of the width in
the workspace in both builds, and d73c5b0's export camera panned 5.4% there,
partly against that move, where this one holds within 0.8%. A per-turn camera
cannot keep d73c5b0's per-turn zoom on a compact layout without breathing:
d73c5b0's spread layout kept every turn's span the same, and on a compact one
a turn's span changes whenever a rule box opens beside its call.

Placing a unit costs O(F U + B^2 + L B log B) for F frames it is drawn at, U
units before it, B obstacle boxes and L edge lines visited. On this machine,
under a load average near 31, `runOf` over the 24 runs took 507 to 603 ms
against 782 to 872 on d73c5b0.

Verification: `test/untouched-forms.test.ts` holds every run to drawing a form
a step leaves unchanged where it was; it fails 14 of the 24 runs on d73c5b0,
six catalog examples among them, and passes them all here.
`test/placement.test.ts` holds placement to disjointness, to the nearest free
point against every whole-number point round the obstacles, and to the least
scale; `test/taut.test.ts` holds the taut string against separate oracles for
total distance, largest step and summed squares.

[source: Diehl and Görg, "Graphs, They Are Changing", GD 2002,
https://doi.org/10.1007/3-540-36151-0_3]
[source: Freivalds, Dogrusoz and Kikusts, "Disconnected Graph Layout and the
Polyomino Packing Approach", GD 2001, https://doi.org/10.1007/3-540-45848-4_30]
[source: Lozano-Pérez, "Spatial Planning: A Configuration Space Approach",
IEEE Trans. Computers 32(2), 1983, https://doi.org/10.1109/tc.1983.1676196]
[source: van Deursen, Klint and Tip, "Origin Tracking", JSC 15, 1993,
https://doi.org/10.1016/s0747-7171(06)80004-0]
[source: Kirisits and Setterqvist, arXiv 1910.05186, and Lifshits and
Podchishchailov, arXiv 2411.04690: one taut string minimises every convex
function of the steps]
