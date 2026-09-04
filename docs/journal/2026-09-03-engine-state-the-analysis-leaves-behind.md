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

## 2026-09-03, fifth thread: the trace has no memory bound

Reported from outside: "somethiing is taking a crazy amoutn of ram". A 60 GB
machine was at 2 GB free.

Two causes, both mine. A probe raising `max_events` to PeTTa's own 1,000,000
default reached 14.4 GB in one worker with six running. And an ordinary corpus
render, `ch18-performance/...`, reached 27.6 GB on its own. Both killed.

Measured: the memory is the TRACE's, and it is the engine's rather than
Python's. With the trace channel disabled `ch22/02-tilepuzzle.metta` renders in
0.52 GB and produces the same 37 frames; with it enabled the process dies at a
14 GB limit. `tracemalloc` reports nothing before the death, and the failure is
`[FATAL ERROR: Could not allocate memory]` from inside SWI.

An event carries its term, so the cost is `max_events` times a size nothing
bounds. Worse, the bound is checked AFTER the events are recorded, so a trace
that will refuse still pays the full memory of the bound it refuses at.
`02-tilepuzzle`'s trace refuses at every bound tried and costs 0.06 GB at
5,000, 0.95 at 20,000 and 5.77 at 50,000.

Rejected: `resource.setrlimit(RLIMIT_AS)` as the measuring instrument, because
it bounds ADDRESS SPACE and SWI reserves far more of that than it resides in: a
6 GB `RLIMIT_AS` refused `ch07/06-peano.metta`, which peaks at 4.42 GB resident.
The first comparison of 20,000 against 100,000 was run under that cap and its
conclusion, that 20,000 draws more frames, does not survive the correction.
Measuring by RSS instead.

Measured directly, `06-peano.metta`, whose trace is 46,954 events: 3 frames and
0.26 GB at a 20,000 bound, 302 frames and 4.42 GB at 50,000, and the same 302
and 4.42 at 100,000. So a bound below its event count costs it 299 frames and a
bound above its count costs nothing more.

Open: which bound. It has to sit above what a program like peano needs and
below what makes a refusing trace ruinous. Three corpus sweeps at 20,000,
50,000 and 100,000, four workers, anything over 6 GB resident killed and
recorded, are running to decide it.

## 2026-09-03, sixth thread: predicting a trace's cost, and failing to

The obvious escape from the bound is to decline a trace pettagrapher cannot
afford before paying for it. The answer channel runs first and its inference
count is free to read, so the question was whether inferences predict the
trace.

Tried: measuring both over 77 programs and 173 heads with a completed trace ->
a trace records at most one event per 21.2 inferences, median 682. Two
promising points: `ch07/06-peano.metta` is 1,518,106 inferences and 46,954
events, `ch22/02-tilepuzzle.metta`'s h28 is 29,920,501 inferences and refuses
at 21.6 GB. A rule of `inferences > 21.2 x max_events` separates them and
touches only 18 of the corpus's 1,692 heads.

Rejected, because those 18 were then measured one at a time: SIX of them trace
successfully, and one of those, `ch21/04-nilbc.metta` h42, is 486,962,169
inferences and 3,918 events in 0.11 GB and 2.2 seconds. Its h41 is 102,401,751
inferences and 791 events. Of the eleven that refuse, ten refuse in under 0.72
GB and under 2.2 seconds. Exactly ONE head of the 1,692 is ruinous.

So inferences do not predict trace MEMORY. They predict how much the program
did, and the memory is how big its terms are, which is a different quantity
that nothing available reports. Revisit if PeTTa exposes an event's size, or a
trace that bounds its own memory.

Tried: `Space.limits(inferences=)` around the trace, which is what every other
channel is bounded by and what `reduction_trace` already wraps the trace call
in. It does not apply: `02-tilepuzzle` h28 consumed 21.61 GB and took 56
seconds under a 2,000,000 limit and the same 21.61 GB under a 200,000 limit
[ai-tmp/probe_trace_limits.py]. Filed as a PeTTa defect; the bound pettagrapher
already sets on that channel does nothing.

