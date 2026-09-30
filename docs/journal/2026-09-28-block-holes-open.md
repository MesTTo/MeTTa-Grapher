# A block hole opens before its value lands

The 2026-09-30 ruling supersedes the empty hole described here: a hole keeps
its name until its value covers it, in both lanes
([a hole stays until its value covers it](2026-09-30-a-hole-stays-until-covered.md)).

The 2026-09-29 request supersedes the landing motion and timing recorded here.
Values now [fit the slot during flight and regain their size after reflow](2026-09-29-values-fit-their-slots.md).
The hole still opens before the value travels; the widening wipe and fourth
handover beat are removed.

Asked for, with a picture of factorial's rule, 0 landing on the pill `$a`:
"simialr to how in grpahy mode the variable opens a hole to be subsitued, it
should be the same case for blocky mode".

## What each view did

The graph view runs a value's hop in thirds of its own time: the arrow is
drawn, the destination is shaped, and the value travels. On the middle third
the variable's node fades out (`hide(node, 1 - prepare)` in `src/frames.ts`)
while an outline of the value's shape grows where it will land, so the value
travels into an open hole.

The block view drew the arrow, carried the value to the hole's left edge,
and widened it over the hole, left to right, as asked on 2026-09-27: "it
should be the 10 going into the offset, then it expands to cover the
background". The pill kept its name until the value covered it, so factorial
drew the travelling 3 over pills still reading `$a` in drawings 19 and 25
(`ai-tmp/ai-space-shape/ai-landing-sheet.mjs`).

## What changed on 2026-09-28

The block view runs a hop in quarters (`landingBeats` in `src/animation.ts`):
the arrow, the hole opening, the value carried to its left edge, and the value
widening over it. As the hole opens the variable's name fades from its pill
and the pill is lit, the same light that marks a binding's destination and
stays over the value landing in it until the step after; the pill itself
stands where it was, orange, as the background the value then widens over.
So both rulings hold: the variable opens into a hole, and the value goes into
the hole and expands over its background.

An earlier block view hid the whole hole while the destination was shaped, and
the pill squeezed left and became an empty outline before the value arrived;
that is what the 2026-09-27 ruling replaced, and the pill stays whole here.

## Checks for that ruling

`test/animation.test.ts` "a hole opens before its value sets out, and the
value lands at its left edge and widens over it, the hole standing whole until
it does": on the closure example's `$offset`, the name never comes back once
it fades, it has gone in every drawing where the value is on its way, the
hole's own pill is lit while the name fades, and the value widens from the
hole's left edge to its right. `test/no-flicker.test.ts` holds that no block
is cut in or out across the catalog and the recorded programs.
