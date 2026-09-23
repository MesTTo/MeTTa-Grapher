"""Purpose: port MeTTaLingo's profile-based nested-block layout, pulled-point
geometry, and SVG primitives, and stage a whole reduction on them so both
renderers draw one placement.
Assumes: each program atom becomes one top-level BlockBox named by the program
slot it came from; `stage_program` is given every turn of a run at once, and a
region key for every form it shows.
Guarantees: block metrics, form stacking, colors, path geometry, and primitive
ordering match ``packages/grapher/src/block`` at upstream commit
``a9a5e7f0c0db3da26af244ba8dcc4762bae8560a``, and so does the transition
between two frames: morph what is in both, glide a glyph that moved, fade what
is in one, cross over what cannot flow. A cell keeps one place and one
size for the whole run, so a form no turn touched neither moves nor is redrawn;
Nested rule bodies retain their identities when promoted into a recorded redex.
Every form is inside the region it names; and a block key survives a round trip
through `_structural_path` whatever a slot is spelled.
Fails when: a turn shows a form no placement names, or a placement names a
region no region tree declares. Both are refused rather than guessed at,
because inventing either puts a form in a box it is not in.
Decides: a container is what it holds plus its padding, and its contents flow
down as many columns as the stage's aspect wants.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/layout.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/animate.ts `interpolate`; commit=ddf32421b12b353b375265742044d656a455031f]
[source: https://github.com/disconcision/fructure/blob/master/src/layout/draw-fruct.rkt `render-menu`, which sizes a popout from the width and height of its laid-out contents; commit=ddf32421b12b353b375265742044d656a455031f]
[source: https://www.w3.org/TR/css-multicol-1/#pseudo-algorithm; commit=ddf32421b12b353b375265742044d656a455031f]
[measured: 80924 form pairs over 213 corpus programs stay in two consecutive turns and 0 of them move, and 0 forms fall outside the box they name; command=ai-tmp/stage_all.py; fixture=PeTTa examples; commit=ddf32421b12b353b375265742044d656a455031f]
[tested: python -m pytest -q tests/; tools/refresh-rendering-reference.py and test/animation-continuity.test.ts; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
"""

from __future__ import annotations

import html
import math
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field, replace
from typing import Any, Literal

from metta import Atom, Expression, Variable

from .align import Tree, numbering, pair
from .color import atom_role, display_glyph
from .field import (
    FORM_GAP,
    REGION_LABEL,
    MAX_ZOOM,
    MIN_SCALE,
    REGION_MIN,
    REGION_PAD,
    STAGE_HEIGHT,
    STAGE_WIDTH,
    Region,
    _box,
    _magnified,
    hugged,
)
from .layout import shorten, text_units
from .model import heads

FONT = "Iosevka, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
_IF_LIKE = frozenset(("if", "and", "or"))
_LAMBDA_LIKE = frozenset(
    ("=", "let", "let*", "match", "function", "lambda", "|->", "sealed", "chain")
)
_COND_LIKE = frozenset(
    (
        "case",
        "cond",
        "superpose",
        "hyperpose",
        "collapse",
        "unify",
        "par-map",
        "par-filter",
        "par-forall",
        "par-any",
        "race",
    )
)
_NUMBER = re.compile(r"-?\d+(?:\.\d+)?")
#: Every number in an SVG path string, for blending two paths that share their
#: command structure.
_PATH_NUMBER = re.compile(r"-?\d+(?:\.\d+)?")
_PULL = 0.39


@dataclass(frozen=True)
class BlockSettings:
    font_size: int = 17
    unit_width: float = 10
    unit_height: int = 26
    radius: int = 12
    radius_adj: int = 9
    cutoff: int = 14
    canvas: str = "#1b1d23"
    bkg_color: str = "#21262d"
    background_block_color: str = "#2b313b"
    outline_block_color: str = "#3d444d"
    form_color: str = "#e6edf3"
    identifier_color: str = "#e6edf3"
    literal_color: str = "#79c0ff"
    string_color: str = "#a5d6ff"
    operator_color: str = "#ff7b72"
    spaceref_color: str = "#ffa657"
    at_color: str = "#d2a8ff"
    hole_fill: str = "#ffa657"
    hole_text: str = "#1b1d23"
    selected_color: str = "#f2cc60"
    selected_atom_color: str = "#1b1d23"


SITE_SETTINGS = BlockSettings()
TEAL_SETTINGS = BlockSettings(
    canvas="#002F36",
    bkg_color="#002F36",
    background_block_color="#003A42",
    outline_block_color="#005A65",
    form_color="#0082D6",
    identifier_color="#30A1B6",
    literal_color="#FFC732",
    string_color="#79E7B0",
    operator_color="#0082D6",
    spaceref_color="#30A1B6",
    at_color="#30A1B6",
    hole_fill="#FCE13E",
    hole_text="#002F36",
    selected_color="#E60000",
    selected_atom_color="#FFFFFF",
)


@dataclass
class ProfileRow:
    x: float
    h: float


@dataclass
class BlockBox:
    kind: Literal["atom", "hole", "expr"]
    path: tuple[int | str, ...]
    x: float
    y: float
    w: float
    h: float
    depth: int
    text: str = ""
    color: str = ""
    orient: Literal["h", "v"] = "h"
    fill: str = ""
    outline: str = ""
    header_exception: bool = False
    children: list[BlockBox] = field(default_factory=list)
    right_profile: list[ProfileRow] = field(default_factory=list)
    left_profile: list[ProfileRow] = field(default_factory=list)
    role: str = ""
    #: How far this block's geometry was scaled from the settings it is drawn
    #: with. The box tree is exactly similar under scaling -- every length in
    #: `_build` comes from `unit_width`, `unit_height` or a profile made of
    #: them -- so the corner radius and the type size are the only two things a
    #: scaled tree still has to be told.
    scale: float = 1.0
    #: Who this block IS, as opposed to where it sits. A path is a position and
    #: a position is not an identity: removing a wrapper renumbers everything
    #: under it, and a transition keyed on the path then cross-fades a subtree
    #: nothing touched. Empty outside a staged run, where there is no turn
    #: before this one for anything to have survived from.
    identity: str = ""
    #: Whether this block keeps a container it is not itself an expression for.
    #: A slot that held a term keeps the container that term had once it
    #: reduces to a value, so `(if (== 2 0) ...)` becomes `(if (False) ...)`
    #: rather than losing the outline that said where the condition was.
    contained: bool = False


@dataclass
class Primitive:
    kind: Literal["path", "text", "hit"]
    key: str
    opacity: float = 1
    path: str = ""
    tx: float = 0
    ty: float = 0
    fill: str = ""
    stroke: str = ""
    stroke_width: float = 1
    x: float = 0
    y: float = 0
    text: str = ""
    size: float = 0
    weight: bool = False
    w: float = 0
    h: float = 0
    data_path: str | None = None
    #: The identity of the block this came from, which is what a transition
    #: pairs on. `key` stays the structural path because hit-testing, selection
    #: and the substitution lane all read a position back out of it.
    identity: str = ""


def settings(palette: str = "site") -> BlockSettings:
    if palette == "site":
        return SITE_SETTINGS
    if palette == "teal":
        return TEAL_SETTINGS
    raise ValueError(f"palette must be 'site' or 'teal', got {palette!r}")


def _glyph_color(atom: Atom, is_head: bool, s: BlockSettings) -> str:
    role = atom_role(atom)
    if role == "number":
        return s.literal_color
    if role == "string":
        return s.string_color
    if role in ("operator", "control"):
        return s.operator_color
    if role == "parallel":
        return "#39c5cf"
    if role == "join":
        return "#39c5cf"
    if role == "async":
        return s.at_color
    if role == "spaceref":
        return s.spaceref_color
    if role == "at":
        return s.at_color
    return s.form_color if is_head else s.identifier_color


def _block_colors(depth: int, s: BlockSettings) -> tuple[str, str]:
    fill = s.background_block_color if depth % 2 == 0 else s.bkg_color
    return fill, s.outline_block_color


