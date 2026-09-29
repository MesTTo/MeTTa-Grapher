/**
 * Purpose: morph obsolete block ink into a recorded value's fixed destination.
 * Assumes: identities come from src/blocks.ts identities and promotions come
 *   from recorded whole carries [source 2026-09-29T22:14:46+10:00:
 *   src/promotions.ts promotionsOf].
 * Guarantees: the value's ink is unchanged; discarded ink and the call backing
 *   keep their own identities, and every destination is a recorded result root
 *   [source 2026-09-29T22:14:46+10:00: src/block-promotions.ts retireIntoValues].
 */
import { beneath } from "./binding-drawing.js";
import { pathKey, roundedRectPath, structuralPath, type Primitive } from "./blocks.js";
import { morphPath } from "./morph-path.js";
import type { Promotion } from "./promotions.js";

const identity = (one: Primitive): string => `${one.kind}:${one.identity || one.key}`;

/** Time: O(P R + C), P primitives, R promotions, C morphed curve coordinates.
 * Space: O(P + C). The value's flight is already drawn by flyLandings.
 */
export function retireIntoValues(before: readonly Primitive[], after: readonly Primitive[], drawn: readonly Primitive[],
  promotions: readonly Promotion[], amount: number): readonly Primitive[] {
  if (promotions.length === 0) return drawn;
  const retained = new Set(after.map(identity)), changing = new Map<string, Primitive>();
  for (const promotion of promotions) {
    const source = before.filter(one => beneath(structuralPath(one.key) ?? [], [promotion.cell, ...promotion.value]));
    const sourceKeys = new Set(source.map(identity));
    const root = pathKey([promotion.cell, ...promotion.redex]);
    const destination = after.filter(one => beneath(structuralPath(one.key) ?? [], [promotion.cell, ...promotion.redex]));
    // A whole recorded value must really survive in this lane. A fork copy
    // bearing fresh identities never becomes a handoff from the consumed ink.
    if (!destination.some(one => (one.key === `b:${root}` || one.key === `t:${root}`) && sourceKeys.has(identity(one)))) continue;
    const backing = destination.find(one => one.kind === "path" && one.key === `b:${root}`) ??
      destination.find(one => one.kind === "path" && one.key === `o:${root}`);
    const glyph = destination.find(one => one.kind === "text" && sourceKeys.has(identity(one)));
    const hit = destination.find(one => one.kind === "hit" && one.key === `r:${root}`);
    const room = backing === undefined ? hit : { ...backing, x: backing.tx, y: backing.ty };
    if (room === undefined || glyph === undefined) throw new RangeError(`promoted block ${root} has no settled room or glyph`);
    const x = room.x + room.w / 2, y = room.y + room.h / 2;
    const path = backing?.path ?? roundedRectPath(room.w, room.h, room.h / 2);
    for (const old of before) {
      // A leaf retains the call's container for this step. It also needs one
      // contour morph when its old rows and new pill have different segments.
      const container = backing !== undefined && identity(old) === identity(backing) && !sourceKeys.has(identity(old));
      if (old.kind === "hit" || retained.has(identity(old)) && !container ||
        !beneath(structuralPath(old.key) ?? [], [promotion.cell, ...promotion.redex])) continue;
      const blend = (from: number, to: number): number => from + (to - from) * amount;
      changing.set(identity(old), old.kind === "path" ? {
        ...(container ? backing : old), path: morphPath(old.path, path, amount), tx: blend(old.tx, room.x), ty: blend(old.ty, room.y),
        w: blend(old.w, room.w), h: blend(old.h, room.h), radius: blend(old.radius, backing?.radius ?? room.h / 2),
        opacity: container ? blend(old.opacity, backing.opacity) : old.opacity * (1 - amount),
      } : {
        ...old, x: blend(old.x, x), y: blend(old.y, y), size: blend(old.size, glyph.size),
        opacity: old.opacity * (1 - amount),
      });
    }
  }
  const placed = new Set<string>();
  return drawn.flatMap(one => {
    const key = identity(one), replacement = changing.get(key);
    if (replacement === undefined) return [one];
    if (placed.has(key)) return [];
    placed.add(key);
    return [replacement];
  });
}
