/** Purpose: expose the canonical example files to the chooser and exporters.
 * Guarantees: source and demonstration metadata come from examples/index.json and .metta files.
 * [tested: test/catalog.test.ts; commit=WORKTREE]
 */
import { EXAMPLES } from "../sources.js";
export interface Lesson {
  readonly id: string;
  readonly title: string;
  readonly topic: string;
  readonly source: string;
  readonly shows: string;
  readonly views: readonly ("graph" | "blocks")[];
}
export const CATALOG: readonly Lesson[] = EXAMPLES;
export const CHAPTERS: Readonly<Record<string, string>> = Object.fromEntries(CATALOG.map(({ topic }) => [topic, topic]));
