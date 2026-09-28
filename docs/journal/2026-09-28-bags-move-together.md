# Bags move together

The requested picture makes simultaneity visible: every candidate of a match
reacts in one step, then the taken alternatives fork together and their stored
copies land together. Refused copies no longer travel. A near miss differs
from a refusal because only repeated-variable equality constraints prevented
unification.

The frame records carry the explanation. `ReductionFrame.verdicts` names the
candidate by stored occurrence, its pattern, its verdict and witness paths.
`ReductionFrame.born` names every child of a split, the parent in the previous
frame and the subterm producing the alternatives. `PathState.fork` distinguishes
alternatives even before their terms differ. `fetched` contains taken copies
only; every copy has a numeric landing head.

`combinePaths` refines a partition of paths. Initially every path shares a
head. A class splits when its next terms or explicit fork identities differ;
separate classes never merge. The first path in a class supplies its stable
name. Equal eventual values therefore keep their multiplicity. This is the
same invariant as refinement in automata algorithms, applied forward to a
history of observable choices rather than used to minimise states.

`readMatch` asks TSMeTTa `unify` for each candidate. For a refusal it asks again
after TSMeTTa's `mapTerm` renames every variable occurrence independently on
both sides. Only the engine decides taken, near or refused. Host tree walks
locate the first differing constant or structure, or the repeated-variable
occurrences, without implementing another unifier.

