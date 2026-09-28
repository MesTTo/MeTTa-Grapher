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
