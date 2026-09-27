# Open items

What is left, why it is left, and the measurement behind each one. Written so
none of it depends on remembering this session.

## Deferred by you

### The Blocks-mode transition: done

You said the block morph was worse than the old version and that it was for
later; later came. The specific loss was the crossfade. The overhaul made the
two sides take turns -- content leaving in the first quarter, arriving in the
last -- and forbade any overlap, which is what a crossfade is: `BlockMotion`
refused `content_exit_end` above `content_enter_start`. The middle half of every
transition therefore had the old content gone, the new content not yet there,
and only the outer container drawn.

The windows now span the whole transition and are allowed to overlap, so the
sides cross. Topology still swaps at the midpoint, because `_topology_handoff`
never reaches the new shape if its window has no end.

The rest of the overhaul is untouched: one axis at a time, the parent-relative
expansion, the distance-weighted fade curve, and the function-head glide. If any
of those is also unwanted, they are `axis_order`, `axis_split`, `fade_distance`
and `fade_power`, and the old staged behaviour is still reachable by setting
`content_exit_end` to 0.25 and `content_enter_start` to 0.75.

## Found and not yet done

### Done: the answer belt no longer takes half the canvas

Measured on the 800x440 stage before the fix, the belt grew without limit:

| lanes | belt + margins | share of the stage |
| --- | --- | --- |
| 1 | 68 | 15.5% |
| 2 | 98 | 22.3% |
| 3 | 128 | 29.1% |
| 4 | 158 | 35.9% |
| 6 | 218 | 49.5% |

One lane, which is every sequential program, costs 15.5%, so the belt was not
what was eating the canvas; a six-way `hyperpose` taking half of it was.
`TRAY_BUDGET` now caps it at 36% of the stage, and the lanes squeeze together
down to `TRAY_LANE_MIN` while they still hold 12-point text before any lane is
dropped with a "+N lanes" note.

### 51 of 238 corpus programs refuse at head 0

The full sweep renders 187 of 238 when asked for each program's first head.
Nearly every refusal is semantic rather than a layout failure: the first `!`
line of those programs is something that does not reduce, such as a bare string
literal in `ch03/02-string.metta`, a `)` in a comment-parsing example, or a call
whose answer is the call. `ai-tmp/sweep-result.json` lists all of them with
their reasons.

Worth walking that list to separate "this program has no reducible first head",
which is fine, from anything that is actually a defect here. Three that look
like real analysis limits rather than program shape:

- `ch06-many-answers/04-supercollapse.metta`: exceeds `max_steps=64`.
- `ch06-many-answers/07-tests.metta`: "PeTTa trace exit event 7 has no matching
  open call", which is the trace reader refusing a shape it does not expect.
- `ch05/.../07-functionhead2.metta`: an engine refusal about a dispatch-policy
  declaration.

## Verified, for the record

These were the reported symptoms and each is measured fixed through the live
editor rather than by reading the code:

- No duplicated field slots. Was: every fact a program added appeared twice.
- No atoms carried from one program into the next. Was: `ch01/01-hello.metta`
  drawn holding five `(parent ...)` facts from `ch02/04-the-whole-program`.
- One camera scale for a whole run. Was: six changes across twenty-four
  transitions, swinging between 0.236 and 0.567.
- Binding arrows drawn: 12 elements at the substitute frame of
  `ch02/03-a-rule.metta`. Was: none, because the player threw on every handoff.
- 0 sibling overlaps and 0 scale changes across all 187 programs that render.

## Where the evidence lives

- `ai-notes/ai-pymetta-findings.md`: the engine defects and risks, with
  reproductions.
- `ai-tmp/sweep-result.json`: the corpus sweep, per program.
- `ai-tmp/probe_vpsc.py`, `probe_converge.py`: the overlap solver's behaviour.
- `ai-tmp/pack_ab.py`, `pack_cpsat_ab.py`: greedy against force against CP-SAT.
- `ai-tmp/probe_leak.py`, `probe_double.py`: the duplication and the leak.
- `ai-tmp/probe_motion_between.py`: how much moves between turns.

## Fixed this session, with the measurement

### The picture was scaled to room nothing used

