# Record one native execution

`recordSource` executes source through TSMeTTa's native loader and returns
its answers and observations. `recordCall` does the same for a single query.
The caller owns the engine, and the run keeps its effects. Both APIs release
their observation buffers after success or failure.

The observer builds on
[MeTTaAnimate at 9850736](https://github.com/MesTTo/MeTTaAnimate/tree/985073645d1e839540bfff76c2374336c4d9fc43).
It inserts observations into the compiler's existing goal lists, retaining
native cut scope. Invocation IDs, compiler argument paths and trailed
predecessors connect each answer to the work that produced it. Equal answers
have separate exit IDs. A collection copies each value and its yield ID
together through its native `findall` boundary.

Storage observations retain native clause occurrence tokens and state handles.
Rollback removes the same occurrence it inserted, while its observations
survive. Closure conversion supplies the lambda and captures associated with
a generated name. Arrow types use the engine's own reader.

The adapter is pinned to TSMeTTa 0.0.1-alpha.2 because it observes private
compiler, reader and storage predicates. `test/record-run.test.ts` compares
ordered native statuses, answers, every space's owned rows and digest, and
all state values against an independent unobserved engine. Its corpus covers
the catalog, retained channel-fidelity repros and generated stateful branches.

The standalone recorder tree `c6a89aa` passes its build and all 209 native
differential checks, with zero failures, skips or todos. The receipts are
`ai-battery-1/ai-tmp/ai-foundation-82-{build,test}.log`.

## Analysis and program integration

`analyseRecord` accepts captured atoms and native events. Its tests dispose the
engine before building frames. Each path belongs to one native exit and keeps
the choice point and alternative that produced it, including equal answers.
The existing frame contract carries verdicts, births, numeric landings and joins.
The engine's own type reader supplies held argument positions and arrow roles.

`programReduction` records the complete source job before analysing any form.
The field folds native storage occurrences and state writes into the same
timeline. A closure's creation record supplies its lambda and captures. State
creation therefore has one handle through the frames, stored atoms and later
queries. No drawing operation evaluates a program expression.

The workspace service supplies a fresh engine for each program and disposes it
after layout. Its `reduce` method is asynchronous. The worker's initial language
palette is derived from the locked native engine during bundling; editing boots
a separate metadata engine only when needed. Drawing bounds apply after the
run, so `max-inferences` is removed and `max-events` limits explanatory detail.

Binding reservation lays out both sides' child-path union, retaining space for
segments which disappear on substitution. A collection gathers only consumed
heads; a caller that remains visible stays outside its bag.

The integration tree `2fe409f` builds and passes 26 focused checks, with zero
failures, skips or todos, in `ai-battery-1/ai-tmp/ai-core-86-{build,test}.log`.
These include disposed-engine analysis, equal native forks, collections with
no child evaluations, state allocation identity, binding reservation and
animation continuity. The full release gate remains a separate obligation.

## Retired evaluation channels

The integration no longer imports `reduce-isolation.ts` or `reduce-trace.ts`.
Delete their photographs, speculative scopes, derivation and public-trace
alignment code. `reduce-budget.ts` retains the pure frame-budget operation.
Delete `test/catalog-pending.ts`: its former callers now run ordinary native
answer, diagnostic and history assertions. The public matching helpers in
`analysis.ts` remain available, and their comments no longer imply a snapshot
protects them.

## Indexed binding drawings

The recorded catalog exposes more nested evaluations. A live CPU profile placed
most block-binding work in repeatedly decoding every primitive's path for each
subtree. `primitiveIndex` now builds a component trie once per immutable array,
held by a WeakMap. Each prefix retains descendants in drawing order, including
duplicates. The construction follows Mnemonist's TrieMap component traversal at
`b92dfa0e61e0032cdcb3718b5a05f46ab41c71d7`.

For `n` disjoint values, each represented by a path, glyph and hit region,
`tools/binding-time.mjs` measures input key reads falling from `3n² + 11n` to
`5n`. At 1,024 values the retained receipt records 3,156,992 reads and
6,708.137139 ms before, against 5,120 reads and 27.129595 ms after, with the
same glyph count and origin sum. Receipts are
`ai-tmp/ai-binding-time-{before,after}.jsonl`. Generated tests compare direct
selection with indexed selection over escaped names, repeated keys, absent
paths, sibling spans and independently translated snapshots. A 20,000-component
path checks that the index does not consume the JavaScript call stack.

## Carry selection by subtree intervals

The next profile placed its largest cost in `sameSubtrees` rebuilding path
prefix strings and group arrays. A forest's preorder gives each subtree one
half-open interval. Marking accepted intervals excludes descendants in linear
total work, because accepted intervals do not overlap. Groups append in place.
The matching decision, including unique occurrence checks, stays the same.
This adopts descendant exclusion from GumTree's unique-subtree mapping pass at
`2b39184e032ea16c23846e0a9e3bc99d190b1bf1`.

Grouping and exclusion fall from quadratic group-copy and cell-string work to
linear work and space after subtree keys are computed. Key construction still
costs `O(Nh)` for `N` forest nodes of height `h`. The harness
`tools/carry-time.mjs` preserves the exact carry digest at 64, 256, 1,024 and
4,096 items. At 4,096 the paired median falls from 53.48763 to 12.058268 ms.
Receipts are `ai-tmp/ai-carry-time-{before,after}.jsonl`; 300 generated forests
compare the optimized pass directly with its previous selection rule.

## Effects and program boundaries

The complete pipeline differential compares ordered native answers, owned rows
and digests in every space, and state values before and after drawing both
lanes. It includes the routed derivation, public-trace, closure and assertion
regressions. Generated inherited-store and state-write programs check distinct
origins, intermediate writes, failed alternatives and transaction rollback.
The foreign provider test counts one pull and retains equal successful rows as
distinct forks. Pure analysis also runs after engine disposal and under drawing
bounds, retaining the completed native answers and final effects.

Service reuse tests compare semantic frames and both rooms in varied program
orders, including the two state repros, super and two-spaces. The full catalog
history sweeps remain in the existing room tests. `tools/engine-time.mjs`
measures the eight opening lessons against any compiled build and reports
engine-door attribution separately from elapsed time and fresh-engine boot
time; attribution includes overlapping instrumented calls.
