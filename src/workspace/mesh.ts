/**
 * Purpose: the drag, the way a force graph does it -- the held node exactly
 *   under the pointer, what it is joined to swinging after it on links that
 *   keep their LENGTH. The caller may freeze `offsetsOf` at release, or use
 *   `letGo` and keep stepping to return to the layout.
 * Assumes: a frame whose edges name the two nodes they join and whose nodes
 *   carry the position the layout gave them; a caller that steps it with the
 *   milliseconds that have passed.
 * Guarantees: the held node is exactly where the pointer is on every step; a
 *   drawing nobody is holding comes to rest EXACTLY where it belongs, so it is
 *   the run's own picture again rather than one that is nearly it; and the same
 *   sequence of `stepMesh` calls always gives the same motion, because nothing
 *   here reads a clock or a random source.
 * Fails when: never. A key the frame does not draw arms nothing, and a mesh
 *   nobody has armed steps to no motion.
 * Decides: d3-force's mechanics, with the LAYOUT as the equilibrium rather than
 *   something to search for. Its integrator, its link force, its crowding force
 *   and its alpha are ported as they stand; what is ours is what they rest at.
 *   A link rests at the length the layout drew it, the crowding rests at the
 *   room the layout left, and a node is held to where the drawing puts it, so
 *   every force is exactly zero on the run's own picture and a settled drawing
 *   is that picture rather than a simulation's opinion of it.
 * [source: d3-force v3.0.0 `src/simulation.js` (the tick: alpha, then the
 *   forces, then `x += vx *= velocityDecay`, and `fx` pinning), `src/link.js`
 *   (anticipated positions, `(l - distance)/l * alpha * strength`, the degree
 *   bias), `src/collide.js` (anticipated positions, the split between two
 *   ends), `src/x.js` (`vx += (target - x) * strength`), upstream commit
 *   44492c7db3859da5120768af50f6d4bfee4e6939; commit=60eeb9a72bada1f6cef7e8fa8cf0423a1cbfe6f9]
 * [source: the press-and-release protocol is 3d-force-graph v1.79.0
 *   `src/3d-force-graph.js`: `dragstart` pins the node where it is, `drag`
 *   moves the pin and holds the temperature up, `dragend` unpins it and lets
 *   the temperature fall, upstream commit
 *   39d782e8701b823faedde6a7a82128fd1b3cb601; commit=60eeb9a72bada1f6cef7e8fa8cf0423a1cbfe6f9]
 */

import type { Frame } from "../frames.js";
import type { Nudge } from "./nudge.js";

/** One node of the drawing: where it is, where it is going, where it belongs. */
interface Mass {
  readonly key: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the DRAWING puts it, which is what a nudge is measured from. */
  readonly homeX: number;
  readonly homeY: number;
  /** Where it belongs: its home, and whatever the reader has carried it by. */
  targetX: number;
  targetY: number;
  /** Which form of the drawing it is part of. */
  readonly group: number;
  /** How many edges meet here, which is how firmly its links hold it. */
  readonly degree: number;
}

/** One edge, holding its ends the distance the layout drew them apart. */
interface Link {
  readonly a: number;
  readonly b: number;
  readonly length: number;
  readonly strength: number;
  /** How much of the correction `b` takes. The busier end takes less of it. */
  readonly bias: number;
}

/** Two nodes of one form that must not be pressed into each other. */
interface Pair {
  readonly a: number;
  readonly b: number;
  /** The room they keep: what the layout left them, and never more than `ROOM`. */
  readonly apart: number;
}