def _classify(head: str, unit: float) -> tuple[int, float, bool] | None:
    if head in _IF_LIKE:
        return 2, unit, False
    if head in _LAMBDA_LIKE:
        return 2, unit, True
    if head in _COND_LIKE:
        return 1, unit, False
    return None


def _layout_row(
    boxes: list[BlockBox], start: float, unit: float
) -> tuple[float, float]:
    x = start
    height = 0.0
    right = start
    for box in boxes:
        box.x = x
        box.y = 0
        right = x + box.w
        height = max(height, box.h)
        x = right + unit
    return right, height


def _alone(
    atom: Atom,
    depth: int,
    path: tuple[int | str, ...],
    is_head: bool,
    s: BlockSettings,
    contained: bool = False,
) -> BlockBox | None:
    """One atom that needs no child built first, or None if it has children.

    Split out of `_build` so the walk over a term can carry its own stack:
    a term is as deep as a program makes it, and a peano example builds 2,500
    nested `S`, which recursing per level cannot reach
    [measured 2026-09-03, ai-tmp/probe_depth_limit.py].
    """
    unit = s.unit_width
    if isinstance(atom, Variable):
        # Cut to the same limit as a graph node, so a block is never wider than
        # its text can be read at and the two views agree on what they show.
        text = shorten(str(atom))
        return BlockBox(
            "hole",
            path,
            0,
            0,
            text_units(text) * unit + unit,
            s.unit_height,
            depth,
            text=text,
        )
    if not isinstance(atom, Expression):
        source = str(atom)
        text = shorten(display_glyph(source))
        role = atom_role(atom)
        # A value standing where a term stood keeps that term's container, so
        # it is drawn with the room a container needs rather than flush.
        fill, outline = _block_colors(depth, s) if contained else ("", "")
        return BlockBox(
            "atom",
            path,
            0,
            0,
            text_units(text) * unit + (unit if contained else 0),
            s.unit_height,
            depth,
            text=text,
            color=_glyph_color(atom, is_head, s),
            role=role,
            fill=fill,
            outline=outline,
            contained=contained,
        )
    items = atom.children
    fill, outline = _block_colors(depth, s)
    if not items:
        width = 3 * unit
        return BlockBox(
            "expr",
            path,
            0,
            0,
            width,
            s.unit_height,
            depth,
            fill=fill,
            outline=outline,
            right_profile=[ProfileRow(width, s.unit_height)],
            left_profile=[ProfileRow(0, s.unit_height)],
        )
    return None


def _assembled(
    atom: Expression,
    depth: int,
    path: tuple[int | str, ...],
    children: list[BlockBox],
    s: BlockSettings,
) -> BlockBox:
    """One expression, laid out once every child under it is built."""
    unit = s.unit_width
    items = atom.children
    fill, outline = _block_colors(depth, s)
    headed = len(items) >= 2 and heads(items[0])
    total_chars = sum(child.w for child in children) / unit
    classification = (
        _classify(str(items[0]), unit) if headed and len(children) >= 2 else None
    )
    stacks = (
        classification is not None
        and total_chars >= s.cutoff
        and len(children) > classification[0]
    )
    if not stacks:
        right, height = _layout_row(children, unit, unit)
        width = right + (unit if children[-1].kind != "expr" else 0)
        return BlockBox(
            "expr",
            path,
            0,
            0,
            width,
            height,
            depth,
            fill=fill,
            outline=outline,
            children=children,
            right_profile=[ProfileRow(width, height)],
            left_profile=[ProfileRow(0, height)],
        )
    header_items, indent, header_exception = classification
    header = children[:header_items]
    body = children[header_items:]
    right, height = _layout_row(header, unit, unit)
    right_profile = [
        ProfileRow(right + (unit if header[-1].kind != "expr" else 0), height)
    ]
    left_profile = [ProfileRow(0, height)]
    cursor = height
    for child in body:
        child.x = indent
        child.y = cursor
        cursor += child.h
        right_profile.append(
            ProfileRow(
                indent + child.w + (unit if child.kind != "expr" else 0), child.h
            )
        )
        left_profile.append(ProfileRow(0, child.h))
    return BlockBox(
        "expr",
        path,
        0,
        0,
        max(row.x for row in right_profile),
        cursor,
        depth,
        orient="v",
        fill=fill,
        outline=outline,
        header_exception=header_exception,
        children=children,
        right_profile=right_profile,
        left_profile=left_profile,
    )




def _mark(atom: Atom) -> tuple[str, str]:
    """What a node IS, for two turns to be compared by.

    The same pair the graph lane aligns on: what it says and what kind of
    thing it is, so the symbol `"42"` and the number 42 are not read as one
    node surviving into the other.
    """
    if isinstance(atom, Variable):
        return str(atom), "hole"
    if isinstance(atom, Expression):
        return "", "expr"
    return str(atom), "atom"


def _term_tree(
    turn: Sequence[tuple[str, Atom]],
) -> tuple[Tree, dict[str, tuple[int | str, ...]]]:
    """One turn's forms as the tree `align.pair` compares two of, and where
    each of its nodes sits.

    Keyed by structural path, which is what names a node WITHIN one turn. The
    identity that survives BETWEEN turns is what `_identities` builds by
    aligning consecutive trees; this is only the input to that. The paths come
    back with it because a key is not parsed to recover one -- reading a
    position back out of a name is what `_structural_path` does for the
    renderer, and it does not answer for this spelling.

    Depth as DATA, because a term is as deep as a program makes it and a peano
    example builds 2,500 nested `S`.
    """
    marks: dict[str, tuple[str, str]] = {}
    children: dict[str, list[str]] = {}
    roots: list[str] = []
    paths: dict[str, tuple[int | str, ...]] = {}
    for cell, atom in turn:
        roots.append(_path_key((cell,)))
        stack: list[tuple[tuple[int | str, ...], Atom]] = [((cell,), atom)]
        while stack:
            path, node = stack.pop()
            key = _path_key(path)
            items = list(node.children) if isinstance(node, Expression) else []
            marks[key] = _mark(node)
            paths[key] = path
            children[key] = [_path_key((*path, index)) for index in range(len(items))]
            stack.extend(((*path, index), item) for index, item in enumerate(items))
    return (marks, children, roots), paths


#: What the RUN says one turn did to the turn before it, as block POSITIONS:
#: where the block that stands at the rewritten place is now, and where the
#: block whose place it took stood. Positions rather than keys, because the slot
#: a container belongs to is the position's parent and its last step, and a key
#: cannot be taken apart again: a cell may hold a comma. `block_stage` reads
#: them off `redexes`, which the walk recorded while it looked for the successor.
Rewrites = Sequence[tuple[tuple[int | str, ...], tuple[int | str, ...]]]


