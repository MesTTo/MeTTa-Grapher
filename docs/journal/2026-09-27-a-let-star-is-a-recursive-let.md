# A let* is a recursive let

Reported over drawing 11 of the catalog's "Sequential and pattern bindings" in
the graph lane: "this frame doesn't make sense". Then: "the let animation is
wrong", "a let* is just a recursive let, and so it should show off that way,
like the let* rewriting to let, to then do it".

The step is `(let* (($x 3) ($y (* $x 4))) (+ $x $y))` becoming
`(let $x 3 (let* (($y (* $x 4))) (+ $x $y)))`, one unfolding of the engine's own
clause, `letstar_to_rec_let([[Pat,Val]|Rest],Body,[let,Pat,Val,Out])`. Drawing
11 showed a `let` growing out of nothing over a `let*` sliding down beneath it,
and `$x` hanging from the list of pairs it was leaving and from the `let` it was
going to at once. Four mechanisms drew that, and each is changed.

Where the form went. `letStarExpansion` builds the rewrite itself and says where
each part went, and it sent the `let*` head, `[0]`, to the inner `let*`'s head,
`[3,0]`. Origin tracking relates the root of what a rewrite made to the root of
what it rewrote (van Deursen, Klint and Tip, "Origin tracking", Journal of
Symbolic Computation 15, 1993, https://doi.org/10.1016/S0747-7171(06)80004-0),
and the inner `let*` is a form the rewrite builds around the rest. With that
move gone the `let*` node is the `let`, and the inner `let*` grows out of it.

Which node is which. `interpolate` in `src/frames.ts` kept a node's key across
a step only where its text was unchanged, and paired every other node by look
before trying keys. The form renamed from `let*` to `let` failed the first test,
and the new inner `let*` claimed it by its text, so with the move gone the old
form was still drawn sliding down. A node both frames draw under one key is now
one node whatever its text says, a leaf never becoming a form, since `carryOver`
and `rekey` in `src/graph-frames.ts` are the run's own answer to where each node
went. Look pairs only what the run left unidentified.

Lines. An edge was keyed by both its ends, so a node given a new parent had its
old line faded out and its new one faded in while every node moved, and
mid-step both were drawn. A line is now the line into its child, since a node of
a tree has one parent, and a re-parented node keeps one line whose parent end
travels from the old parent to the new. d3 animates a tree whose nodes change
parents the same way, its links keyed by `d.target.id`
(https://observablehq.com/@d3/tree-transitions). The end moves on the child's
own clock, so a child promoted out of a departing parent stays joined to it
until it has gone, which is the parent-before-child rule of 2026-09-23.

The glow. The silhouettes of the form a step rewrites were drawn where its nodes
stood before the step and at the glow's own strength, so a form rearranged in
place left its silhouette behind, and a node already gone kept its glow. Each
silhouette is now taken from its node's placement at that point of the step, as
strong as the node is drawn, and a node drawn at 0.02 or less has none.

The same example's next step showed a fifth. When the `let` hands back its body,
the `let`, its pattern and its value fade where they stood, while the box around
the form refitted to the smaller tree from the step's first drawing, so for
drawings 120 to 124 they were drawn outside it at 0.57 down to 0.04. A layout
transition removes, then moves and resizes, then adds (Android's
`AutoTransition`,
https://developer.android.com/reference/android/transition/AutoTransition).
Everything that leaves a step does so within its first `DEPARTURE`, so a box
holding something that leaves, other than by handing over, now refits on the
clock a promoted body moves on, `promotedTravel`, and keeps its extent while
what leaves it goes.

Rejected: anchoring a departing node to the surviving descendant standing in its
place, so a consumed `let` would go into the body it hands over. Rendered over
factorial's `if` hand-over (player drawings 168 to 184), `if`, `True` and `1`
piled onto the branch's node for several drawings, the pile-up the 2026-09-05
journal records as a defect. Fading in place reads better, and the change was
reverted.

The recorded player drawings moved in a-recursive-call in 559 of its 977, most
of them boxes waiting for what leaves them, in an-equation-firing in 86 of 196,
and in two-spaces in 149 of 253, where a dark silhouette no longer stands where
a node has gone. The total stays 1,426.

Verification: `test/rearranging.test.ts` holds the let* example's expansion to
the `let*` being the `let` it becomes, drawn whole through the step while its
name changes, and to at most one line into any node; the expansion and the
hand-over to every silhouette of the glow standing on a drawn node; and the
hand-over to every box keeping its extent while nodes leave it. Each of its four
tests fails on 5f3a19c.
