/**
 * Purpose: browse runnable examples without evaluating unselected programs.
 * Owns resources: one modal dialog, removed when it closes.
 * [tested: tools/workspace-interactions.mjs; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
 */
import { element } from "./dom.js";
import { CATALOG, CHAPTERS, type Lesson } from "./catalog.js";

export function openExamples(parent: HTMLElement, choose: (example: Lesson) => void): void {
  const dialog = element("dialog", { class: "ws-gallery", "aria-labelledby": "examples-title" });
  const search = element("input", { type: "search", placeholder: "Search examples or MeTTa code", "aria-label": "Search examples" });
  const topic = element("select", { "aria-label": "Example topic" }, [
    element("option", { value: "" }, ["All topics"]),
    ...Object.keys(CHAPTERS).map((name) => element("option", { value: name }, [name])),
  ]);
  const results = element("div", { class: "ws-gallery-results" });
  const count = element("p", { role: "status" });
  const close = element("button", { type: "button", "aria-label": "Close examples" }, ["Close"]);
  close.addEventListener("click", () => dialog.close());
  dialog.append(element("header", {}, [element("h2", { id: "examples-title" }, ["PeTTa examples"]), close]),
    element("div", { class: "ws-gallery-filter" }, [search, topic]), count, results);
  const render = (): void => {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = CATALOG.filter((example) => (topic.value === "" || example.topic === topic.value) &&
      `${example.title} ${example.topic} ${example.source}`.toLocaleLowerCase().includes(query));
    count.textContent = `${matches.length} of ${CATALOG.length} examples`;
    results.replaceChildren(...matches.map((example) => {
      const button = element("button", { type: "button", class: "ws-example", "data-example": example.id }, [
        element("small", {}, [example.topic]), element("strong", {}, [example.title]),
        element("pre", {}, [example.source]),
      ]);
      button.addEventListener("click", () => { dialog.close(); choose(example); });
      return button;
    }));
    if (matches.length === 0) results.append(element("p", {}, ["No examples match. Try another search or topic."]));
  };
  search.addEventListener("input", render);
  topic.addEventListener("change", render);
  dialog.addEventListener("keydown", (event) => {
    // A search input consumes Escape to clear its value before native cancel.
    // Close the chooser on the first press even when its search is populated.
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  parent.append(dialog);
  render();
  dialog.showModal();
  search.focus();
}