Decided: `max_events` is the only lever, and the value is chosen by measuring.

## 2026-09-03, seventh thread: the bound is 50,000

Measured, whole corpus, four workers, anything over 7 GB resident killed and
recorded:

| `max_events` | rendered | frames | refused |
| --- | --- | --- | --- |
| 100,000 | 229 | 16,527 | 9 |
| 50,000 | 231 | 18,744 | 7 |

No program renders at 100,000 and fails at 50,000. Two render at 50,000 that
were dying at 100,000, `ch08/02-datastructures_fingertree.metta` and
`ch22/02-tilepuzzle.metta`. The only frame difference is
`ch22/01-measure.metta` at +16, and that program calls `ws-sample!`, so its
frame count varies run to run whatever the bound.

Decided: 50,000. It is above the largest trace any corpus program NEEDS --
`06-peano.metta`'s 46,954 -- and it quarters what the one ruinous head spends,
5.77 GB against 21.61. `DEFAULT_MAX_EVENTS` lives in `reduction.py` beside the
channel it bounds, the way `gif.py` owns `DEFAULT_MAX_FRAMES`, and the
measurements are the comment above it.

Open: 5.77 GB is still a lot for one program, and the engine never gives it
back, so an editor server that renders `02-tilepuzzle` holds it for the rest of
its life. There is no bound below 46,954 that does not cost `06-peano` 299 of
its 302 frames, so this is where the two constraints meet. Revisit if PeTTa
gains a memory bound on the trace, or a trace that stops recording when it
knows it will refuse.

## 2026-09-03, eighth thread: the engine moved under the measurement

While the seventh thread's bound was being committed, another session changed
`Space.trace` in the PeTTa checkout this repository measures against: it now
TRUNCATES at `max_events` instead of recording past it and then refusing. That
is the change item 15 of `ai-notes/ai-pymetta-findings.md` asks for. It is
uncommitted in that tree, so nothing here is retuned to it, but what it does to
the measurements has to be recorded or the seventh thread reads as current when
it is not.

Re-measured under it, at the 50,000 bound this repository now ships:

| program | before | after |
| --- | --- | --- |
| `ch22/02-tilepuzzle.metta` h28 | 21.61 GB, refused | 0.38 GB, 4,035 events |
| `ch18/04-peanofast.metta` | killed over 8 GB | 0.36 GB |
| `ch07/06-peano.metta` h4 | 4.42 GB, 46,954 events | 0.40 GB, 12,477 events |
| `ch08/02-datastructures_fingertree.metta` | MemoryError | 0.00 GB |

So the seventh thread's reasoning is obsolete on its own terms: 50,000 was
chosen because peano NEEDED 46,954 events and the worst head cost 21.61 GB at
100,000, and under the new trace peano answers 12,477 at that bound and no head
costs gigabytes. Revisit the bound once that change is committed; the value is
not wrong, but the argument for it no longer describes the engine.

Two tests went with it. `test_evidence_a_channel_cannot_supply_costs_detail`
and its program-level twin forced a refusal with `max_events=1`, which is no
longer a refusal. What is under test is pettagrapher's handling of a channel
that cannot supply, not the engine's bound policy, so both now make the trace
refuse directly and do not care what a bound does.

Separately, and not the trace: rendering `04-peanofast.metta` peaks at 2.79 GB
with every channel on, 2.76 with the trace off, 2.68 with the derivation off
and 2.79 with the walk off [ai-tmp/probe_memory.py]. No channel accounts for
it. It is the frames themselves -- 305 of them holding terms 2,500 deep -- and
it is proportional to what the program builds rather than to anything this
repository chose. `02-datastructures_fingertree.metta` and
`05-matespacefast.metta` are the other two over 4 GB.

