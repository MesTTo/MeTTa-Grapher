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

1. **Engine parity over the corpus.** 241 programs traced under both engines,
   one process per program, event streams compared. In progress.
2. **Scaffold.** `package.json`, `tsconfig`, `node --test` with native type
   stripping, `fast-check` for the property tests hypothesis covers today.
3. **The pure layers**, which need no engine: `shapes`, `color`, `align`,
   `layout`, `model`, `vpsc`. ~2,100 lines.
4. **The drawing model**: `graph`, `substitution`, `frames`, `motion`, `field`,
   `blocks`. ~6,300 lines, and where most of the animation behaviour lives.
5. **The engine-facing layers**: `reduction`, `analysis`. ~3,350 lines.
6. **The orchestrator**: `anim`, minus the 1,288 lines of JavaScript it holds,
   which become real modules rather than strings.
7. **Rendering**: SVG, then GIF through `@resvg/resvg-js` and `gifenc`. resvg
   rather than sharp, because the Python oracle rasterizes with resvg and a
   different rasterizer would put pixel differences in the way of real ones.
8. **The application**: `server`, `editor`, `gallery`, `corpus`, the CLI. The
   editor no longer needs a Python server to run the engine, because swipl-wasm
   runs in the browser.
9. **Delete the Python** once the payload matches across the corpus.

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
