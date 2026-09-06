/**
 * Purpose: the lag that makes a dragged thing feel like it is made of
 *   something, rather than teleporting to the cursor.
 * Assumes: a caller integrates with the frame's own elapsed time.
 * Guarantees: stable at any timestep. The integration is sub-stepped to a fixed
 *   interval, so a tab that was in the background for a second does not throw
 *   the spring across the canvas when it comes back.
 * Fails when: never. A non-finite target is ignored rather than poisoning the
 *   state with NaN, because one NaN in a position removes the element from the
 *   page and there is nothing on screen to say why.
 * Decides: mass-spring with friction, which is the model Compiz's wobbly
 *   windows use, rather than a canned easing curve. An easing curve cannot
 *   overshoot on release or carry momentum through a direction change, and
 *   both are what the effect is.
 * [source: Compiz wobbly plugin, a spring lattice with friction and spring
 *   constant integrated at a fixed timestep; the defaults there are friction 3
 *   and spring K 8, which is where the constants below start]
 */

/** One axis of lag: where it is, and how fast it is going there. */
export interface Spring {
  value: number;
  velocity: number;
}

/** How hard it is pulled to the target, and how quickly that motion dies. */
export interface Law {
  readonly stiffness: number;
  readonly friction: number;
}

/** What a dragged program card follows. Loose enough to see, tight enough to aim. */
export const CARD_LAW: Law = { stiffness: 190, friction: 19 };

/** The integration step, in seconds. Small enough that stiff laws stay stable. */
const STEP = 1 / 240;
/** Past this the spring is at rest and is snapped, so it stops asking to redraw. */
const REST = 0.01;

export function spring(value: number): Spring {
  return { value, velocity: 0 };
}

/**
 * One frame of motion toward a target.
 *
 * Semi-implicit Euler, sub-stepped: the velocity is updated first and the
 * position with the NEW velocity, which is what keeps a stiff spring from
 * gaining energy the way the explicit form does.
 */
export function follow(state: Spring, target: number, seconds: number, law: Law): boolean {
  if (!Number.isFinite(target)) return false;
  let left = Math.max(0, Math.min(0.25, seconds));
  while (left > 0) {
    const step = Math.min(STEP, left);
    left -= step;
    const force = (target - state.value) * law.stiffness - state.velocity * law.friction;
    state.velocity += force * step;
    state.value += state.velocity * step;
  }
  if (Math.abs(target - state.value) < REST && Math.abs(state.velocity) < REST) {
    state.value = target;
    state.velocity = 0;
    return false;
  }
  // Whether it is still going is a question about the STATE, not about whether
  // THIS call integrated anything. A frame that supplies no time -- the first
  // one after the loop wakes, because a browser hands `requestAnimationFrame` a
  // timestamp from when the frame BEGAN, which can precede the moment the loop
  // was woken -- used to answer "at rest" with the card three thousand units
  // from where it belonged, and the loop stopped there. The plane opened with
  // all twelve drawings at the place the first one was put and stayed that way
  // until something else woke it [measured 2026-09-06: `costs.stepped.count`
  // stuck at 1 through 800 ms of a page that was drawing nothing].
  return true;
}

/** Two axes of the same lag, which is what a position needs. */
export interface Wobble {
  readonly x: Spring;
  readonly y: Spring;
}

export function wobble(x: number, y: number): Wobble {
  return { x: spring(x), y: spring(y) };
}

/** One frame of motion toward a point. Answers whether anything moved. */
export function follows(
  state: Wobble,
  x: number,
  y: number,
  seconds: number,
  law: Law,
): boolean {
  const movedX = follow(state.x, x, seconds, law);
  const movedY = follow(state.y, y, seconds, law);
  return movedX || movedY;
}

/**
 * The transform a lagging card is drawn with.
 *
 * The card is drawn where the spring has got to, and LEANS by how far it still
 * has to go: the trailing edge skews back and the leading edge stretches, which
 * is the whole of what makes a window look like it is made of cloth. The lean
 * is clamped, because a throw across the canvas would otherwise fold the card
 * inside out.
 */
export function leaning(state: Wobble, x: number, y: number): string {
  const dx = Math.max(-90, Math.min(90, x - state.x.value));
  const dy = Math.max(-90, Math.min(90, y - state.y.value));
  const skewX = -dx * 0.09;
  const skewY = -dy * 0.09;
  const stretch = 1 + Math.min(0.06, Math.hypot(dx, dy) / 1600);
  return (
    `${centred(state.x.value, state.y.value)} ` +
    `skew(${skewX.toFixed(3)}deg, ${skewY.toFixed(3)}deg) ` +
    `scale(${stretch.toFixed(4)}, ${(2 - stretch).toFixed(4)})`
  );
}

/**
 * A transform that puts an element's CENTRE at a point.
 *
 * The percentage resolves against the element's own box, so a drawing that
 * changes size stays where it was put rather than growing away from it.
 */
export function centred(x: number, y: number): string {
  return `translate(calc(${x.toFixed(2)}px - 50%), calc(${y.toFixed(2)}px - 50%))`;
}
