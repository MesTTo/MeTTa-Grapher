"""Purpose: run a PeTTa query to completion, then infer a truthful visual
reduction from its authoritative answers and public derivation forest.
Assumes: ``Space.eval`` and ``Space.derivation`` observe the same copied
program snapshot; derivations may omit display detail but never override eval.
Guarantees: evaluation completes before analysis starts, every final frontier
is reconciled with PeTTa's answers, substitutions use public ``unify`` and
``Atom.map``, nondeterministic answers remain in one frontier, collection
boundaries add visual wait-and-pass states after evaluation has completed, and optional
pruning diagnostics use only later public ``Space.trace`` and ``eval_status``
copies without changing the semantic result. Hyperpose starts every visible
source lane together and accumulates only root-worker exits in observed order,
without treating nested calls as parallel completions or merging occurrences.
Owns resources: analysis owns and closes its evaluation, derivation, and
display-only Space copies; it never mutates the caller's Space.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/reduce.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/skeleton.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

import string
from dataclasses import dataclass
from typing import Any, Literal

from metta import Atom, Expression, S, Space, Symbol, Undefined, Variable, unify
from metta.derivation import Derivation, Step

from .canonical import canonical_atom
from .substitution import BindingSet, BindingSets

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
class ReductionFrame:
    """One simultaneously visible set of terms after completed-run analysis."""

    frontier: tuple[Atom, ...]
    kind: FrameKind
    label: str
    binding_sets: BindingSets = ()


@dataclass(frozen=True)
class Reduction:
    """PeTTa's completed answers and the visual explanation inferred from them."""

    query: Atom
    answers: tuple[Atom, ...]
    frames: tuple[ReductionFrame, ...]
    boundary_only: bool


@dataclass(frozen=True)
class _PathState:
    atom: Atom
    kind: FrameKind
    label: str
    bindings: BindingSet = ()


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


def _atom_key(atom: Atom) -> str:
    return str(canonical_atom(atom))


def _same(first: Atom, second: Atom) -> bool:
    return _atom_key(first) == _atom_key(second)


def _answer_atom(answer: Atom | Undefined) -> Atom:
    value = answer.value if isinstance(answer, Undefined) else answer
    if not isinstance(value, Atom):
        raise TypeError(f"PeTTa evaluation returned a non-Atom {type(value).__name__}")
    return value


def _unique(atoms: list[Atom] | tuple[Atom, ...]) -> tuple[Atom, ...]:
    seen: set[str] = set()
    result: list[Atom] = []
    for atom in atoms:
        key = _atom_key(atom)
        if key not in seen:
            seen.add(key)
            result.append(atom)
    return tuple(result)


def _append(states: list[_PathState], state: _PathState) -> None:
    if (
        not states
        or not _same(states[-1].atom, state.atom)
        or state.kind == "substitute"
    ):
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


def _substitute(atom: Atom, bindings: dict[str, Atom]) -> Atom:
    return atom.map(
        lambda item: (
            bindings.get(item.name, item) if isinstance(item, Variable) else item
        )
    )


def _equation_parts(step: Step) -> tuple[Atom, Atom] | None:
    equation = step.equation
    if not (
        isinstance(equation, Expression)
        and len(equation.children) == 3
        and isinstance(equation.children[0], Symbol)
        and equation.children[0].name == "="
    ):
        return None
    return equation.children[1], equation.children[2]


def _binding_set(
    lhs: Atom,
    bindings: dict[str, Atom],
    readable_names: dict[str, str],
) -> BindingSet:
    """Retain one match context in source-variable order for visual display."""
    return tuple(
        (readable_names.get(name, name), canonical_atom(bindings[name]))
        for name in lhs.vars
        if name in bindings
    )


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
    """Return the query and matching equation bodies at its outer boundary."""
    forms = [query]
    for atom in space:
        if not (
            isinstance(atom, Expression)
            and len(atom.children) == 3
            and isinstance(atom.children[0], Symbol)
            and atom.children[0].name == "="
        ):
            continue
        bindings = unify(atom.children[1], query)
        if bindings is None:
            continue
        forms.append(_substitute(atom.children[2], dict(bindings)))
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


def _eval_successors(space: Space, atom: Atom) -> list[Atom]:
    successors = [_answer_atom(answer) for answer in space.eval(atom)]
    return [
        successor for successor in _unique(successors) if not _same(successor, atom)
    ]


