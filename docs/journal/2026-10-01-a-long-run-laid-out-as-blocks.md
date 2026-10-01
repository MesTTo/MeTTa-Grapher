# A long run laid out as blocks

Once demo0's run reached the page
([a long run reaches the page](2026-10-01-a-long-run-reaches-the-page.md)),
its graph lane played. Switching its card to the block lane froze the page for
44 s in headless Chrome while the page's own thread laid the run out
as blocks, and the page's heap reached 2,311 MiB, within reach of the 4 GiB a
renderer's isolates share.

## What a plan held

A block plan held every turn's primitives as objects of their own, though a
step redraws most of a program as it was. Beside each turn's held marks it
kept the set of every name the turn draws, which the turn's primitives already
say. On subset-sum's 233 turns, 53,261 of the 60,334 primitives were equal to
the turn before's.

## What a plan shares

`blockPlan` in `src/animation.ts` makes each turn's primitives one turn ahead
of the turn whose values land in them, and gives each the turn before's
records where it repeats them (`shareFrom`, as the graph lane's frames do), so
the plan never holds an unshared copy of every turn at once. Primitives are
read-only, so no shared record is written through. A turn's held marks keep
only the marks; what the turn draws is worked out from its primitives where it
is read, once per array (`drawnNames` in `src/blocks.ts`).

## What was checked

Over factorial, join and collapse, `test/share.test.ts` holds every primitive a
turn repeats from the turn before to be that turn's primitive, and every
fixture recorded from the plan is what it was before the plan shared anything.

The freeze and the heap above were measured on the build where demo0's run
first reached the page, before the camera and plan changes, and the repeated
primitives with a probe on that build. None was measured again once these
changes landed.
