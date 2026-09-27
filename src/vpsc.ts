/**
 * Purpose: move a set of rectangles the SHORTEST distance that leaves none of
 *   them overlapping, holding chosen ones still.
 * Assumes: rectangles are axis aligned and given as centre plus size; a weight
 *   says how hard one resists being moved, and a weight of zero is refused
 *   [source: src/vpsc.ts `Variable`'s constructor, its RangeError].
 * Guarantees: each pass moves the rectangles along one axis the least it can,
 *   by weighted sum of squared displacements, under separation constraints
 *   generated from where they stand -- a quadratic program the block solver
 *   solves exactly, so the same input gives the same output every time, with no
 *   random tie breaks. Passes alternate horizontal then vertical until no pair
 *   overlaps beyond `SEPARATION_SLACK` of the gap asked for and, given `bounds`,
 *   nothing sticks out of them, or for `ROUNDS` rounds. Alternating axes is the
 *   heuristic of Dwyer et al., so the answer is not the least movement over both
 *   axes at once. Two rectangles that overlap move along one axis only, the one
 *   where their overlap is the smaller [tested: "two overlapping rectangles move
 *   along one axis only" in test/vpsc.test.ts].
 * Fails when: the constraints are cyclic, which separation constraints
 *   generated from a real arrangement are not; such a constraint is marked
 *   unsatisfiable and dropped rather than looping [source: src/vpsc.ts, where
 *   the solver sets `unsatisfiable` on the constraint it cannot satisfy].
 * Decides: SEPARATION_SLACK, how far under the asked-for gap a pair may sit
 *   before it counts as an overlap worth solving; EXTRA_GAP, how far past that
 *   gap a pass separates a pair; ROUNDS, how many passes before giving up.
 *   Otherwise nothing: this is geometry with no policy in it, and which
 *   rectangles are held still is the caller's choice.
 * [source: Dwyer, Marriott, Stuckey, "Fast Node Overlap Removal", Graph
 *  Drawing 2005, LNCS 3843, pp 153-164 -- the VPSC algorithm and its block
 *  solver; https://doi.org/10.1007/11618058_15]
 * [source: https://github.com/tgdwyer/WebCola/blob/master/src/vpsc.ts]
 * [source: https://github.com/tgdwyer/WebCola/blob/master/src/rectangle.ts]
 */

/**
 * Below this the Lagrange multiplier counts as negative and its constraint is a
 * candidate to split on. WebCola's own tolerances, kept as they are.
 */
const LAGRANGIAN_TOLERANCE = -1e-4;
const ZERO_UPPERBOUND = -1e-10;
/** The solver stops when a further pass changes the cost by less than this. */
const COST_TOLERANCE = 1e-4;

/** One rectangle's position along the axis being solved. */
export class Variable {
  desired: number;
  weight: number;
  scale = 1;
  offset = 0;
  block: Block | null = null;
  incoming: Constraint[] = [];
  outgoing: Constraint[] = [];
  /**
   * Position in the caller's list, and the tie break everywhere below, so two
   * rectangles that start at the same place resolve the same way on every run.
   */
  readonly index: number;

  constructor(desired: number, weight = 1, index = 0) {
    if (weight <= 0) {
      throw new RangeError(`a variable's weight must be positive, got ${weight}`);
    }
    this.desired = desired;
    this.weight = weight;
    this.index = index;
  }

  gradient(): number {
    return 2 * this.weight * (this.position() - this.desired);
  }

  position(): number {
    const block = this.block as Block;
    return (block.stats.scale * block.position + this.offset) / this.scale;
  }

  /** Along ACTIVE constraints only, which is the tree inside a block. */
  neighbours(previous: Variable | null): [Constraint, Variable][] {
    const found: [Constraint, Variable][] = [];
    for (const constraint of this.outgoing) {
      if (constraint.active && previous !== constraint.right) {
        found.push([constraint, constraint.right]);
      }
    }
    for (const constraint of this.incoming) {
      if (constraint.active && previous !== constraint.left) {
        found.push([constraint, constraint.left]);
      }
    }
    return found;
  }
}

/** `left + gap <= right`, along the axis being solved. */
export class Constraint {
  lm = 0;
  active = false;
  unsatisfiable = false;

