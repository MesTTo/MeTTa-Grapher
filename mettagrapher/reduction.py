"""Purpose: run a PeTTa query to completion, then infer a truthful visual
reduction from its authoritative answers and public derivation forest.
Assumes: ``Space.eval`` and ``Space.derivation`` observe the same copied
program snapshot; derivations may omit display detail but never override eval,
and ``Space.trace`` and ``Space.derivation`` may refuse outright.
Guarantees: evaluation completes before analysis starts, every final frontier
is reconciled with PeTTa's answers, a rewrite is read from the ENGINE's own
one-way matcher through `analysis.rewrites` and its positions off that answer,
nondeterministic answers remain in one frontier, collection
boundaries add visual wait-and-pass states after evaluation has completed, and optional
pruning diagnostics use only later public ``Space.trace`` and ``eval_status``
copies without changing the semantic result. Hyperpose starts every visible
source lane together and accumulates only root-worker exits in observed order,
without treating nested calls as parallel completions or merging occurrences.
A fired equation whose instance names one source variable twice is realigned
against the equation stored in the space before it binds. Asking what a
subterm reduces to is a question about a term the completed run already
decided, so a term that still holds variables and a term the engine declines
both answer "no successor" rather than ending the trace, while a time limit,
inference limit or interrupt propagates, because a run that was cut short is
not a term that does not reduce. The answers still come only from
``Space.eval``, which still raises. A call that answers NOTHING is an outcome
rather than a refusal, and a corroborating channel that refuses costs detail
rather than the call: what it could not supply is reported on the Reduction.
The equation a call matched is carried BESIDE that call as a `Match` rather
than drawn in its place, so the call is still on screen while its values move
into the equation's holes, and each match holds its own bindings because one
call can be matched against more than one equation at a time. An answer the
derivation channel does not prove is walked toward rather than jumped to, by
asking the engine what each innermost subterm reduces to. Where each bound
value LANDS in the term the rewrite produces is carried on the frame as
`moves`, so the drawing carries that node across the step instead of
discarding it and fading in a lookalike, and so the binding that takes the
value next is drawn as the continuation it is.
Owns resources: analysis owns and closes its evaluation, derivation, and
display-only Space copies; it never mutates the caller's Space. `isolated`
does mutate the space it is given, and puts it back: a program runs in its OWN
space, because `&self` inside a copy still names the original and a copy
therefore splits a program between two spaces.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/reduce.ts; commit=ddf32421b12b353b375265742044d656a455031f]
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/skeleton.ts; commit=ddf32421b12b353b375265742044d656a455031f]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=804bb865a9f8b0d611ccb2f636606966a019d2e9]
"""

from __future__ import annotations

import threading
from contextlib import contextmanager

import string
from collections.abc import Callable, Iterator
from dataclasses import dataclass, replace
from typing import Any, Literal, TypeVar

from metta import Atom, Expression, S, Space, Symbol, Undefined, Variable, unify
from metta.derivation import Derivation, Step
from metta.errors import EngineError, Interrupted, MettaError, ResourceLimitError

from . import analysis
from .canonical import atom_key, canonical_atom
from .model import heads
from .substitution import BindingSet

FrameKind = Literal[
    "query",
    "rule",
    "substitute",
    "bind",
    "reduce",
    "branch",
    "parallel",
    "join-wait",
    "join-pass",
    "prune",
    "answer",
]


@dataclass(frozen=True)
class Collected:
    """One settled answer, on the belt it came off.

    ``lane`` is the observed completion position within a parallel call, and
    ``lanes`` how many ways that call ran. PeTTa's public trace carries no
    branch identity, so a lane is the order a completion was OBSERVED in, not
    a claim about which source branch produced it.
    """

    key: str
    atom: Atom
    lane: int = 0
    lanes: int = 1


@dataclass(frozen=True)
class Match:
    """One equation being applied, drawn BESIDE the call it is matching.

    A binding is a relation between two terms: the value sat in the call and
    the variable sits in the equation. Drawing the equation in the call's own
    place left the call off screen for exactly the frames whose whole subject
    is where its values went, so every arrow then started at a coordinate
    holding nothing -- 582 of the corpus's 720 arrows, present in neither the
    frame that drew them nor the frame before
    [measured 2026-09-02, ai-tmp/sweep_gone.py]. A goal and the clause heads it
    calls are aligned the same way in Logichart's Prolog diagrams, for the same
    reason: the correspondence between the two is the thing being shown
    [source: https://arxiv.org/abs/0903.2207 section 2].
    """

    #: Which reduction path this instance belongs to. A path is fixed for the
    #: whole run, so naming the instance's cell after it keeps one cell for as
    #: long as that path is matching; numbering by position among the instances
    #: renames the rest whenever one ends.
    path: int
    #: Which of the frame's CALL heads this instance is matching, by position.
    #: The value a binding carries came from that head and no other: two calls
    #: on screen have a node at the same position and only one of them is the
    #: one that bound it.
    call: int
    #: The instance as it stands in this frame: the equation with readable
    #: variables while it is being matched, and the bound equation after.
    atom: Atom
    #: What this match bound, empty until it does. Held HERE rather than in one
    #: list on the frame because a context belongs to ONE instance: `(coin)`
    #: matches `(= (coin) Heads)` and `(= (coin) Tails)` at once, and a flat
    #: list would fire each context into both sets of holes.
    bindings: BindingSet = ()
    #: Where each bound value STANDS in the term this rewrite produces, so the
    #: step that binds the same value from there can be drawn as the
    #: continuation it is rather than as an unrelated transfer.
    carried: BindingSet = ()
    #: Every hole of the instance this match fills, in DOCUMENT ORDER.
    #: `bindings` says where a value came from in the call and `carried` where
    #: it stands in the term the rewrite produces. Neither says where the holes
    #: are in the equation drawn beside the call, which is what a value travels
    #: INTO, and a drawing that looked for them by matching a node's text
    #: against the variable's name was reading the picture rather than the run:
    #: it found them in painting order, so a value filled the holes of
    #: ``(= (fact $a) (if (> $a 0) ...))`` in whatever order the boxes happened
    #: to be laid out in rather than from the top down. `analysis.sites` walks
    #: the equation against its own filled copy and reports every occurrence in
    #: the order it is written, which is the order a reader reads it, which is
    #: the order the value propagates down the term.
    holes: BindingSet = ()


@dataclass(frozen=True)
class ReductionFrame:
    """One simultaneously visible set of terms after completed-run analysis."""

    frontier: tuple[Atom, ...]
    kind: FrameKind
    label: str
    #: Which of ``frontier``'s heads are the call this frame is about, as
    #: ``(offset, count)``. A frame drawn as a whole PROGRAM holds the other
    #: calls too, and they are not what is reducing: marking every head as the
    #: answer put the word "answer" over three unrelated calls at once. ``None``
    #: means the frontier is the call, which is what a bare term is.
    focus: tuple[int, int] | None = None
    #: One key per frontier head, naming the program slot it came from. A head
    #: numbered by position renames every head after one that finishes and
    #: leaves, which is the index-as-key mistake; ``None`` numbers them.
    slots: tuple[str, ...] | None = None
    #: Every answer the program has produced up to and including this frame,
    #: in the order it produced them. This is what the answer tray holds.
    collected: tuple[Collected, ...] = ()
    #: Per slot, how many calls away its turn is: 0 while it is reducing, 1 for
    #: the call after this one, and absent for a form that never fires. A
    #: program's data and definitions are the atomspace the calls run in; they
    #: are not the thing to look at, and knowing which is which up front is
    #: what lets the drawing put the attention where the change is.
    turns: tuple[tuple[str, int], ...] = ()
    #: Per slot, the atomspace it belongs to. A stored atom belongs to the
    #: space it was read out of; a call belongs to the space it addresses.
    #: This is what the drawing draws a box around, and it cannot be read off
    #: the atom: `(parent tom bob)` names no space, and which space it is in
    #: is the whole difference between one box and two. A slot absent here is
    #: in `&self`.
    spaces: tuple[tuple[str, str], ...] = ()
    #: The equations being applied this frame, each drawn as its own frontier
    #: head after the calls. See `Match`.
    matches: tuple[Match, ...] = ()
    #: Where the rewrite that produced THIS frame put the values it was
    #: holding, as ``(head, from, to)``: the frontier head the rewrite happened
    #: in, the position a value stood at in the term before, and the position
    #: it stands at now. A value the body writes is the same value, so this is
    #: what lets the drawing carry that node across the step instead of
    #: discarding it and fading in a new one that happens to say the same
    #: thing. Read off the equation's own body by `analysis.Rewrite.carried`,
    #: never from matching text.
    moves: tuple[tuple[int, tuple[int, ...], tuple[int, ...]], ...] = ()
    #: Per advancing call, where inside it the rewrite happened. The same
    #: subterm position in the frame before and in this one: what stood there
    #: became what stands there. The walk works this out while it looks for the
    #: successor and used to drop it, leaving a renderer to align two trees and
    #: guess. A head is read the way a move's is, offset by ``focus[0]``. The
    #: third part is where what replaced the redex STOOD in it, when the rewrite
    #: promoted a subterm rather than computing a value; ``None`` when the
    #: answer is new. Nothing downstream can tell the two apart by looking --
    #: ``(* 1 1)`` becomes a ``1`` that is spelled like an operand and is not
    #: one -- so the walk says which it was.
    redexes: tuple[
        tuple[int, tuple[int, ...], tuple[int, ...] | None], ...
    ] = ()


@dataclass(frozen=True)
class Reduction:
    """PeTTa's completed answers and the visual explanation inferred from them."""

    query: Atom
    answers: tuple[Atom, ...]
    frames: tuple[ReductionFrame, ...]
    boundary_only: bool
    #: Which corroborating evidence channels refused, and why. `Space.eval` is
    #: the only authority here; the trace and the derivation explain a run that
    #: has already answered. One of them refusing costs detail, so it is
    #: reported rather than raised -- and reported rather than swallowed,
    #: because a boundary-only drawing that is boundary-only for a REASON
    #: should be able to say so.
    missing: tuple[str, ...] = ()


@dataclass(frozen=True)
class _PathState:
    atom: Atom
    kind: FrameKind
    label: str
    bindings: BindingSet = ()
    #: The equation instance this state is matching ``atom`` against, drawn
    #: BESIDE it. See `ReductionFrame.matches`.
    match: Atom | None = None
    #: Where this state's bound values stand in the term the rewrite produces.
    carried: BindingSet = ()
    #: For the state a rewrite PRODUCES: where each value it was holding stood
    #: before and stands now. See `ReductionFrame.moves`.
    moves: tuple[tuple[tuple[int, ...], tuple[int, ...]], ...] = ()
    #: Where inside ``atom`` the rewrite that produced this state happened.
    redex: tuple[int, ...] | None = None
    #: Every hole of the instance this rewrite fills, in document order.
    holes: BindingSet = ()
    #: Where what replaced the redex stood in it, when a subterm was promoted
    #: rather than a value computed. See `_Successor.promoted`.
    promoted: tuple[int, ...] | None = None


def _is_value(atom: Atom) -> bool:
    """Whether this atom answers itself because it IS the answer.

    A number, a string, a boolean and a space handle are values: nothing
    applies to them, so answering themselves is what they do rather than
    something failing to happen. A symbol and a call are names, and one that
    answers itself is a term nothing reduced, which is what the refusal is
    about. `model.heads` is the one predicate for that question and both lanes
    and the browser already ask it.

    `ch01/02-string.metta` is one line, `!(test "a test (with newlines and
    parentheses)" ...)`, and refusing it showed a reader nothing of a file
    whose whole subject is what may appear inside a string.
    """
    return not isinstance(atom, Expression) and not heads(atom)


def _validate_reduction_options(
    max_steps: Any,
    show_pruned: Any,
    max_events: Any,
) -> None:
    """Validate the semantic-analysis and public-trace resource controls."""
    if isinstance(max_steps, bool) or not isinstance(max_steps, int) or max_steps < 1:
        raise ValueError(f"max_steps must be a positive integer, got {max_steps!r}")
    if not isinstance(show_pruned, bool):
        raise TypeError(f"show_pruned must be bool, got {type(show_pruned).__name__}")
    if (
        isinstance(max_events, bool)
        or not isinstance(max_events, int)
        or max_events < 1
    ):
        raise ValueError(f"max_events must be a positive integer, got {max_events!r}")


def _same(first: Atom, second: Atom) -> bool:
    return atom_key(first) == atom_key(second)


def _answer_atom(answer: Atom | Undefined) -> Atom:
    value = answer.value if isinstance(answer, Undefined) else answer
    if not isinstance(value, Atom):
        raise TypeError(f"PeTTa evaluation returned a non-Atom {type(value).__name__}")
    return value


def _unique(atoms: list[Atom] | tuple[Atom, ...]) -> tuple[Atom, ...]:
    seen: set[str] = set()
    result: list[Atom] = []
    for atom in atoms:
        key = atom_key(atom)
        if key not in seen:
            seen.add(key)
            result.append(atom)
    return tuple(result)


