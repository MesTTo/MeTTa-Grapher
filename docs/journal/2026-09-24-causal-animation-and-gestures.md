# Causal animation and interrupted gestures

Recursive calls exposed two independent rendering errors. A route's visual
stagger allowed a copy to leave the rule head before its incoming value arrived.
Separately, block identity alignment paired a disappearing rule body with the
whole caller, even when the rewrite replaced a nested call. For
`(* 3 (fact 2))`, children of the `if` body acquired unrelated identities and
crossfaded through the outer multiplication.

The binding schedule now follows route dependencies. A route starts after its
predecessor finishes; independent roots retain the configured stagger. Kahn's
traversal costs O(routes + dependency edges) time and space and refuses cycles.
Copies remain hidden while waiting. The TypeScript renderer, Python renderer
and Python's embedded browser script implement the same rule.

Block alignment first preserves the caller, then pairs the disappearing body
with the recorded replacement path when their trees agree exactly. The body
retains its primitives; the equation wrapper fades and enclosing containers
interpolate to their expanded size. Replacing the whole cell was rejected because
the nested factorial counterexample disproves that identity mapping.

One tagged pointer gesture owns movement. Handles use current interpolated
geometry, including unfinished bindings and rewrites. Grabbing pauses playback
and automatic placement without changing the cursor. Cells move in both views;
node clicks retain editing behavior. The source revision invalidates obsolete
grabs, and transfers prepare both runs before publishing either source. A failed
publication restores both snapshots. Cross-program calls append after existing
setup; insertion at offset zero was rejected when a destination equation had
not loaded before the transferred call.

| Action during movement | Result |
|---|---|
| Another pointer, transport or camera control | The captured gesture retains ownership |
| Escape, pointer cancellation, capture loss or window blur | Restore the pre-grab placement |
| Hide the held program | Cancel, then hide |
| Edit its source or remove it | The obsolete gesture cannot publish |
| Drop into a space | Rewrite source and rerun the original call in that context |
| Drop outside spaces | Store an inactive source comment |
| Destination cannot run the call | Restore geometry and retain both sources |
| Grab during automatic drop settling | Hold the current placement exactly |

The source call policy preserves the existing execution contract. A partial
evaluation is visual history, not a new source program. Space positions persist;
rerunning an affected program starts its trace and recomputes graph placement.

Strict obligations are pointer identity, revision equality and the dependency
ordering construction. Browser capture, transforms and identity correspondence
are defeasible obligations: exact SVG comparisons and generated dependency
trees exercise their counterexamples. The continuity tests cover shuffled trees,
both token styles, cyclic refusal and nested promotion depths zero through six.
The Chrome interaction suite covers both views, zoom, same- and cross-program
drops, inactive restoration and interruption. Python parity varies independent
and dependent bindings, source phases and token styles independently.
The new Python/player parity cases first reproduced four failures in the
embedded browser scheduler; all eight combinations pass after its repair.
The final batteries passed 629 Node tests, 452 Python tests, all 773 frozen
browser drawings, all 15 opening programs and both Chrome interaction suites.
Replaying the Python reference changed no committed expectation afterward.
The duplication scan covers 6,596 lines in the four changed renderer/workspace
files. It reports one existing ten-line glyph-construction clone, with different
hole and ordinary-text policies. Extracting that literal would add indirection
without centralizing the changed identity or gesture rules, so it remains.

`tools/refresh-rendering-reference.py` replays frozen input captures through
Python. Expected drawings change for the corrected motion; engine traces and
pacing remain fixed. The private GitHub link uses Octicons geometry pinned in
`src/workspace/icons.ts`; its license is in `THIRD-PARTY-NOTICES.md`.

Rebuild with `npm run workspace`, then serve `build/browser`. Existing `.metta`
files and aside comments need no migration. Reverting this change and rebuilding
restores the earlier interaction and rendering policy without changing source
files. Agenticmind approaches: causal-bindings, retain-promoted-body,
gesture-ownership.