## 2026-09-03, ninth thread: the equation cell was never beside its call

Reported from outside, with a screenshot: an equation cell alone at the right
edge of the canvas, joined to the call it belongs to by a connector crossing
the whole picture.

Measured first, because a screenshot is one frame: over the corpus the equation
and its call are a median 29.5% of the stage apart and 90% of 4,612 placements
are more than a tenth of it apart [ai-tmp/sweep_gaps.py]. `anim`'s own account
of the drawing says the equation "gets a cell of its own beside that call". It
almost never is.

Checked against the pre-session tree first: the same program puts the cell at
x=3000 there and x=2928 here, so this is not today's work.

Traced the mechanism. The allocation gives the equation a room as a sibling of
the whole space, which is a column down one side, and at that point the two
rooms are ADJACENT -- 15 units apart in an 800-unit room. Then `_hugged` draws
each box around what it holds rather than the room it was given, the space's
contents fill only part of theirs, and nothing closes the gap that shrinking
opens: 1,359 units of empty canvas between a space box ending at 1,569 and an
equation at 2,928.

Rejected: translating the boxes after the fact and moving their contents to
match. The substitution arcs, the ghosts and the camera all carry positions,
and every one would have to be kept in step. Measured instead that a
substitution's endpoints land inside the final box, which means they are
derived from the FINAL node positions -- so moving the arrangement's centre
moves the whole picture of the equation and nothing else has to be told.

Rejected: placing the equation on a side that is FREE. Beside a call in a real
program nothing is free, and the first version of this moved nothing at all on
any corpus program because every candidate side was occupied.

Decided: put it where it belongs and let the rest give way. `remove_overlaps`
holds the call and the equation at `ACTIVE_WEIGHT` and moves everything else
the least it can, which is the same VPSC solver the forms inside a box are
separated with. The side is the one with the most stage between the call and
the edge, chosen once per call rather than per frame, because a cell that
changes sides between frames reads as movement the program did not make. Each
box is then taken from where its cells ended up.

A/B over the corpus on one engine, 4,612 placements against 4,705:

| | without | with |
| --- | --- | --- |
| median gap | 0.295 | 0.045 |
| p90 | 0.533 | 0.149 |
| worst | 0.820 | 0.338 |
| more than a tenth away | 4,147 (90%) | 940 (20%) |

No program newly fails and `ch21/04-nilbc.metta` stops failing. On
`ch05/04-specialize.metta` the widest gap falls from 1,359 units to 320 and the
drawing's whole extent from 2,678 to 1,729, so it is also drawn larger.

Open: 20% of placements are still more than a tenth of the stage away, and the
worst is 34%. Those are calls with no room on any side, where the solver moves
the equation as close as the rest of the drawing allows.

## 2026-09-04, tenth thread: the 20% that are still far, and a refinement that lost

The ninth thread left 20% of equation placements more than a tenth of the stage
from their call, worst 0.338. Instrumented the placement to find out which:
none of them fail to find a side. Every one is placed at exactly `BESIDE_GAP`,
44 units, from the call's RESERVED box.

The gap is that the reservation is the call at its widest, which is after the
rewrite has expanded it, and the equation is drawn before that.
`03-fibsmart.metta` reserves 518 units for a call never drawn wider than 210
while its equation is up, so 248 units of the gap are room the call has not
grown into yet [ai-tmp/probe_reserved.py].

Tried: measuring the call over just the frames where its equation is drawn, and
placing beside that. Per program it works -- `03-fibsmart`'s median gap falls
from 339 units to 185, `02-fib`'s from 370 to 286 -- and over the corpus the
median falls from 0.045 to 0.031 and the share over a tenth from 20% to 18%.
But the tail gets worse: p99 0.256 to 0.275 and the worst 0.338 to 0.432.

That tail is a defect in the attempt rather than a property of the idea: the
same narrowed size was handed to the OVERLAP solve, so `remove_overlaps` was
told a matched call is smaller than it will be drawn and pushed other cells
into room the call needs later.

