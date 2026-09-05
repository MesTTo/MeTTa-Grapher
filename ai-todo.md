# Rewriting pettagrapher onto metta-node

The goal is one language and one renderer. Today the project is ~20,700 lines of
Python plus ~3,900 lines of JavaScript living inside Python string literals, and
the two draw the same frames twice; the parity tests exist only to hold the two
copies together. In TypeScript there is one drawing of each thing, the engine is
`metta-node` over swipl-wasm, and the same code runs in Node and in the browser.

## What the ground looks like

Measured 2026-09-05 unless noted.

- `metta-node` is at `/home/user/Dev/PyPeTTa1/PeTTa/extensions/node`, builds, and
  boots. Its `MeTTa` class already carries everything this project asks the
  engine for: `trace`, `derivation`, `evalStatus`, `runStatus`, `forms`,
  `spaces`, `limits`, `speculate`, `solve`, `world`, `match`, `eval`, `run`.
- Its trace events are `{depth, kind: "call" | "exit", term, answer}`, the same
  Byrd-box shape `reduction.py` already consumes.
- On `(= (fact $n) ...)` with `!(fact 3)` both engines emit the SAME eight
  events, same depths, same terms, same answers.
- `metta-node` has no `effect_plan` and no `space_names`. `spaces()` covers the
  second. The first is used once, and what it is for has to be re-established.
- MeTTaScript's `packages/grapher` is this project's ancestor: 6,076 lines of
  TypeScript, and `raster.py`'s own header cites it. It is the structural base
  for every module that existed before the port to Python, and it binds to
  `@mettascript/hyperon`, which is the binding that has to be replaced.

## Order of work

Each layer is pure over the one below it, so each can be finished and proven
against the Python before the next one starts. The oracle throughout is the
payload: for a given program, the TypeScript pipeline must produce the same
JSON `frames_payload` produces.

1. ~~**Engine parity over the corpus.**~~ Done. 241 programs traced under both,
   one process per program: 219 identical, and the 22 that are not are
   classified in `ai-notes/ai-issues.md`.
2. ~~**Scaffold.**~~ Done. `tsc` then `node --test`, because this Node is not
   built with TypeScript support. `fast-check` is installed for the property
   tests hypothesis covers today, and is not used yet.
3. ~~**The pure layers**~~ Done: `shapes`, `color`, `align`, `layout`, `model`,
   `vpsc`, `canonical`, `motion`. Every one pinned against the Python's own
   answers, kept as fixtures so the oracle survives the Python's removal.
4. ~~**Reading and drawing**~~ Done: `serialize`, `graph`. All 241 corpus
   programs draw byte-identical SVG.
5. ~~**The drawing model**~~ Done: `frames`, `substitution`, `field`, and now
   `blocks`. Where most of the animation behaviour lives. The block lane is
   proven over 13 programs at both palettes and 13 staged runs with no
   differences, and it is the lane `editor.py` holds a second copy of in
   JavaScript string literals.
6. **The engine-facing layers**: `reduction`, `analysis`. `analysis` is done.
   `reduction` agrees with the Python on 187 of the 241 corpus programs, up from
   152; of the 33 that remain, 12 are the oracle refusing a call its own run
   accepts, 17 are host gaps, and 4 are the port's own and need a rollback door
   metta-node does not have. See `ai-notes/ai-issues.md` and
   `ai-tmp/ai-reduction-notes.md`.
7. **The orchestrator**: `anim`, minus the 1,288 lines of JavaScript it holds,
   which become real modules rather than strings. Its REGION layer is done and
   is `src/regions.ts`: `program_regions` and everything it stands on, proven
   over 14 runs, and it composes with `stageProgram` in the test. The ANSWER
   BELT is done too and is `src/tray.ts`, proven over 18 belts, and so is the
   STAGE PASS, `src/stage.ts`, which is identical to the Python at packing
   effort zero over 7 runs and structurally identical at the default effort.
   What is left is `trace_payload`, `compacted`, `_player_payload`,
   `program_reduction`, `frames_in_program`, `frames_payload`, `block_stage`,
   `reduction_payload`, `_reserved_widths`, `_rekey`, `binding_groups`,
   `_propagation_trails`, and the 1,288 lines of browser JavaScript.