def _lazy_positions(
    space: Space,
    head: Atom,
    cache: dict[str, frozenset[int]],
) -> frozenset[int]:
    key = _atom_key(head)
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


def _visual_successors(
    space: Space,
    atom: Atom,
    protected: tuple[Atom, ...],
    lazy_cache: dict[str, frozenset[int]],
) -> list[Atom]:
    if any(_same(atom, call) for call in protected):
        return []
    if isinstance(atom, Expression) and atom.children:
        items = list(atom.children)
        name = _head_name(atom)
        if name == "superpose" and len(items) == 2 and isinstance(items[1], Expression):
            return list(_unique(list(items[1].children)))
        if name in ("if", "if*") and len(items) >= 4:
            condition = items[1]
            condition_text = str(condition).lower()
            if condition_text in ("true", "false"):
                return [items[2] if condition_text == "true" else items[3]]
            reduced = _visual_successors(space, condition, protected, lazy_cache)
            if reduced:
                return [
                    Expression((items[0], result, *items[2:])) for result in reduced
                ]
        head = items[0]
        lazy = _lazy_positions(space, head, lazy_cache)
        for index in range(1, len(items)):
            if index in lazy:
                continue
            reduced = _visual_successors(space, items[index], protected, lazy_cache)
            if reduced:
                return [
                    Expression((*items[:index], result, *items[index + 1 :]))
                    for result in reduced
                ]
    return _eval_successors(space, atom)


def _choose_successor(
    space: Space,
    candidates: list[Atom],
    remaining: list[Step],
    answer: Atom,
) -> Atom:
    if remaining:
        wanted = remaining[0].call
        for candidate in candidates:
            if _find_path(candidate, wanted) is not None:
                return candidate
    for candidate in candidates:
        if _same(candidate, answer):
            return candidate
    for candidate in candidates:
        if any(_same(result, answer) for result in _eval_successors(space, candidate)):
            return candidate
    return candidates[0]


