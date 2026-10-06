/** Purpose: expose the canonical example files to the chooser and exporters.
 * Guarantees: source and demonstration metadata come from examples/index.json and .metta files,
 *   and the README's GIFs, in its order, from examples/readme.json.
 * [source 2026-09-29T00:28:03+10:00: tools/bundle-sources.mjs embeds readExamples metadata and source]
 *   `reservedBox` answers the room an example's drawing takes in a view, as
 *   tools/record-boxes.mjs recorded it from that example's run, and only for
 *   the exact source it was recorded from, so an edited example claims none
 *   [tested 2026-09-28T12:38:08+10:00: test/example-boxes.test.ts "a reserved
 *   room belongs to the exact source it was recorded from", 500 generated edits].
 */
import { EXAMPLES, README_GIFS as GIFS } from "../sources.js";
import type { Boxes } from "./run.js";
export interface Lesson {
  readonly id: string;
  readonly title: string;
  readonly topic: string;
  readonly source: string;
  readonly shows: string;
  /** Open automatically in the introductory Examples workspace. */
  readonly opening?: boolean;
  /** Rooms reproduced under different clock and seed inputs; otherwise absent. */
  readonly boxes?: Boxes;
}
export const CATALOG: readonly Lesson[] = EXAMPLES;
export const CHAPTERS: Readonly<Record<string, string>> = Object.fromEntries(CATALOG.map(({ topic }) => [topic, topic]));

/** A GIF the README shows: a lesson drawn in one view. Every lesson can be drawn in both. */
export interface ReadmeGif {
  readonly id: string;
  readonly view: "graph" | "blocks";
}
/** The README's GIFs in the order it shows them. */
export const README_GIFS: readonly ReadmeGif[] = GIFS;

/** Every example's recorded rooms, by its exact source. */
const RESERVED = new Map(CATALOG.flatMap((lesson) => (lesson.boxes === undefined ? [] : [[lesson.source, lesson.boxes] as const])));

/** A reproducible example's recorded room; edited and variable-size programs reserve nothing. */
export function reservedBox(source: string, view: "graph" | "blocks"): { readonly width: number; readonly height: number } | undefined {
  return RESERVED.get(source)?.[view];
}
