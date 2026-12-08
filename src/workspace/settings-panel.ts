/**
 * Purpose: the Settings dialog: every setting a program may write, grouped by
 *   what it changes, each with the value in force, its default, the bounds it
 *   accepts, a one-line description and where it is read; the whole set is
 *   edited here rather than by writing `(setting …)` equations into a program.
 * Assumes: a DOM with `<dialog>`, and the catalog `src/setting-catalog.ts` holds
 *   the same names and ranges `src/settings.ts` checks.
 * Guarantees: opening the dialog shows the workspace's settings as the shell
 *   holds them; nothing is written until Apply is pressed; a value the engine
 *   refuses says why, names the setting, and keeps the dialog open; closing
 *   without Apply changes nothing and returns focus to the button that opened
 *   it. The selected program's own evaluation bounds, where it states any, are
 *   listed beside the note as overrides that take precedence for it
 *   [tested 2026-12-08T09:00:00+00:00: test/workspace-app.test.ts "the settings
 *   dialog shows every setting, applies one, and leaves the rest alone"].
 * Owns resources: one dialog element, which the caller puts on the page once
 *   and this reuses; nothing is retained after a close.
 * Decides: one control per kind of value (a number, a choice, True or False, a
 *   number or auto), and that the groups start open so a reader can see the
 *   whole set before filtering it.
 */

import {
  SETTING_CATALOG,
  defaultSettingValue,
  rangeText,
  settingGroups,
  settingText,
  settingValue,
  settingsFromValues,
  type SettingSpec,
  type SettingValue,
} from "../setting-catalog.js";
import type { GrapherSettings } from "../settings.js";
import { element } from "./dom.js";
import { icon } from "./icons.js";

/** What the dialog needs of the workspace it sits in. */
export interface SettingsHost {
  /** The settings the canvas is using now. */
  settings(): GrapherSettings;
  /** Take these settings into the workspace. */
  apply(next: GrapherSettings): void;
  /**
   * The selected program's own resolved evaluation settings and the base they
   * were resolved over, or null when no program is selected or none has run.
   */
  programSettings(): {
    readonly name: string;
    readonly settings: GrapherSettings;
    readonly base: GrapherSettings;
  } | null;
}

export interface SettingsPanel {
  readonly element: HTMLDialogElement;
  /** Open for a reader, putting focus back on `trigger` when it closes. */
  open(trigger: HTMLElement): void;
}

/** The id of one setting's control, so its label names it. */
function idOf(path: string): string {
  return `ws-setting-${path.replace(/[^a-z0-9]+/g, "-")}`;
}

/** A word with a lower-case first letter, for a sentence about it. */
function lowerFirst(said: string): string {
  return said.charAt(0).toLowerCase() + said.slice(1);
}

/** One row's control, and how it is read and put back. */
interface Control {
  readonly element: HTMLElement;
  read(): SettingValue;
  set(value: SettingValue): void;
}

/** The control a setting's kind asks for. */
function controlFor(spec: SettingSpec): Control {
  const id = idOf(spec.path);
  if (spec.kind === "boolean") {
    const select = element("select", { id, class: "ws-setting-select" }, [
      element("option", { value: "true" }, ["True"]),
      element("option", { value: "false" }, ["False"]),
    ]);
    return {
      element: select,
      read: () => select.value === "true",
      set: (value) => { select.value = value === true ? "true" : "false"; },
    };
  }
  if (spec.kind === "choice" && spec.choices !== undefined) {
    const select = element(
      "select",
      { id, class: "ws-setting-select" },
      spec.choices.map((choice) => element("option", { value: choice.value }, [choice.label])),
    );
    return {
      element: select,
      read: () => select.value,
      set: (value) => { select.value = String(value); },
    };
  }
  const input = element("input", {
    type: "number",
    id,
    class: "ws-setting-number",
    inputmode: spec.kind === "whole" ? "numeric" : "decimal",
    ...(spec.least === undefined ? {} : { min: String(spec.least) }),
    ...(spec.most === undefined || !Number.isFinite(spec.most) ? {} : { max: String(spec.most) }),
    step: spec.step === undefined ? "any" : String(spec.step),
  });
  if (spec.optional !== true) {
    return {
      element: input,
      read: () => (input.value === "" ? Number.NaN : Number(input.value)),
      set: (value) => { input.value = String(value); },
    };
  }
  // Auto is a value of its own: the symbol `auto`, which is not a number and
  // is not the same as leaving the setting out.
  const auto = element("input", { type: "checkbox", id: `${id}-auto` });
  const label = element("label", { class: "ws-setting-auto", for: auto.id }, [auto, "Auto"]);
  auto.addEventListener("change", () => {
    input.disabled = auto.checked;
    if (auto.checked) input.value = "";
    else input.focus();
  });
  const box = element("div", { class: "ws-setting-pair" }, [input, label]);
  return {
    element: box,
    read: () => (auto.checked ? null : input.value === "" ? Number.NaN : Number(input.value)),
    set: (value) => {
      auto.checked = value === null;
      input.disabled = value === null;
      input.value = value === null ? "" : String(value);
    },
  };
}