def _identities(
    turns: Sequence[Sequence[tuple[str, Atom]]],
    rewrites: Sequence[Rewrites] = (),
) -> tuple[list[dict[str, str]], list[frozenset[str]]]:
    """Name every block by something that survives a rewrite, and say which
    of those names ever stood for a term.

    A block was named by its POSITION. Removing a wrapper renumbers everything
    under it, so `(if False A (if (== 2 0) B finish))` selecting its else arm
    made every block of the surviving arm a different block, and the
    transition cross-faded a subtree that nothing had touched
    [reported 2026-09-04, ch05/06-specializecyclic.metta]. Two turns are
    aligned by the same reader the graph lane uses, so the two lanes cannot
    disagree about what survived a step.

    The second answer is which SLOTS keep a container on each turn, which is
    what holds a silhouette across a change. A slot is where a term sits
    rather than what sits there -- the identity of the block above it and
    which argument of that block it is -- because the container belongs to the
    position: `(if (== 2 0) ...)` becoming `(if (False) ...)` keeps the outline
    that said where the condition was, and it is the same slot although `False`
    is a different node from `(== 2 0)`.

    Per TURN, and only the turn after the slot held a term. The container is
    there to carry the eye across the moment the contents change; once the
    value has settled a bare value needs no box, and leaving one there drew a
    ring behind every number a program had ever computed
    [reported 2026-09-05]. It fades on the turn after, like anything else that
    leaves.
    """
    walked = [_term_tree(turn) for turn in turns]
    trees = [tree for tree, _paths in walked]
    assigned: list[dict[str, str]] = []
    #: Per turn, the slots whose term this turn rewrote, which is the turn each
    #: keeps its container on.
    holding: list[set[str]] = []
    carried: dict[str, str] = {}
    minted = 0
    for index, tree in enumerate(trees):
        marks, _children, roots = tree
        if index == 0:
            names = {key: key for key in marks}
        else:
            before = trees[index - 1]
            # Numbered once for this pair of turns, not once per form.
            numbers = numbering(before, tree)
            found: dict[str, str] = {}
            # A call becoming the body of the equation it matched. The instance
            # is drawn as `(= <call> <body>)` with its head IDENTICAL to the
            # call, directly under it, so what replaces the call is the
            # instance's child at index 2 and nothing has to be guessed.
            # Pairing them lets the body RISE into the call's place, which is
            # what a substitution is; without it the call cross-faded into a
            # body that looked unrelated to anything on screen
            # [reported 2026-09-05]. This is the one pairing allowed across
            # cells, and it is allowed because the two cells are one match.
            leaving = {
                cell for cell, _atom in turns[index - 1]
            } - {cell for cell, _atom in turns[index]}
            # Only where ONE cell leaves under that base. A hyperpose fans one
            # call into several branch cells and they all collect on the same
            # turn, so the base has no single body to have become. Read out of
            # a dict comprehension over a SET, whichever branch came last won,
            # and Python's hash randomisation decides that: the same three
            # turns named `[h0]` after `[h0~2,2]` under PYTHONHASHSEED 0 and
            # after `[h0~1,2]` under seed 2, so one program animated two ways
            # [measured 2026-09-05, ai-tmp/port/blocks_bodies.py].
            candidates: dict[str, list[str]] = {}
            for cell in leaving:
                if "~" not in cell:
                    continue
                body = _path_key((cell, 2))
                if body not in before[0]:
                    continue
                candidates.setdefault(
                    _path_key((cell.split("~", 1)[0],)), []
                ).append(body)
            bodies = {
                base: found[0]
                for base, found in candidates.items()
                if len(found) == 1
            }
            for root in roots:
                emerged: dict[str, str] = {}
                # First pair within one cell. Two forms are independent,
                # and pairing across them lets one form's body claim another's
                # identities.
                if root not in before[0]:
                    continue
                pair(before, tree, root, root, found, emerged, numbers)
            # A body replaces its recorded redex, including nested calls. Exact
            # subtree equality preserves every child, while the enclosing cell
            # retains its own identities and expands around the promoted body.
            for root, body in bodies.items():
                targets = [
                    _path_key(at) for at, _ in (rewrites[index] if index < len(rewrites) else ())
                    if _path_key(at[:1]) == root
                ] or [root]
                matches = [target for target in targets if numbers[0].get(body) == numbers[1].get(target)]
                if len(matches) == 1:
                    pair(before, tree, body, matches[0], found, {}, numbers)
            # What the RUN says happened, wherever the alignment found
            # nothing. `(if (> 3 0) X 1)` becoming `(if True X 1)` rewrites the
            # block at position 1, and an alignment cannot pair a three-child
            # expression with the leaf that replaced it, so the condition took a
            # fresh identity and the whole blob cross-faded where it should have
            # changed its text and reshaped
            # [reported 2026-09-06, `(> 3 0)` to `True`].
            #
            # Filled in rather than imposed. Where the alignment DID pair
            # something it is at least as specific: a call becoming the body of
            # the equation it matched is paired across two cells, and the redex
            # can only say that the whole head was rewritten, which is the same
            # fact with the cell left out. Imposing it there cost the body its
            # rise into the call's place.
            for at, came_from in (
                rewrites[index] if index < len(rewrites) else ()
            ):
                after = _path_key(at)
                came = _path_key(came_from)
                if after in found or after not in marks or came not in before[0]:
                    continue
                found[after] = came
            # What the alignment claimed, first and for every node, so what is
            # left cannot take a name one of them is owed.
            names = {}
            spoken_for: set[str] = set()
            for key in marks:
                came_from = found.get(key)
                inherited = carried.get(came_from) if came_from is not None else None
                if inherited is not None and inherited not in spoken_for:
                    spoken_for.add(inherited)
                    names[key] = inherited
            # A node the alignment did not reach keeps its own position, which
            # is what naming every block by its path used to do and is right
            # wherever nothing was renumbered. Minting instead lost pairs that
            # positional naming had: an arity change makes `pair` call a whole
            # subtree new, and its unchanged arguments then cross-faded.
            for key in marks:
                if key in names:
                    continue
                free = key
                while free in spoken_for:
                    minted += 1
                    free = f"b{minted}"
                spoken_for.add(free)
                names[key] = free
        assigned.append(names)
        carried = names
        # A slot keeps its container on the turn its term was REWRITTEN, so the
        # outline is there through the change and gone once the value has
        # settled.
        #
        # On the turn AFTER it held a term is what this used to say, and a turn
        # later is whatever step happens to come next: on `!(fact 3)` turn 8 is
        # the equation arriving beside the call and it kept the container turn
        # 7's rewrite had left, so an outline blinked on over a step that
        # touched nothing [reported 2026-09-06]. The run says which slot changed
        # and when.
        #
        # Consulted only where a LEAF now stands -- `_alone` is the one caller
        # -- so a slot that is still an expression draws its own outline and
        # this says nothing about it.
        mine: set[str] = set()
        for at, _came_from in rewrites[index] if index < len(rewrites) else ():
            if not at:
                continue
            parent = _path_key(at[:-1])
            mine.add(
                str(at[0])
                if len(at) == 1
                else slot_key(names.get(parent, parent), at[-1])
            )
        holding.append(mine)
    return assigned, [frozenset(one) for one in holding]


def slot_key(parent: str, index: int | str) -> str:
    """Name the position a block sits in: whose child it is, and which one."""
    return f"{parent} {index}"


def _build(
    atom: Atom,
    depth: int,
    path: tuple[int | str, ...],
    is_head: bool,
    s: BlockSettings,
    names: Mapping[str, str] | None = None,
    held: frozenset[str] = frozenset(),
) -> BlockBox:
    """One atom as a block, and everything under it, depth as DATA.

    Post-order over an explicit stack: `_alone` answers the atoms that need
    nothing built first, and `_assembled` lays an expression out once its
    children are in hand.
    """
    built: dict[tuple[int | str, ...], BlockBox] = {}
    #: atom, depth, path, whether it heads its parent, children already pushed
    stack: list[tuple[Atom, int, tuple[int | str, ...], bool, bool]] = [
        (atom, depth, path, is_head, False)
    ]
    def named(where: tuple[int | str, ...]) -> str:
        key = _path_key(where)
        return key if names is None else names.get(key, key)

    def slot(where: tuple[int | str, ...]) -> str:
        """The position this block sits in, which is what a container belongs
        to. A form's own position is its cell."""
        if len(where) <= 1:
            return str(where[0]) if where else ""
        return slot_key(named(where[:-1]), where[-1])

    while stack:
        current, at, where, heading, expanded = stack.pop()
        if not expanded:
            leaf = _alone(current, at, where, heading, s, slot(where) in held)
            if leaf is not None:
                leaf.identity = named(where)
                built[where] = leaf
                continue
            items = current.children
            headed = len(items) >= 2 and heads(items[0])
            stack.append((current, at, where, heading, True))
            stack.extend(
                (
                    child,
                    at if headed and index == 0 else at + 1,
                    (*where, index),
                    headed and index == 0,
                    False,
                )
                for index, child in reversed(tuple(enumerate(items)))
            )
            continue
        assembled = _assembled(
            current,
            at,
            where,
            [built[(*where, index)] for index in range(len(current.children))],
            s,
        )
        assembled.identity = named(where)
        built[where] = assembled
    return built[path]


