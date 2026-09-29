# Draw the run that happened

TSMeTTa now executes a program once through its native source loader. The
recorder observes that execution, including its effects. Analysis consumes the
completed record and builds the existing `ReductionFrame` interface for both
drawing lanes. Analysis has no engine argument or evaluation callback.

The failure that required this boundary was identity, before it was cost:

```metta
!(let $s (new-state 7) (add-atom &self (holder $s)))
!(match &self (holder $x) (get-state $x))
```

The former speculative walk drew `&state-#0`, then the real run stored
`&state-#1`. The second query read a state with no drawn box. Likewise,
`!(let $c (new-state 1) (superpose ((get-state $c) (+ 1 (get-state $c)))))`
allocated once per answer path and crashed while assigning the second write's
origin. Both programs now draw their one actual allocation. Their native
answers are `True, 7` and `1, 2` respectively.
The whole-program differential also compares state-cell identities and both
lanes' final state-box identities with the independent native state census.
That assertion applies to every fidelity program, including both repros, and
refuses a second drawn cell or a cell with no native allocation.

## Observation at native boundaries

The starting point is
[MeTTaAnimate at 9850736](https://github.com/MesTTo/MeTTaAnimate/tree/985073645d1e839540bfff76c2374336c4d9fc43),
particularly `src/observer.ts`, `src/runtime.ts` and its embedding contract.
Its compiler instrumentation inserts observations into the original goal list,
preserving the scope of cuts. Its fresh runtime also makes a program own its
native counters. Both principles transfer directly. The public trace cannot
supply the same record: it omits grounded evaluations and lacks invocation
identity. Wrapping the indexed store itself would invalidate native reflection.

`record-observer.ts` installs the compiler and execution hooks through
[`wrap_predicate/4`](https://www.swi-prolog.org/pldoc/man?predicate=wrap_predicate/4).
The adapter is pinned to `tsmetta@0.0.1-alpha.2`; its private predicate references
are named beside the corresponding observer modules. A dependency upgrade must
pass the native differential and browser tests before changing this boundary.

Each invocation receives an id, its actual parent, the compiler's argument
path, its unbound template and its instantiated term. Each answer has its own
exit id. A trailed predecessor links it to the observations which survived
backtracking. An answer path follows that chain; it does not search another
evaluation for a matching answer. Native choice, match and collection-yield
ids distinguish alternatives even when every printed term is equal.

Primitive and variable occurrences use the native compiler's return PC and
clause variables to recover their argument positions. Compilation temporarily
retains its helper frames; otherwise a tail call from `translate_special_dl`
to `translate_let_dl` leaves a PC naming the former with the latter's argument
signature. A meta-call also retains the selector inside its goal. Those two
details distinguish the pattern at `[1]` from the body at `[3]` in
`(let $x (long-value alpha beta) $x)`, even though both reference the same
variable. The old missing body position suppressed its binding transport.
The compiler restores the caller's optimisation flag before emitted goals run.
The frame interface and the native program's execution remain unchanged.

Failed calls use a trailed watermark and a pending invocation list. Garbage
collection can coalesce undo work, so one undo callback per invocation was
insufficient. The watermark identifies every unwound invocation above the last
surviving entry. The garbage-collection regression covers failure, alternatives,
cuts and exceptions with nested calls.

The native compiler sometimes aliases a parent's result to a child's output
before that child enters. The observer delays only its private id through
[`freeze/2`](https://www.swi-prolog.org/pldoc/man?predicate=freeze/2), then emits
a `linked` observation. A completed `returned` observation hands over control;
an early link only records provenance. Confusing the two promoted a `let*`
operand before its later assertions and caused `replacement path has no child
3` in the earlier random-library repro.

The observer also records the native clause assignments that return operands.
It annotates copies of static, non-meta clauses while retaining their cuts and
conditions. Dynamic equations keep their compiler events. A returned operand
is selected by clause-variable identity, never by equality with the result.

The same clause observer records collections inside native runtime helpers.
For `(let $body (noeval (superpose (a b b))) (collapse $body))`, alpha.2
performs its `findall` inside `collapse_runtime/2`. Observing only compiled
goal lists retained the child exits but lost that collection boundary.
Annotated static clauses carry each value and its yield ID through the same
native copy. A helper whose private operands differ from the written operator
records its collection without claiming a written operand return. Conditions,
module qualification and cuts retain their native scope. A collection that
yields without a MeTTa child invocation still forks by its yield IDs before
its values land.

## Effects and readback belong to the record

`record-storage.ts` observes native clause changes with storage occurrence
tokens. Equal stored atoms retain distinct identities. Transaction rollback
records removal of the same occurrence that was inserted; observations survive
the rollback. Provider matches are read from their actual pulls, so recording
does not enumerate a foreign provider again to reconstruct candidates.

An inherited match records the storage owner selected by `match_native`, not
the space the caller asked to read. Looking up an ancestor's occurrence in the
child's store made the observer itself fail and remove a native answer. The
generated regression compares every answer and store through inherited chains,
including equal facts in different owners. Required occurrences remain visible
even when they exceed the background field's four spaces or 32 recent rows.
That rule also covers a program explicitly matching an implementation store,
or a child space reading the native root. Both were formerly hidden as
background. If a run references both a child and the native `&self`, the child
keeps its native name: aliasing both as `&self` made equal facts point to one
origin cell. The metadata reader applies native local-self substitution before
global token substitution, in the same order as the source loader.

Printed handle renaming uses the same lossless lexer as source colouring.
Only complete bare words can change. A child storing `(value "&child")`
previously kept its correct answer but renamed the fetched reference to
`(value "&self")`, disconnecting the copy from its source cell. Strings,
escaped quotes and comments now retain their bytes; shared name prefixes
remain distinct. Both new regression checks fail on the former renamer.
The corrected child-space record draws both lanes after engine disposal,
and 500 generated terms agree with TSMeTTa's structural `mapTerm` followed
by printing. Those checks and the eight existing lexer checks pass in
`ai-battery-0/ai-tmp/ai-literal-180-test.log`.

The loader's variable names follow the native assertion copy by argument path
and remain attached to its exact clause reference. A stored equation therefore
keeps the same spelling as the call which wrote it. Private observer variable
numbers use the same display normalization as engine-generated numbers. A
terminal state write consumes its source value in the frame returning that
invocation's actual result; it does not leave a second copy masquerading as an
unchanged subtree.

Equation bindings and their holes share that displayed variable namespace.
The first analysis normalized a rule's holes to `$_0` but left its binding
named `$_recorded18`, so the animation found no destination and drew zero
routes where its existing continuity test expected four. Analysis now derives
both sides from the displayed template and instance. Generated equations and
local binders check that every binding names a hole, and the unchanged
continuity test again exercises all four routes.

`record-program.ts` captures the initial native stores and state cells without
evaluating a MeTTa form. It runs the whole source through one `runStatus` job.
Native `process_form` occurrences carry the answer groups produced by that job,
along with reader and type metadata captured at their own boundaries. The
loader therefore owns imports, token substitutions, super definitions and
source-provider rewrites exactly as in an ordinary run.

`RecordedField` folds the captured mutations into each frame's field. States
retain their native handles; a token changes the label from its binding event
onward. There is no pairing of handles from two runs. Type metadata comes from
the engine's arrow reader, including `-[det]->`, `-[det,writesState]->` and
`-[$e]->`, wherever held argument positions are needed.

Closure creation records the defining lambda and its captured prefix beside
the generated closure name. `Closures` reads that association after execution,
so `stdlib-migrating-and-counting` draws a lambda instead of
`lambda_c2fcc2aab6226152`. The association is creation provenance; no engine
query tries to guess the lambda from its final value.

## One event can explain several frames

`record-analysis.ts` expands native observations into the existing rule,
substitution, binding, fork, landing and gathering steps. Each state retains
the event it explains. Mutation events divide the record into epochs:
independent reads in one native world may advance together, while writes keep
their recorded order.

Every native result contributes a path. Neither equal answers nor equal walks
are deduplicated. `PathState.fork` carries the native choice and alternative;
`combinePaths` refines path classes and never merges them after a split. Match
candidates receive verdicts together, the alternatives are born, and each
stored copy lands on its numeric destination. Collapse emits births where its
siblings first appear, then gathers them together. An empty bag has an empty
frontier and no birth.

Dynamic `superpose` reaches the native `member/2` implementation and has no
compiler choice event. Its distinct exit occurrences still identify every
alternative. Analysis forks those occurrences before drawing their values.
Without that explanatory boundary, the eight alternatives of
`union (superpose (a b b c)) (superpose (b c c d))` first appeared as four
heads, then split again at the answer. The later copies started away from
their already lifted parent. Battery 76 verifies all eight births before
landing, repeated intersection values, empty and singleton alternatives,
and both stream continuity checks without changing the drawing contract.

The frame contract is unchanged. Nested collections keep distinct head names
until their own final join; only that final frame inherits its caller's name.
The caller stays beside its alternatives until that join. The original
`beside` splice removed the caller throughout a replacing collection, so
`inserted-beside` found `h2 disappeared at 32` in the collapse example.
The splice now replaces the owner only when its bag is complete. The join's
whole-cell redex tells `stepCarries` to gather into that existing cell;
previously it considered only newly created destinations. Native yield IDs
still name every item, including equal answers. Empty collections retain
their zero-head waiting frontier and have no births. That exception belongs
to the collection's own waiting frame: an empty inner collection must leave
its outer caller on screen. `!(collapse (collapse (superpose ())))` exposed
the distinction at frame 2. The identity test now checks the whole lifetime
of each native detail prefix, including any gap before it reappears.
The native collection decoder also removes the engine's private answer wrapper
through its own `metta_answer_term` reader before drawing the collected value.

The old `reduce-isolation.ts` and `reduce-trace.ts` channels are removed. The
remaining `reduce-walk.ts` code constructs drawing states and combines paths;
it does not ask an engine for a possible successor. The recorder and native
test oracle remain separate mechanisms, so the oracle cannot approve an answer
invented by the drawing.

## Engine history and startup

`recordedReduction` owns a fresh runtime for each workspace program and
disposes it in `finally`. The service's source-editing engine is separate.
The forward and reverse room sweeps hold clock and seed inputs fixed for all
95 catalog lessons, including `stdlib-super` and `two-spaces`. Their native
space numbers cannot inherit a previous program's history. The paired clock
and random-seed room rule remains: a lesson reserves a fixed room only when
both measured rooms agree.
The two clock schedules differ in both starting time and elapsed time: the
first is frozen and the second advances one millisecond per read. Changing
only two frozen timestamps hid `stdlib-thin-forms`' elapsed seconds, since
both runs subtracted an unchanged clock from itself. The program returns the
same final answer while its recorded intermediate duration can have a different
width. A lesson with such a variable room is placed after its run. Restoration
tests check clock, duration and random answers through the fresh-program service.
The controlled repro on `c43b5cf` changed only the clock: frames 19–21 held
`0.0` with the frozen clock and `0.0010001659393310547` with a one-millisecond
tick. Their graph rooms were 933×467 and 898×449; both block rooms were
678×409. Returning to the frozen clock reproduced 933×467. The old measurement
froze both clocks, so it reserved that room in both samples. The exact recordings
are in `ai-battery-0/ai-tmp/ai-thin-room-201.json` and the shared record's
`recorded-thin-clock-reproduced` claim.
After preserving collection callers, the new measurement gives graph rooms
909×455 and 975×488 and emits no reservation. The controlled return to frozen
time repeats 909×455 (`ai-battery-0/ai-tmp/ai-thin-room-203.json`).
The focused `example-boxes` regression compares that same frozen-clock room
alone, inside both catalog orders, and once more after every lesson in each
order has run through one service. The test requests measurements lazily;
selecting it no longer triggers a `before` hook measuring all 95 lessons under
both clock schedules. The whole-catalog assertions reuse the same room pairs
and complete histories, retaining only dimensions between programs. Run it
after a build with `node --test --test-concurrency=2
--test-name-pattern=stdlib-thin-forms build/test/example-boxes.test.js`.
The focused run at 2026-09-30T01:27:13+10:00 passes: Graph is 909×455 and
Blocks is 678×409 alone and after each complete 95-lesson catalog. The ten
`inserted-beside` checks also pass, including the generated equal-yield and
nested empty-collection cases. The receipts are
`ai-battery-0/ai-tmp/ai-focused-212-{inserted,rooms}.log`. The user stopped
the earlier full gate on `064f23e` and took ownership of one integrated gate
after merging all branches. That interrupted gate has no test-suite verdict;
its completed record and GIF stages reproduced the commit's tree exactly.
The seed extension at `seam:engine_context` runs for each fresh program engine.
Recorded invocations distinguish executed clock and random operators from
imports or assertions conservatively classified as `oracleIO`. That evidence
does not by itself decide room stability: a clock value can change while
remaining inside the same room. Reservations therefore keep the measured
geometry rule, and a completed run supplies its actual dimensions.

Room measurements restore their temporary clock and boot overrides, then
release those mocks' call histories. Restoration alone left the resolved boot
promises rooted in Node's global mock tracker. Ten measured scopes retained
ten disposed engines before the change and zero afterwards; observed resident
memory at the tenth scope fell from 520,007,680 to 245,514,240 bytes.
`test/room-inputs.test.ts` checks collection after successful and failed scopes
in a child with explicit garbage collection. It fails on the old helper and
passes after history cleanup. The paired receipts are
`ai-battery-1/ai-tmp/ai-room-regression-152-{before,after}-test.log` and
`ai-battery-2/ai-tmp/ai-room-lifetime-142-after.jsonl`. The clock, seed and
native program remain unchanged; the retained references belonged to the
measurement helper.

The first version booted a metadata engine and then the first program engine.
The bundle now derives `engineService.ready()` through the locked native engine
and existing worker codec. Startup reads that generated packet. Source edits
boot their metadata engine lazily. There is no hand-maintained palette copy.

TSMeTTa's browser platform already shares the immutable compiled WebAssembly
module and fetched runtime data. Each boot still instantiates native memory
and initializes its own Prolog world. A pool would move that work earlier and
retain idle worlds; it would not remove the work for consecutive fresh runs.
The published runtime has no complete checkpoint operation that restores its
Prolog counters, host objects and registrations together. The chosen change
removes the redundant startup boot while keeping isolation by construction.

The timing harness records each worker response under its request id. Reading
only the most recent boot measure could charge a queued program's boot to its
predecessor. `tools/engine-time.mjs` retains the original engine-door census
and separately reports program boots; nested door timings overlap and are
attribution time rather than elapsed CPU time.

The paired measurement used baseline `8a64147` and merged recorded snapshot
`4f14fe03b49d4c6aa0c5015af35b55cfa17ea041`, the same eight opening programs,
the same harness and viewport:

| Measurement | Before | Recorded run |
|---|---:|---:|
| Instrumented engine-door attribution | 3,182.1 ms | 325.4 ms |
| Service elapsed, including program boots | 5,751.2 ms | 16,943.8 ms |
| Chrome first program ready | 3,581.9 ms | 2,827.7 ms |
| Chrome all eight opening programs ready | 9,334.1 ms | 13,471.7 ms |

The recorded service made eight `runStatus` calls and no `evalStatus`,
`runOne` or `trace` calls. Its native runs took 322.5 ms; the eight program
boots took 1,168.3–2,490.5 ms apiece in Node and 1,058.9–1,942.0 ms in the browser
worker. The receipts are
`ai-tmp/ai-paired-169-{before,after}-{page.json,engine.jsonl}`. These are
workstation measurements under concurrent load, not a bound independent of
machine load. The earlier paired observation on `b0210bd`, retained as
`ai-paired-154`, also found lower first readiness and higher all-eight time:
1,861.8 to 1,689.8 ms and 4,194.4 to 8,436.0 ms respectively.

The same Chrome measurement captured 20,185,088 bytes, or 19.25 MiB, of
WebAssembly linear memory per fresh engine. A pool of eight idle engines
would therefore retain at least 154 MiB, excluding JavaScript and other
native bookkeeping, and still perform eight boots. One idle slot can move
one boot ahead of a later request, but cannot remove that work from a burst
of queued examples. Filling the pool before first readiness would add work
to startup. The implementation keeps one worker, boots one runtime for the
first program and disposes each completed runtime. The receipt records all
eight boots, their request identities and their memory sizes. First readiness
improves while loading the whole workspace costs more; the two measurements
answer different questions and neither substitutes for the other.

## Fidelity gaps retained as regressions

`test/record-cases.ts` and `test/fixtures/record-regressions.json` retain the
complete repros. The catalog's native answer fixtures come from fresh
`MeTTa.load` runs, independently of drawing. The following failures describe
the superseded channels, not refusals by native execution.

| Native program or lesson | Former channel failure |
|---|---|
| `!(atom_concat (car-atom (atom_chars abc)) bc)` answers `abc` | Derivation handed `atom_concat/3` an unevaluated list and raised `Type error: string expected` |
| `size-atom`, `sort-atom`, `unique-atom` on `5` each answer `()` | Derivation exposed raw `length`, `msort` or list type errors |
| `test-no-answer`, `assert-answers`, `assert-includes-answers` | Derivation reported failed assertions which native execution passed |
| Lambda `maplist`, `call (msort ...)`, `foldall +` | Derivation called missing `apply:'[|]'/4`, `'[|]'/3` or `aggregate:(+)/2` predicates |
| Missing subtraction and owned-record transactions | Derivation raised `$transaction/2: Arguments are not sufficiently instantiated` |
| Computed `case` lists and `check_prolog_function_names` | Derivation passed the unevaluated case expression or a list where the builtin expected its native argument |
| `filter-atom`, `match-count`, queue `foldl` | Derivation called missing `apply:metta_condition_holds/2`, `aggregate:reduce/3` or `apply:enqueue/3` predicates |
| `lib_patrick` mirror, cat constraints, bird/penguin `flies` | Public tracing reported exit events 2, 14 and 6 with no matching open call |
| `stdlib-super` | The walk reported `metta_super_definition store/2 does not exist`; generated space suffixes also changed its room |
| `stdlib-migrating-and-counting` | The walk displayed the generated closure name instead of its lambda |
| `stdlib-he-assert-native` | Grapher's `programReduction` called `tracedClaim` before reduction, replacing `assertEqualToResult` with its first argument, so its computation channel answered `3` where native execution answered `True` |

The seeded-randomness discrepancy also came from the old walk. With identical
program seeds but initial host seeds 1 and 2, its frames 5/6 drew `12` versus
`15`; frames 13/14 drew `0.1467558926055415` versus `0.4847490963107831`.
The comparison frames changed as well, while native execution answered `True`
for both equal-seed comparisons. `visualSuccessors` and its handover probes
reevaluated subterms outside their original `with-seed` extent. The retained
before measurement is `ai-tmp/ai-seed-values-47.json` on `fb34303`.

## Bounds and integration

The Chrome rollback check formerly treated a missing destination equation as
an evaluation failure. Native execution accepts `(unrelated 1)` followed by
`!(evalc (fact 3) &self)` and returns `(evalc (fact 3) &self)` unchanged.
The recorded service and a real browser drop give the same answer, with no
diagnostic. The check now injects a rejected `reduce` response through its
existing worker-message seam, preserving the assertions that both sources
and the exact held drawing survive. A native differential also retains the
valid unresolved-call case. No product rule rejects an unevaluated answer.

The load check also mistook a pending card's small text placeholder for its
occupied room. At 3,200 ms it declared completion with one run; another arrived
at 3,497 ms under the same camera. The reserved rooms of pending examples
crossed the viewport while their placeholders did not. The check now measures
reserved extents until SVG arrives, matching the page's visibility rule. Its
readiness, overlap, stability and framing checks share those same extents.

The checker writes `workspace-load.json` before each assertion group. That
receipt distinguishes geometry changes from long browser sample gaps: check
137 captured a 942.4-unit camera movement across 70 ms while the same reserved
room remained in use. After the competing obsolete gate stopped, check 151
passed the unchanged assertions, framing both requested programs in 35 views.
The integrated camera-clock change extracts that same timing law as
`moveShare`. After the live load, the checker freezes animation frames and
steps row presses through uneven intervals, comparing every camera position
with `zoomPath` at the elapsed time to within 0.01 px. Frame count no longer
stands in for elapsed time. The merged `__snapshot` retains reserved-room
geometry; `workspace-load.json` retains the initial load and each stepped turn.

`maxSteps` and `maxEvents` now bound explanation after execution. The record,
answers and effects remain complete even when the drawing reports a bound.
`maxInferences` and the `evaluation max-inferences` setting are removed.
An interactive canvas retains at least one sample per semantic state. An
explicit GIF frame cap still refuses an export that cannot retain them all.
This distinction lets the 411-state reflection lesson lay out normally.

The larger native corpus also exposed a layout error: reserving only the bound
positions moved a value over a disappearing empty-segment variable in
`stdlib-cut`. `stage.ts` lays out the union of written and bound positions with
both widths before projecting it onto either frame. This is geometry over
captured frames; it changes no evaluation or frame-model field.

The continuity checker also distinguishes visible parent ink from transparent
outgoing ink at the same structural position. A completed `if` promotion can
leave both there before `superpose` forks. Choosing the first array entry read
the transparent `if` as the fork's parent and reported an opacity jump. The
checker now indexes the visible predecessor; its negative control still fails
when a copied child loses opacity or unrelated ink disappears.

The complete recorded field exposed repeated scans in block binding geometry.
`blockPlan` asks for each backing's subtree. Each request decoded every
primitive key again, including stored forms embedded in those keys. A
CPU profile during the fidelity gate attributed 2,697 ms to key unescaping,
467 ms to path decoding and 635 ms to `blockBindingDrawing` itself. Execution
had already finished; these costs belonged to drawing.

`binding-drawing.ts` now indexes each immutable primitive array by path
components. The component-trie lookup follows
[Mnemonist TrieMap at b92dfa0](https://github.com/Yomguithereal/mnemonist/blob/b92dfa0e61e0032cdcb3718b5a05f46ab41c71d7/trie-map.js).
Each prefix retains its descendants in source order, including duplicate
primitives, and sibling spans merge by that order. A weak key gives the index
the same lifetime as its source array. The index takes linear work in the
decoded key characters and path components; each later query visits its
prefix and returned ink. The contract depends on immutable arrays and keys,
which the animation callers supply. Generated comparisons check selection,
ordering, escaping, empty runs and separate snapshots, while the geometry
tests retain the actual drawing assertions.

`node tools/binding-time.mjs` measures both elapsed time and input-key reads.
Before indexing, querying every one of `n` disjoint values read
`3*n*n + 11*n` keys, reaching 3,156,992 reads and 6,708 ms at 1,024 values.
After indexing, it reads `5*n` keys, or 5,120 reads in 27.1 ms at that size.
The benchmark includes every returned glyph and origin in its receipt, so
skipping output cannot count as an improvement.

The next profile found repeated ancestor-string construction and growing-array
copies in `regions.ts`'s existing subtree-carry selection. Preorder traversal
already makes each subtree a contiguous interval. The reverse parent pass
now records its interval end beside its height; a selected subtree marks that
interval directly. Selected intervals cannot overlap, so all exclusion marks
together visit at most the forest's node count. Height and value groups
append in place. The same unique, whole-cell match conditions still apply.
`node tools/carry-time.mjs` compares complete carry hashes: at 4,096 values
the median changed from 53.5 ms to 12.1 ms, with identical hashes at all four
sizes. Generated forests also retain the refusal to choose between equal
alternatives.

The final artifact generator exposed another repeated scan in `compactest`.
For every candidate in an `X` by `Y` grid it checked every obstacle, then
allocated two rectangles per frame while summing their costs. A live capture
contained 229 obstacles, 36 frames and 27,876 candidate points. Its CPU sample
spent 2,334 ms in grid placement and 1,624 ms in garbage collection.

The replacement sweeps the same coordinates using entering and leaving
obstacle edges, following
[RectangleContour at e596ae5](https://github.com/mayoff/RectangleContour/blob/e596ae5740b30d2f0194595ec72604ea9cd3ef40/Sources/RectangleContour/Collection.contour.swift).
Binary searches locate each open rectangle's covered coordinate ranges;
interval differences count coverage at every point. This finite grid needs
counts rather than the prior art's polygon contour. The frame sum retains
its original arithmetic and order, with scalar rectangle edges. A numeric
array holds costs, then distances, preserving both global tie thresholds.
No coordinate or frame is omitted. The cost changes from
`O(XY(B + F))` to `O((B + X + Y) log(X + Y) + XY + KF)`, with `K` free
candidates and `F` frames. For a fixed frame count and a grid growing with
`B` obstacles, the worst grid work changes from cubic to quadratic.

`node tools/placement-time.mjs build test/fixtures/placement-grid.json`
measures elapsed time separately from instrumented coordinate reads.
The 128-obstacle case changed from 12,980,363 reads to 1,024, and from
201.1 ms to 23.5 ms in the paired observation. The captured case changed
from 4,392,079 reads to 1,832 and from 40.7 ms to 4.8 ms, retaining the
exact anchor `[-749.044799999985, 525.8399999999992]`. The receipts are
`ai-battery-0/ai-tmp/ai-placement-130-before-uninstrumented.jsonl` and
`ai-battery-3/ai-tmp/ai-placement-131-after.jsonl`. Eight placement checks
pass, including 600 generated comparisons with exhaustive scoring and a
million-point grid beyond JavaScript's argument-list limit. Spreading every
candidate into `Math.min` imposed that unrelated limit in the old search.

Reflection also exposes many unchanged extents across successive frames.
The old obstacle builder visited 57,582,592 frame pairs and constructed
37,089,100 boxes for `stdlib-reflect-lib`, spending 21,394 ms of its
80,137 ms layout there. It removed duplicate boxes only after constructing
and naming them. Recording each unchanged extent as a run removes that
repeated construction. The representation follows
[Arrow's run-end encoding at d0f318d](https://github.com/apache/arrow/blob/d0f318d1da0a26e9e0c496279f2582895dad7988/docs/source/format/Columnar.rst#run-end-encoded-layout).

A placement-local map gives each observed frame key a stable integer index.
Equal extents at consecutive indices form one run; a missing index breaks
the run. Intersecting two sorted run lists covers exactly the shared frames,
emitting one forbidden box per unchanged overlap. Frame keys need not be
consecutive numbers, and occupants still arrive lazily after earlier anchors
are chosen. The per-pair work changes from scanning the later occupant's
frames to the sum of both run counts, after each occupant's `F log F`
preprocessing. All distinct boxes, containment checks and tie rules remain.

The extended `tools/placement-time.mjs` varies occupant count and unchanged
duration independently. At 128 occupants and 256 frames, coordinate reads
fall from 17,039,360 to 719,360; the paired observation changes from 3,724.4 ms
to 153.0 ms. Replaying all 44 captured placement calls preserves all 4,204
anchors exactly. Nine placement checks pass, including generated repeated,
sparse and reordered lifetimes. The receipts are
`ai-battery-1/ai-tmp/ai-placement-168-before.jsonl`,
`ai-battery-0/ai-tmp/ai-placement-166-{benchmark.jsonl,test.log}` and
`ai-battery-0/ai-tmp/ai-placement-167-captured.jsonl`; the captured inputs are
`ai-tmp/ai-reflection-placement-163.json`.

The catalog border oracle also scanned every polygon side for every edge,
including polygons nowhere near its endpoint. Its owned-process profile
attributed 5,515 ms to `toBorder`, 841 ms to `inside` and 1,189 ms to garbage
collection. A point farther than the tolerance from a polygon's coordinate
bounds cannot be on a side or inside it. The checker now applies that necessary
condition before the same independent polygon routines. Six hundred generated
comparisons retain their unfiltered answers, including vertices and tolerance
boundaries. Each lesson supplies all of its existing geometry and layer checks
before being released; every lesson and sampled frame remains covered. The
two graph checks share each sampled frame. Production drawing is unchanged.
The complete suite passes 106 checks with no failures, skips or TODOs in
`ai-battery-0/ai-tmp/ai-borders-136-test.log`.
The profiles are `ai-tmp/ai-live-135-profile.json` and
`ai-tmp/ai-live-143-profile.json`; the latter attributes 145 ms to `toBorder`
and now spends most sampled time serializing SVG.

The independent recorder commit passes 209 checks comparing ordered native
statuses and answers, every space's owned rows and digest, and state values.
The final whole-program regression tree passes 49 checks, including generated
mutations and inherited stores, analysis after engine disposal, one foreign
provider pull, and both drawing lanes. Its receipts are
`ai-battery-1/ai-tmp/ai-regressions-93-{build,test}.log`. Carry selection passes
all 237 checks in `ai-carry-90-test.log`. Archived battery receipts retain
their relative filenames under `ai-tmp/ai-archived-batteries/`.

The baseline catalog had 38 TODO checks, 32 scoped to the recording change
and six closure checks. The pending table is removed, and all of those
assertions are ordinary tests. The coverage audit verifies clean native
answers and both drawings for all 95 lessons and all 268 required operations;
its receipt is `ai-tmp/ai-stdlib-coverage-71.md`. The full gate, artifact
reproduction and Chrome check remain the release evidence recorded with the
final commit.

## Worker transport preserves the recorded graph

The worker codec previously copied a record once per reference, expanding
a shared graph into a tree. Its traversal now follows the HTML specification's
[StructuredSerializeInternal memory map](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal):
allocate a destination and register it before visiting its children. Packing
and unpacking both use that rule, including atom and curve replacements.
A repeated placeholder therefore decodes to the same instance. Curves retain
their shared sample array even when another record refers to it directly.
Atoms keep TSMeTTa's flat encoding, so deeply nested expressions do not use
the record traversal's call stack.

The cost is `O(R + A + C)`: `R` counts entries in distinct records, `A` the
tokens in distinct atom roots, and `C` the samples validated across distinct
curves. The memory map is local to each traversal. The worker test generates
300 acyclic and cyclic record graphs containing atoms and both curve kinds.
It checks deep values and a bijection between reachable input and output
objects. That bijection establishes the identity relation for every pair of
paths, including paths traversing a cycle repeatedly. Sparse arrays and an
own `__proto__` field have separate regressions. The old codec fails the
shared-record negative control. All five complete boundary checks pass,
including the semantic corpus and restored drawings, in
`ai-battery-1/ai-tmp/ai-verify-170-test.log`.

JSON cannot represent sharing. The reflected lesson's semantic record still
expands to 2,880,419 object entries when counted as a JSON tree. The measurement
uses `node:v8`'s `serialize(packet).byteLength`, which includes back-references:

| Packet | Former copying | Identity-preserving copying |
|---|---:|---:|
| Semantic record | 11,465,858 bytes | 11,220,167 bytes |
| Prepared layout | 641,696,375 bytes | 640,130,191 bytes |

Most layout objects are distinct, so preserving sharing changes its size
little. The same observation measures semantic packing at 425.2 versus
205.8 ms, but layout packing at 6,443.3 versus 14,097.4 ms. The map and property
definitions preserve the graph at a measured cost on that large packet;
the codec change is not a claim that every layout packs faster. The receipt
is `ai-tmp/ai-codec-size-165.json`. The bundle's `nativeLanguage` metadata
remains acyclic and is embedded through JSON in `tools/bundle-workspace.mjs`;
the existing worker test now checks that JSON round trip as well. Its census
finds 296 record objects, no shared non-atom records and four atom references,
in 7,481 JSON bytes. The atom table retains those references through JSON;
the receipt is `ai-battery-3/ai-tmp/ai-bundled-language-171.json`.

The reflected lesson also defeated the browser check's default 30-second
completion wait. A measured run completes with no diagnostic in 52,861 ms;
its native record contains 159 frames with up to 902 simultaneous heads.
The checker now awaits native completion without a test deadline and keeps
every chooser, source, diagnostic and finite-geometry assertion. Chrome check
164 selects and draws all 95 lessons in both views, with no failure, in
`ai-battery-3/ai-tmp/ai-chrome-164-page.log`. The complete page interaction
check remains part of the final gate.

## Regenerated drawings

The fixture and GIF generators now consume the retained native run. Frame
counts change where one native event expands into several explanatory frames,
where equal alternatives previously disappeared, and where the old walk
invented evaluations. Stored variables keep the spelling of their native
insertion, and state and space lifetimes follow recorded mutations. These
changes also alter exact geometry, packing bounds and reserved rooms.
The native assertion fixture changes `3` to `True` for the channel error above;
settings fixtures drop the removed inference limit. The generators retain
their existing clock and seed controls and all existing drawing assertions.
The GIF manifest records each regenerated source, answer bag, dimensions,
frame count and hash.
