# A catalog that covers the language

The catalog, opening workspace and README demonstrations now have independent
selections. The chooser groups programs by topic and searches their titles,
explanations and source. Its code previews omit leading provenance comments.
The opening workspace still has eight programs, and the README still exports
eight programs in nine animations. Adding a lesson does not queue its evaluation
at startup.

The coverage obligation comes from TSMeTTa 0.0.1-alpha.2's fresh reflection
space. `MeTTa.catalog` publishes 282 PUBLIC operations and seven INTERNAL names.
PUBLIC includes registered builtins, the prelude and translator forms. INTERNAL
names are implementation details. The optional Library Pack has a separate
import boundary, so importing a module does not silently enlarge this obligation.
The examples nevertheless include Library Pack imports when the corpus uses them.

Fourteen PUBLIC operations need facilities the browser does not provide: eight
Python operations, native concurrency, deadlines, subprocesses, two terminal
input operations and external host extension loading. `examples/omissions.json`
records each reason, and the test checks the runtime's capability census where
it names the missing facility. Filesystem operations are not excluded as a
group. The WebAssembly runtime contains virtual files: `include`, `exists_file`,
`package-prolog`, `setup!` and library path registration can use them. The
command-line lesson asks `argv` for an absent slot, which returns no answer.

The source is the user's 390-program
[MeTTa-Examples corpus at 1e42d9b](https://github.com/MesTTo/MeTTa-Examples/tree/1e42d9bba48d6585368f23ede7d4808a56fe1cce).
The initial whole-program cover included benchmark inputs and fixture-dependent
programs that were poor interactive lessons. A reader-based survey then assembled
4,164 candidate questions with their preceding setup and referenced definitions.
The teaching recipes keep compact excerpts, relevant semantic boundaries and
explicit adaptations. Each recipe identifies zero-based reader forms at the
pinned commit. Test scaffolding is removed where the question itself teaches the
operation; assertion operations retain assertions. Smaller recursive inputs keep
the same computation visible within the animation's semantic-state budget.

The committed generator performs weighted greedy set cover over those recipes.
Its feature sets are expression heads from TSMeTTa's own reader. The fixed
introductions and retained boundary cases contribute coverage first, then each
choice minimises source characters per new operation, with identifier order
breaking ties. This applies the test-corpus reduction idea exemplified by
[AFL's corpus minimizer](https://github.com/google/AFL/blob/61037103ae3722c8060ff7082994836a794f978e/afl-cmin#L347-L368)
to operation occurrences. It does not claim a minimum-cardinality cover.
Comments and string contents cannot claim a feature. Definitions and held
arguments can, so this is coverage of drawn source, not a dynamic call counter.

The result is 87 corpus lessons and eight introductions across 29 topics,
with source witnesses for all 268 required operations. Three native operations, `annotation`,
`explain` and `top`, occur in none of the corpus's expression heads. Explicit
queries added to its weighted-fact example demonstrate them. The recipes state
that adaptation. `top` consumes an unannotated superposed stream whose equal
default annotations preserve emission order; ranking a plain boolean-space
`match` would require an ordered semiring and was rejected by the engine.

`examples:select` regenerates the corpus sources, index entries, pinned provenance
table and copies of LICENSE, NOTICE and ORIGINS.tsv. The static site carries
`examples/` too, so its notice links retain the source and license targets.
No runtime dependency was added. Selection code reads the pinned commit through
Git and does not depend on the clone's current checkout.

The coverage test originally rejected the eight-example catalog with 235 missing
operations. It passes the expanded catalog, and deleting all witnesses for each
required operation makes the guard name that operation. Five hundred generated
overlapping candidate sets exercise the set-cover invariant. Drawing verification
is separate: every source is compared with a fresh native `MeTTa.load`, crosses
`pack`, `structuredClone` and `unpack`, then exports first, middle and last
animation frames in both views. `NaN` and `Infinity` may be
legitimate math answers; the finite-geometry check examines numeric SVG attributes
instead of rejecting those words in visible text.

The survey exposed a structural drawing bug in the original tree: a period in
stored text was mistaken for a node-key separator. `(pi 3.14)` followed by
`!(match &self (pi $x) $x)` reproduced it, as did the documentation imported by
`lib_derived`. Merging `62d6ed8` and `cefc3c3` removed every missing-region error
from the 176-entry survey; 152 entries then drew without diagnostics. Other
engine-valid cases exposed derivation and trace errors. Native probes confirmed
the programs' results. Their complete sources and diagnostics remain in the
generated coverage report, marked as waiting on
the recorded-run implementation rather than replaced with easier positive cases.

The worker audit also found a boundary invisible to drawing directly in Node.
The `lib_random` sampler carries an exact rational, and TSMeTTa's portable wire
has no rational spelling. Its HostValues option would also license live host
references, which the page's codec refuses. The sampler remains attributed in
`examples/blocked/` and is excluded from browser selection. A corpus lesson about
inclusive integer bounds supplies its required `<=` witness. An exclusion test
re-runs the real worker path and fails when the refusal no longer holds.

The excluded source also exposed a mismatch in the corpus-index test: its
scanner was recursive but its expected file count was not, yielding `96 !== 95`.
The expectation now reads nested files and compares exact relative paths,
retaining every head and refusal assertion for shipped and excluded sources.

The native oracle found silent answer differences in `he-assert-native`,
`super` and `migrating-and-counting`. Its fixtures retain the native answers.
Known derivation, trace, closure, room-history and seeded
packing failures were named by program and check in `test/catalog-pending.ts`.
The affected assertions originally ran as TODOs naming their owner and complete source
reproduction. Other assertions in the same program still fail normally, and
pending programs could not count as clean drawing witnesses in the coverage table.
The [recorded-run change](2026-09-29-one-recorded-run.md) removes that pending
table and restores those assertions as ordinary tests.

The clock lesson exposed a different fixture assumption. Two runs of
`current-time` can draw timestamps with different lengths, so their packing
certificates need not match. Alternating the host clock between
`1800000000123` and `1800000000000` milliseconds produced two different
certificates, each identical when its input repeated. The packing recorder and
its test now share `packingAnswer`, which fixes `Date.now` to
`2026-01-01T00:00:00Z` during reduction and restores the prior method in
`finally`. The test verifies repeatability and restoration after both success
and a reader error. No certificate field or lower-bound assertion is relaxed;
the page and live drawing audit still use the actual clock.

Room reservations need the same distinction. A proposed rule omitted every
program with an `oracleIO` effect plan, but its survey excluded 52 of 95 lessons,
including five introductions. The class also covers deterministic imports,
assertions and dynamic calls. The user withdrew that rule because effect class
does not establish whether a drawing's room repeats. No workspace placement
change was made for that rejected classification.

The recorder instead measures every lesson twice in fresh engines under
different clock and random-seed inputs. It reserves a room only when both Graph
and Blocks dimensions agree exactly. Its test repeats the experiment and checks
the complete partition; the README lists differing rooms and the inputs used.
Seeding the host carrier alone failed to repeat native draws. The seed control
therefore uses the engine's published `seam:engine_context` extension point to
install a saved-and-restored generator inside each held native engine. It
reaches each fresh boot, including a service that creates a runtime per program.
All controls are restored after each measurement, including errors. Both
history sweeps still run every lesson; a room that varies with outside-world
input must be positive and finite, but need not equal its earlier measurement.
The paired recordings reserve 94 of 95 lessons. Only the clock and command-line
lesson differs; all eight opening lessons retain their reservations. The
workspace placement code and its load checker remain unchanged.

The merge of `870f5c8` supplies the shared `Frame.bag` contract and repairs the
annotated-answer flicker and reflected held outlines. The seven focused checks
for those sources and their original regressions passed; the two catalog TODOs
are removed. The exact repros remain useful:

| Finding | Reproduction | Disposition |
|---|---|---|
| An annotated answer disappeared at opacity 1 and a new identity appeared at opacity 1 | `examples/stdlib-annotated-answers.metta`, drawing 1, identities `h4.2` and `new1` | Repaired by `870f5c8`; the catalog and original source pass the continuity assertions. |
| Held block outlines changed their dot-to-gap ratio | `examples/stdlib-reflect-lib.metta`, `(is-member let (collapse (builtins)))`, turns 0–4, dash `0.16 0.36` | Repaired by `870f5c8`; original assertions and generated scale cases pass. |
| A promoted leaf's edge missed its border | `examples/blocked/stdlib-random-lib.metta`, drawing 5538, `h1.1.1.0.0.0.0`, miss `0.3450727965` | The full gate retains the native source in `test/drawing-regressions.ts`, even though worker transport excludes it from the chooser. |
| Carried random-library text faded halfway | The same blocked source, Blocks turn 20, drawing 41, opacity `0.500` | The full gate retains the source in its rigid-subtree regression. |
| The continuity checker counted a replaced parent as lost ink after its forks preserved it | `stdlib-minimal-metta`, drawing 365, `h4` and `h4.0`; `stdlib-sorting-and-deduplication`, drawings 253/393, `h3`/`h4`; `stdlib-registering-prolog-predicates`, drawings 561/1065, `h6`/`h10`; `stdlib-streamops`, drawings 1/141/281, `h0`/`h1`/`h2` | `fdea86e` corrects occurrence accounting in the checker. The four catalog cases and their embedded full sources run as ordinary checks, including position, outline, glyph and opacity at each observed graph birth. |

The final drawing merge includes `5ccfac0`, which frames bag badges, shadows and
witnesses in the block camera and measures endpoint margins from raised ink.
The optimized space-box checks remain unchanged by that merge.

Expanding the catalog also exposed repeated rendering in the box test. For
`D` drawings, `S` stationary regions, `R` drawn regions and render cost `C`,
the original loop costs `O(D*S*(C+R))`. Indexing each drawing once changes that
to `O(D*(C+R+S))`, with `O(R+S)` temporary space. The eligibility predicates
and every assertion remain, including the new rule that neither endpoint cell
may be in either adjacent frame's `bag.born` set. On `044b96d` with the
95-program catalog, both loops passed 111 cases with identical per-case counts,
26,018 box checks in total. Renderer calls fell from 26,018 to 18,098; Node-test
duration was 333,585 ms before and 201,604 ms after. Commit `a81d165` contains
only that test rewrite. `ai-tmp/ai-space-box-comparison.json` records every case;
the paired logs are `ai-battery-0/ai-tmp/ai-box-contract-before.log` and
`ai-box-contract-after.log`.

The baseline full gate on `5c45a18` passed recording, GIF generation, all 1,235
non-TODO Node tests, documentation checks, whitespace checks and the workspace
build. Six pre-existing tests were TODO. The Chrome page gate failed its camera
timing assertion: `one frame carried the middle 807.0 of 2069.4 plane units onto
p8`. Each startup measurement opened eight programs, made one viewed program
ready, booted one worker and created no main-thread engine.

| Tree measured | Chooser lessons | First run, ms | Worker boot, ms | First reduction, ms | Main-thread long tasks, ms |
|---|---:|---:|---:|---:|---:|
| Baseline `5c45a18` | 8 | 4,955.4 | 3,391.3 | 641.8 | 524 |
| Catalog with `870f5c8` | 95 | 2,102.0 | 1,594.9 | 281.5 | 110 |
| Catalog with `5ccfac0`, snapshot `6baeee8` | 95 | 6,687.5 | 4,827.0 | 1,065.8 | 693 |
| Paired baseline `5c45a18` | 8 | 1,821.0 | 1,361.5 | 278.9 | 86 |
| Paired catalog, snapshot `8b16281` | 95 | 1,580.5 | 1,211.6 | 188.6 | 82 |

These single observations include different shared-machine load and merged
drawing changes. The `6baeee8` run shared the machine with three verification
jobs; the final pair ran consecutively after the first full gate and focused
suite finished. They establish that catalog growth did not grow the startup
queue. Shared load and drawing changes prevent attributing the timing
differences to the chooser. The rows and CPU profiles are retained in
`ai-tmp/ai-stdlib-load-before.json`, `ai-tmp/ai-stdlib-load-after-bag.json` and
`ai-tmp/ai-stdlib-load-final.json`, and the final pair in
`ai-tmp/ai-paired-startup-before.json` and `ai-tmp/ai-paired-startup-after.json`,
with matching `.cpuprofile` files.

The packaged site passed the complete chooser audit under `/mettagrapher/`:
95 lessons selected across 29 topics, every source reaching Graph and Blocks,
79 clean worker-diagnostic checks and the 16 routed diagnostic TODOs. Filtering
by topic and description, the empty result, and closing a populated search with
Escape passed. No worker error, invalid numeric SVG geometry or browser exception
occurred. The log is `ai-tmp/ai-stdlib-chooser-v12.log`.

The final merged gate, `stdlib-catalog-v18`, tested snapshot `6baeee8` with
`no-python-trails` through `5ccfac0`. All seven stages passed and the generated
tree remained unchanged: 3,733 Node tests passed, none failed, and 38 scoped
TODOs retained their assertions. Chrome selected all 95 lessons across 29
topics in both views, with 79 passing worker-diagnostic checks and the 16
routed diagnostic TODOs. The adopted code and generated artifacts match that
gate's tree; subsequent journal edits report the measurements. Logs are
`ai-battery-0/ai-tmp/ai-gate-stdlib-catalog-v18-*.log`.

The post-merge worker audit checks all 98 shipped, excluded and unselected
candidates with actual time and randomness. It has no unexpected failures or
stale exclusions. All 268 required operations have source witnesses; 211 have
clean shipped drawing witnesses and 57 await the routed recorder fixes. The
coverage table includes every reproduction at `ai-tmp/ai-stdlib-coverage.md`.

The decision and evidence are held by record approach `stdlib-examples-build`.
Reproduction commands and provenance are in [examples/README.md](../../examples/README.md).
