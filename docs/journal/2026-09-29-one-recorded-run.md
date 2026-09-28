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
