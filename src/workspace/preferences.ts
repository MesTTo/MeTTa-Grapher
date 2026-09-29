/**
 * Purpose: keep a reader's choices about the page itself, such as how they
 *   last exported, between visits, in this browser's local storage.
 * Assumes: a preference is the page's, never the program's: it is not written
 *   into a program's equations, a workspace session, a run or anything a
 *   program is shared as [source: ai-tmp/wt-light-mode/ai-tmp/ai-light-mode-design.md,
 *   "Preference and control", the boundary the theme preference keeps too].
 * Guarantees: `read` always answers a value `decode` accepted, the fallback
 *   when nothing is stored, and the fallback, with a problem reported once,
 *   when what is stored is not JSON or `decode` refuses it. When the browser
 *   will not let the page read or write its storage, the value is kept for
 *   this tab alone and the problem is reported once, never claimed saved
 *   [tested 2026-09-29T23:04:07+10:00: test/preferences.test.ts, 4 of 4].
 * Fails when: `decode` throws for a reason other than refusing a stored
 *   value; that is a fault in the caller, and it is thrown.
 * Guarded by: nothing needed: a page's scripts run on one thread, and another
 *   tab's write is only seen on the next `read`.
 */

/** The part of `Storage` a preference uses, so a test can hand it a stand-in. */
export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** A value a reader chose, kept under one key. */
export interface Preference<T> {
  /** What is stored, or the fallback. */
  read(): T;
  /** Keep this value. */
  write(value: T): void;
}

/** Thrown by a `decode` that refuses a stored value, with what was wrong with it. */
export class RefusedPreference extends Error {}

/** Every key this page stores under starts with this, so its own keys are told apart from any other page's on the origin. */
const PREFIX = "mettagrapher.";

/**
 * The browser's local storage, or null where the page may not touch it: a
 * browser refuses even the property's read when storage is blocked, with a
 * SecurityError [source: https://html.spec.whatwg.org/multipage/webstorage.html#dom-localstorage,
 * "If the request violates a policy decision ... throw a SecurityError"].
 */
export function pageStorage(): PreferenceStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * One preference: a key under the page's prefix, how a stored value is read
 * back, and what it is before anything was chosen.
 *
 * `decode` receives the parsed JSON and answers the value, or throws
 * `RefusedPreference` saying what is wrong with it. `problem` hears, once
 * each, that storage is unavailable or that a stored value was refused.
 */
export function preference<T>(
  key: string,
  decode: (stored: unknown) => T,
  fallback: T,
  storage: PreferenceStorage | null,
  problem: (message: string) => void,
): Preference<T> {
  const name = `${PREFIX}${key}`;
  let kept: T | undefined;
  const told = new Set<string>();
  const tell = (message: string): void => {
    if (told.has(message)) return;
    told.add(message);
    problem(message);
  };
  const unavailable = (error: unknown): void => {
    tell(`This browser is not letting the page keep your ${key} choices, so they last until this tab closes (${(error as Error).message}).`);
  };
  return {
    read() {
      if (kept !== undefined) return kept;
      if (storage === null) return fallback;
      let text: string | null;
      try {
        text = storage.getItem(name);
      } catch (error) {
        unavailable(error);
        return fallback;
      }
      if (text === null) return fallback;
      try {
        return decode(JSON.parse(text));
      } catch (error) {
        if (!(error instanceof SyntaxError) && !(error instanceof RefusedPreference)) throw error;
        tell(`Your saved ${key} choices could not be read, so the defaults are back (${error.message}).`);
        return fallback;
      }
    },
    write(value) {
      if (storage === null) {
        kept = value;
        tell(`This browser is not letting the page keep your ${key} choices, so they last until this tab closes.`);
        return;
      }
      try {
        storage.setItem(name, JSON.stringify(value));
        kept = undefined;
      } catch (error) {
        kept = value;
        unavailable(error);
      }
    },
  };
}
