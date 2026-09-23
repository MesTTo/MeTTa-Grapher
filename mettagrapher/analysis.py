"""Purpose: ask the ENGINE about the language it is running -- what one rewrite
of a term does, and what it knows each head as -- and read every position the
animation draws off its own answers.
Assumes: the runtime can register `unify-mod` from PeTTa's `minimal_metta_lib`,
which is minimal MeTTa's own one-way matcher and takes all four arguments
unevaluated. The question itself is `analysis.metta`, beside this file; what is
here is the loading of it, one call to it per candidate, and the reading of its
answers.
Guarantees: the matching decision is the engine's, not the host's; an equation
whose head the engine declines produces no rewrite; the term and the equation
come back with their structure intact, so a value that is still a call is
still a call; and the space holding the program is neither read for the match
nor written to, because the equations are handed in as literals.
Fails when: the runtime cannot register the matcher. The refusal names the
library, because a silently absent matcher would answer "nothing reduces" for
every program.
Owns resources: one analysis space per runtime, `&pettagrapher-analysis`, held
for the runtime's life. Registering a Prolog predicate is a process-level
claim with no per-member rollback, so it is made once and never withdrawn
[source: PeTTa EXTENDING.md:587-593, `import_prolog_functions_from_file`; commit=91438b46c0bdc761f4b12d0e62167d09ba17cc34].
Guarded by: `_ANALYSIS_LOCK`, which covers the cache of analysis spaces. The
spaces themselves are the engine's, and the engine serialises its own calls.
Decides: `unify-mod` rather than the host `unify`. The question a step asks is
"does this stored equation apply to this call", which is ONE-WAY matching: an
equation's head is the pattern and the call is the data. Two-way unification
answers a different question and answers it wrongly here, because it will bind
the CALL's variables to make a match the engine would never have fired
[source: PeTTa lib/minimal_metta_lib/minimal_metta_lib.pl:249-264, `metta_mm_match`; commit=91438b46c0bdc761f4b12d0e62167d09ba17cc34].
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_analysis.py tests/test_propagation.py -q; commit=6c4c5759bf0b4074f1f03491fdb987da642fa282]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import threading
from collections.abc import Collection, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from metta import Atom, Expression, G, S, Space, Variable
from metta.errors import EngineError, Interrupted, MettaError, ResourceLimitError

from . import color

#: The space the matcher is registered in. It holds no program: the equations
#: a query asks about are handed in as literals, so the space being DRAWN is
#: neither queried for the match nor written to by it. Answering the match in
#: the program's own space would put the matcher's own declaration on screen.
ANALYSIS_SPACE = "&pettagrapher-analysis"

#: The library carrying `unify-mod`, and the one predicate wanted out of it.
#: Registering the whole library instead would put `mm-switch`, `mm-reduce`
#: and `if-partial` in reach as well, and the library's own note says the
#: unprefixed names are the ones that can land on a program's.
_MATCHER_LIBRARY = "minimal_metta_lib.pl"
_MATCHER = "unify-mod"

#: The library that answers the engine's own surface as data. Its own note
#: says why a consumer should ask rather than keep a list: "A list maintained
#: in two places drifts; a list the engine answers cannot."
_SURFACE_LIBRARY = "lib_reflect"

#: What the answer is wrapped in, and the form that asks the question. Both
#: are defined in `analysis.metta`, which is the analysis itself: this module
#: loads it, builds one call to it per candidate, and reads the answers.
_STEP = "pettagrapher-step"
_ASK = "pettagrapher-fired"
_SOURCE = Path(__file__).with_name("analysis.metta")

#: What `lib_reflect` calls an equation the ENGINE wrote, as opposed to one
#: the program did. `(origin-of twice_Spec_[inc])` answers
#: `(specialization twice)` where `(origin-of twice)` answers
#: `(equation <module>)`.
_ORIGIN = "origin-of"
_GENERATED_ORIGIN = "specialization"
#: The engine's own reader token classes, asked for through the same file.
_TOKENS = "pettagrapher_reader_tokens"
#: The relative-path base an `import!` resolves against, pushed and popped
#: around a program that came from a file.
_PUSH_DIR = "pettagrapher_push_working_dir"
_POP_DIR = "pettagrapher_pop_working_dir"
_GENERATED_SOURCE = Path(__file__).with_name("analysis.pl")

_ANALYSIS_LOCK = threading.Lock()
_ANALYSIS_SPACES: dict[int, Space] = {}


class MatcherUnavailable(RuntimeError):
    """The runtime could not register minimal MeTTa's matcher."""


