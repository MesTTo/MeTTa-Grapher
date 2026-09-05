/**
 * Purpose: pick a node up and bring everything it is joined to with it, as a
 *   sheet of springs rather than one node moving on its own.
 * Assumes: a settled frame, whose edges say which two nodes they join and whose
 *   nodes carry the position the layout gave them.
 * Guarantees: the grabbed node is exactly where the pointer is, every step; the
 *   rest of its component keeps its SHAPE, because a spring restores the offset
 *   VECTOR between its ends rather than only their distance; and the model
 *   comes to rest, because friction is the only thing acting once the shape is
 *   restored.
 * Fails when: never. A key the frame does not draw yields a mesh of nothing,
 *   which steps to no motion.
 * Decides: Compiz's wobbly-window model, with the 4x4 lattice replaced by the
 *   graph the frame already is. Its constants are that plugin's own defaults.
 * [source: Wayfire's port of the Compiz wobbly plugin,
 *   plugins/wobbly/wobbly.c `springExertForces`, `modelStepObject` and
 *   `modelStep`, and plugins/wobbly/wobbly.h `WOBBLY_MASS`; the friction 3 and
 *   spring constant 8 are metadata/wobbly.xml's defaults; commit=5c40a38494e025e7a0699413669e046421ed61c1]
 */

import type { Frame } from "../frames.js";
import type { Nudge } from "./nudge.js";

/** One node of the sheet: where it is, where it is going, what is pushing it. */
interface Mass {
  readonly key: string;
  x: number;
  y: number;
  /** Where this node belongs, which it is also held to. */
  readonly homeX: number;
  readonly homeY: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  /** The grabbed node. It is placed, never pushed. */
  immobile: boolean;
}

/** One edge, and the offset between its ends that it restores. */
interface Link {
  readonly a: number;
  readonly b: number;
  readonly ox: number;
  readonly oy: number;
}

/** A component of the drawing, held as masses and the links between them. */
export interface Mesh {
  readonly masses: Mass[];
  readonly links: readonly Link[];
  /** Where each node started, which is what a nudge is measured from. */
  readonly rest: ReadonlyMap<string, { x: number; y: number }>;
  /**
   * The grabbed node's index.
   *
   * It stays anchored for the sheet's whole life, including after the hand
   * lets go: the rest settles around where it was PUT. Compiz does the same,
   * anchoring a released window's middle rather than letting the model drift.
   */
  readonly held: number;
  /** Milliseconds not yet spent, so a step is the same length at any framerate. */
  carry: number;
  /**
   * Whether the pull dies away with distance.
   *
   * Picking a NODE up deforms the form: the node goes where the hand is, what
   * it is joined to comes most of the way, and the far side barely stirs.
   * Picking the FORM up carries the whole of it, because that is the thing
   * being moved rather than something inside it.
   */
  readonly deform: boolean;
}

/** What the plugin's own defaults are. */
const MASS = 15;
const FRICTION = 3;
const SPRING_K = 8;
/**
 * How firmly a node is held to where it belongs, against the edges pulling it.
 *
 * Without it the only thing resisting a pull is the edges, and a connected
 * component has no shape it prefers over any other placement of itself: the
 * springs are satisfied by ANY rigid translation, so dragging one node ends
 * with the whole thing moved the same distance. That is moving the picture, not
 * moving what is in it.
 *
 * With it the pull dies away with distance. On a chain the displacement falls
 * by a factor L per hop where L + 1/L - 2 = HOME_K / SPRING_K, so 0.7 against 8
 * is about three quarters a hop: the node goes where the hand is, what it is
 * joined to comes most of the way, and the far side of the form barely stirs.
 */
const HOME_K = 0.7;
/** One integration step per this many milliseconds of real time. */
const PER_STEP = 15;
/**
 * When the sheet is still.
 *
 * Compiz sums over its sixteen lattice points and stops under 0.5 of velocity
 * and 20 of force. Those are per-model numbers for a fixed lattice, so they are
 * divided by that lattice's size here and applied per node, which makes the
 * test the same whether the component is three nodes or three hundred.
 */
const STILL_VELOCITY = 0.5 / 16;
const STILL_FORCE = 20 / 16;

/** The keys reachable from this one, through the edges the frame draws. */
export function component(frame: Frame, from: string): Set<string> {
  const joined = new Map<string, string[]>();
  const join = (from: string, to: string): void => {
    const nearby = joined.get(from);
    if (nearby === undefined) joined.set(from, [to]);
    else nearby.push(to);
  };
  for (const edge of frame.edges) {
    join(edge.a, edge.b);
    join(edge.b, edge.a);
  }
  const found = new Set<string>();
  const queue = [from];
  while (queue.length > 0) {
    const key = queue.pop() as string;
    if (found.has(key)) continue;
    found.add(key);
    for (const next of joined.get(key) ?? []) if (!found.has(next)) queue.push(next);
  }
  return found;
}

/**
 * The sheet holding the grabbed node, ready to be pulled.
 *
 * It starts from where the nodes ARE, which is the layout plus whatever the
 * reader has already moved, so a second drag carries on from the first rather
 * than snapping back. Its springs rest at the LAYOUT's offsets, which is the
 * shape it returns to.
 */