  constructor(
    readonly left: Variable,
    readonly right: Variable,
    readonly gap: number,
    readonly equality = false,
  ) {}

  slack(): number {
    if (this.unsatisfiable) return Infinity;
    return (
      this.right.scale * this.right.position() -
      this.gap -
      this.left.scale * this.left.position()
    );
  }
}

/** The running weighted least-squares fit for one block's position. */
class PositionStats {
  ab = 0;
  ad = 0;
  a2 = 0;

  constructor(readonly scale: number) {}

  add(variable: Variable): void {
    const a = this.scale / variable.scale;
    const b = variable.offset / variable.scale;
    this.ab += variable.weight * a * b;
    this.ad += variable.weight * a * variable.desired;
    this.a2 += variable.weight * a * a;
  }

  position(): number {
    return this.a2 === 0 ? 0 : (this.ad - this.ab) / this.a2;
  }
}

/** Variables joined by active constraints, which move together. */
export class Block {
  readonly variables: Variable[] = [];
  position = 0;
  stats: PositionStats;
  index = 0;

  constructor(variable: Variable) {
    variable.offset = 0;
    this.stats = new PositionStats(variable.scale);
    this.#add(variable);
  }

  #add(variable: Variable): void {
    variable.block = this;
    this.variables.push(variable);
    this.stats.add(variable);
    this.position = this.stats.position();
  }

  update(): void {
    this.stats.ab = 0;
    this.stats.ad = 0;
    this.stats.a2 = 0;
    for (const variable of this.variables) this.stats.add(variable);
    this.position = this.stats.position();
  }

  /**
   * Lagrange multipliers over the active tree, leaves inward.
   *
   * Recursion here, as in WebCola, because the tree is inside ONE block: it is
   * as deep as the block has variables, and a drawing holds tens of forms
   * rather than the thousands of nodes a graph layout does. This is not a walk
   * over a term.
   */
  #computeLm(
    variable: Variable,
    previous: Variable | null,
    after: (constraint: Constraint) => void,
  ): number {
    let gradient = variable.gradient();
    for (const [constraint, following] of variable.neighbours(previous)) {
      const inner = this.#computeLm(following, variable, after);
      if (following === constraint.right) {
        gradient += inner * constraint.left.scale;
        constraint.lm = inner;
      } else {
        gradient += inner * constraint.right.scale;
        constraint.lm = -inner;
      }
      after(constraint);
    }
    return gradient / variable.scale;
  }

  #populate(variable: Variable, previous: Variable | null): void {
    for (const [constraint, following] of variable.neighbours(previous)) {
      following.offset =
        variable.offset + (following === constraint.right ? constraint.gap : -constraint.gap);
      this.#add(following);
      this.#populate(following, variable);
    }
  }

  /** The active constraint this block would split on, if any. */
  smallestLm(): Constraint | null {
    let smallest: Constraint | null = null;
    this.#computeLm(this.variables[0] as Variable, null, (constraint) => {
      if (constraint.equality) return;
      if (smallest === null || constraint.lm < smallest.lm) smallest = constraint;
    });
    return smallest;
  }

  #smallestLmBetween(left: Variable, right: Variable): Constraint | null {
    this.#computeLm(left, null, () => undefined);
    let smallest: Constraint | null = null;
    this.#findPath(left, null, right, (constraint, following) => {
      if (constraint.equality || constraint.right !== following) return;
      if (smallest === null || constraint.lm < smallest.lm) smallest = constraint;
    });
    return smallest;
  }

  #findPath(
    variable: Variable,
    previous: Variable | null,
    target: Variable,
    visit: (constraint: Constraint, following: Variable) => void,
  ): boolean {
    let found = false;
    for (const [constraint, following] of variable.neighbours(previous)) {
      if (!found && (following === target || this.#findPath(following, variable, target, visit))) {
        found = true;
        visit(constraint, following);
      }
    }
    return found;
  }

  directedPath(start: Variable, target: Variable): boolean {
    if (start === target) return true;
    return start.outgoing.some(
      (constraint) => constraint.active && this.directedPath(constraint.right, target),
    );
  }

  static split(constraint: Constraint): [Block, Block] {
    constraint.active = false;
    return [Block.from(constraint.left), Block.from(constraint.right)];
  }

  static from(start: Variable): Block {
    const block = new Block(start);
    block.#populate(start, null);
    return block;
  }

  splitBetween(left: Variable, right: Variable): [Constraint, Block, Block] | null {
    const constraint = this.#smallestLmBetween(left, right);
    // The active path is all equalities, so there is nowhere to split.
    if (constraint === null) return null;
    const [first, second] = Block.split(constraint);
    return [constraint, first, second];
  }

  merge(other: Block, constraint: Constraint, distance: number): void {
    constraint.active = true;
    for (const variable of other.variables) {
      variable.offset += distance;
      this.#add(variable);
    }
    this.position = this.stats.position();
  }

  cost(): number {
    let total = 0;
    for (const variable of this.variables) {
      const away = variable.position() - variable.desired;
      total += away * away * variable.weight;
    }
    return total;
  }
}

