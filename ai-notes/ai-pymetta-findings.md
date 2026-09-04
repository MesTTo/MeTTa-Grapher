# pymetta: defects and rough edges found while building pettagrapher

Everything below was measured on the checkout at
`/home/user/Dev/PyPeTTa1/PeTTa` (`41ad5e24`) on 2026-09-01, with
`/home/user/Dev/.venv-pypetta/bin/python`. Each entry gives the reproduction and
the observed output. Where I worked around something in pettagrapher, the
workaround is named so it can be deleted when the engine closes the hole.

Ordered by how much damage each one did, not by how hard it looks to fix. The
numbers are stable identifiers rather than ranks, so an item added later sits
where its damage puts it and keeps its own number.

## Status against pymetta 0.7.1, re-checked 2026-09-04

Every item below was re-run against the released `v0.7.1`, not against the
notes. What each check did is in `ai-tmp/verify_findings.py`,
`verify_findings2.py`, `verify_old.py` and `probe_workarounds.py`.

| item | status on 0.7.1 |
| --- | --- |
| 1 `derivation` writes through `speculative()` | FIXED, the scope leaves nothing |
| 2 `Space.copy()` does not rebind `&self` | FIXED, a write inside a copy stays there |
| 3 no way to remove one exact occurrence | FIXED, one `(p 1)` goes and `(p $x)` stays |
| 4 `parse` silently takes one form | FIXED, `parse("(a) (b)")` raises |
| 8 `speculative()` scope unusable | FIXED, it is a context manager |
| 10 `metta.Metta` | FIXED, `metta.MeTTa` |
| 11 `limits(timeout=)` misses scheduled work | FIXED, a 1s limit stops a 3s spawned sleep in 1.00s |
| 13 rolled-back transaction leaves an evaluation worse than cold | FIXED, 8.9s either way where it was over 900s |
| 15 trace refuses instead of truncating | FIXED in 0.7.0 |
| 16 `max_events` bounds the count, nothing bounds the memory | FIXED in 0.7.0, a store-cell bound holds the worst head at 0.38 GB at any count |
| 14 nothing published names a generated function | FIXED in 0.7.2, `(origin-of twice_Spec_[inc])` answers `(specialization twice)` |
| 17 `limits(inferences=)` does not bound `trace` | FIXED in 0.7.2, a 20,000 limit now stops it where 2,000,000 completes |
| 19 a spawning call blocks inside a transaction | FIXED in 0.7.2, a cross-thread wait refuses instead of hanging |
| 18 a derivation inside a `Space.copy` slows later derivations | OPEN, putting the copy back stops `11-strategy.metta` finishing in 150s where it draws in 2.1 |
| 20 a trace stopped by the INFERENCE limit discards its events | OPEN, and it is what fixing 17 exposed |

Re-checked against `v0.7.3` on 2026-09-04. Item 14's fix retired the one
predicate here that read an engine internal, and item 19's retired nothing
because a refusal still costs the head what a hang cost the program, so the
guard stays and now prevents a refusal rather than a hang.

Not re-checked: 6, the maths surface, which is a survey rather than a defect;
and 12, the segfault, which has not appeared in any of this session's corpus
walks but cannot be provoked deliberately.

Items 5, 7 and 9 are still true as written and are DESIGN rather than defects:
an unapplicable term answering itself is what `llms.txt` documents, engine
output bypassing `sys.stdout` has `m.capture()` as its door, and
`Space.children` is a name. They are left below for the reader who trips on
them, not as things to fix.

---

## 1. `Space.derivation()` writes through `speculative()`

**Severity: high. It silently ran every program's side effects twice.**

`speculative()` is documented as "Run each source against a snapshot and discard
its writes", and it does that for everything except `derivation`. I bisected
every call pettagrapher makes inside one speculative scope:

```python
with root.speculative():
    ...one of the following...
```