/** A drawing, held as masses, the links between them and the room they keep. */
export interface Mesh {
  readonly masses: Mass[];
  readonly links: readonly Link[];
  readonly pairs: readonly Pair[];
  /** Where each node sits in `masses`, so a second press can find it. */
  readonly at: ReadonlyMap<string, number>;
  /** The mass under the hand, or -1 once the hand has gone. */
  held: number;
  /** Where the hand is holding it, in the frame's own units. */
  pinX: number;
  pinY: number;
  /**
   * The form being CARRIED rather than pulled on, or -1.
   *
   * Pulling is a deformation: the node goes where the hand is and the picture
   * eases back the moment it is let go. Carrying is a placement: the form's
   * nodes take their home WITH them, so letting go leaves the form where it
   * was put [reported 2026-09-06, "i didnt say to drag the whole window, i
   * meant to drag the actual graphs"]. It outlasts the gesture, because what
   * was carried stays carried.
   */
  carried: number;
  /** How hard the links push. Reheated on a press, cooled when the hand goes. */
  alpha: number;
  alphaTarget: number;
  /** Milliseconds not yet spent, so a step is the same length at any framerate. */
  owed: number;
}

/** One integration step, in milliseconds of real time. */
const TICK_MS = 1000 / 60;

/**
 * How much of a node's speed is gone by the end of a step.
 *
 * d3's `velocityDecay`, at the value force-graph and 3d-force-graph ship
 * (`d3VelocityDecay: 0.4`).
 */
const VELOCITY_DECAY = 0.4;

/**
 * The temperature while a hand is on the drawing, and how fast it falls after.
 *
 * d3-drag holds a simulation at 0.3 while a node is dragged so the LAYOUT it is
 * still searching for does not race away under the hand. There is no layout to
 * search for here -- the run drew it -- so the hand holds full strength and the
 * shape under the hand is the same however long the drag has gone on. The decay
 * is d3's own: 300 steps from 1 down to 0.001.
 */
const ALPHA_HELD = 1;
const ALPHA_DECAY = 1 - Math.pow(0.001, 1 / 300);

/**
 * How firmly each node is held to where it belongs.
 *
 * d3's positioning force, and the whole of why the pull dies away with
 * distance: a node one hop from the hand is pulled by its link and held by
 * this, and the balance between them is the falloff. It is NOT scaled by
 * alpha, which is the one place this departs from d3. Alpha is an annealing
 * schedule for a layout that is being searched for; this is the statement that
 * the picture belongs where the run drew it, which does not cool. Scaled by
 * alpha the way d3 scales every force, the picture stops a third of a unit
 * short and keeps a nudge for all fourteen of its nodes for good, so the
 * drawing never becomes the run's own again [measured: 14 nudges and 0.40
 * units still standing 12 seconds after a 329-unit pull, against 0 nudges and
 * an exact return; probe=ai-tmp/ai-drag-tune.mjs; commit=60eeb9a72bada1f6cef7e8fa8cf0423a1cbfe6f9].
 *
 * The value is a trade between reach and the snap back. Over the same pull,
 * one hop follows 0.46 of the way and two hops 0.20 at 0.06, against 0.51 and
 * 0.23 at 0.04 and 0.40 and 0.17 at 0.089; the picture is within a unit of home
 * 867 ms after the hand goes, against 1400 and 500; and the fastest step of the
 * snap back is 42.7 units, against 33.5 and 55.0. Nothing overshoots home at
 * any of them [measured: probe=ai-tmp/ai-drag-tune.mjs; commit=60eeb9a72bada1f6cef7e8fa8cf0423a1cbfe6f9].
 */
const HOME = 0.06;

/**
 * How firmly a form being CARRIED is held to where the hand has put it.
 *
 * Stiffer, because carrying is a placement and not a deformation: the lag is
 * the whole effect of a pull and a defect in a carry. At `HOME` the far side of
 * a carried form trails the hand by an eighth of the travel -- 41 units of a
 * 329-unit carry, where the model this replaced trailed by about two -- and the
 * form a reader is moving stretches while they move it
 * [measured: probe=ai-tmp/ai-drag-tune.mjs; commit=60eeb9a72bada1f6cef7e8fa8cf0423a1cbfe6f9].
 */
const CARRY = 0.4;

