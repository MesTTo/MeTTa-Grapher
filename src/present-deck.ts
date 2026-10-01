/**
 * Purpose: make a deck of reductions from MeTTa programs, and write it as one
 *   self-contained HTML page a presenter opens in any browser with no server.
 * Assumes: Node, where the engine runs and the bundled faces are read from
 *   disk; `npm run build` has written build/browser/mettagrapher.min.js, the
 *   browser bundle `tools/bundle-browser.mjs` checks holds no Node API and no
 *   engine [source 2026-09-30T23:40:36+10:00: tools/bundle-browser.mjs
 *   `unexpected` and `FORBIDDEN`].
 * Guarantees: each program is reduced in an engine of its own and laid out as
 *   the `gif` command lays one out, under its own `(setting ...)` equations and
 *   the view asked for, so no program's space reaches the next
 *   (src/reduction-gif.ts `renderReductionGif`). The page carries its faces as
 *   `data:` URLs, the bundle inline and the deck as a codec packet written with
 *   `safeJson`, so opening the file is the whole of running it and nothing a
 *   program says can end the element it sits in [tested 2026-10-01T00:01:34+10:00:
 *   test/present.test.ts].
 * Fails when: a program refuses as `reduceProgram` refuses one, a view is not
 *   one of `OUTPUT_VIEWS`, there is no program, or the bundle is missing or
 *   carries a sequence that would end its script element; each throws saying
 *   which.
 * Owns resources: one engine at a time, disposed however its program ends.
 */

import { readFile } from "node:fs/promises";
import { engineHeads, readerTokens } from "./analysis.js";
import { FACES, learnHeads, learnTokens } from "./color.js";
import { open, quoted } from "./engine.js";
import { faceData } from "./fonts-node.js";
import { safeJson } from "./payload.js";
import type { Deck, Slide } from "./present.js";
import { OUTPUT_VIEWS, type OutputView } from "./settings.js";
import { escapeText } from "./svg.js";
import { fontFaceRules } from "./typefaces.js";
import { pack } from "./workspace/codec.js";
import { reduceProgram } from "./workspace/reduce.js";
import { layoutOf } from "./workspace/run.js";

/** One program a deck presents, under the name its slide shows. */
export interface DeckProgram {
  readonly name: string;
  readonly source: string;
}

/**
 * The programs as a deck: each reduced and laid out in an engine of its own,
 * in order. The view is the one asked for, else the first program's own
 * `(setting output view)`; the title is the one given, else the first
 * program's name.
 */
export async function deckOf(programs: readonly DeckProgram[], options: { readonly view?: OutputView; readonly title?: string } = {}): Promise<Deck> {
  if (programs.length === 0) throw new RangeError("a deck needs at least one program");
  if (options.view !== undefined && !(OUTPUT_VIEWS as readonly string[]).includes(options.view)) {
    throw new RangeError(`view must be one of ${OUTPUT_VIEWS.map((view) => quoted(view)).join(", ")}, got ${quoted(options.view)}`);
  }
  const slides: Slide[] = [];
  let language: Pick<Deck, "heads" | "tokens"> | null = null;
  for (const { name, source } of programs) {
    const engine = await open();
    try {
      // What the engine calls each head and how its reader reads each token
      // belong to the engine, not the program, so one engine's answer serves
      // every slide, as the workspace learns it once when its engine is ready.
      language ??= { heads: [...engineHeads(engine)], tokens: readerTokens(engine) };
      learnHeads(language.heads);
      learnTokens(language.tokens);
      const reduced = reduceProgram(engine, source);
      slides.push({ name, settings: reduced.settings, layout: layoutOf(reduced.frames, reduced.settings, reduced.settings.width) });
    } catch (failure) {
      throw new Error(`${name}: ${failure instanceof Error ? failure.message : String(failure)}`);
    } finally {
      engine.dispose();
    }
  }
  return { title: options.title ?? programs[0]!.name, view: options.view ?? slides[0]!.settings.gifView, ...language!, slides };
}

/** Sequences that would end the script element the bundle is pasted into. */
const ENDS_SCRIPT = ["</script", "<!--"] as const;

/**
 * The deck as one HTML document: its faces, the browser bundle, the deck as a
 * packet, and the call that presents it.
 */
export async function deckPage(deck: Deck): Promise<string> {
  const bundle = await readFile(new URL("../browser/mettagrapher.min.js", import.meta.url), "utf8").catch(() => {
    throw new Error("the browser bundle build/browser/mettagrapher.min.js is missing; run npm run build");
  });
  for (const ends of ENDS_SCRIPT) {
    if (bundle.includes(ends)) throw new Error(`the browser bundle carries ${JSON.stringify(ends)}, so it cannot be inlined`);
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeText(deck.title)}</title>
<style>
${fontFaceRules(FACES, faceData)}
:root { color-scheme: dark; }
html, body { margin: 0; height: 100%; overflow: hidden; }
</style>
</head>
<body>
<main id="deck"></main>
<script>${bundle}</script>
<script id="deck-packet" type="application/json">${safeJson(pack(deck))}</script>
<script>
globalThis.deck = mettagrapher.presentDeck(
  document.getElementById("deck"),
  mettagrapher.readDeck(JSON.parse(document.getElementById("deck-packet").textContent)),
);
</script>
</body>
</html>
`;
}
