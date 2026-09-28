/** Purpose: open the catalog's introductory selection without loading every lesson.
 * Decides: examples/index.json marks the opening selection independently of README exports.
 * [source 2026-09-28T22:49:50+10:00: src/workspace/workspaces.ts startWorkspaces consumes OPENING]
 */
import { CATALOG } from "./catalog.js";
export const OPENING: readonly (readonly [string, string])[] = CATALOG
  .filter(({ opening }) => opening)
  .map(({ title, source }) => [title, source]);
