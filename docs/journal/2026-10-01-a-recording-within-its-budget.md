# A recording within its budget

A user ran Nil and Zar's dependent-type backward chainer over `demo0.mm`: the
Nat encoding, a `bc` with rules for one to five premises, and three knowledge
bases whose tests search to depth five. In the workspace it stopped with

    Stack limit (2.0Gb) exceeded ... '$add_findall_bag' ...
    running grapher_record:finish(Rows)

and the user asked for an 8 GB stack limit.

## Why the limit was not the fault

TSMeTTa runs SWI-Prolog as 32-bit WebAssembly, in Node as in the browser. Its
own documentation records that an 8 GB `stack_limit` cannot be set there
(`set_prolog_flag/2: Cannot represent due to size_t`), and that by default the
limit is derived from memory: the largest L for which what the engine held at
boot plus 2L fits in 4 GiB, here 2,137,358,336 bytes
(`node_modules/tsmetta/dist/config.d.ts`, `wasm-memory.d.ts`).

The stacks in the report were small, 1 KB local and 0.5 MB global. What
outgrew the limit was the recorder's record. The program runs in 27.9 s and
173 MiB alone; recorded, it filled the engine's 4 GiB in 25 s. The recorder
kept every event it observed, about 1.1 million for the depth-five test alone,
and handed them over as one list, although past a call's `max-events` (10,000
by default) the analysis draws only the call and its answers and discards the
rest.

## The change

The recorder keeps, for each form, no more rows of explanation than the
max-events its analysis reads. The budget is set as the form begins, from the
same bounds its analysis uses, and a row past it keeps its identity, so every
parent and predecessor it would have named stays consistent, but is counted
instead of stored. The count is stored as one `elided` row where the form
ends. The analysis adds it back, so its verdict and its message are the run's,
and it never analyses a record missing rows as a whole one. A record kept
under a smaller budget than a later analysis asks for says so, where it used
to say the run outgrew the bound.

Rows the rest of the program reads are kept whatever the budget: the effects
on spaces and state cells (`added`, `removed`, `written`, `read`, `alias`,
`created`) and the form boundaries (`form`, `formed`, `executing`, `closure`,
`spelling`). Past the budget the observers skip encoding what a row would have
carried, since it will not be kept, and the rows cross to JavaScript a slice
at a time, each at most half the stack room left, rather than in one list.

Four things went wrong on the way, each caught by a measurement:

- A budget set with `nb_setval` from the form callback's own query never
  reached `emit/2`, and a depth-four test kept 155,018 rows with nothing
  elided. Set with `flag/3`, as the event counter is, it keeps 10,404.
- With the unwound calls swept at each row
  ([unwound calls swept at a row](2026-10-01-unwound-calls-swept-at-a-row.md)),
  the `formed` row's own sweep ran after the elided count was taken, and a
  counting call's unwound calls were charged to the form after it: 1,039 rows
  of explanation became 725, and the next form's 13 became 324. The count is
  now taken after that sweep, and each form sweeps what the one before left
  before its budget is reset.
- Skipping the encoding of rows past the budget moved when garbage collections
  happened, which exposed that fault in the recorder.
- The workspace reads a program's own bounds before each call by asking the
  engine for its settings, and that question was recorded as if the program
  had asked it: its rows stood between two forms, and its calls unwound after
  the next form's budget was set, so a form a program gave `max-events 6`
  kept 3 rows of its own. The recording now pauses while the grapher asks the
  engine anything, before each form, after it and once the run completes
  (`grapher_record:pause` and `resume`), so every row belongs to a form.

## Measurements

The whole program recorded, each build's peak resident memory as the process
reported it:

| Build | Time | Peak memory | Answers as the engine gives them |
|---|---|---|---|
| before | fails after 25 s | 3.91 GiB | none |
| budget, every row encoded | 272 s | not taken | 28 of 28 |
| this change | 43.3 s | 1.37 GiB | 28 of 28 |

The last row is `tools/record-time.mjs` on the final build, at a load average
of 35 on 32 cores, where the engine alone took 26.6 s and 180 MiB and
`reduceProgram` drew the program in 821 frames in 44.3 s at 1.42 GiB. Its
three depth-five tests each outgrow max-events, which the drawing says of each
while keeping its answers.

## Verification

`test/record-program.test.ts`, "each form keeps the rows of explanation its
budget allows, counts the rest and keeps every effect", records a counting
call and the match after it at budgets from 1 past the call's 1,039 rows,
given by the caller or, as the workspace gives it, by the program's own
setting read through the engine before each call. It checks, per form, that
the rows kept are the smaller of the budget and the run's, that kept and
elided rows sum to the run's, that answers and effects are unchanged, and
that no row stands between two forms. With the pause taken out of the build,
it fails at a budget of 1 the program gives itself.