def _step_states(
    step: Step,
    space: Space,
    max_steps: int,
    stack: tuple[str, ...] = (),
    pruned: dict[str, Atom] | None = None,
) -> list[_PathState]:
    call_key = _atom_key(step.call)
    if call_key in stack:
        return [
            _PathState(step.call, "reduce", f"evaluate {canonical_atom(step.call)}"),
            _PathState(step.answer, "answer", f"answer {canonical_atom(step.answer)}"),
        ]
    states = [_PathState(step.call, "query", f"evaluate {canonical_atom(step.call)}")]
    parts = _equation_parts(step)
    if parts is None:
        _append(states, _PathState(step.answer, "reduce", "engine reduction"))
        return states
    lhs, rhs = parts
    bindings = unify(lhs, step.call)
    if bindings is None:
        _append(states, _PathState(step.answer, "reduce", "engine reduction"))
        return states
    rule_body, readable_names = _machine_variables(rhs)
    bound_body = _substitute(rhs, dict(bindings))
    if rhs.vars:
        _append(states, _PathState(rule_body, "rule", "show matching rule body"))
        _append(
            states,
            _PathState(
                rule_body,
                "substitute",
                "move bound values into matching variable holes",
                _binding_set(lhs, dict(bindings), readable_names),
            ),
        )
        _append(
            states,
            _PathState(
                bound_body,
                "bind",
                "materialize the substituted expression",
            ),
        )
    else:
        _append(states, _PathState(bound_body, "rule", "apply matching rule"))

    current = bound_body
    remaining = [child for child in step.children if isinstance(child, Step)]
    lazy_cache: dict[str, frozenset[int]] = {}
    iterations = 0
    while not _same(current, step.answer) and iterations < max_steps:
        iterations += 1
        # Control forms select their lazy branch before a nested rule inside
        # that branch can fire. In particular, superpose must widen to
        # ``a`` and ``(next a)`` before the latter is reduced to ``b``.
        if _head_name(current) in ("superpose", "if", "if*"):
            if (
                pruned is not None
                and _head_name(current) == "superpose"
                and isinstance(current, Expression)
                and len(current.children) == 2
                and isinstance(current.children[1], Expression)
            ):
                for branch_index, branch in enumerate(current.children[1].children):
                    statuses = space.eval_status(branch)
                    if statuses and all(
                        status == "empty" for status, _answer in statuses
                    ):
                        key = f"{call_key}:{iterations}:{branch_index}:{_atom_key(branch)}"
                        pruned.setdefault(key, branch)
            candidates = _visual_successors(
                space,
                current,
                tuple(child.call for child in remaining),
                lazy_cache,
            )
            if candidates:
                current = _choose_successor(space, candidates, remaining, step.answer)
                _append(
                    states, _PathState(current, "reduce", "select the active branch")
                )
                continue
        occurrence = None if not remaining else _find_path(current, remaining[0].call)
        if occurrence is not None:
            child = remaining.pop(0)
            child_states = _step_states(
                child,
                space,
                max_steps,
                (*stack, call_key),
                pruned,
            )
            for child_state in child_states[1:]:
                current = _replace(current, occurrence, child_state.atom)
                _append(
                    states,
                    _PathState(
                        current,
                        child_state.kind,
                        child_state.label,
                        child_state.bindings,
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
        current = _choose_successor(space, candidates, remaining, step.answer)
        _append(states, _PathState(current, "reduce", "reduce the active expression"))
    _append(
        states,
        _PathState(step.answer, "answer", f"answer {canonical_atom(step.answer)}"),
    )
    return states


def _proof_path(
    proof: Derivation,
    space: Space,
    max_steps: int,
    pruned: dict[str, Atom] | None = None,
) -> list[_PathState]:
    root = next(
        (
            child
            for child in proof.children
            if isinstance(child, Step) and _same(child.call, proof.call)
        ),
        None,
    )
    if root is None:
        return [
            _PathState(proof.call, "query", f"evaluate {canonical_atom(proof.call)}"),
            _PathState(
                proof.answer, "answer", f"answer {canonical_atom(proof.answer)}"
            ),
        ]
    return _step_states(root, space, max_steps, pruned=pruned)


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
) -> tuple[ReductionFrame, ...]:
    positions = [0] * len(paths)
    frames = [ReductionFrame((query,), "query", f"evaluate {canonical_atom(query)}")]
    for _ in range(max_steps):
        if all(position == len(path) - 1 for position, path in zip(positions, paths)):
            break
        previous = frames[-1].frontier
        advanced: list[_PathState] = []
        for index, path in enumerate(paths):
            if positions[index] < len(path) - 1:
                positions[index] += 1
            advanced.append(path[positions[index]])
        frontier = _unique([state.atom for state in advanced])
        binding_sets: list[BindingSet] = []
        binding_keys: set[tuple[tuple[str, str], ...]] = set()
        for state in advanced:
            key = tuple((name, _atom_key(value)) for name, value in state.bindings)
            if state.bindings and key not in binding_keys:
                binding_keys.add(key)
                binding_sets.append(state.bindings)
        same_frontier = tuple(map(_atom_key, frontier)) == tuple(
            map(_atom_key, previous)
        )
        if same_frontier and not binding_sets:
            continue
        final = all(
            position == len(path) - 1 for position, path in zip(positions, paths)
        )
        kind, label = _frame_label(advanced, len(frontier) > len(previous), final)
        frames.append(ReductionFrame(frontier, kind, label, tuple(binding_sets)))
    else:
        raise RuntimeError(f"visual reduction exceeded max_steps={max_steps}")

    final_frontier = answers
    if tuple(map(_atom_key, frames[-1].frontier)) != tuple(
        map(_atom_key, final_frontier)
    ):
        frames.append(
            ReductionFrame(final_frontier, "answer", "completed PeTTa answer frontier")
        )
    elif frames[-1].kind != "answer":
        frames[-1] = ReductionFrame(
            frames[-1].frontier,
            "answer",
            "completed PeTTa answer frontier",
        )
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
        depth = getattr(event, "depth", None)
        kind = getattr(event, "kind", None)
        term = getattr(event, "term", None)
        answer = getattr(event, "answer", None)
        if isinstance(depth, bool) or not isinstance(depth, int) or depth < 0:
            raise TypeError(f"PeTTa trace event {index} has an invalid depth")
        if kind not in ("call", "exit") or not isinstance(term, Atom):
            raise TypeError(f"PeTTa trace event {index} is not a public TraceEvent")
        if kind == "call":
            close_from(depth, index)
            call = _ObservedCall(depth, term, index)
            active.append(call)
            calls.append(call)
            observed.append(_ObservedEvent(depth, kind, term, None, call))
            continue
        if not isinstance(answer, Atom):
            raise TypeError(f"PeTTa trace exit event {index} has no Atom answer")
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
    """Expose public trace calls omitted from the derivation tree."""
    observed, calls = _observed_trace(events)
    closures: dict[int, list[_ObservedCall]] = {}
    for call in calls:
        if call.close_index is not None:
            closures.setdefault(call.close_index, []).append(call)

    frames: list[ReductionFrame] = []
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
            if (event.call.exited and include_success) or (
                not event.call.exited and include_failed
            ):
                frames.append(
                    ReductionFrame(
                        (event.term,),
                        "query",
                        f"call depth {event.depth}: {canonical_atom(event.term)}",
                    )
                )
            continue
        if not include_success:
            continue
        bindings = unify(event.call.term, event.term)
        binding_set: BindingSet = ()
        if bindings:
            _readable, readable_names = _machine_variables(event.call.term)
            binding_set = _binding_set(
                event.call.term,
                dict(bindings),
                readable_names,
            )
        if binding_set and not _same(event.call.term, event.term):
            frames.append(
                ReductionFrame(
                    (event.call.term,),
                    "substitute",
                    f"move call-depth {event.depth} values into variable holes",
                    (binding_set,),
                )
            )
            frames.append(
                ReductionFrame(
                    (event.term,),
                    "bind",
                    f"materialize call-depth {event.depth} substitutions",
                )
            )
        assert event.answer is not None
        frames.append(
            ReductionFrame(
                (event.answer,),
                "reduce",
                f"exit depth {event.depth}: {canonical_atom(event.answer)}",
            )
        )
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
        depth = getattr(event, "depth", None)
        kind = getattr(event, "kind", None)
        term = getattr(event, "term", None)
        answer = getattr(event, "answer", None)
        if isinstance(depth, bool) or not isinstance(depth, int) or depth < 0:
            raise TypeError(f"PeTTa trace event {event_index} has an invalid depth")
        if kind not in ("call", "exit") or not isinstance(term, Atom):
            raise TypeError(
                f"PeTTa trace event {event_index} is not a public TraceEvent"
            )
        if kind == "exit" and not isinstance(answer, Atom):
            raise TypeError(f"PeTTa trace exit event {event_index} has no Atom answer")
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
) -> tuple[ReductionFrame, ...]:
    """Insert completed public trace observations before the final answer."""
    if not trace_frames:
        return frames
    answer = frames[-1] if frames[-1].kind == "answer" else None
    expanded = list(frames[:-1] if answer is not None else frames)
    expanded.extend(trace_frames)
    if answer is not None:
        expanded.append(answer)
    if len(expanded) > max_steps + 1:
        raise RuntimeError(f"visual reduction exceeded max_steps={max_steps}")
    return tuple(expanded)


