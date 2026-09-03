# Engine state the analysis leaves behind
Goal: a program pettagrapher can draw must still be a program the engine can
run, and what the drawing shows must be what the program says.
Constraint: each analysis channel must see its own writes and no one else's,
which is what the rolled-back transaction in `_undone` is for, and that cannot
be given up.

## 2026-09-03

Four corpus programs exceeded the 120s sweep budget, and the standing
explanation for them was PeTTa's wire cost on deep terms. That was measured on
`04-peanofast.metta` only and it does not hold for the others.

Tried: splitting run time from drawing time per program ->
`02-holbenchmark.metta` runs in 1.99s and does not draw in 200s;
`03-superpose_primes.metta` runs in 0.13s and does not draw in 200s. So the
cost was pettagrapher's, not the wire's.

Tried: `py-spy dump` on the live process -> `Permission Denied`, ptrace_scope.
`faulthandler.dump_traceback_later(20, repeat=True)` needs no privileges and
every one of seven samples was the same frame, `anim.py`'s `ran` inside one
`Space.eval` that never returned. Not slow drawing: one engine call.

Tried: the same call with and without the analysis in front of it
[ai-tmp/probe_ran_cost.py] -> all four of `02-holbenchmark`'s calls evaluate in
1.85s together with no analysis; after the analysis has run, the first one does
not return in 117s.

Tried: bisecting the analysis channel by channel [ai-tmp/probe_perturb.py] ->
after `hyperpose`, `collapse`, `trace` or `derivation`, a later ordinary
evaluation costs 1.14-1.30s, the same as cold. After the ANSWER channel it does
not return. Narrowing that: the answer channel run in the scratch WITHOUT the
rollback leaves the later evaluation at 0.33s, and run in the outer space
without a scratch, 0.32s. The rollback is the whole difference.

Measured: cold 1.22s / 11,012,806 inferences; warm 0.31s / 11,002,816; after a
rolled-back run, still running at 100,000,000 inferences and not finished in
900 seconds. Worse than cold, not merely cold.

Tried: the same rolled-back analysis followed by a DIFFERENT head -> also does
not return, so it is not a per-call answer table. Running the real call FIRST
and analysing after -> real 1.72s, analysis 0.41s, next head 0.33s, all fast.

Rejected: `(table-clear-all)` after the rollback, because it changed nothing
(SWI tabling is not what is lost). Revisit if PeTTa moves specialization state
into tables.

Rejected: dropping `_undone` from the answer channel, because the docstring's
claim held when tested. Without it `06-peano.metta` h4 records 0 trace events
instead of 46,954 (the trace then runs past its `max_events` bound and refuses)
and `07-functionhead2.metta` h0 raises `the declaration (dispatch-policy small
NoMatchEnum NoMatchFail) does not fit its declared kind`, which is two channels
writing one declaration. Revisit if PeTTa gives a channel its own answer table.

Rejected: reordering `ran(form)` before the analysis, because the analysis then
observes the call's own writes; the `dispatch-policy` failure above is what
that looks like for a self-declaring program.

Found the mechanism by asking which space moved: evaluating a pure call adds
two atoms to `&self`, `(= (map-flat_Spec_k5bz70z61... $x (cons $h $t)) ...)`.
The specializer writes its specialized equations into the space as ordinary
atoms. A rolled-back transaction removes them and leaves something durable that
stops them being rebuilt.

Decided: translate the call OUTSIDE the transaction before any channel rolls
back. `Space.effect_plan` translates and follows nested compiled calls without
executing the target, so warming can never apply an effect. It costs 0.00s.
`02-holbenchmark` then evaluates in 0.36s and `03-superpose_primes` in 0.01s.

`effect_plan` refuses some whole calls -- `(test (with-pragma! ...) ...)` is
one -- and the refusal is per term, so a refused term is retried on its
children: six of `03-superpose_primes`'s eight subterms plan and that is
enough. A term nothing can plan is left alone.

Corpus, 238 programs at a 120s budget: 225 rendered / 16,442 frames / 9
timeouts before, 227 / 18,355 / 7 after. `02-holbenchmark` and
`03-superpose_primes` newly render; nothing newly refuses. `02-soft.metta`
regains 163 frames and `06-pln_roman.metta` gains 267, both of which had been
losing detail to the same cause.