def _append(states: list[_PathState], state: _PathState) -> None:
    """Keep a state unless it puts exactly what the previous one put on screen.

    What is on screen is the term AND the equation instance beside it, so a
    state that holds the call still and brings the instance in is a change;
    comparing the term alone dropped the whole rule/substitute/bind sequence
    the moment the call stopped being overwritten by the equation.
    """
    if not states:
        states.append(state)
        return
    previous = states[-1]
    if previous.match is None or state.match is None:
        same_match = previous.match is None and state.match is None
    else:
        same_match = _same(previous.match, state.match)
    unchanged = same_match and _same(previous.atom, state.atom)
    if not unchanged or state.kind == "substitute":
        states.append(state)


def _machine_variables(atom: Atom) -> tuple[Atom, dict[str, str]]:
    names: dict[str, str] = {}

    def readable(item: Atom) -> Atom:
        if not isinstance(item, Variable) or not item.name.startswith("_"):
            return item
        if item.name not in names:
            index = len(names)
            names[item.name] = (
                string.ascii_lowercase[index]
                if index < len(string.ascii_lowercase)
                else f"v{index}"
            )
        return Variable(names[item.name])

    return atom.map(readable), names


def _readable(atom: Atom) -> Atom:
    """One atom as it goes ON SCREEN, with the engine's own numbering taken out.

    A variable the engine generated is numbered by how much work the process
    has done, so the same program drew `(f $_10 1)` on its first run and
    `(f $_20 1)` on its second, and the space box around it came out one glyph
    wider the second time [reported 2026-09-03,
    test_graph_and_reduction_output_are_byte_deterministic].
    `canonical_atom` numbers them by first appearance instead and leaves a name
    the source wrote exactly as written. It is what every KEY is already read
    through, so renaming here changes what is drawn and not what anything is
    paired with.
    """
    return canonical_atom(atom)


def _equation_parts(equation: Atom) -> tuple[Atom, Atom] | None:
    if not (
        isinstance(equation, Expression)
        and len(equation.children) == 3
        and isinstance(equation.children[0], Symbol)
        and equation.children[0].name == "="
    ):
        return None
    return equation.children[1], equation.children[2]


def _aliased_equation(space: Space, equation: Atom) -> Atom | None:
    """The instance with one source variable back under one name, or None.

    The engine hands a fired equation back as a renamed instance of a stored
    one. A renaming that is not uniform gives two names to one source
    variable, so unifying the head with the call binds one of them and the
    body keeps the other: (fact 3) read
    (= (fact $a) (if (> $a 0) (* $a (fact (- $b 1))) 1)) and substituting 3
    left (- $b 1), which the engine refuses rather than reduces. The stored
    equation is the naming authority, so unifying it with the instance puts
    every occurrence of one source variable on one name again. An instance
    that is already uniform unifies too and comes back alpha-equivalent to
    itself, which is why this repairs rather than reshapes.

    Unifying is how a candidate is found and not why it is accepted. A space
    may hold several equations for one head, and this host matcher keeps its
    historical no-occurs-check behaviour, so an unrelated equation can unify
    with the instance and its bindings would collapse variables that are not
    one. What is being claimed is that the instance is a RENAMING of a stored
    equation, so that is what is checked: the realigned instance is kept only
    when it is alpha-equivalent to the equation it was aligned against.
    """
    parts = _equation_parts(equation)
    if parts is None:
        return None
    for stored in _equations_of(space, parts[0]):
        bindings = unify(stored, equation)
        if bindings is None:
            continue
        aligned = equation.subs(bindings)
        if aligned.alpha_eq(stored):
            return aligned
    return None


def _find_path(atom: Atom, target: Atom) -> tuple[int, ...] | None:
    stack: list[tuple[Atom, tuple[int, ...]]] = [(atom, ())]
    while stack:
        current, path = stack.pop()
        if _same(current, target):
            return path
        if isinstance(current, Expression):
            stack.extend(
                (child, (*path, index))
                for index, child in reversed(tuple(enumerate(current.children)))
            )
    return None


def _replace(atom: Atom, path: tuple[int, ...], replacement: Atom) -> Atom:
    if not path:
        return replacement
    if not isinstance(atom, Expression):
        raise TypeError("replacement path descends through a non-expression")
    index = path[0]
    children = list(atom.children)
    children[index] = _replace(children[index], path[1:], replacement)
    return Expression(children)


def _head_name(atom: Atom) -> str | None:
    if not isinstance(atom, Expression) or not atom.children:
        return None
    head = atom.children[0]
    return head.name if isinstance(head, Symbol) else None


def _hyperpose_branches(atom: Atom) -> tuple[Atom, ...] | None:
    """Return a structurally visible hyperpose fan-out, if this is one."""
    if (
        _head_name(atom) == "hyperpose"
        and isinstance(atom, Expression)
        and len(atom.children) == 2
        and isinstance(atom.children[1], Expression)
    ):
        return tuple(atom.children[1].children)
    return None


def _collapse_body(atom: Atom) -> Atom | None:
    """Return the nondeterministic computation enclosed by one collapse."""
    if (
        _head_name(atom) == "collapse"
        and isinstance(atom, Expression)
        and len(atom.children) == 2
    ):
        return atom.children[1]
    return None


def _root_forms(space: Space, query: Atom) -> list[Atom]:
    """Return the query and matching equation bodies at its outer boundary.

    Asked of the space by HEAD rather than by walking it. The walk decoded
    every atom the space held, per head: on `ch12/04-peanofast.metta` that was
    30.8 of the drawing's 205 seconds in four calls
    [measured 2026-09-03, ai-tmp/profile_drawing.py].
    """
    forms = [query]
    for atom in _equations_of(space, query):
        parts = _equation_parts(atom)
        if parts is None:
            continue
        bindings = unify(parts[0], query)
        if bindings is None:
            continue
        forms.append(parts[1].subs(bindings))
    return forms


def _hyperpose_plan(space: Space, query: Atom) -> tuple[Atom, ...] | None:
    """Find a root hyperpose, including one immediately enclosed by collapse."""
    for form in _root_forms(space, query):
        branches = _hyperpose_branches(form)
        if branches is None:
            collapsed = _collapse_body(form)
            branches = _hyperpose_branches(collapsed) if collapsed is not None else None
        if branches is not None:
            return branches
    return None


def _collapse_plan(space: Space, query: Atom) -> Atom | None:
    """Find the collection boundary exposed by the query's root equation."""
    for form in _root_forms(space, query):
        body = _collapse_body(form)
        if body is not None:
            return body
    return None


def _eval_successors(
    space: Space,
    atom: Atom,
    lazy_cache: dict[str, frozenset[int]] | None = None,
) -> list[Atom]:
    """What one subterm reduces to, or nothing when the engine declines it.

    Every caller here is asking a QUESTION about a term the completed run has
    already answered: does this child reduce, does this head have a type, does
    this candidate reach the answer. A term the engine refuses is a term with
    no visual successor, so the refusal is the answer rather than the end of
    the drawing. `(> $x 0)` read out of a rule body before substitution is the
    ordinary case: PeTTa raises rather than failing, and it is right to.

    An OPEN term is refused before the engine sees it. The completed run only
    ever reduced instantiated terms, so a term with a free variable in a
    position its head evaluates is a PATTERN read out of a rule body before
    substitution, and evaluating one asks the engine to narrow an open goal
    rather than to reduce a step the run took. On a backward chainer that is
    not slow, it is unbounded: the `let*` body of

        (= (prove (S $k) (: (mp $f $x) $b))
           (let* (((: $f (imp $a $b)) (prove $k (: $f (imp $a $b))))
                  ((: $x $a) (prove $k (: $x $a))))
              (: (mp $f $x) $b)))

    reaches `(prove $k (: $x $a))` with every argument unbound, which enumerates
    the whole space of proofs of anything and never returns.

    A variable in a position the head takes UNEVALUATED is data rather than a
    goal, and refusing those too left `(add-atom &self (= (fib $n) ...))` with
    no successor at all: the rule a program compiles is exactly a term with
    variables in a quoted position, so a program that compiles a function
    stopped one frame after its own equation fired [reported 2026-09-02].

    A stop is not a refusal. A time limit, an inference limit or an interrupt
    means the run was cut short, and reporting a cut-short run as "no
    successor" would draw a shorter animation than the program has. PeTTa's
    own registration.pl draws this line in the same words: an interrupt is a
    stopped program pretending it succeeded.
    """
    if _open(space, atom, {} if lazy_cache is None else lazy_cache):
        return []
    try:
        successors = [_answer_atom(answer) for answer in space.eval(atom)]
    except (ResourceLimitError, Interrupted):
        raise
    except EngineError:
        return []
    return [
        successor
        for successor in _unique(successors)
        if not _same(successor, atom) and not _resolves_a_space(space, atom, successor)
    ]


def _resolves_a_space(space: Space, atom: Atom, successor: Atom) -> bool:
    """Whether this step only looked a space's NAME up and found the space.

    `&self` evaluates to the name of the space it refers to, which is the same
    space, so the step changes nothing about the program and everything about
    what is on screen: `(add-atom &self (= (fib $n) ...))` was drawn becoming
    `(add-atom &pettagrapher-scratch-2 (= (fib $n) ...))`, putting this
    library's own scratch name in the picture where the program wrote `&self`.
    The space is asked its own NAME rather than the spelling being guessed at,
    and an alias resolving to any OTHER space is a step this one did not take.
    A LEAF only, because `(new-space)` answers a space too and making one is a
    real step. A leaf rather than a Symbol: source writes `&self` and the
    reader hands back a `Space`, which is a Handle and not a Symbol at all.
    """
    if isinstance(atom, Expression):
        return False
    return str(successor) == getattr(space, "name", None)


def _lazy_positions(
    space: Space,
    head: Atom,
    cache: dict[str, frozenset[int]],
) -> frozenset[int]:
    key = atom_key(head)
    if key in cache:
        return cache[key]
    positions: set[int] = set()
    types = _eval_successors(space, Expression((S["get-type"], head)))
    if types and isinstance(types[0], Expression):
        items = types[0].children
        if items and isinstance(items[0], Symbol) and items[0].name == "->":
            for index, item in enumerate(items[1:-1], start=1):
                if str(item) in ("Atom", "Expression"):
                    positions.add(index)
    result = frozenset(positions)
    cache[key] = result
    return result


#: The variable a contractum is read out under. Spelled so no program can
#: write it, because the space is asked with a pattern the program's own
#: variables share a namespace with.
_CONTRACTUM = Variable("pettagrapher-contractum")

#: The binder forms, as ``(pattern, value, body)`` argument positions. `chain`
#: IS `let` with its three arguments in the same order; PeTTa compiles both
#: through one clause and builds `chain`'s dual as the `let` dual of the same
#: three terms [source: PyPeTTa1/PeTTa/engine/duals.pl:1050-1051]. The pattern
#: is the side holding the variables, which for `chain` is the second.
_BINDERS: dict[str, tuple[int, int, int]] = {"let": (1, 2, 3), "chain": (2, 1, 3)}


@dataclass(frozen=True)
class _Successor:
    """One term a single visible rewrite produces, and what performed it."""

    #: The whole term after the rewrite.
    atom: Atom
    #: Where inside the term the rewrite happened, as child indices.
    at: tuple[int, ...] = ()
    #: Where the thing that replaced the redex STOOD in it, when the rewrite
    #: promoted a subterm rather than computing a value. ``(if True X 1)``
    #: becomes ``X``, and ``X`` was already there: it is the same term moved,
    #: and everything else the form held is discarded. A grounded call is the
    #: other kind -- ``(* 1 1)`` becomes a ``1`` that is a new value however
    #: much it looks like an operand -- and this is ``None``. Only the walk can
    #: tell them apart; a drawing that guessed from the text cannot.
    promoted: tuple[int, ...] | None = None
    #: What is drawn BESIDE the term while it hands over its values: the
    #: equation for an equation, the binder's own pattern for a `let`. Absent
    #: for a step no rule of the program performed, such as arithmetic.
    instance: Atom | None = None
    #: What the rewrite bound, and where in the term on screen each value sat.
    bindings: BindingSet = ()
    #: Where each of those values STANDS once the body has replaced the call,
    #: which is what links this rewrite's binding to the next one that takes
    #: the same value from there.
    carried: BindingSet = ()
    #: The instance with its variables filled, drawn once the values land.
    bound: Atom | None = None
    #: What this step did, for the frame that shows it.
    label: str = "reduce the active expression"
    #: The word for what is taking the values, in the two frames that show
    #: them moving. An equation fills its own variables; a `let` fills its
    #: pattern's.
    subject: str = "equation"


def _inside(successor: _Successor, atom: Expression, index: int) -> _Successor:
    """One successor of a subterm, restated as a successor of the whole term.

    A binding says where its value sat in the term ON SCREEN, so descending
    one level prefixes every position with the level descended into, exactly
    as splicing a derivation's nested step does.
    """
    items = list(atom.children)
    items[index] = successor.atom
    return replace(
        successor,
        atom=Expression(items),
        at=(index, *successor.at),
        promoted=(
            None if successor.promoted is None else (index, *successor.promoted)
        ),
        bindings=tuple(
            (name, value, (index, *path)) for name, value, path in successor.bindings
        ),
        carried=tuple(
            (name, value, (index, *path)) for name, value, path in successor.carried
        ),
    )