The drawing is fitted to the widest and tallest the whole run ever gets, and
three separate things were inflating that without anything using the room.

The call being reduced was sent to the exact middle of its space whether or not
there was room for it, and its neighbours were pushed through the walls to make
way. It now comes as far toward the middle as the room allows and stops there,
which is always possible, because the opening packed a superset of the same
forms inside those same walls.

The walls were only ever reached through overlap removal, so once a form was
outside, nothing brought it back. Staying inside them is now part of what the
solver has to achieve before it stops, and a single rectangle, which skips the
solver entirely, is moved in as well.

A pair landing a fraction under the gap it asked for, which is ordinary
rounding from a packer working in whole units, counted as an overlap. Closing a
0.24-unit shortfall produced an arrangement 64.9 units outside the walls, so
there is now a `SEPARATION_SLACK` of one unit below which the solver is left
alone.

And the opening reserved room only for the forms on screen when it ran, so
every form the program produced later had to push its way in, and that is what
burst the walls in the first place. A box that bursts is now packed a second
time for everything it will ever hold, and whichever of the two draws larger is
kept. Neither rule wins everywhere, so the answer is measured rather than
chosen: packing everything up front spreads the opening to hold forms nobody
can see yet, which costs `ch02/04-the-whole-program.metta` 0.818 against 0.716,
while packing only the first turn costs `ch09/12-types_dependent.metta` 0.793
against 0.534. The second packing runs only for a box that burst, so most
programs pay nothing; `arrange` is 93.5% of the time spent building frames, so
doing it twice unconditionally would have been real cost.

And the room a moving form needs was RESERVED rather than measured: all four
sides were padded by the furthest any one form travelled, which charges a form
that never moves for another form's journey and charges both ends of both axes
for a journey that only goes one way. The overshoot peak is a position and is
now computed and included in what the drawing is fitted to.

Measured on `ch08-data/08-01-atoms-lists-and-folds/04-curry.metta`, which
settled 182 units outside its room: drawn at 0.287, then 0.404 with the walls
held, then 0.431 with the travel measured too. The uncapped comparison over the
same program goes 0.332 to 0.474.

### What it came to, over the corpus

251 programs walked, 196 drew, 183 with a stable A/A control. Of those 183 the
drawn scale changed on 106, every one of them larger and none smaller: median
1.218x, 98 by at least 5%, 48 by at least a quarter, 14 by at least half, and
one program that had been drawn at 0.001 now drawn at 0.016. Total movement over
a run fell 24.1%. Nothing that drew before stopped drawing. 14 programs held a
node wider than the label limit, the widest 922 units against a stage of 800.

Run it again with `ai-tmp/floor_all.py`, which walks the corpus one process per
program and writes `ai-tmp/floor-final.json`. Each program is drawn four times
in that process -- as this session found it, with the label limit, with
everything, and as found again as a control -- so a program whose engine state
leaks between runs is excluded rather than counted.

## Answered

### The horizontal line across the picture

You asked twice what the line was, and I answered wrongly the first time: it is
not a divider, not a space boundary and not the collapse barrier. It is a NODE.
An atom's box is measured from its text with no upper bound, so a long string
becomes a box wider than the stage. The one in
`ch04/.../10-subtract_atom.metta` is an error message of 126 characters, which
is 894 units against a stage of 800; the widest atom in PeTTa's examples is
1301 characters, which is 9119 units.

Two things follow from that, and both are what you were seeing. Drawn at the
scale that has to fit it, the box is about eight pixels tall and hundreds wide,
which reads as a line rather than as text. And because the arrangement is
scaled to fit its widest thing, every other graph in the program is shrunk to
make room for it: that program's arrangement is 1194 wide inside a 782 box.

Fixed by cutting a label to 48 units of text, elided in the middle so a quoted
string keeps both of its quotes. 99% of the corpus's atoms are 22 units or
fewer, so almost nothing is touched, and the full text stays on the node for
the editor to write back out.

## Noticed, not acted on

### The reserved width per character is slightly narrower than the font

