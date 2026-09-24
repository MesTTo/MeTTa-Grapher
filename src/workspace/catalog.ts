/** Purpose: expose the canonical example files to the chooser and exporters.
 * Guarantees: source and demonstration metadata come from examples/index.json and .metta files.
 * [tested: test/catalog.test.ts; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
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