| call | `root.atoms()` afterwards |
| --- | --- |
| `copy().eval(query)` | `[]` |
| `copy().trace(query)` | `[]` |
| `eval_status(query)` | `[]` |
| `derivation(query)` | `['(p 1)']` |

with `query = !(add-atom &self (p 1))`.

So a tool that analyses a call inside `speculative()` and then runs it for real
applies the effect twice. pettagrapher draws the atomspace behind the program,
so every fact a program added appeared twice, which reads on screen as the whole
program drawn on top of itself.

**Workaround:** `anim.program_reduction` photographs every space before the
analysis and only runs the call afterwards if nothing changed
(`stored() == held`). It is written to stay correct whichever way this is fixed.

---

## 2. `Space.copy()` does not rebind `&self`

**Severity: high. One program's facts appear in the next program's drawing.**

```python
with s.copy() as c:
    c.eval(parse("!(add-atom &self (p 1))"))
    # c.atoms()  -> []            the write did not land in the copy
    # s.atoms()  -> ['(p 1)']     it landed in the base
# s.atoms()      -> ['(p 1)']     and outlived the copy
```

A second, freshly constructed `Space(metta_path=...)` sees `(p 1)` as well, so
`&self` is engine-global across handles rather than per-handle.

The practical effect: after rendering
`examples/ch02-programming-a-family-tree/04-the-whole-program.metta`, rendering
`examples/ch01-getting-started/01-hello.metta` drew it holding the five
`(parent ...)` facts it never mentions.

There IS one door that isolates and one that does not, which is the surprising
part. `Space.run` resolves `&self` to the space it is called on; `Space.eval`
resolves it to the ambient space:

```
run  : copy ['(leak a b)']   base []          isolated
eval : copy []               base ['(leak a b)']   leaked
```

Same source, same copy, opposite results. Nothing in either docstring
distinguishes them on this point. A caller holding Atoms rather than source
text has only `eval`, and re-rendering an Atom as text to reach `run` is
exactly the round trip a structural tool exists to avoid.

Making `eval` agree with `run` would close this item, item 1's practical damage,
and remove the need for the workaround below.

**Workaround:** `reduction.isolated` photographs every space on the way in and
puts them back on the way out. It has to restore by `clear()` and re-add rather
than by removing what appeared, because of item 3.

---

## 11. `limits(timeout=)` does not bound work the program scheduled

**Severity: high. It defeats the only bound the library offers.**

`examples/ch17-concurrency-and-the-loop/01-thread_lib.metta` has a head that
schedules work thirty seconds out, `(after 30 (inc 41))`. Analysing that
program with a three-second deadline armed takes thirty seconds, every time:

```
draw 0: returned after   29.6s, threads now 1
draw 1: returned after   29.5s, threads now 1
draw 2: returned after   29.0s, threads now 1
```

`Space.limits(timeout=3)` was in scope for each of those, ten times smaller
than the wait it was supposed to bound. The deadline bounds the engine's own
inference; it does not cancel or bound a timer the program started, and the
call waits for that timer to come due. Thread count is back to one afterwards,
so nothing leaks. The call simply cannot be bounded from the outside.

Each door is fine alone, which is what made this hard to see. `run` over the
whole program returns in 1.3s, and every head under `eval`, `trace` and
`derivation` returns or refuses in under a tenth of a second with the same
three-second limit armed. Only the whole program, where the scheduled work is
actually reached, overruns.

A corpus walk therefore stalls thirty seconds per rendering of such a program.
An earlier sweep with no deadline at all sat on this same program for over an
hour; I have not established that this timer accounts for all of that, only
that a deadline does not prevent it.

**Workaround:** none is possible in-process. `gallery.render` runs every
program in its own session with `start_new_session=True` and kills the process
GROUP on overrun, because a process-group kill is the only bound that reaches
work the program scheduled. This is R3 with a measurement attached.

---

