/** Purpose: open the same examples available in the folder, chooser and README.
 * [tested: test/catalog.test.ts, tools/workspace-page.mjs --check; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import { CATALOG } from "./catalog.js";
export const OPENING: readonly (readonly [string, string])[] = CATALOG.map(({ title, source }) => [title, source]);
