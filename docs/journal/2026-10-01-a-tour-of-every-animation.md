# A tour of every animation

Asked for: "choose one metta file program, like you write one actually.. that
essentially covers every form of animation possible. like it shows the
superpose.. it shows the matches, it shows like.. yeah".
[examples/tour.metta](../../examples/tour.metta) is that program, and the
Examples workspace now opens on it. `test/tour.test.ts` fails when it stops
showing a kind of animation, and the kinds are read from the drawing's own
definitions, so a kind added later fails the test until the tour shows it.

## The universe

A lane draws a step from the two settled frames around it and nothing else,
so what a frame records and what the lanes draw from it are the kinds. Four
definitions in the source name them, and `test/tour-kinds.ts` holds one table
per definition:

| Definition | Members | How a table is held to it |
|---|---|---|
| `FrameKind`, src/reduce-model.ts | 11 kinds of step | typed `Record<FrameKind, ...>` |
| `ReductionFrame`, src/reduce-model.ts | 21 fields | typed `Record<keyof ReductionFrame, ...>`, and equal at run time to the fields `frame()` fills |
| `BagKind`, src/bag-drawing.ts | taken, near, refused, born, query | typed `Record<BagKind, ...>`, and equal to the keys of `BAG_COLORS` |
| `REGION_STYLES`, src/color.ts | space, state, rule, parallel | equal at run time to its keys, since it is a record of strings |

A member added to a union fails to compile until its table has a row, which
is how the legend's `MEANING` holds every role. A row says how the tour shows
the kind, or why no program can.

Most fields are drawn by one derivation both lanes call, and where that
derivation draws more than one thing, each is a kind of its own:

- `frontier`: a stored atom arriving, carried from the call that stores it,
  and a stored atom leaving its space (`stepCarries`).
