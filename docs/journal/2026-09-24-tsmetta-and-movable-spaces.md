# TSMeTTa and movable spaces

The application uses `tsmetta@0.0.1-alpha.1` in Node and Chrome. npm supplies
the runtime; `referenceKernel` independently names the v0.8.0 Python oracle
and corpus. This replaces the handoff's local tarball and `mettaKernel` rule.
`npm ci` followed by `npm run workspace` builds the migrated application.
`npm run pin-reference` provisions the oracle required by the corpus tests.

The package API and examples were checked against
[TSMeTTa ac05c48](https://github.com/MesTTo/TSMeTTa/tree/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a).
Its streaming example is embedded directly from the installed package. The
other added examples express the README's grandparent query in MeTTa and use
the gallery's `dbl` and `quad` equations. All fifteen opening programs reduce
through one browser engine.

The migration needed more than import renaming. Traces now contain explicit
`fail` events. An unfinished call in a truncated trace cannot establish
failure, so pruning uses those events. The matcher imports the named
`minimal_metta_lib` package rather than guessing its backing file or repeating
its declaration. The package catalog is infrastructure, excluded from the
program's field while still included in isolation snapshots. The richer
assertion diagnostic is retained and checked separately in
`test/fixtures/tsmetta-refusals.json`.

Space ownership comes from `programRegions`, never screen containment. A space
handle translates its region, nested regions, nodes, block primitives and
binding endpoints. Its neighbours and camera remain fixed. Dedicated handles
follow the interaction separation in
[xyflow's DragHandle example](https://github.com/xyflow/xyflow/blob/159995fe7af20daedd80492193023995036fa346/examples/react/src/examples/DragHandle/index.tsx).
Containment is used only to choose the destination under a released pointer.

The requested placement policy supersedes the handoff's release policy:
both carried forms and pulled nodes remain where released. Space translation,
cell translation and node deformation are independent overlays over the
computed run. Play holds the reduction cursor while easing cell and node
offsets to zero over the configured morph duration. Pause holds that return;
another Play resumes from the displayed positions. Space offsets remain fixed.
The existing force mesh still supplies motion while a node is held.

Transfers change source. Stored atoms become destination `add-atom` calls;
executable graphs use `evalc` with the destination context. Moving an executable
graph as stored data was rejected by the user. The source locator follows the
engine's verbatim parsed forms, with the inter-form trivia rule from
[the Python source reader](https://github.com/MesTTo/MeTTa-Kernel/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/extensions/python/metta/_source_forms.py).
It refuses a reader/source disagreement. Duplicate facts are addressed by
occurrence. A computed write has no static form to remove; its removal is
inserted after the call that produced it. Both affected reductions are prepared
before either source is published. Named-space effects are restored around
each reduction, and temporary program spaces are released.

The user revised the containment rule to allow graphs on the open canvas.
Those fragments are excluded from execution and serialized as
`; @pettagrapher-aside` JSON comments. Save source and import preserve them.
Dropping a fragment into a space reactivates it. A document with no `!` calls
draws its stored atoms and executes nothing; removing its last call must not
turn the remaining facts into implicit queries.

Verification ran in `ai-battery-1` at snapshot
`22854e8769b724693c3bef8e160e4345756239fa`:

| Command | Observed result |
|---|---|
| `npm test` | 622 passed, zero failed or skipped; includes generated placement and serialization cases |
| `node tools/bundle-workspace.mjs` | Workspace and packaged runtime built |
| `node tools/workspace-page.mjs --check` | One engine rendered 15/15 programs; real pointer transfers, handles, cancellation, inactive save/restore, persistent positions, continuous return and Pause/resume passed |
| `node tools/browser-page.mjs --check` | 773/773 drawings equal the frozen Python output byte for byte |
| `jscpd --reporters ai --noTips src/workspace src/space-placement.ts` | Zero clones |

`npm run pin-reference` separately verified release commit
`749f5864a9cd84863fb177e0c1e985b14ab3772e`. The baseline at `9eb98a9` had
604/606 tests pass with two trace-related failures; it selected an external
runtime, so that run was not a controlled comparison of two pinned releases.
One added transfer test initially named an equation `read`, which collides
with a protected Prolog predicate. Renaming that fixture to `value-from-store`
made the intended destination-context check executable.

The old virtual-time browser checker stalled after migration while the actual
page rendered. The replacement drives Chrome with `playwright-core`, waits for
rendered cards and counts WebAssembly instances, then tests the interactions.
It uses an installed Chrome and adds no browser download. Browser-only Prolog
helper limitations remain documented in `src/host.browser.ts`.

The historical live 241-program Python sweep was not rerun against TSMeTTa;
its old counts are not evidence for this release. The handoff's field-mutation
coverage audit, block substitution fades, measured-box shelf packing and worker
execution are separate outstanding work, unchanged by this migration.