Tried: separating them, the narrowed size deciding only how far beside the call
the equation goes and the reserved size still deciding what may be pushed where
-> worse than the baseline on every measure. Median 0.046, p90 0.178, worst
0.457, and 24% over a tenth against the baseline's 0.045, 0.149, 0.338 and 20%.
With the reserved size back in the solve, the equation is pushed out again and
the narrower step buys nothing.

Rejected, and reverted: neither spelling beats what is already committed. The
one that improves the median is unsound, and making it sound loses the
improvement. Revisit if the equation's position stops being one value per turn
-- the whole gap is the call's width varying frame to frame against a fixed
position, and only something that follows the call per frame closes it, which
is movement the program did not make.

## 2026-09-04, eleventh thread: the box the equation moved into

Checked the property the ninth thread's move could break and had not been
measured: that no box is drawn crossing another. A rule box INSIDE a space box
is containment, which is what the region tree says it is, so the check
separates that from a box sticking out of its space and from two spaces
touching.

Measured: without the move, 2 programs draw a box sticking out, worst 77,636
square units. With it, 49, worst 287,697. On
`ch08/13-patrick_iterate_quad.metta` the space box ends at x=1508 with its
equation reaching 1616.

The cause is in the move's own refit: each box is redrawn around the cells that
ended up in it, and a space's cells do not include the equation now sitting
beside one of its calls. So the space shrank away from a child it holds.

Decided: a space's box is the union of its own cells AND the boxes of the
regions that belong to it, pad and label included. Measured after: 2 programs,
worst 6,272 square units, and both of those are two SPACES touching rather than
anything sticking out -- so this also cleared the two that predate the move,
`ch20/07-translatorrule_refusal.metta` and `ch11/04-py_surface.metta`.

Placement is untouched by it: median 0.044 against 0.045, p90 0.150 against
0.149, worst 0.338 either way, 20% over a tenth either way.

## 2026-09-04, twelfth thread: the derivation's copy was costing four programs

Six corpus programs exceed the 120-second budget. Five of them RUN in under ten
seconds and one, `04-minimal_metta.metta`, in 0.02, so the cost is this
repository's rather than theirs.

Sampled `ch16/11-strategy.metta`: all 32 stack samples land on one line, the
`with space.copy()` inside `_derived`. Timing the copies said opening is free
and dropping cost 23.4 of a 90-second run, which left most of the time
unaccounted for -- it is in `copy.derivation(query)`.

`Space.limits(inferences=)` does bound the derivation, unlike the trace. It
just does not bound the TIME: head 38 spends 37.8 seconds reaching a 2,000,000
bound and 40.8 reaching a 200,000 one. So a tenfold tighter bound is the same
wall clock.

Bisected what makes it slow, by doing only one kind of earlier work on the
heads before it:

| earlier work on heads 0-37 | copies | h38's derivation |
| --- | --- | --- |
| none | 1 | 0.7s, 1 proof |
| twenty extra `Space.copy()`s | 21 | 0.7s, 1 proof |
| the answers channel | 1 | 0.7s, 1 proof |
| the derivation channel | 2 | 35.1s, InferenceLimitError |

Not accumulation either: deriving heads 0-26 leaves h38 at 0.7 seconds and
0-27 takes it to 35.7. h27 is `(gtry strategy-fail strategy-a)`, the ONE head
whose effect plan says it writes, so the only one derived inside a copy.

So a derivation taken inside a `Space.copy` makes a later derivation in the
same process fifty times slower, and it is the copy rather than the write:
deriving the same head directly through `_undone` alone leaves h38 at 0.7
seconds. Twenty copies with no derivation inside them do nothing, so it is
neither the copy count nor the known way `Space.copy` degrades per copy.

