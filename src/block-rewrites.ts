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
 *   Ink a rewrite takes away or brings keeps its size: taken ink moves toward
 *   where the answer is made and fades, brought ink moves out of there and
 *   fades in, and only a kept container reshapes, so a redex is never
 *   shrunk away nor an answer grown [reported 2026-09-30 14:02: "rather than
 *   moving towards it but removing the opacity so that it looks like it
 *   transitioned"; tested 2026-09-30T21:45:55+10:00: test/computed-rewrites.test.ts
 *   sizes over every catalog program and both generated suites; tested 2026-09-30T15:03:16+10:00:
 *   test/promotions.test.ts, the call's block reshaping into the value's room].
 */
import { beneath } from "./binding-drawing.js";
import { pathKey, roundedRectPath, type Primitive, type Rewrites } from "./blocks.js";
import { morphPath } from "./morph-path.js";
import { appearing, arrived, departed, leaving } from "./rewrite-motion.js";
import type { Promotion } from "./promotions.js";

const identity = (one: Primitive): string => `${one.kind}:${one.identity || one.key}`;

/** Ink moved so its centre goes `share` of the way from where it stands to a point, at its own size. */
function toward(one: Primitive, x: number, y: number, share: number): Primitive {
  const cx = one.kind === "path" ? one.tx + one.w / 2 : one.x;
  const cy = one.kind === "path" ? one.ty + one.h / 2 : one.y;
  const dx = (x - cx) * share, dy = (y - cy) * share;
  return { ...one, x: one.x + dx, y: one.y + dy, tx: one.tx + dx, ty: one.ty + dy };
}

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

/** Fresh ink comes out of the old redex's head and fades in; consumed ink
 * moves there and fades out, both at their own size. The call's retained
 * backing reshapes while its contents change. A recorded whole promotion
 * instead uses retireIntoValues below.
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
  const exit = { opacity: leaving(amount), travel: departed(amount) };
  const enter = { opacity: appearing(amount), travel: arrived(amount) };
  // An inner rewrite owns its ink if a recorded step names nested redexes.
  for (const { at, from } of [...rewrites].sort((a, b) => a.at.length - b.at.length)) {
    const root = pathKey(at);
    const old = before.filter(one => beneath(one.at ?? [], at));
    const fresh = after.filter(one => beneath(one.at ?? [], at));
    const promoted = from.length > at.length && beneath(from, at) && fresh.some(one => {
      const source = was.get(identity(one));
      return (one.key === `b:${root}` || one.key === `t:${root}`) && source !== undefined && beneath(source.at ?? [], from);
    });
    if (promoted || old.length === 0) continue;
    const backing = old.find(one => one.kind === "path" && one.key === `b:${root}`);
    const head = old.find(one => one.kind === "text" && one.key === `t:${pathKey([...at, 0])}`) ??
      old.find(one => one.kind === "text" && one.key === `t:${root}`);
    if (head === undefined && backing === undefined) continue; // A folded head has no separate block.
    const x = head?.x ?? backing!.tx + backing!.w / 2, y = head?.y ?? backing!.ty + backing!.h / 2;
    for (const one of old) {
      if (one.kind === "hit" || kept.has(identity(one))) continue;
      changing.set(identity(one), { ...toward(one, x, y, exit.travel), opacity: one.opacity * exit.opacity });
    }
    for (const one of fresh) {
      if (one.kind === "hit" || was.has(identity(one))) continue;
      changing.set(identity(one), { ...toward(one, x, y, 1 - enter.travel), opacity: one.opacity * enter.opacity });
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

/**
 * What a recorded promotion leaves behind: the call's own block reshapes into
 * the value's settled room over the whole step, fading as it goes unless the
 * slot keeps it as its container, as the graph lane morphs the call's root;
 * the call's other ink moves toward that room at its own size and fades out
 * as consumed ink does.
 * Time: O(P R + C), P primitives, R promotions, C morphed curve coordinates.
 * Space: O(P + C). The value's flight is already drawn by flyLandings.
 */
export function retireIntoValues(before: readonly Primitive[], after: readonly Primitive[], drawn: readonly Primitive[],
  promotions: readonly Promotion[], amount: number): readonly Primitive[] {
  if (promotions.length === 0) return drawn;
  const retained = new Set(after.map(identity)), changing = new Map<string, Primitive>();
  const going = leaving(amount), gone = departed(amount);
  for (const promotion of promotions) {
    const source = before.filter(one => beneath(one.at ?? [], [promotion.cell, ...promotion.value]));
    const sourceKeys = new Set(source.map(identity));
    const root = pathKey([promotion.cell, ...promotion.redex]);
    const destination = after.filter(one => beneath(one.at ?? [], [promotion.cell, ...promotion.redex]));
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
        !beneath(old.at ?? [], [promotion.cell, ...promotion.redex])) continue;
      const blend = (from: number, to: number): number => from + (to - from) * amount;
      const call = old.kind === "path" && old.key === `b:${root}`;
      changing.set(identity(old), container || call ? {
        ...(container ? backing : old), path: morphPath(old.path, path, amount), tx: blend(old.tx, room.x), ty: blend(old.ty, room.y),
        w: blend(old.w, room.w), h: blend(old.h, room.h), radius: blend(old.radius, backing?.radius ?? room.h / 2),
        opacity: container ? blend(old.opacity, backing.opacity) : old.opacity * (1 - amount),
      } : { ...toward(old, x, y, gone), opacity: old.opacity * going });
    }
  }
  return replacedInk(drawn, changing);
}
