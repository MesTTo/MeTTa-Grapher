# Computed values grow where the operation happened

The report at 01:24 names factorial step 28, drawings 864–892:
`(* 3 (* 2 (* 1 1)))` becomes `(* 3 (* 2 1))`. The user said “the resulting 1
shoudl be written at the parent coordiantes”. The parent is the innermost ×,
the parent of the two operands. Its glyph stays where it stood while those
operands converge there and the computed 1 grows from that point. The record
holds this as `value-grows`, addressed by `recorded-redex-origin`.

On `a6cbe50`, the recorded redex is `[0,[2,2],null]`. Frame 27 holds its × as
`new4` at `(774.4664, 170.647922375)`, with operands `new5` and `h1~m0.1.2`.
Frame 28 holds the result as `h1.1.1`. The transition's `emerges` map is empty.
Consequently, all three old nodes head for the surviving ancestor `new1`,
while the answer fades up at its destination. In blocks the result instead
takes operand `b9`'s identity. These are two incorrect readings of the same
computed replacement.

The cause predates the recorded-run merge. `align.pair` guesses a contraction
when an answer equals a descendant. The guard added by `1ecf20d` rejects that
pair when the recording says the descendant was consumed, but doesn't replace
the rejected identity with an emergence origin. The fallback in `carryOver`,
added by `2db3539`, skips a form becoming a leaf. `87f1064` changes neither
`graph-frames.ts` nor `align.ts`; it did not introduce those decisions.
Minted keys are not paths. The fix resolves the recording through `node.at`
and stores the actual key, including a key such as `new4`.

The two lanes now share `align.rewritten`: inside a recorded rewrite, a
recorded carry supplies identity. A root may retain identity when it remains
the same kind of node. Everything else is newly produced, even when its text
or structure equals an operand. Unchanged positions outside the redex retain
their identities. The block container belongs to its slot and can reshape
while the value inside receives a new identity.

A recorded redex is a computation only where its term changed. A `branch`
state records the position it forked at as a redex while the term stays as
it was: stdlib-minimal-metta's step 74 forks
`(match &self (edge a $y) (found $y))` that way. Read as a rewrite, the
original's unchanged children took fresh keys and vanished while the fork was
drawn beside them. `rewrittenRedexes` in `src/regions.ts` keeps the redexes
whose term changed, up to the spelling of variables as `stepCarries` compares,
and every reader of a redex as a rewrite takes it from there: `markRewrites`
and `carryOver` in the graph lane, `stillDrawings` in the stage, and the block
lane's rewrites. `stepCarries` and `promotionsOf` still read every redex,
because a fork's copy is carried from the cell it forked.

Graph emergence links record the redex root for each newly produced node and
for the replacement root. The root link also states where discarded nodes
converge when the replacement retains identity. Absorption reads the source
root's settled placement, so movement of the replacement or a surviving
ancestor cannot move that point. Block ink uses the old expression's head
glyph, or its container centre for an expression without a head glyph.
Consumed ink converges there and fresh ink grows from there toward its settled
layout. `rewrite-motion.ts` supplies both lanes' existing departure and
growth clocks, with no timing change to the graph lane.

Converging on the right point was not enough on its own. After the origin fix
both 1s reached the × by amount 0.25 and, painted in construction order above
their parent, covered it: from drawing 870 a 1 stood where the × had been and
shrank away while the answer grew 16 px to its left, two 1s handing over
rather than the × holding while the operands went into it. A node being
absorbed now paints just beneath the node it converges on, within its paint
layer, so the × stays in view until the answer grows out of it. The catalog
property asserts that order at every sample; restoring the old order fails it
at factorial step 4, `h1.0 paints above h1`. Blocks keep their nesting-depth
order, which their own properties hold: the operands and the head glyph are
siblings of one depth, and moving a consumed nested container above the head
would break the depth order.

Recorded promotions retain their separate rule: the value keeps its size and
identity, rises over its call, and the call morphs into the settled value.
This does not reverse the user's `computed-list-has-no-promotion` ruling.
Maplist's computed `(2 3 4)` remains distinct from its consumed `(1 2 3)`.
Origin is a relation between placements, not a licence to identify equal terms.

The regression property reads native redex paths, recorded carries and actual
retained identities. It checks every catalog program in both lanes, plus
generated nested computations with repeated operands and compound results.
It draws each step once and reads those drawings for every redex the step
rewrote, and runs each program in a child process of its own, since one
process over the whole catalog ran out of its default heap. stdlib-reflect-lib
takes 171 s where drawing per redex took 88 minutes.
The before/after production SVGs and Chrome PNGs are named
`{before,after}-computed-factorial-{graph,blocks}-{864..892}` under the main
checkout's `ai-tmp/ai-user-fix/labels-connectors/`. Exact run receipts and the
focused verification verdict are linked from `recorded-redex-origin`.

The requested verification excludes a full gate; the integration run supplies
that verdict. Tests and Chrome run separately to bound memory use.
