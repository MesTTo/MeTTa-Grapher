/**
 * Purpose: draw retained promotions and computed replacements from their
 *   recorded origins, with one placement per block identity.
 * Assumes: identities come from src/blocks.ts identities and promotions come
 *   from recorded whole carries [source 2026-09-29T22:14:46+10:00:
 *   src/promotions.ts promotionsOf].
 * Guarantees: a promoted value's ink is unchanged; discarded ink and the call
 *   backing keep their own identities. Computed ink opens at the recorded
 *   redex's settled head [source 2026-09-30T01:36:11+10:00:
 *   src/block-rewrites.ts growRewrites and retireIntoValues].
 */
import { beneath } from "./binding-drawing.js";
import { pathKey, roundedRectPath, scaledInk, structuralPath, type Primitive, type Rewrites } from "./blocks.js";
import { morphPath } from "./morph-path.js";
import { absorbing, emerging } from "./rewrite-motion.js";
import type { Promotion } from "./promotions.js";

const identity = (one: Primitive): string => `${one.kind}:${one.identity || one.key}`;

/** Replace placements once per identity, including a cross-fading contour. */
function replacedInk(drawn: readonly Primitive[], changing: ReadonlyMap<string, Primitive>): Primitive[] {
  const placed = new Set<string>();
  return drawn.flatMap(one => {
    const key = identity(one), replacement = changing.get(key);
    if (replacement === undefined) return [one];
    if (placed.has(key)) return [];
    placed.add(key);
    return [replacement];
  });
}

/** Fresh ink grows from the old redex's head; consumed ink converges there.
 * The call's retained backing reshapes while its contents change. A recorded
 * whole promotion instead uses retireIntoValues below.
 * Time: O(R log R + R P d + C), R redexes, P primitives, d path depth,
 * C transformed path coordinates.
 * Space: O(P + C). All positions come from the settled source, so seeking has
 * no history [source 2026-09-30T01:36:11+10:00: src/block-rewrites.ts growRewrites].
 */
export function growRewrites(before: readonly Primitive[], after: readonly Primitive[], drawn: readonly Primitive[],
  rewrites: Rewrites, amount: number): readonly Primitive[] {
  if (rewrites.length === 0) return drawn;
  const was = new Map(before.map(one => [identity(one), one])), kept = new Set(after.map(identity));
  const changing = new Map<string, Primitive>();
  const exit = absorbing(amount), enter = emerging(amount);
  // An inner rewrite owns its ink if a recorded step names nested redexes.
  for (const { at, from } of [...rewrites].sort((a, b) => a.at.length - b.at.length)) {
    const root = pathKey(at);
    const old = before.filter(one => beneath(structuralPath(one.key) ?? [], at));
    const fresh = after.filter(one => beneath(structuralPath(one.key) ?? [], at));
    const promoted = from.length > at.length && beneath(from, at) && fresh.some(one => {
      const source = was.get(identity(one));
      return (one.key === `b:${root}` || one.key === `t:${root}`) && source !== undefined && beneath(structuralPath(source.key) ?? [], from);
    });
    if (promoted || old.length === 0) continue;
    const backing = old.find(one => one.kind === "path" && one.key === `b:${root}`);
    const head = old.find(one => one.kind === "text" && one.key === `t:${pathKey([...at, 0])}`) ??
      old.find(one => one.kind === "text" && one.key === `t:${root}`);
    if (head === undefined && backing === undefined) continue; // A folded head has no separate block.
    const x = head?.x ?? backing!.tx + backing!.w / 2, y = head?.y ?? backing!.ty + backing!.h / 2;
    const place = (one: Primitive, distance: number, scale: number, entering: boolean): Primitive => {
      const cx = one.kind === "path" ? one.tx + one.w / 2 : one.x;
      const cy = one.kind === "path" ? one.ty + one.h / 2 : one.y;
      const progress = entering ? distance : 1 - distance;
      return scaledInk(one, scale, x + (cx - x) * progress - cx * scale, y + (cy - y) * progress - cy * scale);
    };
    for (const one of old) {
      if (one.kind === "hit" || kept.has(identity(one))) continue;
      changing.set(identity(one), { ...place(one, exit.travel, exit.scale, false), opacity: one.opacity * exit.opacity });
    }
    for (const one of fresh) {
      if (one.kind === "hit" || was.has(identity(one))) continue;
      changing.set(identity(one), { ...place(one, enter.travel, enter.scale, true), opacity: one.opacity * enter.opacity });
    }
    const target = fresh.find(one => one.kind === "path" && one.key === `b:${root}`);
    if (backing !== undefined && target !== undefined && identity(backing) === identity(target)) {
      const blend = (a: number, b: number): number => a + (b - a) * amount;
      changing.set(identity(backing), { ...target, path: morphPath(backing.path, target.path, amount),
        tx: blend(backing.tx, target.tx), ty: blend(backing.ty, target.ty), w: blend(backing.w, target.w), h: blend(backing.h, target.h),
        radius: blend(backing.radius, target.radius), opacity: blend(backing.opacity, target.opacity) });
    }
  }
  return replacedInk(drawn, changing);
}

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
  return replacedInk(drawn, changing);
}