def _engine_bindings(
    space: Space, pattern: Atom, subject: Atom
) -> list[dict[Atom, Atom]]:
    """What PeTTa's OWN binder makes of this pattern against this term.

    `Space.solve` is `let`'s binder published on its own, so a pattern this
    engine matches and the host `unify` cannot -- `(cons $h $t)` over the flat
    tuple `(1 2 3 4 5 6)` -- binds here too. It evaluates its subject, which is
    why callers ask it about a term that is already a value.
    """
    if not pattern.vars or subject.vars:
        return []
    try:
        rows = list(space.solve(pattern, subject))
    except (ResourceLimitError, Interrupted):
        raise
    except (ValueError, EngineError, MettaError):
        return []
    found: list[dict[Atom, Atom]] = []
    for row in rows:
        columns = row.asdict()
        if any(variable.name not in columns for variable in pattern.vars):
            continue
        found.append({variable: columns[variable.name] for variable in pattern.vars})
    return found


def _structured_bindings(
    space: Space, pattern: Atom, subject: Atom
) -> dict[Atom, Atom] | None:
    """Align a pattern with a term, descending before asking the engine.

    The descent is what keeps `solve` off a term that is still a CALL. Asked
    about `(len (cons $h $t))` against `(len (1 2 3))` at the top, `solve`
    would evaluate `(len (1 2 3))` -- running the call a second time, effects
    and all -- and then try to match a pattern against its answer. Walking the
    two terms together instead reaches `(cons $h $t)` against `(1 2 3)`, which
    is data, and asks there.
    """
    if not pattern.vars:
        return {} if _same(pattern, subject) else None
    structural = unify(pattern, subject)
    if structural is not None:
        return dict(structural)
    if (
        isinstance(pattern, Expression)
        and isinstance(subject, Expression)
        and len(pattern.children) == len(subject.children)
    ):
        bindings: dict[Atom, Atom] = {}
        for part, item in zip(pattern.children, subject.children):
            piece = _structured_bindings(space, part, item)
            if piece is None:
                break
            bindings.update(piece)
        else:
            return bindings
    rows = _engine_bindings(space, pattern, subject)
    return rows[0] if rows else None


def _aligned_bindings(
    space: Space, pattern: Atom, subject: Atom
) -> tuple[dict[Atom, Atom] | None, bool]:
    """What a pattern bound, and whether the correspondence is POSITIONAL.

    Unification is positional, so a variable's own place in the pattern is the
    place its value sat in the term, and that is what a binding arrow claims.
    PeTTa's list matching is not: `$Tail` of `(cons $Head $Tail)` over
    `(1 2 3 4 5 6)` is `(2 3 4 5 6)`, a term that sits nowhere in the tuple at
    all. Both bind; only the first can say where the value came from.
    """
    structural = unify(pattern, subject)
    if structural is not None:
        return dict(structural), True
    return _structured_bindings(space, pattern, subject), False


def _equations_of(space: Space, lhs: Atom) -> list[Atom]:
    """Every stored equation whose head has this shape, as written.

    ONE indexed query rather than a walk of the space. Asking for
    `(= (len $a) $b)` answers the argument pattern and body of each `len`
    equation, whatever those patterns are, so a cons-headed equation arrives
    with the rest. Asking for `(= <the call> $b)` instead -- the obvious
    query -- answers nothing at all for a cons-headed equation, because the
    stored `=` atom does not unify with the call structurally even though the
    engine's dispatch fires it [measured 2026-09-03].

    Walking instead is not a style question, it is a complexity one: every
    atom of the space crosses the wire and is decoded. On
    `ch12/04-peanofast.metta`, whose space grows as it runs, the scan
    `_aliased_equation` used to do spent 29.9 of the drawing's 198 seconds in
    four calls [measured 2026-09-03, ai-tmp/profile_drawing.py].
    """
    if isinstance(lhs, Expression) and lhs.children:
        head = lhs.children[0]
        holes = [
            Variable(f"pettagrapher-argument-{index}")
            for index in range(len(lhs.children) - 1)
        ]
        shape: Atom = Expression((head, *holes))
    else:
        head = lhs
        holes = []
        shape = lhs
    body = Variable("pettagrapher-body")
    try:
        rows = list(space.match(Expression((S["="], shape, body))))
    except (ResourceLimitError, Interrupted):
        raise
    except (EngineError, MettaError):
        return []
    return [
        Expression(
            (
                S["="],
                Expression((head, *tuple(row)[: len(holes)])) if holes or
                isinstance(lhs, Expression) else head,
                row[len(holes)],
            )
        )
        for row in rows
    ]


def _equation_candidates(space: Space, atom: Expression) -> list[Atom]:
    """Every stored equation this call could fire, as written."""
    return _equations_of(space, atom)


def _bound_values(
    sites: tuple[tuple[Variable, Atom, tuple[int, ...]], ...],
    readable_names: dict[str, str],
    first_only: bool,
) -> BindingSet:
    """One side of a rewrite, as the values and positions a viewer sees.

    `first_only` says which side is being read. A value CAME FROM one place,
    so the head reports each variable once, at the first place it is written;
    a value GOES TO every place the body writes it, so the body reports them
    all and a value landing in two holes travels to two holes.
    """
    held: list[tuple[str, Any, tuple[int, ...]]] = []
    seen: set[str] = set()
    for variable, value, path in sites:
        if isinstance(value, Variable) and value.name == variable.name:
            # Still a variable, so nothing was bound there. A hole that stayed
            # a hole has no value to send anywhere.
            continue
        name = readable_names.get(variable.name, variable.name)
        if first_only:
            if name in seen:
                continue
            seen.add(name)
        held.append((name, canonical_atom(value), path))
    return tuple(held)


def _contractions(space: Space, atom: Atom) -> list[_Successor]:
    """What one stored equation rewrites this term to, and which equation did.

    Without this the walk had no rewrite of its own at all: it asked the engine
    what a term evaluates to, which for anything with no reducible argument is
    the whole answer, so `(compilefib)` went from the call to its result in one
    frame and every step the program took was off screen.

    This engine DOES have minimal MeTTa's single outer rewrite, and this file
    said for a long time that it does not. `(eval X)` is one equality step; only
    a `chain`, `function` or `metta-thread` frame observes it raw, so at the top
    level the driver runs the answer to completion and `(eval (fib 5))` looks
    like a full evaluation. Inside a frame,
    `(function (chain (eval (fact 3)) $x (return $x)))` answers
    `(if (> 3 0) (* 3 (fact (- 3 1))) 1)`
    [source: PeTTa llms.txt:387; commit=91438b46c0bdc761f4b12d0e62167d09ba17cc34].

    The step is still read as the MATCH it is, because the engine's step answers
    the term and nothing about the rule that produced it, and the rule box and
    the arrows are what a viewer is being shown. It is CHECKED against the
    engine's own: over 120 corpus programs and 1,318 terms this reports no
    rewrite the engine's single step does not have, and where both answer they
    agree on 241 of 244. The three that differ are one program's
    runtime-specialised equations, where this reports every equation that
    applies and the engine takes one -- the same reason `(coin)` is drawn
    matching both of its equations
    [measured 2026-09-03, ai-tmp/probe_contraction_agreement.py].

    The MATCH is the engine's own, through minimal MeTTa's `unify-mod`, and
    that is a decision about what the picture may claim rather than a
    convenience. "Does this equation apply to this call" is ONE-WAY matching:
    the head is a pattern and the call is data. The host `unify` answers a
    different question, because it will bind the CALL's own variables to force
    a match the engine would never have fired. Asking the engine also removes
    a door this used to need: a nested argument pattern binds by the same call
    rather than by a separate host descent, so `(= (len (cons $h $t)) ...)`
    against `(len (cons 7 ()))` reports `$h` and `$t` at their own positions
    inside the argument [tested: tests/test_analysis.py].

    `Space.solve` stays as the SECOND door, for the patterns minimal MeTTa's
    matcher declines and this engine's dispatch still fires: `(mymap $f
    (cons $x $xs))` applies to `(mymap (== 1) (1 2 3))` here, and elementwise
    matching of `(cons $x $xs)` against `(1 2 3)` compares `cons` with `1` and
    refuses. Dropping it cost `03-holfunctions_intrinsicop.metta` 39 of its 44
    frames and `04-specialize.metta` 117 of its 303 [measured 2026-09-03,
    ai-tmp/render-sweep-engine-matcher.json]. It is asked only when nothing
    matched, because it EVALUATES its subject and asking it per candidate per
    step spent `ch23/15-roman.metta`'s whole run inside it, and what it binds
    is not positional, so those bindings are drawn landing without an arrow
    saying where they came from.
    """
    if atom.vars or not isinstance(atom, Expression) or not atom.children:
        return []
    candidates: list[tuple[Atom, tuple[Atom, Atom]]] = []
    for equation in _equation_candidates(space, atom):
        parts = _equation_parts(equation)
        if parts is not None:
            candidates.append((equation, parts))

    def fired(
        equation: Atom,
        matched: Atom,
        contractum: Atom,
        bindings: BindingSet,
        carried: BindingSet,
    ) -> _Successor | None:
        if _same(contractum, atom):
            return None
        readable, _names = _machine_variables(equation)
        return _Successor(
            contractum,
            instance=readable,
            bindings=bindings,
            carried=carried,
            bound=Expression((S["="], matched, contractum)),
            label="reduce the bound equation to its body",
        )

    successors: list[_Successor] = []
    for rewrite in analysis.rewrites(
        space, atom, [parts for _equation, parts in candidates]
    ):
        equation, _parts = candidates[rewrite.index]
        _readable, names = _machine_variables(equation)
        found = fired(
            equation,
            rewrite.matched,
            rewrite.contractum,
            _bound_values(rewrite.bindings, names, True),
            _bound_values(rewrite.carried, names, False),
        )
        if found is not None:
            successors.append(found)
    if successors:
        return successors
    for equation, (lhs, rhs) in candidates:
        bindings, positional = _aligned_bindings(space, lhs, atom)
        if bindings is None:
            continue
        contractum = rhs.subs(bindings)
        _readable, names = _machine_variables(equation)
        found = fired(
            equation,
            lhs.subs(bindings),
            contractum,
            (
                _bound_values(analysis.sites(lhs, lhs.subs(bindings)), names, True)
                if positional
                else ()
            ),
            _bound_values(analysis.sites(rhs, contractum), names, False),
        )
        if found is not None:
            successors.append(found)
    return successors


def _letstar_expansion(atom: Expression) -> Atom | None:
    """`let*` as the nested `let`s the engine compiles it to, one level.

    [source: PyPeTTa1/PeTTa/engine/translator/runtime.pl:17-18]
        letstar_to_rec_let([], Body, Body) :- !.
        letstar_to_rec_let([[Pat,Val]|Rest], Body, [let,Pat,Val,Out]) :- ...

    Expanding ONE pair a step is what makes the expansion visible: a `let*` of
    three bindings binds three times, and collapsing all of them into a single
    frame is the same jump to the answer that hid the binding in the first
    place.
    """
    items = list(atom.children)
    if len(items) != 3 or not isinstance(items[1], Expression):
        return None
    pairs = list(items[1].children)
    body = items[2]
    if not pairs:
        return body
    first = pairs[0]
    if not isinstance(first, Expression) or len(first.children) != 2:
        return None
    pattern, value = first.children
    rest = Expression((items[0], Expression(pairs[1:]), body))
    return Expression((S["let"], pattern, value, rest))


def _binder_successors(
    space: Space,
    atom: Expression,
    lazy_cache: dict[str, frozenset[int]],
) -> list[_Successor]:
    """The one step a `let`, `let*` or `chain` takes: it binds, then hands over.

    A binder matches a pattern against a value and gives the body what that
    match bound, which is the shape of an equation firing and is drawn the same
    way. Without it the engine was asked what the whole `let` evaluates to and
    answered the final value, so `(let (cons $Head $Tail) (1 2 3 4 5 6) ...)`
    reached its answer without the match that produced it ever being on screen.

    `Space.solve` is the engine's own binder, so a pattern PeTTa matches and
    the host `unify` cannot -- `(cons $h $t)` over a flat tuple -- binds here
    too. The POSITION each value came from is a separate claim: unification is
    positional, but cons matching is not, and `$Tail` is a term that sits
    nowhere in `(1 2 3 4 5 6)` at all. The positions are stated only when the
    host unifier reproduces the same bindings, which is exactly when the
    correspondence is positional; otherwise the binding is drawn landing
    without an arrow saying where it came from.
    """
    name = _head_name(atom)
    if name == "let*":
        expansion = _letstar_expansion(atom)
        if expansion is None:
            return []
        return [_Successor(expansion, label="expand one binding into a let")]
    places = _BINDERS.get(name or "")
    items = list(atom.children)
    if places is None or len(items) != 4:
        return []
    pattern, value, body = (items[place] for place in places)
    if not pattern.vars or _open(space, value, lazy_cache):
        return []
    readable, readable_names = _machine_variables(pattern)
    positional = unify(pattern, value)
    successors: list[_Successor] = []
    for bindings in _engine_bindings(space, pattern, value):
        agrees = positional is not None and all(
            variable in positional and _same(positional[variable], bound)
            for variable, bound in bindings.items()
        )
        filled = body.subs(bindings)
        successors.append(
            _Successor(
                filled,
                instance=readable,
                bindings=(
                    tuple(
                        (held, held_value, (places[1], *path))
                        for held, held_value, path in _bound_values(
                            analysis.sites(pattern, pattern.subs(bindings)),
                            readable_names,
                            True,
                        )
                    )
                    if agrees
                    else ()
                ),
                # Where the values LAND is read off the body and its own
                # substitution, so it is a fact about this binder whether or
                # not the engine's list matching could say where they came
                # from.
                carried=_bound_values(
                    analysis.sites(body, filled), readable_names, False
                ),
                bound=pattern.subs(bindings),
                label="hand the body what the pattern bound",
                subject="pattern",
            )
        )
    return successors


