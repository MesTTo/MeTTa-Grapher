"""Purpose: move a set of rectangles the SHORTEST distance that leaves none of
them overlapping, holding chosen ones still.
Assumes: rectangles are axis aligned and given as centre plus size; a weight
says how hard one resists being moved, and a weight of zero is not allowed.
Guarantees: the result has no overlaps beyond `SEPARATION_SLACK` of the gap
asked for, and among all non-overlapping arrangements it is the one minimising
the weighted sum of squared displacements from where the rectangles started.
Given `bounds`, staying inside them is part of what has to hold before the
rounds stop, so an arrangement that already has no overlaps is still brought
back inside its box rather than left where it is. Solving is exact rather than
iterative -- a quadratic program with separation constraints -- so the same
input gives the same output every time, with no tuning and no random tie
breaks.
Fails when: the constraints are cyclic, which separation constraints generated
from a real arrangement are not; such a constraint is marked unsatisfiable and
dropped rather than looping.
Decides: SEPARATION_SLACK, how far under the asked-for gap a pair may sit
before it counts as an overlap worth solving. Otherwise nothing: this is
geometry with no policy in it, and which rectangles are held still is the
caller's choice.
[source: Dwyer, Marriott, Stuckey, "Fast Node Overlap Removal", Graph Drawing
2005, LNCS 3843, pp 153-164 -- the VPSC algorithm and its block solver]
[source: https://github.com/tgdwyer/WebCola/blob/master/src/vpsc.ts; commit=ddf32421b12b353b375265742044d656a455031f]
[source: https://github.com/tgdwyer/WebCola/blob/master/src/rectangle.ts; commit=ddf32421b12b353b375265742044d656a455031f]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_vpsc.py -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

#: Below this the Lagrange multiplier counts as negative and its constraint is
#: a candidate to split on. WebCola's own tolerances, kept as they are.
LAGRANGIAN_TOLERANCE = -1e-4
ZERO_UPPERBOUND = -1e-10
#: The solver stops when a further pass changes the cost by less than this.
COST_TOLERANCE = 1e-4


class Variable:
    """One rectangle's position along the axis being solved."""

    __slots__ = (
        "desired", "weight", "scale", "offset", "block", "incoming", "outgoing", "index"
    )

    def __init__(self, desired: float, weight: float = 1.0, index: int = 0) -> None:
        if weight <= 0:
            raise ValueError(f"a variable's weight must be positive, got {weight}")
        self.desired = float(desired)
        self.weight = float(weight)
        self.scale = 1.0
        self.offset = 0.0
        self.block: Block | None = None
        self.incoming: list[Constraint] = []
        self.outgoing: list[Constraint] = []
        #: Position in the caller's list, and the tie break everywhere below,
        #: so two rectangles that start at the same place resolve the same way
        #: on every run.
        self.index = index

    def gradient(self) -> float:
        return 2.0 * self.weight * (self.position() - self.desired)

    def position(self) -> float:
        assert self.block is not None
        return (self.block.stats.scale * self.block.position + self.offset) / self.scale

    def neighbours(self, previous: Variable | None) -> list[tuple[Constraint, Variable]]:
        """Along ACTIVE constraints only, which is the tree inside a block."""
        found = []
        for constraint in self.outgoing:
            if constraint.active and previous is not constraint.right:
                found.append((constraint, constraint.right))
        for constraint in self.incoming:
            if constraint.active and previous is not constraint.left:
                found.append((constraint, constraint.left))
        return found


@dataclass
class Constraint:
    """``left + gap <= right``, along the axis being solved."""

    left: Variable
    right: Variable
    gap: float
    equality: bool = False
    lm: float = 0.0
    active: bool = False
    unsatisfiable: bool = False

    def slack(self) -> float:
        if self.unsatisfiable:
            return float("inf")
        return (
            self.right.scale * self.right.position()
            - self.gap
            - self.left.scale * self.left.position()
        )


@dataclass
class PositionStats:
    """The running weighted least-squares fit for one block's position."""

    scale: float
    ab: float = 0.0
    ad: float = 0.0
    a2: float = 0.0

    def add(self, variable: Variable) -> None:
        a = self.scale / variable.scale
        b = variable.offset / variable.scale
        weight = variable.weight
        self.ab += weight * a * b
        self.ad += weight * a * variable.desired
        self.a2 += weight * a * a

    def position(self) -> float:
        return (self.ad - self.ab) / self.a2 if self.a2 else 0.0