def _place(box: BlockBox, origin_x: float, origin_y: float) -> None:
    """Shift a whole box tree into place, depth as DATA.

    A term is as deep as a program makes it, and `ch12` builds 2,500 nested
    `S`: recursing per level raised `RecursionError` and lost the drawing
    [measured 2026-09-03, ai-tmp/probe_depth_limit.py].
    """
    pending = [(box, origin_x, origin_y)]
    while pending:
        current, at_x, at_y = pending.pop()
        current.x += at_x
        current.y += at_y
        if current.kind == "expr":
            pending.extend(
                (child, current.x, current.y) for child in current.children
            )


def place_program(
    atoms: list[Atom],
    s: BlockSettings = SITE_SETTINGS,
    keys: Sequence[str] | None = None,
) -> list[BlockBox]:
    """Lay a program out top to bottom, one block per form.

    ``keys`` names each form with something that survives the turn -- the
    program slot the animation already uses. Without it a form is named by its
    POSITION, and a position is not an identity: a program whose stored data
    comes and goes renumbers everything below it, so a block that did not
    change is seen as a different block and crosses over to itself. In
    `ch01/01-hello.metta` the stored `(the-answer 42)` appears between two
    turns and pushes `(+ 2 (* 2 20))` from index 0 to index 1; both then
    animate although neither was reduced.
    """
    boxes: list[BlockBox] = []
    cursor = 0.0
    if keys is not None and len(keys) != len(atoms):
        # Falling back to positions here would put the identity bug back
        # silently, on exactly the frames whose slots went missing.
        raise ValueError(
            f"place_program was given {len(keys)} keys for {len(atoms)} forms"
        )
    for index, atom in enumerate(atoms):
        box = _build(atom, 0, (keys[index] if keys else index,), False, s)
        _place(box, 0, cursor)
        boxes.append(box)
        cursor += box.h + s.unit_height
    return boxes


@dataclass(frozen=True)
class StagedFrame:
    """One turn's blocks, and the boxes drawn round them."""

    #: The top-level blocks on screen this turn, positioned and scaled.
    boxes: list[BlockBox]
    #: The cell each of ``boxes`` is, in the same order.
    cells: tuple[str, ...]
    #: Space and hyperpose rectangles, in the shape a renderer draws.
    regions: list[dict[str, object]]


@dataclass(frozen=True)
class Staging:
    """A whole run's blocks, laid out once."""

    frames: list[StagedFrame]
    #: The stage every frame is drawn on: x, y, width, height. Held for the
    #: whole run, so the picture neither swells nor shrinks as calls come and
    #: go, and the SAME stage the graph lane uses, so the furniture drawn on
    #: it -- the answer belt, a region's label, the collapse rule -- is the
    #: size it was designed at in both lanes.
    stage: tuple[float, float, float, float]
    #: How far the drawing was scaled to fit that stage.
    scale: float


def _along(sizes: Sequence[float], gap: float) -> tuple[list[float], float]:
    """Offsets down a line of items, and the length the line takes.

    One function for both the measuring pass and the placing pass, because the
    two have to agree exactly: a sizing rule and a placing rule written apart
    drift by one gap and the last item hangs out of its box.
    """
    offsets: list[float] = []
    cursor = 0.0
    for size in sizes:
        offsets.append(cursor)
        cursor += size + gap
    return offsets, max(0.0, cursor - gap)


def _room(
    cell: str | None,
    child: Region | None,
    reserved: Mapping[str, tuple[float, float]],
    pack: Any,
) -> list[tuple[float, float]]:
    """The sizes one slot has to hold: a form, a box inside it, or both."""
    sizes = []
    if cell is not None:
        sizes.append(reserved[cell])
    if child is not None:
        sizes.append(pack(child)[2:])
    return sizes or [(0.0, 0.0)]

def _flow(
    items: Sequence[tuple[float, float]], gap: float, aspect: float
) -> tuple[list[tuple[float, float]], float, float]:
    """Flow items down columns, using as many columns as the shape wants.

    One column of forty forms is a strip forty rows tall, and fitting that to
    a canvas leaves the type too small to read. Newspapers, and CSS
    multi-column layout after them, answer this by flowing the same ordered
    content into as many columns as the space wants and filling each to a
    target height: reading order is preserved -- down a column, then on to the
    next -- and the block of text comes out the shape of the page.
    [source: https://www.w3.org/TR/css-multicol-1/#pseudo-algorithm]

    The column count is chosen for the ASPECT the result comes out at, so the
    drawing matches the canvas it is drawn on rather than a fixed number of
    columns that is wrong for most programs.
    """
    if not items:
        return [], 0.0, 0.0
    best: tuple[float, int] | None = None
    for count in range(1, len(items) + 1):
        _spots, width, height = _into_columns(items, gap, count)
        penalty = abs(math.log((width / height) / aspect)) if height else 0.0
        if best is None or penalty < best[0] - 1e-9:
            best = (penalty, count)
    return _into_columns(items, gap, (best or (0.0, 1))[1])


def _into_columns(
    items: Sequence[tuple[float, float]], gap: float, count: int
) -> tuple[list[tuple[float, float]], float, float]:
    """Fill `count` columns in order, each to its share of the total height."""
    total = sum(height for _w, height in items) + gap * max(0, len(items) - 1)
    target = total / count
    spots: list[tuple[float, float]] = []
    column, x, y, tallest, widest = 0, 0.0, 0.0, 0.0, 0.0
    for width, height in items:
        if y > 0 and y + height > target and column < count - 1:
            column += 1
            x += widest + gap
            widest, y = 0.0, 0.0
        spots.append((x, y))
        widest = max(widest, width)
        y += height + gap
        tallest = max(tallest, y - gap)
    return spots, x + widest, tallest

def _slot_order(cell: str, first_seen: Mapping[str, int]) -> tuple[int, int, str]:
    """The order forms are stacked in: the program's own order.

    A file is read top to bottom, and its stored atoms are the space its calls
    run in, so they come first and the calls follow in source order. `h{n}` is
    a call at source position n; everything else is a stored atom, ordered by
    when the run first showed it, which is the space's own order.
    """
    slot, _, branch = cell.partition("~")
    if slot.startswith("h") and slot[1:].isdigit():
        return (1, int(slot[1:]), branch)
    return (0, first_seen.get(cell, 0), cell)