- `matches`: a stored equation's copy lifting off into the rule's box
  (`bagFrame`'s `fired`), the call's values hopping into the rule's holes, a
  value filling its variable's other holes after binding the first, a rest
  pattern's run hopping as one value, and a value written after a gap
  landing where the filled instance holds it (`bindingGroups` and the routes
  built from it).
- `locals`: a binder filling its own form's holes, and a fill crossing into a
  lambda, which captures the value (`lambdaAround`).
- `redexes`: an answer computed at the redex (`rewrittenRedexes`), and a
  value rising out of the redex into its place (`promotionsOf`).
- `fetched`: several stored atoms' copies landing at once in alternatives of
  their own, and a state's value copied onto its read (`fetchGroups`).
- `writes`: a new state's first value carried into its new box, and a later
  value carried over the one the box holds, which it replaces, as the record's
  `state-as-cell` design draws them.
- The rule box's ρ counts a firing at the same call after the first
  (`firings`, `ruleLabel`).

The others, `collected`, `spaces`, `moves`, `held`, `lit`, `tried`, `verdicts`,
`born` and `aliases`, are one kind each. 43 kinds in all.

Some rows are not kinds. A parallel frame and the hyperpose box it opens have
no producer: `b68b366` deleted `src/reduce-trace.ts`, the only code that made
one, and `hyperpose`, whose branches it drew, needs the concurrency this build
lacks (record `hyperpose-scope`). Both rows are named exclusions and fail as
stale if the tour ever records a parallel frame or `examples/omissions.json`
stops omitting `hyperpose`. Six fields describe the frame rather than a
motion: `kind` has its own table, `label` is a caption neither lane draws,
`focus` and `slots` are what every drawing is made of, a program's frames
carry no `names` (the test fails if one does), and `turns` dims a waiting call
in the graph lane only (`receded` in src/stage.ts). An `Error` atom has no
drawing of its own in either lane, and the recorded run's `ObservationKind`
is event provenance that the frames group before either lane sees it, so
neither is a dimension.

## The program

Choosing the forms is a set cover over those kinds, the catalog's own
reduction applied to animations rather than operations. Each form earns its
steps: `ai-tmp/ai-tour-coverage.mjs` removes each `!` form in turn and runs
the test's own check, and every removal loses at least one kind.

| Form | Kinds the tour loses without it |
|---|---|
| `!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))` | the prune step |
| `!(add-atom &self (edge e e blue))` | a stored atom arriving |
| `!(collapse (let $c (superpose (red blue green)) (match &self (edge $x $x $c) $x)))` | the branch, join-wait, join-pass and prune steps; alternatives born together; every candidate judged at once; the taken, near, refused and numbered-query marks; several copies landing in alternatives of their own |
| `!(remove-atom &self (edge b c red))` | a stored atom leaving |
| `!(pal (l e v e l))` | the rule steps and the rule box; a stored equation's copy lifting off; hops, fills, a run and a gap; the ρ count |
| `!(let $k 10 ((\|-> ($x) (+ $x $k)) 5))` | a capture |
| `!(case (some 7) ((none 0) ((some $x) (+ $x 1))))` | a probe |
| `!(bind! &counter (new-state 0))` | a box taking its token's name; a value written over another, since `change-state!` of an unbound `&counter` makes a new state |
| `!(change-state! &counter 5)` | a value written over the one it replaces |
| `!(get-state &counter)` | a state's value read |

The tour settles through 73 frames, which the workspace draws in 2,141
drawings a lane. The first draft took 96. Wrapping the forked match in
`collapse` gives the join steps without a second match, since a match inside a
collapse still forks and judges its candidates. The green branch, which finds
no loop, is pruned in four frames, where a recursion down to `(empty)` drew
nine for its pruned walk. `change-state!` was dropped once, when the table
counted every write as one kind, and put back when the record's state design
showed a replacing write drawn apart from a first one. The palindrome has five
letters so its first run is three siblings travelling together; three letters
would make it one.

## Drawing the pruned branch, and the native check

A pruned branch is drawn only for a program that runs
`!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))`.
`tools/check-examples.mjs` refused such a program: native `MeTTa.load` answers
the write with `True`, and the walk performs a configuration write where the
program wrote it and never draws or numbers it (record
`walk-performs-configuration`), so the drawn answers had one fewer. The
comparison was between unlike things. It now runs the program exactly as
written and leaves out only the answer groups of forms `isConfiguration`
calls configuration writes, through `programAnswerGroups` beside it in
`src/serialize.ts`, the one definition the walk also reads. `load` answers one
group per `!` form in source order, and groups that do not number the marked
forms are refused. `test/catalog-record.ts` records its native fixtures the
same way. A property in `test/corpus.test.ts` generates programs mixing calls
with marked and inert writes, 25 runs, and holds the native answers left equal
to `programReduction`'s; with the filter removed it fails on one marked write
and one call. No shipped example wrote its configuration before, so no
recorded answer changed.

## The test

`test/tour-kinds.ts` asks both lanes one set of questions through a `Lane`
with two implementations, one over the graph frames `runOf` builds and one
over the plan `blocksOf` builds, so a kind is one predicate evaluated twice.
A kind is shown where one step records it and both lanes draw it on that
step; the test names each kind no step shows, with the steps that record it
and the lane that does not draw it. `test/tour.test.ts` also holds the tour's
answers to the native ones less its configuration write's, and holds the tour
first in the opening set.

Three mutations were run and reverted. With its `case` line removed, the test
failed naming `ReductionFrame.tried`. With the block plan's lit places
emptied, it failed naming the steps that light something and the block lane.
With `FrameKind` given a new member, the build stopped with one error, at the
`FrameKind` table in `test/tour-kinds.ts`.

## What the tour showed

Looking at its drawings found two defects at the palindrome's first firing,
the first program in the catalog to write a gap in the middle of an
expression. In the block lane the gap's `$_1` pill stays drawn beside the run
that lands in it, from step 30's drawing 877 until the head materializes in
step 31. In the graph lane the run's siblings are laid on the substitute
frame's three children, so its two `e`s are drawn under the two `l`s at
drawings 877 to 902. Both are recorded as issues, `tour-gap-hole-peeks` and
`tour-middle-gap-run-overlaps`; neither is fixed here.

## Held by

`test/tour.test.ts`, 4 tests, and the `test/corpus.test.ts` property.
The record holds the work under `tour-every-animation`: `tour-universe`,
`tour-program`, `tour-test`, `tour-catalog` and `native-less-configuration`.
