# A lower bound on the placement's stage

When the packer was replaced by placing each form once, its certificate went
with it: `packingBound` in `test/field-record.ts`, the packer's worst result and
the bound recorded per fixture in `field-solved.json`, and the property that no
placement the rounded model accepts goes below the bound. The user asked for
that certificate on 2026-09-26: a bound says how far from optimal a packing can
be at every size, where an exact proof reached none. It is back, for the
placement.

A run is drawn on one stage for all its turns, so the stage has to hold every
turn's units without overlap: its forms, rule boxes and hyperposes, never the
space boxes that hold them, pairwise at least `FORM_GAP` apart and each inside
its space's box. Measured as the old packer measured an extent, `worst =
max((width + gap) * roomY, (height + gap) * roomX)`, where the room is the stage
above the belt, no stage can be smaller than the largest over the turns of the
bound AgenticMind's `packBin` starts from:

- The units' padded area, `sum of (width + gap) * (height + gap)`, spread over a
  room of the stage's shape: `sqrt(area * roomX * roomY)`.
- The widest unit with its space's side pads, times `roomY`.
- The tallest unit with its space's pads and label, times `roomX`.

Half a gap round each unit keeps them apart and inside the stage grown by the
same half gap, so the gap counts once on each side, as the old model counted
it by padding each form with the whole gap. The bound reads the units' sizes
and never where they stand. `stage()` now reports that model (`packing`), and
`test/packing-record.ts` grades it for every catalog example and recorded
program in `test/fixtures/packing-bound.json`.

| example | ratio | side that binds | what sets it |
|---|---|---|---|
| pattern-equation | 1.000 | height | the rule box, the tallest unit |
| join | 1.000 | height | the query, the tallest unit |
| let-star | 1.000 | height | the tallest `let` |
| runtime | 1.000 | width | its widest form, 1,616 units across at step 20 |
| factorial | 1.033 | width | the stored equation stands beside the call, whose tallest tree sets the bound |
| fold | 1.102 | width | the one form's drawings drift across turns |
| collapse | 1.260 | height | the equation hangs 118 units below the rule box |
| two-spaces | 1.597 | width | the first turn's eight units stand in a band three times as wide as tall |

Seven of the recorded programs reach 1.000, each stage set by its tallest or
widest unit. The others:

| program | ratio |
|---|---|
| a-recursive-call (factorial's program) | 1.033 |
| a-fact-written-during-the-run | 1.088 |
| a-program-whose-belt-is-never-drawn | 1.181 |
| a-state-cell-that-is-written | 1.185 |
| a-program-that-has-to-be-magnified | 1.195 |
| a-belt-that-has-to-hide-answers | 1.292 |
| answers-filling-the-belt | 1.327 |
| a-value-carried-through-two-rewrites | 1.466 |
| two-spaces | 1.469 |

The old packer stood between 1.000 and 1.287 of the same bound on its twelve
fixtures. The largest ratio now is 1.597. The cause is what the placement
keeps that the packer gave up: locality and stillness over compactness. The
packer searched each turn's forms for their most compact arrangement, moving
them when the search found a better one. The placement puts each unit, when it
first appears, nearest what it came from, and never moves it again. A later
unit cannot take room an earlier one holds, and an earlier one cannot make
room for a later one. Three shapes of that show up:

- **Collapse.** Its stored equation was placed at the first turn, below the
  waiting query, where that turn was most compact. The rule box opens a turn
  later beside the call it fires for, level with it. Neither moves after, so
  the stage is 544 units tall where the tallest unit and its pads need 426.
- **Two-spaces.** Its seven queries and its stored fact were each placed
  alone, in the order they appear, where the turns they are drawn at
  stay most compact. The band they form is 3.03 times as wide as it is tall on
  a stage 2.15 times, and nothing repacks it into a block.
- **Fold.** It is one form. Each turn's tidy layout is held still on what the
  step did not rewrite, so its drawings reach further left at some turns and
  further right at others than any single turn does: 785 units across its
  life, where no turn is wider than 707.

Where one unit is taller or wider than everything else together, it sets the
stage and the ratio is 1.000, as it was for the packer.

The old packer's ratios are not measured on these runs. It fitted each box to
its own room at a zoom of its own, so its stage has no single union in the
units forms are placed in to measure against.

The property in `test/packing.test.ts` draws on the old bound-generator's
inputs. Units have sides of 0 to 600, and rooms are 0.35 to 3 times the square
root of the largest turn's padded area on each side. Here they are spread over
four turns, with pads, and gaps of 0, 10 and 26. It grades the placements
`place` makes with a room and without, and a random placement wherever the
model accepts it. Over its 400 models that is 1,162 placements, 362 of them
random. All three terms set the bound somewhere (area 105 times, width 496,
height 561), 178 placements came within 5% of it, and none went below it by
more than rounding. The two mutants the old record names each fail it: the
widest-unit term against the room's width, and the tallest-unit term against
its height. They are now tests of their own, not edits made to a build.
