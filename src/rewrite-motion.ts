/**
 * Purpose: share the departure and arrival clocks of computed rewrites in both lanes.
 * Decides: consumed ink leaves in 45% of a step; produced ink opens in 70%
 *   [source 2026-09-30T01:36:11+10:00: src/frames.ts absorb and emerge at a6cbe50;
 *   docs/journal/2026-09-04-transitions-that-say-what-the-rewrite-did.md].
 *   How big ink is on the way is each lane's: the graph lane shrinks a node it
 *   absorbs into a surviving parent and grows one out of a surviving origin, a
 *   6% silhouette keeping the origin visible until the ink disappears, and
 *   neither lane changes the size of ink a rewrite turns into its answer
 *   [reported 2026-09-30 13:52 and 14:02: "it squishes in just to squish back
 *   out, rather than morphing to the new result"].
 */
export const DEPARTURE = .45;
/** The share of a step produced ink takes to arrive. */
export const ARRIVAL = .7;

/** How much of consumed ink is still drawn. */
export function leaving(amount: number): number {
  return Math.max(0, 1 - amount / DEPARTURE);
}

/** How much of produced ink is drawn yet. */
export function appearing(amount: number): number {
  return Math.min(1, amount * 1.4);
}

/** How far consumed ink has gone toward where it is taken, reaching it exactly when it disappears. */
export function departed(travel: number): number {
  return Math.max(0, Math.min(1, travel / DEPARTURE));
}

/** How far produced ink has come from where it was made, even when the settled layout reflows. */
export function arrived(travel: number): number {
  return Math.max(0, Math.min(1, travel / ARRIVAL));
}

/** How big a node the graph absorbs into a surviving parent still is: it shrinks as it fades. */
export function shrinking(amount: number): number {
  return Math.max(.06, leaving(amount));
}

/** How big a node the graph grows out of a surviving origin is yet. */
export function growing(amount: number): number {
  return Math.max(.06, Math.min(1, amount / ARRIVAL));
}