Decided: read the derivation directly, always. The copy's own justification is
gone anyway -- it was 32 seconds against 65 on `06-peano.metta` when it was
measured, and that program now costs 14.8 with it and 46.8 without, so the
trade is one program's 32 seconds against four programs that do not draw at
all.

Corpus both ways: 229 rendered / 17,468 frames / 9 refused / 1,529 seconds
becomes 233 / 18,880 / 5 / 1,184. `04-minimal_metta.metta`,
`11-strategy.metta`, `03-constructive_negation.metta` and `ch21/04-nilbc.metta`
newly draw; nothing newly refuses. Three of the five that remain are the
sweep's own 4 GB self-limit and render standalone, so what is actually left is
`01-thread_lib.metta` and `06-greedy_chess.metta`.

`_writes` and the `Space.effect_plan` call behind it were the copy's only
reader and went with it.

Open: `01-thread_lib.metta` still does not draw in 200 seconds and runs in
1.35. Not looked at yet.

## 2026-09-04, thirteenth thread: a call that spawns cannot be undone

`ch17/01-thread_lib.metta` was the last program timing out for this
repository's reasons rather than its own: it runs in 1.35 seconds and drew
nothing in 280.

Sampled: every sample in the answer channel's `eval`, inside `_undone`.
Confirmed by running the heads both ways -- every head evaluates in 0.0s
directly, and inside a rolled-back transaction it stalls at h13,
`(let $f (spawn (inc 41)) (await $f))` [ai-tmp/probe_txn_thread.py].

That is the same thing `_traced` already knew about a hyperpose and said so:
"a hyperpose's lanes run outside the task a transaction is bound to". A
transaction belongs to the task that opened it, the spawned worker is not in
it, and the await never returns.

The engine names the case itself. `Space.effect_plan` reports `thread_spawn`
and `thread_await` for that head, and `par_any` and `par_race` for the heads
before it -- which are threaded too and DO complete inside a transaction, so
the set is the two that wait on a handle rather than everything parallel.

Decided: one decision per call, `_spawns`, and one door, `_apart`, choosing
between the transaction and the photograph-and-restore that `_traced` already
used for a hyperpose. Every channel that runs the query goes through it: the
answers, the trace, the derivation, and both walks. Fixing only the answers
moved the stall to the trace, which is how it became clear it had to be all of
them.

`01-thread_lib.metta` now draws 355 frames in 11.15 seconds. Corpus: 233
rendered / 18,880 frames / 5 refused / 1,184 seconds becomes 234 / 19,241 / 4 /
1,030, nothing newly refused.

What is left is `06-greedy_chess.metta`, which does not RUN in 300 seconds
either, and three programs the sweep harness refuses at its own 4 GB
self-limit and which render standalone. So 237 of the 238 draw.

## 2026-09-04, fourteenth thread: brought up to pymetta 0.7.1

The checkout was already at `v0.7.1`, exactly `origin/main` and clean, so there
was nothing to pull. The work was what 0.7.0 changed underneath.

0.7.0 made `Space.trace` answer the prefix it recorded with `Trace.truncated`
set instead of raising, and gave it a second bound in cells of the engine's
store. Its changelog cites this repository's measurements as the reason. This
repository was reading `list(space.trace(...))`, which throws the flag away, so
a cut-short trace was drawn as a whole reduction with nothing said. It is read
as a `Trace` now and a prefix is reported as missing detail.

Re-derived the bound, which the seventh thread said wanted re-measuring. The
memory argument is gone: the head that once took over 14 GB stops at 4,035
events and 0.38 GB at any count from 10,000 to 1,000,000, because the store
bound stops it first. So the count decides detail alone. Corpus at three
values: 10,000 draws 234 programs and 19,243 frames in 1,234 seconds; 50,000
draws 234 and 19,241 in 1,338; 200,000 draws 232 and 18,932 in 1,288. Not one
program that renders at both differs by a frame between 10,000 and 200,000.