/**
 * The most room a pair of nodes in one form keeps between them.
 *
 * A pair the layout drew closer than this keeps only what the layout gave it,
 * so the crowding force is exactly zero on the run's own picture: seven of the
 * twelve opening programs draw some pair closer than their own half-widths --
 * `setting` and `evaluation` overlap by 81 units in "a program that sets its
 * own bounds" -- and a force that pushed nodes to their drawn size would shove
 * those drawings apart before anyone touched them
 * [measured: ai-tmp/ai-drag-frames.json, `tightestClearance` per program;
 * commit=60eeb9a72bada1f6cef7e8fa8cf0423a1cbfe6f9].
 */
const ROOM = 28;

/** When a node is near enough to where it belongs, and slow enough, to be put there. */
const REST = 0.15;
const REST_SPEED = 0.05;

/**
 * The whole drawing, ready to be pulled about.
 *
 * Every node, not only the one form being touched: the mesh outlives one
 * gesture -- it goes on easing back after the hand has gone, and a second press
 * arms the same one again -- so a reader who pulls one form and then another
 * must find both of them in it.
 *
 * It starts from where the nodes ARE, which is the drawing plus whatever the
 * reader has already placed, and that is also where it returns to. Its links
 * rest at the lengths the drawing has them at, so the picture it settles into
 * is the picture it was built from.
 */
export function meshOf(
  frame: Frame,
  nudges: ReadonlyMap<string, Nudge>,
  shown: ReadonlyMap<string, { readonly x: number; readonly y: number }> | null = null,
): Mesh {
  const at = new Map<string, number>();
  const drawn: { key: string; x: number; y: number; dx: number; dy: number }[] = [];
  for (const node of frame.nodes) {
    if (at.has(node.key)) continue;
    at.set(node.key, drawn.length);
    // Where the node is DRAWN, which part way through a step is not where the
    // layout puts it. A nudge is an offset from the drawing, so the mesh has to
    // rest on the drawing or letting go of a node grabbed mid-step moves it by
    // however far the step still had to travel.
    const home = shown?.get(node.key) ?? node;
    const nudge = nudges.get(node.key);
    drawn.push({ key: node.key, x: home.x, y: home.y, dx: nudge?.dx ?? 0, dy: nudge?.dy ?? 0 });
  }
  const count = drawn.length;
  const nearby: number[][] = Array.from({ length: count }, () => []);
  const joins: { a: number; b: number }[] = [];
  for (const edge of frame.edges) {
    const a = at.get(edge.a);
    const b = at.get(edge.b);
    if (a === undefined || b === undefined || a === b) continue;
    nearby[a]?.push(b);
    nearby[b]?.push(a);
    joins.push({ a, b });
  }
  const group = new Array<number>(count).fill(-1);
  let forms = 0;
  for (let seed = 0; seed < count; seed += 1) {
    if ((group[seed] as number) >= 0) continue;
    const queue = [seed];
    while (queue.length > 0) {
      const one = queue.pop() as number;
      if ((group[one] as number) >= 0) continue;
      group[one] = forms;
      for (const next of nearby[one] ?? []) if ((group[next] as number) < 0) queue.push(next);
    }
    forms += 1;
  }
  const masses: Mass[] = drawn.map((one, index) => ({
    key: one.key,
    x: one.x + one.dx,
    y: one.y + one.dy,
    vx: 0,
    vy: 0,
    homeX: one.x,
    homeY: one.y,
    targetX: one.x + one.dx,
    targetY: one.y + one.dy,
    group: group[index] as number,
    degree: (nearby[index] as number[]).length,
  }));
  const links: Link[] = joins.map(({ a, b }) => {
    const from = masses[a] as Mass;
    const to = masses[b] as Mass;
    return {
      a,
      b,
      length: Math.hypot(to.homeX - from.homeX, to.homeY - from.homeY),
      // d3's default: a link on a busy node pulls less, which is what keeps a
      // hub from being thrown about by everything hanging off it.
      strength: 1 / Math.min(from.degree, to.degree),
      bias: from.degree / (from.degree + to.degree),
    };
  });
  const pairs: Pair[] = [];
  for (let a = 0; a < count; a += 1) {
    for (let b = a + 1; b < count; b += 1) {
      const one = masses[a] as Mass;
      const other = masses[b] as Mass;
      // Only within one form. A reader who pulls one thing about is not asking
      // for the thing beside it to move [reported 2026-09-06, "i am trying to
      // move a person, but then it moves the whole picture"].
      if (one.group !== other.group) continue;
      const apart = Math.min(ROOM, Math.hypot(other.homeX - one.homeX, other.homeY - one.homeY));
      if (apart <= 0) continue;
      pairs.push({ a, b, apart });
    }
  }
  return {
    masses,
    links,
    pairs,
    at,
    held: -1,
    pinX: 0,
    pinY: 0,
    carried: -1,
    alpha: 0,
    alphaTarget: 0,
    owed: 0,
  };
}

