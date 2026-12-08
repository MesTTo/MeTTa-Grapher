/**
 * Purpose: the node editor: a node of an editable graph opened in place, in the
 *   node's own outline, colour and face, recoloured as it is typed by what the
 *   engine reads it as, and committed as a new source at the opening state or
 *   as the run carried on from the state it was opened at; and the press that
 *   steps over a call's head, or steps back into it, which writes the
 *   program's own `(setting evaluation step-over)` line and records it again.
 * Guarantees: the node editor opens on the atom's own text in the node's face
 *   [tested 2026-09-28T02:10:00+10:00: node tools/workspace-page.mjs --check,
 *   tools/workspace-typography.mjs].
 * Guarded by: one thread; an edit is taken in only while its program, source
 *   and run and the workspace's activation are the ones it was made against
 *   [source 2026-10-01T00:53:42+10:00: src/workspace/app/editing.ts `commit`].
 * Owns resources: one capture listener on the workspace's root, which commits
 *   an open editor when a press lands outside it, living with the tab [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app/editing.ts `attach`].
 */

import type { Atom } from "tsmetta";
import { element, setFace, svg } from "../dom.js";
import { drawingStep, stepDrawing } from "../model.js";
import { ROLE_STYLES, atomRole, type NodeRole } from "../../color.js";
import { functionNames } from "../../graph-frames.js";
import { text } from "../../engine.js";
import { CHAR_W, MIN_W, NODE_FONT, NODE_H, PAD_X, textUnits } from "../../layout.js";
import { SHAPE_POINTS, labelX, pointsAttr, sampleShape } from "../../shapes.js";
import type { TraceNode } from "../../graph.js";
import { type Drawn, drawnAt, onScreen } from "../edit.js";
import { restoreRun } from "../run.js";
import type { Workbench } from "./workbench.js";