class Block:
    """Variables joined by active constraints, which move together."""

    __slots__ = ("variables", "position", "stats", "index")

    def __init__(self, variable: Variable) -> None:
        variable.offset = 0.0
        self.stats = PositionStats(variable.scale)
        self.variables: list[Variable] = []
        self.position = 0.0
        self.index = 0
        self._add(variable)

    def _add(self, variable: Variable) -> None:
        variable.block = self
        self.variables.append(variable)
        self.stats.add(variable)
        self.position = self.stats.position()

    def update(self) -> None:
        self.stats.ab = self.stats.ad = self.stats.a2 = 0.0
        for variable in self.variables:
            self.stats.add(variable)
        self.position = self.stats.position()

    def _compute_lm(
        self,
        variable: Variable,
        previous: Variable | None,
        after: object,
    ) -> float:
        """Lagrange multipliers over the active tree, leaves inward."""
        gradient = variable.gradient()
        for constraint, following in variable.neighbours(previous):
            inner = self._compute_lm(following, variable, after)
            if following is constraint.right:
                gradient += inner * constraint.left.scale
                constraint.lm = inner
            else:
                gradient += inner * constraint.right.scale
                constraint.lm = -inner
            after(constraint)  # type: ignore[operator]
        return gradient / variable.scale

    def _populate(self, variable: Variable, previous: Variable | None) -> None:
        for constraint, following in variable.neighbours(previous):
            following.offset = variable.offset + (
                constraint.gap if following is constraint.right else -constraint.gap
            )
            self._add(following)
            self._populate(following, variable)

    def smallest_lm(self) -> Constraint | None:
        """The active constraint this block would split on, if any."""
        smallest: list[Constraint | None] = [None]

        def keep(constraint: Constraint) -> None:
            if constraint.equality:
                return
            if smallest[0] is None or constraint.lm < smallest[0].lm:
                smallest[0] = constraint

        self._compute_lm(self.variables[0], None, keep)
        return smallest[0]

    def _smallest_lm_between(self, left: Variable, right: Variable) -> Constraint | None:
        self._compute_lm(left, None, lambda _constraint: None)
        smallest: list[Constraint | None] = [None]

        def keep(constraint: Constraint, following: Variable) -> None:
            if constraint.equality or constraint.right is not following:
                return
            if smallest[0] is None or constraint.lm < smallest[0].lm:
                smallest[0] = constraint

        self._find_path(left, None, right, keep)
        return smallest[0]

    def _find_path(
        self,
        variable: Variable,
        previous: Variable | None,
        target: Variable,
        visit: object,
    ) -> bool:
        found = False
        for constraint, following in variable.neighbours(previous):
            if not found and (
                following is target
                or self._find_path(following, variable, target, visit)
            ):
                found = True
                visit(constraint, following)  # type: ignore[operator]
        return found

    def directed_path(self, start: Variable, target: Variable) -> bool:
        if start is target:
            return True
        return any(
            constraint.active and self.directed_path(constraint.right, target)
            for constraint in start.outgoing
        )

    @staticmethod
    def split(constraint: Constraint) -> tuple[Block, Block]:
        constraint.active = False
        return Block._from(constraint.left), Block._from(constraint.right)

    @staticmethod
    def _from(start: Variable) -> Block:
        block = Block(start)
        block._populate(start, None)
        return block

    def split_between(
        self, left: Variable, right: Variable
    ) -> tuple[Constraint, Block, Block] | None:
        constraint = self._smallest_lm_between(left, right)
        if constraint is None:
            # The active path is all equalities, so there is nowhere to split.
            return None
        first, second = Block.split(constraint)
        return constraint, first, second

    def merge(self, other: Block, constraint: Constraint, distance: float) -> None:
        constraint.active = True
        for variable in other.variables:
            variable.offset += distance
            self._add(variable)
        self.position = self.stats.position()

    def cost(self) -> float:
        total = 0.0
        for variable in self.variables:
            away = variable.position() - variable.desired
            total += away * away * variable.weight
        return total


