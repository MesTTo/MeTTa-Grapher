# Transitions that say what the rewrite did
Goal: a transition between two frames animates what the rewrite actually
changed, so the motion carries the meaning of the step rather than smoothing
one picture into another.
Constraint: both renderers draw it -- the Python that makes GIFs and the player
script the browser runs -- and the two are checked against each other by
running the player's own functions, not by reading them side by side.

## 2026-09-04

The report was three things at once: playback is choppy, a step "just fades out
like opacity" where children should "absorb upwards to the parent", and the
principle behind both, that a drawing should keep a silhouette so that "if the
next frame still maintains that same shape, just with things being different,
then you have the opportunity to do a very smooth transition".

Tried: blaming the layout. `layout()` is a global left-to-right cursor sweep
with no reference to the previous frame, so an insertion anywhere shifts
everything after it, and interpolating between two independent layouts can only
smooth a jump rather than remove it. -> Wrong, and measurement said so before
any code was written: over four programs, surviving nodes hold still on
96.5-100% of frame pairs (`06-peano` and `01-hello` are 100%).

Tried: measuring the same thing again, restricted to the transitions that
change structure. -> On `04-specialize`'s 257 structural transitions, 2,649
surviving nodes move, median 62px and max 416px. So the layout is stable
exactly when nothing is happening and jumps exactly when something is, which is
when it is being watched. The first measurement was an average over mostly
quiet frames and hid it.
Decided: the jump is real and stays on the list, but it is not what the fade
report was about.

Tried: classifying every departing node by what it could absorb into, over four
programs, before touching the drawing. -> 10,881 departing nodes: 54.5% have
nothing surviving above them, 32.1% have an ancestor that a new node was
produced from, 6.5% are themselves the node a new one was produced from, 6.4%
have a surviving ancestor further up. So 45% of them have a point to travel to
and every one of them was fading in place.
Decided: the anchor is the first node up the parent chain that is still on
screen, checked as "was it produced from" before "did it survive", and the walk
starts at the node itself because a redex root replaced in place is consumed at
its own position.

This distinguishes two cases that `ddf3242` had conflated. That commit replaced
`_collapse` with `_departing` because a discarded node travelling into the
survivor "reads as the parent eating its child": in `(test (len (1 2 3)) 3)` ->
`(len (1 2 3))` the survivor is a LIFTED CHILD, and the old `_ancestor` walk
found it because the lifted subtree had inherited the redex root's key. `_rekey`
landed in the same commit and gives a lifted subtree its own keys, so the walk
now finds nothing surviving above `test` and still fades it -- while `(+ 1 2)`
-> `3`, where the replacement is genuinely produced at the redex, absorbs. The
2026-09-02 complaint and the 2026-09-04 one are both satisfied by the same rule
because the rule reads the structure instead of the position.
Rejected: reverting `_collapse`. It absorbed toward whatever held the redex's
key, which is the survivor when a child is lifted, and that is the motion that
was reported as wrong. Revisit only if keys stop being identities again.

Tried: `(+ 40 2)` through the new rule. -> `40` and `2` travel 93.2px into the
node `42` is produced from and close to 10% of their size; `+` is itself that
node's origin so it closes in place; the final answer, with nothing above it,
still fades at full size.

Decided: absorption shrinks as it travels. A node that slides under its parent
at full size reads as passing behind it, not as being taken into it, and
`_emerge` already opens from 6% for the mirror-image reason.

Tried: reading "why is it in one step that it shows all the bindings being fed
in, rather than it like bouncing as its propagating" as a spring overshoot. ->
Rejected: the complaint is that four arcs fire on one beat, and "bouncing" is
describing a sequence hopping along, not an overshoot at the end. A stagger is
what was asked for. Revisit the overshoot if arrival still reads as dead once
the sequence is there.
Decided: each binding runs on its own clock offset by `arrival_stagger` (0.28)
as a fraction of one binding's span, in the order the rule reads its variables,
so the last still lands by the end of the frame. Measured on
`(= (g $a $b $c) ...)`: at t=0.4 `$a` is at 96% and `$c` has not set out.

Tried: a helper reading each record's phase with `.get("phase", "")`. -> The
branches below it read a present-but-silent record as a transfer, so the two
disagreed and no stagger applied to any record that did not spell its phase
out; the test caught it as three bindings all at 0.2. The helper now takes the
same default, and only an absent record has no phase.

Open: the four remaining reports -- a block container that vanishes when its
contents reduce to one atom, a removed container that drags its surviving
children upward, a binding token drawn on top of the block it lands on, and the
structural-change jump measured above. Payload size is the fifth: one
`06-peano` frame holds 45,520 nodes and 54.8% of the node payload is repeated
identity strings.