@dataclass(frozen=True)
class Rewrite:
    """One equation applied to one call, as the engine matched it.

    `lhs`/`rhs` are the equation AS STORED, so they still carry the variables.
    `matched`/`contractum` are the same two terms after the engine bound them.
    Holding both is what makes a position a fact: the variable at a path in
    `lhs` took whatever stands at that same path in `matched`, and no search
    for a node carrying the same text is involved.
    """

    #: Which candidate this was, so a caller pairs it with the equation it
    #: handed in rather than with the one at the same place in some other list.
    index: int
    lhs: Atom
    rhs: Atom
    matched: Atom
    contractum: Atom

    @property
    def bindings(self) -> tuple[tuple[Variable, Atom, tuple[int, ...]], ...]:
        """Every variable of the head, its value, and where that value SAT."""
        return sites(self.lhs, self.matched)

    @property
    def carried(self) -> tuple[tuple[Variable, Atom, tuple[int, ...]], ...]:
        """Every variable of the body, its value, and where that value GOES.

        The body is where a value keeps travelling: `(= (f1 $a $b) (f2 $a ...))`
        leaves `$a`'s value standing inside the next call before that call is
        matched at all, so the step after binds it from a position this step
        chose. That is what makes two steps one propagation rather than two
        appearances of the same text.
        """
        return sites(self.rhs, self.contractum)


def sites(
    pattern: Atom, filled: Atom
) -> tuple[tuple[Variable, Atom, tuple[int, ...]], ...]:
    """Every variable occurrence in `pattern`, and what stands there in `filled`.

    Recursive, because a pattern nests: `(len (cons $h $t))` against
    `(len (cons 7 ()))` reports `$h` at [1,1] and `$t` at [1,2], and a walk
    that only looked at the head's own arguments would report neither. One
    routine reads both halves of a rewrite: run over head and matched head it
    says where each value CAME FROM, and over body and contractum where each
    value WENT.

    Positions are reported in document order, and a variable written twice is
    reported at each of its places, because a value that lands in two holes
    travels to two holes.
    """
    found: list[tuple[Variable, Atom, tuple[int, ...]]] = []
    stack: list[tuple[Atom, Atom, tuple[int, ...]]] = [(pattern, filled, ())]
    while stack:
        left, right, path = stack.pop()
        if isinstance(left, Variable):
            found.append((left, right, path))
            continue
        # Shapes that stopped agreeing are not descended into. The two terms
        # are the same term before and after a substitution, so they agree by
        # construction; refusing rather than guessing is what keeps a position
        # a fact when they do not.
        if (
            isinstance(left, Expression)
            and isinstance(right, Expression)
            and len(left.children) == len(right.children)
        ):
            stack.extend(
                (part, item, (*path, index))
                for index, (part, item) in reversed(
                    tuple(enumerate(zip(left.children, right.children)))
                )
            )
    return tuple(found)


def engine_heads(space: Space) -> dict[str, str]:
    """What the engine calls every head it knows, in the drawing's own words.

    A head the TRANSLATOR gives meaning to is a control form; a registered
    function is an operation. That is the engine's own division, read from
    `lib_reflect` rather than kept as a list here, and it is coarser than the
    drawing's taxonomy on purpose: `collapse` is drawn as the join it is and
    `hyperpose` as the parallel it is, both of which the engine calls only a
    special form, so `color`'s own sets are consulted first and this answers
    for what they do not name.
    """
    analysis = _register(space)
    try:
        analysis.eval(f"(import! {ANALYSIS_SPACE} (library {_SURFACE_LIBRARY}))")
        special = {
            str(name)
            for name in analysis.eval("(collapse (special-forms))")[0].children
        }
        known = {
            str(name)
            for name in analysis.eval("(collapse (builtins))")[0].children
        }
    except (ResourceLimitError, Interrupted):
        raise
    except (EngineError, MettaError, ValueError, TypeError, IndexError) as error:
        raise MatcherUnavailable(
            f"pettagrapher reads the engine's own head surface from "
            f"{_SURFACE_LIBRARY}, and this runtime could not answer it: "
            f"{type(error).__name__}: {error}"
        ) from error
    heads = {name: "operator" for name in known}
    heads.update({name: "control" for name in special})
    return heads