/** Every block, with the bookkeeping to merge and split them. */
class Blocks {
  readonly blocks: Block[] = [];

  constructor(readonly variables: readonly Variable[]) {
    variables.forEach((variable, index) => {
      const block = new Block(variable);
      block.index = index;
      this.blocks.push(block);
    });
  }

  cost(): number {
    return this.blocks.reduce((total, block) => total + block.cost(), 0);
  }

  insert(block: Block): void {
    block.index = this.blocks.length;
    this.blocks.push(block);
  }

  remove(block: Block): void {
    const last = this.blocks.pop() as Block;
    if (block !== last) {
      this.blocks[block.index] = last;
      last.index = block.index;
    }
  }

  merge(constraint: Constraint): void {
    const left = constraint.left.block as Block;
    const right = constraint.right.block as Block;
    const distance = constraint.right.offset - constraint.left.offset - constraint.gap;
    if (left.variables.length < right.variables.length) {
      right.merge(left, constraint, distance);
      this.remove(left);
    } else {
      left.merge(right, constraint, -distance);
      this.remove(right);
    }
  }

  update(): void {
    for (const block of this.blocks) block.update();
  }

  split(inactive: Constraint[]): void {
    this.update();
    for (const block of [...this.blocks]) {
      const constraint = block.smallestLm();
      if (constraint === null || constraint.lm >= LAGRANGIAN_TOLERANCE) continue;
      const holding = constraint.left.block as Block;
      for (const made of Block.split(constraint)) this.insert(made);
      this.remove(holding);
      inactive.push(constraint);
    }
  }
}

/** Minimise the weighted squared displacement subject to the constraints. */
export class Solver {
  readonly variables: Variable[];
  readonly constraints: Constraint[];
  inactive: Constraint[];
  blocks: Blocks | null = null;

  constructor(variables: readonly Variable[], constraints: readonly Constraint[]) {
    this.variables = [...variables];
    this.constraints = [...constraints];
    for (const variable of this.variables) {
      variable.incoming = [];
      variable.outgoing = [];
    }
    for (const constraint of this.constraints) {
      constraint.left.outgoing.push(constraint);
      constraint.right.incoming.push(constraint);
      constraint.active = false;
    }
    this.inactive = [...this.constraints];
  }

