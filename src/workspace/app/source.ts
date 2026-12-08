/**
 * Purpose: a program's source field: its text coloured and set in faces the way
 *   its drawing colours and sets them, laid out by the author's formatter when
 *   it is committed, and run once as the program's new source.
 * Guarantees: a source field is coloured by the engine's reader classes and
 *   heads as soon as the worker answers, a field built before then included
 *   [measured 2026-09-27T00:25:06+10:00:
 *   ai-tmp/ai-analysis-page-colours-ab.mjs, Factorial's numbers coloured at a
 *   median 979 ms after load, where 1323 ms when only its first run repainted
 *   them, 5 interleaved runs each]. Each piece of a source field is set in its
 *   role's face and stands over its character of the field in front of it
 *   [tested 2026-09-28T02:10:00+10:00: node tools/workspace-page.mjs --check,
 *   tools/workspace-typography.mjs].
 * Guarded by: one thread; a formatted source is written back only while the
 *   program and its source are the ones it was formatted from [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app/source.ts `sourceField`, its
 *   `settle`].
 * Decides: a comment's grey (`COMMENT`) and the five colours brackets cycle
 *   through by depth (`RAINBOW`), taken from the palette as every editor's
 *   rainbow brackets are [source 2026-10-01T00:57:08+10:00:
 *   src/workspace/app/source.ts `COMMENT` and `RAINBOW`].
 */

import { element, setFace } from "../dom.js";
import type { Program } from "../model.js";
import { ROLE_STYLES, faceOf } from "../../color.js";
import { pieces } from "../syntax.js";
import type { Workbench } from "./workbench.js";

