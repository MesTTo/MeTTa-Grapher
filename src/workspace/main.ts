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
let minted = 0;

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

/**
 * What the plane opens with.
 *
 * A workspace with one program in it is a demonstration; a shelf of them is
 * somewhere to work. Each of these shows a different thing the drawing does --
 * a rule firing, a recursion, a run cut short, a fan and its collapse, a space
 * written and then read, a call that refuses while its neighbours carry on --
 * and every one is a program the test corpus already reduces, so the plane
 * cannot open on something that does not run
 * [source: test/fixtures/program-cases.json].
 */
const OPENING: readonly (readonly [string, string])[] = [
  [
    "a recursive call",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)",
  ],
  ["an equation firing", "(= (twice $x) (* 2 $x))\n!(twice 21)"],
  ["arithmetic", "!(+ 2 (* 2 20))"],
  [
    "a stored fact, then asked about",
    "(the-answer 42)\n!(match &self (the-answer $v) $v)",
  ],
  [
    "a fan and its collapse",
    "(= (colour red) warm)\n(= (colour blue) cool)\n" +
      "!(collapse (superpose ((colour red) (colour blue))))",
  ],
  [
    "one call writing for the next",
    "(base 1)\n!(add-atom &self (learned 7))\n!(match &self (learned $v) $v)",
  ],
  [
    "two spaces",
    "!(bind! &store (new-space))\n!(add-atom &store (kv key 7))\n" +
      "!(match &store (kv key $v) $v)",
  ],
  [
    "three calls in a row",
    "(the-answer 42)\n!(+ 1 2)\n!(+ 2 (* 2 20))\n!(match &self (the-answer $v) $v)",
  ],
  [
    "a branch that dies",
    "(= (choose) (superpose ((dead) live)))\n(= (dead) (empty))\n!(choose)",
  ],
  [
    "a call that refuses, and the rest carries on",
    "(the-answer 42)\n!(pick 5)\n!(+ 2 (* 2 20))",
  ],
  [
    "a longer recursion",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 5)",
  ],
  [
    "a program that sets its own bounds",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)\n" +
      "!(add-atom &pg-directives (= (setting evaluation max-steps) 3))\n!(fact 2)",
  ],
];

const root = document.getElementById("root");
if (root === null) throw new Error("the workspace page has no #root to start in");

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