## 12. The engine segfaults partway through a long corpus walk

**Severity: high. It takes the host process down, so no Python can catch it.**

Analysing the examples in one process, in path order, died with SIGSEGV on
`ch05-equations-and-evaluation/05-01-an-equation-is-a-rewrite/08-functionhead3.metta`.
That program is not the cause:

| what was run | result |
| --- | --- |
| `08-functionhead3` alone, three times, fresh process | fine |
| `07-functionhead2` (which refuses) then `08-functionhead3` | fine |
| reached after the preceding thirty-odd programs | SIGSEGV |

So it needs accumulated engine state, which I have not minimised further. It is
worth recording as it stands because it is a CRASH rather than an exception: a
tool cannot catch it, record it and carry on, and a walk that dies a third of
the way through loses everything after that point unless it writes results
incrementally.

**Workaround:** `gallery.render` already renders each program in a separate
process, so a crash costs one listed failure rather than the run. It now names
the signal, `the engine crashed: Segmentation fault`, because the previous
message, `the renderer exited -11`, read as a program the tool could not draw
rather than the engine dying underneath it.

---

## 3. There is no way to remove one exact occurrence

**Severity: medium. It rules out the obvious restore, and it is surprising.**

Every removal door matches by unification and takes the most general atom it
finds, not the one named. Given a space holding `(p $x)`, `(p 1)`, `(p 1)`,
`(q 2)`:

```
s.remove((p 1))  ->  ['(p 1)', '(p 1)', '(q 2)']     took (p $x)
s -= (p 1)       ->  ['(p 1)', '(p 1)', '(q 2)']     took (p $x)
del s[(p 1)]     ->  []                              drained all three p atoms
```