def _open(
    space: Space,
    atom: Atom,
    lazy_cache: dict[str, frozenset[int]],
) -> bool:
    """Whether this term holds a variable the engine would have to SOLVE for.

    A variable in a position its head takes unevaluated is DATA. `add-atom`
    declares its second argument `Atom`, so
    `(add-atom &self (= (fib $n) ...))` stores a rule and never narrows `$n`,
    while `(> $n 0)` compares one the run has not bound and asking the engine
    for it enumerates rather than reduces. The question is asked of the whole
    term, level by level, because a quoted position quotes everything inside
    it.
    """
    if not atom.vars:
        return False
    if not isinstance(atom, Expression) or not atom.children:
        return True
    lazy = _lazy_positions(space, atom.children[0], lazy_cache)
    if not lazy:
        return True
    return any(
        index not in lazy and _open(space, child, lazy_cache)
        for index, child in enumerate(atom.children)
    )


def _visual_successors(
    space: Space,
    atom: Atom,
    protected: tuple[Atom, ...],
    lazy_cache: dict[str, frozenset[int]],
) -> list[_Successor]:
    """One visible rewrite of this term, leftmost-innermost, with what did it.

    The traversal is MeTTaScript's `reduceStep`: reduce the leftmost eager
    argument that can reduce, skipping the positions a head declares `Atom` or
    `Expression` so a branch that is not taken is never forced, and only then
    rewrite the whole term
    [source: MeTTaScript/packages/grapher/src/reduce.ts reduceStep].
    """
    if any(_same(atom, call) for call in protected):
        return []
    if isinstance(atom, Expression) and atom.children:
        items = list(atom.children)
        name = _head_name(atom)
        if name == "superpose" and len(items) == 2 and isinstance(items[1], Expression):
            fan = list(items[1].children)
            return [
                _Successor(
                    branch,
                    label="select the active branch",
                    # Which branch of the fan this is, in the whole form's own
                    # coordinates: the branches live under `superpose`'s one
                    # argument.
                    promoted=(1, fan.index(branch)),
                )
                for branch in _unique(fan)
            ]
        if name in ("if", "if*") and len(items) >= 4:
            condition = items[1]
            condition_text = str(condition).lower()
            if condition_text in ("true", "false"):
                taken = 2 if condition_text == "true" else 3
                return [
                    _Successor(
                        items[taken],
                        promoted=(taken,),
                        label="select the active branch",
                    )
                ]
            reduced = _visual_successors(space, condition, protected, lazy_cache)
            if reduced:
                return [_inside(successor, atom, 1) for successor in reduced]
        head = items[0]
        lazy = _lazy_positions(space, head, lazy_cache)
        for index in range(1, len(items)):
            if index in lazy:
                continue
            reduced = _visual_successors(space, items[index], protected, lazy_cache)
            if reduced:
                return [_inside(successor, atom, index) for successor in reduced]
        binder = _binder_successors(space, atom, lazy_cache)
        if binder:
            return binder
        contracted = _contractions(space, atom)
        if contracted:
            return contracted
    return [
        _Successor(successor)
        for successor in _eval_successors(space, atom, lazy_cache)
    ]


def _choose_successor(
    space: Space,
    candidates: list[_Successor],
    remaining: list[Step],
    answer: Atom,
) -> _Successor:
    """Which of several successors is the one this path took.

    One candidate is not a choice. The last resort below EVALUATES a candidate
    to the end to see whether it reaches the answer, and running that for a
    step with nothing to decide cost a full evaluation of the program per
    rewrite: `(compilefib)` spent its whole 2000000-inference budget inside
    this function on a walk that never had two candidates to weigh
    [measured 2026-09-03, ai-tmp/probe_bound_where.py].
    """
    if len(candidates) == 1:
        return candidates[0]
    if remaining:
        wanted = remaining[0].call
        for candidate in candidates:
            if _find_path(candidate.atom, wanted) is not None:
                return candidate
    for candidate in candidates:
        if _same(candidate.atom, answer):
            return candidate
    for candidate in candidates:
        if any(
            _same(result, answer)
            for result in _eval_successors(space, candidate.atom)
        ):
            return candidate
    return candidates[0]


def _rewrite_states(
    states: list[_PathState], current: Atom, successor: _Successor
) -> None:
    """The visible rewrite: the rule arrives, takes its values, then fires.

    The term HOLDS STILL while the rule that matched it comes in beside it,
    takes its values and becomes bound. Nothing about the term changes until
    the body replaces it, which is the one thing the rewrite does to it. Every
    channel emits this one sequence, so a step the engine walk found is drawn
    exactly like a step the derivation proved.
    """
    # Every hole of the equation this rewrite fills, in the order it is written.
    # The equation and its filled copy are the same term, so walking one against
    # the other says where each value LANDS -- which the drawing used to look
    # for by matching a node's text against the variable's name, and so found in
    # painting order rather than from the top down.
    holes = (
        ()
        if successor.instance is None or successor.bound is None
        else _bound_values(
            analysis.sites(successor.instance, successor.bound), {}, False
        )
    )
    if successor.instance is not None:
        _append(
            states,
            _PathState(
                current,
                "rule",
                f"match against {canonical_atom(successor.instance)}",
                match=successor.instance,
            ),
        )
        if successor.bindings:
            _append(
                states,
                _PathState(
                    current,
                    "substitute",
                    f"move the call's values into the {successor.subject}'s variables",
                    successor.bindings,
                    match=successor.instance,
                    carried=successor.carried,
                    holes=holes,
                ),
            )
        if successor.bound is not None:
            _append(
                states,
                _PathState(
                    current,
                    "bind",
                    f"materialize the bound {successor.subject}",
                    match=successor.bound,
                ),
            )
    # A term becoming a rule's body is a RULE firing, and a step the engine
    # took with no rule of the program behind it is a reduction. The kind is
    # read off whether a rule was drawn rather than stated twice.
    _append(
        states,
        _PathState(
            successor.atom,
            "rule" if successor.instance is not None else "reduce",
            successor.label,
            # Where each value the rewrite was holding has ended up. The
            # binding says where it stood, `carried` says where the body put
            # it, and the two together are one value's move across this step.
            moves=tuple(
                (origin, landing)
                for name, _value, origin in successor.bindings
                for held, _held_value, landing in successor.carried
                if held == name
            ),
            # Where the walk found the rewrite, prefixed by `_inside` on the way
            # back up. Recording it is the difference between a drawing knowing
            # which subterm became which and having to align two trees to guess.
            redex=successor.at,
            promoted=successor.promoted,
        ),
    )


def _note_pruned_branches(
    space: Space,
    current: Atom,
    pruned: dict[str, Atom] | None,
    key: str,
    iterations: int,
) -> None:
    """Record the superpose branches this space answers nothing for."""
    if (
        pruned is None
        or _head_name(current) != "superpose"
        or not isinstance(current, Expression)
        or len(current.children) != 2
        or not isinstance(current.children[1], Expression)
    ):
        return
    for branch_index, branch in enumerate(current.children[1].children):
        statuses = space.eval_status(branch)
        if statuses and all(status == "empty" for status, _answer in statuses):
            pruned.setdefault(
                f"{key}:{iterations}:{branch_index}:{atom_key(branch)}", branch
            )


def _walk(
    states: list[_PathState],
    current: Atom,
    answer: Atom,
    space: Space,
    max_steps: int,
    *,
    remaining: list[Step],
    stack: tuple[str, ...] = (),
    key: str = "",
    pruned: dict[str, Atom] | None = None,
) -> None:
    """Step one term toward its answer, one visible rewrite at a time.

    This is the whole of how a term gets from where it is to what it answers:
    take the leftmost-innermost rewrite it can make, and repeat. `remaining`
    are the derivation's own nested steps, spliced in where they apply so a
    nested rewrite is explained rather than jumped over.

    Every path uses this, whether it started from a fired equation's body or
    from the query itself. A query the derivation channel cannot prove used to
    get a two-state path straight to its answer instead, so
    `!(+ 2 (* 2 20))` went from the call to 42 without ever drawing
    `(+ 2 40)`: PeTTa's derivation reports that call as
    `(Error ... "+ expects two numbers")` because it does not evaluate the
    argument first, so there is no proof to walk and the arithmetic was the
    one thing on screen that never happened.

    The bound is on STATES rather than on iterations, because that is what
    `_combine_paths` measures: one rewrite is up to four frames, so a walk
    bounded at max_steps iterations could hand it four times max_steps frames
    and be refused for exceeding a limit it was written to respect.
    """
    lazy_cache: dict[str, frozenset[int]] = {}
    iterations = 0
    while not _same(current, answer) and len(states) < max_steps:
        iterations += 1
        # Control forms select their lazy branch before a nested rule inside
        # that branch can fire. In particular, superpose must widen to
        # ``a`` and ``(next a)`` before the latter is reduced to ``b``.
        if _head_name(current) in ("superpose", "if", "if*"):
            _note_pruned_branches(space, current, pruned, key, iterations)
            candidates = _visual_successors(
                space,
                current,
                tuple(child.call for child in remaining),
                lazy_cache,
            )
            if candidates:
                chosen = _choose_successor(space, candidates, remaining, answer)
                _rewrite_states(states, current, chosen)
                current = chosen.atom
                continue
        occurrence = None if not remaining else _find_path(current, remaining[0].call)
        if occurrence is not None:
            child = remaining.pop(0)
            child_states = _step_states(child, space, max_steps, (*stack, key), pruned)
            for child_state in child_states[1:]:
                current = _replace(current, occurrence, child_state.atom)
                _append(
                    states,
                    _PathState(
                        current,
                        child_state.kind,
                        child_state.label,
                        # A binding's position is where its value sits in the
                        # term ON SCREEN, and the nested call sits at
                        # `occurrence` inside it. Without the prefix, the `2`
                        # bound by `(fact 2)` inside `(* 3 (fact 2))` was
                        # looked up at [1], which is the 3.
                        tuple(
                            (name, value, (*occurrence, *path))
                            for name, value, path in child_state.bindings
                        ),
                        carried=tuple(
                            (name, value, (*occurrence, *path))
                            for name, value, path in child_state.carried
                        ),
                        # The holes are positions in the equation drawn BESIDE
                        # the term, which travels up unchanged, so they are not
                        # prefixed.
                        holes=child_state.holes,
                        moves=tuple(
                            ((*occurrence, *origin), (*occurrence, *landing))
                            for origin, landing in child_state.moves
                        ),
                        # Where the rewrite happened, said in the enclosing
                        # term's own coordinates. Every other path on this state
                        # is prefixed the same way, and leaving this one out
                        # made a step inside a subterm record no redex at all.
                        redex=(
                            None
                            if child_state.redex is None
                            else (*occurrence, *child_state.redex)
                        ),
                        promoted=(
                            None
                            if child_state.promoted is None
                            else (*occurrence, *child_state.promoted)
                        ),
                        # The instance travels up unchanged. It is drawn BESIDE
                        # the term rather than inside it, so there is nothing
                        # to substitute it into, and dropping it here left a
                        # nested rewrite with a binding and no equation to send
                        # it to.
                        match=child_state.match,
                    ),
                )
            continue
        candidates = _visual_successors(
            space,
            current,
            tuple(child.call for child in remaining),
            lazy_cache,
        )
        if not candidates:
            break
        chosen = _choose_successor(space, candidates, remaining, answer)
        _rewrite_states(states, current, chosen)
        current = chosen.atom
    _append(states, _PathState(answer, "answer", f"answer {canonical_atom(answer)}"))


def _engine_path(
    query: Atom,
    answer: Atom,
    space: Space,
    max_steps: int,
    pruned: dict[str, Atom] | None = None,
    missing: list[str] | None = None,
) -> list[_PathState]:
    """One answer's path when the derivation channel offers no proof of it.

    A walk that runs out of BUDGET keeps the steps it took and ends at the
    answer, with the reason travelling on the Reduction. The budget is a bound
    this library armed, so the walk stopping is a fact about the drawing rather
    than one about the program, and a partial explanation plus a stated reason
    beats refusing a call the engine answered.
    """
    states = [_PathState(query, "query", f"evaluate {canonical_atom(query)}")]
    try:
        _walk(
            states,
            query,
            answer,
            space,
            max_steps,
            remaining=[],
            key=atom_key(query),
            pruned=pruned,
        )
    except ResourceLimitError as error:
        if missing is None:
            raise
        missing.append(f"walk: {type(error).__name__}: {error}")
        _append(states, _PathState(answer, "answer", f"answer {canonical_atom(answer)}"))
    return states


