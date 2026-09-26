/** Purpose: switch independent editing sessions with an Examples and an empty workspace.
 * Owns resources: retained controllers and detached panels live for this page's lifetime.
 * Guarantees: only the selected controller is active; source, layout and camera stay with it.
 * [tested 2026-09-27T03:05:12+10:00: tools/workspace-page.mjs --check, which runs tools/workspace-interactions.mjs and tools/workspace-presentation.mjs]
 */
import { start, type App, type Bench } from "./app.js";
import { element } from "./dom.js";
import { icon } from "./icons.js";
import { OPENING } from "./examples.js";

export function startWorkspaces(root: HTMLElement, bench: Bench): { readonly current: App } {
  interface Session { name: string; panel: HTMLElement; app: App | null }
  const sessions: Session[] = [];
  let selected = -1;
  const select = element("select", { class: "ws-workspace-select", "aria-label": "Workspace" });
  const create = element("button", { type: "button", class: "ws-icon", "aria-label": "New workspace", title: "New workspace" }, [icon("plus")]);
  const choice = element("div", { class: "ws-workspace-choice" }, [select, icon("chevron-down")]);
  const picker = element("div", { class: "ws-workspaces" }, [choice, create]);

  function switchTo(index: number): void {
    if (selected === index) return;
    const previous = sessions[selected];
    previous?.app?.setActive(false);
    previous?.panel.remove();
    selected = index;
    const session = sessions[index]!;
    root.append(session.panel);
    if (session.app === null) session.app = start(session.panel, bench);
    else session.app.setActive(true);
    session.panel.querySelector(".ws-topbar")!.prepend(picker);
    select.value = String(index);
  }

  function add(name: string): number {
    const used = new Set(sessions.map((one) => one.name.toLocaleLowerCase()));
    let unique = name, suffix = 2;
    while (used.has(unique.toLocaleLowerCase())) unique = `${name} (${suffix++})`;
    const index = sessions.length;
    sessions.push({ name: unique, panel: element("section", { class: "ws-session", "aria-label": unique }), app: null });
    select.append(element("option", { value: String(index) }, [unique]));
    return index;
  }

  select.addEventListener("change", () => switchTo(Number(select.value)));
  create.addEventListener("click", () => {
    const dialog = element("dialog", { class: "ws-create-workspace", "aria-labelledby": "workspace-title" });
    const name = element("input", { id: "workspace-name", name: "name", required: "", autocomplete: "off", placeholder: "Workspace name" });
    const cancel = element("button", { type: "button", class: "ws-examples" }, ["Cancel"]);
    const form = element("form", {}, [
      element("h2", { id: "workspace-title" }, ["New workspace"]),
      element("label", { for: "workspace-name" }, ["Name"]), name,
      element("footer", {}, [cancel, element("button", { type: "submit", class: "ws-primary" }, ["Create workspace"])]),
    ]);
    name.addEventListener("input", () => name.setCustomValidity(""));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!name.value.trim()) { name.setCustomValidity("Enter a workspace name."); name.reportValidity(); return; }
      const index = add(name.value.trim());
      dialog.close();
      switchTo(index);
      select.focus();
    });
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => { dialog.remove(); create.focus(); }, { once: true });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    name.focus();
  });
  add("Examples");
  add("Empty workspace");
  switchTo(0);
  for (const [name, source] of OPENING) sessions[0]!.app!.add(name, source);
  return { get current() { return sessions[selected]!.app!; } };
}