/** The editing part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createEditing(ctx: Workbench) {
  let editor: HTMLElement | null = null;
  let finishEditor: (() => void) | null = null;

  function closeEditor(): void {
    const open = editor;
    // Cleared FIRST: removing the input blurs it, and the blur handler comes
    // back here. Without this the second pass would try to remove a node that
    // is no longer anyone's child, and the commit it interrupted never runs.
    editor = null;
    finishEditor = null;
    open?.remove();
  }

  /**
   * What the drawing will call this text, asked of the ENGINE that will parse it.
   *
   * Not a pattern kept here, and not `roleOf` over the text: parsing the token
   * is the same question the commit is about to ask, and `atomRole` is the same
   * answer the drawing uses, so what is being typed looks like what it will
   * become.
   *
   * A name this program writes equations for is a function, which `graph.ts`
   * decides the same way for the same reason.
   */
  function typedRole(
    atom: Atom | null,
    functions: ReadonlySet<string>,
  ): NodeRole | null {
    if (atom === null) return null;
    const role = atomRole(atom);
    return role === "symbol" && functions.has(text(atom)) ? "function" : role;
  }

  /**
   * The editor IS the node.
   *
   * Not a bar floating over the drawing. A node of the same outline, colour and
   * size, in the node's own place, with the caret inside it. The outline comes
   * from `sampleShape`, the same function the drawing samples, so what is typed
   * into is what was pointed at -- and because the outline is resampled on every
   * keystroke, a `+` typed over a number turns from a pill into an operator while
   * the reader watches, which is what a role IS.
   */
  function openEditor(id: string, view: Drawn, node: TraceNode): void {
    closeEditor();
    const at = drawnAt(node, view);
    const where = at === null ? null : onScreen(view, at);
    if (where === null) return;
    const functions = functionNames(view.run.semantic);
    let parsed: Atom | null = null;
    let role: NodeRole = (node.role as NodeRole | undefined) ?? "symbol";
    // Client coordinates into the canvas's own: the editor is a child of the
    // canvas, which begins after the program list, so a page position put it a
    // sidebar's width to the right of the node it belongs to.
    const room = ctx.canvas.getBoundingClientRect();
    const scale = where.scale * (node.scale ?? 1);
    const outline = svg("polygon", { "stroke-width": "1.6" });
    const sheet = svg("svg", { class: "ws-node-shape", preserveAspectRatio: "none" }, [outline]);
    // The atom's own text, which is what an edit writes back: the drawn label
    // may be shortened or in a notation the program does not spell, `λ` for
    // `|->`, and writing that back would change the program. A node with no
    // text of its own, a list, starts from what it draws.
    const own = node.name !== undefined && node.name !== "" ? node.name : node.text;
    const input = element("input", {
      class: "ws-node-input",
      value: own,
      spellcheck: "false",
    });
    const box = element("div", { class: "ws-node-editor" }, [sheet, input]);
    box.style.left = `${where.x - room.left}px`;
    box.style.top = `${where.y - room.top}px`;

    /** Draw the editor as the node its text would be drawn as, right now. */
    const dress = (): void => {
      const said = input.value;
      role = typedRole(parsed, functions) ?? role;
      const style = ROLE_STYLES[role];
      // `layout.nodeWidth` measures the SHORTENED label, because a drawn node
      // is not allowed to grow without bound. An editor is: it is holding the
      // whole text, and it has to be wide enough to show what is being typed.
      const width = Math.max(MIN_W, textUnits(said) * CHAR_W + PAD_X);
      box.style.width = `${width * scale}px`;
      box.style.height = `${NODE_H * scale}px`;
      sheet.setAttribute("viewBox", `${-width / 2} ${-NODE_H / 2} ${width} ${NODE_H}`);
      const points = sampleShape(role, width, SHAPE_POINTS);
      outline.setAttribute("points", pointsAttr(points));
      // Typed where its node draws its label: the middle of the room its
      // outline leaves it.
      input.style.transform = `translateX(${labelX(points) * scale}px)`;
      outline.setAttribute("fill", style.fill);
      outline.setAttribute("stroke", style.border);
      outline.setAttribute("stroke-opacity", String(style.borderOpacity));
      input.style.color = style.text;
      input.style.fontSize = `${NODE_FONT * scale}px`;
      setFace(input, style.face);
    };
    dress();
    ctx.canvas.append(box);
    editor = box;
    const finish = (): void => {
      if (editor !== box) return;
      const said = input.value;
      closeEditor();
      if (said !== own) void commit(id, node, said);
    };
    finishEditor = finish;
    input.focus();
    input.select();
    // As it is typed, not after it is committed.
    const read = (): void => {
      const said = input.value;
      parsed = null;
      dress();
      void ctx.bench.call("forms", said).then((forms) => {
        if (editor !== box || input.value !== said) return;
        parsed = forms.length === 1 ? forms[0]!.atom : null;
        dress();
      }, () => { /* A half-written token retains its previous colour until committed. */ });
    };
    input.addEventListener("input", read);
    // And once the engine is at hand, which it already is by the time anyone
    // has a drawing to point at.
    read();
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" && event.key !== "Enter") return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === "Escape") closeEditor();
      else finish();
    });
    input.addEventListener("blur", finish);
  }

  /**
   * What a changed node does to the run.
   *
   * At the opening state the frontier IS the program, so the edit rewrites the
   * source and it runs again from the start. At any later settled state the
   * reduction had already reached something, and everything up to there
   * happened: those states are kept and the edited one is reduced onward, which
   * is what "carry on from here" means.
   */
  async function commit(id: string, node: TraceNode, said: string): Promise<void> {
    const card = ctx.programs.find(id);
    const one = card.program;
    closeEditor();
    if (one.run === null) return;
    // An edit stops the program, whatever answers it.
    ctx.transport.halt(id);
    const original = one.source, before = one.run, revision = ctx.activation;
    const step = drawingStep(one.run, one.cursor);
    try {
      const change = await ctx.bench.call("edit", { source: original, run: { semantic: before.semantic } }, step, node, said);
      const { layout, diagnostics, fragments } = await ctx.bench.call("reduce", change.source, ctx.law);
      if (ctx.cards.get(id) !== card || one.source !== original || one.run !== before || ctx.activation !== revision) return;
      if (change.whole) {
        one.source = change.source;
        one.run = restoreRun(layout);
        // A new program: it opens on its result, which Play replays from the start.
        one.cursor = one.run.count - 1;
      } else {
        const kept = one.run.semantic.slice(0, change.keep);
        const combined = await ctx.bench.call("layout", [...kept, ...layout.semantic], ctx.law);
        if (ctx.cards.get(id) !== card || one.source !== original || one.run !== before || ctx.activation !== revision) return;
        one.run = restoreRun(combined);
        one.cursor = stepDrawing(one.run, change.keep);
      }
      one.error = null;
      one.diagnostics = diagnostics;
      card.fragments = fragments;
      ctx.drawing.paintFragments(card);
      card.shown = -1;
      card.drawn = "";
    } catch (error) {
      if (ctx.cards.get(id) !== card || one.source !== original || one.run !== before || ctx.activation !== revision) return;
      one.error = (error as Error).message;
      ctx.shell.notice(`${one.name}: ${one.error}`, "error");
    }
    ctx.sidebar.paintEntry(id);
    ctx.drawing.paintProgram(id);
  }

  /**
   * Step over the call whose head was pressed, or step into it again.
   *
   * The program says which heads it steps over, so this writes its own
   * `(setting evaluation step-over)` line and records the program again: what a
   * call draws is decided as the record is read, and nothing on the page can
   * fold a step the run has already been drawn from.
   *
   * The drawing stays at the step it was at, so the press is seen where it
   * happened rather than at the end of the run.
   */
  async function stepOver(id: string, node: TraceNode): Promise<void> {
    const card = ctx.programs.find(id);
    const one = card.program;
    closeEditor();
    if (one.run === null) return;
    ctx.transport.halt(id);
    const original = one.source, before = one.run, revision = ctx.activation;
    const step = drawingStep(before, one.cursor);
    try {
      const change = await ctx.bench.call("stepOver", { source: original, run: { semantic: before.semantic } }, step, node);
      const { layout, diagnostics, fragments } = await ctx.bench.call("reduce", change.source, ctx.law);
      if (ctx.cards.get(id) !== card || one.source !== original || one.run !== before || ctx.activation !== revision) return;
      one.source = change.source;
      one.run = restoreRun(layout);
      one.cursor = stepDrawing(one.run, Math.min(step, one.run.semantic.length - 1));
      one.error = null;
      one.diagnostics = diagnostics;
      card.fragments = fragments;
      ctx.drawing.paintFragments(card);
      card.shown = -1;
      card.drawn = "";
      ctx.shell.notice(change.stepping
        ? `${change.head} is stepped over, so its call answers in one step`
        : `${change.head} is stepped into again, so its equation body is drawn`, "word");
    } catch (error) {
      if (ctx.cards.get(id) !== card || one.source !== original || one.run !== before || ctx.activation !== revision) return;
      one.error = (error as Error).message;
      ctx.shell.notice(`${one.name}: ${one.error}`, "error");
    }
    ctx.sidebar.paintEntry(id);
    ctx.drawing.paintProgram(id);
  }

  /**
   * The part's share of putting the workspace together: start() runs it once every part is made, in the order
   * the parts attach, which is the order their statements must run in.
   */
  function attach(): void {
    // Canvas gestures prevent the browser's default focus change. Dismiss before
    // that handler runs, so an outside click works even when it starts a pan.
    ctx.root.addEventListener("pointerdown", event => {
      if (editor !== null && !editor.contains(event.target as Node)) finishEditor?.();
    }, { capture: true });
  }

  return { closeEditor, openEditor, stepOver, attach };
}

/** What the editing part offers the others. */
export type Editing = ReturnType<typeof createEditing>;