def _step_states(
    step: Step,
    space: Space,
    max_steps: int,
    stack: tuple[str, ...] = (),
    pruned: dict[str, Atom] | None = None,
) -> list[_PathState]:
    call_key = atom_key(step.call)
    if call_key in stack:
        return [
            _PathState(step.call, "reduce", f"evaluate {canonical_atom(step.call)}"),
            _PathState(step.answer, "answer", f"answer {canonical_atom(step.answer)}"),
        ]
    states = [_PathState(step.call, "query", f"evaluate {canonical_atom(step.call)}")]
    parts = _equation_parts(step.equation)
    bindings, positional = (
        (None, False)
        if parts is None
        else _aligned_bindings(space, parts[0], step.call)
    )
    if parts is None or bindings is None:
        # No equation fired HERE, but the call's own arguments may still have
        # reduced, and each of those is a step of its own.
        _walk(
            states,
            step.call,
            step.answer,
            space,
            max_steps,
            remaining=[
                child for child in step.children if isinstance(child, Step)
            ],
            stack=stack,
            key=call_key,
            pruned=pruned,
        )
        return states
    lhs, rhs = parts
    equation = step.equation
    if rhs.subs(bindings).vars:
        # The body still holds a variable the call did not reach. An equation
        # whose body legitimately introduces one, such as a let, looks the
        # same here, so ask the space rather than assume: a repair that finds
        # nothing to alias leaves the instance exactly as it arrived.
        aliased = _aliased_equation(space, equation)
        aliased_parts = None if aliased is None else _equation_parts(aliased)
        if aliased_parts is not None:
            aliased_bindings, aliased_positional = _aligned_bindings(
                space, aliased_parts[0], step.call
            )
            if aliased_bindings is not None:
                equation = aliased
                lhs, rhs = aliased_parts
                bindings = aliased_bindings
                positional = aliased_positional
    readable_equation, readable_names = _machine_variables(equation)
    if not isinstance(readable_equation, Expression):
        raise TypeError("selected equation did not remain an expression")
    bound_body = rhs.subs(bindings)
    _rewrite_states(
        states,
        step.call,
        _Successor(
            bound_body,
            instance=readable_equation,
            bindings=(
                _bound_values(
                    analysis.sites(lhs, lhs.subs(bindings)), readable_names, True
                )
                if positional
                else ()
            ),
            carried=_bound_values(
                analysis.sites(rhs, bound_body), readable_names, False
            ),
            bound=equation.subs(bindings),
            label="reduce the bound equation to its body",
        ),
    )

    _walk(
        states,
        bound_body,
        step.answer,
        space,
        max_steps,
        remaining=[child for child in step.children if isinstance(child, Step)],
        stack=stack,
        key=call_key,
        pruned=pruned,
    )
    return states


def _proof_path(
    proof: Derivation,
    space: Space,
    max_steps: int,
    pruned: dict[str, Atom] | None = None,
    missing: list[str] | None = None,
) -> list[_PathState] | None:
    boundary = [
        _PathState(proof.call, "query", f"evaluate {canonical_atom(proof.call)}"),
        _PathState(proof.answer, "answer", f"answer {canonical_atom(proof.answer)}"),
    ]
    root = next(
        (
            child
            for child in proof.children
            if isinstance(child, Step) and _same(child.call, proof.call)
        ),
        None,
    )
    if root is None:
        # A proof with no step for its own call explains NOTHING: it says the
        # answer is so and not how, which is the query and the answer with
        # nothing between them. Answering None rather than that pair lets the
        # caller walk instead, and the walk knows where the rewrite happened.
        # metta-node's derivation hands back exactly this for
        # `(match &self (the-answer $v) $v)` -- one child of kind `fact` --
        # where this engine hands back no proof at all and the walk ran; the two
        # then disagreed about the redex of every such call, and nothing
        # compared redexes until now [measured 2026-09-06].
        return None
    try:
        return _step_states(root, space, max_steps, pruned=pruned)
    except ResourceLimitError as error:
        # See `_engine_path`: the budget is this library's, so it costs the
        # explanation rather than the call.
        if missing is None:
            raise
        missing.append(f"proof: {type(error).__name__}: {error}")
        return boundary


def _frame_label(
    states: list[_PathState], widened: bool, final: bool
) -> tuple[FrameKind, str]:
    if final:
        return "answer", "completed PeTTa answer frontier"
    if widened:
        return "branch", f"branch into {len(states)} alternatives"
    priority: tuple[FrameKind, ...] = (
        "substitute",
        "bind",
        "rule",
        "reduce",
        "prune",
        "parallel",
        "answer",
        "query",
        "branch",
    )
    for kind in priority:
        labels = [state.label for state in states if state.kind == kind]
        if labels:
            return kind, labels[0]
    return "reduce", "reduce the active expression"


def _combine_paths(
    query: Atom,
    answers: tuple[Atom, ...],
    paths: list[list[_PathState]],
    max_steps: int,
    missing: list[str] | None = None,
) -> tuple[ReductionFrame, ...]:
    """The paths, advanced together, one frame per visible change.

    A path longer than the step budget is CUT and the reason travels on the
    Reduction. Refusing instead lost the whole program: the small-step walk
    explains a recursion rewrite by rewrite, so fifteen of PeTTa's 238 corpus
    programs run past 300 states and every one of them stopped being drawn at
    all [measured 2026-09-03, ai-tmp/sweep_render.py]. The last frame is still
    the engine's own answer, so what is cut is the middle of the explanation
    and `missing` says so.
    """
    positions = [0] * len(paths)
    frames = [
        ReductionFrame((_readable(query),), "query", f"evaluate {canonical_atom(query)}")
    ]
    for _ in range(max_steps):
        if all(position == len(path) - 1 for position, path in zip(positions, paths)):
            break
        previous = frames[-1].frontier
        previous_calls = len(previous) - len(frames[-1].matches)
        advanced: list[_PathState] = []
        for index, path in enumerate(paths):
            if positions[index] < len(path) - 1:
                positions[index] += 1
            advanced.append(path[positions[index]])
        calls = _unique([_readable(state.atom) for state in advanced])
        positions_of = {atom_key(atom): index for index, atom in enumerate(calls)}
        # One instance per (call, equation) pair, named after the lowest
        # numbered path using it. Two paths matching one call against two
        # equations really are two instances -- `(= (coin) Heads)` and
        # `(= (coin) Tails)` both match `(coin)` and drawing one would say the
        # other never ran -- but two answers out of ONE equation, which is what
        # a `superpose` body gives, are one instance drawn once. Pairing on the
        # CALL too keeps two paths rewriting different terms with the same
        # equation apart, because their bindings are not the same bindings.
        matches: list[Match] = []
        instances: dict[tuple[str, str], int] = {}
        for index, state in enumerate(advanced):
            if state.match is None:
                continue
            key = (atom_key(state.atom), atom_key(state.match))
            if key in instances:
                continue
            instances[key] = len(matches)
            matches.append(
                Match(
                    path=index,
                    call=positions_of[atom_key(state.atom)],
                    atom=_readable(state.match),
                    bindings=state.bindings,
                    carried=state.carried,
                    holes=state.holes,
                )
            )
        # The instances are part of the frontier, at the end of it, because
        # they are on screen. Handing them to renderers separately would let
        # any caller that draws a `ReductionFrame` directly lose them.
        frontier = (*calls, *(match.atom for match in matches))
        same_frontier = tuple(map(atom_key, frontier)) == tuple(
            map(atom_key, previous)
        )
        if same_frontier and not any(match.bindings for match in matches):
            continue
        final = all(
            position == len(path) - 1 for position, path in zip(positions, paths)
        )
        # Widening is about the CALLS. An equation instance arriving beside a
        # call adds a head without branching anything, and counting it made the
        # frame announce "branch into 2 alternatives" over one rewrite.
        kind, label = _frame_label(advanced, len(calls) > previous_calls, final)
        # Which head each move happened in, so the drawing can find the two
        # nodes it names. A state that moved nothing contributes nothing.
        moves = tuple(
            (positions_of[atom_key(state.atom)], origin, landing)
            for state in advanced
            for origin, landing in state.moves
            if atom_key(state.atom) in positions_of
        )
        # Where each advancing head was rewritten, which the walk knew and used
        # to throw away. It is what says which subterm became which without
        # anything downstream aligning two trees to work it out.
        redexes = tuple(
            (positions_of[atom_key(state.atom)], state.redex, state.promoted)
            for state in advanced
            if state.redex is not None and atom_key(state.atom) in positions_of
        )
        frames.append(
            ReductionFrame(
                frontier,
                kind,
                label,
                matches=tuple(matches),
                moves=moves,
                redexes=redexes,
            )
        )
    else:
        if missing is not None:
            missing.append(
                f"steps: the visual reduction was cut at max_steps={max_steps}"
            )

    final_frontier = tuple(_readable(answer) for answer in answers)
    # A call that answers NOTHING is an outcome, not a failure: a match that
    # finds nothing and a call whose input never arrives both reduce to no
    # results, which is `(empty)` and is what the engine reports. Saying
    # "completed PeTTa answer frontier" over an empty frontier would claim
    # answers that are not there.
    settled = (
        "completed PeTTa answer frontier"
        if final_frontier
        else "completed with no answers"
    )
    if tuple(map(atom_key, frames[-1].frontier)) != tuple(
        map(atom_key, final_frontier)
    ):
        frames.append(ReductionFrame(final_frontier, "answer", settled))
    elif frames[-1].kind != "answer":
        frames[-1] = ReductionFrame(frames[-1].frontier, "answer", settled)
    return tuple(frames)


@dataclass
class _ObservedCall:
    depth: int
    term: Atom
    event_index: int
    exited: bool = False
    close_index: int | None = None


@dataclass(frozen=True)
class _ObservedEvent:
    depth: int
    kind: Literal["call", "exit"]
    term: Atom
    answer: Atom | None
    call: _ObservedCall


def _trace_event(event: Any, index: int) -> tuple[int, str, Atom, Atom | None]:
    """One public ``TraceEvent``, checked once for both readers of the stream.

    A trace event is a record this library does not own, so what it must carry
    is stated here rather than at each place that reads one.
    """
    depth = getattr(event, "depth", None)
    kind = getattr(event, "kind", None)
    term = getattr(event, "term", None)
    answer = getattr(event, "answer", None)
    if isinstance(depth, bool) or not isinstance(depth, int) or depth < 0:
        raise TypeError(f"PeTTa trace event {index} has an invalid depth")
    if kind not in ("call", "exit") or not isinstance(term, Atom):
        raise TypeError(f"PeTTa trace event {index} is not a public TraceEvent")
    if kind == "exit" and not isinstance(answer, Atom):
        raise TypeError(f"PeTTa trace exit event {index} has no Atom answer")
    return depth, kind, term, answer


def _observed_trace(
    events: list[Any],
) -> tuple[list[_ObservedEvent], list[_ObservedCall]]:
    """Validate PeTTa's flat trace and associate exits with their open call."""
    active: list[_ObservedCall] = []
    calls: list[_ObservedCall] = []
    observed: list[_ObservedEvent] = []

    def close_from(depth: int, event_index: int) -> None:
        while active and active[-1].depth >= depth:
            active.pop().close_index = event_index

    for index, event in enumerate(events):
        depth, kind, term, answer = _trace_event(event, index)
        if kind == "call":
            close_from(depth, index)
            call = _ObservedCall(depth, term, index)
            active.append(call)
            calls.append(call)
            observed.append(_ObservedEvent(depth, kind, term, None, call))
            continue
        call = next(
            (
                candidate
                for candidate in reversed(active)
                if candidate.depth == depth and unify(candidate.term, term) is not None
            ),
            None,
        )
        if call is None:
            raise ValueError(
                f"PeTTa trace exit event {index} has no matching open call"
            )
        call.exited = True
        observed.append(_ObservedEvent(depth, kind, term, answer, call))
    close_from(0, len(events))
    return observed, calls


def _failed_trace_calls(events: list[Any]) -> list[Atom]:
    """Recover calls with no matching exit from PeTTa's public trace stream."""
    _observed, calls = _observed_trace(events)
    return [call.term for call in calls if not call.exited]


def _has_nested_steps(proofs: list[Derivation]) -> bool:
    pending = [
        child for proof in proofs for child in proof.children if isinstance(child, Step)
    ]
    while pending:
        step = pending.pop()
        nested = [child for child in step.children if isinstance(child, Step)]
        if nested:
            return True
        pending.extend(nested)
    return False


