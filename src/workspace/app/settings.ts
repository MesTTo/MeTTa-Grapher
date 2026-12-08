/**
 * Purpose: the Settings part: the button in the top bar, the dialog it opens,
 *   and what applying a changed setting does to the plane.
 * Assumes: the shell has made its `pressable` helper, since this part is made
 *   after it, and every drawing and reduction reads `ctx.law` when it is asked
 *   for rather than holding a copy.
 * Guarantees: applying a setting replaces the workspace's policy; a change that
 *   needs a new recording bumps `settingsRevision`, so a reduction begun under
 *   the old policy is dropped and run again, one the canvas draws with
 *   directly repaints the cards, one the canvas reads while it plays takes
 *   effect on the next frame, and one the canvas does not read waits for the
 *   export or player that does
 *   [tested 2026-12-08T09:00:00+00:00: test/workspace-app.test.ts "the settings
 *   dialog shows every setting, applies one, and leaves the rest alone"].
 * Fails when: a setting's value is refused, which the panel reports before
 *   calling `apply` at all.
 * Decides: that a setting change halts playback, because the drawing under it
 *   is about to be replaced.
 */

import { changedSettings } from "../../setting-catalog.js";
import type { GrapherSettings } from "../../settings.js";
import { settingsPanel } from "../settings-panel.js";
import type { Workbench } from "./workbench.js";

/** The settings part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createSettings(ctx: Workbench) {
  let button: HTMLButtonElement | null = null;

  function apply(next: GrapherSettings): void {
    const before = ctx.law;
    ctx.law = next;
    const changed = changedSettings(before, next);
    const rerun = changed.some((spec) => spec.effect === "run");
    const paint = changed.some((spec) => spec.effect === "paint");
    if (rerun) {
      ctx.settingsRevision += 1;
      for (const card of ctx.cards.values()) {
        ctx.transport.halt(card.program.id);
        card.program.stale = true;
        ctx.programs.ensureRun(card.program.id);
      }
    } else if (paint) {
      for (const card of ctx.cards.values()) ctx.drawing.paintProgram(card.program.id);
    }
  }

  const panel = settingsPanel({
    settings: () => ctx.law,
    apply,
    programSettings: () => {
      const id = ctx.workspace.selected;
      if (id === null) return null;
      const card = ctx.cards.get(id);
      if (card === undefined || card.resolved === null) return null;
      return {
        name: card.program.name,
        settings: card.resolved.settings,
        base: card.resolved.base,
      };
    },
  });

  /** The top bar's button, made once, which opens the dialog for it. */
  function settingsButton(): HTMLButtonElement {
    return (button ??= ctx.shell.pressable(
      "settings",
      "Settings",
      () => panel.open(settingsButton()),
      "ws-settings-button",
      23,
    ));
  }

  /** The part's share of putting the workspace together: the dialog goes on the page once. */
  function attach(): void {
    ctx.root.append(panel.element);
  }

  return { button: settingsButton, attach };
}

/** What the settings part offers the others. */
export type Settings = ReturnType<typeof createSettings>;
