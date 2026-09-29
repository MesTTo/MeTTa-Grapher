/**
 * Purpose: apply manual space and cell positions to cached block geometry.
 * Guarantees: camera, identities and source remain unchanged; both ends of
 *   binding routes follow their owners. Parked arrivals use their source
 *   slot's position until reflow moves them to the destination [tested
 *   2026-09-29T10:03:45+10:00: test/space-placement.test.ts,
 *   test/block-carry-fit.test.ts].
 */
import type { BlockPlan } from "../animation.js";
import { beneathSpan } from "../binding-drawing.js";
import { structuralPath, type Primitive } from "../blocks.js";
import type { ReductionFrame } from "../reduce-model.js";
import { spacePlacement, type SpacePositions } from "../space-placement.js";
import { lazyMap } from "./lazy.js";

/** Time: O(P·H + R), P primitives, H arrival slots, R regions and routes. Space: O(P + R). */
export function positionBlockSpaces(base: BlockPlan, semantic: readonly ReductionFrame[], positions: SpacePositions, cells: SpacePositions = new Map()): BlockPlan {
  const placement = spacePlacement(semantic, positions, cells);
  const at = (index: number, key: string) => placement.cell(index, structuralPath(key)?.[0] ?? "");
  const move = (frame: readonly Primitive[], offsetOf: (key: string) => { readonly x: number; readonly y: number }): Primitive[] => frame.map(one => {
    const offset = offsetOf(one.key);
    return { ...one, x: one.x + offset.x, y: one.y + offset.y,
      tx: one.tx + offset.x, ty: one.ty + offset.y };
  });
  return {
    ...base,
    primitives: lazyMap(base.primitives, (frame, index) => move(frame, key => at(index, key))),
    arrivals: lazyMap(base.arrivals, (arrival, index) => arrival === null ? null : {
      ...arrival, parked: move(arrival.parked, key => {
        const path = structuralPath(key) ?? [];
        const slot = arrival.slots.find(([cell, at, landed, run, landsIn]) =>
          beneathSpan(path, [landsIn ?? cell], landed ?? at, run));
        // A parked copy already carries its destination identity, but still
        // occupies the source slot until the enclosing layout reflows.
        return placement.cell(index - 1, slot?.[0] ?? path[0] ?? "");
      }),
    }),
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
