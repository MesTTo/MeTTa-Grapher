# Unwound calls are swept at a row, not in an undo goal

A user ran Nil and Zar's dependent-type backward chainer over `demo0.mm` in the
workspace. Its recording outgrew the engine (a separate change bounds that),
and while bounding it a second fault came to light: a recording could change
the program it recorded.

## What happened

The recorder learns that backtracking undid a call from a native watermark,
`'$grapher_live'`, which `b_setval` restores. Every call above the watermark
has unwound. The recorder swept those calls, writing one `unwind` row each and
relinking its pending list, from an `undo/1` goal registered at every call.

SWI runs undo goals in a batch "on the first opportunity after backtracking";
its documentation's model use is `erase(Ref)`
([undo/1](https://www.swi-prolog.org/pldoc/man?predicate=undo/1)). The sweep
did more than that: it wrote rows and relinked a list, and so it could bring
on a garbage collection there. A collection in that goal changed the program.

The evidence, each run recording the Medium test of the demo on the 83dcaa7
build and comparing every answer group with a plain run of the same source:

| Collection forced | Groups answered as the engine does |
|---|---|
| none | 8 of 8 |
| at every MeTTa `match`, no recorder | 8 of 8 |
| at every `match`, recorder installed | 8 of 8 |
| at the start of the occurrence attribute's hook | 8 of 8 |
| at every recorded row of one kind, for `storage`, `linked`, `call`/`exit`, `matching`, `taken`, `form` | 8 of 8 each |
| at every recorded `unwind` row | 7 of 8 |
| at the start of the undo goal | 7 of 8 |
| at a call's entry, just before the same sweep | 8 of 8 |

The failing group read `(>=)/2: Arguments are not sufficiently instantiated`:
the demo's `fromNumber` saw an unbound depth. On the Easy test the engine
crashed with `memory access out of bounds` after 636 ms. Without forcing, the
collection's timing decided the outcome, which is how it was found: recording
variants that did different amounts of work failed at different forms.

## The fix

Rows are written only at call ports. `emit/2` sweeps the unwound calls before
writing its own row, and `finish` sweeps once more. Nothing is recorded between
a backtrack and the next row, so the unwind rows keep the place and the
identities they had when the undo goal wrote them; the undo registration then
does nothing the sweep does not, and is removed.

One ordering rule carried over: a row is stored before its identity is bound,
since binding it can wake a frozen link (`child_return/2`) whose own row must
name a row already there. A first version bound the identity first, and 13 of
the 105 catalog examples recorded a link before the call it names.

The undo goal did one more thing, which a first version lost: a run's last
calls unwind as its query ends, and it recorded them there, in the engine the
program ran in. `finish` runs in another engine. SWI's global variables belong
to their engine, so the watermark and the run's epoch are absent there, while
the recorded database and the flags are shared; and the pending calls were a
list linked into a global variable, gone with the query's stacks. So the last
calls had no terminal event (`test/record-analysis.test.ts`, "runtime
alternatives split by native exit before any equal result lands": "recorded
invocation 1 has no terminal event"). The pending calls are now a stack in the
recorded database, newest first, and `finish` records every call still on it
as unwound: the run is over, so every one has. They come out as they did from
the undo goal, after the run's last row and newest first.

## Rejected on the way

Replacing every non-copying global link (`nb_linkval`, `nb_linkarg`) with its
copying form stopped the engine crash but not the wrong answer, and taking the
occurrence attribute off the program's tokens changed nothing. Both were
suspects because they hold the program's own terms; neither is the fault.

## Verification

`test/record-program.test.ts`, "a garbage collection at every sweep of
unwound calls leaves each form's answers as the engine gives them", records
the demo's Easy test through `recordProgram` with `garbage_collect` wrapped
round the sweep. It fails on 83dcaa7 and passes here. Forcing the collection
in `emit/2` instead, or recording through `recordSource` without form
callbacks, passed on the old recorder too, so neither made a test.

Recording each catalog example with the 83dcaa7 recorder and with this one,
103 of the 105 record row for row alike; the other two differ only in the
value `(random-int 1 6)` and `(current-time)` returned. The recorder's own
suites pass whole: `record-analysis`, `record-program`, `record-run`,
`record-effects`, `program` and `reduction`.