export function settingsPanel(host: SettingsHost): SettingsPanel {
  const dialog = element("dialog", {
    class: "ws-settings",
    "aria-labelledby": "ws-settings-title",
  });
  const form = element("form", { class: "ws-settings-form", novalidate: "" });
  const title = element("h2", { id: "ws-settings-title" }, ["Settings"]);
  const closer = element(
    "button",
    { type: "button", class: "ws-icon", title: "Close settings", "aria-label": "Close settings" },
    [icon("x", 16)],
  );
  const filter = element("input", {
    type: "search",
    class: "ws-settings-filter",
    placeholder: "Filter settings",
    "aria-label": "Filter settings",
  });
  const note = element("p", { class: "ws-settings-note" });
  const own = element("p", { class: "ws-settings-own", role: "status" });
  const list = element("div", { class: "ws-settings-list" });
  const problem = element("p", { class: "ws-settings-error", role: "status" });
  const resetAll = element("button", { type: "button", class: "ws-examples" }, ["Reset all"]);
  const cancel = element("button", { type: "button", class: "ws-examples" }, ["Cancel"]);
  const apply = element("button", { type: "submit", class: "ws-primary" }, ["Apply"]);

  interface Row {
    readonly spec: SettingSpec;
    readonly element: HTMLElement;
    readonly control: Control;
    readonly reset: HTMLButtonElement;
    readonly search: string;
  }
  interface Group {
    readonly element: HTMLDetailsElement;
    readonly rows: readonly Row[];
  }

  const rows: Row[] = [];
  const groups: Group[] = [];

  function makeRow(spec: SettingSpec): Row {
    const id = idOf(spec.path);
    const control = controlFor(spec);
    const name = element("label", { class: "ws-setting-name", for: id }, [
      spec.label,
      element("code", {}, [spec.path]),
    ]);
    const reset = element(
      "button",
      { type: "button", class: "ws-setting-reset", title: `Use the default for ${spec.path}` },
      ["Reset"],
    );
    const facts = [`Default ${settingText(spec, defaultSettingValue(spec))}`];
    const range = rangeText(spec);
    if (range !== "") facts.push(range);
    facts.push(`Read by ${lowerFirst(spec.where)}`);
    const row = {
      spec,
      control,
      reset,
      element: element("div", { class: "ws-setting", "data-path": spec.path }, [
        element("div", { class: "ws-setting-line" }, [name, control.element, reset]),
        element("p", { class: "ws-setting-about" }, [spec.about]),
        element("p", { class: "ws-setting-where" }, [facts.join(" · ")]),
      ]),
      search: `${spec.path} ${spec.label} ${spec.about} ${spec.where} ${spec.group}`.toLowerCase(),
    };
    control.element.addEventListener("input", changed);
    control.element.addEventListener("change", changed);
    reset.addEventListener("click", () => {
      control.set(defaultSettingValue(spec));
      changed();
    });
    rows.push(row);
    return row;
  }

  for (const { group, rows: specs } of settingGroups()) {
    const made = specs.map(makeRow);
    const box = element("details", { class: "ws-settings-group", open: "" }, [
      element("summary", {}, [group, element("span", { class: "ws-settings-count" }, [String(made.length)])]),
      element("div", { class: "ws-settings-rows" }, made.map((row) => row.element)),
    ]);
    groups.push({ element: box, rows: made });
    list.append(box);
  }

  /** What every control says now. */
  function valuesNow(): Map<string, SettingValue> {
    return new Map(rows.map((row) => [row.spec.path, row.control.read()]));
  }

  /** The policy the controls describe, or null and why it cannot be made. */
  function draft(): GrapherSettings | null {
    try {
      const next = settingsFromValues(host.settings(), valuesNow());
      problem.textContent = "";
      apply.disabled = false;
      return next;
    } catch (failure) {
      problem.textContent = (failure as Error).message;
      apply.disabled = true;
      return null;
    }
  }

  /** Show which rows differ from their defaults, and whether the whole set is usable. */
  function changed(): void {
    for (const row of rows) {
      const same = Object.is(row.control.read(), defaultSettingValue(row.spec));
      row.reset.hidden = same;
    }
    draft();
  }

  /** Put a policy into the controls, as opening the dialog does. */
  function show(value: GrapherSettings): void {
    for (const row of rows) row.control.set(settingValue(value, row.spec));
    changed();
  }

  /** Keep only the rows matching the filter, and hide a group with none. */
  function filterRows(): void {
    const wanted = filter.value.trim().toLowerCase();
    for (const group of groups) {
      let shown = 0;
      for (const row of group.rows) {
        const matches = wanted === "" || row.search.includes(wanted);
        row.element.hidden = !matches;
        if (matches) shown += 1;
      }
      group.element.hidden = shown === 0;
      if (wanted !== "" && shown > 0) group.element.open = true;
    }
  }

  /**
   * What the selected program states for itself, where that differs from the
   * base its run was recorded over: only the evaluation bounds, which are the
   * ones the workspace reads from a program's own space.
   */
  function showOwn(): void {
    const program = host.programSettings();
    if (program === null) {
      own.hidden = true;
      own.textContent = "";
      return;
    }
    const differences = SETTING_CATALOG.filter(
      (spec) =>
        spec.group === "Evaluation" &&
        !Object.is(
          settingValue(program.settings, spec),
          settingValue(program.base, spec),
        ),
    );
    own.hidden = differences.length === 0;
    own.textContent =
      differences.length === 0
        ? ""
        : `${program.name} ends with its own evaluation bounds: ${differences
            .map((spec) => `${spec.path} = ${settingText(spec, settingValue(program.settings, spec))}`)
            .join(", ")}. They take precedence for that program.`;
  }

  let trigger: HTMLElement | null = null;

  closer.addEventListener("click", () => dialog.close());
  cancel.addEventListener("click", () => dialog.close());
  resetAll.addEventListener("click", () => {
    for (const row of rows) row.control.set(defaultSettingValue(row.spec));
    changed();
  });
  filter.addEventListener("input", filterRows);
  filter.addEventListener("keydown", (event) => {
    // Enter in the filter narrows the list; it does not apply the settings.
    if (event.key === "Enter") event.preventDefault();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const next = draft();
    if (next === null) return;
    host.apply(next);
    dialog.close();
  });
  dialog.addEventListener("close", () => {
    trigger?.focus({ preventScroll: true });
  });

  const reference = element(
    "a",
    {
      href: "https://github.com/MesTTo/MeTTa-Grapher/blob/main/docs/settings.md",
      target: "_blank",
      rel: "noopener noreferrer",
    },
    ["Every setting, in the reference"],
  );
  note.append(
    element("span", {}, ["These are this workspace's own settings. A program can set its own evaluation bounds with "]),
    element("code", {}, ["(setting …)"]),
    element("span", {}, [" equations in "]),
    element("code", {}, ["&mettagrapher"]),
    element("span", {}, ["; they take precedence for that program. "]),
    reference,
    element("span", {}, ["."]),
  );
  form.append(
    element("header", {}, [title, closer]),
    note,
    own,
    filter,
    list,
    problem,
    element("footer", {}, [resetAll, element("span", { class: "ws-settings-spacer" }), cancel, apply]),
  );
  dialog.append(form);

  return {
    element: dialog,
    open(button: HTMLElement): void {
      if (dialog.open) return;
      trigger = button;
      filter.value = "";
      filterRows();
      show(host.settings());
      showOwn();
      dialog.showModal();
      filter.focus();
    },
  };
}