`06-translatorrule_fib.metta` falls from 128 frames to 104, and that is the
right number: the program's whole point is `!(add-translator-rule! compilefib)`,
translating first is the order the engine itself uses, and the 24 frames lost
were steps of a path the compiled program does not take. Both spellings answer
`is 2310, should 2310`.

`06-greedy_chess.metta` still exceeds the budget and its own raw run does not
finish in 300 seconds, so the budget is refusing a long program rather than a
slow drawing.

Open: PeTTa leaves the engine in a state worse than cold after a rolled-back
transaction that was the first to translate a call. Reported as a feature
request; the warm-up is pettagrapher's side of it.

## 2026-09-03, second thread: what the drawing claims the program says

The specialization equations found above are stored in the space, so they were
being drawn as though the program had written them.

Measured: 19 of the corpus's 238 programs hold them, and the fraction is large
where they appear -- 40 of `15-roman.metta`'s 85 atoms, 17 of
`04-specialize.metta`'s 36, 6 of `02-holbenchmark.metta`'s 14. On
`02-holbenchmark` a generated name appeared 375,082 times in the frame payload.

Rejected: matching the generated NAMES by shape. `engine/specializer.pl` gives
three shapes (`_Spec_[`, `_Spec_k`, `metta_Spec_h`) and they are gate-tested,
but the drawing should not be reading a naming convention.

Rejected: `lib_reflect`'s `(origin-of ...)`, which answers
`(equation $metta_exec:&self)` for a specialization exactly as it does for the
function it specializes [ai-tmp/probe_origin.py]. PeTTa publishes no reflection
over generated names.

Decided: read `specializer:ho_specialization/3`, the engine's own table,
through a Prolog predicate in `pettagrapher/analysis.pl`, and withhold from the
field any equation whose DEFINED head is a name in it. The generated names fall
to 0 in the payload and the frame counts do not move (1208, 303, 522, 29 on the
four programs that hold the most).

Open: that table is not on PeTTa's published service list, so this is the one
place pettagrapher reaches past it. A published reflection over generated
names would replace it.

## 2026-09-03, third thread: what a token IS

`color.role_of` kept its own regular expression for "is this text a number".

Measured: over the 8,624 distinct tokens in the corpus, it disagreed with the
engine's reader on 13, in both directions. `1.0e-9` and `1.0e-12` are numbers
the engine reads and pettagrapher drew as plain symbols; `42.`, `3.`, `0.` and
seven more are symbols the engine reads and pettagrapher drew as numbers
[ai-tmp/probe_token_drift.py].

Decided: read the classes from `metta_reader_token_class/3`, which llms.txt
names in the service list, through the same `analysis.pl`. It answers the four
shipped rows and anything a program added with `register-token!`. Disagreements
over the same 8,624 tokens: 0.

## 2026-09-03, fourth thread: where a program's imports point

Four corpus programs refused outright on their own `!(import! &self ...)`, and
six more lose a head to it, ten head-losses in all
[ai-tmp/probe_skip_reasons.py]. Some of those name a path written against the
repository root (`./examples/ch07-.../02-fib.metta`) rather than the file's own
directory, so they are a different case and are not expected to move. The cause is that pettagrapher is
handed SOURCE TEXT, and text has no directory, so the engine falls back to the
process's.

Tried: `os.chdir(path.parent)` -> works, all four run. Rejected: the editor
server is an HTTP server and the process directory is one piece of state shared
by everything in it, including Python's own file handling. Revisit never; the
next line is better.

Decided: assert `filereader:working_dir/1` around the run. The engine exports
it and its own export list says what for -- "the relative-path base a parity
driver asserts from outside" [engine/filereader.pl:238-242] -- and a tool that
draws a file is such a driver. `asserta` with a matching `retract` is how the
engine's own `push_working_dir/1` and `pop_working_dir/0` nest.

All four draw: 306, 5, 11 and 10 frames.

The three callers that know a path pass it: the GIF renderer through
`reduction_svgs(source_directory=)`, the gallery from the example it is
rendering, and the editor server from the slug the client now sends with its
trace request. A buffer nobody opened from the corpus sends no slug and keeps
the engine's default, which is the right answer for text that has no file.

Not a race: the server runs its engine on `m.pool(workers=1)` and every request
is submitted to it, so the push and its pop cannot interleave with another
request's.

Open: PeTTa publishes `current_working_dir/1` for READING the base and nothing
for setting it. Asserting the exported dynamic is what the CLI does, but a
host-facing door would be better.
