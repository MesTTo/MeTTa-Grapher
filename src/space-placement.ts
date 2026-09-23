/**
 * Purpose: compose manual space and cell translations using semantic ownership.
 * Guarantees: nested regions inherit their containing space; geometry never
 *   decides membership. [source: programRegions; commit=25688ea0aeeb8437e26cc73f9e5475def94f82e6]
 */
import type { ReductionFrame } from "./reduce-model.js";
import { programRegions } from "./regions.js";

export interface SpaceOffset { readonly x: number; readonly y: number }
export type SpacePositions = ReadonlyMap<string, SpaceOffset>;
const STILL: SpaceOffset = { x: 0, y: 0 };

/** Time and space: linear in the run's cells and regions. */
export function spacePlacement(frames: readonly ReductionFrame[], positions: SpacePositions, cells: SpacePositions = new Map()) {
  const plan = programRegions(frames);
  const owners = new Map<string, string>();
  for (const region of plan.regions) {
    const owner = region.style === "space" ? region.key : "";
    for (const child of region.walk()) owners.set(child.key, owner);
  }
  const region = (key: string): SpaceOffset => positions.get(owners.get(key) ?? key) ?? STILL;
  return {
    region,
    cell: (index: number, key: string): SpaceOffset => {
      const space = region(plan.places[index]?.get(key) ?? "");
      const cell = cells.get(key) ?? STILL;
      return { x: space.x + cell.x, y: space.y + cell.y };
    },
  };
}