  #mostViolated(): Constraint | null {
    let smallest = Infinity;
    let found: Constraint | null = null;
    let at = this.inactive.length;
    for (let index = 0; index < this.inactive.length; index += 1) {
      const constraint = this.inactive[index] as Constraint;
      if (constraint.unsatisfiable) continue;
      const slack = constraint.slack();
      if (constraint.equality || slack < smallest) {
        smallest = slack;
        found = constraint;
        at = index;
        if (constraint.equality) break;
      }
    }
    if (
      found !== null &&
      at !== this.inactive.length &&
      ((smallest < ZERO_UPPERBOUND && !found.active) || found.equality)
    ) {
      this.inactive[at] = this.inactive[this.inactive.length - 1] as Constraint;
      this.inactive.pop();
    }
    return found;
  }

  satisfy(): void {
    if (this.blocks === null) this.blocks = new Blocks(this.variables);
    const blocks = this.blocks;
    blocks.split(this.inactive);
    for (;;) {
      const violated = this.#mostViolated();
      if (violated === null) break;
      if (!(violated.equality || (violated.slack() < ZERO_UPPERBOUND && !violated.active))) {
        break;
      }
      const left = violated.left.block as Block;
      const right = violated.right.block as Block;
      if (left !== right) {
        blocks.merge(violated);
        continue;
      }
      if (left.directedPath(violated.right, violated.left)) {
        // A cycle: no arrangement satisfies this, so drop it rather than merge
        // forever.
        violated.unsatisfiable = true;
        continue;
      }
      const split = left.splitBetween(violated.left, violated.right);
      if (split === null) {
        violated.unsatisfiable = true;
        continue;
      }
      const [constraint, first, second] = split;
      blocks.insert(first);
      blocks.insert(second);
      blocks.remove(left);
      this.inactive.push(constraint);
      if (violated.slack() >= 0) this.inactive.push(violated);
      else blocks.merge(violated);
    }
  }

  solve(): number {
    this.satisfy();
    const blocks = this.blocks as Blocks;
    let previous = Infinity;
    let cost = blocks.cost();
    while (Math.abs(previous - cost) > COST_TOLERANCE) {
      this.satisfy();
      previous = cost;
      cost = blocks.cost();
    }
    return cost;
  }
}

/** One rectangle to be moved, by centre and size. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /**
   * How hard it resists being moved. A large weight holds it in place and
   * everything else gives way around it, which is the whole point of this for a
   * drawing: the thing that is happening does not get shoved aside by the
   * things that are not.
   */
  readonly weight?: number;
}

const weightOf = (rect: Rect): number => rect.weight ?? 1;

const overlapX = (left: Rect, right: Rect): number =>
  (left.width + right.width) / 2 - Math.abs(left.x - right.x);

const overlapY = (left: Rect, right: Rect): number =>
  (left.height + right.height) / 2 - Math.abs(left.y - right.y);

type Axis = "x" | "y";

/**
 * How much further apart than asked a pass puts the pairs it separates.
 *
 * A pass leaves the pairs it constrains exactly the gap apart, and rounding
 * lands that a hair either side of it. The next pass decides whether a pair is
 * clear on the axis just solved by comparing against the same gap, so it read
 * about half of those pairs as still overlapping there and pushed them apart on
 * its own axis as well: the equation of a-recursive-call went 303 units down
 * after the horizontal pass had already cleared the rule box by 18. Solving to
 * this much past the gap and testing against the gap itself keeps every pair a
 * pass separated this far clear of the next pass's test. The value is
 * adaptagrams' own.
 * [source: https://github.com/mjwybrow/adaptagrams/blob/840ebcff20dbba36ad03a2160edf7cbaf9859984/cola/libvpsc/rectangle.cpp#L584-L620
 *  -- EXTRA_GAP = 1e-3 added to the border while constraints are generated
 *  and removed before the next pass tests overlap, "so things that were moved
 *  to be adjacent to one another above are not considered overlapping"]
 */
const EXTRA_GAP = 1e-3;

/**
 * Separation constraints along one axis, in the current left-to-right order.
 *
 * WebCola sweeps a scanline and constrains only the neighbours it meets, so
 * that transitivity covers the rest and the constraint count stays near linear.
 * This constrains every overlapping pair instead. The pairwise constraints
 * between non-adjacent rectangles are implied by the adjacent ones, so the
 * feasible region -- and therefore the answer -- is the same; what it costs is
 * constraints rather than correctness, and a drawing holds tens of forms rather
 * than the thousands of nodes a graph layout does.
 *
 * The two passes are NOT symmetric, and this is the part that is easy to get
 * wrong.
 *
 * The horizontal pass constrains a pair that overlaps VERTICALLY, and only when
 * the horizontal overlap is the smaller of the two -- so the short fix is the
 * one taken, and forms side by side are pushed apart sideways rather than
 * shoved up and down. A pair that overlaps vertically but not horizontally is
 * still constrained, which costs nothing because it is already satisfied and
 * stops the two from crossing over each other.
 *
 * The vertical pass constrains every pair that overlaps HORIZONTALLY, with no
 * cheaper-axis test and whether or not they overlap vertically yet. It is the
 * pass that has to finish the job: the horizontal pass has already moved
 * things, and a pair it left alone can be slid into a fresh overlap that no
 * later pass would reach, which testing the current vertical overlap here, or
 * applying the cheaper-axis test to both passes, would leave standing. This is
 * exactly the difference between WebCola's `findXNeighbours`, which tests both
 * overlaps, and its `findYNeighbours`, which tests only the horizontal one.
 *
 * A pair is tested against `separation` and constrained to `separation` plus
 * EXTRA_GAP, so a pair either pass has separated is never read as overlapping.
 */
