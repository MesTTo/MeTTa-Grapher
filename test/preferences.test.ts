/**
 * Purpose: hold the page's preference store to what it promises when the
 *   browser's storage works, when what it holds cannot be read, and when the
 *   browser will not let the page use it at all.
 * Assumes: a stand-in for `Storage` is enough, since `preference` touches only
 *   `getItem`, `setItem` and `removeItem`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { preference, RefusedPreference, type PreferenceStorage } from "../src/workspace/preferences.js";

/** A storage that keeps strings in a map, or refuses every use with `refusal`. */
function storage(refusal: Error | null = null): PreferenceStorage & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  const guard = (): void => {
    if (refusal !== null) throw refusal;
  };
  return {
    kept,
    getItem: (key) => (guard(), kept.get(key) ?? null),
    setItem: (key, value) => (guard(), void kept.set(key, value)),
    removeItem: (key) => (guard(), void kept.delete(key)),
  };
}

/** A number from 1 to 9, refusing anything else by name. */
const digit = (stored: unknown): number => {
  if (typeof stored === "number" && Number.isInteger(stored) && stored >= 1 && stored <= 9) return stored;
  throw new RefusedPreference(`${JSON.stringify(stored)} is not a digit`);
};

test("nothing kept reads as the fallback; a value written reads back, under the page's own key", () => {
  const store = storage();
  const heard: string[] = [];
  const kept = preference("digit", digit, 5, store, (message) => heard.push(message));
  assert.equal(kept.read(), 5);
  kept.write(7);
  assert.equal(kept.read(), 7);
  assert.equal(store.kept.get("mettagrapher.digit"), "7");
  // Another tab's write is what the next read answers.
  store.kept.set("mettagrapher.digit", "3");
  assert.equal(kept.read(), 3);
  assert.deepEqual(heard, []);
});

test("a kept value that is not JSON, or that decode refuses, reads as the fallback and is said once", () => {
  for (const [text, said] of [["{not json", /could not be read/], ["42", /42 is not a digit/]] as const) {
    const store = storage();
    store.kept.set("mettagrapher.digit", text);
    const heard: string[] = [];
    const kept = preference("digit", digit, 5, store, (message) => heard.push(message));
    assert.equal(kept.read(), 5);
    assert.equal(kept.read(), 5);
    assert.equal(heard.length, 1, `said ${heard.length} times`);
    assert.match(heard[0] as string, said);
    // Choosing again replaces what could not be read.
    kept.write(2);
    assert.equal(kept.read(), 2);
  }
});

test("a browser that refuses storage keeps the value for this tab, and says so once", () => {
  const heard: string[] = [];
  const kept = preference("digit", digit, 5, storage(new Error("The operation is insecure.")), (message) => heard.push(message));
  assert.equal(kept.read(), 5);
  kept.write(8);
  assert.equal(kept.read(), 8);
  kept.write(9);
  assert.equal(kept.read(), 9);
  assert.equal(heard.length, 1);
  assert.match(heard[0] as string, /last until this tab closes \(The operation is insecure\.\)/);

  const none: string[] = [];
  const unavailable = preference("digit", digit, 5, null, (message) => none.push(message));
  assert.equal(unavailable.read(), 5);
  unavailable.write(4);
  assert.equal(unavailable.read(), 4);
  assert.equal(none.length, 1);
});

test("a decode that fails for any other reason is a fault, and is thrown", () => {
  const store = storage();
  store.kept.set("mettagrapher.digit", "1");
  const kept = preference("digit", () => { throw new TypeError("broken decoder"); }, 5, store, () => undefined);
  assert.throws(() => kept.read(), /broken decoder/);
});