/**
 * A hand closes on a node: pin it where it is, and heat the drawing back up.
 *
 * Answers where the node sits, which is what the caller measures the drag from,
 * or null for a node this drawing does not hold.
 */
export function armMesh(mesh: Mesh, key: string, deform = true): { x: number; y: number } | null {
  const found = mesh.at.get(key);
  if (found === undefined) return null;
  const one = mesh.masses[found] as Mass;
  mesh.held = found;
  mesh.pinX = one.x;
  mesh.pinY = one.y;
  if (!deform) mesh.carried = one.group;
  mesh.alpha = ALPHA_HELD;
  mesh.alphaTarget = ALPHA_HELD;
  return { x: one.x, y: one.y };
}

/**
 * Put the held node here. Everything joined to it comes after.
 *
 * The node is moved as well as pinned, so the links see where the hand has put
 * it rather than where it was a step ago; 3d-force-graph's drag does the same
 * (`node['f'+c] = node[c] = newPos[c]`). A press that is CARRYING the form
 * takes that form's homes with it, which is what makes a carry a placement
 * rather than a deformation that springs back.
 */
export function aim(mesh: Mesh, x: number, y: number): void {
  const one = mesh.masses[mesh.held];
  if (one === undefined) return;
  const dx = x - mesh.pinX;
  const dy = y - mesh.pinY;
  mesh.pinX = x;
  mesh.pinY = y;
  one.x = x;
  one.y = y;
  one.vx = 0;
  one.vy = 0;
  if (mesh.carried !== one.group) return;
  for (const each of mesh.masses) {
    if (each.group !== one.group) continue;
    each.targetX += dx;
    each.targetY += dy;
  }
}

/** The hand goes: unpin what it held, and let the drawing cool. */
export function letGo(mesh: Mesh): void {
  mesh.held = -1;
  mesh.alphaTarget = 0;
}

/**
 * One turn of d3's loop: the temperature falls, every force pushes, and every
 * node takes a step under it.
 */