def _trace_frames(
    events: list[Any],
    *,
    include_success: bool,
    include_failed: bool,
) -> list[ReductionFrame]:
    """The public trace's calls, each drawn inside the calls it is nested in.

    PeTTa's trace is a flat stream of call and exit records carrying a nesting
    DEPTH, which is the caller relation and the only context there is: a call
    at depth 3 was made while the depth-2 call was open. It does not carry the
    term the nested call sits inside, so `(fib 4)` cannot be spliced into
    `(+ (fib 4) (fib 3))` the way a derivation's nested step is; what it can be
    drawn as is what it is, one of the calls that are open at that moment.

    So the frontier is the OPEN CALL STACK. A call joins it, the calls that
    made it stay on screen underneath, an exit puts the answer in that call's
    place, and then it leaves. Drawing each event as a lone term instead put
    `(compilefib)`'s whole `fib` recursion through one unconnected node, which
    flickered `(fib 5) -> (fib 4) -> ... -> 1 -> 0 -> 1 -> 2 -> 3 -> 5` with
    nothing on screen to say where any of it came from [reported 2026-09-02].
    This is the Byrd box model's picture of a call: the ports are the same
    call, exit and fail, and the stack is what makes them legible.
    """
    observed, calls = _observed_trace(events)
    closures: dict[int, list[_ObservedCall]] = {}
    for call in calls:
        if call.close_index is not None:
            closures.setdefault(call.close_index, []).append(call)

    frames: list[ReductionFrame] = []
    # The calls open right now, outermost first, each with the term standing in
    # its place. A pair rather than the call alone, because an exit replaces
    # the call's term with its answer for the one frame that shows the answer.
    stack: list[list[Any]] = []

    def frontier() -> tuple[Atom, ...]:
        return tuple(term for _call, term in stack)

    for index in range(len(observed) + 1):
        for call in reversed(closures.get(index, [])):
            if include_failed and not call.exited and call.depth > 0:
                frames.append(
                    ReductionFrame(
                        (Expression((S["pruned"], call.term)),),
                        "prune",
                        f"pruned branch {canonical_atom(call.term)} produced no answer",
                    )
                )
        if index == len(observed):
            continue
        event = observed[index]
        if event.depth == 0:
            continue
        if event.kind == "call":
            while stack and stack[-1][0].depth >= event.depth:
                stack.pop()
            stack.append([event.call, event.term])
            if (event.call.exited and include_success) or (
                not event.call.exited and include_failed
            ):
                frames.append(
                    ReductionFrame(
                        frontier(),
                        "query",
                        f"call depth {event.depth}: {canonical_atom(event.term)}",
                    )
                )
            continue
        if not include_success:
            continue
        while stack and stack[-1][0] is not event.call:
            stack.pop()
        if not stack:
            stack.append([event.call, event.call.term])
        # A call term with no variable in it can bind nothing, so neither the
        # walk nor the renaming is worth doing: on `ch12/04-peanofast.metta`
        # they ran for all 2,501 exits and cost 27.6 of the drawing's 150
        # seconds, and the terms they walked are large
        # [measured 2026-09-03, ai-tmp/profile_drawing.py]. The renaming is
        # only how a binding is NAMED, so it waits until there is one.
        binding_set: BindingSet = ()
        if event.call.term.vars:
            found = analysis.sites(event.call.term, event.term)
            if found:
                _readable, readable_names = _machine_variables(event.call.term)
                binding_set = _bound_values(found, readable_names, True)
        if binding_set and not _same(event.call.term, event.term):
            # No instance, so no arrow. A public-trace call binds its own
            # variable by evaluating: `(foo $x)` exits as `(foo 3)` and the 3
            # was produced inside the call rather than taken from a term on
            # screen. The hole filling between these two frames is the whole
            # of what happened, and an arrow would have to invent a source
            # for it.
            stack[-1][1] = event.call.term
            frames.append(
                ReductionFrame(
                    frontier(),
                    "substitute",
                    f"move call-depth {event.depth} values into variable holes",
                )
            )
            stack[-1][1] = event.term
            frames.append(
                ReductionFrame(
                    frontier(),
                    "bind",
                    f"materialize call-depth {event.depth} substitutions",
                )
            )
        assert event.answer is not None
        stack[-1][1] = event.answer
        frames.append(
            ReductionFrame(
                frontier(),
                "reduce",
                f"exit depth {event.depth}: {canonical_atom(event.answer)}",
            )
        )
        stack.pop()
    return frames


def _parallel_trace_frames(
    events: list[Any],
    branches: tuple[Atom, ...],
    *,
    show_pruned: bool,
    pruned_indices: frozenset[int],
    collapsed_completions: tuple[Atom, ...] = (),
) -> list[ReductionFrame]:
    """Render hyperpose without inventing branch identity from a flat trace.

    PeTTa merges worker events in completion order, but public ``TraceEvent``
    has no branch, call, parent, thread, or timestamp field. The trace can
    therefore reveal an unordered stream of observed answers, not which
    source lane produced each answer.
    """
    if not branches:
        return []
    exits: list[Atom] = []
    for event_index, event in enumerate(events):
        depth, kind, term, answer = _trace_event(event, event_index)
        # Every hyperpose worker starts its own trace-depth counter at zero.
        # A deeper exit is nested work inside a lane, even when a broad source
        # branch such as ``(walk $x)`` also unifies with that nested call.
        if (
            kind == "exit"
            and depth == 0
            and any(unify(branch, term) is not None for branch in branches)
        ):
            assert isinstance(answer, Atom)
            exits.append(answer)

    from_collapse = not exits and bool(collapsed_completions)
    if from_collapse:
        exits.extend(collapsed_completions)

    frames = [
        ReductionFrame(
            branches,
            "parallel",
            f"start {len(branches)} parallel branches",
        )
    ]
    observed_answers: list[Atom] = []
    for completion, answer in enumerate(exits, start=1):
        observed_answers.append(answer)
        frames.append(
            ReductionFrame(
                tuple(observed_answers),
                "parallel",
                (
                    f"{'collapsed' if from_collapse else 'observed'} parallel "
                    f"completion {completion}/{len(exits)}; "
                    + (
                        "collapse result preserves completion order but has no branch identity"
                        if from_collapse
                        else "public trace has no branch identity"
                    )
                ),
            )
        )
    if show_pruned and pruned_indices:
        frames.append(
            ReductionFrame(
                tuple(
                    Expression((S["pruned"], branch))
                    if index in pruned_indices
                    else branch
                    for index, branch in enumerate(branches)
                ),
                "parallel",
                "isolated eval_status confirms the retained failed lanes",
            )
        )
    return frames


def _parallel_pruned_indices(
    space: Space,
    branches: tuple[Atom, ...],
) -> frozenset[int]:
    """Confirm empty hyperpose lanes through isolated public status probes."""
    pruned: set[int] = set()
    for index, branch in enumerate(branches):
        with space.copy() as diagnostics:
            statuses = diagnostics.eval_status(branch)
        if statuses and all(status == "empty" for status, _answer in statuses):
            pruned.add(index)
    return frozenset(pruned)


def _include_trace_frames(
    frames: tuple[ReductionFrame, ...],
    trace_frames: list[ReductionFrame],
    max_steps: int,
    missing: list[str] | None = None,
) -> tuple[ReductionFrame, ...]:
    """Insert completed public trace observations before the final answer."""
    if not trace_frames:
        return frames
    answer = frames[-1] if frames[-1].kind == "answer" else None
    expanded = list(frames[:-1] if answer is not None else frames)
    expanded.extend(trace_frames)
    if answer is not None:
        expanded.append(answer)
    return _within_budget(expanded, max_steps, missing)


def _within_budget(
    frames: list[ReductionFrame],
    max_steps: int,
    missing: list[str] | None,
) -> tuple[ReductionFrame, ...]:
    """Keep the drawing inside its step budget, ending on the answer.

    The answer is the engine's, so it is what survives a cut; the explanation
    in front of it is what the budget spends.
    """
    if len(frames) <= max_steps + 1:
        return tuple(frames)
    if missing is not None:
        missing.append(
            f"steps: the visual reduction was cut at max_steps={max_steps}"
        )
    answer = frames[-1] if frames[-1].kind == "answer" else None
    kept = frames[: max_steps if answer is not None else max_steps + 1]
    return tuple(kept if answer is None else [*kept, answer])


def _include_pruned_frames(
    frames: tuple[ReductionFrame, ...],
    calls: list[Atom],
    max_steps: int,
    missing: list[str] | None = None,
) -> tuple[ReductionFrame, ...]:
    """Insert observed failed branches before the authoritative answer frontier."""
    if not calls:
        return frames
    answer = frames[-1] if frames[-1].kind == "answer" else None
    expanded = list(frames[:-1] if answer is not None else frames)
    for call in calls:
        expanded.append(
            ReductionFrame((call,), "query", f"inspect branch {canonical_atom(call)}")
        )
        expanded.append(
            ReductionFrame(
                (Expression((S["pruned"], call)),),
                "prune",
                f"pruned branch {canonical_atom(call)} produced no answer",
            )
        )
    if answer is not None:
        expanded.append(answer)
    return _within_budget(expanded, max_steps, missing)


def _include_collapse_frames(
    frames: tuple[ReductionFrame, ...],
    result: Atom,
) -> tuple[ReductionFrame, ...]:
    """Show the gathering itself: the alternatives, then the one term.

    `collapse` turns many answers into one expression, and that turn IS the
    drawing: the alternatives stand apart, then become the members of a single
    term, so a stack becomes a row. Both frames used to hold the collected term
    already, so nothing changed between them and a labelled horizontal rule was
    drawn across the picture to say what had happened instead of showing it.
    """
    answer = frames[-1] if frames[-1].kind == "answer" else None
    expanded = list(frames[:-1] if answer is not None else frames)
    gathering = (
        tuple(result.children)
        if isinstance(result, Expression) and result.children
        else (result,)
    )
    expanded.extend(
        (
            ReductionFrame(
                gathering,
                "join-wait",
                f"{len(gathering)} alternatives, each still its own term",
            ),
            ReductionFrame(
                (result,),
                "join-pass",
                f"collected into one term of {len(gathering)}",
            ),
        )
    )
    if answer is not None:
        expanded.append(answer)
    return tuple(expanded)


#: The engine's own library space. It is not a program's, so it is never
#: photographed and never put back.
BUILTIN_SPACE = "&metta"


def _ours(name: str) -> bool:
    """Whether a space is this library's own rather than the program's.

    The photograph is of what the PROGRAM has, so that a write the program
    makes can be put back. Three spaces are not the program's: the engine's
    own `&metta`, the scratch a run happens in, and the space holding the
    matcher a rewrite is read with. Leaving the last one out of that list made
    `_develop` drop it as something the program had made, and every later
    analysis in the process asked a space that no longer existed.
    """
    return (
        name == BUILTIN_SPACE
        or name == analysis.ANALYSIS_SPACE
        or name.startswith(_SCRATCH_PREFIX)
    )


# How many trace events ONE call may record. The engine's own default, and
# deliberately not a second opinion: since pymetta 0.7.0 a trace that reaches
# its bound answers the prefix it recorded with `Trace.truncated` set instead
# of raising, and a second bound in cells of the engine's store is what
# actually bounds the memory. So this decides DETAIL and nothing else -- the
# head that once took over 14 GB now stops at 4,035 events and 0.38 GB at any
# count from 10,000 to 1,000,000 [measured 2026-09-04,
# ai-tmp/probe_trace_now.py].
#
# Detail is what it was measured on. Over the 238-program corpus, 10,000 draws
# 234 programs and 19,243 frames in 1,234 seconds, 50,000 draws 234 and 19,241
# in 1,338, and 200,000 draws 232 and 18,932 in 1,288. No program that renders
# at both differs by a frame between 10,000 and 200,000; the one program that
# moves at all is `ch22/01-measure.metta`, which calls `ws-sample!` and varies
# run to run [measured 2026-09-04, ai-tmp/sweep_render.py at all three].
DEFAULT_MAX_EVENTS = 10_000

#: The scratch spaces this library owns. A pettagrapher scratch is NAMED and
#: kept, because dropping one returns its name to the engine's ANONYMOUS pool
#: and a space that takes a pooled name back can answer twice: a fresh space
#: holding one `(= (double $x) (* 2 $x))` answered `(double 21)` with `42` and
#: `42` once enough anonymous spaces had been allocated and released ahead of
#: it [measured 2026-09-03; reproduced by eleven earlier tests, none of which
#: reproduces it alone]. Keeping the names out of that pool keeps every module
#: this library compiles into its own, for the life of the process.
_SCRATCH_PREFIX = "&pettagrapher-scratch-"
_SCRATCH_LOCK = threading.Lock()
_SCRATCH_FREE: list[str] = []
_SCRATCH_MADE = 0


def _take_scratch() -> str:
    """A scratch name no other live isolation is using."""
    global _SCRATCH_MADE
    with _SCRATCH_LOCK:
        if _SCRATCH_FREE:
            return _SCRATCH_FREE.pop()
        _SCRATCH_MADE += 1
        return f"{_SCRATCH_PREFIX}{_SCRATCH_MADE}"


def _give_scratch(name: str) -> None:
    """Hand one scratch name back for the next isolation to take."""
    with _SCRATCH_LOCK:
        _SCRATCH_FREE.append(name)


