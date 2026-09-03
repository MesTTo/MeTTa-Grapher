"""Purpose: prove that pettagrapher leaves the engine able to run the program
it is drawing, and that what the engine writes for itself is not drawn as
something the program says.

Guarantees: translating a call before the rolled-back channels touch it costs
the program nothing and executes nothing; a call the engine refuses to plan
whole has its subterms planned instead; a specialization the engine mints
while the program runs is named by the engine and kept out of the field, while
every equation the program itself wrote stays in it.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_engine_state.py -q; commit=WORKTREE]
"""

from __future__ import annotations

from metta import S, parse

from pettagrapher import analysis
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
