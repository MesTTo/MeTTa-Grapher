/**
 * Purpose: browse runnable examples without evaluating unselected programs.
 * Owns resources: one modal dialog, removed when it closes.
 * [source 2026-09-29T01:04:43+10:00: src/workspace/gallery.ts close listener removes dialog]
 * Guarantees: filtering reads titles, topics, descriptions and source; only choosing a lesson runs it.
 * [source 2026-09-29T01:04:43+10:00: src/workspace/gallery.ts openExamples renders metadata and invokes choose only on click]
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
  dialog.append(element("header", {}, [element("h2", { id: "examples-title" }, ["MeTTa examples"]), close]),
    element("div", { class: "ws-gallery-filter" }, [search, topic]), count, results);
  const render = (): void => {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = CATALOG.filter((example) => (topic.value === "" || example.topic === topic.value) &&
      `${example.title} ${example.topic} ${example.shows} ${example.source}`.toLocaleLowerCase().includes(query));
    count.textContent = `${matches.length} of ${CATALOG.length} examples`;
    const groups = new Map<string, Lesson[]>();
    for (const example of matches) {
      const group = groups.get(example.topic) ?? [];
      group.push(example);
      groups.set(example.topic, group);
    }
    results.replaceChildren(...[...groups].map(([name, lessons], index) =>
      element("section", { class: "ws-example-topic", "aria-labelledby": `example-topic-${index}` }, [
        element("h3", { id: `example-topic-${index}` }, [`${name} (${lessons.length})`]),
        element("div", { class: "ws-example-grid" }, lessons.map((example) => {
          const button = element("button", { type: "button", class: "ws-example", "data-example": example.id }, [
            element("strong", {}, [example.title]), element("span", {}, [example.shows]),
            element("pre", {}, [example.source.replace(/^(?:[\t ]*;[^\n]*\n|[\t ]*\n)+/, "").trim()]),
          ]);
          button.addEventListener("click", () => { dialog.close(); choose(example); });
          return button;
        })),
      ])));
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
