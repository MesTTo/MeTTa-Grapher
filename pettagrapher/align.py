"""Purpose: align two terms drawn as trees, so a node keeps one identity across
a rewrite in every lane that draws it.
Assumes: a ``Tree`` states each node's mark and its children in argument order,
read from what a frame says rather than from the spelling of a key.
Guarantees: ``pair`` maps each key of the AFTER subtree onto the BEFORE node it
came from, or records it as produced at the position the redex stood; a
surviving subtree carries every one of its keys over one for one; and depth is
carried as data, so a term as deep as a program makes it is aligned without
Python recursion except across a head rewrite.
Fails when: two trees share no root, in which case nothing is paired and every
node of the second is new.
[source: pettagrapher/anim.py `_rekey`, the graph lane this was lifted out of; commit=70e35571bd50b0e204fbafc9e398ce9e908ef661]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=512901b98486a71ca701087f09d487e7dc479746]
"""

from __future__ import annotations

#: One frame read as a tree: what each node is, its children in order, and
#: the nodes with no parent. Every one of these comes from what the frame
#: STATES rather than from the shape of its keys, because a key is an
#: identity that outlives a rewrite: once a lifted subtree keeps the keys it
#: had, `h0.1.1` can be the child of `h0` and reading the dots says otherwise.
Tree = tuple[dict[str, tuple[str, str]], dict[str, list[str]], list[str]]


def descendants(tree: Tree, key: str) -> list[str]:
    """One subtree's keys, the root first, in child order."""
    _marks, children, _roots = tree
    collected = [key]
    index = 0
    while index < len(collected):
        collected.extend(children.get(collected[index], ()))
        index += 1
    return collected


def numbering(*trees: Tree) -> list[dict[str, int]]:
    """Give every DISTINCT subtree across these trees one number.

    Two subtrees are the same subtree exactly when they get the same number, so
    comparing them costs an integer test rather than a walk. The table is keyed
    by the structure itself -- a node's mark and the numbers of its children --
    so this is exact and not a digest: nothing collides, because nothing is
    hashed down to a fixed width.

    This is hash-consing, the sharing a term-rewriting system does to make
    equal terms identical [source: Filliatre and Conchon, "Type-Safe Modular
    Hash-Consing", 2006], and it is here because the search this file does for
    a contracted subtree asks whether the term that replaced a redex equals any
    of the redex's descendants. Building each of those subtrees as a value cost
    a walk apiece, so one alignment grew quadratically: a 200-node chain took
    8 milliseconds and a 1,600-node one took 460 [measured 2026-09-04]. Numbered
    once, bottom up, the whole numbering is one pass and every comparison after
    it is constant.

    Depth as DATA, because a term is as deep as a program makes it and a peano
    example builds 2,500 nested `S`.
    """
    table: dict[tuple, int] = {}
    numbers: list[dict[str, int]] = []
    for marks, children, roots in trees:
        into: dict[str, int] = {}
        for root in roots:
            stack: list[tuple[str, bool]] = [(root, False)]
            while stack:
                key, expanded = stack.pop()
                if not expanded:
                    if key in into:
                        continue
                    kids = children.get(key, ())
                    if kids:
                        stack.append((key, True))
                        stack.extend((child, False) for child in reversed(kids))
                        continue
                signature = (
                    marks[key],
                    tuple(into[child] for child in children.get(key, ())),
                )
                into[key] = table.setdefault(signature, len(table))
        numbers.append(into)
    return numbers