8. **Rendering**: GIF through `@resvg/resvg-js` and `gifenc`. resvg rather than
   sharp, because the Python oracle rasterizes with resvg and a different
   rasterizer would put pixel differences in the way of real ones.
9. **The application**: `server`, `editor`, `gallery`, the CLI. `settings`,
   `corpus`, `viewport` and `variables` are done; settings resolves 40 spaces of
   equations identically, refusals included. The
   editor needs a process behind it, and that process is Node rather than
   Python, which is most of the win. It cannot yet run the engine client-side:
   metta-node names the Node build of swipl-wasm directly and has no browser
   entry, though swipl-wasm ships the web build beside it. See
   `ai-notes/ai-issues.md`.
10. **Delete the Python** once the payload matches across the corpus.

## Where the gate stands

`PY=/home/user/Dev/.venv-pypetta/bin/python ./tools/differential.sh` exits 0.
Twenty-two comparison lines, twenty of them at no differences; the two that are
not are both recorded: the analysis channel's head surface (265 heads under
metta-node against 276 under pymetta, all eleven of them host bridges) and the
arrangement's packing distribution (no CP-SAT for JavaScript). The last line
opens the browser bundle as a FILE in Chrome and redraws three real reductions,
745 of 745 drawings as the Python drew them. Four recorded corpus sweeps, and
`# tests 504 # pass 504 # fail 0`.

## Delegated, in flight

Two workers, each owning only its own files, with the shared surfaces --
`src/index.ts`, `tools/differential.sh`, `CHANGELOG.md`, the journal, this file
-- left to whoever integrates, so three tracks can run without a conflict.

`src/graph.ts`'s `traceFrame` and a new `src/graph-frames.ts`: the graph FRAME
BUILDER, which is `anim.reduction_graph_frames` and the width reservation, the
rekeying and the value carrying it stands on.

`src/animation.ts`: the block lane's whole animation path, which is
`anim.block_stage` and `raster._block_animation` with the pacing and the bounds a
rendering falls inside.

Both are compared against the Python the way every landed layer was, and both
report what they would want added to the shared surfaces rather than editing
them.

## Open, found while porting

Every `[source: MeTTaScript ...]` tag in this repository cites commit
`a9a5e7f0c0db3da26af244ba8dcc4762bae8560a` through a `github.com/.../blob/<sha>/`
URL that cannot resolve. The commit exists -- it is the HEAD of
`/home/user/Dev/MeTTaLingo` on the local branch `feat/one-substrate-symbols` --
but no remote branch contains it, so nothing serves that URL. `src/blocks.ts`,
`src/reduction.ts` and `src/reduce-walk.ts` now name the checkout, the commit and
the blob instead. The six Python modules still carry the URL form, and go with
the Python.

## Opportunities not taken yet

Written down because each is something this port COULD do and does not, rather
than something it got wrong. They are ordered by what they would buy.

**The workspace is the editor, and the Python's second renderer is what it
replaces.** `editor.py` holds 2,570 lines of browser JavaScript inside a Python
string, re-implementing the block layout, the frame interpolation and the
substitution motion. `src/workspace/` now does that from the ported modules, in
a browser, with the engine in the page: many programs on one gridded plane, each
with its own transport at two grains, structural editing at a settled state, a
continuation from a pause, and export as a picture, a GIF or a video. What is
left of `editor.py` is its completions, its directive panel and its examples
sidebar, and the decision of whether the served editor page stays at all.

**The old note, kept because it is what the bundler was built for.** `editor.py` holds 2,570 lines of browser JavaScript inside a Python
string, re-implementing the block layout, the frame interpolation and the
substitution motion that `src/blocks.ts`, `src/frames.ts` and
`src/substitution.ts` already are. The bundler that was missing is here:
`npm run bundle` writes `build/browser/pettagrapher.js`, 33 modules and no engine,
and `npm run page` writes a self-contained document that plays a real reduction
over `file://` -- the player's whole job, drawing for drawing as the Python draws
it. What remains is the editor itself -- the page shell, its state, its event
handling and its own `ProgramReader` -- and the two payload entries the player
needs. Nothing else is blocked on it.

