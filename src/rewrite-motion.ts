/**
 * Purpose: share the departure and growth clocks of computed rewrites in both lanes.
 * Decides: consumed ink leaves in 45% of a step; produced ink opens in 70%.
 *   A 6% silhouette keeps the origin visible until the ink disappears [source
 *   2026-09-30T01:36:11+10:00: src/frames.ts absorb and emerge at a6cbe50;
 *   docs/journal/2026-09-04-transitions-that-say-what-the-rewrite-did.md].
 */
export const DEPARTURE = .45;

export function leaving(amount: number): number {
  return Math.max(0, 1 - amount / DEPARTURE);
}

/** Destruction reaches its origin exactly when it disappears. */
export function absorbing(amount: number, travel = amount) {
  return { opacity: leaving(amount), scale: Math.max(.06, leaving(amount)), travel: Math.max(0, Math.min(1, travel / DEPARTURE)) };
}

/** Creation starts at its origin even when the settled layout reflows. */
export function emerging(amount: number, travel = amount) {
  return { opacity: Math.min(1, amount * 1.4), scale: Math.max(.06, Math.min(1, amount / .7)),
    travel: Math.max(0, Math.min(1, travel / .7)) };
}
