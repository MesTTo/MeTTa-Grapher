# A redex turns into its answer

Three reports came in on factorial within ten minutes. At 13:52: "at step 28
and the transition.. it just looks like that it squishes in just to squish
back out, rather than morphing to the new result, like its like it disappears
nad just reappears, rather than morphing or transfomring". At 14:02: "this
same issue happens in block mode where it like minimises to then maximise the
next transition.. rather than moving towards it but removing the opacity so
taht it looks liek oitransitioned.. i think that.. might be good for blocky
mode but not grpahy mode". Between them, of a rule instance mid-substitution:
"why does it turn black in subsitution", and at 14:02 of the landed 3: "it is
like it has two circles, but the circle of the 3 shouldnt be highlighted".

## What was drawn

The label a transition shows is the state it moves toward, plus one
(`drawingStep` in `src/workspace/model.ts`), so "28" is read throughout the
transition into state 27, drawings 836–864, where
`(if False (* 0 (fact (- 0 1))) 1)` becomes its else branch `1`. The next
transition, drawings 864–892, is `(* 1 1)` becoming `1`, which the 01:24
report called step 28. Both drew the same thing.

`src/rewrite-motion.ts` gave both lanes one pair of clocks, and both clocks
carried a size: consumed ink shrank to 6% as it reached the redex, produced
ink grew from 6% out of it. In the block lane the `× 1 1` block's letters were
a faint dot by drawing 876 and the answer's 1 was full size again by 882. In
the graph lane the operands went into the ×, the × shrank away, and the 1
grew out of the same point. The branch selection was worse in the graph:
every node of the `if` subtree morphed into the settled 1's outline and
position, so between drawings 842 and 848 nine copies of that outline piled
up where the 1 was arriving. Nothing on screen was the old expression
becoming the new one; one thing went away and another came.

## What each lane does now

The user's second report divides the lanes. The graph morphs. A computed
rewrite records where its answer came from (`emerges`), and the root of what
it made anew is the node that takes the redex root's place. That node is now
drawn as the redex root turning into it, through the `morph` every surviving
node already uses: outline points, fill, border and place interpolate, and the
label crossfades, all at full strength (`turningFrom` and `turnsInto` in
`src/frames.ts`). The redex's other nodes travel into that node and fade on the
departure clock at their own size (`merge`), painting beneath it, and the
answer's other nodes come out of it the same way (`unfold`). Where no root
turns, because the root survives or the answer was already drawn, `absorb`
and `emerge` still shrink into and grow out of the origin; they are `merge`
and `unfold` with that size change added, so the clocks have one home. An
answer a binding landed on the redex root is one already drawn: runtime's
`(get-state $cell)` answers the 2 its state holds, which the step before
carried onto the call along the `$stored` route, hiding the call's node, and
the step hands the 2 over from that token to its node where it stands.

The first version merged the operands into the redex root's first-frame
position, the rule the origin fix had set. For `(* 1 1)` that was fine, since
the answer settles where the × stood. For the branch selection it gathered
the discarded branch to the right of the `if`, where nothing stood once the
tree had reflowed around the missing subtree. Parts now merge into the node
they go into as it is drawn, which is also what the 01:24 report asked for:
"merge its operands there".

A promoted value keeps the motion the 2026-09-29 ruling set: it rises at its
own size above the call, and the call's root morphs into the value's settled
geometry while fading over the whole step. Only the root morphs now. The
call's other nodes go into that root as consumed nodes go into a turning
redex, so there is no pile of copies of the value.

The block lane moves and fades. `growRewrites` moves every consumed glyph and
backing toward the redex's head at its own size while it fades on the
departure clock, and fades every produced one in at its own size on its way
out of the head; `retireIntoValues` does the same for a promoted call's other
ink, moving it toward the value's settled room. A kept container still
reshapes its one contour over the whole step. Nothing is scaled, so a
letter never becomes a dot.

## One ring per end