**`fast-check` is a dependency and one test file uses it.** Property-based
testing is what would catch the class of defect this port keeps finding by
comparison: a rounding rule, an ordering rule, an escape rule. `test/blocks.test.ts`,
`test/tray.test.ts` and `test/stage.test.ts` each assert their module's stated
properties by hand over the fixture's cases; generated cases would say the same
things over inputs nobody thought of.

**The four corpus sweeps are RECORDED rather than run.** `tools/differential.sh`
prints when each record was written and now refuses a record that says nothing,
but the normal path does not re-derive them, because each takes about ten
minutes. `--sweep` does. What that costs is that a change can pass the gate and
break a corpus claim until someone sweeps.

**The gate needs files that are not in the repository.** `ai-tmp/` is
deliberately ignored, and the `*_py.py` oracles the gate runs live there, so a
clean checkout cannot run `tools/differential.sh`. The gate now says so and
exits. What a clean checkout CAN run is `npm test`, which reads the frozen
fixtures and covers the same ground; that is the design, and it is what will be
left when the Python goes.

**33 of the reduction lane's 241 programs still differ**, in three classes: 12
where the oracle refuses a call its own run accepts, 17 that are host gaps, and 4
that are the port's own and need a rollback door metta-node does not have. The
last four are the only ones this repository can close on its own, and they cannot
be closed here at all.

**metta-node still cannot boot in a browser**, which is the headline promise of
the rewrite and the one thing outside this repository. See `ai-notes/ai-issues.md`.

## What has no answer yet

metta-node cannot boot in a browser. `engine.ts:1122` requires
`swipl-wasm/dist/swipl-node` by name and the package has no `browser` field,
though swipl-wasm ships `swipl-web.js`, `.wasm` and `.data` beside it. That is
one conditional import upstream, and this repository may not make it. The port's
own platform seam is done and nothing above the engine will have to change when
it arrives.

`field.optimal_pack` states the arrangement as a constraint program and lets
OR-Tools CP-SAT search it. There is no CP-SAT for JavaScript, and the LP and MIP
solvers that exist have no `no_overlap_2d`. The greedy placement CP-SAT is
hinted with is a complete answer on its own, so the port has a working
arrangement either way; what is lost is the improvement, worth one program going
from 0.351 to 0.463 of full size. `ai-notes/ai-issues.md` carries the reasoning
and the intended answer, which is a deterministic local search over the greedy
placement.

## Still open from the reports, and true of either language

These are requirements, not port steps. The TypeScript has to satisfy them too.

| Report | Reading | Status |
|--------|---------|--------|
| Inactive atoms overlap each other | Overlapping is allowed, but only the LINES may cross; a node body must never be drawn over another node body | open |
| Only a subset of background atoms should be pushable | An active graph animating can push them; the rest hold their layer | open |
| Diagonal shapes stretch | The ends are meant to keep their shape rather than being scaled along the diagonal | open |
| The diamond arrangement does not feel spacy | Forms are laid out in a diamond that reads as cramped | open |
| Region gaps | 448 to 472 units between small boxes | open |
| The answer belt is sized to the stage | A large stage gets a belt out of proportion to what it holds | open |
| Forms are drawn outside their boxes | A box is clipped to the room it was allocated, so a form that overflows its container is drawn outside the box the drawing says it is in. Recorded 2026-09-04 with the two rejected fixes and the condition for revisiting | open |

Reports closed since the last revision of this file: a compound value travels as
its subgraph (`b68da93`), a body rises into the call it replaces (`bc9288f`),
the camera frames the action when the drawing is too small to read (`1f67fb6`),
an atom says what state it holds on hover (`ec7a825`).

## Issues met along the way

`ai-notes/ai-issues.md`, newest first.