def prepare(space: Space) -> None:
    """Make the matcher ready before any channel opens a transaction.

    A rolled-back transaction is ENGINE-WIDE: writes to every space go back,
    not just to the space the transaction was opened on [measured 2026-09-03,
    ai-tmp/probe_txn_scope.py]. Registering inside one therefore leaves the
    matcher's declaration undone while the Prolog predicate behind it, being
    process state, stays. Every later query then came back as the unreduced
    call it was asked with.

    The engine's head surface is read here too, and for the same reason: it is
    one query per runtime, and doing it inside a channel would put it inside a
    transaction that takes it back.
    """
    _register(space)
    color.learn_heads(engine_heads(space))
    color.learn_tokens(reader_tokens(space))


def _register(space: Space) -> Space:
    """The analysis space for one runtime, with the matcher in it."""
    key = id(space.runtime)
    with _ANALYSIS_LOCK:
        held = _ANALYSIS_SPACES.get(key)
        if held is not None:
            return held
        try:
            analysis = space.metta.space(ANALYSIS_SPACE)
            # Named rather than `&self`. Opening a space does not make it the
            # ambient one, so `(import! &self ...)` here imported into
            # WHATEVER space was ambient: the library's four atoms landed in
            # the program being drawn and appeared on the canvas beside its
            # own forms.
            analysis.eval(f"(import! {ANALYSIS_SPACE} (library lib_import))")
            analysis.eval(
                f"(import_prolog_functions_from_file"
                f" (library {_MATCHER_LIBRARY}) ({_MATCHER}))"
            )
            # Process-wide, like every Prolog registration, and idempotent:
            # the engine identifies a source by the hash of its content, so
            # registering the same file twice loads it once.
            analysis.register_prolog(
                path=_GENERATED_SOURCE, names=[_TOKENS, _PUSH_DIR, _POP_DIR]
            )
            # The analysis itself, in MeTTa. Loaded only when it is not
            # already there: registration is a process-level claim that
            # outlives any one cache entry, and this engine refuses a
            # duplicate declaration outright rather than ignoring it, so
            # re-registering an already-registered matcher would raise
            # instead of being the no-op it should be.
            if not any(
                isinstance(held, Expression)
                and held.children[:2] == (S[":"], S[_MATCHER])
                for held in analysis.atoms()
            ):
                analysis.run(_SOURCE.read_text(encoding="utf-8"))
        except (ResourceLimitError, Interrupted):
            raise
        except (EngineError, MettaError, ValueError, TypeError) as error:
            raise MatcherUnavailable(
                f"pettagrapher reads a rewrite with {_MATCHER} from PeTTa's "
                f"{_MATCHER_LIBRARY}, and this runtime could not register it: "
                f"{type(error).__name__}: {error}"
            ) from error
        _ANALYSIS_SPACES[key] = analysis
        return analysis


@contextmanager
def relative_to(space: Space, directory: Path | str | None) -> Iterator[None]:
    """Resolve the program's own relative imports against ITS directory.

    A program reaches pettagrapher as source text, and text has no directory,
    so `!(import! &self 03-fibsmart)` resolved against wherever the renderer
    was started and refused. Four of PeTTa's 238 example programs refuse for
    that reason alone and all four run with the base set.

    `None` is a program with no file behind it -- what the editor holds -- and
    the engine's own default, the process directory, is then the right answer
    and is left alone.
    """
    if directory is None:
        yield
        return
    try:
        _register(space)
        space.eval(Expression((S[_PUSH_DIR], G(str(directory)))))
    except (ResourceLimitError, Interrupted):
        raise
    except (MatcherUnavailable, EngineError, MettaError, ValueError, TypeError):
        # The base could not be set, so relative imports resolve where they
        # resolved before this existed. That costs those imports and nothing
        # else, and the import's own refusal is what reports it.
        yield
        return
    try:
        yield
    finally:
        try:
            space.eval(Expression((S[_POP_DIR],)))
        except (ResourceLimitError, Interrupted):
            raise
        except (EngineError, MettaError, ValueError, TypeError):
            pass