def stage_program(
    turns: Sequence[Sequence[tuple[str, Atom]]],
    places: Sequence[Mapping[str, str]],
    regions: Sequence[Region],
    *,
    width: float = STAGE_WIDTH,
    height: float = STAGE_HEIGHT,
    min_scale: float | None = None,
    max_growth: float | None = None,
    s: BlockSettings = SITE_SETTINGS,
    rewrites: Sequence[Rewrites] = (),
) -> Staging:
    """Lay a whole run's blocks out ONCE, inside the boxes they belong to.

    Three things follow from doing it once rather than per turn, and all three
    are things the per-turn stacker got wrong:

    *   A form keeps its place. Every cell the run will ever show is given a
        row up front, at the largest that cell ever gets, so a form that was
        not touched does not move when one appears above it or a neighbour
        grows. `ch01/01-hello.metta` stores `(the-answer 42)` between its two
        calls; it joins the frontier partway through, and under the per-turn
        stacker it took row 0 and pushed `(+ 2 (* 2 20))` down although
        nothing had reduced it. This is the rule a side-by-side diff uses for
        exactly the same reason: pad the side that has nothing, so the lines
        that did not change stay level.
    *   A form keeps its SIZE. One scale is decided from the whole run, so the
        drawing does not swell and shrink as calls come and go.
    *   A space is a box, and a hyperpose is a box inside it. The boxes are
        content-sized, in Fructure's idiom: a container is what it holds plus
        its padding, rather than a share of the stage.
        [source: https://github.com/disconcision/fructure/blob/master/src/layout/draw-fruct.rkt
         `render-menu`, which sizes a popout from `image-width`/`image-height`
         of its laid-out contents]

    ``turns`` is what is on screen each turn, as (cell, atom). ``places`` says
    which box each cell is in, and ``regions`` is the tree of those boxes; both
    come from `anim.program_regions` so that the two lanes cannot disagree
    about them.
    """
    if len(turns) != len(places):
        raise ValueError(
            f"stage_program was given {len(turns)} turns and {len(places)} placements"
        )
    for index, (turn, mapping) in enumerate(zip(turns, places, strict=True)):
        # Every form on screen has to be in a box. A form whose placement went
        # missing would otherwise be found by `spots[cell]` further down, and a
        # bare KeyError names the cell without saying what is wrong with it.
        homeless = [cell for cell, _atom in turn if cell not in mapping]
        if homeless:
            raise ValueError(
                f"turn {index} shows {homeless} with no region to draw them in"
            )

    # Every cell at the largest it ever gets, per axis. Per axis rather than by
    # area, because a row has to hold the widest AND the tallest the cell ever
    # is; reserving the biggest single frame lets a wider-but-shorter frame
    # hang out of the row.
    # What survives each step, decided once for the whole run and used by both
    # passes below, so the size a cell reserves is the size the cell is drawn
    # at: a slot that keeps a container is wider than the bare value in it, and
    # measuring without that reserved a row the drawing then overran.
    names, held = _identities(turns, rewrites)

    reserved: dict[str, tuple[float, float]] = {}
    first_seen: dict[str, int] = {}
    for index, turn in enumerate(turns):
        for cell, atom in turn:
            first_seen.setdefault(cell, len(first_seen))
            box = _build(atom, 0, (cell,), False, s, names[index], held[index])
            was = reserved.get(cell)
            reserved[cell] = (
                (box.w, box.h)
                if was is None
                else (max(was[0], box.w), max(was[1], box.h))
            )

    known = {region.key: region for root in regions for region in root.walk()}
    members: dict[str, list[str]] = {key: [] for key in known}
    # Driven by what is SHOWN rather than by the placement table, so a
    # placement naming a cell no turn ever draws reserves no room and is not
    # looked for among the measured forms.
    for turn, mapping in zip(turns, places, strict=True):
        for cell, _atom in turn:
            region = mapping[cell]
            if region not in members:
                raise ValueError(
                    f"cell {cell!r} names region {region!r}, which is not declared"
                )
            if cell not in members[region]:
                members[region].append(cell)
    for cells in members.values():
        cells.sort(key=lambda cell: _slot_order(cell, first_seen))

    packed: dict[
        str,
        tuple[
            list[tuple[str | None, Region | None]],
            list[tuple[float, float]],
            float,
            float,
        ],
    ] = {}

    def pack(
        region: Region,
    ) -> tuple[
        list[tuple[str | None, Region | None]],
        list[tuple[float, float]],
        float,
        float,
    ]:
        """What this box holds, where each of them goes, and how big it is.

        A call and the branches it becomes SHARE one slot. They are the same
        thing at two moments -- the call is on screen before the fan and gone
        after it -- so giving the call a row and its fan another reserves the
        same content twice, and the fan then opens somewhere the call never
        was. The graph lane allocates them together for the same reason.

        One function answers both "how big" and "where", because a sizing rule
        and a placing rule written apart drift and the last item hangs out.
        """
        if region.key in packed:
            return packed[region.key]
        by_call = {child.key.partition(":")[2]: child for child in region.children}
        taken = {
            by_call[cell].key for cell in members[region.key] if cell in by_call
        }
        slots: list[tuple[str | None, Region | None]] = [
            (cell, by_call.get(cell)) for cell in members[region.key]
        ]
        slots += [
            (None, child) for child in region.children if child.key not in taken
        ]
        items = [
            (
                max(size[0] for size in _room(cell, child, reserved, pack)),
                max(size[1] for size in _room(cell, child, reserved, pack)),
            )
            for cell, child in slots
        ]
        if region.split:
            # Branches run AT THE SAME TIME, so they are laid side by side in
            # one row. A column would say they took turns, which is the one
            # thing about a hyperpose a drawing has to get right.
            offsets, content_w = _along([w for w, _h in items], FORM_GAP)
            spread = (
                [(offset, 0.0) for offset in offsets],
                content_w,
                max((h for _w, h in items), default=0.0),
            )
        else:
            spread = _flow(items, FORM_GAP, STAGE_WIDTH / STAGE_HEIGHT)
        packed[region.key] = (
            slots,
            spread[0],
            max(REGION_MIN, spread[1] + 2 * REGION_PAD),
            max(REGION_MIN, spread[2] + 2 * REGION_PAD + REGION_LABEL),
        )
        return packed[region.key]

    live = [root for root in regions if any(members[r.key] for r in root.walk())]
    if not live:
        return Staging(
            [StagedFrame([], (), []) for _turn in turns],
            (0.0, 0.0, width, height),
            1.0,
        )

    spots: dict[str, tuple[float, float]] = {}
    rects: dict[str, tuple[float, float, float, float]] = {}

    def place(region: Region, x: float, y: float) -> None:
        slots, offsets, across, down = pack(region)
        rects[region.key] = (x, y, x + across, y + down)
        left = x + REGION_PAD
        top = y + REGION_PAD + REGION_LABEL
        for (cell, child), (dx, dy) in zip(slots, offsets, strict=True):
            if cell is not None:
                spots[cell] = (left + dx, top + dy)
            if child is not None:
                place(child, left + dx, top + dy)

    # Spaces are peers, so they flow the same way their contents do rather than
    # being forced into one line: three spaces side by side on a wide canvas is
    # three narrow strips.
    roots = [pack(root)[2:] for root in live]
    columns, stage_w, stage_h = _flow(roots, FORM_GAP, STAGE_WIDTH / STAGE_HEIGHT)
    for root, (x, y) in zip(live, columns, strict=True):
        place(root, x, y)

    # The drawing is fitted to the stage, and if that would draw it under the
    # floor the STAGE grows instead, which is what every graph editor does at
    # its minimum zoom: the view is a window onto a drawing that may be larger
    # than it. One scale for the whole run and the whole picture, so nothing
    # resizes between turns and the two lanes' type stays in step.
    floor = MIN_SCALE if min_scale is None else min_scale
    fit = min(width / stage_w, height / stage_h)
    growth = _magnified({"blocks": fit}, min_scale, max_growth)
    # Never blown up past `MAX_ZOOM`, so a program of two short forms does not
    # fill the canvas with them; the graph lane caps a form the same way. The
    # cap can never sit under the floor, or asking for large type would ask for
    # a larger stage and then refuse to use it.
    scale = min(fit * growth, max(MAX_ZOOM, floor))
    stage = (0.0, 0.0, width * growth, height * growth)
    origin_x = (stage[2] - stage_w * scale) / 2
    origin_y = (stage[3] - stage_h * scale) / 2
    drawn = _resized(s, scale)

    staged: list[StagedFrame] = []
    for index, (turn, mapping) in enumerate(zip(turns, places, strict=True)):
        shown = sorted(turn, key=lambda item: _slot_order(item[0], first_seen))
        boxes: list[BlockBox] = []
        for cell, atom in shown:
            box = _build(atom, 0, (cell,), False, drawn, names[index], held[index])
            _at_scale(box, scale)
            _place(
                box,
                origin_x + spots[cell][0] * scale,
                origin_y + spots[cell][1] * scale,
            )
            boxes.append(box)
        # A box is drawn only in the turns something is inside it. A hyperpose
        # box therefore appears when the call fans and goes when it collects,
        # which is what the renderer fades in and out.
        here = {mapping[cell] for cell, _atom in turn if cell in mapping}
        shows = [
            key
            for key in sorted(rects)
            if key in here or any(inner.key in here for inner in known[key].walk())
        ]
        # Every box drawn round what it HOLDS this turn, innermost first so a
        # box that holds another holds it at the size it ended up rather than
        # at the room it was allocated. The whole run is laid out once, so most
        # turns use only part of the room, and a box drawn at its allocation is
        # mostly empty. In DESIGN units, because `_box` insets a region's
        # border by a fixed padding and `_scaled_box` scales the result.
        rooms = {key: rects[key] for key in shows}
        inside: dict[str, list[tuple[float, float, float, float]]] = {
            key: [] for key in shows
        }
        for cell, box in zip((cell for cell, _atom in shown), boxes, strict=True):
            key = mapping.get(cell)
            if key in inside:
                inside[key].append(
                    (
                        (box.x - origin_x) / scale,
                        (box.y - origin_y) / scale,
                        (box.x + box.w - origin_x) / scale,
                        (box.y + box.h - origin_y) / scale,
                    )
                )
        for key in sorted(
            shows,
            key=lambda name: (rooms[name][2] - rooms[name][0])
            * (rooms[name][3] - rooms[name][1]),
        ):
            rooms[key] = hugged(
                rooms[key],
                [
                    *inside[key],
                    *(
                        rooms[inner.key]
                        for inner in known[key].walk()
                        if inner.key != key and inner.key in rooms
                    ),
                ],
                REGION_PAD,
                REGION_LABEL,
            )
        drawn_regions = [
            _scaled_box(
                _box(key, rooms[key], known[key].label, known[key].style),
                scale,
                origin_x,
                origin_y,
            )
            for key in shows
        ]
        staged.append(
            StagedFrame(boxes, tuple(cell for cell, _atom in shown), drawn_regions)
        )
    return Staging(staged, stage, scale)


