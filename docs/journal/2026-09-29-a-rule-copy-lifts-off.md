# A rule copy lifts off its stored equation

When a stored equation fires, its instance lifts off that equation with the
bag birth's hatch and shadow, then travels to the rule box. The source stays
where it was, at the same size. Its light rises halfway to active and holds
while the copy is born and flies. After arrival, it fades to rest. The user's
22:08 ruling, `rule-firing-holds`, replaces the full-strength flash previously
recorded under `rule-firing-spawn` and `firing-strength-ruling`.

The September 6 drawing grew the instance from a point while swelling the
source by twelve percent. That swelling changed the equation's apparent size
although the equation itself had not changed. The new copy instead begins
with its source's complete geometry and distinct recorded identity.

`instancesOf` supplies the stored equation and the new instance. `bagFrame`
keeps these origins alongside alternative births, and `bagCopies` supplies
both to the existing cloning operation. A firing remains a single instance;
this visual reuse does not claim the evaluation forked. The common birth
renderer supplies the lift, shadow and hatch, including their measured camera
envelope. In the block lane a luminance mask keeps the hatch off each glyph's
paired background area. A full hatch crossing blue lettering lowers its
contrast from 9.73:1 to 3.72:1, so preserving the foreground colour alone would
not satisfy the settled contrast rule. A generated raster test checks every
pixel of the protected rectangles and retains hatch pixels outside them.
The copy rises during the first half of the drawing transition and
travels during the second half on smoothstep. A single sine peak still controls
the copy's lift. `firingLights` separately raises the source during that lift,
holds through flight, then releases over the following transition, the first
interval after the copy reaches the rule box. Consecutive firings from one
source keep it held. Seeking reconstructs the same drawing without accumulated
state. The source uses the whole step's clock even when substitution layout
finishes in its first third; the layout clock cannot end the source's release
or lower its paint order early.

Each lane lights what its resting treatment dims. The graph stage retains the
original node and edge palette when it recedes stored atoms. A firing blends
that palette from resting strength 0.26 to the midpoint 0.63 and back, including
text and edges. `PENDING_DIM` is 0.72, but denotes future calls and falls with
their turn count; a firing source uses the requested fixed midpoint instead.
Blocks already show full role-coloured glyphs, so those stay unchanged.
The block gains a backing coat and a lit outline, with its glyph's inherited
background still beneath it. Orange variable backings already have full
strength and receive the outline alone. The coat stops at half strength.
While lit, the whole source paints after other stored atoms and before the
active expression, including its connectors. The graph's active flag marks
only the expression's root; paint order therefore follows its whole cell.
Recorded copies remain in the foreground while they lift and travel.
At rest the source returns to stored paint order. This follows the user's
explicit distinction between the two lanes; dimming block text would undo
the settled contrast requirement.

`test/rule-firing.test.ts` embeds ordinary, recursive and alternative-equation
programs. It compares each stored node and primitive's geometry through
twenty intervals, checks the held midpoint, and checks the
lifted copy against its source by atom path. A generated property varies
simultaneous firing counts, compares their lift with ordinary bag births,
and seeks backwards to rule out residual state. The same source relation
serves every stored equation; there is no dispatch on a rule's spelling.
The catalog and recorded programs check every firing's monotonic rise,
constant flight hold, monotonic release after arrival, fixed geometry and
emitted SVG paint order. Chrome records factorial's first firing at departure,
lift, flight, arrival, release and rest in each lane, including reduced motion.

A copy also inherits its recorded origin's preceding container. While it
travels, it belongs to the common ancestors of that container and its
destination, as an existing form changing containers already does. Without
the origin lookup, the new instance belonged to its destination immediately,
so lifting it over the source stretched the rule box back across the stored
equation. The same correction applies in both lanes. The catalog and recorded
program property compares rectangle intersections at every firing's lift:
the destination may keep an overlap it already had, but may gain no point of
the stored source equation's box.
