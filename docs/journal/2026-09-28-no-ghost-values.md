# No copy of a value where it used to be

Asked about: "for the generate prune and colect answers ... one of the arrows
are going towards an atom in theatomspace, it is like, a 4, but its like faded
out as if it is in the background, not activated, so I am confused on what
exactly si gonig on, and it spawns up and then dispapears, frame 347".

## What it was

Drawn as the workspace draws it, drawing 347 holds one `mg-sub-token` at
opacity 0.3, a 4 at (475.4, 139), and one dashed `mg-sub-trail` from it to the
border of the 4 in `(upto 2 4)`. Nothing else stands at (475.4, 139). It was
the propagation trail's ghost: when a rewrite carries a value into the next
call, the later binding that takes it drew the value again, faded, where the
first binding had picked it up, with a dashed arc from there. Rule 1 picked the
4 up from the query `(upto 1 4)` at step 2; rule 2 took it from `(upto 2 4)` at
step 10, drawing 350, and the ghost stood from drawing 305 on, over a place the
query had left several steps before.

## Why it went rather than being moved

The trail came from the Python grapher, ported on 2026-09-05, to keep a value
bound twice from reading as two unrelated values. Its own settings said what
it needed: the ghost is the value "where it stood before this frame", and "the
hop's own origin has to be ON SCREEN, because an arrow reaching in from a point
holding nothing reads as coming from nowhere". Since then the walk draws the
substitution, the bound rule, the body taking the call's place and each
reduction as steps of their own, so a carry and the binding that takes the
carried value are always several steps apart, and the origin is never on screen
when the trail is drawn. Meanwhile a binding fills every occurrence of its
variable in the step that carries the value, so by the later binding the reader
has watched the 4 go into `(upto (+ $k 1) $n)` and stay there. The ghost only
repeated that, later, at a place holding nothing.

Keeping the trail for a binding in the step right after its carry was weighed
and not taken: the fills show that carry too, and it would drop the case the
trail was written for, where an `if` collapses between the two.

Removed with it: `propagationTrails`, `TrailHop`, `trailArc`, the `trail` on
routes and placements, the ghost tokens, the browser bundle's exports of them,
and the settings `substitution trail-opacity` and `trail-ghost-opacity`, which
a program stating either now has refused like any setting that does not exist.

## Held by

`test/graph-frames.test.ts` "every value a drawing shows travelling stands on a
route that drawing binds along": over all 1,142 drawings of Generate, prune and
collect, every value drawn travelling, a binding drawing or a token, stands
where one of that drawing's live routes puts it, on its curve at its progress
or at its origin where one value bound into several holes is drawn once. It
fails on 42746e4 at drawing 305, "a value at (475.418, 139.000), where no route
of its puts one". Where each arrow goes is held elsewhere, by the substitution
tests' first hole and the fills after it.