`__isub__` documents a multiset grain ("takes ONE occurrence per operand
element"), and it does take one, but it goes through the same
`metta_py_remove` predicate as `remove()`, so *which* one is decided by
unification. The Python-side change does not reach the selection.

If the intent is that `+=` and `-=` are inverses, this is not yet that: `s += a`
followed by `s -= a` can leave a space that is missing a different atom.

---

## 4. `metta.parse(source)` takes one form, and indexing the result is a trap

**Severity: medium. It cost me an hour and a wrong conclusion.**

Two forms raise, with the whole source echoed back rather than a position:

```
metta.parse("(a 1)\n(b 2)")
EngineError: Syntax error: Parse error in form: (a 1)
```

Worse, `parse` returns one `Expression`, and indexing an `Expression` yields its
children. So the natural-looking `parse(src)[0]` silently gives the head symbol:

```python
metta.parse("(exp 1.0)")      # -> (exp 1.0)
metta.parse("(exp 1.0)")[0]   # -> exp        the HEAD, not the form
```

`space.eval(parse("(exp 1.0)")[0])` therefore evaluates the symbol `exp`, which
answers `[exp]`, and I concluded the engine had no `exp`. It has one. The
combination of a list-shaped call, a single-atom return, and item 5 makes this
mistake easy to make and hard to see.

---

## 5. An unapplicable term evaluates to itself instead of refusing

**Severity: medium. A typo becomes an inert term rather than an error.**

```
s.eval(A("(nonsense-xyz 1)"))  ->  [(nonsense-xyz 1)]
s.eval(A("(sin 0.5)"))         ->  [(sin 0.5)]
```

There is no way to tell "this reduced to itself because that is its normal
form" from "nothing matched this head" at the call site. `eval_status` exists,
but the common path does not use it, so a misspelled operator flows onward as
data and fails somewhere unrelated.

---

## 6. The maths surface is uneven

**Severity: low, but it is invisible until you hit it.**

```
(exp 1.0)          -> 2.718281828459045
(pow-math 2.0 3.0) -> 8.0
(sin 0.5)          -> (sin 0.5)      unevaluated
(cos 0.5)          -> (cos 0.5)      unevaluated
(sqrt 2.0)         -> (sqrt 2.0)     unevaluated
(log 2.718281828)  -> (log ...)      unevaluated
```

`exp` and `pow-math` are there and `sin`, `cos`, `sqrt`, `log` are not, and by
item 5 the missing ones fail silently. pettagrapher needs a damped spring for
its motion law, so the trig goes through `py-call (math.sin $x)`; that works
well and is a fine answer, but the split is not discoverable.

---

## 7. Engine output bypasses `sys.stdout`

**Severity: low for a library, high for anything embedding it.**

A failing `!(test ...)` prints `is 2, should 3. ❌` and a passing one prints
`is 2, should 2. ✅`, and neither can be captured or suppressed from Python:

```python
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    s.run("!(test (+ 1 1) 2)")
buf.getvalue()   # ''   the line still appeared on the terminal
```

The write goes to file descriptor 1 directly, under Python's redirection. Any
tool that renders a corpus, or that speaks a protocol on stdout, has its output
interleaved with assertion chatter it cannot turn off.

A failing test additionally raises `AssertionFailure`, so the information is
already available through the exception; the print is a second, unsuppressable
channel for the same fact.

---

## 8. `speculative()` hands back a scope object that cannot be used

**Severity: low. It only costs one wrong first attempt.**

```python
with s.speculative() as spec:
    spec.eval(atom)     # AttributeError: 'ScopedExecution' object has no attribute 'eval'
    spec.run(source)    # AttributeError: ... no attribute 'run'
```

`ScopedExecution`'s only public attribute is `mode`. The `as` clause invites you
to use the yielded object, and the correct shape is to ignore it and keep using
the original space inside the block. Either yielding the space itself, or not
yielding anything, would remove the invitation.

---

## 9. `Space.children()` is about atoms, not spaces

**Severity: cosmetic.**

```
s.children()
TypeError: Space('&self') is a leaf atom and has no children
```

On a type whose neighbours are `space_names()`, `copy()` and `merge()`, the name
reads as "child spaces". The error message is good; the name invites the call.

---

## 10. `metta.MeTTa`, not `metta.Metta`

**Severity: cosmetic.** The import error suggests the fix, so this costs one
round trip. Noting it only because every other public name in the package is
ordinary Python casing.

---

## Risks, rather than defects

These are not bugs. They are places where the library's behaviour is defensible
but a caller can be caught out, and where a small change would remove a whole
class of mistake.

### R1. Engine-assigned names leak into anything that compares atoms as text

A stored equation's variables carry machine names, and they differ between two
reads of the same space:

```
before restore: (= (pg-kept $_1) (+ $_1 1))
after  restore: (= (pg-kept $_5) (+ $_5 1))
```

Same equation, and it still fires. But any caller that keys, caches, diffs or
hashes atoms by `str(atom)` sees a change that did not happen. pettagrapher
canonicalises through its own reader before comparing anything, which is fine
once you know; the risk is that nothing tells you until a diff is mysteriously
non-empty.

The same applies to generated SPACE names. `space_names()` returns
`&pyspace_1`, `&pyspace_2`, `&metta-space-1` and so on, and the counter advances
with use, so the same program run twice reports different names. Labelling a
drawing with one of those put a different name on the same picture every time it
was drawn. Anything user-visible has to be derived from what the program said,
never from the handle.

### R2. Nothing distinguishes a program's spaces from the engine's

`space_names()` returns `&metta` (the library), `&self`, whatever the program
bound, and whatever the caller's own tooling created, all in one flat list of
strings. There is no flag for "the program made this" or "this is engine
furniture". A tool that wants to show a program's spaces has to hard-code the
exclusions, which is exactly the coupling to engine internals a public API is
supposed to prevent.

A `Space.origin` or a `space_names(program_only=True)` would remove the guessing.

### R3. `limits()` is the only bound, and it is per call

`Space.limits(timeout=, inferences=)` works well: a corpus program that never
returns becomes a clean refusal in about eight seconds rather than hanging the
process. The risk is that it bounds one call, so a tool walking a corpus has to
re-arm it around every call and remember to. A space-level default that a call
could tighten would be harder to forget.

I then forgot it. A corpus sweep without `limits()` hung on
`examples/ch17-concurrency-and-the-loop/01-thread_lib.metta` and sat there for
over an hour with no output and no error, looking exactly like a slow run.
Nothing in the API surface suggests a bound is needed until a program takes one
forever, and the failure mode is silence rather than a refusal. A default would
have turned an hour into eight seconds.

Arming it is also not enough on its own: item 11 is a program that overruns a
three-second deadline by a factor of ten, because the deadline does not reach
work the program scheduled for later.

### R4. Effects are invisible before they happen

There is no way to ask "would evaluating this write anything?" without
evaluating it. `eval_status` reports how a term ended, not what it touched.
Anything that wants to analyse a call and then decide whether to apply it has to
run it and compare the space before and after, which is what pettagrapher now
does. An effect declaration on the operation registration (`EffectClass` already
exists for `op`) exposed through a query would make this a lookup instead of an
experiment.

### R5. The failure mode of an unknown head is silence

Covered as item 5 above, but worth restating as a risk because of how it
compounds: a misspelled operator becomes an inert term, that term flows into a
larger structure, and the error surfaces somewhere with no connection to the
typo. Every hour I lost to the library, I lost to some version of this. A strict
mode that refused an unapplicable head would have caught items 4 and 6 at their
source.

---

## 13. A rolled-back transaction leaves an evaluation worse than cold

**Severity: high. It is the reason a drawing looked like a hang.**

Measured 2026-09-03 on the checkout at `/home/user/Dev/PyPeTTa1/PeTTa`, on
`examples/ch18-performance/18-01-larger-workloads/02-holbenchmark.metta`'s first
call, `(test (with-pragma! ((max-stack-depth 100000000)) (let $temp (map-flat
(+ 1) (range 1000000)) (length $temp))) 1000000)`:

| what happened first | the same `space.eval` afterwards |
| --- | --- |
| nothing | 1.22s, 11,012,806 inferences |
| the call ran in a scratch space | 0.31s, 11,002,816 inferences |
| the call ran in a scratch space inside `space.transaction(fn)` that raised | did not finish in 900 seconds; still running at 100,000,000 inferences |

The third row is not a cold run: it is nine times the work of answering the call
and it does not stop. It also poisons a DIFFERENT call in the same program, so
it is not a per-call answer table. Reproduction:

```python
def undo():
    list(space.eval(target))
    raise RuntimeError("undo")
try:
    space.transaction(undo)
except RuntimeError:
    pass
list(space.eval(target))          # this is the run that does not come back
```

The answers are unchanged, so it is cost rather than corruption. What the
rollback removes is visible in the space: running that call adds two atoms,
`(= (map-flat_Spec_k5bz70z61... $f (cons $x $xs)) ...)`, which are the
specializer's own equations. `(table-clear-all)` afterwards changes nothing, so
SWI tabling is not what is lost.

`ai-tmp/probe_perturb.py` bisects it to the answering channel: after a
rolled-back `trace`, `derivation`, `collapse` or `hyperpose` the later
evaluation is 1.14-1.30s, the cold price.

This is the shape of a plan cache that survives the rollback of the plans it
points at, which is why PostgreSQL invalidates its plan cache on DDL rollback
and SQLite re-prepares a statement after a schema change. Either the derived
artifact is transactional with the clauses, or its cache entry carries a version
the rollback bumps.

**Workaround:** `reduction._translated` calls `Space.effect_plan` on the query
before the first rolled-back channel touches it, which translates the call and
follows its nested compiled calls without evaluating it. It costs 0.00s and it
is enough. `effect_plan` refuses some whole calls -- `(test (with-pragma! ...)
...)` is one -- so a refused term is retried on its children.

---

## 14. Nothing published says which names the engine generated

**Severity: medium. Half a drawing was engine bookkeeping presented as source.**

Evaluating a higher-order call makes the specializer store its generated
equation in the space, under a name like `twice_Spec_[inc]` or
`map-flat_Spec_k5bz70z61...`. Those atoms save and digest, so by the library's
own account they are space content -- but a tool that shows a program what it
holds has no way to say "the engine wrote this one".

`lib_reflect`'s `(origin-of ...)` answers `(equation $metta_exec:&self)` for a
specialization exactly as it does for the function it specializes
[`ai-tmp/probe_origin.py`]. `is-function` answers `False` for both.

19 of the 238 example programs hold them, and the fraction is large where they
appear: 40 of `ch08/15-roman.metta`'s 85 atoms, 17 of
`ch05/04-specialize.metta`'s 36 [`ai-tmp/probe_spec_corpus.py`].

**Request:** a published reflection over generated names -- the support graph
already distinguishes a `specialization` node from a `function` one, and
`lib_reflect` is where a consumer would look for it.

**Workaround:** `pettagrapher/analysis.pl` reads
`specializer:ho_specialization/3` directly. It is the one place pettagrapher
reaches past the published service list, and it exists only because there is
nothing on the list to reach instead.

---

## 15. `Space.trace` refuses at `max_events` rather than truncating

**Addressed 2026-09-03 in a PeTTa working tree, not yet committed.** `trace`
now answers the events it recorded up to the bound. `max_events=1` answers one
event where it used to raise. Items 15 and 16 below describe the behaviour
before that, which is what pettagrapher's own bound was chosen against; see the
note at the end of item 16 for what changed.

**Severity: low, but it costs all the detail rather than some.**

A trace that reaches the bound raises `EngineError: metta_trace_record/4: Not
enough resources: metta_trace_events(100000)` and answers nothing, so a caller
that asked for a bounded trace of a large program gets no trace at all rather
than the prefix it asked to be bounded to. A truncating bound, with the fact of
truncation on the result, would let a consumer show what it has.

---

## 16. `Space.trace`'s `max_events` bounds the COUNT, and nothing bounds the memory

**Severity: high. It took a 60 GB machine to 2 GB free.**

An event carries its term, and a term is as big as a program makes it, so the
memory a trace costs is `max_events` times a size nothing bounds. The events
are recorded on the Prolog side and are not on a stack SWI's `stack_limit`
covers, so nothing raises: the process grows until the OS refuses.

Measured 2026-09-03 on `examples/ch22-a-reasoner-you-can-serve/22-03-search/
02-tilepuzzle.metta`, tracing its one head:

| `max_events` | memory the trace added | outcome |
| --- | --- | --- |
| 5,000 | 0.06 GB | refuses in 0.2s |
| 20,000 | 0.95 GB | refuses in 2.3s |
| 50,000 | 5.77 GB | refuses in 13.4s |
| 100,000 | over 14 GB | process killed at a 14 GB `ulimit -v` |

Every row REFUSES with `metta_trace_record/4: Not enough resources:
metta_trace_events(N)`, which is the second half of the problem: the bound is
checked after the events have been recorded, so a trace that will refuse still
pays the full memory of the bound it is refusing at. A caller cannot ask "trace
this if it is cheap".

The same shape without pettagrapher: `m.trace(src, max_events=1_000_000)`, the
library's own default, on a `ch22` program reached 14.4 GB resident in one
process. Six of those running took a 60 GB machine to 2 GB free.

**What would fix it:** a memory bound beside the event bound, or a bound
checked as the events are recorded rather than after, or the streaming door
item 15 asks for -- any one of the three removes the failure.

**And the memory is never given back.** The trace runs inside a transaction
that is rolled back, the call answers no events at all because it refused, and
the process still holds it: 0.25 GB before the trace, 17.45 GB after it,
17.11 GB after `gc.collect()`, and 17.11 GB after a subsequent `(+ 1 2)`
[measured 2026-09-03, ai-tmp/probe_release.py]. There is nothing on the Python
side to collect -- the events list is empty. So this is not a spike a long
process rides out: an editor server that renders one such program holds those
seventeen gigabytes for the rest of its life.

A caller's only lever is `max_events`, and it is a poor one, because what a
program needs and what it costs are unrelated: `ch07/06-peano.metta`'s trace is
46,954 events and costs 4.42 GB, and a bound below that costs it 299 of its 302
frames while a bound above it costs nothing more. `02-tilepuzzle.metta` has more
events than any bound tried and pays the whole bound for nothing.

**Workaround:** pettagrapher keeps `max_events` well below PeTTa's 1,000,000
default, at a value chosen by measuring the corpus at 20,000, 50,000 and
100,000 with every render held to 6 GB resident.

**What the truncating trace does to all of this**, measured the same day
against the working tree that introduced it, at that 50,000 bound:
`02-tilepuzzle.metta`'s head costs 0.38 GB for 4,035 events where it cost
21.61 GB and refused; `ch18/04-peanofast.metta` 0.36 GB where it was killed
over 8 GB; `ch07/06-peano.metta` 0.40 GB for 12,477 events where it cost 4.42
for 46,954; `02-datastructures_fingertree.metta` 0.00 GB where it raised
MemoryError. So the bound stops being the only thing between a drawing and the
machine, and pettagrapher's choice of value wants re-measuring once this lands.

What is left after it is not the trace: rendering `04-peanofast.metta` peaks at
2.79 GB with every channel on and 2.68 to 2.79 with any one of them off. That
is the frames themselves, 305 of them holding terms 2,500 deep, and it is
proportional to what the program builds.

---

## 17. `Space.limits(inferences=)` does not bound `Space.trace`

**Severity: high. It is why item 16 has no workaround on the caller's side.**

Every other engine call this repository's consumer makes is bounded by the
inference limit, and it is the recommended bound because it is deterministic.
It does not reach `trace`. Measured 2026-09-03 on `ch22/02-tilepuzzle.metta`'s
one real head:

```python
with space.limits(inferences=2_000_000):
    space.trace(query, max_events=100_000)   # 21.61 GB, 56.7s, then refuses

with space.limits(inferences=200_000):
    space.trace(query, max_events=100_000)   # 21.61 GB, 56.2s, then refuses
```

Identical to the unbounded call. A caller that wants "trace this, but not past
what I can afford" has no way to say so, which is what makes item 16 a hazard
rather than an inconvenience.

---

## 18. A `Space.derivation` taken inside a `Space.copy` slows every later derivation

**Severity: high. It cost four corpus programs their whole drawing.**

Measured 2026-09-04 on `examples/ch16-.../11-strategy.metta`, which has 39
traceable heads and exactly one whose `effect_plan` reports a write, h27
`(gtry strategy-fail strategy-a)`. Deriving each head in order, and varying
only what is done to the heads before h38:

| earlier work on heads 0-37 | copies taken | h38's derivation |
| --- | --- | --- |
| none | 1 | 0.7s, 1 proof |
| twenty extra `Space.copy()`s | 21 | 0.7s, 1 proof |
| evaluating each of them | 1 | 0.7s, 1 proof |
| DERIVING each of them | 2 | 35.1s, InferenceLimitError |

Narrowing: heads 0-26 leave h38 at 0.7s, heads 0-27 take it to 35.7s, and h27
is the only one derived inside a copy. Deriving that same head directly, with
no copy, leaves h38 at 0.7s. So it is the copy around the derivation, not the
write, not the copy count, and not the known per-copy degradation of item 2.

`Space.limits(inferences=)` reaches the derivation but does not bound its TIME:
the poisoned head spends 37.8s reaching a 2,000,000 bound and 40.8s reaching a
200,000 one.

**Workaround:** pettagrapher no longer takes the copy. Over PeTTa's 238
examples that is 229 rendered / 17,468 frames / 9 refused / 1,529 seconds
against 233 / 18,880 / 5 / 1,184.

---

## 19. A call that spawns and awaits never returns inside a transaction

**Severity: medium. One example program could not be drawn at all.**

`space.transaction(fn)` is bound to the task that opened it. Work the engine
hands to another thread is not in that task, so a call that waits on a spawned
handle blocks forever inside one. Measured 2026-09-04 on
`examples/ch17-concurrency-and-the-loop/01-thread_lib.metta`: every head
evaluates in 0.0s directly, and inside a rolled-back transaction the run stalls
at `(let $f (spawn (inc 41)) (await $f))` and never returns
[ai-tmp/probe_txn_thread.py]. The same program runs in 1.35 seconds.

This is the evaluating twin of a known one: a traced hyperpose answers no
events at all inside a transaction. `par_any` and `par_race` are threaded and
DO complete inside one, so it is waiting on a handle rather than parallelism as
such.

`Space.effect_plan` names the case, reporting `thread_spawn` and
`thread_await`, which is what makes it detectable without running anything.

**What would fix it:** a transaction whose rollback covers work its own call
handed to a worker, or a refusal saying it cannot, rather than a block.

**Workaround:** pettagrapher isolates such a call by photographing the spaces
and putting them back instead of opening a transaction.

---

## 20. A trace stopped by the INFERENCE limit discards its events again

**Severity: high, and it is a regression against the released 0.7.1.**

0.7.0 made a trace that reaches its EVENT bound answer the prefix it recorded
rather than raise. A trace stopped by an inference limit answered its prefix
too, on the release. On the checkout's tip as of 2026-09-04 it raises and the
events go.

Measured with `examples/ch07-control-flow/07-05-recursion/06-peano.metta`'s own
head, `(length (collapse (demo-peano 300)))`, at `max_events=10_000`:

| engine | no limit | under `limits(inferences=2_000_000)` |
| --- | --- | --- |
| `v0.7.1` (98f67c55) | 1.9s, 10,000 events, `truncated=True` | 1.9s, **7,972 events, `truncated=True`** |
| tip (cd2fbb82 + uncommitted) | 2.1s, 10,000 events, `truncated=True` | 0.5s, **`InferenceLimitError`** |

Reproduction: `ai-tmp/probe_peano_trace.py`, which takes the engine to use in
`PG_PETTA`.

The event bound is unaffected on both -- a plain `max_events=10` truncates to
10 events either way -- so it is the inference path alone.

What it costs a consumer: pettagrapher draws that program with 302 frames on
the release and 4 on the tip, because 298 of them come from the trace. The
whole shape 0.7.0 removed for the event bound, paying for a bound and being
told nothing, is back on the other one.

---

## What worked well, for contrast

These are worth recording because I checked them specifically and they held:

- `speculative()` itself rolls back correctly, including on a copy and around a
  nested `copy()`. Item 1 is `derivation` alone, not the scope.
- `Space.rules` is a good API. A decorated generator's parameters become
  rule-local variables and its yields are ordinary matchable equations, so a law
  can be built with Python arithmetic over symbolic terms instead of formatting
  numbers into source text. pettagrapher's motion law is written this way.
- `space_names()` does what it says, including spaces a program bound, and
  `metta.space(name)` reaches each one. Reading a program's real space structure
  was straightforward.
- `py-call` reaches arbitrary Python cleanly and was the answer to item 6.
- `Space.limits(timeout=, inferences=)` bounds a runaway program properly; a
  corpus program that never returns turns into a clean refusal in about five
  seconds rather than hanging the process.
