# Open reports

Everything below came in while the previous batch was being fixed. The seven
from earlier are done and committed; these are what is left.

| # | Report | Reading | Status |
|---|--------|---------|--------|
| A | A binding token whose value is a compound term is drawn as a text pill `(S Z)` and then becomes a subgraph on arrival (#54 -> #55) | The thing that travels should BE the thing that arrives: the token should be that subgraph, drawn small, moving as one | open |
| B | A rule's body leaves its box and crosses the picture with a stretched edge back to the `≡` (#57 -> #58) | A body being instantiated should read as replacing the call, not as a node flying out of its own region | open |
| C | The same shape again on a types-dependent program (#59) | Likely the same root cause as B | open |
| D | `mutex`/`transaction`: the graph is crammed into the top-left at tiny scale, the answer belt is out of proportion, `((cnt 47))` floats free, and a label overlaps the nodes (#60) | One form placed far away forces the whole stage to shrink; the belt does not scale with it | open |
| E | Inactive atoms in the atomspace overlap each other | Overlapping is allowed, but only the LINES may cross -- a node body must never be drawn over another node body | open |
| F | Hovering an atom should show what state it is in | A new affordance, not a defect | open |

## Notes

- `pettagrapher/vpsc.py` is already Dwyer's Fast Node Overlap Removal, used by
  `field.beside`. E is what it is for.
- B and C should be diagnosed together before either is changed.
- D is a scale question: the stage is fitted to everything on it, so one distant
  box shrinks the rest. `field.py` decides that.

## Done and committed today

Seven reported defects, plus two algorithms that were naive:

- a consumed node travels into the point where it was consumed (45% of 10,881)
- bindings propagate one behind another rather than on one beat
- blocks keep one identity across a rewrite (696 primitives no longer cross-fade)
- a slot keeps the container the term in it had
- a block being read lights up instead of wearing a copy of itself
- a form is held where it was when the rewrite did not move it (2,928 -> 842)
- a trace weighs half what it did (346.55MB -> 163.21MB on peano)
- what is leaving goes in the first 45% of a step, in both lanes
- aligning two frames: quadratic -> linear (1,600 nodes 0.460s -> 0.001s)
- pairing nodes: cubic -> ranked once (400 nodes 6.055s -> 0.060s)
- the pymetta floor was 0.7.0 where the code needs 0.7.2

440 tests pass, up from 426.
