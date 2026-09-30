/**
 * Purpose: the program list's rows: each program's row (its gutter, which shows
 *   and hides the program, its name, its follow lock, and for the open row its
 *   source field and transport, for the others one line of what it says), which
 *   program is selected, and putting the programs in another order by dragging
 *   their rows.
 * Guarantees: selected sidebar titles expand to show every line [tested
 *   2026-09-27T06:50:15+10:00: node tools/workspace-page.mjs --check, which
 *   runs tools/workspace-interactions.mjs, tools/workspace-transitions.mjs and
 *   tools/workspace-presentation.mjs].
 * Decides: `LIFTED`, the 4 screen pixels a press on a row travels before it
 *   drags the row [source 2026-10-01T00:57:08+10:00:
 *   src/workspace/app/sidebar.ts `LIFTED`].
 */

import { element } from "../dom.js";
import { icon } from "../icons.js";
import type { Workbench } from "./workbench.js";

/** The sidebar part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createSidebar(ctx: Workbench) {
  /** How far a press has to travel before it is a drag rather than a press. */
  const LIFTED = 4;

  /**
   * Drag a row up or down to put the programs in another order.
   *
   * The row stays in the list and is translated, and when its middle crosses a
   * neighbour's the two swap in the DOM; the baseline is shifted by that
   * neighbour's height at the same moment, so the row does not jump when its
   * own slot moves under it. That is how a sortable list is built without
   * cloning the row or measuring the whole list on every move
   * [source: the swap-on-midpoint rule every drag-and-drop sorter uses; SortableJS
   *   and dnd-kit both decide the same way].
   *
   * A press on a control inside a row is a press on that control. Only a press
   * on the row itself, that then travels, is a drag.
   */
  function reorderable(rows: HTMLElement): void {
    let held: { row: HTMLElement; startY: number; moved: boolean } | null = null;
    rows.addEventListener("pointerdown", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest("button, label, input, textarea") !== null) return;
      const row = target.closest<HTMLElement>(".ws-card");
      if (row === null) return;
      held = { row, startY: event.clientY, moved: false };
    });
    rows.addEventListener("pointermove", (event) => {
      if (held === null) return;
      const away = event.clientY - held.startY;
      if (!held.moved) {
        if (Math.abs(away) < LIFTED) return;
        held.moved = true;
        held.row.classList.add("ws-lifted");
        ctx.input.capture(event, rows);
      }
      held.row.style.transform = `translateY(${event.clientY - held.startY}px)`;
      const box = held.row.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const before = held.row.previousElementSibling as HTMLElement | null;
      const after = held.row.nextElementSibling as HTMLElement | null;
      if (before !== null && middle < before.getBoundingClientRect().top + before.offsetHeight / 2) {
        rows.insertBefore(held.row, before);
        held.startY -= before.offsetHeight;
      } else if (
        after !== null &&
        middle > after.getBoundingClientRect().top + after.offsetHeight / 2
      ) {
        rows.insertBefore(after, held.row);
        held.startY += after.offsetHeight;
      }
      held.row.style.transform = `translateY(${event.clientY - held.startY}px)`;
    });
    const drop = (): void => {
      if (held === null) return;
      const row = held.row;
      const moved = held.moved;
      held = null;
      row.style.transform = "";
      row.classList.remove("ws-lifted");
      if (moved) ordered();
    };
    rows.addEventListener("pointerup", drop);
    rows.addEventListener("pointercancel", drop);
    ctx.cancelInputs.add(drop);
  }

  /** Take the programs into the order their rows are now in. */
  function ordered(): void {
    const places = new Map<string, number>();
    [...ctx.list.children].forEach((row, at) => {
      const id = (row as HTMLElement).dataset["id"];
      if (id !== undefined) places.set(id, at);
    });
    ctx.workspace.programs.sort(
      (left, right) =>
        (places.get(left.id) ?? 0) - (places.get(right.id) ?? 0),
    );
    numberEntries();
  }

  /** Renumber only when membership or ordering changes. Time: O(P) rows. */
  function numberEntries(): void {
    ctx.workspace.programs.forEach((one, index) => {
      ctx.programs.find(one.id).entry.querySelector(".ws-index")!.textContent = String(index + 1);
    });
  }

  /**
   * One row of the list.
   *
   * The row is a row, not a plate: a gutter saying which program this is and
   * whether it is showing, then its name, then what it says. Everything a
   * program can be TOLD is on the row being read and nowhere else, so a list of
   * twenty programs is twenty names rather than twenty control panels.
   */
  function paintEntry(id: string): void {
    const card = ctx.programs.find(id);
    const one = card.program;
    const entry = card.entry;
    const open = ctx.workspace.selected === id;
    entry.replaceChildren();
    entry.classList.toggle("ws-selected", open);
    entry.classList.toggle("ws-failed", one.error !== null);
    entry.classList.toggle("ws-hidden-program", !one.visible);

    // The gutter is the visibility control, which is where a graphing
    // calculator puts it: the mark beside a thing is what turns that thing on.
    const gutter = element("button", {
      type: "button",
      class: "ws-gutter",
      title: one.visible ? "Hide this program" : "Show this program",
      "aria-label": one.visible ? "Hide this program" : "Show this program",
    });
    const at = ctx.workspace.programs.findIndex((each) => each.id === id) + 1;
    gutter.append(element("span", { class: "ws-index" }, [String(at)]));
    gutter.append(icon(one.visible ? "eye" : "eye-off", 14));
    gutter.addEventListener("click", () => {
      if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) {
        ctx.input.release(new PointerEvent("pointercancel", { pointerId: ctx.gesture.pointer }));
      }
      one.visible = !one.visible;
      paintEntry(id);
      ctx.drawing.paintProgram(id);
    });

    const name = open ? element("textarea", { class: "ws-name", rows: "1", spellcheck: "false", "aria-label": "Program title" }) :
      element("input", { class: "ws-name", spellcheck: "false", "aria-label": "Program title" });
    name.value = one.name;
    name.addEventListener("input", () => {
      one.name = name.value;
      if (name instanceof HTMLTextAreaElement) fitTitle(name);
    });
    const lock = ctx.shell.pressable(
      one.locked ? "lock" : "lock-open",
      one.locked ? "Stop following this program" : "Follow this program while it plays",
      () => {
        const wanted = !one.locked;
        // One at a time: focus is the camera, and the camera is the workspace's.
        for (const other of ctx.workspace.programs) other.locked = false;
        one.locked = wanted;
        for (const other of ctx.workspace.programs) paintEntry(other.id);
        for (const other of ctx.workspace.programs) ctx.drawing.paintProgram(other.id);
        if (wanted) {
          ctx.camera.take();
          ctx.camera.centre(id);
        }
      },
      one.locked ? "ws-on" : "",
      15,
    );

    const body = element("div", { class: "ws-body" }, [
      element("div", { class: "ws-line" }, [name, lock]),
    ]);
    if (open) {
      body.append(ctx.source.sourceField(id, one), ctx.transport.transport(id));
    } else {
      // What the program IS, in one line, which is all an unread row owes the
      // reader: its first line of source, or where it has got to if it is going.
      body.append(
        element("div", { class: "ws-peek" }, [
          one.playing || one.error !== null ? ctx.transport.reads(one) : firstLine(one.source),
        ]),
      );
    }
    if (one.diagnostics.length > 0) {
      body.append(element("details", { class: "ws-diagnostics" }, [
        element("summary", {}, [`${one.diagnostics.length} evaluation note${one.diagnostics.length === 1 ? "" : "s"}`]),
        ...one.diagnostics.map((message) => element("p", {}, [message])),
      ]));
    }
    entry.append(gutter, body);
    if (name instanceof HTMLTextAreaElement) fitTitle(name);
  }

  function fitTitle(title: HTMLTextAreaElement): void {
    title.style.height = "0";
    title.style.height = `${title.scrollHeight}px`;
  }

  /** The first line of a program that says something, for the closed rows. */
  function firstLine(source: string): string {
    for (const line of source.split("\n")) {
      const said = line.trim();
      if (said !== "") return said;
    }
    return "empty";
  }

  function select(id: string): void {
    if (ctx.workspace.selected === id) return;
    const previous = ctx.workspace.selected;
    ctx.workspace.selected = id;
    // The panel belongs beside the open card's Share button, which another card's selection closes.
    if (ctx.sharing.openFor() !== null && ctx.sharing.openFor() !== id) ctx.sharing.close();
    // Selection changes two rows, independent of the number of closed programs.
    if (previous !== null) paintEntry(previous);
    paintEntry(id);
    const card = ctx.cards.get(id);
    void ctx.programs.drain();
    // The sidebar comes to what was touched, rather than the reader looking for
    // it: on a canvas of twenty programs the entry is usually off screen.
    card?.entry.scrollIntoView({ behavior: "smooth", block: "nearest" });
    // A plane framing the selected program by itself goes to the new one.
    if (!ctx.touched && ctx.active && ctx.gesture === null) ctx.camera.ease(() => ctx.camera.framed(id));
  }

  return { reorderable, numberEntries, paintEntry, fitTitle, select };
}

/** What the sidebar part offers the others. */
export type Sidebar = ReturnType<typeof createSidebar>;
