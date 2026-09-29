/** Purpose: say what every mark of a drawing means (`keyGroups` in
 *   src/legend.ts, drawn by the drawing's own writers), and walk through the
 *   live workspace without changing its programs.
 * Owns resources: one dialog, highlight and event subscription group, released on close
 *   [source 2026-09-27T18:38:00+10:00: src/workspace/guide.ts `openGuide`, whose
 *   dialog's close handler aborts the events, disconnects both observers and
 *   removes the highlight and the dialog].
 * Guarantees: the dialog opens on the key and walks through the workspace
 *   from it; Escape dismisses and restores focus; the workspace stays
 *   interactive [tested 2026-09-28T14:44:13+10:00: node tools/workspace-page.mjs --check,
 *   tools/workspace-interactions.mjs, the key with a sample in every row].
 * [source: https://html.spec.whatwg.org/multipage/interactive-elements.html#dom-dialog-show; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import { entrySvg, keyGroups } from "../legend.js";
import { draw, element } from "./dom.js";

const STEPS = [
  ["Choose a workspace", "Examples opens first. Choose Empty workspace for a blank canvas, or use + beside the dropdown to create another. Switching keeps your programs and layout for this tab and pauses playback in the workspace you leave.", ".ws-workspaces"],
  ["Explore a program", "Each sidebar entry is a MeTTa program. Select one to edit its source and control its animation. You can try the controls while this guide stays open.", ".ws-side"],
  ["Write MeTTa", "Edit the selected program’s code. Expressions beginning with ! run; other atoms are stored in a space. The drawing updates from the code you write.", ".ws-selected .ws-code"],
  ["Follow the evaluation", "Play runs the computation continuously. In Steps, On one plays the next transition and Back one plays it in reverse, then stops. Press again to finish that move and start the next. Frames and the timeline let you inspect a drawing directly. Reduced motion makes steps instant. The speed slider changes playback speed.", ".ws-selected .ws-transport"],
  ["Switch the view", "Graph shows atoms and their connections: a node's outline says what kind of atom it is, and a dotted line leads to an argument its form takes as written. Blocks shows the same computation as nested expressions. Switch views at any point in the animation. The key says what every outline, line and mark means.", ".ws-selected .ws-grains"],
  ["Move a space", "Drag a space by its labelled grip. Its graphs move with it. Drag empty canvas to pan, and use the zoom controls to look closer.", ".ws-space-handle"],
  ["Move a graph", "Drag its topmost parent node or block. Drop it in another space to update the code and rerun the original call there. A drag during playback pauses that exact drawing.", ".ws-graph-root"],
  ["Set something aside", "Drop a graph outside every space to leave it inactive. Drag it back into a space to include it again. Within a space it stays where you put it; Play smoothly returns it to its layout.", ".ws-canvas"],
  ["Try more examples", "Browse runnable examples by topic or search their code. Choosing one adds a program, so you can keep your current work alongside it.", ".ws-examples"],
  ["Export your work", "Use the share symbol on a program to export its source, a picture, or an animation. Reopen the key and this walkthrough any time with the question mark above.", ".ws-selected .ws-share"],
] as const;

/** The key: under each heading, each mark as the drawing draws it beside what it means. */
function key(): HTMLElement {
  const section = element("section", { class: "ws-key", "aria-label": "Key" });
  for (const group of keyGroups()) {
    const rows = element("ul", {});
    for (const entry of group.entries) {
      // The meaning says it; the picture shows it, so it is hidden from a reader of the text.
      const sample = element("span", { class: "ws-key-sample", "aria-hidden": "true" });
      draw(sample, entrySvg(entry));
      rows.append(element("li", { class: "ws-key-row" }, [sample, element("span", {}, [entry.meaning])]));
    }
    section.append(element("h3", {}, [group.heading]), rows);
  }
  return section;
}