function constraintsFor(
  rects: readonly Rect[],
  variables: readonly Variable[],
  axis: Axis,
  separation: number,
): Constraint[] {
  const made: Constraint[] = [];
  for (let first = 0; first < rects.length; first += 1) {
    for (let second = first + 1; second < rects.length; second += 1) {
      const left = rects[first] as Rect;
      const right = rects[second] as Rect;
      // Measured WITH the separation, because that is the clearance being asked
      // for. WebCola separates by 1e-6 and so never sees the difference; at a
      // real separation a pair that is apart but not apart enough is
      // overlapping by this definition and not by the raw one, and reading it
      // raw would mean neither pass constrained such a pair, so it would
      // survive every round.
      const across = overlapX(left, right) + separation;
      const down = overlapY(left, right) + separation;
      let gap: number;
      let before: boolean;
      if (axis === "x") {
        if (down <= 0 || (across > 0 && across > down)) continue;
        gap = (left.width + right.width) / 2 + separation + EXTRA_GAP;
        before = left.x <= right.x;
      } else {
        if (across <= 0) continue;
        gap = (left.height + right.height) / 2 + separation + EXTRA_GAP;
        before = left.y <= right.y;
      }
      if (left.x === right.x && left.y === right.y) {
        // Exactly on top of one another: the order they end up in is the order
        // they were given in, so it is the same every run.
        before = true;
      }
      const [low, high] = before ? [first, second] : [second, first];
      made.push(
        new Constraint(variables[low] as Variable, variables[high] as Variable, gap),
      );
    }
  }
  return made;
}

/**
 * How many horizontal-then-vertical rounds are run before giving up.
 *
 * Solving one axis at a time is a heuristic and one round is not guaranteed to
 * finish the job -- moving a rectangle vertically can slide it into a
 * neighbour that the horizontal pass had already cleared -- so the rounds
 * repeat until nothing overlaps, up to this many.
 */
const ROUNDS = 8;