/** The source part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createSource(ctx: Workbench) {
  /** What a comment is drawn in. The palette has no role for one: it is not part
   * of the program, and a colour that competed with the program would say it
   * was. */
  const COMMENT = "#6e7681";
  /**
   * The brackets, one colour per level of nesting, cycling.
   *
   * A bracket says where a form begins and ends and nothing else, so what a
   * reader needs from it is which LEVEL it is: matching a `)` to its `(` by
   * counting is the one thing reading nested source is bad at. Colouring by
   * depth is what every editor's rainbow-brackets does, and the cycle is short
   * on purpose -- eight would be eight colours nobody can tell apart, and the
   * levels that have to be told apart are the ones near each other.
   *
   * Taken from the palette so they belong with the rest of the drawing rather
   * than being a second scheme beside it, and none of them is a role's own
   * colour at full strength, so a bracket never reads as a node.
   */
  const RAINBOW = ["#8b949e", "#7ee787", "#d2a8ff", "#f2cc60", "#39c5cf"] as const;

  /**
   * A program's source, coloured the way its drawing is.
   *
   * A `<textarea>` cannot hold colour, so the coloured text is a `<pre>` behind
   * it and the field itself is transparent with a visible caret. Both are laid
   * out with the same font and padding, so the two agree character for
   * character; the mirror follows the field's scroll. That is how a code field
   * is coloured without a whole editor
   * [source: the overlay `react-simple-code-editor` and `highlight-within-textarea`
   *   both use; CodeJar's contenteditable is the other way and brings the
   *   caret bugs a contenteditable brings].
   *
   * The colours and faces are `ROLE_STYLES`, so a name is the same colour and
   * face in the text as in the drawing, and `roleOf` reads the engine's own
   * head surface: `if` is the yellow bold it is drawn in because the engine
   * says it is a control form. Every face advances the same, so a piece set in
   * its own face stays over the characters of the field in front of it; only
   * the spelling is the source's, never a glyph, for the same reason.
   */
  function sourceField(id: string, one: Program): HTMLElement {
    const mirror = element("pre", { class: "ws-ink", "aria-hidden": "true" });
    const field = element("textarea", { class: "ws-source", spellcheck: "false", "aria-label": "MeTTa source", autocapitalize: "off", autocomplete: "off" });
    field.value = one.source;
    const paint = (): void => {
      // Which names this program writes equations for, so a name it can DO is
      // the colour the drawing gives it. Read off the source being typed rather
      // than off the last run, or a name stays grey until the program is run
      // again.
      const functions = definedNames(field.value);
      mirror.replaceChildren(
        ...pieces(field.value, functions).map((piece) => {
          const part = element("span", {}, [piece.text]);
          part.style.color =
            piece.ink === "comment"
              ? COMMENT
              : piece.ink === "bracket"
                ? (RAINBOW[piece.depth % RAINBOW.length] as string)
                : ROLE_STYLES[piece.ink].fill;
          setFace(part, faceOf(piece.ink));
          return part;
        }),
        // A trailing newline is not a line to the browser unless something
        // follows it, and the mirror would then be one line shorter than the
        // field it is standing behind.
        document.createTextNode("\n"),
      );
    };
    paint();
    // Typing into a program stops it: a drawing that keeps moving under an
    // edit shows a run the source no longer says.
    field.addEventListener("input", () => {
      paint();
      ctx.transport.halt(id);
    });
    field.addEventListener("scroll", () => {
      mirror.scrollTop = field.scrollTop;
      mirror.scrollLeft = field.scrollLeft;
    });
    /**
     * The field's text becomes the program's source at once, so nothing typed
     * is lost to whatever comes next, a workspace switch included. The author's
     * formatter then lays that source out in the worker, where the engine
     * checks the layout reads as the same program (`formatSource`), and the
     * program runs once, on the laid-out text. A source typed or committed
     * while the worker answered stands as it is. In the field showing it, the
     * caret stays on the same character of code, counted without whitespace.
     */
    const settle = async (): Promise<void> => {
      const typed = field.value;
      if (typed !== one.source) {
        one.source = typed;
        one.stale = true;
        ctx.programs.find(id).edited = true;
        ctx.programs.find(id).resolved = null;
        ctx.transport.halt(id);
      }
      let formatted = typed;
      try { formatted = await ctx.bench.call("format", typed); }
      catch (error) { ctx.shell.notice(`The formatter could not run: ${(error as Error).message}`, "error"); }
      if (ctx.cards.get(id)?.program !== one || one.source !== typed) return;
      if (formatted !== typed) {
        one.source = formatted;
        one.stale = true;
        ctx.programs.find(id).edited = true;
        ctx.programs.find(id).resolved = null;
        // The field showing this program now, which a repaint may have made anew.
        const shown = ctx.cards.get(id)?.entry.querySelector<HTMLTextAreaElement>(".ws-source") ?? null;
        if (shown !== null && shown.value === typed) {
          const focused = document.activeElement === shown;
          const before = typed.slice(0, shown.selectionStart).replace(/\s/g, "").length;
          shown.value = formatted;
          // One pass: the caret goes just past the same count of non-space characters.
          let caret = 0;
          for (let seen = 0; caret < formatted.length && seen < before; caret += 1) if (!/\s/.test(formatted[caret]!)) seen += 1;
          if (focused) shown.setSelectionRange(caret, caret);
          ctx.painters.get(shown.parentElement as HTMLElement)?.();
        }
      }
      if (one.stale) ctx.programs.ensureRun(id);
    };
    // Shift+Alt+F formats, the binding VS Code gives Format Document, and
    // settles, since a value set by script raises no change event on leaving.
    field.addEventListener("keydown", (event) => {
      if (!(event.shiftKey && event.altKey && event.code === "KeyF")) return;
      event.preventDefault();
      void settle();
    });
    // Leaving an edited field makes it the source, formats it, then runs it.
    field.addEventListener("change", () => { void settle(); });
    const code = element("div", { class: "ws-code" }, [mirror, field]);
    ctx.painters.set(code, paint);
    return code;
  }

  /**
   * The names a program writes equations for, read off its SOURCE.
   *
   * `functionNames` reads them off a run, and a program being typed has not run
   * since the last keystroke. An equation opens `(= (name ...)` or `(= name`,
   * which is what this finds, and a name it misses is drawn as the symbol it
   * would have been drawn as anyway.
   */
  const DEFINES = /\(\s*=\s*\(?\s*([^\s()[\]{}";]+)/g;

  function definedNames(source: string): Set<string> {
    const found = new Set<string>();
    DEFINES.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = DEFINES.exec(source)) !== null) found.add(match[1] as string);
    return found;
  }

  return { sourceField };
}

/** What the source part offers the others. */
export type Source = ReturnType<typeof createSource>;