def _scaled_box(
    record: dict[str, object], scale: float, origin_x: float, origin_y: float
) -> dict[str, object]:
    """One region record, moved onto the stage the drawing is scaled to.

    The whole layout is solved in design units and scaled at the end, so a
    region's border has to be scaled with it. Handing `_box` a rect that was
    already scaled inset the border by a FIXED `REGION_PAD / 2` while the
    contents were inset by `REGION_PAD * scale`, so below scale 0.5 the border
    passed inside its own contents: 1172 forms over 5 corpus programs were
    drawn outside the box that held them [measured 2026-09-02,
    ai-tmp/stage_all.py].
    """
    return {
        **record,
        "x": origin_x + float(record["x"]) * scale,
        "y": origin_y + float(record["y"]) * scale,
        "width": float(record["width"]) * scale,
        "height": float(record["height"]) * scale,
    }


def _resized(s: BlockSettings, scale: float) -> BlockSettings:
    """The same settings at another size.

    Every length `_build` uses comes from `unit_width`, `unit_height` or a
    profile made of them, and `cutoff` counts characters rather than units, so
    scaling these five fields scales the whole box tree exactly and decides
    every stacking question the same way.
    """
    return replace(
        s,
        unit_width=s.unit_width * scale,
        unit_height=s.unit_height * scale,
        font_size=s.font_size * scale,
        radius=s.radius * scale,
        radius_adj=s.radius_adj * scale,
    )


def _at_scale(box: BlockBox, scale: float) -> None:
    """Record the scale a whole box tree was built at, depth as DATA."""
    pending = [box]
    while pending:
        current = pending.pop()
        current.scale = scale
        pending.extend(current.children)

def _fmt(value: float) -> str:
    rounded = round(value, 2)
    return str(int(rounded)) if rounded == int(rounded) else str(rounded)


def _rotate(x: float, y: float, degrees: float) -> tuple[float, float]:
    angle = math.radians(degrees)
    return x * math.cos(angle) - y * math.sin(angle), x * math.sin(
        angle
    ) + y * math.cos(angle)


def _path(points: list[tuple[float, float, float, float, float, float]]) -> str:
    if not points:
        return ""
    result = f"M {_fmt(points[0][2])} {_fmt(points[0][3])}"
    for index, previous in enumerate(points):
        current = points[(index + 1) % len(points)]
        vector_x = current[2] - previous[2]
        vector_y = current[3] - previous[3]
        first_x, first_y = _rotate(vector_x, vector_y, previous[5])
        second_x, second_y = _rotate(-vector_x, -vector_y, current[1])
        result += (
            f" C {_fmt(previous[2] + previous[4] * first_x)}"
            f" {_fmt(previous[3] + previous[4] * first_y)}"
            f" {_fmt(current[2] + current[0] * second_x)}"
            f" {_fmt(current[3] + current[0] * second_y)}"
            f" {_fmt(current[2])} {_fmt(current[3])}"
        )
    return result + " Z"


def rounded_rect_path(width: float, height: float, initial_radius: float) -> str:
    radius = (
        math.floor(width / 2) if width < 2 * initial_radius else round(initial_radius)
    )
    straight_x = max(0, width - 2 * radius)
    straight_y = max(0, height - 2 * radius)
    point = tuple[float, float, float, float, float, float]
    points: list[point] = [
        (_PULL, 0, 0, radius, _PULL, -45),
        (_PULL, 45, radius, 0, 0, 0),
        (0, 0, radius + straight_x, 0, _PULL, -45),
        (_PULL, 45, 2 * radius + straight_x, radius, 0, 0),
        (0, 0, 2 * radius + straight_x, radius + straight_y, _PULL, -45),
        (_PULL, 45, radius + straight_x, 2 * radius + straight_y, 0, 0),
        (0, 0, radius, 2 * radius + straight_y, _PULL, -45),
        (_PULL, 45, 0, radius + straight_y, _PULL, 0),
    ]
    return _path(points)


def _sign3(first: float, second: float, polarity: int) -> int:
    return polarity if first > second else 0 if first == second else -polarity


def _augment(
    polarity: int, initial: float, rows: list[ProfileRow]
) -> list[list[float]]:
    result: list[list[float]] = []
    previous = initial
    for row in rows:
        result.append([row.x, row.h, _sign3(row.x, previous, polarity), 0])
        previous = row.x
    following = initial
    for row in reversed(result):
        row[3] = _sign3(row[0], following, polarity)
        following = row[0]
    return result


def _four_points(
    polarity: int,
    row_number: int,
    offset: float,
    longer_previous: float,
    longer_next: float,
    initial_height: float,
    final_height: float,
    radius: float,
) -> list[tuple[float, float, float, float, float, float]]:
    y1 = 2 * row_number * radius + initial_height
    y2 = y1 + polarity * radius
    y3 = 2 * row_number * radius + polarity * radius + final_height
    y4 = 2 * row_number * radius + polarity * 2 * radius + final_height
    x1 = offset - polarity * longer_previous * radius
    x4 = offset - polarity * longer_next * radius
    return [
        (_PULL, 0, x1, y1, _PULL, longer_previous * -45),
        (_PULL, longer_previous * 45, offset, y2, _PULL, 0),
        (_PULL, 0, offset, y3, _PULL, longer_next * -45),
        (_PULL, longer_next * 45, x4, y4, _PULL, 0),
    ]


def rounded_backing_path(box: BlockBox, radius: float) -> str:
    right_rows = [ProfileRow(row.x, row.h - 2 * radius) for row in box.right_profile]
    left_rows = [ProfileRow(row.x, row.h - 2 * radius) for row in box.left_profile]
    points: list[tuple[float, float, float, float, float, float]] = []
    row_number = 0
    total_height = 0.0
    augmented = _augment(1, 0, right_rows)
    if box.header_exception and augmented:
        augmented[0][3] = abs(augmented[0][3])
    for width, height, previous, following in augmented:
        points.extend(
            _four_points(
                1,
                row_number,
                width,
                previous,
                following,
                total_height,
                total_height + height,
                radius,
            )
        )
        row_number += 1
        total_height += height
    for width, height, previous, following in _augment(
        -1, math.inf, list(reversed(left_rows))
    ):
        points.extend(
            _four_points(
                -1,
                row_number,
                width,
                previous,
                following,
                total_height,
                total_height - height,
                radius,
            )
        )
        row_number -= 1
        total_height -= height
    return _path(points)


def _path_key(path: tuple[int | str, ...]) -> str:
    return "[" + ",".join(_escaped(item) for item in path) + "]"


