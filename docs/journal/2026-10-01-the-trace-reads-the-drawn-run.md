# The trace reads the drawn run

A video about PyMeTTa used `mettagrapher trace` to check what a program did
before drawing it, and found two faults on 0bc999c. A program whose questions
were all `match` traced as nothing:

    (depends app express)
    (depends express debug)
    !(match &self (depends app $x) $x)
    !(match &self (depends $who debug) $who)

And a join written as a rule, `(dep (dep app))`, would not draw, with
`PeTTa trace exit event 5 has no matching open call`.

## Why

`trace` printed TSMeTTa's own tracer, `engine.trace`, which follows function
calls: a call a program's equation rewrites. A `match` is not one, so a
program asking only `match` had nothing to print. The join's failure was the
grapher's: at 0bc999c the drawing read the tracer's events as well, and
`src/reduce-trace.ts` refused a stream whose exits it could not pair with its
calls. b68b366 took that reading out, and the drawing has come from the
recorder's run since, so the join draws; the trace still read the tracer.

## The change

The trace now reads the run the drawing is made from. `recordDocument` in
`src/workspace/reduce.ts` records a document as the workspace does, each call
under the bounds its own settings give, and `reduceProgram` draws that record;
`trace` reads it through `traceSteps` in `src/trace.ts`.

A recorded run holds every call the engine makes, the evaluation of each head
symbol and each literal among them: 158 rows for `(fact 3)`, where the
engine's tracer printed 8 lines. One line a row was the first design and was
dropped for that. The trace keeps the tracer's reading instead and adds what
it missed:

- A call is traced when the program's own knowledge takes part in it: one of
  its equations rewrites it (a `rule` row), or it reads or changes a space or
  a state (`matching`, `added`, `removed`, `created`, `written`, `read`,
  `alias`). The builtins a program computes with stay out.
- A traced call is entered at the first such row, the Byrd box's call port,
  after its arguments are computed, and is named as the equation's head
  matched it: `(fact 2)`, not the `(fact (- 3 1))` it was written as. The
  calls computing its arguments come before it, at its depth.
- An entry answers with an exit line per answer and fails with a fail line
  when it ends without one. It ends when its call unwinds, or when a call
  computing one of its arguments answers again, which is backtracking handing
  it another argument; the next row of its knowledge enters it again under the
  new head. `(big (pick))`, `pick` answering 1, 2 and 3, enters `(big 1)`,
  `(big 2)` and `(big 3)` as TSMeTTa's tracer does.

The first version entered a call once, and a property against the engine's
tracer found `(big (pick))` reading `(big 1) -> 2`: one call row stands for
every argument its backtracking tries.

## The recording underneath

Reading the record for the trace showed the recorder recording the grapher's
own questions: the settings the workspace reads before each call came out as
rows between two forms. The budget change pauses the recording while the
grapher asks anything ([a recording within its budget](2026-10-01-a-recording-within-its-budget.md)),
and the trace reads only the rows between a form and its end, as the drawing
does.

## Verification

`test/trace.test.ts` checks the video's two programs line for line, a call
entered again for each argument, a failing call, a call that changes a space,
a program's own bound saying how many rows it left out, and a refused form.
Its property generates programs from six families, a recursion, a branching
recursion, two functions recursing through each other, a call entered again
for each argument, a call answering nothing and calls answering booleans, at
sizes 0 to 6, and requires the trace to read line for line as TSMeTTa's own
tracer reads the same program. `test/cli.test.ts` checks the command's output
for a program of matches, its failure on a refused form, `index`'s one head,
and that a reader closing the pipe early, as `head` does, ends the command
with status 0 and nothing on standard error, where it had ended with status 1
and an `EPIPE` stack.
