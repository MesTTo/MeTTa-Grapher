# Cons cells as TSMeTTa matches them

TSMeTTa compiles a written `(cons $x $xs)` in an equation's head to the list
cell `[$x|$xs]` (tsmetta `_runtime/engine/specializer.pl`), which matches any
expression of one item or more: `$x` takes the first item and `$xs` the
expression of the rest. Given

```metta
(= (fold-nested $f $init (cons $x $xs)) ...)
!(fold-nested + 0 (1 (2 3)))
```

the head matches `(1 (2 3))` with `$x` bound to `1` and `$xs` to `((2 3))`.

## What was drawn

The drawing read the pattern's three items, `cons`, `$x` and `$xs`, against the
list's two, refused the shape, and bound only the equation's other variables.
So `$x` and `$xs` took their values without anything travelling into them, and
at the bind step the graph lane drew their nodes as new while their holes left
at full strength.

## How a cons cell is read

`src/analysis.ts` reads a written cons cell as its first item and a gap taking
the run of the rest (`consTail`), its `cons` standing at no place of the
matched term. A term still writing `(cons a b)` once it is filled, a
construction not yet evaluated, is read place for place. `sites` and
`matchedSites` are now one walk, `alignedSites`, so the two cannot read a cell
differently.

The pattern and the term it binds then count places differently, which the
gap model already expressed for a gap written in the middle of a pattern.
`Gap` in `src/regions.ts` gains `shift`, the places written before a gap that
stand nowhere in the bound term, and `boundPath` maps a written index `i` in
an expression whose gap is written at `g` with a run of `r`:

| written | bound |
|---|---|
| `i < shift` | -0.5, half a place before the first that stands |
| `shift <= i <= g` | `i - shift`, half a place less for a gap whose run is empty |
| `i > g` | `i - shift + r - 1` |

`writtenPath` is its inverse, and a sibling inside a gap's run, written as no
node, has no written path. For `(cons $x $xs)` against `(1 (2 3))`, the gap
`$xs` is written at 2 with a run of 1 and a shift of 1, so `cons` stands at
-0.5, `$x` at 0 and `$xs` at 1.

## The block lane

The block lane keys a turn's parts by place, so once a pattern and its bound
term count places differently, a part read in the other turn's places is the
wrong part. Each part is now read in its own turn's places:

- a substitute step is routed over the turn as written;
- in a parked turn, every other part of an expression a gap is written in
  stands at its bound place, key and place, and its `cons` half a place before
  the first;
- each slot's parts are found where they stand in their own turn, then matched
  to the drawn ink by who they are (`named`).

`bindMoves` states a bind step's alignment as moves, so each bound block is
named for the block written where it stands. Read in the other turn's places,
the `cons` and the parked 1 shared a key, `$_1` was routed into the run's
block, and the run was taken into `$_1`'s slot and never drawn.

## What was checked

`test/rules.test.ts` generates cons cells among the patterns it abstracts from
filled terms, holds `matchedSites` and the path maps to them, and names
`(f (cons $h $t))` against `(f (1 (2 3)))` and against `(f (cons 7 ()))` as
cases of their own. The recursive fitted carry of
test/no-flicker.test.ts, which folds `(1 (2 3))` with the rule above, draws
without a cut in either lane.