function turn(mesh: Mesh): void {
  mesh.alpha += (mesh.alphaTarget - mesh.alpha) * ALPHA_DECAY;
  const alpha = mesh.alpha;
  const masses = mesh.masses;
  for (const link of mesh.links) {
    const a = masses[link.a] as Mass;
    const b = masses[link.b] as Mass;
    // Where the ends are ABOUT to be, which is what lets one pass settle a
    // whole chain instead of chasing it a step at a time.
    let dx = b.x + b.vx - a.x - a.vx;
    let dy = b.y + b.vy - a.y - a.vy;
    const away = Math.hypot(dx, dy);
    // d3 jiggles two nodes apart with a random source here. A drawing that is
    // compared byte for byte cannot have one, and a link that rests at the
    // length the layout drew has nothing to break the tie with anyway.
    if (away < 1e-9) continue;
    const pull = ((away - link.length) / away) * alpha * link.strength;
    dx *= pull;
    dy *= pull;
    b.vx -= dx * link.bias;
    b.vy -= dy * link.bias;
    a.vx += dx * (1 - link.bias);
    a.vy += dy * (1 - link.bias);
  }
  for (const pair of mesh.pairs) {
    const a = masses[pair.a] as Mass;
    const b = masses[pair.b] as Mass;
    let dx = a.x + a.vx - b.x - b.vx;
    let dy = a.y + a.vy - b.y - b.vy;
    const away = Math.hypot(dx, dy);
    if (away >= pair.apart || away < 1e-9) continue;
    // Half the correction each, which is d3's split for two nodes of a size.
    const push = ((pair.apart - away) / away) * 0.5;
    dx *= push;
    dy *= push;
    a.vx += dx;
    a.vy += dy;
    b.vx -= dx;
    b.vy -= dy;
  }
  for (let index = 0; index < masses.length; index += 1) {
    const one = masses[index] as Mass;
    if (index === mesh.held) {
      one.x = mesh.pinX;
      one.y = mesh.pinY;
      one.vx = 0;
      one.vy = 0;
      continue;
    }
    const rate = one.group === mesh.carried ? CARRY : HOME;
    one.vx += (one.targetX - one.x) * rate;
    one.vy += (one.targetY - one.y) * rate;
    one.x += one.vx *= 1 - VELOCITY_DECAY;
    one.y += one.vy *= 1 - VELOCITY_DECAY;
  }
}

/**
 * Whether anything is still going, and if not, put everything exactly home.
 *
 * The snap is what makes a settled drawing the run's OWN drawing: a picture
 * that stopped a fifth of a unit short would carry a nudge for every node
 * forever, and a nudge is what stops `drawingOf` handing back the drawing it
 * already built.
 */
function moving(mesh: Mesh): boolean {
  if (mesh.held >= 0) return true;
  for (const one of mesh.masses) {
    if (Math.abs(one.x - one.targetX) > REST || Math.abs(one.y - one.targetY) > REST) return true;
    if (Math.abs(one.vx) > REST_SPEED || Math.abs(one.vy) > REST_SPEED) return true;
  }
  for (const one of mesh.masses) {
    one.x = one.targetX;
    one.y = one.targetY;
    one.vx = 0;
    one.vy = 0;
  }
  return false;
}

/**
 * Let the drawing catch up with the hand, and answer whether it is still going.
 *
 * The step is a fixed sixtieth of a second, carried between frames, so the
 * motion is the same on a slow frame as on a fast one -- and the same on the
 * clock a test drives as on the one a browser hands out. force-graph ticks its
 * simulation once per animation frame instead, which makes the same drag settle
 * differently on a 60 Hz screen and a 144 Hz one.
 */
export function stepMesh(mesh: Mesh, ms: number): boolean {
  if (mesh.masses.length === 0) return false;
  // A tab that was in the background comes back to at most a quarter second of
  // catching up rather than a thousand steps in one frame.
  mesh.owed += Math.max(0, Math.min(250, ms));
  const steps = Math.floor(mesh.owed / TICK_MS);
  mesh.owed -= steps * TICK_MS;
  for (let step = 0; step < steps; step += 1) turn(mesh);
  return moving(mesh);
}

/**
 * How far each node now sits from where the drawing puts it.
 *
 * A node that is exactly home has its nudge REMOVED rather than set to zero, so
 * a settled drawing has no nudges at all and is drawn from the run's own
 * picture again.
 */
export function offsetsOf(mesh: Mesh, into: Map<string, Nudge>): void {
  for (const one of mesh.masses) {
    const dx = one.x - one.homeX;
    const dy = one.y - one.homeY;
    if (dx === 0 && dy === 0) into.delete(one.key);
    else into.set(one.key, { dx, dy });
  }
}