`substitutionLayers` in `src/substitution.ts` drew the yellow at each end of a
binding round every path of the drawing at that end. After the call's 0 lands
in the head's `$n` hole, the value there is the origin of three more hops, one
to each `$n` in the body, and each drew its yellow round the value's own
pill, 23.4 by 25.6 units, inside the hole's orange outline, 53.0 by 28.9. A
binding drawing now says what its yellow goes round (`BindingDrawing.ring`):
every node in the graph lane, where a value's nodes are each their own form;
the one outermost block in the block lane; and for a hop leaving a hole a
value was carried into, that hole as the frame draws it, found among the
frame's own ink so it follows the hole through the reflow after landing. The
three rings now measure 53.0 by 28.9 at the hole's own corner in every
drawing from 733 to 758.

## Why it turned black

When a variable's hole opened to take its value, its face became
`glyphBacking(value)`, the other colour of the value's role pair: for a
number, `#0d1117`. 21f65e6 chose that for the report that a number's blue on
the variable's orange read at 1.1 to 1. It is legible, 9.73 to 1, but the
value settles on the enclosing block's colour, so the hole flashed black from
drawing 709 and changed colour again as the expression settled around drawing
770. `glyphBacking` now answers the colour a glyph sits on, which a carried
value takes with it and lands on in its slot, and the role pair only where a
glyph has nothing to sit on. The number blue reads at 7.83 to 1 on `#21262d`
and 6.73 to 1 on `#2b313b`. A glyph's resting pair is what the block contrast
property already holds in every drawing.

## A promoted value painting under its call

`test/promotions.test.ts` failed on this line before any of the above, on
integration `fb0b892` and on `18f207c` alike: at factorial step 6 the `if`
paints above the branch that replaces it, layer 22 over 16 to 21. The call
being reduced is `active`, which puts it a paint layer above the ink its
value rises out of, and the paint sort ranks layers before the rise. A node
rising out of a promotion now takes at least its call's layer, since it takes
the call's place. Frames that raise layers by cell already put a call and its
value on one.

The same test holds the block lane to the 2026-09-29 ruling that the call
morphs into the value's settled geometry. Moving every discarded primitive at
its own size broke that for steps 6, 13 and 20, where the call's own block and
the value's block are different identities. The call's own block again
reshapes into the value's room while fading over the whole step, as the graph
lane morphs the call's root; only the call's other ink moves and fades.

## Verification

`test/computed-rewrites.test.ts` now requires, in the graph, that a turning
root's outline is the pointwise interpolation of the redex's and the answer's
at every sample, and that merged nodes keep their outline; in the blocks,
that consumed and produced ink keep their settled size. It fails on `18f207c`
at factorial step 5 (turning outline x 0 at 0.05: 1.49 against 12.44) and
step 4 (a block leaving at 103.96 units wide against its 106.00). The first
full gate failed it on runtime's step 16, where `(get-state $cell)` answers
the 2 carried onto it the step before: the check had required every consumed
root to turn, and one a binding landed its answer on hands that answer over
from the token instead, so the check now leaves such a redex to the landing's
own tests. It passes every catalog program in both lanes, 3066 redexes, and
both generated suites, 66 redexes each. The same gate failed
`test/frames.test.ts`'s consumed-node case, which held the squish this
replaces, all three of `(+ 1 2)`'s nodes shrinking into the point the 3 grew
from; it now holds the + turning into the 3 whole and the 1 and 2 going in at
their own size. `test/landing-faces.test.ts` is new:
over factorial and 20 generated rules whose variable is used one to four
times, every filled hole's face is the fill found under its value's glyph in
the state the step lands in, and every yellow ring inside a filled hole is
the hole's own box. It reads 2524 faces and 1554 rings, and fails on
`18f207c` at factorial drawing 38 (`#0d1117` against `#21262d`) and, with the
face check off, at drawing 56 (a ring 23.4 units wide inside a hole 53.0
wide). `test/promotions.test.ts` passes 6 of 6. The pictures are
`ai-tmp/ai-probe-fact/{sheet,after,after2,after3,after4}-*.png` in the
`wt-perf` worktree, made by `ai-tmp/ai-probe-sheet.mjs`.
