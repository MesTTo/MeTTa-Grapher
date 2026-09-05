# Issues found while working

One entry per defect met in passing, whether or not it was fixed here. Newest
first. A fixed entry keeps its diagnosis, because the diagnosis is the part that
is expensive to redo and the part a port has to carry across.

## A private helper silently shadowed another one 1,900 lines away

Status: fixed, 2026-09-05.

`pettagrapher/anim.py` already had `_held(handle: Space) -> list[Atom]` at line
2045, which reads the atoms out of a space and is called from `_defined_heads`
and from the field builder. Adding a second module-level `def _held(...)` for an
unrelated clamp rebound the name, so both call sites started passing a `Space`
to a five-argument numeric function.

What made it expensive: both call sites are wrapped in
`except (MettaError, ValueError, TypeError): continue`. The `TypeError` from the
arity mismatch was caught and skipped, so the atomspace came back EMPTY and the
failure surfaced as `frames[-1].frontier == []` in seven reduction tests — an
engine-looking symptom, in a different file, from a layout-only edit. Two
separate A/B runs against the pre-change tree pointed at the layout change and
were both correct and both useless, because the mechanism was a name.

The check that found it: `grep -n '_held\b' pettagrapher/*.py`, which shows two
`def`s. Worth running for any new private helper in a 4,000-line module.

Left standing: `except (MettaError, ValueError, TypeError)` around those reads.
`TypeError` there catches programming errors as if they were engine failures.
Pre-existing, and narrowing it is a separate change with its own evidence.

## The anchoring pass applied the maximum offset where it meant to apply none

Status: fixed, 2026-09-05. Full account in
`docs/journal/2026-09-04-transitions-that-say-what-the-rewrite-did.md`.

`_within` returned `wanted` when no region contained the form. The offset is
subtracted from every node, so that branch applied the largest available move
rather than none, and chained it. 3,467 nodes off a 3,011-wide stage on
`13-patrick_iterate_quad.metta`, one at x=12,418, camera down to 0.26.

The reason it was not obvious: the docstring described the intended behaviour
correctly ("left where the layout put it"), so reading the function did not
show the defect. Only the sign of the return value did.

## Three probe processes span at 99% CPU for two hours

Status: understood, 2026-09-05. No fix needed; a rule for probes.

An A/B probe that called `program_reduction` twice in one process hung. The
first arm completed and the second spun. `ai-notes/ai-pymetta-findings.md`
records the same thing: engine state accumulates across runs in one process, and
`gallery.render` already uses a separate session per program for this reason.

Two consequences for any measurement script:

- Run the engine ONCE and vary only the pure part. The fixed A/B does one
  `program_reduction` and two `frames_payload` calls over a deep copy, and takes
  30 seconds instead of not finishing.
- Use `python -u`. The first arm's result was sitting in a stdout buffer the
  whole time the second arm spun, so the output file looked empty and the run
  looked dead from the first line rather than the second.

## A stale copy of the whole package sits inside `ai-tmp`

Status: open.

`ai-tmp/flake-check/pettagrapher/` is a complete copy of the package from an
earlier flake check, and `ai-tmp/test_diag_order.py` imports from it. A bare
`pytest` collects that file, fails to import `_contractions` from the COPY's
`reduction.py`, and stops before running anything. `pytest tests` is unaffected.

It also means a stray `sys.path` order can import the frozen copy instead of the
working tree. Delete both when the scratch directory is next cleaned.
