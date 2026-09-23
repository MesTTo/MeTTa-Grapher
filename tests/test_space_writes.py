"""Purpose: a call that writes to a space leaves what it wrote on screen.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_space_writes.py -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import pytest

from mettagrapher.anim import program_reduction
from mettagrapher.reduction import isolated
from mettagrapher.settings import DEFAULT_GRAPHER_SETTINGS


def _run(space, source):
    """Every frame of one program, as the frontier text each one holds."""
    with isolated(space) as scratch:
        frames, _queries, _skipped, _boundary = program_reduction(
            scratch,
            source,
            head=None,
            bounds=lambda: (
                DEFAULT_GRAPHER_SETTINGS.max_steps,
                DEFAULT_GRAPHER_SETTINGS.show_pruned,
                DEFAULT_GRAPHER_SETTINGS.max_events,
                DEFAULT_GRAPHER_SETTINGS.max_inferences,
            ),
        )
        return [tuple(map(str, frame.frontier)) for frame in frames]


@pytest.mark.parametrize(
    ("source", "written"),
    [
        ("!(add-atom &self (parent tom bob))", "(parent tom bob)"),
        # The argument is REDUCED and the result is what stays.
        ("!(add-reduct &self (result (+ 1 2)))", "(result 3)"),
    ],
)
def test_a_call_that_writes_to_a_space_leaves_what_it_wrote_on_screen(
    metta, source, written
):
    """The atom lands where the reader is looking.

    A program used to run in a COPY of its own space, and `&self` inside a copy
    still names the ORIGINAL, so a program's own forms went into the copy while
    everything it addressed to `&self` went into the base. The drawing showed
    the copy and hid the base, so `!(add-atom &self (parent tom bob))` answered
    `True` over an empty canvas and the atom it added appeared nowhere at all.
    """
    frontiers = _run(metta, source)

    assert written not in frontiers[0], "the atom is not there before the call runs"
    # By the time the call ANSWERS the write has happened, so the atom is on
    # screen in that frame rather than a beat after it. Asserted as the
    # DIFFERENCE, because the fixture's space is shared and may hold whatever
    # an earlier test put in it.
    assert written in frontiers[-2] and "True" in frontiers[-2]
    assert written in frontiers[-1]
    assert set(frontiers[-2]) - set(frontiers[0]) == {written, "True"}


def test_a_call_that_removes_from_a_space_takes_it_off_the_screen(metta):
    """And the same the other way. Showing the copy while the removal went to
    the base left the atom on screen after the program had removed it.
    """
    frontiers = _run(metta, "(parent tom bob)\n!(remove-atom &self (parent tom bob))")

    assert "(parent tom bob)" in frontiers[0]
    assert "(parent tom bob)" not in frontiers[-1]


def test_a_written_atom_is_there_for_the_next_call_to_find(metta):
    """A fact one call adds is the space the next call runs in."""
    frontiers = _run(
        metta,
        "(the-answer 42)\n"
        "!(add-atom &self (parent tom bob))\n"
        "!(match &self (parent $a $b) ($a $b))",
    )

    matching = [frontier for frontier in frontiers if "(tom bob)" in frontier]
    assert matching, "the match has to find the added fact for this to prove anything"
    assert all("(parent tom bob)" in frontier for frontier in matching)


def test_one_program_s_writes_do_not_reach_the_next(metta):
    """Isolation is the photograph, not the copy, so it still holds."""
    assert "(parent tom bob)" in _run(metta, "!(add-atom &self (parent tom bob))")[-1]
    assert "(parent tom bob)" not in _run(metta, "!(+ 1 2)")[-1]


def test_isolation_leaves_a_python_definition_working(metta):
    """Putting a space back must not take the engine's own module with it.

    `Space.clear` does: clearing `&self` unregistered `py-operator/4` and
    `get_type_rule/2` for the rest of the PROCESS, so a Python `define`
    anywhere in the engine raised `Unknown procedure` afterwards and
    `_lazy_positions` read no type for any head, which let the walk descend
    into branches MeTTa never evaluates. Emptying a space atom by atom leaves
    both intact.
    """
    configuration = metta.metta.space("&pg-isolation-define")
    configuration.clear()

    @configuration.define(name="pg-isolation-square")
    def animation_progress(t):
        return t * t

    assert animation_progress(0.5).one() == pytest.approx(0.25)
    before = [str(atom) for atom in metta.atoms()]

    _run(metta, "(the-answer 42)\n!(add-atom &self (parent tom bob))")

    assert animation_progress(0.5).one() == pytest.approx(0.25)
    assert [str(atom) for atom in metta.eval(metta.parse("(get-type let)"))] == [
        "(-> Atom %Undefined% Atom %Undefined%)"
    ]
    assert [str(atom) for atom in metta.atoms()] == before
    configuration.drop()