def _include_pruned_frames(
    frames: tuple[ReductionFrame, ...],
    calls: list[Atom],
    max_steps: int,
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
    if len(expanded) > max_steps + 1:
        raise RuntimeError(f"visual reduction exceeded max_steps={max_steps}")
    return tuple(expanded)


def _include_collapse_frames(
    frames: tuple[ReductionFrame, ...],
    result: Atom,
) -> tuple[ReductionFrame, ...]:
    """Insert renderer-only barrier states without spending semantic steps."""
    answer = frames[-1] if frames[-1].kind == "answer" else None
    expanded = list(frames[:-1] if answer is not None else frames)
    frontier = (result,)
    expanded.extend(
        (
            ReductionFrame(
                frontier,
                "join-wait",
                "all alternatives have arrived below the collapse barrier",
            ),
            ReductionFrame(
                frontier,
                "join-pass",
                "the collected value passes through the collapse barrier",
            ),
        )
    )
    if answer is not None:
        expanded.append(answer)
    return tuple(expanded)


def reduction_trace(
    space: Space,
    query: Atom,
    *,
    max_steps: int = 300,
    show_pruned: bool = False,
    max_events: int = 100_000,
) -> Reduction:
    """Run ``query`` fully, then infer substitution and branch frames.

    ``Space.eval`` is the semantic authority. ``Space.derivation`` is read
    only after eval returns and supplies the firing equations used to expose
    rule silhouettes and bindings. Any missing proof detail falls back to a
    labelled query-to-answer boundary rather than inventing an answer.
    """
    if not isinstance(space, Space):
        raise TypeError(f"space must be a metta Space, got {type(space).__name__}")
    if not isinstance(query, Atom):
        raise TypeError(f"query must be a metta Atom, got {type(query).__name__}")
    _validate_reduction_options(max_steps, show_pruned, max_events)

    # Execution is deliberately first. Later work interprets this completed
    # result and cannot affect the answers or the caller's program state.
    with space.copy() as execution:
        answers = tuple(_answer_atom(answer) for answer in execution.eval(query))
    if not answers:
        raise ValueError(f"query has no PeTTa answers: {query}")
    if len(_unique(list(answers))) == 1 and _same(query, answers[0]):
        raise ValueError(f"query does not reduce: {query}")

    collapse_body = _collapse_plan(space, query)
    parallel_branches = _hyperpose_plan(space, query)
    collapsed_completions = (
        tuple(answers[0].children)
        if collapse_body is not None
        and len(answers) == 1
        and isinstance(answers[0], Expression)
        else ()
    )

    # The public trace is another completed-run observation. It captures
    # recursive compiled calls that a control form such as let* can hide from
    # the public derivation tree. It is never used to decide the answers.
    with space.copy() as traced:
        trace_events = list(traced.trace(query, max_events=max_events))

    if parallel_branches is None:
        with space.copy() as diagnostics:
            proofs = [
                proof
                for proof in diagnostics.derivation(query)
                if isinstance(proof, Derivation)
                and any(_same(proof.answer, answer) for answer in answers)
            ]
    else:
        # PeTTa's current derivation channel does not model hyperpose workers;
        # its completed eval and flat public trace are the supported evidence.
        proofs = []
    pruned: dict[str, Atom] | None = {} if show_pruned else None
    with space.copy() as analysis:
        paths = [_proof_path(proof, analysis, max_steps, pruned) for proof in proofs]

    traced_failures = (
        _failed_trace_calls(trace_events)
        if show_pruned and parallel_branches is None
        else []
    )

    represented = {_atom_key(path[-1].atom) for path in paths}
    paths.extend(
        [
            _PathState(query, "query", f"evaluate {canonical_atom(query)}"),
            _PathState(answer, "answer", f"answer {canonical_atom(answer)}"),
        ]
        for answer in _unique(list(answers))
        if _atom_key(answer) not in represented
    )
    unique_paths: list[list[_PathState]] = []
    signatures: set[tuple[str, ...]] = set()
    for path in paths:
        signature = tuple(
            _atom_key(state.atom)
            + "|"
            + ";".join(f"{name}={_atom_key(value)}" for name, value in state.bindings)
            for state in path
        )
        if signature not in signatures:
            signatures.add(signature)
            unique_paths.append(path)
    frames = _combine_paths(query, answers, unique_paths, max_steps)
    supplemental = (
        _parallel_trace_frames(
            trace_events,
            parallel_branches,
            show_pruned=show_pruned,
            pruned_indices=(
                _parallel_pruned_indices(space, parallel_branches)
                if show_pruned
                else frozenset()
            ),
            collapsed_completions=collapsed_completions,
        )
        if parallel_branches is not None
        else _trace_frames(
            trace_events,
            include_success=not _has_nested_steps(proofs),
            include_failed=show_pruned,
        )
    )
    frames = _include_trace_frames(frames, supplemental, max_steps)
    if collapse_body is not None:
        if len(answers) != 1:
            raise RuntimeError(
                "PeTTa collapse produced more than one collection boundary answer"
            )
        frames = _include_collapse_frames(frames, answers[0])
    if show_pruned:
        traced_keys = {_atom_key(call) for call in traced_failures}
        structural_only = [
            call
            for call in (pruned or {}).values()
            if _atom_key(call) not in traced_keys
        ]
        frames = _include_pruned_frames(frames, structural_only, max_steps)
    boundary_only = collapse_body is None and not supplemental and not any(
        isinstance(child, Step) for proof in proofs for child in proof.children
    )
    return Reduction(query, answers, frames, boundary_only)