@contextmanager
def isolated(base: Space) -> Iterator[Space]:
    """The program's own space, and every other space put back as it was found.

    A program runs in a space CONTEXT of its own, which is the one thing that
    makes `&self` mean the space being drawn. `Space.copy()` looks like the
    obvious answer and is not one: `&self` inside a copy still names the
    ORIGINAL space, so `!(add-atom &self X)` run in a copy lands in the base
    and is still there when the copy has gone, and the drawing then has to
    choose between the copy the program's forms went into and the base its
    writes went to. Hiding the base is what made
    `!(add-atom &self (parent tom bob))` end on an empty canvas -- the atom was
    in `&self`, and `&self` was the space being hidden -- while showing the
    copy is what let `!(remove-atom &self X)` leave X on screen after the
    program had removed it [measured 2026-09-02, ai-tmp/probe_writes.py].
    `base.metta.space()` is neither: it makes the scratch the ambient space, so
    `&self` IS the space the program's forms are in and a write lands where the
    reader is looking. What the base holds is COPIED in, so the program runs
    against the same atoms it would have run against and every write, addition
    and removal behaves exactly as it would there. `inherits=base` reads the
    same atoms without copying them and was rejected for one difference that
    matters: `!(remove-atom &self X)` on an inherited atom does not take it, so
    a program that removes a fact the caller supplied would have been drawn
    still holding it [measured 2026-09-02, ai-tmp/probe_inherits.py].

    The base is then never written to, and never restored. Restoring it meant
    clearing it and re-storing what it held, and `Space.clear` takes the
    module's compiled state with it: a Python `define` anywhere in the engine
    compiles to a body calling `py-operator` in `&self`'s module, so clearing
    `&self` left every such definition raising
    `Unknown procedure: '$metta_exec:&self':'py-operator'/4` for the rest of
    the session [measured 2026-09-02, ai-tmp/probe_define_leak.py].

    The photograph is still taken, for the OTHER spaces. A program that writes
    to a named space writes to the one space every context shares, and a
    program that binds a new one leaves it behind; both would otherwise be
    drawn around the next program. Put back by clearing and re-storing rather
    than by removing what appeared, because removal matches by UNIFICATION at
    the engine door that both `remove()` and `-=` go through: asked to take
    `(p 1)` from a space holding `(p $x)` and two `(p 1)`, it takes `(p $x)`
    [measured 2026-09-01]. A space the program created is dropped rather than
    restored, since there was nothing to restore it to.
    """
    # Before the photograph, because every channel below runs inside a
    # rolled-back transaction and a rollback is engine-wide.
    analysis.prepare(base)
    if getattr(base, "name", "").startswith(_SCRATCH_PREFIX):
        # Already a scratch this library made, so there is nothing to isolate
        # it from and nesting one inside another only copies the program again:
        # `program_reduction` opens one for the whole run and `reduction_trace`
        # opened another per call, which on a program with a large space and
        # many heads spent the run storing its atoms over and over
        # [measured 2026-09-03, ai-tmp/time_channels.py]. Every channel of the
        # analysis undoes its own writes, so there is nothing left to put back.
        yield base
        return
    before = _photograph(base)
    name = _take_scratch()
    try:
        with base.metta.space(name) as scratch:
            try:
                _rebuild(scratch, list(base.atoms()))
                yield scratch
            finally:
                _rebuild(scratch, [])
    finally:
        _give_scratch(name)
        _develop(base, before)


def _photograph(base: Space) -> dict[str, tuple[str | None, list[Atom]]]:
    """What every space this engine has is holding, and its content digest."""
    try:
        names = list(base.space_names())
    except MettaError:
        return {}
    held: dict[str, tuple[str | None, list[Atom]]] = {}
    for name in names:
        if _ours(name):
            continue
        try:
            handle = base.metta.space(name)
            held[name] = (_digest(handle), list(handle.atoms()))
        except (MettaError, ValueError, TypeError):
            continue
    return held


def _digest(handle: Space) -> str | None:
    """This space's content hash, or None when the engine will not take one.

    A canonical sha256 the engine computes over the stored atoms, which is the
    comparison `_restore` wants and is one crossing rather than one per atom:
    reading and canonicalising every atom to decide whether a space had changed
    cost 180 of the 250 seconds a peano program spent being drawn
    [measured 2026-09-03, ai-tmp/time_walk.py]. A space holding a live host
    object has no digest, because such an object has no identity across
    processes, and those spaces fall back to reading their atoms.
    """
    try:
        return handle.digest()
    except (MettaError, ValueError, TypeError):
        return None


def _develop(base: Space, before: dict[str, tuple[str | None, list[Atom]]]) -> None:
    """Put every space back the way the photograph found it."""
    try:
        names = list(base.space_names())
    except MettaError:
        return
    for name in names:
        if _ours(name):
            continue
        try:
            handle = base.metta.space(name)
        except (MettaError, ValueError, TypeError):
            continue
        if name not in before:
            # The program made this one. Nothing to put back.
            try:
                handle.drop()
            except (MettaError, ValueError, TypeError, AttributeError):
                pass
            continue
        _restore(handle, *before[name])


def _restore(handle: Space, digest: str | None, was: list[Atom]) -> None:
    """One space, back to the atoms it held, without clearing it.

    Compared by the engine's own content DIGEST, which canonicalises. Comparing
    the printed atoms instead never matched a space holding an equation, since
    every read renames its machine variables: `(= (double $x) ...)` prints
    `$_1`, then `$_2`, then `$_3` on three consecutive reads.

    Emptied ATOM BY ATOM rather than with `Space.clear`, which takes the
    module's compiled state with it. Clearing `&self` unregisters the engine's
    own predicates for the rest of the PROCESS: `(get-type let)` answered the
    type before and raised
    `Unknown procedure: '$metta_exec:&self':get_type_rule/2` after, in that
    engine and in every `Space()` opened afterwards, so `_lazy_positions` then
    read no type for any head and the walk descended into branches MeTTa never
    evaluates. A Python `define` broke the same way, on `py-operator/4`.
    Removing each atom leaves both intact
    [measured 2026-09-02, ai-tmp/probe_empty_by_remove.py,
    ai-tmp/probe_define_survives.py].

    Removal takes ONE UNIFYING occurrence, so which atom a single removal takes
    is not decidable here: asked to take `(p 1)` from a space holding `(p $x)`
    and two `(p 1)`, it takes `(p $x)` [measured 2026-09-01]. Emptying does not
    have to decide, because everything goes; the photograph then puts the
    survivors back in the order it found them, which is the order the engine
    tries equations in.
    """
    try:
        if _unchanged(handle, digest, was):
            return
        _reseed(handle, was)
    except (MettaError, ValueError, TypeError, RuntimeError):
        # A space whose atoms no removal takes cannot be put back from here.
        # `&family-child` INHERITS its parent's atoms, and an inherited atom is
        # not this space's to remove [measured 2026-09-03,
        # ch19/01-inherited_spaces.metta]. Restoring is best effort; refusing
        # to draw a program over a space it does not own is not.
        return


def emptied(space: Space) -> None:
    """Remove every atom from one space, without clearing it.

    `Space.clear` takes the module's compiled state with it. Clearing `&self`
    unregisters the engine's own predicates for the rest of the PROCESS:
    `(get-type let)` answered the type before and raised
    `Unknown procedure: '$metta_exec:&self':get_type_rule/2` after, in that
    engine and in every `Space()` opened afterwards, and a Python `define`
    broke the same way on `py-operator/4`
    [measured 2026-09-02, ai-tmp/probe_empty_by_remove.py,
    ai-tmp/probe_define_survives.py]. Removing each atom leaves both intact and
    empties the space just as well, which is what this library does and what a
    caller who wants a clean space should do.
    """
    if not isinstance(space, Space):
        raise TypeError(f"space must be a metta Space, got {type(space).__name__}")
    _reseed(space, [])


def _unchanged(handle: Space, digest: str | None, was: list[Atom]) -> bool:
    """Whether this space is holding exactly what the photograph found."""
    if digest is not None:
        now = _digest(handle)
        if now is not None:
            return now == digest
    return [atom_key(atom) for atom in handle.atoms()] == [
        atom_key(atom) for atom in was
    ]


def _rebuild(handle: Space, atoms: list[Atom]) -> None:
    """Put a space THIS LIBRARY OWNS back, by clearing it and storing again.

    `Space.clear` takes the module's compiled state with it, which is why no
    space a caller owns is ever restored this way. A scratch's module holds
    nothing but the program stored into it a moment ago, so clearing it costs
    that and nothing else, and it costs no READ: emptying by removal has to
    fetch every atom first to know what to remove, which decoded a peano
    program's terms 53 times and spent 46 of the 142 seconds it took to draw
    [measured 2026-09-03, ai-tmp/time_walk.py]. Clearing the scratch leaves a
    Python `define`, `(get-type let)` and the answer-table reset all intact
    [measured 2026-09-03, ai-tmp/probe_scratch_clear.py].
    """
    handle.clear()
    if atoms:
        handle.add(*atoms)


def _reseed(handle: Space, atoms: list[Atom]) -> None:
    """Empty one space, then store `atoms` back in the order they were found.

    One crossing per pass rather than one per atom: `remove` and `add` are both
    variadic and each takes the lot inside one engine transaction.
    """
    while True:
        held = list(handle.atoms())
        if not held:
            break
        handle.remove(*held)
        if len(list(handle.atoms())) >= len(held):
            raise RuntimeError(
                f"emptying {handle} left {len(held)} atoms no removal took"
            )
    if atoms:
        handle.add(*atoms)


class _Rolled(Exception):
    """Raised to end a transaction that was only ever opened to be undone."""


def _derived(space: Space, query: Atom) -> list[Any]:
    """Every proof of `query`, read without leaving anything behind.

    The derivation writes through a copy AND through the ambient space: proving
    `(add-atom &self (parent tom bob))` put the atom in the engine's root
    `&self` while every other channel wrote into the scratch, and a peano
    program left 7500 atoms there that then cost 55 of the 134 seconds it took
    to draw, taking them back out again
    [measured 2026-09-03, ai-tmp/probe_derivation_rollback.py]. An engine
    transaction undoes them where they land, and undoes them faster than the
    same run without one. It is rolled back deliberately: the proofs are what
    this channel is for and nothing it wrote is part of them.

    It is read DIRECTLY, never through a `Space.copy`. Reading a writing query
    through one used to be the faster half of a measured trade -- reading
    `ch07/06-peano.metta` directly took 65 seconds against the copy's 32 -- and
    that trade no longer holds, because a derivation taken inside a copy makes
    every LATER derivation in the process catastrophically slower. On
    `ch16/11-strategy.metta`, deriving its one writing head inside a copy takes
    a later head from 0.7 seconds and a proof to 46.7 seconds and an inference
    limit, and it is the copy rather than the write: deriving the same head
    directly leaves the later one at 0.7 [measured 2026-09-04,
    ai-tmp/probe_accumulate.py]. Twenty copies with no derivation in them do
    nothing at all, so it is neither the copy count nor the well-known way
    `Space.copy` gets slower with every copy a process takes.

    Over the corpus that is four programs against one. `04-minimal_metta.metta`
    goes from not drawing in 200 seconds to 0.51, `11-strategy.metta` to 1.65,
    `03-constructive_negation.metta` to 0.66, and `ch21/04-nilbc.metta` from
    128 seconds to 39; `06-peano.metta` is the one that pays, 14.8 seconds to
    46.8. Whole corpus: 229 programs and 17,468 frames become 233 and 18,880,
    nine refusals become five, and the summed time falls from 1,529 seconds to
    1,184 [measured 2026-09-04, ai-tmp/sweep_render.py both ways].

    The transaction is what keeps the read from leaving anything behind, and it
    did that either way; the copy only ever decided what the read could SEE.
    """
    return _apart(space, _spawns(space, query), lambda: list(space.derivation(query)))


def _evidence(
    space: Space,
    what: str,
    gather: Callable[[Space], list[Any]],
    missing: list[str],
) -> list[Any]:
    """Read one corroborating channel, or record why it is not there.

    ``Space.eval`` decides the answers; the trace and the derivation only
    EXPLAIN a run that has already answered. So a channel that refuses costs
    detail, and the documented fallback for missing detail is the labelled
    query-to-answer boundary rather than a refusal of the whole call.

    Two corpus programs made the difference concrete. `04-matespace2.metta`
    answers in 6.6s and its trace exceeds 100000 events in 1.8s, while its
    derivation refuses outright: the whole program was unrenderable for want
    of evidence about an answer that was already in hand
    [measured 2026-09-02, ai-tmp/probe_bound.py].

    An ``Interrupted`` is re-raised. That is not a channel declining, it is
    the run being stopped, and continuing as though the evidence were merely
    absent would draw a stopped program as a finished one.

    ``gather`` is handed the space to READ, and each channel says how it wants
    to be isolated: the derivation opens a copy, and the trace runs in a
    scratch of its own, because it executes the query for real and cannot do
    that inside an execution scope when the query runs in parallel.
    """
    try:
        return gather(space)
    except Interrupted:
        raise
    except MettaError as error:
        missing.append(f"{what}: {type(error).__name__}: {error}")
        return []


_Read = TypeVar("_Read")


def _undone(space: Space, run: Callable[[], _Read]) -> _Read:
    """Run one channel of the analysis and undo everything it writes.

    Each channel runs the query for REAL and must see its own writes and no one
    else's. A program that configures itself by writing a setting into a
    configuration space wrote that setting once per channel into one shared
    space, and reading it back refused because a setting must have exactly one
    value; a program that compiles a function with `add-atom` needs the
    equation it just wrote to be there for the next step of the same walk. An
    engine transaction gives both: the writes are real inside it and gone after
    it. `Space.speculative()` gives only the second half, so `(compilefib)`
    added `(= (fib $N) ...)`, answered True, and then walked into a `(fib 5)`
    that no equation matched [reported 2026-09-02].

    It also undoes what a channel writes where the ambient space cannot reach:
    `&self` inside a compiled equation body resolves to the engine's ROOT
    space, so a peano program left 5000 atoms there that then cost 22 seconds
    to take back out one pass at a time
    [measured 2026-09-03, ai-tmp/probe_derivation_rollback.py].

    And it leaves the engine's answer TABLE as it found it: PeTTa answers a
    query it has already answered in the same space from that table and a
    second `trace` of it records nothing, while after a rolled-back run the
    same trace records its events again
    [measured 2026-09-03, ai-tmp/probe_trace_rollback.py].
    """
    held: list[_Read] = []
    failure: list[BaseException] = []

    def go() -> None:
        # Caught here and re-raised below, because a transaction re-raises a
        # Python exception AS ITSELF: an engine error that reached this door as
        # `EngineError` arrived at the caller as the `AttributeError` a
        # `py-call` raised inside it, and a program whose one bad call should
        # have cost that call took the whole drawing down
        # [reported 2026-09-03, ch11/01-python.metta]. Raising is still how the
        # transaction is told to undo everything.
        try:
            held.append(run())
        except BaseException as error:  # noqa: BLE001 -- re-raised unchanged
            failure.append(error)
        raise _Rolled

    try:
        space.transaction(go)
    except _Rolled:
        pass
    if failure:
        raise failure[0]
    if not held:
        raise RuntimeError(f"the {space} transaction produced no result")
    return held[0]


