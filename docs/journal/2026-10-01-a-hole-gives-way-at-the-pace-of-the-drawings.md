# A hole gives way at the pace of the drawings

[A hole stays until its value covers it](2026-09-30-a-hole-stays-until-covered.md)
made a hole give way exactly as far as the value's copy covers it. That is the
right rule for what the reader sees, and test/no-flicker.test.ts still read it
as a cut in seven of its twelve fitted carries: a name, its matte and its
outline falling from full to under half in one drawing while the hole's open
surface rose as fast.

## What was drawn

A copy can cover its hole within one drawing, in either lane, for two
different reasons.

In the block lane a value is carried along its hop on the progress curve,
smootherstep, so it slows into its hole. A hole is where the copy lands, so the
copy only comes over it in the last stretch of the flight: match's
`[h2~1,2,1]` is covered from progress 0.988, and the drawings fell at progress
0.969, 0.990, 0.999 and 1. The hole went from 0.12 to 0.87 open between two of
them. A first attempt held the opening under a line from the moment the copy
first touched the hole to its landing, and still cut: on eased progress that
line rises three times as fast just after the touch as the drawings do, since
the last stretch of smootherstep is 10(1 - t)³.

In the graph lane a step's hops are scheduled on the step's eased amount and
each hop carries its value at an even pace, so a hop in the middle of a step of
several hops lands at full speed. In the dependent, recursive and siblings
carries a copy reached its hole between progress 0.90 and 1.0, a single
drawing, and the hole node went from whole to gone. No line from first touch
helps a copy that covers its hole within one drawing.

## What a hole does now

A hole gives way no faster than a third a drawing, behind its cover. Its
opening is the least of the copy's cover at this drawing and at each drawing
before it plus a third for each drawing since (`giveWay` in
`src/substitution.ts`). That is a greedy shaper's output: the largest signal
at or under its input that rises no faster than a given rate, which network
calculus writes as the min-plus convolution of the input with the line of
that rate (J.-Y. Le Boudec and P. Thiran, *Network Calculus*, LNCS 2050,
Theorem 1.5.1). With a cover between 0 and 1 and a rate of a third, only the
last three drawings can bind.

What a copy covers in its last drawing therefore gives way under it after it
lands, still covered: the dependent carry's `h1~m0.0.0` now leaves over the
three drawings after the 1.0 rather than in the one before it. And a hole has
to be open by its step's end, since the next step draws it gone, so it is at
least one less a third for each drawing left: the one place a hole may give
way ahead of its cover, and only where the copy reaches it in the step's last
two drawings.

A third rather than the test's half: given way at exactly half a drawing, a
hole sat a rounding from the cut the test counts, and a hole's strength is
its rest times what is left of it.

## The drawings it is paced by

The rate is in drawings, so each lane says where its drawings fall. The run's
own paces decide it, not whoever samples the run: an export at another frame
rate samples the same motion, as it samples every other motion of the run.
`drawnAt` in `src/workspace/run.ts` hands the graph lane's `interpolate` a
`DrawingGrid`, the eased amounts one and two drawings before and how many are
left, from `run.paces`; the block lane keeps `BlockPlan.drawings` and its
`flights` measures each copy at the drawings before
(`SubstitutionPlacement.earlier`). A placement with no earlier drawings, as
between drawings nobody paces, gives way as far as it is covered.

test/no-flicker.test.ts refines a suspected cut between two drawings by
drawing moments between them, and now draws them through `drawnAt`, so a
sample between two drawings is a moment of the same motion.

## What was checked

`test/substitution.test.ts` holds `giveWay` to its law over 500 generated
covers that only grow: a hole never closes again, never gains more than a third
in a drawing, stands at or under its cover but for the step-end ramp, and is
open at the end; a cover growing slowly is followed exactly, and one covering
its hole within a drawing is given way over the three after. With the shaper,
no hole cut is left in the fitted carries of either lane.
