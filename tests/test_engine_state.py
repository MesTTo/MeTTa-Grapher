"""Purpose: prove that pettagrapher leaves the engine able to run the program
it is drawing, and that what the engine writes for itself is not drawn as
something the program says.

Guarantees: translating a call before the rolled-back channels touch it costs
the program nothing and executes nothing; a call the engine refuses to plan
whole has its subterms planned instead; a specialization the engine mints
while the program runs is named by the engine and kept out of the field, while
every equation the program itself wrote stays in it; a program that came from
a file resolves its own relative imports against that file's directory, which
is put back when the program is done; and the derivation is read without a
copy, because a derivation taken inside one slows every later derivation in
the process.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_engine_state.py -q; commit=WORKTREE]
"""

from __future__ import annotations

from metta import S, Space, parse

import pettagrapher as pg
from pettagrapher import analysis, reduction
from pettagrapher.analysis import relative_to
from pettagrapher.anim import _engine_written, _field, program_reduction
from pettagrapher.reduction import _translated, isolated

#: A higher-order call, which is what makes PeTTa's specializer mint an
#: equation of its own and store it in the space beside the program's.
SPECIALIZING = """
(= (twice $f $x) ($f ($f $x)))
(= (inc $x) (+ $x 1))
!(twice inc 5)
"""


def test_translating_a_call_first_writes_nothing(metta):
    """The warm-up is a translation, so it cannot apply the program's effects.

    This is the whole reason `Space.effect_plan` is the door: the call has to
    be translated OUTSIDE the rolled-back channels, and it must not run.
    """
    with isolated(metta) as space:
        space.run("(= (remember $x) (add-atom &self (seen $x)))")
        call = parse("(remember 1)")
        before = space.digest()

        _translated(space, call)

        assert space.digest() == before
        assert not any(str(atom).startswith("(seen") for atom in space.atoms())


def test_a_call_the_engine_cannot_plan_whole_has_its_parts_planned(metta):
    """A refusal is per TERM, so the calls inside a refused term still warm.

    `(test (with-pragma! ...) ...)` is the shape the engine declines, and
    declining it must not cost the warm-up of the calls it contains.
    """
    with isolated(metta) as space:
        space.run("(= (double $n) (* 2 $n))")
        whole = parse("(test (with-pragma! ((max-stack-depth 1000)) (double 4)) 8)")
        planned = []
        original = space.effect_plan

        def watched(target):
            answer = original(target)
            planned.append(str(target))
            return answer

        space.effect_plan = watched  # type: ignore[method-assign]
        try:
            _translated(space, whole)
        finally:
            del space.effect_plan

        # Whether the whole call plans is the engine's business; that the
        # inner one is reached either way is pettagrapher's.
        assert any("double" in seen for seen in planned), planned


def test_the_engine_names_what_it_generated(metta):
    """The specialization table is the engine's, and it answers the name."""
    with isolated(metta) as space, space.capture():
        space.run(SPECIALIZING)

        minted = analysis.generated(space)

    assert minted, "a higher-order call should have minted a specialization"
    assert all("_Spec_" in name or "metta_Spec_" in name for name in minted), minted


def test_a_generated_equation_is_not_drawn_as_the_program(metta):
    """The field is what the program says, not what the engine wrote for it."""
    with isolated(metta) as space, space.capture():
        space.run(SPECIALIZING)
        minted = analysis.generated(space)
        held = [str(atom) for atom in space.atoms()]
        drawn = [str(atom) for _key, atom, _where in _field(space)]

    assert any(
        any(name in atom for name in minted) for atom in held
    ), "the space should be holding the generated equation"
    assert not any(
        any(name in atom for name in minted) for atom in drawn
    ), drawn
    # And the program's own two equations are still there.
    assert any("twice" in atom and "_Spec_" not in atom for atom in drawn), drawn
    assert any("inc" in atom and "_Spec_" not in atom for atom in drawn), drawn


def test_only_a_generated_head_is_withheld():
    """An equation is judged by the name it DEFINES, not by mentioning one."""
    generated = frozenset({"twice_Spec_[inc]"})
    mints = parse("(= (twice_Spec_[inc] $x) (inc (inc $x)))")
    calls = parse("(= (thrice $x) (twice_Spec_[inc] $x))")

    assert _engine_written(mints, generated)
    assert not _engine_written(calls, generated)
    assert not _engine_written(mints, frozenset())
    assert not _engine_written(S.plain, generated)


def test_a_specializing_program_still_draws_its_own_reduction(metta):
    """Withholding the engine's equations costs the animation nothing."""
    with isolated(metta) as space, space.capture():
        frames, queries, _skipped, _boundary = program_reduction(space, SPECIALIZING)

    assert frames
    assert [str(query) for query in queries] == ["(twice inc 5)"]
    assert not any(
        "_Spec_" in str(head) for frame in frames for head in frame.frontier
    ), "a generated name should not reach the drawing"


def test_a_program_without_a_file_keeps_the_engine_default(metta):
    """Source text has no directory, and saying so is not the same as lying."""
    with isolated(metta) as space:
        held = space.digest()
        with relative_to(space, None):
            pass
        assert space.digest() == held


