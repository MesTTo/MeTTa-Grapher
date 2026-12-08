/**
 * Purpose: hold the settings catalog to the settings the parser reads: every
 *   setting a program may write has one row, its default is the workspace's
 *   default, and the values the panel can put back into a policy are the ones
 *   `grapherSettings` accepts.
 * Assumes: `SETTING_PATHS` is the list the parser accepts, and the catalog is
 *   the list `docs/settings.md` is already held to through a program's own
 *   equations.
 * Guarantees: a row added to either list without the other fails here, and so
 *   does a row whose default or bound the checker refuses.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { byCodePoint } from "tsmetta";
import {
  SETTING_CATALOG,
  SETTING_GROUPS,
  changedSettings,
  defaultSettingValue,
  rangeText,
  settingGroups,
  settingText,
  settingValue,
  settingsFromValues,
  type SettingSpec,
  type SettingValue,
} from "../src/setting-catalog.js";
import { DEFAULT_GRAPHER_SETTINGS, SETTING_PATHS } from "../src/settings.js";

test("every setting a program may write has one row here, and no row names another", () => {
  assert.deepEqual(
    SETTING_CATALOG.map((spec) => spec.path).sort(byCodePoint),
    [...SETTING_PATHS].sort(byCodePoint),
  );
  assert.equal(new Set(SETTING_CATALOG.map((spec) => spec.path)).size, SETTING_CATALOG.length);
});

test("the groups are the headings, in order, with every row under one", () => {
  const grouped = settingGroups();
  assert.deepEqual(grouped.map((one) => one.group), SETTING_GROUPS.filter((group) =>
    SETTING_CATALOG.some((spec) => spec.group === group)));
  assert.equal(grouped.reduce((count, one) => count + one.rows.length, 0), SETTING_CATALOG.length);
  for (const one of grouped) {
    for (const spec of one.rows) assert.equal(spec.group, one.group);
  }
});

test("a row's default is the default the workspace starts with", () => {
  for (const spec of SETTING_CATALOG) {
    assert.deepEqual(settingValue(DEFAULT_GRAPHER_SETTINGS, spec), defaultSettingValue(spec), spec.path);
  }
});

test("the defaults put back into a policy answer the defaults", () => {
  const values = new Map(
    SETTING_CATALOG.map((spec) => [spec.path, settingValue(DEFAULT_GRAPHER_SETTINGS, spec)]),
  );
  assert.deepEqual(settingsFromValues(DEFAULT_GRAPHER_SETTINGS, values), DEFAULT_GRAPHER_SETTINGS);
});

/** A value within a row's bounds, different from the default, for the round trip. */
function nextValue(spec: SettingSpec): SettingValue {
  const now = defaultSettingValue(spec);
  if (spec.kind === "boolean") return !now;
  if (spec.kind === "choice" && spec.choices !== undefined) {
    return spec.choices.find((choice) => choice.value !== now)?.value ?? now;
  }
  if (spec.optional === true && now === null) return 8;
  if (typeof now !== "number") throw new TypeError(`${spec.path} is not a number`);
  const step = spec.step ?? 0.01;
  let next = now + step;
  if (spec.most !== undefined && (next > spec.most || (spec.openMost === true && next === spec.most))) {
    next = now - step;
  }
  if (spec.least !== undefined && (next < spec.least || (spec.openLeast === true && next === spec.least))) {
    next = now + 2 * step;
  }
  return spec.kind === "whole" ? Math.round(next) : next;
}

test("every row can be changed by itself and read back", () => {
  for (const spec of SETTING_CATALOG) {
    const value = nextValue(spec);
    const next = settingsFromValues(
      DEFAULT_GRAPHER_SETTINGS,
      new Map([[spec.path, value]]),
    );
    assert.deepEqual(settingValue(next, spec), value, spec.path);
    assert.deepEqual(changedSettings(DEFAULT_GRAPHER_SETTINGS, next).map((one) => one.path), [spec.path]);
  }
});

test("a value the checker refuses keeps the whole policy refused", () => {
  for (const spec of SETTING_CATALOG) {
    if (spec.kind === "boolean" || spec.kind === "choice") continue;
    const value = typeof defaultSettingValue(spec) === "number" ? Number.NaN : -1;
    // A nested policy is refused under the setting's path, where a top-level
    // setting is refused under its field's name.
    const named = spec.nested === undefined
      ? new RegExp(spec.field)
      : new RegExp(spec.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    assert.throws(
      () => settingsFromValues(DEFAULT_GRAPHER_SETTINGS, new Map([[spec.path, value]])),
      named,
      spec.path,
    );
  }
});

test("a range is stated as the checker will refuse it", () => {
  const by = (path: string): SettingSpec => SETTING_CATALOG.find((spec) => spec.path === path) as SettingSpec;
  assert.equal(rangeText(by("output width")), "a whole number from 1 through 4096");
  assert.equal(rangeText(by("output scale")), "a number greater than 0");
  assert.equal(rangeText(by("activation opacity")), "a number from 0 through 1");
  assert.equal(rangeText(by("evaluation show-pruned")), "True or False");
  assert.equal(rangeText(by("output view")), "One of Blocks, Graph, Side by side");
});

test("a value reads as the panel says it", () => {
  const by = (path: string): SettingSpec => SETTING_CATALOG.find((spec) => spec.path === path) as SettingSpec;
  assert.equal(settingText(by("output view"), "side-by-side"), "Side by side");
  assert.equal(settingText(by("evaluation show-pruned"), false), "False");
  assert.equal(settingText(by("animation hold-ms"), 120), "120 ms");
  assert.equal(settingText(by("animation frames-per-step"), null), "auto");
});
