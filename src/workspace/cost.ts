/**
 * Purpose: say where a workspace's frame time goes, so a slow plane is
 *   diagnosed rather than guessed at.
 * Assumes: `performance.now`, which every runtime that can run this has.
 * Guarantees: measuring costs one `performance.now` pair per measured call and
 *   nothing else; the counters are plain numbers a reader or a test can read at
 *   any moment, and reading them never changes them.
 * Fails when: never.
 * Decides: the phases are the ones a workspace can actually do something about
 *   -- building a drawing, writing it to the page, and the loop around both --
 *   rather than a general profiler. A phase's own time excludes the phases
 *   nested inside it, so the three add up.
 */

/** One phase: how many times it ran and how long it took in all. */
export interface Phase {
  count: number;
  ms: number;
}

/** Where a workspace's time goes. */
export interface Costs {
  /** Drawings built: interpolated, laid out and written as markup. */
  readonly built: Phase;
  /** Drawings answered from what was already built. */
  readonly reused: Phase;
  /** Markup written into the page. */
  readonly painted: Phase;
  /** Turns of the animation loop, without the two phases above. */
  readonly stepped: Phase;
  /**
   * Waiting for the engine: wall time from the first request to its arrival,
   * charged once. Every program on the plane asks in the same tick and every
   * wait overlaps the one boot, so charging each would count it twelve times.
   */
  readonly booted: Phase;
  /** A program reduced, traced and made into a run, its own time and nothing else's. */
  readonly reduced: Phase;
}

export function costs(): Costs {
  return {
    built: { count: 0, ms: 0 },
    reused: { count: 0, ms: 0 },
    painted: { count: 0, ms: 0 },
    stepped: { count: 0, ms: 0 },
    booted: { count: 0, ms: 0 },
    reduced: { count: 0, ms: 0 },
  };
}

/**
 * Run something and charge it to a phase.
 *
 * Nested phases are subtracted from the one they are inside, so `stepped` is
 * the loop's own cost rather than the cost of everything the loop did. `spent`
 * carries what the innermost phases have taken since the enclosing one opened.
 */
let spent = 0;

export function charge<T>(phase: Phase, run: () => T): T {
  const outer = spent;
  spent = 0;
  const at = performance.now();
  try {
    return run();
  } finally {
    const took = performance.now() - at - spent;
    phase.count += 1;
    phase.ms += took;
    spent = outer + took;
  }
}

/**
 * Run something asynchronous and charge the wait to a phase.
 *
 * Not `charge`: that subtracts nested phases through one module-level `spent`,
 * which only means something while the stack is the same, and an `await`
 * gives the stack up. The wait is charged whole, including whatever else ran
 * in the meantime, because the wait is what is being asked about -- so it is
 * for a wait nothing else overlaps, and overlapping waits are charged once.
 */
export async function awaited<T>(phase: Phase, run: () => Promise<T>): Promise<T> {
  const at = performance.now();
  try {
    return await run();
  } finally {
    phase.count += 1;
    phase.ms += performance.now() - at;
  }
}

/** The counters back at zero, so a measurement covers a known stretch. */
export function clearCosts(all: Costs): void {
  for (const phase of [all.built, all.reused, all.painted, all.stepped, all.booted, all.reduced]) {
    phase.count = 0;
    phase.ms = 0;
  }
}