Resolved on 2026-09-28: every drawing is set in the bundled Monaspace faces,
whose every glyph advances 0.62 em, and `CHAR_W` is `NODE_FONT * ADVANCE`,
7.44, computed from them (src/layout.ts), with the block lane's cell likewise
(src/blocks.ts `SITE_SETTINGS`). The MeTTaLingo parity below was dropped by the
user on 2026-09-27, and test/typefaces.test.ts holds every bundled glyph to
the advance. The note as it stood:

`CHAR_W` is 7 and node text is drawn at `font-size: 12px` in `ui-monospace`,
whose advance is about 0.6em, so about 7.2. A box is `characters * 7 + 12`, so
the padding left over is `6 - 0.1 * characters` per side: 4.5 units at ten
characters, 1.2 at forty-eight, and nothing at all past about sixty, where the
text would start to run out of its box.

Nothing overflows today, because `MAX_TEXT` is 48 and stops well short of that
point, which is a second reason the limit earns its place. It is left alone
because `CHAR_W = 7` is the ported reference measurement and
`tests/test_graph_parity.py` pins it against MeTTaLingo's `measure.ts`; changing
it would move every node in both renderers and break that parity on purpose.
Worth revisiting only alongside the reference.

### Two ruff versions disagree about this package

`/usr/local/bin/ruff` is 0.15.15 and reports `All checks passed!`. The one in
`.venv-pypetta` is 0.16.1, whose default rule set is wider, and it reports 18
findings: import-block ordering in five files, `__all__` and `__slots__` sort
order, `int()` around values already integral in `field.optimal_pack`,
`zip(x, x[1:])` where `itertools.pairwise` would read better, and one `noqa:
S603` it calls unused because its defaults do not enable flake8-bandit.

None of them is a defect. I read the one with real potential, the implicit
string concatenation at `frames.py:838`, and it is a deliberate multi-line
f-string building one SVG element, not a missing comma.

They are left alone because there is no `[tool.ruff]` section in
`pyproject.toml`, so neither version is the project's gate, and adopting the
newer defaults would rewrite import blocks in five files for a request that had
nothing to do with them. Pinning a version and a rule set in `pyproject.toml`
would settle it either way.

### `jscpd` reports no clones in `pettagrapher`

`jscpd --min-lines 12 --min-tokens 70` finds none. The two that stood here --
the paint-blending tail in `blocks.py` and the curve classes' identical `at`
and `to_json` -- and the two that appeared later -- the substitution transition
duplicated across the two browser scripts, and the eleven-name parameter list
shared by the GIF lanes -- were all resolved rather than left:

*   `blocks.py`'s tail went with the transition rewrite.
*   `ProgressCurve` and `SettleCurve` now share `_SampledCurve`, which holds
    the reading; each keeps its own validation, because a settle law may go
    past 1 and a progress law may not, and they stay separate types so nothing
    that takes one accepts the other.
*   `interpolateSubstitutions` and `fanoutTokens` are ONE text,
    `substitution.SUBSTITUTION_SCRIPT`, emitted into both shipped scripts and
    parameterised on the motion policy and on whether the source token is
    morphed out of its node. The two documents cannot import each other's
    functions, but they can be built from the same text, which is stronger
    than pinning two copies against each other with a test.
*   The three GIF lanes take one `raster.Pacing` record. Adding a policy field
    used to mean editing six places.

### `place_program` and `bounds` now serve only the static page

`stage_program` replaced them for anything that animates. `blocks.block_svg`
still uses both, which is the read-only `term_svg()`/`term_page()` path: one
program, no run, no spaces, nothing to hold still. They are kept for that and
are not a second layout engine, but if the static page ever grows containers
they should go through `stage_program` with a single turn rather than gaining
their own copy of the rules.

### The block transition is byte-identical to the renderer it was ported from

`tests/test_graph_parity.py::test_the_block_transition_matches_the_renderer_it_was_ported_from`
slices `interpolate`, `compatible`, `faded`, `morph`, `lerpD` and `push` out of
`/home/user/Dev/MeTTaScript/packages/grapher/dist/index.js`, runs them under
`node` on a case that exercises all four rules, and compares the result frame
for frame with `blocks.interpolate`. They agree exactly at every sampled
amount. The test skips when that checkout is absent, because it is not a
dependency of this package.