export function openGuide(root: HTMLElement, trigger: HTMLElement, show: {
  target: (selector: string) => Element | null;
  reveal: (target: Element, avoid: DOMRect) => () => void;
}): void {
  const existing = root.querySelector<HTMLDialogElement>(".ws-guide");
  if (existing) { existing.querySelector<HTMLButtonElement>("button")?.focus(); return; }
  const events = new AbortController();
  const dialog = element("dialog", { class: "ws-guide", "aria-labelledby": "guide-title", "aria-describedby": "guide-description" });
  const highlight = element("div", { class: "ws-guide-highlight", "aria-hidden": "true" });
  const count = element("p", { class: "ws-guide-count", "aria-live": "polite" });
  const title = element("h2", { id: "guide-title", tabindex: "-1" });
  const description = element("p", { id: "guide-description" });
  const close = element("button", { type: "button", class: "ws-guide-close", "aria-label": "Close help" }, ["×"]);
  const back = element("button", { type: "button", class: "ws-examples" }, ["Back"]);
  const next = element("button", { type: "button", class: "ws-primary" }, ["Next"]);
  const legend = key();
  // Which step of the walkthrough is shown, or none while the key is.
  let step: number | null = null;
  let revealed = false;
  let cancelReveal = (): void => {};
  const locate = (): void => {
    if (step === null) { highlight.hidden = true; return; }
    const selected = show.target(STEPS[step]![2]);
    const target = selected && !selected.closest("[inert]") && selected.getClientRects().length ? selected : root.querySelector<HTMLElement>(".ws-canvas");
    if (selected === target && target && !revealed) {
      revealed = true;
      cancelReveal = show.reveal(target, dialog.getBoundingClientRect());
    }
    const rect = target?.getBoundingClientRect();
    highlight.hidden = !rect;
    if (rect) Object.assign(highlight.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  };
  const render = (): void => {
    cancelReveal(); revealed = false;
    dialog.classList.toggle("ws-guide-key", step === null);
    legend.hidden = step !== null;
    back.hidden = step === null;
    if (step === null) {
      title.textContent = "What the drawing shows";
      description.textContent = "Each mark as a drawing draws it, and what it means.";
      count.textContent = "Key";
      next.textContent = "Walk through the workspace";
    } else {
      title.textContent = STEPS[step]![0];
      description.textContent = STEPS[step]![1];
      count.textContent = `Step ${step + 1} of ${STEPS.length}`;
      back.textContent = step === 0 ? "Key" : "Back";
      next.textContent = step === STEPS.length - 1 ? "Finish" : "Next";
    }
    locate();
    title.focus({ preventScroll: true });
  };
  close.addEventListener("click", () => dialog.close());
  back.addEventListener("click", () => { step = step === null || step === 0 ? null : step - 1; render(); });
  next.addEventListener("click", () => {
    if (step === STEPS.length - 1) { dialog.close(); return; }
    step = step === null ? 0 : step + 1;
    render();
  });
  dialog.addEventListener("close", () => { cancelReveal(); events.abort(); observer.disconnect(); sizes.disconnect(); highlight.remove(); dialog.remove(); trigger.focus({ preventScroll: true }); }, { once: true });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || document.querySelector("dialog:modal")) return;
    event.preventDefault(); event.stopImmediatePropagation(); dialog.close();
  }, { capture: true, signal: events.signal });
  window.addEventListener("resize", locate, { signal: events.signal });
  root.addEventListener("scroll", locate, { capture: true, signal: events.signal });
  // Repainted sidebar controls keep the highlight tied to their current element.
  const observer = new MutationObserver(locate);
  const sizes = new ResizeObserver(locate);
  const side = root.querySelector(".ws-side");
  if (side) {
    observer.observe(side, { childList: true, subtree: true, attributes: true, attributeFilter: ["inert"] });
    sizes.observe(side);
  }
  const world = root.querySelector(".ws-world");
  if (world) observer.observe(world, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "transform"] });
  dialog.append(close, count, title, description, legend, element("footer", {}, [back, next]));
  root.append(highlight, dialog);
  dialog.show();
  render();
}