def pair(
    before: Tree,
    after: Tree,
    before_key: str,
    after_key: str,
    found: dict[str, str],
    emerged: dict[str, str],
    numbers: list[dict[str, int]] | None = None,
) -> None:
    """Map each key of the AFTER subtree onto the BEFORE node it came from.

    Three cases, and they are the three things a reduction step does to a
    subtree. It leaves it alone, so the two are the same value and map across
    one for one. It rewrites it in place, so the head and arity survive and
    the children are paired off. Or it CONTRACTS it to one of its own
    descendants, which is what `(if True X 1)` -> `X` does, and then the
    descendant that survived is the one the whole after-subtree came from.
    Anything else is a subtree with no predecessor.
    """
    before_marks, before_children, _before_roots = before
    after_marks, after_children, _after_roots = after
    # Numbered once for the whole pair of trees, then carried down: a caller
    # aligning many roots against many roots should hand the same numbering to
    # every one of them rather than pay for it again.
    if numbers is None:
        numbers = numbering(before, after)
    was, now = numbers
    if was[before_key] == now[after_key]:
        transplant(before, after, before_key, after_key, found)
        return
    kids_before = before_children.get(before_key, [])
    kids_after = after_children.get(after_key, [])
    if not kids_before and not kids_after:
        # A HOLE FILLED is the same node with new content. The `$a` in
        # (fact $a) and the 3 that lands in it are one node, which is what
        # makes the value arrive in the slot that was waiting rather than
        # replace it, and it is why this is decided before the contraction
        # search: a leaf did not contract to anything, it took a value.
        found[after_key] = before_key
        return
    # A CONTRACTION is looked for BEFORE a head rewrite, because an exact
    # match with a descendant is the stronger evidence: it says this whole
    # subtree stood here a moment ago, where same-role-and-arity only says
    # two nodes look alike. `(if False (+ nevercalled 42) (if (== 2 0) X
    # finish))` selecting its else arm is both -- the two `if`s share a role
    # and an arity -- and reading it as a head rewrite paired `False` with
    # `==`, the `+` subtree with `f2` and the whole surviving `if` with
    # `finish`, so the discarded arm flew across the picture onto the arm that
    # survived and the edges between them stretched over everything in the way
    # [reported 2026-09-03, ch05/06-specializecyclic.metta].
    wanted = now[after_key]
    inside = descendants(before, before_key)
    contracted = next(
        (candidate for candidate in inside[1:] if was[candidate] == wanted),
        None,
    )
    if contracted is not None:
        transplant(before, after, contracted, after_key, found)
        # What a contraction throws away is everything between the redex and
        # the part of it that survived: `if`, its condition and its unused arm.
        # They fade where they stand while the part that survived splits off
        # and moves, which is the child coming OUT of the parent rather than
        # the parent eating it.
        return
    same_role = before_marks[before_key][1] == after_marks[after_key][1]
    if kids_before and same_role and len(kids_before) == len(kids_after):
        # SAME ROLE AND SAME ARITY is the same node with its head rewritten,
        # so the arguments underneath it are paired rather than thrown away:
        # (f a b) -> (g a b) changes one glyph and keeps `a` and `b`. Only the
        # head's text may differ here; a change of role is a change of what
        # the node IS and falls through to the search below.
        found[after_key] = before_key
        for before_child, after_child in zip(kids_before, kids_after):
            pair(
                before, after, before_child, after_child, found, emerged, numbers
            )
        return
    # Nothing of this subtree survived. This is the whole of a rewrite span
    # at one place: what stood here is L \\ K and goes, what stands here now is
    # R \\ K and arrives, and the two are glued at this position. So the redex
    # collapses into the term that replaced it AND that term is produced from
    # where the redex was, rather than fading up already in place.
    emerged.update({key: before_key for key in descendants(after, after_key)})


def transplant(
    before: Tree,
    after: Tree,
    before_key: str,
    after_key: str,
    found: dict[str, str],
) -> None:
    """Carry a whole surviving subtree's keys over, one node for one node.

    Depth as DATA, for the reason `_shape` is: the tree is as deep as the term.
    """
    _before_marks, before_children, _br = before
    _after_marks, after_children, _ar = after
    pending = [(before_key, after_key)]
    while pending:
        before_at, after_at = pending.pop()
        found[after_at] = before_at
        pending.extend(
            zip(
                before_children.get(before_at, ()),
                after_children.get(after_at, ()),
            )
        )