def _escaped(part: object) -> str:
    """One path component, safe to join with commas.

    The root component names a program slot, and a slot names a stored atom by
    its own text: `s1:(f a, b)` holds the separator the path is joined with.
    Replacing the comma with a semicolon, which is what this did, is not
    injective -- `(f a, b)` and `(f a; b)` become one key and therefore one
    block. Percent-encoding is, and it is the encoding every reader of these
    keys already knows.
    """
    return str(part).replace("%", "%25").replace(",", "%2C")


def _unescaped(part: str) -> str:
    """The inverse of `_escaped`."""
    return part.replace("%2C", ",").replace("%25", "%")


def box_marks(boxes: Sequence[BlockBox]) -> tuple[dict[str, str], list[str]]:
    """What this turn decided that a renderer building its own boxes cannot.

    Which block is which across a rewrite, and which slots keep a container,
    are both read from the whole run; a renderer holding one turn's terms can
    see neither. Only the DIFFERENCES travel: a block whose identity is its own
    path says nothing, which is every block of every turn that did not change
    shape.
    """
    names: dict[str, str] = {}
    contained: list[str] = []
    stack = list(boxes)
    while stack:
        box = stack.pop()
        key = _path_key(box.path)
        if box.identity and box.identity != key:
            names[key] = box.identity
        if box.contained:
            contained.append(key)
        stack.extend(box.children)
    return names, sorted(contained)


def boxes_to_primitives(
    boxes: list[BlockBox], s: BlockSettings = SITE_SETTINGS
) -> list[Primitive]:
    """Every block flattened into what a renderer draws, depth as DATA.

    Pre-order over an explicit stack, which is what `_build`, `_place` and
    `_at_scale` in this file already do and for the same reason: a term is as
    deep as a program makes it. Recursing per level raised `RecursionError`
    between depth 500 and depth 1,000 and lost the whole drawing
    [measured 2026-09-05, ai-tmp/port/blocks_depth.py].
    """
    primitives: list[Primitive] = []

    def draw(box: BlockBox) -> None:
        # WHERE it sits names the primitive, because hit-testing, selection and
        # the substitution lane all read a structural path back out of that
        # name. WHO it is rides alongside on `identity`, for the transition,
        # which has to find the same block in the turn before even when a
        # rewrite renumbered its path.
        where = _path_key(box.path)
        key = where
        identity = box.identity or where
        radius = s.radius * box.scale
        font = s.font_size * box.scale
        if box.kind == "expr":
            path = (
                rounded_rect_path(box.w, box.h, radius)
                if box.orient == "h"
                else rounded_backing_path(box, radius)
            )
            primitives.append(
                Primitive(
                    "path",
                    f"b:{key}",
                    path=path,
                    tx=box.x,
                    ty=box.y,
                    fill=box.fill,
                    stroke=box.outline,
                    data_path=where,
                    identity=identity,
                )
            )
            if not box.children:
                primitives.append(
                    Primitive(
                        "text",
                        f"t:{key}",
                        x=box.x + box.w / 2,
                        y=box.y + box.h / 2,
                        text="()",
                        fill=s.identifier_color,
                        size=font,
                        identity=identity,
                    )
                )
            return
        if box.kind == "hole":
            height = font + 6 * box.scale
            y = box.y + (box.h - height) / 2
            primitives.append(
                Primitive(
                    "path",
                    f"b:{key}",
                    path=rounded_rect_path(box.w, height, height / 2),
                    tx=box.x,
                    ty=y,
                    fill=s.hole_fill,
                    stroke="none",
                    data_path=where,
                    identity=identity,
                )
            )
            primitives.append(
                Primitive(
                    "text",
                    f"t:{key}",
                    x=box.x + box.w / 2,
                    y=box.y + box.h / 2,
                    text=box.text,
                    fill=s.hole_text,
                    size=font,
                    weight=True,
                    identity=identity,
                )
            )
            return
        if box.contained:
            # The container the term that stood here had, kept so the slot
            # does not lose its outline the moment it holds a value. Drawn
            # before the hit rect and the glyph, so it backs them.
            primitives.append(
                Primitive(
                    "path",
                    f"b:{key}",
                    path=rounded_rect_path(box.w, box.h, radius),
                    tx=box.x,
                    ty=box.y,
                    fill=box.fill,
                    stroke=box.outline,
                    data_path=where,
                    identity=identity,
                )
            )
        primitives.append(
            Primitive(
                "hit", f"r:{key}", x=box.x, y=box.y, w=box.w, h=box.h, data_path=where,
                identity=identity
            )
        )
        primitives.append(
            Primitive(
                "text",
                f"t:{key}",
                x=box.x + box.w / 2,
                y=box.y + box.h / 2,
                text=box.text,
                fill=box.color,
                size=font,
                identity=identity,
            )
        )

    pending = list(reversed(boxes))
    while pending:
        box = pending.pop()
        draw(box)
        if box.kind == "expr":
            pending.extend(reversed(box.children))
    return primitives


def bounds(
    boxes: list[BlockBox], s: BlockSettings = SITE_SETTINGS
) -> tuple[float, float, float, float]:
    if not boxes:
        return 0, 0, 1, 1
    minimum_x = min(box.x for box in boxes)
    minimum_y = min(box.y for box in boxes)
    maximum_x = max(box.x + box.w for box in boxes)
    maximum_y = max(box.y + box.h for box in boxes)
    padding = s.unit_height
    return (
        minimum_x - padding,
        minimum_y - padding,
        maximum_x - minimum_x + 2 * padding,
        maximum_y - minimum_y + 2 * padding,
    )


def union(
    first: tuple[float, float, float, float], second: tuple[float, float, float, float]
) -> tuple[float, float, float, float]:
    x = min(first[0], second[0])
    y = min(first[1], second[1])
    return (
        x,
        y,
        max(first[0] + first[2], second[0] + second[2]) - x,
        max(first[1] + first[3], second[1] + second[3]) - y,
    )


def _primitive_svg(primitives: list[Primitive]) -> str:
    output: list[str] = []
    for primitive in primitives:
        if primitive.kind == "path":
            data = (
                f' data-path="{html.escape(primitive.data_path, quote=True)}"'
                if primitive.data_path
                else ""
            )
            output.append(
                f'<path class="blk-block" d="{primitive.path}" transform="translate({_fmt(primitive.tx)} {_fmt(primitive.ty)})" fill="{primitive.fill}" stroke="{primitive.stroke}" stroke-width="{_fmt(primitive.stroke_width)}" opacity="{_fmt(primitive.opacity)}"{data}/>'
            )
        elif primitive.kind == "text":
            weight = ' font-weight="600"' if primitive.weight else ""
            output.append(
                f'<text class="{"blk-hole-text" if primitive.weight else "blk-glyph"}" x="{_fmt(primitive.x)}" y="{_fmt(primitive.y)}" font-size="{_fmt(primitive.size)}" fill="{primitive.fill}" opacity="{_fmt(primitive.opacity)}" text-anchor="middle" dominant-baseline="central" font-family="{FONT}"{weight}>{html.escape(primitive.text)}</text>'
            )
    return "".join(output)


def frame_svg(
    primitives: list[Primitive],
    viewbox: tuple[float, float, float, float],
    width: int,
    height: int,
    background: str,
    *,
    underlay: str = "",
    overlay: str = "",
    furniture: str = "",
    camera: tuple[float, float, float] | None = None,
) -> str:
    """One frame, optionally seen through a camera.

    ``camera`` is `(scale, panX, panY)` and frames the boxes, their containers
    and the transfer tokens together, because those are the drawing. Anything
    passed as ``furniture`` is drawn OUTSIDE it and holds still, the way a
    status bar does; the answer belt is the only thing that is.
    """
    x, y, view_width, view_height = viewbox
    scene = f"{underlay}{_primitive_svg(primitives)}{overlay}"
    if camera is not None:
        scale, pan_x, pan_y = camera
        scene = (
            f'<g transform="translate({_fmt(pan_x)} {_fmt(pan_y)}) '
            f'scale({_fmt(scale)})">{scene}</g>'
        )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="{_fmt(x)} {_fmt(y)} {_fmt(view_width)} {_fmt(view_height)}">'
        f'<rect x="{_fmt(x)}" y="{_fmt(y)}" width="{_fmt(view_width)}" height="{_fmt(view_height)}" fill="{background}"/>'
        f"{scene}{furniture}</svg>"
    )


