/**
 * Purpose: the workspace, wired to an engine running in this page.
 * Assumes: the bundle carries TSMeTTa and its packaged runtime, which
 *   `tools/bundle-workspace.mjs` puts there.
 * Guarantees: one engine for the whole workspace and one SPACE per program, so
 *   a program's definitions and whatever its calls store belong to it alone and
 *   two programs on the same plane cannot answer each other's questions.
 * Fails when: the engine cannot boot, which is said on the page rather than
 *   left as a blank canvas.
 * Decides: the palette is taught ONCE, from the engine, before anything is
 *   drawn. `analysis.prepare` is what the Python does at the same point, and
 *   without it `bind!`, `add-atom` and `superpose` draw as plain symbols.
 */

import { engineHeads, readerTokens } from "../analysis.js";
import { learnHeads, learnTokens } from "../color.js";
import { open } from "../engine.js";
import { reduceWorkspace } from "./reduce.js";
import { start, type Bench } from "./app.js";
import { element } from "./dom.js";
import { OPENING } from "./examples.js";

/**
 * The one engine, as the PROMISE of it.
 *
 * Every program on the plane asks for the engine in the same tick, and a
 * `null` check around an `await` does not survive one: all twelve saw null,
 * all twelve booted, and eleven wasm instances were left unreferenced with the
 * last one winning. Caching the promise is what makes the boot happen once,
 * which is what every once-per-process helper does -- memoize on the CALL
 * rather than on the completion.
 */
let booting: Promise<Awaited<ReturnType<typeof open>>> | null = null;

function ready(): Promise<Awaited<ReturnType<typeof open>>> {
  booting ??= open()
    .then((booted) => {
      // Once per runtime, before a program is drawn: this is what tells the
      // drawing that `add-atom` is a control form rather than a name.
      learnHeads(engineHeads(booted));
      learnTokens(readerTokens(booted));
      return booted;
    })
    .catch((failure: unknown) => {
      // A remembered REJECTION would answer every later program with the first
      // failure, so a boot that could now succeed never would. Forgetting it
      // costs nothing here and is what makes a retry mean anything.
      booting = null;
      throw failure;
    });
  return booting;
}

const bench: Bench = {
  reduce: reduceWorkspace,
  engine: ready,
};

const root = document.getElementById("root");
if (root === null) throw new Error("the workspace page has no #root to start in");
// The upstream browser example disposes its runtime when the page leaves.
window.addEventListener("pagehide", () => {
  void booting?.then((engine) => engine.dispose(), () => {});
}, { once: true });

try {
  const app = start(root, bench);
  (globalThis as { workspaceApp?: unknown }).workspaceApp = app;
  for (const [name, source] of OPENING) app.add(name, source);
} catch (error) {
  root.append(
    element("div", { class: "ws-boot-failed" }, [
      `The workspace could not start: ${(error as Error).message}`,
    ]),
  );
  throw error;
}