def test_a_relative_import_resolves_against_the_program_s_own_directory(
    metta, tmp_path
):
    """The whole point: a program that imports its neighbour finds it."""
    (tmp_path / "neighbour.metta").write_text("(= (borrowed) 7)\n", encoding="utf-8")
    program = tmp_path / "main.metta"
    program.write_text("!(import! &self neighbour)\n!(borrowed)\n", encoding="utf-8")
    source = program.read_text(encoding="utf-8")

    with isolated(metta) as space, space.capture():
        try:
            program_reduction(space, source)
            reached = True
        except ValueError:
            reached = False
    assert not reached, "a relative import should not resolve without its directory"

    with isolated(metta) as space, space.capture(), relative_to(space, tmp_path):
        frames, _queries, _skipped, _boundary = program_reduction(space, source)
    assert frames


def test_the_base_is_put_back_when_the_program_is_done(metta, tmp_path):
    """A base pushed for one program must not decide the next one's imports.

    A SECOND module, because an import the engine has already performed is
    served from its own marker and never resolves a path again.
    """
    (tmp_path / "first.metta").write_text("(= (one) 1)\n", encoding="utf-8")
    (tmp_path / "second.metta").write_text("(= (two) 2)\n", encoding="utf-8")

    with isolated(metta) as space, space.capture():
        with relative_to(space, tmp_path):
            program_reduction(space, "!(import! &self first)\n!(one)\n")
        try:
            program_reduction(space, "!(import! &self second)\n!(two)\n")
            still_resolving = True
        except ValueError:
            still_resolving = False

    assert not still_resolving, "the base outlived the program it was pushed for"


def test_the_derivation_is_read_without_a_copy(metta):
    """A derivation taken inside a `Space.copy` makes every LATER derivation in
    the process far slower, so this channel takes none.

    The copy used to be the faster half of a trade for a query that writes.
    What it costs now is four corpus programs that do not draw at all against
    the one that pays.
    """
    taken = []
    original = Space.copy

    def counted(self, *args, **kwargs):
        taken.append(self)
        return original(self, *args, **kwargs)

    with isolated(metta) as space, space.capture():
        space.run("(= (remember $x) (add-atom &self (seen $x)))")
        call = parse("(remember 1)")
        Space.copy = counted
        try:
            proofs = reduction._derived(space, call)
        finally:
            Space.copy = original

    assert proofs is not None
    assert taken == [], "the derivation channel took a copy"
    # And it still leaves nothing behind, which is the transaction's job.
    assert not any(str(atom).startswith("(seen") for atom in space.atoms())


def test_a_call_that_spawns_is_isolated_without_a_transaction(metta):
    """A transaction belongs to the task that opened it, and a spawned worker
    is not in that task, so a call that waits on one never returns inside one.

    `ch17/01-thread_lib.metta` drew nothing in 280 seconds for a program that
    runs in 1.35 because of this.
    """
    with isolated(metta) as space, space.capture():
        space.run("!(import! &self (library lib_thread))\n(= (inc $x) (+ $x 1))")
        spawning = parse("(let $f (spawn (inc 41)) (await $f))")
        plain = parse("(inc 41)")

        assert reduction._spawns(space, spawning)
        assert not reduction._spawns(space, plain)

        # And it answers, which it does not inside a transaction.
        answers = reduction._apart(
            space, True, lambda: [str(a) for a in space.eval(spawning)]
        )
    assert answers == ["42"]


def test_the_spaces_come_back_when_a_channel_is_restored_rather_than_undone(metta):
    """The photograph is the isolation a spawning call gets instead."""
    with isolated(metta) as space, space.capture():
        space.run("(= (remember $x) (add-atom &self (seen $x)))")
        held = space.digest()

        reduction._apart(space, True, lambda: list(space.eval(parse("(remember 1)"))))

        assert space.digest() == held
        assert not any(str(atom).startswith("(seen") for atom in space.atoms())


def test_a_trace_cut_short_says_so(metta):
    """A `Trace` is a list that also says whether the bound stopped it early.

    Reading it as a plain list throws that away, and a prefix drawn as a whole
    trace is a drawing claiming a reduction the run did not finish showing.
    """
    with isolated(metta) as space, space.capture():
        space.run("(= (count $n) (if (== $n 0) done (count (- $n 1))))")
        reduction = pg.reduction_trace(space, parse("(count 20)"), max_events=3)

    assert tuple(map(str, reduction.answers)) == ("done",)
    assert any("prefix" in reason for reason in reduction.missing), reduction.missing


def test_a_trace_that_fits_says_nothing(metta):
    """The note is for a prefix, not for every trace."""
    with isolated(metta) as space, space.capture():
        space.run("(= (double $x) (* 2 $x))")
        reduction = pg.reduction_trace(space, parse("(double 21)"))

    assert tuple(map(str, reduction.answers)) == ("42",)
    assert not any("prefix" in reason for reason in reduction.missing), reduction.missing