def reader_tokens(space: Space) -> tuple[tuple[str, str], ...]:
    """What the engine's READER calls a literal, as (pattern, constructor).

    A token class is a full-token regular expression, and the shipped number
    and string rows are declared in the same registry a program writes to with
    `register-token!`, so asking answers for both. Keeping a copy of the number
    pattern here instead disagreed with the engine on 13 of the corpus's 8,624
    distinct tokens, in both directions: `1.0e-9` is a number the engine reads
    and pettagrapher drew as a symbol, `42.` a symbol the engine reads and
    pettagrapher drew as a number [measured 2026-09-03,
    ai-tmp/probe_token_drift.py].
    """
    analysis = _register(space)
    try:
        answers = analysis.eval(f"({_TOKENS})")
    except (ResourceLimitError, Interrupted):
        raise
    except (EngineError, MettaError, ValueError, TypeError) as error:
        raise MatcherUnavailable(
            f"pettagrapher reads what a literal looks like from the engine's "
            f"own reader classes, and this runtime could not answer it: "
            f"{type(error).__name__}: {error}"
        ) from error
    if not answers or not isinstance(answers[0], Expression):
        return ()
    rows: list[tuple[str, str]] = []
    for row in answers[0].children:
        if not isinstance(row, Expression) or len(row.children) != 2:
            continue
        pattern, constructor = (str(part) for part in row.children)
        # A custom class arrives as the STRING a program registered, quotes
        # and all; a shipped one is a bare symbol.
        if len(pattern) > 1 and pattern[0] == pattern[-1] == '"':
            pattern = pattern[1:-1]
        rows.append((pattern, constructor))
    return tuple(rows)


def generated(space: Space, names: Collection[str]) -> frozenset[str]:
    """Which of these names the ENGINE defined, rather than the program.

    Evaluating a higher-order call makes the specializer compile a dedicated
    equation for it and store it under a generated name. It is real content --
    it saves and it digests -- and it is not something the program says: on
    `15-roman.metta` those equations are 40 of the 85 atoms, and on
    `04-specialize.metta` 17 of 36 [measured 2026-09-03,
    ai-tmp/probe_spec_corpus.py, 19 of the corpus's 238 programs].

    `lib_reflect` answers it since pymetta 0.7.2: `(origin-of <name>)` is
    `(specialization <function>)` for one the engine wrote and
    `(equation <module>)` for one the program wrote, where both used to answer
    the same thing. Before that this read the specializer's own table through
    Prolog, which was the one place this library reached past the surface
    llms.txt calls "the whole permitted inward surface".

    Asked in the analysis space rather than the program's: the answer is the
    same from either, and this one already has `lib_reflect` in it. A name the
    engine does not know answers nothing, which is not a specialization.
    """
    try:
        analysis = _register(space)
    except (ResourceLimitError, Interrupted):
        raise
    except MatcherUnavailable:
        return frozenset()
    made: set[str] = set()
    for name in names:
        try:
            answers = analysis.eval(Expression((S[_ORIGIN], S[str(name)])))
        except (ResourceLimitError, Interrupted):
            raise
        except (EngineError, MettaError, ValueError, TypeError):
            continue
        if any(
            isinstance(answer, Expression)
            and answer.children
            and str(answer.children[0]) == _GENERATED_ORIGIN
            for answer in answers
        ):
            made.add(str(name))
    return frozenset(made)


def _arm(index: int, call: Atom, lhs: Atom, rhs: Atom) -> Atom:
    """One candidate, asked. What the asking MEANS is in `analysis.metta`."""
    return Expression((S[_ASK], G(index), call, lhs, rhs))


def _home(*atoms: Atom) -> Atom | None:
    """The `&self` handle the question carried, if it carried one."""
    for atom in atoms:
        for held in _walk(atom):
            if isinstance(held, Space) and str(held) == "&self":
                return held
    return None