function anyOverlapping(rects: readonly Rect[], separation: number): boolean {
  for (let first = 0; first < rects.length; first += 1) {
    for (let second = first + 1; second < rects.length; second += 1) {
      const left = rects[first] as Rect;
      const right = rects[second] as Rect;
      // Two rectangles are clear when they are `separation` apart on at least
      // ONE axis, which is what the constraints ask for; being clear on both is
      // not required and asking for it would keep the rounds running forever on
      // an arrangement that is already fine.
      if (
        overlapX(left, right) > -separation + 1e-6 &&
        overlapY(left, right) > -separation + 1e-6
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * How far the worst rectangle sticks out of the box, or zero if none do.
 *
 * The walls are only reached through the solver, so an arrangement that is
 * already free of overlaps used to skip them entirely: once a rectangle was
 * outside, nothing ever brought it back, and the whole drawing is scaled to
 * whatever sticks out.
 */
function escape(
  rects: readonly Rect[],
  bounds: readonly [number, number, number, number],
): number {
  let worst = 0;
  for (const rect of rects) {
    worst = Math.max(
      worst,
      bounds[0] - (rect.x - rect.width / 2),
      rect.x + rect.width / 2 - bounds[2],
      bounds[1] - (rect.y - rect.height / 2),
      rect.y + rect.height / 2 - bounds[3],
    );
  }
  return Math.max(0, worst);
}

/**
 * How far under the asked-for gap a pair may sit before it counts as an overlap
 * worth solving.
 *
 * A pair a fraction short of the nominal gap is one rounding put there, and
 * running the solver to recover that fraction would be chasing rounding.
 */
export const SEPARATION_SLACK = 1;

/**
 * The weight a wall carries. A wall is a variable like any other, and this is
 * what makes it the one that never gives way.
 */
const WALL_WEIGHT = 1e9;

/**
 * Keep everything between two edges that do not move.
 *
 * The edges are ordinary variables held in place by their weight, and the
 * constraints are ordinary separation constraints against them, so the same
 * solver keeps the arrangement inside its box as keeps the forms off each
 * other. There is no clamping step afterwards, which would put a form back on
 * top of its neighbour.
 */
function walls(
  variables: readonly Variable[],
  rects: readonly Rect[],
  axis: Axis,
  low: number,
  high: number,
): { edges: Variable[]; made: Constraint[] } {
  const left = new Variable(low, WALL_WEIGHT, -1);
  const right = new Variable(high, WALL_WEIGHT, variables.length);
  const made: Constraint[] = [];
  variables.forEach((variable, index) => {
    const rect = rects[index] as Rect;
    const half = (axis === "x" ? rect.width : rect.height) / 2;
    made.push(new Constraint(left, variable, half));
    made.push(new Constraint(variable, right, half));
  });
  return { edges: [left, right], made };
}

/**
 * A new centre for each rectangle, with no two overlapping.
 *
 * The arrangement returned is the one that moves the rectangles the least: it
 * minimises the weighted sum of squared displacements subject to the separation
 * constraints, which is what the VPSC quadratic program solves exactly. A heavy
 * rectangle barely moves and its neighbours give way.
 *
 * Horizontal first, then vertical on the result, which is `removeOverlaps` in
 * WebCola. Doing both at once is a harder problem; doing them in turn is what
 * everything from Dunnart to Inkscape's connector tools does.
 */
export function removeOverlaps(
  rects: readonly Rect[],
  separation = 0,
  bounds?: readonly [number, number, number, number],
): [number, number][] {
  if (rects.length < 2) {
    // Nothing to separate, but the box still holds. One rectangle has no
    // neighbour to be put back on top of, so moving it in is safe here in a way
    // it would not be with company, and it keeps "inside its box" a property of
    // every answer rather than of most of them.
    if (bounds === undefined) return rects.map((rect) => [rect.x, rect.y]);
    return rects.map((rect) => [
      Math.min(Math.max(rect.x, bounds[0] + rect.width / 2), bounds[2] - rect.width / 2),
      Math.min(Math.max(rect.y, bounds[1] + rect.height / 2), bounds[3] - rect.height / 2),
    ]);
  }
  let current = [...rects];
  let escaped = Infinity;
  for (let round = 0; round < ROUNDS; round += 1) {
    const loose = anyOverlapping(current, Math.max(0, separation - SEPARATION_SLACK));
    const outside = bounds === undefined ? 0 : escape(current, bounds);
    if (!loose && outside <= 1e-6) break;
    if (!loose && outside >= escaped - 1e-6) {
      // Still outside and no closer than last round: the box cannot hold this
      // arrangement, so stop rather than spend every round on it.
      break;
    }
    escaped = outside;

    const across = current.map((rect, index) => new Variable(rect.x, weightOf(rect), index));
    let pinned = constraintsFor(current, across, "x", separation);
    let edges: Variable[] = [];
    if (bounds !== undefined) {
      const walled = walls(across, current, "x", bounds[0], bounds[2]);
      edges = walled.edges;
      pinned = [...pinned, ...walled.made];
    }
    new Solver([...across, ...edges], pinned).solve();
    current = current.map((rect, index) => ({
      ...rect,
      x: (across[index] as Variable).position(),
    }));

    const down = current.map((rect, index) => new Variable(rect.y, weightOf(rect), index));
    pinned = constraintsFor(current, down, "y", separation);
    edges = [];
    if (bounds !== undefined) {
      const walled = walls(down, current, "y", bounds[1], bounds[3]);
      edges = walled.edges;
      pinned = [...pinned, ...walled.made];
    }
    new Solver([...down, ...edges], pinned).solve();
    current = current.map((rect, index) => ({
      ...rect,
      y: (down[index] as Variable).position(),
    }));
  }
  return current.map((rect) => [rect.x, rect.y]);
}