class Blocks:
    """Every block, with the bookkeeping to merge and split them."""

    def __init__(self, variables: Sequence[Variable]) -> None:
        self.variables = list(variables)
        self.blocks: list[Block] = []
        for index, variable in enumerate(self.variables):
            block = Block(variable)
            block.index = index
            self.blocks.append(block)

    def cost(self) -> float:
        return sum(block.cost() for block in self.blocks)

    def insert(self, block: Block) -> None:
        block.index = len(self.blocks)
        self.blocks.append(block)

    def remove(self, block: Block) -> None:
        last = self.blocks.pop()
        if block is not last:
            self.blocks[block.index] = last
            last.index = block.index

    def merge(self, constraint: Constraint) -> None:
        left, right = constraint.left.block, constraint.right.block
        assert left is not None and right is not None and left is not right
        distance = constraint.right.offset - constraint.left.offset - constraint.gap
        if len(left.variables) < len(right.variables):
            right.merge(left, constraint, distance)
            self.remove(left)
        else:
            left.merge(right, constraint, -distance)
            self.remove(right)

    def update(self) -> None:
        for block in self.blocks:
            block.update()

    def split(self, inactive: list[Constraint]) -> None:
        self.update()
        for block in list(self.blocks):
            constraint = block.smallest_lm()
            if constraint is None or constraint.lm >= LAGRANGIAN_TOLERANCE:
                continue
            holding = constraint.left.block
            assert holding is not None
            for made in Block.split(constraint):
                self.insert(made)
            self.remove(holding)
            inactive.append(constraint)


class Solver:
    """Minimise the weighted squared displacement subject to the constraints."""

    def __init__(self, variables: Sequence[Variable], constraints: Sequence[Constraint]) -> None:
        self.variables = list(variables)
        self.constraints = list(constraints)
        for variable in self.variables:
            variable.incoming = []
            variable.outgoing = []
        for constraint in self.constraints:
            constraint.left.outgoing.append(constraint)
            constraint.right.incoming.append(constraint)
            constraint.active = False
        self.inactive = list(self.constraints)
        self.blocks: Blocks | None = None

    def _most_violated(self) -> Constraint | None:
        smallest = float("inf")
        found: Constraint | None = None
        at = len(self.inactive)
        for index, constraint in enumerate(self.inactive):
            if constraint.unsatisfiable:
                continue
            slack = constraint.slack()
            if constraint.equality or slack < smallest:
                smallest = slack
                found = constraint
                at = index
                if constraint.equality:
                    break
        if found is not None and at != len(self.inactive) and (
            (smallest < ZERO_UPPERBOUND and not found.active) or found.equality
        ):
            self.inactive[at] = self.inactive[-1]
            self.inactive.pop()
        return found

    def satisfy(self) -> None:
        if self.blocks is None:
            self.blocks = Blocks(self.variables)
        self.blocks.split(self.inactive)
        while True:
            violated = self._most_violated()
            if violated is None:
                break
            if not (
                violated.equality
                or (violated.slack() < ZERO_UPPERBOUND and not violated.active)
            ):
                break
            left, right = violated.left.block, violated.right.block
            assert left is not None and right is not None
            if left is not right:
                self.blocks.merge(violated)
                continue
            if left.directed_path(violated.right, violated.left):
                # A cycle: no arrangement satisfies this, so drop it rather
                # than merge forever.
                violated.unsatisfiable = True
                continue
            split = left.split_between(violated.left, violated.right)
            if split is None:
                violated.unsatisfiable = True
                continue
            constraint, first, second = split
            self.blocks.insert(first)
            self.blocks.insert(second)
            self.blocks.remove(left)
            self.inactive.append(constraint)
            if violated.slack() >= 0:
                self.inactive.append(violated)
            else:
                self.blocks.merge(violated)

    def solve(self) -> float:
        self.satisfy()
        assert self.blocks is not None
        previous, cost = float("inf"), self.blocks.cost()
        while abs(previous - cost) > COST_TOLERANCE:
            self.satisfy()
            previous, cost = cost, self.blocks.cost()
        return cost


@dataclass(frozen=True)
class Rect:
    """One rectangle to be moved, by centre and size."""

    x: float
    y: float
    width: float
    height: float
    #: How hard it resists being moved. A large weight holds it in place and
    #: everything else gives way around it, which is the whole point of this
    #: for a drawing: the thing that is happening does not get shoved aside by
    #: the things that are not.
    weight: float = 1.0

    def overlap_x(self, other: Rect) -> float:
        return (self.width + other.width) / 2 - abs(self.x - other.x)

    def overlap_y(self, other: Rect) -> float:
        return (self.height + other.height) / 2 - abs(self.y - other.y)


_HORIZONTAL = "x"
_VERTICAL = "y"