That measurement is what located the real divergence: the transition logic was
never wrong, the CLOCK was. The reference eases `k / perStep` with smootherstep
before interpolating; the browser handed `interpolateBlocks` the raw elapsed
fraction, so one reduction glided in the GIF and slid linearly on screen. Both
lanes now sample the same named curves through one function.

### `test_hyperpose_accumulates_the_public_completion_stream_in_observed_order` is flaky

It failed once in a full-file run with `('1',) != ('0',)` at
`tests/test_reduction.py:446` and passed on the next three runs of the same
file. The test's own docstring says a lane is the order a completion was
OBSERVED in rather than a claim about which branch produced it, so the engine
is free to return the two completions in either order. The assertion pins one
order. Pre-existing; not touched by this work.

### A tall narrow space box packs its calls on top of each other

`ch19/19-01/01-inherited_spaces.metta` draws 5 to 7 overlapping pairs of forms
in every frame of its run, from frame 0 onward. The cause is the division of
the stage between spaces, not the packing inside one: `space:&family-child` is
given `x=9 w=278 h=1470` -- a strip narrower than several of the calls it has
to hold -- while `space:&family-parent` beside it gets `w=1131`. Eleven forms
80 to 150 wide cannot sit in 278, so `optimal_pack` returns its greedy seed and
the forms are stacked through each other.

`ch17/04-thin_forms.metta` (129 pairs) and `ch02/04-the-whole-program.metta`
(1 pair) show the same shape at smaller scale; 28 of the 32 programs sampled
have none [measured 2026-09-02, ai-tmp/sweep_scale.py].

Not caused by drawing the matched equation beside its call: NO overlapping pair
in any of those programs involves an instance cell, and the query frames, which
have no instance at all, overlap exactly as much as the rule frames do. Left as
its own problem, in `field.arrange`'s division of the stage between boxes rather
than in `optimal_pack`.

### The extra instance cell costs stage size, not readability

Over 32 sampled programs the blocks scale never falls below the 1.0 floor
(median 1.0, max 1.83); what absorbs the equation drawn beside its call is the
STAGE, which grows to at most 2.87x nominal [measured 2026-09-02,
ai-tmp/sweep_scale.py]. That is the behaviour `min_scale` and
`max_stage_growth` are for: the drawing is a window onto something larger
rather than type shrunk to fit.

### A long corpus sweep needs its own timeout and its own output path

Two lessons from this session's sweeps, both of which cost a run:

*   Two sweeps writing `ai-tmp/check-per-program.json` at once left a file
    neither of them had finished. Give every sweep a distinct output path, and
    check `ps` for a sibling before starting another.
*   Refusal counts are not comparable across runs with different timeouts: the
    same corpus reported 27 refused at a 180s cap and 75 at 90s. Most of the
    difference is `15-roman` and its neighbours, which exceed even 120s. Record
    the cap alongside the count.

A probe that does `r.stdout.strip().splitlines()[-1]` also turns "the child
printed nothing" into `list index out of range`, which reads like a harness bug
rather than the engine dying. Print the empty case explicitly.

### `new-space` leaves one space per evidence channel

`!(bind! &kb (new-space))` followed by `!(add-atom &kb (fact 1))` ends with
`&kb`, `&metta-space-2`, `&metta-space-3` and `&metta-space-4` all registered,
and `(fact 1)` in two of them. They are NOT aliases: writing `(probe 9)`
through `&kb` does not appear in `&metta-space-4`
[measured 2026-09-02, ai-tmp/probe_alias.py].

The cause is that `reduction_trace` evaluates the query through three channels
-- `Space.eval`, `Space.trace` and `Space.derivation` -- and `new-space` is not
idempotent, so each evaluation makes another space. `program_reduction`'s
`if stored() == held: ran(form)` guard stops the call being applied twice on
top of the analysis, but cannot undo what the analysis's own repeated
evaluation created.

Not caused by drawing a program in its own space rather than in a copy: the
engine made these either way. It needs the analysis to be genuinely
speculative, which `ai-notes/ai-pymetta-findings.md` records as an engine hole.
Until then a program that binds its own spaces draws empty boxes it never asked
for and its facts twice.
