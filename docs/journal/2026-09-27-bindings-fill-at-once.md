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

## 2026-09-27, a variable heads nothing

Holding every binding to one hop per hole over a lambda and a closure found
holes the graph lane never routed: the binding of `$x` into the parameter list
`($x $y)` at `[0,1,0]`, and the fills of `$f` into `($f 3)` at `[3,0]` and of
`$make` into `($make 10)` at `[3,0,0]`. The block lane routed all three. The
graph lane folds an expression's head into the expression's own node, labelled
by the head, so a hole at a head position had no node to travel into, and the
value appeared there by rekey instead.

`heads` answered yes for a variable, as for any symbol, and that is the wrong
answer for a hole: what fills it decides whether the expression is a call.
`($f 3)` is one once `$f` holds a function, and `(1 (upto 2 4))`, which the
collapse example's `($k (upto (+ $k 1) $n))` becomes, is data. So the drawing
changed shape when the variable was bound: a node `$k` over `(upto ...)` became
a list over `1` and `(upto ...)`, and everything under it was drawn anew.

Decided: a variable heads nothing, so an expression headed by one is drawn as a
list and the variable has a node of its own. A symbol head is still folded, and
a value can still be taken from one: `(= (swap-head ($f $a)) ($a $f))` binds
`$f` to the `double` at `[1,0]` of `(swap-head (double 5))`, which the graph lane
draws as the node at `[1]`. One `drawnAt` in `src/model.ts` answers the node
drawing any path, its own or, for a folded head, its expression's. `carryOver`
had a copy of it, and the substitution lane looked up only a path's own node, so
the `double` had no origin in the graph lane; `carryOver`, `holesOf` and
`geometryRecords` now all ask the one function.

`isValue` in `src/reduce-walk.ts` read "does not head" as "is a value", so it
names a variable itself now: a variable answering itself is a name that did not
reduce.

`test/substitution.test.ts` counts each binding's hops against the holes the
frame names, so a hole drawn with no hop fails it, and runs the lambda, closure
and swap-head programs; it fails on 5f3a19c. `npm run record` moved the block
lane's empty-and-hole and nested-lambda cases and the viewport's two nets, and
no recorded reduction.

## 2026-09-27, a value lands in its hole, then covers it

Reported over the closure example's first `let`, where 10 binds `$offset`: "it
should be the 10 going into the offset, then it expands to cover the
background, it goes to the offset, and then from left to right it just expands
horizontally". Drawings 12 to 24 of the block lane showed the `$offset` pill
squeezed left over `let` and emptied to an outline before 10 arrived.

The block lane laid out a turn whose values travel into holes as the turn after
it, where each value stands bound: the reservation 6081ce5 brought in, so that a
value wider than its hole has room when it lands. A hole wider than its value
was squeezed to the value's width from the step's first drawing, centred on
where the value's glyph would be, and hidden as its outline formed.

Decided: a turn keeps its own layout while every value fits its hole, and is
laid out as the bound turn only where a value is wider than its hole. Each hole
stands whole where it is (`holdingHoles`). A hop's three thirds are its arrow,
the value carried to the hole's left edge, and the value widening: a cover in the
fill the hole stands on reaches from the hole's left edge and grows from the
value's right edge to the hole's, left to right, while the hole fades out under
it and the value's own block fades in. At rest the turn shows each value at its
hole's left edge (`landedPrimitives`), and the bind step after shrinks the room
to the value. There is no destination outline, since the hole is the
destination.

Where a value lands is measured on the slot's own primitive, the backing of a
hole pill or a form (`b:`) or the hit box of a leaf (`r:`), both starting at the
slot's left edge. Measured through `blockBindingDrawing`, which makes a pill up
round a bare leaf, the value landed half a unit right of where the bound turn
draws it (81.6 against 76.0) and jumped at the step's end; measured on the slot,
both are 76.0.

Swapping the held hole for the landed value at the step's end cut a block in
and out between drawings 55 and 56, which `test/no-flicker.test.ts` caught. The
hole now fades out and the value in as the cover widens, and a value that landed
in an earlier step is no longer carried by a token.

Verification: `test/animation.test.ts` holds the closure example's `$offset` to
its hole's left edge standing still while the hole is drawn, the value widening
from that edge and never drawing back until it reaches the hole's right edge,
and the value at rest standing at the hole's left edge, where the bound turn
draws it too. It fails on 5f3a19c.
