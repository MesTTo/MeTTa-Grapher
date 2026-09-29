# A recorded value rises while its call morphs away

The request names the returned value as the fixed end of the motion: its nodes
and children keep their size, move up over the call, and the obsolete call and
its other parts morph into the value's settled geometry. The record holds the
goal as `value-rises-call-morphs` and the approach as `value-leads-morph`.

The first report pointed at drawings 588–596 of the catalog's lambda example.
Step 22 spans drawings 588–616. It replaces `maplist` with `(2 3 4)`, after the
recorded inner calls computed 2, 3 and 4. The input `(1 2 3)` is consumed. Its
keys don't become the answer's keys, and the step records no promoted path.
The shrinking input outline comes from `absorb`, not the bow computed by `arc`.
Its glyph scale stays 1.070362598 while its outline narrows from 36.734844 to
24.911811 units over drawings 588–596.
[measured 2026-09-29T21:49:20+10:00:
`ai-tmp/ai-user-fix/labels-connectors/before-value-geometry.json` in the main
checkout, produced by this worktree's `ai-tmp/ai-value-probe.mjs`].

The user's 21:52 ruling was: “unless ctually it is the case that 1 2 3 changes
then fine”. It does change. `preserve-computed-maplist` addresses
`computed-list-has-no-promotion` with that reason tagged as the user's ruling.
The maplist transition therefore keeps its existing computation and identity
rules. A consumed input never hands off merely because it resembles an answer.

The replacement rule applies to a recorded whole carry from strictly inside a
redex into that redex's place, where the value retains its drawing identity.
`promotionsOf` reads `stepCarries` and the step's redex positions; each lane
checks the surviving identity before applying the motion. Cross-cell equation
bodies and copies with new identities remain their recorded operations.

The graph had a second size change at the settled endpoints. In
`!(let $x 7 (values $x 8 9))`, the retained 7 was 53.76 units wide before its
promotion and 48 afterwards, at scale 2 in both frames. The binding's width
reservation ended when the enclosing `let` disappeared. Freezing the sampled
scale alone would have left a jump at the next step.
[measured 2026-09-29T21:59:21+10:00:
`ai-tmp/ai-promotion-endpoints.jsonl` in this worktree].

Width reservations now join across the recorded value paths before layout.
Each connected component reserves its largest unscaled width. Existing
binding reservations remain in force, and the retained value has the same
size at both endpoints. Reserving every occurrence of a key forever was
rejected: a computed expression can retain its root while changing its shape,
as maplist does. The extra equality comes only from the recorded whole carry.

Recorded values use the full transition clock and paint above their obsolete
redex. Their source outline and glyph scale stay fixed while their positions
rise. Retiring nodes retain their old keys, morph toward the settled value
root, and fade over that same step. There is no invented correspondence
between a discarded child and one of the returned value's children.
The enclosing box follows that shared motion and contains the whole value;
it weights retiring ink by opacity. The old assertion that a let promotion's
box must wait for every discarded node to disappear belongs to the previous
sequential motion. The updated rearrangement check preserves that wait for
ordinary removals and checks containment during a recorded promotion.

The block lane reuses the own-size carry introduced in `21f65e6`, including
its single similarity transform and atomic paint group. Its obsolete ink
converges on the recorded result's settled room, keeping the old identities
until it disappears. Retained value ink stays above that motion.
When a leaf keeps its call's container for the rewrite step, that container
also has one contour through the morph. Different row counts must not create
two crossfading placements of its identity.

The merged carry also changes two older test premises. Landing is centred at
the largest uniform fit, so it need not reach all four hole edges. Container
order applies within a cell; different cells paint as whole groups. The
integration checks now measure that fit and test replacement ordering with
distinct identities in one cell, plus a property over independent cell groups.

A call with several rows can have more contour segments than its value.
Snapping to the destination when counts differ cannot draw a continuous
morph. The native closed M/L/C/Z contours use curve subdivision before
coordinate interpolation, following
[d3-interpolate-path's curve splitting](https://github.com/pbeshai/d3-interpolate-path/blob/293005eccefffaeff7b132a7c49ebd6f5e187c0f/src/split.js)
and [segment extension](https://github.com/pbeshai/d3-interpolate-path/blob/293005eccefffaeff7b132a7c49ebd6f5e187c0f/src/interpolatePath.js).
Subdivision preserves each curve. The two native generators wind clockwise;
aligning their top-left seams avoids rotating one contour into the other.
An unsupported contour fails explicitly. This transfer would not cover an
arbitrary imported SVG with several subpaths, which the block renderer doesn't
produce. It adds no package dependency.

The catalog witnesses are factorial step 6, drawings 173, 181 and 189;
let-star step 7, drawings 251, 259 and 267; and stdlib-atomops step 4, drawings
90, 98 and 106. Their before/after pictures in both lanes live under the main
checkout's `ai-tmp/ai-user-fix/labels-connectors/`, named
`{before,after}-promotion-<example>-<lane>-<drawing>.png`, beside the production
SVGs and measured identities. `test/promotions.test.ts` checks endpoint and
intermediate dimensions, foreground order, identity uniqueness and reverse
seeking over generated programs, then the same property over these recordings.
It also holds the computed-maplist exclusion and compacted payload references.
`test/morph-path.test.ts` compares rendered contours near both endpoints.
The recorded superpose separates branch birth from subtree selection. Its
later selection frame can promote values in several cells at once; the same
dimension, layer and identity property passes for both direct and collected
superpose programs.

The requested verification is focused tests and Chrome pictures. The user's
integrated gate supplies the full-suite verdict; this change runs no additional
full gate. Exact commands, snapshots, counts and artifact-tree hashes belong
to the `value-leads-morph` record and the verification report.
