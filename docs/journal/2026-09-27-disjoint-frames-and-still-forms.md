# Disjoint frames, and forms that stay still

Factorial's rule 3 was drawn over its caller. Measured over every settled
graph frame, factorial overlapped in 9 of 32, collapse in 6 of 35 and
two-spaces in 4 of 22, and switching `anchored` off removed every overlap: the
packed layout was disjoint, and holding forms still made the collisions.

`anchored` held a form still by the median move of the nodes it shared with the
frame before. A rule body promoted into its caller keeps its identities, so its
old place in the rule box counted as the caller's, and pulled the caller onto
the rule box; the next firing opened its box where the caller stood. A node now
counts as staying only when it was in the same cell a frame ago, which the
paused binding work had already found. That alone cleared factorial.

What anchoring still lands on something else gives way afterwards. Each frame,
once anchored and before the next is anchored against it, has each box's
contents moved the least that leaves them `FORM_GAP` apart, innermost box
first, a box measured as drawn and carrying everything inside it. The call being
reduced weighs `ACTIVE_WEIGHT`, as it does in the packer.

Three things surfaced on the way, each measured before it was changed.

The overlap solver moved one pair along both axes. After the horizontal pass
puts two rectangles exactly the gap apart, rounding leaves them a hair inside,
and the vertical pass read that as an overlap and pushed one a whole height:
a-recursive-call's equation went 303 units down after being cleared sideways
by 18. The stage packer had the same fault, dropping stored atoms below the
call beside them. Each pass now separates to the gap plus 1e-3 and tests
against the gap itself, [adaptagrams' treatment](https://github.com/mjwybrow/adaptagrams/blob/840ebcff20dbba36ad03a2160edf7cbaf9859984/cola/libvpsc/rectangle.cpp#L584-L620).
A variant with only a tolerance in the test reproduced every large change, so
the changes are the removed shove and not the extra gap.

Unbounded, the separation pushed a-value-carried-through-two-rewrites' equation
above its space; `anchored` pulled it back into its room on the next frame and
the separation pushed it out again, a little further each time. The solve is
now bounded by the room `anchored` uses, widened to wherever the items already
are, so nothing overhanging is pulled in and nothing moves when nothing
overlaps.

The packer measured a rule by its contents alone, while the box drawn round it
has padding and a label above, so the label sat over the form above it. The
separation after anchoring repaired that one frame at a time by moving what the
packer had placed, and measured over consecutive frames it made forms that do
not change move: an-equation-firing's stored equation slid 18 units whenever
its rule opened, and a-value-carried-through-two-rewrites' stayers moved 548
units in all where they had moved 185. That is the movement the drawing exists
to avoid. The packer now separates box by box with the same solver the frames
use, `separateNested`, measuring each box as it is drawn and seating a rule by
its box, and the stayers of those two programs move 0 and 16 units. A quick
variant that only padded each rule cell in the flat solve gave the same
figures, and was rejected because two matches of one call would then sit a
whole box apart and a hyperpose box would be left out.

The packer allocates rooms by a tree in which a rule's box stands on the stage,
since `beside` seats it afterwards. What is drawn nests a rule's and a
hyperpose's box inside the space of their call, which `programRegions` states,
and that is the tree the separation and `refit` now follow. `refit` had
guessed a box's space from its call's region, which misses a hyperpose whose
call is itself fanned. The box drawn round its contents is one function,
`boxRound`, where five places had their own padding arithmetic.

Changing where boxes stand broke the workspace's drag continuity, which only
the Chrome check exercises: a graph grabbed at factorial's tenth step moved
22.36 by 14.31 for a 24 by 14 drag. A placed run was drawn with an unfitted
camera while the unplaced one was fitted, so the view jumped as the drag began,
and before these changes the fit had happened to change nothing at the steps
the check drags. A placed run is now drawn with its unplaced run's camera, which
is the view the reader was looking at by definition, and the test that shows
it generates placements and drawings rather than naming the step.

Measuring one box takes O(P + B) for P pieces and B boxes, and a frame O(D(P + B))
over D levels of nesting, plus one solve per box holding two or more items.

Verification: every settled graph frame of the eight catalog examples and the
sixteen recorded programs is disjoint (`test/disjoint-frames.test.ts`, which
fails six of them with the separation switched off); the nested solver holds
its properties over generated nesting, and fails the first when a box is
measured on its bare contents; the two-rectangle property of the overlap
solver fails on the old solver at each of three random seeds.
