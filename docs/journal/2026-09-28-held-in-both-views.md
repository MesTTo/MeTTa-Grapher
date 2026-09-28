# What a form takes as written, in both views

Asked for: "you have dotted lines... i wonder if like there can be different
types to represent .. however actually.. if it is not semnatically make snese
then dont do it", then "that same idea could apply to the blocky mode ...
perhaps that some of the borders are like some different variation.. how can
we visually represent meaningfully as much semantic information as possible,
but valuable".

## Which marks a distinction backs

Going through what each view draws against what the engine distinguishes:

| distinction the engine makes | graph view | block view |
|---|---|---|
| what an atom is (role) | node outline and colour | glyph colour, hole pill, space outline |
| where an atom is stored | space box | space box |
| a rule applied to a call | rule box beside the call | rule box beside the call |
| a value bound and carried | route and yellow | route and yellow |
| an argument evaluated first or taken as written | solid or dotted line | nothing |

Every row had a mark in both views but the last. No other distinction the
engine makes was left without a mark, so nothing else was added: a border
variation with no distinction behind it would say something the run does not.

## The mark

The block view has no lines, so it marks the part itself: the room of each
argument a form takes as written is outlined dotted (`heldOutlines` in
`src/blocks.ts`). That is its block, a hole's pill or a kept container, or for
a bare atom the pill it would have as a hole. The dots are the graph view's
(`HELD_DOT` every `HELD_PERIOD`, now in `src/layout.ts` for both) at the
drawing's scale. It reads `ReductionFrame.held`, the record the graph view
dots its lines from, so the two views cannot disagree about what is held.

## Drawn from the drawing, not kept with the blocks

The first version put each outline among a turn's primitives, right after its
block, so a transition would carry it with the block. Those primitives are
what everything reading a part's own drawing reads, and every one of them took
any path at a part's place for the part. `slotBounds`, the room a value lands
in, took a bare `10`'s outline, half a unit wider each side than its room, for
the room itself. In the closure example the `let` pattern's `$offset` hole then
slid left as `10` landed in it (70.7 to 70.33 on the first drawing of the
step). The binding drawing, the scan for where values leave from and the lit
outlines would each have lifted or relit the outline as part of the atom.
Excluding outlines in each of those five readers would have left a rule every
later reader had to remember.

So an outline is not kept anywhere. Each turn records only which of its
primitives are held (`heldMarks`): a part's backing, or a bare atom's glyph
with the pill it would have as a hole, placed from the glyph. Each drawing
then rings what it draws for those parts (`heldOutlines`), as the lit
outlines are drawn from what a drawing draws. The outline is wherever its
block is drawn, carried, held still for a value landing in it, or risen in
another alternative, and no turn's primitives hold one. An editor keeps its
decorations apart from its document the same way: in CodeMirror 6 they are
range sets that extensions provide to the view through a facet and map
across each change, and the document holds only the text
(codemirror.net/docs/guide, "Decorating the Document").

Between two turns, a part drawn in both is outlined as strongly as it is held
that far through the step, so where a part starts or stops being held its
outline fades in or out. A part drawn in one of the turns only is outlined as
that turn holds it, so its outline comes and goes with its block.

Verification: `test/held-blocks.test.ts` holds every settled turn of the
catalog examples and recorded programs to outlining exactly the drawn parts
its frame holds, at the graph view's dot ratio, and where both views draw a
turn's terms each outlined part is dotted in the graph view too. It holds the
drawing nearest the middle of every step to outlines that each ring a block or
glyph drawn there, and every turn's primitives to holding none.
`test/animation.test.ts` "a hole opens before its value sets out" is the one
the first version failed.