def _walk(atom: Atom) -> list[Atom]:
    """One term's atoms, itself first, in child order."""
    collected = [atom]
    index = 0
    while index < len(collected):
        held = collected[index]
        if isinstance(held, Expression):
            collected.extend(held.children)
        index += 1
    return collected


def _at_home(atom: Atom, home: Atom | None) -> Atom:
    """The answer with `&self` put back where the question asked it.

    `&self` is a SPACE HANDLE whose name is the space it is rendered in, not a
    symbol, so an answer built in the analysis space carries
    `Space('&pettagrapher-analysis')` where the equation carries
    `Space('&self')`. `(= (children-of $p) (match &self (parent $p $c) $c))`
    then came back addressing pettagrapher's own space: the picture said so,
    and the walk went on to ask that space a question only the program's space
    can answer [measured 2026-09-03, ai-tmp/probe_answer_space.py].

    The handle put back is the one the question CARRIED rather than one
    constructed here, so what the answer says is what the program wrote. A
    question with no `&self` in it cannot come back with one, because the
    matcher only ever copies from its inputs.
    """
    if home is None:
        return atom
    return atom.map(
        lambda held: home
        if isinstance(held, Space) and str(held) == ANALYSIS_SPACE
        else held
    )


def _read(
    answer: Atom, call: Atom, equations: list[tuple[Atom, Atom]]
) -> Rewrite | None:
    """One answer, checked against the candidates that were asked about."""
    if (
        not isinstance(answer, Expression)
        or len(answer.children) != 4
        or answer.children[0] != S[_STEP]
    ):
        return None
    index = getattr(answer.children[1], "value", None)
    if not isinstance(index, int) or isinstance(index, bool):
        return None
    if not 0 <= index < len(equations):
        return None
    lhs, rhs = equations[index]
    # The CALL as well as the equation: `(remove-all-atoms &self)` carries the
    # handle in its argument, and the equation that takes it has a variable
    # there, so harvesting from the equation alone found nothing to put back.
    home = _home(call, lhs, rhs)
    return Rewrite(
        index,
        lhs,
        rhs,
        _at_home(answer.children[2], home),
        _at_home(answer.children[3], home),
    )


def rewrites(
    space: Space, call: Atom, equations: list[tuple[Atom, Atom]]
) -> list[Rewrite]:
    """Which of these equations the engine's matcher applies to this call.

    One engine call for the whole candidate set. The alternatives are
    superposed rather than asked one at a time because a host-driven crossing
    costs about five times an engine-driven one, and a step with five
    candidates would otherwise pay five re-entries
    [source: PeTTa EXTENDING.md:139-147, the who-calls-whom table; commit=91438b46c0bdc761f4b12d0e62167d09ba17cc34].

    Each arm carries its own index, so the answer names the candidate it came
    from and the caller pairs it with the equation it holds. Nothing is matched
    by text and nothing is matched by position in the answer list, because the
    engine answers only the arms that fired.
    """
    if not equations:
        return []
    analysis = _register(space)
    arms = [
        _arm(index, call, lhs, rhs) for index, (lhs, rhs) in enumerate(equations)
    ]
    query = Expression((S["superpose"], Expression(arms)))
    try:
        answers = list(analysis.eval(query))
    except (ResourceLimitError, Interrupted):
        raise
    except (EngineError, MettaError, ValueError) as error:
        raise MatcherUnavailable(
            f"pettagrapher asked {_MATCHER} which equations apply to {call} "
            f"and the engine refused: {type(error).__name__}: {error}"
        ) from error
    found = []
    for answer in answers:
        rewrite = _read(answer, call, equations)
        if rewrite is None:
            # The matcher did not run. `unify-mod` answers a step record or
            # nothing, so anything else is the call handed back unreduced,
            # which happens when the declaration carrying its Atom mask is
            # not in the analysis space. Reporting "nothing reduces" there
            # would draw every program as a single jump to its answer, which
            # is the failure this whole channel exists to prevent.
            raise MatcherUnavailable(
                f"{_MATCHER} did not reduce in {ANALYSIS_SPACE}: asked about "
                f"{call} and the engine answered {answer}. The matcher is "
                f"registered by analysis.prepare, which must run before any "
                f"rolled-back transaction, because a rollback is engine-wide "
                f"and takes the declaration with it."
            )
        found.append(rewrite)
    return found
