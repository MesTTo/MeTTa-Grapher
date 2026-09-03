"""Purpose: prove that one rewrite is read from the ENGINE's own matcher, and
that every position the animation draws comes off that answer rather than out
of a host-side search.
Guarantees: an equation the engine declines produces no rewrite; a nested
argument pattern reports each of its variables at its own position; a value
written twice in a head is reported at both places and a value written twice
in a body lands at both; and asking about a program neither reads nor writes
the space the program is in.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_analysis.py -q; commit=6c4c5759bf0b4074f1f03491fdb987da642fa282]
"""

from __future__ import annotations

import pytest
from metta import Expression, S, Variable, parse

from pettagrapher import analysis
from pettagrapher.canonical import canonical_atom
from pettagrapher.analysis import ANALYSIS_SPACE, MatcherUnavailable, rewrites, sites
from pettagrapher.reduction import _contractions, _equation_candidates, _equation_parts


def _candidates(space, call):
    """The equations of the call's head, as the walk reads them."""
    parts = [
        _equation_parts(equation)
        for equation in _equation_candidates(space, call)
    ]
    return [held for held in parts if held is not None]


def _asked(space, source, call):
    """Load a program, then ask the engine what that call rewrites to."""
    space.run(source)
    term = parse(call)
    return rewrites(space, term, _candidates(space, term))


def test_the_engine_decides_which_equation_applies(metta):
    """A head with two equations answers both, and each names its own body."""
    with metta.metta.space() as space:
        found = _asked(space, "(= (coin) Heads)\n(= (coin) Tails)", "(coin)")

    assert [str(rewrite.contractum) for rewrite in found] == ["Heads", "Tails"]
    # Every answer names the candidate it came from, so the caller pairs it
    # with the equation it handed in rather than with list order.
    assert [rewrite.index for rewrite in found] == [0, 1]


def test_an_equation_the_engine_declines_produces_no_rewrite(metta):
    """`(len ())` does not apply to a cons, and nothing is invented for it."""
    with metta.metta.space() as space:
        found = _asked(
            space,
            "(= (len ()) 0)\n(= (len (cons $h $t)) (+ 1 (len $t)))",
            "(len (cons 7 ()))",
        )

    assert len(found) == 1
    assert str(found[0].contractum) == "(+ 1 (len ()))"


def test_a_nested_argument_pattern_binds_at_its_own_positions(metta):
    """The variables inside `(cons $h $t)` are found by descending into it.

    A walk that only looked at the head's own arguments would report the whole
    `(cons 7 ())` under one name and neither `$h` nor `$t` at all, so a value
    taken out of a nested pattern would fly from the wrong node.
    """
    with metta.metta.space() as space:
        found = _asked(
            space,
            "(= (len (cons $h $t)) (+ 1 (len $t)))",
            "(len (cons 7 ()))",
        )

    assert [(str(value), path) for _v, value, path in found[0].bindings] == [
        ("7", (1, 1)),
        ("()", (1, 2)),
    ]
    # And where the value GOES: `$t` stands inside the next call before that
    # call has been matched at all.
    assert [(str(value), path) for _v, value, path in found[0].carried] == [
        ("()", (2, 1))
    ]


def test_a_variable_written_twice_is_reported_at_both_places(metta):
    """Non-linear heads match, and a value landing twice travels twice."""
    with metta.metta.space() as space:
        found = _asked(space, "(= (pair $x $x) (both $x $x))", "(pair 5 5)")
        refused = _asked(space, "(= (pair $x $x) (both $x $x))", "(pair 5 6)")

    assert [path for _v, _value, path in found[0].bindings] == [(1,), (2,)]
    assert [path for _v, _value, path in found[0].carried] == [(1,), (2,)]
    assert refused == []


def test_a_call_is_matched_as_written_rather_than_run_again(metta):
    """An argument that is still a call is still a call in the answer.

    `unify-mod` takes all four arguments unevaluated, which is why it is the
    matcher used: the picture of a step has to show the term the run had, not
    what that term would compute to if it were run a second time.
    """
    with metta.metta.space() as space:
        found = _asked(
            space,
            "(= (g 3) 30)\n(= (f $a $b) (h $a (g $b)))",
            "(f plus (g 3))",
        )

    assert str(found[0].matched) == "(f plus (g 3))"
    assert str(found[0].contractum) == "(h plus (g (g 3)))"


def test_the_program_space_is_not_written_to_by_the_matching(metta):
    """The equations are handed in as literals, so the match needs no space."""
    with metta.metta.space() as space:
        space.run("(= (double $x) (+ $x $x))")
        before = [str(atom) for atom in space.atoms()]
        rewrites(space, parse("(double 4)"), _candidates(space, parse("(double 4)")))
        after = [str(atom) for atom in space.atoms()]

    assert len(before) == len(after) == 1
    assert ANALYSIS_SPACE not in " ".join(after)


class _Unreduced:
    """An analysis space whose matcher is not in force.

    What the engine actually answers when the declaration carrying the Atom
    mask is missing: the call, handed back as written.
    """

    name = ANALYSIS_SPACE

    def eval(self, query):
        return [query]

    def atoms(self):
        return ()


