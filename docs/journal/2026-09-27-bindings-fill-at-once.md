# A binding lands once, then fills every hole at once

Reported, over a screenshot of factorial binding `$a` to 0: the value was
drawn going from the call into the head's `$a`, then out of `(> 0 0)` into the
multiplication, then out of the multiplication into `(- $a 1)`. "Things like
let: Let $y $x, $y <- $x, THEN it substitutes to the rest."

That is what the language does. A match binds the head's variables against the
call, and applying the substitution fills every occurrence of each variable in
one step; a `let` binds its pattern to its value and then fills its body. No
occurrence is filled from another. The chain was decided on 2026-09-06 (see
`2026-09-06-a-workspace-you-can-work-in.md`, "the value fills the first hole
from the call, and each hole after that from the hole before it"), to answer a
fan from the call that read as the value appearing everywhere at once. The
chain fixed the reading order and drew a propagation the run never performs.

Decided: two beats. The value goes from the call into the first hole, where it
binds, and from that hole into every other occurrence of its variable at once.
The first hole is the binding occurrence by construction: `Match.holes` comes
from `analysis.sites` in document order, and an equation writes its head before
its body, and `let`, `let*`, `case`, `chain` and `match` write their pattern
before the scope it binds. So all that changed in `geometryRecords` is where
every hop after the first leaves from, and the drawing it leaves with.

The fills leave one point together again, which is what `fan-spacing` bent
arrows apart for until 5936aa1 made every hop start somewhere different and set
the spread to zero. It is read again, for the fills only: the binding hop is
alone.

The schedule needed one change. `routeSchedule` gave every hop setting out its
place in the rule's order times `arrival-stagger` as a floor on its start, so a
fifth fill started 4 x 0.28 = 1.12 hop-lengths in, after the binding had landed
at 1 and its siblings had left. Only hops that wait on nothing now take a place
in the stagger: different variables, or different matches, which is what the
2026-09-04 report asked to be spaced. A fill starts when its binding lands.

Measured, per step, in hop-lengths (`ai-tmp/ai-probe-fanout.mjs`, both lanes
alike):

    factorial   steps 2, 9, 16, 23   4 -> 2    graph drawings 1197 -> 977
    let*/case   step 2               3 -> 2    graph drawings  614 -> 586
    let         step 2               3 -> 2    graph drawings  252 -> 224

Verification: `test/substitution.test.ts` runs factorial, the catalog's
`let*`/`case` program and a `let` through both lanes and holds every value on
every step to one hop from outside its holes and every other hop leaving the
hole that one fills, with every fill at the same progress at 21 points across
the step and none moving before the binding has landed. `test/gif.test.ts` holds
the schedule: a binding with five fills takes 2 hop-lengths (2.4 before), and two
variables each bound and filled take 2 plus one stagger.

## 2026-09-27, one copy of the trails

The 2026-09-05 journal left `propagationTrails` open as a function written in
more than one builder, and said the copy in `graph-frames.ts` was the one to
keep, since `framesPayload` calls `reductionGraphFrames` and not the other way.
Two copies were left, the graph lane's and the player's in `payload.ts`, and
they had drifted: the graph lane's hands a carried value's origin on to every
copy that landed where the rule body kept its keys, and the player's did not.
Over the eight catalog examples the two disagree in one, the collapse, at two
frames, where the binding of `$b` to 4 leaves the node an earlier binding
landed on (`ai-tmp/ai-probe-trails.mjs`).

Decided: one copy, in `graph-frames.ts`, pure. It answers new frames that share
everything but their substitution records, which is what the player's copy
promised and the payload tests hold, and `routeFrames` takes the records from
its answer where it used to be written into. The browser bundle exports it, and
`test/graph-frames.test.ts` holds what the bundle exports to the graph lane's
trails over the collapse example, with a trail leaving a landed node among them;
the test fails on the tree before this change.