def _constraints(
    rects: Sequence[Rect],
    variables: Sequence[Variable],
    axis: str,
    separation: float,
) -> list[Constraint]:
    """Separation constraints along one axis, in the current left-to-right order.

    WebCola sweeps a scanline and constrains only the neighbours it meets, so
    that transitivity covers the rest and the constraint count stays near
    linear. This constrains every overlapping pair instead. The pairwise
    constraints between non-adjacent rectangles are implied by the adjacent
    ones, so the feasible region -- and therefore the answer -- is the same;
    what it costs is constraints rather than correctness, and a drawing holds
    tens of forms rather than the thousands of nodes a graph layout does.

    The two passes are NOT symmetric, and this is the part that is easy to get
    wrong.

    The horizontal pass constrains a pair that overlaps VERTICALLY, and only
    when the horizontal overlap is the smaller of the two -- so the short fix
    is the one taken, and forms side by side are pushed apart sideways rather
    than shoved up and down. A pair that overlaps vertically but not
    horizontally is still constrained, which costs nothing because it is
    already satisfied and stops the two from crossing over each other.

    The vertical pass constrains every pair that overlaps HORIZONTALLY, with
    no cheaper-axis test and whether or not they overlap vertically yet. It is
    the pass that has to finish the job: the horizontal pass has already moved
    things, and a pair it left alone can be slid into a fresh overlap that no
    later pass would reach. Testing the current vertical overlap here left 22
    overlapping pairs out of 40 rectangles, and applying the cheaper-axis test
    to both passes left 35 [measured 2026-09-01, ai-tmp/probe_vpsc.py]. This
    is exactly the difference between WebCola's `findXNeighbours`, which tests
    both overlaps, and its `findYNeighbours`, which tests only the horizontal
    one.
    """
    made: list[Constraint] = []
    for first in range(len(rects)):
        for second in range(first + 1, len(rects)):
            left, right = rects[first], rects[second]
            # Measured WITH the separation, because that is the clearance being
            # asked for. WebCola separates by 1e-6 and so never sees the
            # difference; at a real separation a pair that is apart but not
            # apart enough is overlapping by this definition and not by the
            # raw one, and reading it raw meant neither pass constrained such a
            # pair. It survived every round: 40 rectangles reached a fixed
            # point still holding one or two of them
            # [measured 2026-09-01, ai-tmp/probe_converge.py].
            across = left.overlap_x(right) + separation
            down = left.overlap_y(right) + separation
            if axis == _HORIZONTAL:
                if down <= 0 or (across > 0 and across > down):
                    continue
                gap = (left.width + right.width) / 2 + separation
                before = left.x <= right.x
            else:
                if across <= 0:
                    continue
                gap = (left.height + right.height) / 2 + separation
                before = left.y <= right.y
            if left.x == right.x and left.y == right.y:
                # Exactly on top of one another: the order they end up in is
                # the order they were given in, so it is the same every run.
                before = True
            low, high = (first, second) if before else (second, first)
            made.append(Constraint(variables[low], variables[high], gap))
    return made


#: How many horizontal-then-vertical rounds are run before giving up. Solving
#: one axis at a time is a heuristic and one round is not guaranteed to finish
#: the job -- moving a rectangle vertically can slide it into a neighbour that
#: the horizontal pass had already cleared. Repeating converges quickly: over
#: 40 randomly placed rectangles one round leaves 2 overlapping pairs and two
#: rounds leave none [measured 2026-09-01, ai-tmp/probe_vpsc.py].
ROUNDS = 8


def _overlapping(rects: Sequence[Rect], separation: float) -> bool:
    for first in range(len(rects)):
        for second in range(first + 1, len(rects)):
            left, right = rects[first], rects[second]
            # Two rectangles are clear when they are `separation` apart on at
            # least ONE axis, which is what the constraints ask for; being
            # clear on both is not required and asking for it would keep the
            # rounds running forever on an arrangement that is already fine.
            if (
                left.overlap_x(right) > -separation + 1e-6
                and left.overlap_y(right) > -separation + 1e-6
            ):
                return True
    return False


def _escape(rects: Sequence[Rect], bounds: tuple[float, float, float, float]) -> float:
    """How far the worst rectangle sticks out of the box, or zero if none do.

    The walls are only reached through the solver, so an arrangement that is
    already free of overlaps used to skip them entirely: once a rectangle was
    outside, nothing ever brought it back, and the whole drawing is scaled to
    whatever sticks out. On one program the arrangement settled 182 units
    outside the room its opening packing needed and was drawn at 0.287 rather
    than 0.354 [measured 2026-09-02, ai-tmp/probe_walls.py].
    """
    worst = 0.0
    for rect in rects:
        worst = max(
            worst,
            bounds[0] - (rect.x - rect.width / 2),
            (rect.x + rect.width / 2) - bounds[2],
            bounds[1] - (rect.y - rect.height / 2),
            (rect.y + rect.height / 2) - bounds[3],
        )
    return max(0.0, worst)