def test_a_matcher_that_did_not_run_is_refused_rather_than_read_as_no_rewrite(
    metta, monkeypatch
):
    """An unreduced answer must not read as "this program does not reduce".

    `unify-mod` answers a step record or nothing at all, so a call handed back
    unchanged means the matcher never ran. That happens when the declaration
    carrying its Atom mask is missing, which a rolled-back transaction will do:
    a rollback is ENGINE-WIDE, so a registration made inside one goes back
    while the Prolog predicate behind it, being process state, stays.
    `analysis.prepare` keeps the registration outside any transaction, and
    this is the alarm for when it has not run. Reading the unreduced call as
    "no equation applied" would draw every program after it as a single jump
    to its answer, which is the failure this channel exists to prevent.
    """
    monkeypatch.setattr(analysis, "_register", lambda space: _Unreduced())
    with pytest.raises(MatcherUnavailable, match="did not reduce"):
        rewrites(metta, parse("(twice 4)"), [(parse("(twice $x)"), parse("(+ $x $x)"))])


def test_registering_twice_is_the_no_op_it_should_be(metta):
    """Registration is a process-level claim, so asking again must not raise.

    This engine refuses a duplicate declaration outright rather than ignoring
    it, so a second registration against a space that already carries the
    matcher raised where it should have done nothing.
    """
    analysis.prepare(metta)
    held = analysis._ANALYSIS_SPACES.pop(id(metta.runtime))
    analysis.prepare(metta)
    assert analysis._ANALYSIS_SPACES[id(metta.runtime)].name == held.name
    assert [str(found.contractum) for found in rewrites(
        metta, parse("(twice 4)"), [(parse("(twice $x)"), parse("(+ $x $x)"))]
    )] == ["(+ 4 4)"]


def test_sites_reports_document_order_and_refuses_a_shape_that_disagrees():
    """The walk pairs two terms position by position, and stops where it cannot.

    The pattern and its filling are the same term either side of one
    substitution, so they agree by construction. A caller that hands over two
    terms that do not agree gets the positions that do rather than a guess.
    """
    pattern = parse("(f $a (g $b) $a)")
    filled = parse("(f 1 (g 2) 1)")
    assert [(str(v), str(x), p) for v, x, p in sites(pattern, filled)] == [
        ("$a", "1", (1,)),
        ("$b", "2", (2, 1)),
        ("$a", "1", (3,)),
    ]
    assert sites(pattern, parse("(f 1 2)")) == ()
    assert sites(Variable("x"), parse("7")) == ((Variable("x"), parse("7"), ()),)


def test_the_walk_reduces_a_cons_headed_equation_the_host_unifier_refuses(metta):
    """The whole point of asking the engine: it fires what `unify` will not."""
    with metta.metta.space() as space:
        space.run(
            "(= (len ()) 0)\n(= (len (cons $h $t)) (+ 1 (len $t)))"
        )
        found = _contractions(space, parse("(len (cons a (cons b ())))"))

    assert [str(successor.atom) for successor in found] == ["(+ 1 (len (cons b ())))"]
    assert [
        (name, str(value), path) for name, value, path in found[0].bindings
    ] == [("a", "a", (1, 1)), ("b", "(cons b ())", (1, 2))]
    assert [
        (name, str(value), path) for name, value, path in found[0].carried
    ] == [("b", "(cons b ())", (2, 1))]


def test_self_comes_back_naming_the_program_s_space_and_not_the_matcher_s(metta):
    """`&self` is a HANDLE named by where it is rendered, not a symbol.

    An answer built in the matcher's own space therefore carries
    `Space('&pettagrapher-analysis')` where the equation carries
    `Space('&self')`, so `(= (children-of $p) (match &self (parent $p $c) $c))`
    came back addressing pettagrapher's space: the picture said so, and the
    walk went on to ask that space a question only the program's space can
    answer.
    """
    with metta.metta.space() as space:
        found = _asked(
            space,
            "(= (children-of $p) (match &self (parent $p $c) $c))",
            "(children-of tom)",
        )
        carried = _asked(
            space,
            "(= (drain $s) (collapse (match $s $a (remove-atom $s $a))))",
            "(drain &self)",
        )

    assert str(canonical_atom(found[0].contractum)) == (
        "(match &self (parent tom $_0) $_0)"
    )
    # And when the handle came in through the CALL rather than the equation.
    assert "&pettagrapher" not in str(carried[0].contractum), carried[0].contractum
    assert "&self" in str(carried[0].contractum)


def test_the_question_is_metta_source_and_is_shipped_beside_the_module():
    """The analysis is a `.metta` file, and a wheel has to carry it.

    Reading it is what registration does, so a package that installs the
    module without it imports cleanly and then refuses every program.
    """
    from pettagrapher import analysis as module

    source = module._SOURCE
    assert source.name == "analysis.metta"
    assert source.exists(), source
    text = source.read_text(encoding="utf-8")
    assert f"(= ({module._ASK} " in text
    assert module._STEP in text
    assert module._MATCHER in text


def test_the_matcher_space_is_this_library_s_own_and_holds_no_program(metta):
    """It is created once, holds only the declaration, and is not drawn."""
    analysis.prepare(metta)
    held = analysis._ANALYSIS_SPACES[id(metta.runtime)]
    assert held.name == ANALYSIS_SPACE
    assert any(
        isinstance(atom, Expression)
        and atom.children[0] == S[":"]
        and str(atom.children[1]) == "unify-mod"
        for atom in held.atoms()
    )
