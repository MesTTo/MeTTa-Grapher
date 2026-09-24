/** Purpose: open the same examples available in the folder, chooser and README.
 * [tested: test/catalog.test.ts, tools/workspace-page.mjs --check; commit=WORKTREE]
 */
import { CATALOG } from "./catalog.js";
export const OPENING: readonly (readonly [string, string])[] = CATALOG.map(({ title, source }) => [title, source]);
