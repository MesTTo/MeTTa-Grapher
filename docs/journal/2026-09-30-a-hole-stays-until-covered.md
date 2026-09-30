# A hole stays until its value covers it

Two reports came in on factorial's step 9 to 10, the transition into state 9,
drawings 251 to 306, where `(fact 2)` binds 2 into a copy of the rule. At
22:50: "at step 9 to step 10, the variable text disappears, but it shouldnt
disappear, it should just stay, but then the subsitution overlaps it anyways".
At 23:00, over a screenshot of the block lane with the head's hole empty inside
a yellow ring and the body's three pills orange with no name: "why is it gone
yellow? and just empty", then "the variable text should STAY, and then when it
gets substituted it is like that already does it, covering the text", over a
second screenshot of the body's pills half covered as their values arrived.

That reverses the ruling of 2026-09-28 recorded in
[a block hole opens before its value lands](2026-09-28-block-holes-open.md),
which asked the block lane to empty a hole before its value arrived, as the
graph lane did. The newer ruling keeps the name until the value covers it, in
both lanes.

## What was drawn

Two mechanisms took the name away, and the screenshot showed both.

A hop runs in thirds of its own clock: its arrow is drawn, its destination is
shaped (`prepare`), and the value travels. The graph lane hid a destination
node by `1 - prepare` (`src/frames.ts`), and the block lane opened the hole by
the same `prepare` (`openings` in `src/animation.ts`): its name faded and its
orange pill crossfaded to the dark surface a filled hole has. So through the
whole flight the destination stood empty inside its yellow ring. In the graph
lane `$_0` fell from full strength to 0.05 over drawings 283 to 289, before
any 2 had left the head; drawing 290 shows three empty yellow rings.

The body's pills in the block lane lost their names at full strength on the
first drawing of the step. `interpolate` in `src/blocks.ts` paints, at one
depth, what is leaving under what is staying, so that a container being
replaced does not cover the body that replaced it. A hole's name is leaving,
since the landed state draws the value there, while its pill is staying, so
the name sorted under its own opaque pill: the settled order pill, surface,
name became surface, name, pill from drawing 262.

## What each lane does now

A hole stands as it rests until the value's copy comes over it, and gives way
exactly as far as it is covered. `covered` in `src/substitution.ts` measures
that once for both lanes: the area the box the copy is drawn in shares with
the hole's box, over the area its landed box shares with it. It is 0 until
the copy is drawn over the hole and 1 as it lands. The graph lane hides each
node the landing opens by one minus it; the block lane opens the hole by it,
the name fading and the pill giving way to the filled surface under the
arriving copy.

This is the fade mode Android's container transform calls `FADE_MODE_IN`,
which "should only fade in the incoming content, without changing the opacity
of the outgoing content" ([MaterialContainerTransform](https://developer.android.com/reference/com/google/android/material/transition/MaterialContainerTransform#FADE_MODE_IN)).
What was drawn before was its `FADE_MODE_THROUGH`, which fades the outgoing
content out before the incoming comes in, and the empty moment between them
is what the user saw.

The cover is normalised by the landed cover rather than by the hole's area.
Tried first on branch `hole-covered`: keep the hole whole through its hop and
let it retire under the landed copy on the next step. The fitted 2 and its
matte cover only the middle of a three-letter name, so drawings 306 and 310
read `$2 0` in every slot, and the `$` and `0` stayed into the next step.
Normalised by the landed cover, the share reaches 1 as the copy lands however
much narrower than the hole it is.

In the block lane the flights are found before the holes are drawn open.
`inkOf` holds every hole whole, finds the sample's flights from that ink
(`flights`, which draws nothing and reads only where things stand), opens each
hole as far as its flight covers it, and keeps the flights with the sample's
ink, so the drawing reads the same flights. Only the holding of holes and what
follows it is repeated, on a transfer's samples.

A glyph now paints over its own block's surfaces whatever is leaving:
`interpolate` orders a block's surfaces before its glyphs when the two share
an identity, or one is a paint part of the other (`:bound`, `:surface`).
Keyed on the place rather than the identity, the rule would have lifted any
leaving glyph over a different block arriving at the same place: in drawing
115 of factorial the call's argument 3 leaves while the rule's `(> $_0 0)`
block arrives at the same path, and the arriving block is meant to cover it.

## What was checked

`test/hole-covered.test.ts` holds both rules over the opening examples and
the recorded programs. In every drawing of every step that carries a value
into a hole, a destination's name drawn fainter than it rests has a
travelling copy drawn over it, read from the graph lane's markup and the block
lane's own primitives; and in every block drawing no filled surface paints
over its own block's glyph. Rendered factorial's step with the fix: in the
block lane the head keeps `$_0` in its lit pill while the 2 travels (drawings
274 and 276) and holds the 2 at 277; the body's pills keep their names while
the arrows are drawn (290) and are covered as their values arrive (302). In
the graph lane the three holes keep `$_0` inside their rings (290), are
covered as the 2s slide over them (300), and hold the 2s at 303.