def block_svg(atoms: list[Atom], *, palette: str = "site") -> str:
    chosen = settings(palette)
    boxes = place_program(atoms, chosen)
    viewbox = bounds(boxes, chosen)
    width = max(1, round(viewbox[2]))
    height = max(1, round(viewbox[3]))
    return frame_svg(
        boxes_to_primitives(boxes, chosen), viewbox, width, height, chosen.canvas
    )


def _lerp(first: float, second: float, amount: float) -> float:
    return first + (second - first) * amount


def _structural_path(key: str) -> tuple[int | str, ...] | None:
    """The path a block key names, component by component.

    Components are kept as WRITTEN. The root one names a program slot rather
    than a position in a list, so it is not a number, and the path is only ever
    compared and re-joined rather than counted.
    """
    if len(key) < 4 or key[0] not in "btr" or not key[1:].startswith(":["):
        return None
    end = key.find("]", 3)
    if end < 0:
        return None
    body = key[3:end]
    return tuple(_unescaped(part) for part in body.split(",") if part)


def _numbers(path: str) -> list[str]:
    """Every number in a path string, in the order it is written."""
    return _PATH_NUMBER.findall(path)


def _lerp_path(first: str, second: str, amount: float) -> str:
    """Blend two paths that share their command structure.

    Number by number, in written order, which is what makes this work at all:
    two block backings with the same number of coordinates describe the same
    sequence of curves at different sizes, so the numbers correspond one to
    one. Paths that do not correspond are cross-faded instead of being
    resampled into each other.
    [source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/animate.ts `lerpD`]
    """
    before = _numbers(first)
    after = _numbers(second)
    if len(before) != len(after):
        return second
    blended = iter(
        _fmt(_lerp(float(one), float(other), amount))
        for one, other in zip(before, after, strict=True)
    )
    return _PATH_NUMBER.sub(lambda _match: next(blended), second)


def _morphable(old: Primitive, new: Primitive) -> bool:
    """Whether these two can flow into each other, or have to cross over."""
    if old.kind != new.kind:
        return False
    if old.kind == "path":
        return len(_numbers(old.path)) == len(_numbers(new.path))
    if old.kind == "text":
        return old.text == new.text
    return True


#: How much of a step a block that is LEAVING gets, matching the graph lane's
#: `frames._DEPARTURE`. A block going away used to fade across the whole
#: transition, so a container being removed was still half there while what
#: replaced it was arriving underneath [reported 2026-09-04].
DEPARTURE = 0.45


def leaving(amount: float) -> float:
    """How present a block that is going still is, at this point in the step."""
    return max(0.0, 1 - amount / DEPARTURE)


def _named(primitive: Primitive) -> str:
    """What a transition pairs a primitive ON: who it is, not where it sits.

    A path is a position, and removing a wrapper renumbers everything under it,
    so pairing on the key cross-faded a subtree that a rewrite had not touched.
    """
    return f"{primitive.kind}:{primitive.identity or primitive.key}"


def _faded(primitive: Primitive, opacity: float) -> Primitive:
    return (
        primitive
        if primitive.kind == "hit"
        else Primitive(**{**primitive.__dict__, "opacity": opacity})
    )


def _morphed(old: Primitive, new: Primitive, amount: float) -> Primitive:
    """One primitive on its way to another."""
    if new.kind == "path":
        return Primitive(
            **{
                **new.__dict__,
                "path": _lerp_path(old.path, new.path, amount),
                "tx": _lerp(old.tx, new.tx, amount),
                "ty": _lerp(old.ty, new.ty, amount),
                "opacity": _lerp(old.opacity, new.opacity, amount),
            }
        )
    if new.kind == "text":
        # Straight into place. A glyph in a nested box reads best moving
        # directly to its slot; an arc bows a short horizontal move sideways
        # and looks like a hop rather than settling in.
        return Primitive(
            **{
                **new.__dict__,
                "x": _lerp(old.x, new.x, amount),
                "y": _lerp(old.y, new.y, amount),
                "size": _lerp(old.size, new.size, amount),
                "opacity": _lerp(old.opacity, new.opacity, amount),
            }
        )
    return new


def interpolate(
    previous: list[Primitive],
    following: list[Primitive],
    amount: float,
) -> list[Primitive]:
    """The frame between two block drawings, at an already-eased `amount`.

    Four rules, and no more, ported from the renderer this view comes from:

    *   A primitive in both frames MORPHS. Its backing blends coordinate by
        coordinate and its glyph slides straight to its new slot.
    *   A glyph that persists but MOVED -- its path, and so its key, changed --
        glides from where it was, the way a matching part of an equation
        travels to its new position. Matched only when the text is unique on
        both sides, so there is no question which went where.
    *   A primitive in only one frame fades, in over `amount` or out over what
        is left of it.
    *   A pair that cannot flow into each other CROSSES OVER: the new one fades
        in while the old one fades out over the same span.

    [source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/animate.ts `interpolate`]
    """
    previous_by_key = {_named(primitive): primitive for primitive in previous}
    following_keys = {_named(primitive) for primitive in following}

    exiting: dict[str, list[Primitive]] = {}
    entering: dict[str, list[Primitive]] = {}
    for primitive in previous:
        if (
            primitive.kind == "text"
            and not primitive.weight
            and _named(primitive) not in following_keys
        ):
            exiting.setdefault(primitive.text, []).append(primitive)
    for primitive in following:
        if (
            primitive.kind == "text"
            and not primitive.weight
            and _named(primitive) not in previous_by_key
        ):
            entering.setdefault(primitive.text, []).append(primitive)
    glides: dict[str, Primitive] = {}
    glided: set[str] = set()
    for text, arrivals in entering.items():
        departures = exiting.get(text)
        if len(arrivals) == 1 and departures is not None and len(departures) == 1:
            glides[_named(arrivals[0])] = departures[0]
            glided.add(_named(departures[0]))

    output: list[Primitive] = []
    # Which of them are on their way out, which decides what covers what.
    going: set[int] = set()

    def leave(primitive: Primitive) -> None:
        going.add(len(output))
        output.append(primitive)

    for new in following:
        if new.kind == "hit":
            continue
        old = previous_by_key.get(_named(new)) or glides.get(_named(new))
        if old is None:
            output.append(_faded(new, amount))
        elif _morphable(old, new):
            output.append(_morphed(old, new, amount))
        else:
            output.append(_faded(new, amount))
            leave(
                _faded(
                    Primitive(**{**old.__dict__, "key": f"{old.key}:x"}),
                    leaving(amount),
                )
            )
    for old in previous:
        if old.kind == "hit":
            continue
        if _named(old) not in following_keys and _named(old) not in glided:
            leave(_faded(old, leaving(amount)))
    # A drawing is a stack of NESTED boxes, and the deeper a box is the later it
    # is painted, because a container's fill covers everything inside it. A
    # block that is leaving was appended after all of them, so a container being
    # removed was painted over the body that had arrived inside it: on the first
    # drawing of the step it is still at 0.99 and hides it completely [reported
    # 2026-09-06, `!(fact 3)` drawing 34]. This is the same defect the graph
    # lane fixed when it put the call that is reducing on top.
    #
    # By DEPTH first rather than by whether a block is going: every departing
    # block first instead would bury a leaving CHILD under its own parent's
    # fill, and it would vanish rather than fade. At one depth, what is leaving
    # goes underneath.
    # A key's components are its cell and then its path inside that cell, so
    # the number of them is the nesting depth and one, and comparing counts
    # compares nesting.
    def stacked(pair: tuple[int, Primitive]) -> tuple[int, int, int]:
        index, primitive = pair
        return (
            len(_structural_path(primitive.key) or ()),
            0 if index in going else 1,
            index,
        )

    return [primitive for _, primitive in sorted(enumerate(output), key=stacked)]