[Hyperon's MatchOp::execute_bindings](https://github.com/trueagi-io/hyperon-experimental/blob/3f76dc460da6961f57f69f6c3e550c59c74ada83/lib/src/metta/runner/stdlib/core.rs#L156-L165)
queries the space for bindings and maps each binding to the template. That
supports a query frontier followed by alternatives. It does not support
applying this picture to first-match `case` rows or sequential `let*` pairs.
The earlier [match investigation](2026-09-28-match-reads-its-space.md) supplies
the stored-copy and structural-overlay design. Its serial refusal animation
is superseded here.

A scene-wide tilt was rejected because it distorts labels and would give the
flat SVG exports another projection to reproduce. Depth belongs to the new
alternatives: a lift and shadow, with a common hatch that clears as they land.
The common hatch and motion express membership in one bag without fading the
terms into the background. Colour is accompanied by marks and motion; reduced
motion retains the marks and removes shaking.

The current analyser can discard duplicate paths before `combinePaths` sees
them (`uniqueAtoms`, `uniquePaths`, first-equal `chooseSuccessor`). The recorded
run replacement owns that mechanism and must supply each alternative's path.
The frame contract preserves every supplied identity and never manufactures
an attribution for an answer whose origin was discarded.

Verification uses generated ground patterns against ground facts, TSMeTTa
cases with repeated variables on either side, and generated split histories
whose children converge to equal values. The final drawing checks cover
verdicts, fork, landing and reduced motion in both lanes, followed by the full
snapshot gate and Chrome page check.

The contract check at 2026-09-28T23:13:51+10:00 passed 170 tests in battery 2
on snapshot `c45c965`: bag paths, match walk, cell identity, graph frames,
stage, regions, placement, step carries and inserted frames. The earlier
focused check's assertion that a verdict frame had no routes was too broad:
the next taken copy already has its source highlight there. The corrected
assertion rejects probe routes specifically. `npm run record` and
`npm run docs:gifs` regenerated the changed match frames and the join and
two-spaces GIFs on contract snapshot `82c884e`.

Both lanes now resolve the records through `bagFrame` and sample one pure
`bagMotion` function. `bagLayers` draws the same outlines, failure witnesses,
checks, broken equality marks and crosses in the scene and the key. Refused
and near candidates shake in place, including their edges and witnesses.
Chrome's reduced-motion preference removes the shaking transform while
retaining the evidence. Dragged graph nodes retain their attached marks.

A stored atom can satisfy one concurrent pattern and fail another. The probe
`(edge a a) (edge b b)` with
`!(let $v (superpose (a b)) (match &self (edge $v $x) $x))`
produces four judgments of two stored atoms in one step. Keeping only one
judgment per cell discarded half of that evidence. Each judgment now keeps
its query number; that number also labels its pattern. A shared outline has
one segment per judgment, and all ink belonging to a candidate shakes with
one sampled transform. The glow uses the same partition so opposite verdicts
cannot blend into amber. Nested SVG viewports clip the segments in both
Chrome and resvg; resvg 2.6.2 ignores normalized `pathLength` when applying
stroke dashes, as a rectangle probe showed. Generated pixel checks preserve
each judgment's colour in exports. This adds drawing metadata, not another
evaluation.

New identities inherit the parent's actual geometry and full opacity before
moving to their places. Carried identities keep their existing interpolation.
Applying parent geometry to every node had incorrectly moved existing
`superpose` children back to their enclosing expression. The continuity
oracle now recognises an opaque birth only when its recorded parent has ink
at the same structural path. Ordinary arrivals still have to fade in.

The expanded catalog exposed a missing case in that oracle: `collapse` can
replace its whole parent with born copies. In minimal-metta, sorting and
deduplication, Prolog predicate registration and stream operations, the old
parent remains visible through those copies. Each first sample retains its
glyph at 0.9995181342320782 strength. The checker supplied each copy with a
synthetic predecessor but also retained the absent parent as an unmatched
departure. It counted the same lineage twice and reported eight false cuts.

`forkPredecessors` now consumes that original occurrence when a visible
recorded copy replaces it. A parent still drawn keeps its own comparison.
The graph and block checks share this accounting, while retaining their
separate node and primitive identities. Ordinary keyed joins likewise consume
each predecessor once, as
[d3-selection's `bindKey`](https://github.com/d3/d3-selection/blob/5b8ae69528513834c97dd84949dce8d4a0babc13/src/selection/data.js)
does; a recorded fork extends that correspondence to several children.
Changing the renderer to retain an extra fading parent would duplicate ink;
giving one arbitrary child its parent's identity would override the frame
builder. Neither addresses the checker fault.

The four complete program bodies from catalog commit `3a542a2` live in
`test/drawing-regressions.ts`, so the regression suite needs no catalog files.
Generated cases retain a parent or retire it into any number of children,
then remove unrelated ink or fade a parent or child as negative controls.
An unrecorded opaque arrival still fails, as does a retired parent with no
observed copy. Each actual graph copy must also start at its parent's position,
outline, visible glyph and opacity. This checker correction changes no renderer
code or reduction contract. At 2026-09-29T02:07:00+10:00, snapshot `a25502d` passed all 43
continuity and bag-drawing tests. In a separate battery, deliberately retaining
every copied parent failed the generated property on `[1,false,0]`; dropping
every copied parent failed on `[1,true,0]`. The cases differ only in whether
the original parent remains visible.

Inspecting the streamops fork exposed a separate camera defect. Its letters
and hatch fit, but seven birth badges were clipped at the left edge. At
drawing 28 the camera began at 36.2955; a badge reached left to 24.3602.
Bare leaves have no backing, and their mark extends beyond the room that
the ordinary block camera framed. `bagLayers` now measures the marks beside
the SVG it emits, including the circle's stroke, shadows, witnesses, numbered
judgments and the glow's filter region. The block stage includes those bounds
with the same lift the renderer applies. Their union frames the fixed run
camera.

Endpoint framing alone failed again at progress 0.3: the interpolated camera
began at 28.3722 and still clipped the badge. The camera's settle curve had
advanced ahead of the marks' progress curve. `sceneOf` now applies the graph
lane's enclosing-camera rule to the actual sampled bounds: retain the existing
zoom and pan wherever they fit, widen and move only as required, and preserve
the stage aspect. The whole-run camera remains fixed. Measuring the one-sided
limits then exposed two discontinuities: a match view jumped 44.7078 units
when the verdict first appeared, and a parallel-match view jumped 21.6660
units at a raised endpoint. The stage now reserves the next event's marks
at their present origins, counting a shared birth parent once, before their
opacity rises. Keeping a fitted region at a raised endpoint removed the second
jump but failed three existing box tests: the drawing no longer matched the
staged box. The trace exposed the cause. At collapse drawing 231 the ink's
top was 59.7125 and the box's top was 39.5925, but the fitter still added the
unraised margin of 31. Measuring the margin from the raised endpoint gives
20.12 and reconstructs the staged top. Endpoint margins now use the same lift
as the renderer, preserving staged boxes and the approach to them.

The camera regression embeds the same complete streamops source used by the
continuity check. It checks both cameras across birth and fade samples. Forty
generated geometry cases check all five mark kinds against resvg's independent
vector bounds and pixels. A small query mark revealed raster antialiasing in
an adjacent pixel, alpha 1 at x=225 beyond the vector edge 224.773. The check
therefore keeps a geometric comparison within SVG's serialization precision
and allows that adjacent raster pixel. The camera checks also cover every
bag example, the view's one-sided limits and equality across adjacent steps.
All 78 camera and space-box tests passed on snapshot `abfda5e` at
2026-09-29T03:13:42+10:00, keeping the existing space-box assertions intact.

The lift moves geometry before travelling bindings sample their endpoints,
so copies land on the raised patterns. Binding dependencies still order a
value's binding before its fills. Root staggering belongs to one destination
cell, so copies travelling into independent alternatives start and land
together. The hatch and shadow share the birth's clock and disappear as the
alternatives settle. SVG definitions are scoped per plate and lane for
workspace cards and side-by-side exports.

Collapse already carries every result into the joined expression in one
step. Its immediate alternatives now record births where they first appear,
and an empty bag opens zero alternatives before yielding `()`. The graph's
first collected value can become the folded head of the joined expression:
it keeps its ink while its outline changes, as its siblings do. A former
leaf-to-expression guard had faded that first value alone. The same `born`
contract applies to the recorded-run replacement. Native-thread `hyperpose`
remains outside this build's capability, under the existing scope ruling;
the renderer consumes birth records without dispatching on operator names.

The drawing suite checks generated verdict counts and transition samples,
independent destination clocks, both lanes' exact parent geometry and
opacity, overlapping queries, landing coordinates, empty and nonempty
collapse, and the absence of fork marks on ordered `case` and `let*` forms.
The live workspace check saves verdict, fork and landing pictures for a
mixed match and `superpose`, in both lanes, and tests Chrome's reduced-motion
style. Generated fixtures retain their individual hashes and timing checks;
the browser corpus test derives its total from its cases instead of keeping
a second literal count that changed whenever a step was added.

The expanded library corpus exposed further drawing invariants. The seeded
`lib_random` source promoted a retained leaf into an expression at drawing
5538. Before the retention correction, the old leaf and new expression had
two placements under one key; clipping was correct for one, while the edge's
key could resolve to the other. The isolated baseline reproduced a border
miss of 0.002807436550985365 units on that drawing and key. The examples
branch reported 0.3450727965142262 units. Removing the leaf/form exclusion
already needed by collapse also removes this duplicate identity. Generated
leaf promotions and the original random-library program now check both
uniqueness and endpoints against the actual drawn polygons.

The `lib_reflect` source held exactly the expected arguments, in agreement
with the graph lane. Its failure concerned the dot rhythm: at scale
0.11459331548542394, independently rounding the dot and gap to two decimals
produced `0.16 0.36`, changing their ratio from 1.4/4.5 to 0.16/0.52.
`heldOutlines` now retains the numeric lengths, so scaling preserves the
rhythm. The original reflection program and generated scales guard the
rendering rule; the evaluator's held-argument records are unchanged.

`match-under` exposed a second identity decision inside graph interpolation.
The frame builder made a new `trusted` node; the renderer paired it with the
old one by spelling, so `h4.2` disappeared and `new1` appeared at full strength
on drawing 1. Interpolation now follows frame identities alone. The obsolete
`rankedPairs` helper and browser export are removed. Generated transitions
check that different identities remain distinct at every distance, within a
cell and across cells; the complete annotated-answer source checks continuity.

At `lib_random` turn 20, the whole `map-atom` rule body and its call-argument
moves both claimed the same descendants. The lanes already let the whole
rule body decide, while the rigid-subtree oracle required both origins.
`stepCarries` now resolves ownership once: a whole carried subtree owns all
its descendants, and the later record wins at one exact destination. A trie
does this in time and space linear in the destination path components.
Partial carries retain their descendants' independent origins. The graph
still resolves folded expression heads locally because several atom paths
can denote one drawn node. No evaluation or reduction record changes.

The rule body also renames `$_0` to `$_2` as it enters the call's variable
scope. Its block glyph formerly lost its old spelling by progress 0.45,
leaving the new spelling only half visible at 0.5. Both spellings now travel
together with complementary opacity. Generated samples hold their combined
strength at one. The original random-library source remains a drawing
regression despite its rational answers excluding it from the browser catalog.

Chrome checks target the program title rather than the centre of a row,
which can hit its transport, and assert the requested drawing cursor.
The final `superpose` frame contains only the answer belt. Reviewing its
saved picture exposed an older problem: requesting a transparent canvas
also set the answer lettering to `fill="none"`. The belt foreground now uses
the existing dark palette independently of the canvas. Generated backgrounds
and Chrome's computed fills check that the answers remain legible.
