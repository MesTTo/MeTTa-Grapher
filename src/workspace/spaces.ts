/**
 * Purpose: apply manual space and cell positions to cached block geometry.
 * Guarantees: camera, identities and source remain unchanged; both ends of
 *   binding routes follow their owners. [tested: test/space-placement.test.ts; commit=25688ea0aeeb8437e26cc73f9e5475def94f82e6]
 */
import type { BlockPlan } from "../animation.js";
import { structuralPath } from "../blocks.js";
import type { ReductionFrame } from "../reduce-model.js";
import { spacePlacement, type SpacePositions } from "../space-placement.js";
import { lazyMap } from "./lazy.js";

/** Time and space: linear in primitives, regions and routes across the run. */
export function positionBlockSpaces(base: BlockPlan, semantic: readonly ReductionFrame[], positions: SpacePositions, cells: SpacePositions = new Map()): BlockPlan {
  const placement = spacePlacement(semantic, positions, cells);
  const at = (index: number, key: string) => placement.cell(index, structuralPath(key)?.[0] ?? "");
  return {
    ...base,
    primitives: lazyMap(base.primitives, (frame, index) => frame.map((one) => {
      const offset = at(index, one.key);
      return { ...one, x: one.x + offset.x, y: one.y + offset.y,
        tx: one.tx + offset.x, ty: one.ty + offset.y };
    })),
    regions: lazyMap(base.regions, (frame) => frame.map((one) => {
      const offset = placement.region(one.key);
      return { ...one, x: one.x + offset.x, y: one.y + offset.y };
    })),
    routed: lazyMap(base.routed, (frame, index) => frame.map((one) => {
      const turn = one.phase === "source" ? index + 1 : index;
      const from = at(turn, one.sourceKey);
      const into = at(turn, one.targetKey);
      return { ...one, originX: one.originX + from.x, originY: one.originY + from.y,
        targetX: one.targetX + into.x, targetY: one.targetY + into.y };
    })),
    belts: lazyMap(base.belts, (belt, index) => belt === null ? null : {
      ...belt, items: belt.items.map((one) => {
        if (one.originX === undefined) return one;
        const offset = placement.cell(Math.max(0, index - 1), one.key.split("#")[0]!);
        return { ...one, originX: one.originX + offset.x, originY: one.originY! + offset.y };
      }),
    }),
  };
}