Decided: 10,000, which is the engine's own default. Keeping 50,000 would be a
second opinion about a number this repository can no longer show a reason for.

Re-ran every defect this repository has reported against the release rather
than trusting the notes. Ten are fixed, including two that shaped the design
here: `Space.copy()` now rebinds `&self`, and a rolled-back transaction no
longer leaves a later evaluation worse than cold -- `02-holbenchmark.metta`
draws in 8.9 seconds with the translate-first workaround and 8.9 without, where
it was over 900 seconds without.

Four are open, and the two found today were checked by putting the workaround
back: restoring the derivation's copy stops `11-strategy.metta` finishing in
150 seconds where it draws in 2.1, and removing the spawn guard stops
`01-thread_lib.metta` finishing in 150 where it draws in 10.1. Both stay.

Open: `_translated` is now a workaround for a defect that is fixed. It costs
0.00s and it also makes the drawing show the compiled path, which is the order
the engine itself uses, so removing it is a question about the drawing rather
than about the workaround. Not answered yet.

## 2026-09-04, fifteenth thread: measure against the release, not the tree

The engine this repository measures against is somebody's working checkout and
it moves. Between one sweep and the next, `ch07/06-peano.metta` went from 302
frames to 4, and the reflex was to blame the two changes in flight.

It was neither. Same pettagrapher code against two engines: 302 frames on the
released `v0.7.1` and 4 on the checkout's tip, where the trace raises
`InferenceLimitError` instead of truncating at the event bound -- which undoes
part of what 0.7.0 fixed. Three commits had landed there in half an hour, plus
uncommitted work.

Decided: measure against a pinned worktree of the release,
`git worktree add --detach` at `98f67c55`, which leaves their checkout
untouched. `ai-tmp/sweep_render.py` and `_render_pinned.py` take `PG_PETTA`.

A mistake worth recording, because it nearly stuck: the interleaved A/B that
retired `_translated` measured TIME and the shell only extracted the seconds,
so frames were never compared; and once the function was deleted the probe that
patched it silently became a no-op, so both arms of a later A/B ran the same
code. Re-run against the pinned release, `_translated` changes neither frames
nor seconds on `06-peano`, `07-pln_tuffy`, `09-nars_tuffy` or `04-nilbc`.

## 2026-09-04, sixteenth thread: two changes, verified against v0.7.1

Removed `_translated`. Every reason for it is gone on 0.7.1: the rolled-back
transaction no longer poisons a later evaluation, the compiled-path difference
it used to make is no longer there -- `ch20/06-translatorrule_fib.metta` draws
104 frames either way where it was 128 against 104 -- and the corpus timing
that seemed to favour it was load, not the workaround.

Constrained the equation to the room of the space its call belongs to. Growing
a space to hold an equation beside its call was bounded only by the STAGE, so
one space could grow into the next: `ch08/15-roman.metta` had no overlapping
boxes before that pass existed and had two spaces crossing afterwards, `&&&`
over `&^&` [ai-tmp/_overlap_one.py]. Rooms do not overlap, so staying inside
one is what keeps the boxes apart.

Measured over the corpus, against the pinned release:

| | boxes crossing | median gap | over a tenth away |
| --- | --- | --- | --- |
| before | 2 programs | 0.044 | 20% |
| after | 0 programs | 0.008 | 10% |

Zero is better than the 2 that predate the whole layout thread. The cost is one
program: `15-roman.metta`'s worst placement goes from 0.338 to 0.725, because
no side fits inside its space's room and the equation stays where the
allocation put it. A distant box reads as distant; a box crossing another reads
as broken.

Both changes together, against `v0.7.1`: 234 rendered / 19,241 frames / 4
refused / 1,242 seconds becomes 234 / 19,257 / 4 / 1,242. The only program
whose frames move is `ch22/01-measure.metta`, which calls `ws-sample!`.

## 2026-09-04, seventeenth thread: up to pymetta 0.7.3

