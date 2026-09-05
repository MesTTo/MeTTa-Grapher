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

## 2026-09-04 (blocks)

The same report, one lane over: a container that vanishes when its contents
reduce to a value, and a removed wrapper that drags its surviving children
upward. Both are one missing thing -- a block was named by its POSITION, and
`stage_program` had no notion of a block surviving a step.

Tried: reading a block's identity off the graph lane, whose nodes already carry
reconciled keys and whose paths correspond (block `(cell, i1..ik)` to graph
`at=[i1..ik]`, with a block path ending in 0 being the head folded into its
parent's label). -> Rejected for now: the correspondence held on the two terms
it was checked against, but the head-folding rule differs between the lanes for
an unheaded expression, and nothing pins it. Revisit if the two lanes ever need
to agree on more than identity.
Decided: lift `pair`, `shape`, `descendants` and `transplant` out of `anim.py`
into `align.py` and have the blocks lane build its own `Tree` from the terms.
The alignment was already generic over `Tree`; only `_tree`, which reads a
graph frame, was not. 430 tests pass either side of the move, so it is
behaviour-neutral.

Tried: replacing a primitive's key with its identity. -> Broke three tests. The
substitution lane parses a block key back into a path to find the destination's
fill (`raster.destination_block_fill` walks `t:[a,b,c]` up its ancestors), and
hit-testing and selection do the same.
Decided: `key` stays the structural path and `identity` rides alongside; the
transition pairs on identity, everything else keeps reading the path.

Tried: keying the container on the identity of the node in it. -> Wrong answer
for a whole call reducing to `finish`: `pair` correctly makes that `finish` the
one that was inside the `if`, so the identity has never been an expression and
the slot got no container.
Decided: the container belongs to the SLOT, which is the identity of the block
above it and which argument of that block it is; a form's own slot is its cell.
That gives `(if (False) ...)` and a contained `finish` both.

Tried: minting a fresh name for any node the alignment did not claim. ->
Measured worse in places: over 40 corpus programs, +448 primitives rescued from
a cross-fade but 65 transitions paired FEWER than naming by path did, because
an arity change makes `pair` call a whole subtree new and its unchanged
arguments then cross-faded.
Decided: an unclaimed node keeps its own path, which is what naming by path did
and is right wherever nothing was renumbered, with a mint only on collision.
Net rescued goes 448 -> 696, improved transitions 147 -> 158. The 65 that still
pair fewer are the alignment refusing a pair that position alone had invented.

Measured: 19.3% of 761 transitions renumber blocks at all; on those the median
rescue is 2 primitives and the largest is 50, a quarter of that frame.

Open: a block that is `contained` is drawn at the expression's corner radius
rather than as a pill, which is a guess at what the user drew as `( true )`.

## 2026-09-04 (payload)

Measured, before changing anything: over `04-specialize`, `key` is 14.7% of the
node payload, `cell` 13.4%, `slot` 13.4% and `parent` 13.3% -- 54.8% between
them -- because a form is named by its whole source text and every node carries
four of those names. One `06-peano` frame holds 45,520 nodes and comes to 93 MB
on its own.

Tried: renumbering every identity to a short opaque name inside
`frames_payload`. -> Broke three tests, and they were right to break. A
substitution's target key carries the cell it lands in as its prefix and a test
splits on it; another asserts a slot beginning `s` is a space where one
beginning `h` is a call. The spelling is structural, not decoration.
Decided: replace only the source text and keep the shape -- `s1:(= ...)`
becomes `s4`, and `s1:(= ...).1.0` becomes `s4.1.0`. And do it on the way OUT,
at the two wire boundaries, so what the Python surface answers still says what
each form is.

Measured: `06-peano` 346.55 MB -> 163.21 MB over the same 302 frames, 52.9%.

A false alarm worth recording. A mid-run server answered peano with 4 frames
instead of 302, which is exactly what the pymetta 0.7.2 inference-limit defect
looked like. It was not a regression: a fresh server gives 302 with the change
and 302 without, and the 4-frame answer came from a process that had already
traced other programs. This is the engine-wide perturbation already known here
-- running a derivation or a trace changes what a later trace records -- and it
means a server that has been used is not a measuring instrument. Every payload
number above was taken on a fresh process.

Also: measuring this is what tripped earlyoom. A script that holds a peano
payload and a `json.dumps` of it at once needs over a gigabyte, and repeating
that took the machine down to its limit. Measure payload size on a small
program, or on one frame, not on the worst case in the corpus.

## 2026-09-04 (the token on the block)

"they should not be overlapping each other, what you can do instead is light up
or make it so that its glowing, like its a bit brighter".

Tried: reading it as the arrow-suppression case, where origin and target are
close enough that a route has nowhere to run. -> Wrong: measured on
`(= (g $a $b) (+ $a $b))`, a source record's origin and target are 451 and 610
units apart against a 55.8 limit, so distance never suppresses one.

The doubling is at the ENDS of the journey, not the middle, and there were two
of them. A source-phase token is drawn AT the origin, on the glyph it came
from, and the blocks lane then faded the glyph out underneath it -- a cross-fade
between two drawings of the same value in the same place. And a transfer whose
previous phase was `source` starts at token opacity 1.0, so with `progress` at
0 it sits on that same glyph at full brightness for a whole beat. The stagger
added on 2026-09-04 made the second one worse, because a binding that waits its
turn holds at progress 0 for longer.
Decided: the glyph brightens toward the token colour instead of fading, the
source pill is not drawn, and full starting brightness is kept only where there
is something for the token to be continuous WITH -- a token already travelling,
or a source pill, which only the graph lane draws (it morphs the node into it).

Rejected: suppressing a token wherever it lands on a glyph. It would also
suppress the arrival handoff, which draws the target glyph small and grows it
under the fading token on purpose. Measured: at the two frames in question the
glyph is 7.1 and 26.9 against a settled 34.0, so the test tells them apart by
size rather than by position alone.

The test was checked by reverting the condition and watching it fail, because a
test for a drawing that passes either way is decoration.

## 2026-09-04 (holding a form still)

"if x wants to add another children, then a and b dont move, or actually it
does slighly move so that it equalises space when c is added".

Tried: replacing the layout. `layout()` swept one cursor left to right across
the whole drawing, so a node's x was the running total of everything placed
before it and an insertion moved everything after it. Ported Buchheim, Junger
and Leipert's linear-time Walker from d3-hierarchy's `tree.js`, with separation
made width-aware to keep the "a node reserves its own width" divergence.
-> Rejected. It drew tighter, as a contour layout should -- the `fact` variable
net went from 190 units wide to 164 -- and it removed a worst-case quadratic
shift loop. But on the defect it was for, it did nothing: old layout 2,928
nodes moved, median 55, max 428; ported layout 2,962, median 56, max 471. It
also silently changed DAG behaviour, dropping a shared child under its second
parent where the old code reused the child's position, and `Graph` permits
DAGs. A change that misses its target and quietly alters semantics is not worth
its risk. Kept at `ai-tmp/layout_new.py`. Revisit if the drawing's width or the
quadratic ever becomes the problem, and give shared nodes a reading first.

That measurement also corrected an earlier one. The 2,649 / median 62 / max 416
recorded above was taken on an older tree; measured again on the same tree, the
two layouts are the same. Compare arms on one tree or do not compare them.

Tried: subtracting, per form, the MEDIAN offset of the nodes that survived, to
see whether the movement is the form sliding or its contents rearranging.
-> 2,928 -> 616 moved, median 55 -> 29, max 428 -> 235. Almost all of it is the
form sliding, and none of it is the layout algorithm.
Decided: anchor each form to where its surviving nodes were. The median rather
than the mean, so a form where half the nodes were replaced follows the half
that stayed instead of being dragged halfway toward the new ones.

Tried: chaining those offsets unbounded. -> Carried one form 1,528 units from
where it started, and took nodes outside every region from 100 to 1,665 of
59,770, breaking the guarantee that every form is inside the box it names.
Decided: bound the offset by that box. Holding still is a preference; staying
in your own space is not. Clamped: 842 moved, median 32, mean 43, max 235, and
nodes outside every region fall to 20 -- fewer than before anchoring, because
pulling a form back toward where it was also pulls it toward its box.

The answer belt reads its origin from the frame before, and that was recorded
before this pass moved anything, so a token would have travelled from where the
call used to be.

Tried: recording which form the origin came out of and moving it by whatever
that frame was moved by. -> The lookup found nothing, every time. An answer
arrives exactly when its call is coming off the line, so that form has no
surviving nodes on that frame and therefore no offset to be moved by. Measured
on `(= (g $a) (+ $a 1))` with two calls: both arrivals looked their form up and
both missed.
Decided: read the origin LAST, once every pass that moves a node has run, and
find the call by its SLOT rather than by its key. `_rekey` renames keys and
`_anchored` moves them; neither touches a slot, so the same search works
wherever it runs. Both arrivals now start on the call as the frame draws it.

## 2026-09-04 (the naive middle)

Asked why the naive algorithm and not one of the efficient ones. Fair, and it
was in the alignment.

`pair` decides whether a rewrite contracted a term to one of its own subterms
by asking whether the term that replaced the redex EQUALS any descendant of it,
and `shape` answered that by building each subtree as a nested tuple. Every
descendant, each a walk of its own subtree.
Measured on a chain, which is the shape a peano term has: 200 nodes 0.008s,
400 0.029, 800 0.098, 1,600 0.460 -- between quadratic and cubic. A `06-peano`
frame holds 45,520 nodes.

Decided: number every distinct subtree once, bottom up, and compare numbers.
Rejected a digest (blake2b or Python's own `hash`): a collision would say two
subtrees are the same subtree, which is exactly the claim the alignment is
making, and there is no reason to accept a probabilistic answer when an exact
one is the same cost. The table is keyed by the structure itself -- a mark and
its children's numbers -- so equal numbers mean equal subtrees by construction.
This is hash-consing [Filliatre and Conchon 2006].

Measured after: 1,600 nodes 0.001s (was 0.460), 3,200 0.003, 6,400 0.006.
Linear, and 460x at the size it was already measured at.

The numbering is built once per pair of frames rather than inside the search,
because `_rekey` tries every root against every root and each of those was
paying for the whole tree.

Worth saying: this is the poor version of what MORK's PathMap does by
construction. A trie over serialised term paths shares structure and gives
constant-time equality as a property of the representation, where this builds a
table and throws it away after one alignment.

## 2026-09-04 (the pairing)

The second naive one, and worse than the alignment. Deciding which node morphs
into which took the closest compatible pair, then rebuilt the whole
source-by-target product to take the next. Cubic: 50 movable nodes 0.009s, 100
0.114, 200 0.706, 400 6.055.

Asked whether there is a library. There is, and it is worth naming:
`scipy.optimize.linear_sum_assignment` and ortools' own -- and ortools is
already a dependency here for the CP-SAT packer. On the browser side
`linear-sum-assignment` (611k weekly) and `munkres-js` are mature.

Rejected using one, for two reasons and neither is that they are unavailable.
An optimal assignment minimises TOTAL distance and will send one node far to
shorten another's journey, where what this wants is that a node morphs into its
NEAREST twin -- greedy-closest-first is the rule, not a compromise. And the two
renderers have to agree exactly; an optimal solver on one side and a port on
the other differ wherever costs tie.

So the algorithm is unchanged and only the implementation is: rank once, walk
it, skip a pair whose ends are taken. Same pairs, same order. 400 nodes 6.055s
-> 0.060s. It also groups by what may pair at all before building the product,
so the product is the sum over groups rather than the whole square.

Pulled out as `ranked_pairs` / `rankedPairs` so both renderers read one rule and
a test can run them against each other, which the previous shape could not be
tested for at all -- lifting it needed the whole player script.

Note for later, from the same conversation: CP-SAT is Python-only and stays
that way, because the packing is computed once and travels with the trace; the
browser never needs it.

## 2026-09-04 (semantic focusing)

"say it was soo big, you know what you do, semantic focusing, you essentially
zoom in the camera to the action that is going on, not showing everything" --
"meaning it doesnt have to show all the atoms" -- "but that is only if it
reaches a threshold".

Measured what was wrong first. `_fitted_cameras` spans every REGION on a turn
and every node, so the camera always shows the whole drawing. On
`ch15/01-mutex_and_transaction.metta` the `&temp` box is 45 units wide and sits
at x=2935, 1,450 units past `&self`'s right edge, because room was reserved for
five hyperpose branches that exist on one turn. The stage is 3200x1760 against
a nominal 800x508 and the camera framed all of it: scale 0.25, so a 12-unit
label is drawn three units high.

Rejected: compacting the spaces so the gap closes. It is the obvious fix and it
is the wrong one -- it rearranges a drawing whose whole discipline is that a
form keeps its place, and it does nothing for a program that is genuinely large.
Revisit if a drawing is still unreadable after focusing.

Decided: frame the action. The call that is reducing and the equation it
matched are the two halves of a substitution and are what the camera holds; the
space around them is not, because a space is as wide as everything it ever
stored. This is degree-of-interest framing [Furnas 1986, "Generalized Fisheye
Views"], and the threshold is what keeps it from being a redesign: a drawing
that still fits above 0.6 is framed whole, which is nearly every one.

Measured: mutex 0.25 -> 1.10 through 1.34. `!(fact 3)`, which always fitted,
is 1.29 either way.

## 2026-09-05 (a box that does not hold what it says)

Measured while looking at `!(fact 3)` frame by frame: 9 of 840 nodes are not
fully inside any region box, worst being the substituted body's `if` sitting
8.4 units above the top of `&self`. `_hugged` draws each box round what it
holds but clamps it to the room the box was allocated, so a form that grew past
its allocation is drawn outside the box the drawing says it is in.

Tried: hugging without the clamp, so a box always contains its contents. ->
0 of 840 outside and no boxes crossing on that program, but two real invariants
broke. Six branches drawn alike got boxes of 168 and 186 -- exactly one label
strip apart, because a branch against the stage top loses its strip and its
neighbour does not -- and the camera's coverage of what a turn holds fell to
0.896 against a floor of 0.9.

Tried: clamping to the STAGE instead of to the allocation, so a box may grow
past its room but not off the canvas. -> Same two failures. The stage clamp is
where the label strip is lost, and that is what makes two identical branches
different.

Rejected, and reverted. One percent of nodes marginally outside their box is a
smaller wrong than identical things drawn differently. Revisit when the layout
reserves the label strip at the stage's top edge, because then no box has to be
cut there and the pure hug costs nothing -- that is the condition, and it is a
change to the allocation rather than to the drawing.

## 2026-09-05

Reported: "even without semantic frames, why is it this far", then "sometimes
the camera just makes things disappear", both on
`13-patrick_iterate_quad.metta`.

Tried: A/B of the anchoring pass on that program, one engine run and two layout
runs over a deep copy of the trace -> anchoring off, 0 nodes outside a
3,011-wide stage, furthest x=1,561; anchoring on, 3,467 nodes outside it,
furthest x=12,418, and the camera down to 0.26. The pass added the day before
is the whole of it.

Decided: `_within` returns an offset of NOTHING when there is no box to hold the
form in. It returned `wanted`, and the offset is SUBTRACTED from every node in
the form, so the branch meant to leave a form alone was applying the largest
move available and chaining it across 305 frames. The docstring said "left
where the layout put it" and the code did the opposite.

Tried: reading the bound off geometry, which is what the pass did -- the
smallest region the form is seen to fit inside. -> 904 of 2,794 forms fit inside
none of them, every one of which overlaps a region. A box is clipped to the room
it was allocated (see 2026-09-04 above), so a form that overflows its container
is inside no box by geometry while still plainly belonging to one.

Decided: take the box from the step, not from the geometry. `_hugged` already
computes which box each cell is in, from `form.cell` and `form.region`, and now
returns that map beside the boxes; `_anchored` reads it off the frame and takes
it away again, so it never reaches a payload. Every form has a bound and the
unbounded path is gone.

Decided: a form WIDER than its box is centred on it. The two clamp bounds cross
over when the form does not fit, and the midpoint of that impossible interval is
the box's centre, so an overflowing form overflows evenly instead of being
jammed against whichever edge the `min`/`max` happened to pick.

Measured, after: `13-patrick_iterate_quad`, 0 nodes off stage and 1,860
surviving nodes moving where 2,691 move with no anchoring at all;
`05-02/04-specialize`, 0 off stage and 861 against 1,458. The pass still does
its job and can no longer run away.

Open: the same program still draws forms outside their boxes, which is the
allocation clamp from 2026-09-04 and not this.