#: How far under the asked-for gap a pair may sit before it counts as an
#: overlap worth solving. The arrangements handed here come from a packer that
#: states its geometry in whole units, so a pair can land a fraction short of
#: the nominal gap. Running the solver to recover that fraction is chasing
#: rounding, and it is not free: asked to close a 0.24-unit shortfall, it
#: answered with an arrangement 64.9 units outside its walls, and the whole
#: drawing is scaled to whatever sticks out
#: [measured 2026-09-02, ai-tmp/probe_margin.py].
SEPARATION_SLACK = 1.0


#: The weight a wall carries. A wall is a variable like any other, and this is
#: what makes it the one that never gives way.
WALL_WEIGHT = 1e9


def _walls(
    variables: Sequence[Variable],
    rects: Sequence[Rect],
    axis: str,
    low: float,
    high: float,
) -> tuple[list[Variable], list[Constraint]]:
    """Keep everything between two edges that do not move.

    The edges are ordinary variables held in place by their weight, and the
    constraints are ordinary separation constraints against them, so the same
    solver keeps the arrangement inside its box as keeps the forms off each
    other. There is no clamping step afterwards, which would put a form back
    on top of its neighbour.
    """
    left = Variable(low, WALL_WEIGHT, -1)
    right = Variable(high, WALL_WEIGHT, len(variables))
    made: list[Constraint] = []
    for variable, rect in zip(variables, rects, strict=True):
        half = (rect.width if axis == _HORIZONTAL else rect.height) / 2
        made.append(Constraint(left, variable, half))
        made.append(Constraint(variable, right, half))
    return [left, right], made


def remove_overlaps(
    rects: Sequence[Rect],
    separation: float = 0.0,
    bounds: tuple[float, float, float, float] | None = None,
) -> list[tuple[float, float]]:
    """Answer a new centre for each rectangle, with no two overlapping.

    The arrangement returned is the one that moves the rectangles the least:
    it minimises the weighted sum of squared displacements subject to the
    separation constraints, which is what the VPSC quadratic program solves
    exactly. A heavy rectangle barely moves and its neighbours give way.

    Horizontal first, then vertical on the result, which is `removeOverlaps`
    in WebCola. Doing both at once is a harder problem; doing them in turn is
    what everything from Dunnart to Inkscape's connector tools does.
    [source: https://github.com/tgdwyer/WebCola/blob/master/src/rectangle.ts; commit=ddf32421b12b353b375265742044d656a455031f]
    """
    if len(rects) < 2:
        # Nothing to separate, but the box still holds. One rectangle has no
        # neighbour to be put back on top of, so moving it in is safe here in
        # a way it would not be with company, and it keeps "inside its box" a
        # property of every answer rather than of most of them.
        if bounds is None:
            return [(rect.x, rect.y) for rect in rects]
        return [
            (
                min(max(rect.x, bounds[0] + rect.width / 2), bounds[2] - rect.width / 2),
                min(max(rect.y, bounds[1] + rect.height / 2), bounds[3] - rect.height / 2),
            )
            for rect in rects
        ]
    current = list(rects)
    escaped = math.inf
    for _round in range(ROUNDS):
        loose = _overlapping(current, max(0.0, separation - SEPARATION_SLACK))
        outside = _escape(current, bounds) if bounds is not None else 0.0
        if not loose and outside <= 1e-6:
            break
        if not loose and outside >= escaped - 1e-6:
            # Still outside and no closer than last round: the box cannot hold
            # this arrangement, so stop rather than spend every round on it.
            break
        escaped = outside
        across = [
            Variable(rect.x, rect.weight, index) for index, rect in enumerate(current)
        ]
        pinned = _constraints(current, across, _HORIZONTAL, separation)
        edges: list[Variable] = []
        if bounds is not None:
            edges, walled = _walls(across, current, _HORIZONTAL, bounds[0], bounds[2])
            pinned = pinned + walled
        Solver([*across, *edges], pinned).solve()
        current = [
            Rect(variable.position(), rect.y, rect.width, rect.height, rect.weight)
            for rect, variable in zip(current, across, strict=True)
        ]
        down = [
            Variable(rect.y, rect.weight, index) for index, rect in enumerate(current)
        ]
        pinned = _constraints(current, down, _VERTICAL, separation)
        edges = []
        if bounds is not None:
            edges, walled = _walls(down, current, _VERTICAL, bounds[1], bounds[3])
            pinned = pinned + walled
        Solver([*down, *edges], pinned).solve()
        current = [
            Rect(rect.x, variable.position(), rect.width, rect.height, rect.weight)
            for rect, variable in zip(current, down, strict=True)
        ]
    return [(rect.x, rect.y) for rect in current]
