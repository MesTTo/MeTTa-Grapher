"""Purpose: prove that pettagrapher leaves the engine able to run the program
it is drawing, and that what the engine writes for itself is not drawn as
something the program says.

Guarantees: translating a call before the rolled-back channels touch it costs
the program nothing and executes nothing, and a call the engine refuses to plan
whole has its subterms planned instead.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_engine_state.py -q; commit=WORKTREE]
"""

from __future__ import annotations

from metta import parse

from pettagrapher.reduction import _translated, isolated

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