export function meshOf(
  frame: Frame,
  grabbed: string,
  nudges: ReadonlyMap<string, Nudge>,
  deform = true,
  shown: ReadonlyMap<string, { readonly x: number; readonly y: number }> | null = null,
): Mesh {
  const inside = component(frame, grabbed);
  const at = new Map<string, number>();
  const masses: Mass[] = [];
  const rest = new Map<string, { x: number; y: number }>();
  for (const node of frame.nodes) {
    if (!inside.has(node.key) || at.has(node.key)) continue;
    const nudge = nudges.get(node.key);
    // Where the node is DRAWN, which part way through a step is not where the
    // layout puts it. A nudge is an offset from the drawing, so the sheet has
    // to rest on the drawing or letting go moves the node by however far the
    // step still had to travel.
    const home = shown?.get(node.key) ?? node;
    at.set(node.key, masses.length);
    masses.push({
      key: node.key,
      x: home.x + (nudge?.dx ?? 0),
      y: home.y + (nudge?.dy ?? 0),
      homeX: home.x + (nudge?.dx ?? 0),
      homeY: home.y + (nudge?.dy ?? 0),
      vx: 0,
      vy: 0,
      fx: 0,
      fy: 0,
      immobile: node.key === grabbed,
    });
    rest.set(node.key, { x: home.x, y: home.y });
  }
  const links: Link[] = [];
  for (const edge of frame.edges) {
    const a = at.get(edge.a);
    const b = at.get(edge.b);
    if (a === undefined || b === undefined) continue;
    const from = rest.get(edge.a) as { x: number; y: number };
    const to = rest.get(edge.b) as { x: number; y: number };
    links.push({ a, b, ox: to.x - from.x, oy: to.y - from.y });
  }
  return { masses, links, rest, held: at.get(grabbed) ?? -1, carry: 0, deform };
}

/** Put the grabbed node here. Everything joined to it comes after. */
export function aim(mesh: Mesh, x: number, y: number): void {
  const held = mesh.masses[mesh.held];
  if (held === undefined) return;
  held.x = x;
  held.y = y;
}

/**
 * Let the sheet catch up with the hand, and answer whether it is still moving.
 *
 * Compiz's loop exactly: every spring pushes both its ends by half the error in
 * their offset, then every mass takes one step under friction. The step is a
 * fixed 15 milliseconds of real time, carried between frames, so the motion is
 * the same on a slow frame as on a fast one.
 */
export function stepMesh(mesh: Mesh, ms: number): boolean {
  if (mesh.masses.length === 0) return false;
  // A tab that was in the background comes back to at most a quarter second of
  // catching up rather than a thousand steps in one frame.
  mesh.carry += Math.max(0, Math.min(250, ms));
  const steps = Math.floor(mesh.carry / PER_STEP);
  mesh.carry -= steps * PER_STEP;
  if (steps === 0) return true;
  let velocity = 0;
  let force = 0;
  for (let step = 0; step < steps; step += 1) {
    for (const link of mesh.links) {
      const a = mesh.masses[link.a] as Mass;
      const b = mesh.masses[link.b] as Mass;
      const dax = 0.5 * (b.x - a.x - link.ox);
      const day = 0.5 * (b.y - a.y - link.oy);
      a.fx += SPRING_K * dax;
      a.fy += SPRING_K * day;
      b.fx -= SPRING_K * dax;
      b.fy -= SPRING_K * day;
    }
    velocity = 0;
    force = 0;
    for (const one of mesh.masses) {
      if (one.immobile) {
        one.vx = 0;
        one.vy = 0;
        one.fx = 0;
        one.fy = 0;
        continue;
      }
      // Held to where it belongs as well as to its neighbours. This is the
      // whole of why picking a NODE up deforms the form instead of carrying it
      // off; picking the form up leaves it out, and the springs are then
      // satisfied by any rigid placement, so the whole of it comes.
      if (mesh.deform) {
        one.fx += HOME_K * (one.homeX - one.x);
        one.fy += HOME_K * (one.homeY - one.y);
      }
      one.fx -= FRICTION * one.vx;
      one.fy -= FRICTION * one.vy;
      one.vx += one.fx / MASS;
      one.vy += one.fy / MASS;
      one.x += one.vx;
      one.y += one.vy;
      velocity += Math.abs(one.vx) + Math.abs(one.vy);
      force += Math.abs(one.fx) + Math.abs(one.fy);
      one.fx = 0;
      one.fy = 0;
    }
  }
  const nodes = mesh.masses.length;
  return velocity > STILL_VELOCITY * nodes || force > STILL_FORCE * nodes;
}

/** How far each node of the sheet now sits from where the layout put it. */
export function offsetsOf(mesh: Mesh, into: Map<string, Nudge>): void {
  for (const one of mesh.masses) {
    const start = mesh.rest.get(one.key);
    if (start === undefined) continue;
    into.set(one.key, { dx: one.x - start.x, dy: one.y - start.y });
  }
}