def _restored(space: Space, run: Callable[[], _Read]) -> _Read:
    """Run one channel and put the SPACES back, without a transaction.

    A transaction is bound to the task that opened it and work the engine hands
    to another thread is not in it, so a call that spawns cannot be isolated
    this way: a traced hyperpose answers no events at all inside one, and
    `(let $f (spawn (inc 41)) (await $f))` EVALUATED inside one never returns,
    which is `ch17/01-thread_lib.metta` drawing nothing in 200 seconds for a
    program that runs in 1.35 [measured 2026-09-04,
    ai-tmp/probe_txn_thread.py].

    Putting the spaces back by hand is the isolation that remains. It costs a
    read of every space rather than an engine rollback, which is why it is the
    exception rather than the rule.
    """
    held = list(space.atoms())
    photograph = _photograph(space)
    try:
        return run()
    finally:
        _rebuild(space, held)
        _develop(space, photograph)


#: What the engine's own effect plan calls the operations that leave the task
#: a transaction is bound to. `par_any` and `par_race` are threaded too and
#: complete inside one; these are the ones that BLOCK, because the handle being
#: awaited belongs to a worker the transaction never joins.
_LEAVES_THE_TASK = frozenset({"thread_spawn", "thread_await"})


def _apart(space: Space, spawns: bool, run: Callable[[], _Read]) -> _Read:
    """Run one channel of the analysis, isolated the way this call allows."""
    return _restored(space, run) if spawns else _undone(space, run)


def _spawns(space: Space, query: Atom) -> bool:
    """Whether this call hands work to a thread it then waits for."""
    try:
        plan = space.effect_plan(query)
    except (ResourceLimitError, Interrupted):
        raise
    except (EngineError, MettaError, ValueError, TypeError):
        # No plan is no evidence, and the transaction is the cheaper isolation,
        # so the answer that changes nothing is the one to give.
        return False
    return any(
        str(name) in _LEAVES_THE_TASK for name, _effect in getattr(plan, "operations", ())
    )


def _traced(
    space: Space,
    query: Atom,
    max_events: int,
    branches: tuple[Atom, ...] | None,
    spawns: bool = False,
    missing: list[str] | None = None,
) -> list[Any]:
    """The public trace of one query, undone unless the query runs in parallel.

    A hyperpose's lanes run outside the task a transaction is bound to, so a
    traced PARALLEL query answers with no events at all inside one: the same
    `(hyperpose ((hsq 1) (hsq 2)))` traced 4 events plainly and 0 inside a
    rolled-back transaction, while a serial `(fib 4)` traced its 10 either way
    [measured 2026-09-03, ai-tmp/probe_trace_rollback.py]. What that run writes
    is put back by the photograph `isolated` took around the whole call.
    """
    def read() -> list[Any]:
        # NOT `list(...)`: a `Trace` is a list that also says whether the bound
        # stopped it, and that is the one thing a plain list cannot carry. A
        # prefix drawn as a whole trace is a drawing claiming a reduction the
        # run did not finish showing.
        events = space.trace(query, max_events=max_events)
        if getattr(events, "truncated", False) and missing is not None:
            missing.append(
                f"trace: stopped at the {max_events:,}-event bound, so what is "
                f"drawn from it is a prefix"
            )
        return events

    return _apart(space, spawns or branches is not None, read)


def reduction_trace(
    space: Space,
    query: Atom,
    *,
    max_steps: int = 300,
    show_pruned: bool = False,
    max_events: int = DEFAULT_MAX_EVENTS,
    max_inferences: int = 2_000_000,
) -> Reduction:
    """Run ``query`` fully, then infer substitution and branch frames.

    ``Space.eval`` is the semantic authority. ``Space.derivation`` is read
    only after eval returns and supplies the firing equations shown as visual
    runtime expressions with bindings. Any missing proof detail falls back to a
    labelled query-to-answer boundary rather than inventing an answer.
    """
    if not isinstance(space, Space):
        raise TypeError(f"space must be a metta Space, got {type(space).__name__}")
    if not isinstance(query, Atom):
        raise TypeError(f"query must be a metta Atom, got {type(query).__name__}")
    _validate_reduction_options(max_steps, show_pruned, max_events)
    if (
        isinstance(max_inferences, bool)
        or not isinstance(max_inferences, int)
        or max_inferences < 1
    ):
        raise ValueError(
            f"max_inferences must be a positive integer, got {max_inferences!r}"
        )

    with isolated(space) as scratch:
        # Execution is deliberately first. Everything after it interprets a
        # completed result and cannot affect the answers or the caller's
        # program.
        answer_all = lambda: tuple(  # noqa: E731 -- one expression, used twice
            _answer_atom(answer) for answer in scratch.eval(query)
        )
        spawns = _spawns(scratch, query)
        answers = _apart(scratch, spawns, answer_all)
        if (
            answers
            and len(_unique(list(answers))) == 1
            and _same(query, answers[0])
            and not _is_value(query)
        ):
            raise ValueError(f"query does not reduce: {query}")

        missing: list[str] = []
        # Every engine call that EXPLAINS the answers is bounded; the call that
        # decides them is not. The derivation is meta-interpreted and searches,
        # so deriving a call that compiles a function and then runs it does not
        # return at all: `(compilefib)` sat in `Space.derivation` with no
        # output and no error, which looks exactly like a slow program. Under a
        # bound the same derivation refuses in 0.07s at 1e6 inferences and
        # 1.27s at 2e7 [measured 2026-09-03,
        # ai-tmp/probe_derivation_bound.py]. `inferences` rather than
        # `timeout`, so one program draws the same frames on a fast machine and
        # a slow one.
        #
        # Bounding the ANSWERS too would refuse programs the engine can answer:
        # over PeTTa's corpus, eval spends a median 712 inferences and a 99th
        # percentile 611301, but eleven of its 1670 heads spend between 2e7 and
        # 2.3e8, and at 2e6 every one of them stopped being drawn at all
        # [measured 2026-09-03, ai-tmp/sweep_inferences.py]. Two derivations of
        # 1634 pass the same mark, and they cost detail rather than the call.
        branches = _hyperpose_plan(scratch, query)
        # The trace is bounded by `max_events` and NOT by the inference limit,
        # which is a change pymetta 0.7.2 forced. Before it, the limit did not
        # reach `trace` at all; now it does, and a trace it stops answers
        # nothing rather than the prefix it had recorded, so the bound that
        # protects the other channels destroys this one's evidence:
        # `ch07/06-peano.metta` draws 4 frames with the trace inside the limit
        # and 302 outside it, and faster, 33.2 seconds against 40
        # [measured 2026-09-04, ai-tmp/probe_hang.py]. What bounds the trace is
        # its own event count, which stops the RECORDING and answers what it
        # recorded.
        #
        # BEFORE the derivation, and that order is load-bearing. Running
        # `Space.derivation` first changes what a later `Space.trace` records:
        # the same query traced 46,954 events on its own and ran past its bound
        # after a derivation, so the trace refused and the drawing fell from
        # 302 frames to 3 [measured 2026-09-03, ai-tmp/probe_trace_order.py].
        # Reading the trace only when the proofs say it will be used is
        # therefore not available: knowing that costs the proofs, and the
        # proofs cost the trace.
        trace_events = _evidence(
            scratch,
            "trace",
            lambda reading: _traced(
                reading, query, max_events, branches, spawns, missing
            ),
            missing,
        )
        with space.limits(inferences=max_inferences):
            return _reduction_trace(
                scratch,
                query,
                answers,
                branches,
                trace_events,
                missing,
                max_steps,
                show_pruned,
                spawns,
            )


def _reduction_trace(
    space: Space,
    query: Atom,
    answers: tuple[Atom, ...],
    parallel_branches: tuple[Atom, ...] | None,
    trace_events: list[Any],
    missing: list[str],
    max_steps: int,
    show_pruned: bool,
    spawns: bool = False,
) -> Reduction:
    """The analysis: one scratch space, one undone transaction per channel.

    This runs the query four ways: to answer it, to trace it, to derive it, and
    to walk it. Each run must see its OWN writes and no one else's, which is
    what `_undone` gives it.
    """
    collapse_body = _collapse_plan(space, query)
    collapsed_completions = (
        tuple(answers[0].children)
        if collapse_body is not None
        and len(answers) == 1
        and isinstance(answers[0], Expression)
        else ()
    )

    if parallel_branches is None:
        # The derivation writes through a copy AND through the ambient space:
        # proving `(add-atom &self (parent tom bob))` put the atom in the
        # engine's root `&self` while every other channel wrote into the
        # scratch [measured 2026-09-02, ai-tmp/probe_leak_nested.py]. The
        # photograph `isolated` took around this whole call takes it back out.
        proofs = [
            proof
            for proof in _evidence(
                space,
                "derivation",
                lambda reading: _derived(reading, query),
                missing,
            )
            if isinstance(proof, Derivation)
            and any(_same(proof.answer, answer) for answer in answers)
        ]
        include_success = not _has_nested_steps(proofs)
    else:
        include_success = False
        # PeTTa's current derivation channel does not model hyperpose workers;
        # its completed eval and flat public trace are the supported evidence.
        proofs = []
    pruned: dict[str, Atom] | None = {} if show_pruned else None
    paths: list[list[_PathState]] = []
    for proof in proofs:
        explained = _apart(
            space,
            spawns,
            lambda: _proof_path(proof, space, max_steps, pruned, missing),
        )
        # None is a proof that carries no step for its own call. The walk below
        # is given that answer instead, because it can say how rather than only
        # that.
        if explained is not None:
            paths.append(explained)

    traced_failures = (
        _failed_trace_calls(trace_events)
        if show_pruned and parallel_branches is None
        else []
    )

    represented = {atom_key(path[-1].atom) for path in paths}
    # An answer the derivation channel did not prove is still walked to rather
    # than jumped to. PeTTa's derivation does not evaluate a builtin's
    # arguments first, so `(+ 2 (* 2 20))` is reported as an Error and proves
    # nothing; a two-state path from the call to 42 then skipped `(+ 2 40)`,
    # which is the only arithmetic the program does.
    for answer in _unique(list(answers)):
        if atom_key(answer) in represented:
            continue
        paths.append(
            _apart(
                space,
                spawns,
                lambda: _engine_path(query, answer, space, max_steps, pruned, missing),
            )
        )
    unique_paths: list[list[_PathState]] = []
    signatures: set[tuple[str, ...]] = set()
    for path in paths:
        signature = tuple(
            atom_key(state.atom)
            + "|"
            + ";".join(f"{name}={atom_key(value)}" for name, value, _path in state.bindings)
            for state in path
        )
        if signature not in signatures:
            signatures.add(signature)
            unique_paths.append(path)
    frames = _combine_paths(query, answers, unique_paths, max_steps, missing)
    pruned_indices = (
        _parallel_pruned_indices(space, parallel_branches)
        if parallel_branches is not None and show_pruned
        else frozenset()
    )
    # The public trace is a CORROBORATING channel, so a trace this library
    # cannot read costs its detail and not the call. PeTTa's trace does not
    # always nest -- `ch06/07-tests.metta` and `ch09/07-foldallspacecount.metta`
    # both report an exit with no open call at its depth -- and the refusal
    # used to reach the caller and drop the whole head, which took
    # `ch02/04-the-whole-program.metta` from 35 frames to 25 the moment its
    # equations started firing and it had a trace to read at all
    # [measured 2026-09-03, ai-tmp/render-sweep-load2.json]. The eval channel
    # already answered; what is lost is the call-stack detail, and that is
    # reported.
    try:
        supplemental = (
            _parallel_trace_frames(
                trace_events,
                parallel_branches,
                show_pruned=show_pruned,
                pruned_indices=pruned_indices,
                collapsed_completions=collapsed_completions,
            )
            if parallel_branches is not None
            else _trace_frames(
                trace_events,
                include_success=include_success,
                include_failed=show_pruned,
            )
        )
    except (TypeError, ValueError) as error:
        supplemental = []
        if missing is not None:
            missing.append(f"trace: {error}")
    frames = _include_trace_frames(frames, supplemental, max_steps, missing)
    if collapse_body is not None:
        if len(answers) != 1:
            raise RuntimeError(
                "PeTTa collapse produced more than one collection boundary answer"
            )
        frames = _include_collapse_frames(frames, answers[0])
    if show_pruned:
        traced_keys = {atom_key(call) for call in traced_failures}
        structural_only = [
            call
            for call in (pruned or {}).values()
            if atom_key(call) not in traced_keys
        ]
        frames = _include_pruned_frames(frames, structural_only, max_steps, missing)
    # What the DRAWING is, rather than which channel supplied it. A call whose
    # derivation proves nothing is still walked toward its answer by asking the
    # engine what each innermost subterm reduces to, so `(+ 2 (* 2 20))` shows
    # `(+ 2 40)`; reporting that as a bare boundary would describe a picture
    # that is not on screen. `missing` still says which channels refused.
    boundary_only = len(frames) <= 2
    return Reduction(query, answers, frames, boundary_only, tuple(missing))