Two releases on. Three of the four findings still open against 0.7.1 are fixed,
and one of the fixes had to be adopted rather than just noted.

`origin-of` names a generated equation since 0.7.2:
`(origin-of twice_Spec_[inc])` answers `(specialization twice)` where it used
to answer `(equation <module>)` exactly as the function it specializes did.
That was item 14, and its changelog entry cites the measurement from here.
Adopted: `analysis.generated` asks `lib_reflect` per name instead of reading
`specializer:ho_specialization/3` through Prolog, which retires the one
predicate in this repository that read an engine internal. It costs 20
microseconds a name, the answer is the same asked from any space, and the
drawing is unchanged -- 522, 303 and 1,208 frames on the three programs holding
the most specializations, with no generated name in any payload.

`limits(inferences=)` and `limits(timeout=)` bound a trace since 0.7.2, which
was item 17. And a cross-thread wait inside a transaction refuses instead of
hanging, which was item 19; the guard here stays, because a refusal still costs
the head what the hang cost the program.

Item 17's fix is what exposed item 20. The bound now reaches the trace, and a
trace it stops answers NOTHING rather than the prefix it recorded -- the same
shape 0.7.0 removed for the event bound, on the other bound. Measured on
`06-peano.metta`'s own head: 7,972 events and `truncated=True` under a
2,000,000-inference limit on `v0.7.1`, `InferenceLimitError` on 0.7.3.

Decided: the trace is not read inside that limit any more. `max_events` bounds
the RECORDING and answers what it recorded, which is the bound that behaves;
the inference limit still holds every other channel. Corpus on 0.7.3: 234
rendered / 18,245 frames / 4 refused / 981 seconds becomes 234 / 19,207 / 4 /
1,071. Six programs gain and none loses -- `06-peano.metta` 4 frames to 302,
`ch22/07-pln_tuffy.metta` and `ch22/09-nars_tuffy.metta` 9 to 305 each. The 90
seconds is the trace running where it used to be cut off.


## 2026-09-04, twelfth thread: the equations that find no side at all

The tenth thread said "none of them fail to find a side". That was true of the
programs it looked at and is not true in general: `!(fact 3)` is a 332x362 call
and a 274x262 equation inside a 586x423 space, so every one of the four
candidate sides comes out negative and `_roomiest_side` answers None. The
equation then stays where the allocation put it, which for that program is a
column 548 units away, and the body has to cross all of it to replace the call.

This is NOT the tenth thread's rejected refinement. That one narrowed the
call's SIZE, which improved the median and lost the tail because the same
narrowed size went to the overlap solve. This changes only the ROOM an equation
is allowed to look in when nothing fits inside its call's space: the stage,
with `_refit` growing the space around the result and the solver moving what
was in the way.

Measured A/B on the same 25 programs, 505 placements each arm, gap as a
fraction of the stage [ai-tmp/gap_ab.sh, ai-tmp/_gap_one.py]:

| | median | p90 | p99 | worst | over a tenth |
|---|---|---|---|---|---|
| as committed | 0.002 | 0.297 | 0.334 | 0.346 | 28% |
| looking at the stage | 0.009 | 0.239 | 0.290 | 0.334 | 27% |

Better on every tail measure, which is the one the tenth thread could not move,
and the median cost is 7 thousandths of a stage. Per program 6 better, 1 worse
(`04-thin_forms` 0.149 -> 0.154).

Decided: keep it. The tenth thread's rejection stands for what it rejected.

Open, and recorded so it is not tried again blind: this does not make the pair
adjacent. `!(fact 3)` still places the equation beside a box the call has not
grown into. The tenth thread already established that closing that needs the
equation to follow the call per frame, which is movement the program did not
make. What changed today is the camera: `_acting` frames the call and the
equation it is matching when the whole drawing would be unreadable, so the
distance costs less than it did. Framing them together whenever they are both
on screen, not only below the threshold, is the next thing to try.
