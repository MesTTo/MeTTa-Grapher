# Stepping over a call

The request was a program read at two depths at once:

```metta
(= (foo $x) (+ $x 1))
(= (bar $x) (* (foo $x) 2))
!(bar 42)
```

`bar` is the subject, and `foo` is machinery: its answer is wanted, its equation
firing is not. Read at one depth, the drawing shows `(foo 42)` matching
`(= (foo $x) (+ $x 1))`, binding 42, becoming `(+ 42 1)`, and computing 43 —
five settled states between two terms the reader is following. Read at the
other, `(foo 42)` matches the equation, shows what it bound, and becomes 43.

## What decides it

The record is the run, unchanged. Everything a drawing shows is read off the
events of one native execution (`docs/journal/2026-09-29-one-recorded-run.md`),
and the call a reader wants stepped over ran exactly as it ran: what changes is
which of its events the walk turns into states. So the choice is a policy of the
analysis, read where every other bound on the explanation is read — before each
call — and it costs the engine nothing.

At the call's own equation firing, a stepped-over call keeps the three states
every firing keeps: the instance matching, the values moving into its variables,
and the bound instance. Then, instead of the body, the state that lands is the
answer the run reached. The four transitions a program's own `(= (foo $x) ...)`
takes are the four a reader wants: what fired, what it bound, and what it
answered, with nothing of how.

Two details are worth stating because they are not obvious from the pictures.

A body nobody draws has nowhere for a value to stand in it, so a stepped-over
firing carries no `carried` positions: the value leaves the call and lands in
the instance's holes, and the frame after it shows the call's place holding the
answer. The tests hold both.

A call whose subtree wrote to a space, a state or a token is drawn in full
however it is named. Folding it would take an effect out of the picture, and
there is no picture of a write that is not the write; the record marks an
effect's ancestors (`#effectful`), so this is one test at the call, and
`test/step-over.test.ts` holds it against `(= (put $x) (add-atom &self ...))`.

## A recursion is folded whole

The step the reader asked for is the call's, so everything the call did after its
equation fired belongs to it, however many calls that is. A recursion is the
case that says what that means: stepping over `fact` draws `(fact 3)` matching
its equation, binding 3, and becoming 6 — six settled states, where the run took
thirty-two, and none of `(- 3 1)`, `(* 3 (fact 2))` or the guard between them.
The same holds when the recursion runs through a head the setting does not name:
stepping over `fact` in `fact`/`helper` mutual recursion folds 44 states to 6,
because the `helper` calls were inside the call the reader folded. Naming the
INNER head is the other reading: stepping over `helper` only leaves `fact`'s
recursion drawn and folds each `(helper n)` into one step of its own.

One step per CALL, not one step per program. An argument is computed by the
caller before the call matches, so `(foo (foo 2))` is two calls and takes two
steps — the argument becomes 3, then the call becomes 6 — and neither body is
drawn. A call that answers NOTHING is the one place the fold does not happen:
there is no value to land in the call's place, and the run's own failure is
drawn as it happened, guard and all.

## What a program says, and what a press says

The policy is a program's own line, `(setting evaluation step-over)`, written
before the calls it governs:

```metta
!(add-atom &mettagrapher (= (setting evaluation step-over) ("foo")))
```

The names are strings because a setting is evaluated, and a list of symbols
would be evaluated too. `(foo bar)` calls `foo` and `bar`; a head this setting
names is one the program writes equations for, so the setting answered
`(partial setting (evaluation step-over))` for `(foo)` and a `+` type error for
`(foo bar)` [measured 2026-10-06, ai-tmp/stepover/probe-setting2.mjs]. Strings
are data and evaluate to themselves.

In the workspace the line can be written by pressing the drawing: Alt-clicking a
call's head adds the head to that line, before the program's first call, or
takes it out again, and the program is recorded anew. The press rewrites the
line TEXTUALLY, by the span `locatedForms` reads, so every other byte of the
source stays where the reader wrote it, comments included
[tested 2026-10-06: test/step-over.test.ts, "writes the program's own line
before its first call, and leaves the rest of the source alone"]. A drawing that
kept the choice to itself would lose it the moment the program was Shared, and a
reader could not see what changed; a program that says it can be read, copied
and undone.

## Verification

`test/step-over.test.ts` holds the drawing end to end: the same answers, no
frame of the body, the equation still drawn with the value it bound, one step
from `(* (foo 42) 2)` to `(* 43 2)` at `[1]` of the caller, a recursion folded
whole (`fact 3` answers 6 in six states where it took 32) including one folded
inside a call that is stepped INTO and one that runs through a head the setting
does not name, an argument's own call folded once rather than twice, each
alternative of a stepped-over superpose answering in its own single step, the
effect guard, and a name no call of which changes nothing. The setting is held through
`reduceProgram`, refused by name when the list it evaluates is not names, and
the press is held to the exact source it leaves.

In Chrome, `ai-tmp/stepover/gesture.mjs` presses `bar`'s head in the running
workspace: the source gains
`!(add-atom &mettagrapher (= (setting evaluation step-over) ("bar")))` before
`!(bar 42)`, the run goes from 12 settled states to 6, the notice says what
happened, and the same press again writes `()` and the body comes back. The
drawing of the collapsed step is the computed rewrite the 2026-09-30 ruling
gave: the call's root turns into the answer where it stood, with nothing
piling up.
