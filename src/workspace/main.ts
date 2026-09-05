/**
 * Purpose: the workspace, wired to an engine running in this page.
 * Assumes: the bundle carries metta-node and the MeTTa Kernel snapshot, which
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
import { programReduction } from "../program.js";
import { start, type Bench } from "./app.js";
import { element } from "./dom.js";

let engine: Awaited<ReturnType<typeof open>> | null = null;
let minted = 0;

async function ready(): Promise<NonNullable<typeof engine>> {
  if (engine === null) {
    const booted = await open();
    // Once per runtime, before a program is drawn: this is what tells the
    // drawing that `add-atom` is a control form rather than a name.
    learnHeads(engineHeads(booted));
    learnTokens(readerTokens(booted));
    engine = booted;
  }
  return engine;
}

const bench: Bench = {
  async reduce(source) {
    const one = await ready();
    minted += 1;
    // A space of its own per RUN, not per program: a program that is edited and
    // run again starts from what it says now rather than from what the last run
    // of it left behind.
    const space = one.space(`&ws-${minted}`);
    space.clear();
    const walked = programReduction(one, space, source);
    if (walked.frames.length === 0) {
      throw new RangeError(
        walked.refusals[0] ?? "nothing in this program reduces, so there is nothing to draw",
      );
    }
    return walked.frames;
  },
  engine: ready,
};

const root = document.getElementById("root");
if (root === null) throw new Error("the workspace page has no #root to start in");

try {
  const app = start(root, bench);
  (globalThis as { workspaceApp?: unknown }).workspaceApp = app;
  // One program to open on, so the plane is not blank the first time. A
  // recursive call is the smallest program that shows what the workspace is
  // for: it fires an equation, it grows, and it collects one answer.
  app.add(
    "a recursive call",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)",
  );
} catch (error) {
  root.append(
    element("div", { class: "ws-boot-failed" }, [
      `The workspace could not start: ${(error as Error).message}`,
    ]),
  );
  throw error;
}
