/**
 * Purpose: keep the forms of a nested drawing, and the boxes drawn round them,
 *   clear of each other box by box: each box, innermost first, has what it
 *   holds directly -- its own forms, and the boxes inside it, each measured as
 *   it is drawn -- moved the least that leaves them `gap` apart, and a box that
 *   moves carries everything inside it.
 * Assumes: boxes nest as a tree (`parent` names each box's container and none
 *   is its own ancestor). A box whose container is not among `boxes`, and a
 *   piece whose box is not, stand at the top: a frame that does not draw a
 *   container still draws what it held.
 * Guarantees: at every level the items end `gap` apart, less
 *   `SEPARATION_SLACK`, whenever the solver's rounds can place them inside the
 *   level's room widened to where they already stand; nothing moves on a level
 *   where nothing is closer than that; a box and everything inside it move by
 *   one displacement, so what a box holds keeps its arrangement; nothing is
 *   pushed further out of its level's room than it already was.
 *   [tested 2026-09-27T01:51:21+10:00: test/nested.test.ts, generated nested
 *   drawings]
 * Fails when: the boxes do not nest as a tree, which is refused with a
 *   RangeError naming the box, rather than looping.
 */

import { removeOverlaps, type Rect } from "./vpsc.js";

/** Left, top, right, bottom. */
export type Edges = readonly [number, number, number, number];

/** A displacement. */
export type Move = readonly [number, number];

/** One form: the edges it is drawn at, the box holding it, how hard it resists moving. */
export interface Piece {
  readonly edges: Edges;
  /** The box holding it, or undefined when it stands at the top. */
  readonly box: string | undefined;
  readonly weight: number;
}

/** How the boxes nest, how each is drawn, and what room each gives. */
export interface Nesting {
  /** The box this box sits in, or undefined at the top. */
  readonly parent: (box: string) => string | undefined;
  /**
   * The edges a box is drawn at round `inside`, the edges of everything it
   * holds (null when it holds nothing drawn), once it has moved by `moved`; or
   * null when the box is not drawn at all, which leaves it out of its
   * container's level and its contents out of its container's measure.
   */
  readonly drawn: (box: string, inside: Edges | null, moved: Move) => Edges | null;
  /** The room a box gives what it holds once it has moved by `moved`; the top's when `box` is undefined. */
  readonly room: (box: string | undefined, moved: Move) => Edges;
}

/** How far each piece and each box moved. */
export interface Separation {
  readonly pieces: readonly Move[];
  readonly boxes: ReadonlyMap<string, Move>;
}

function union(left: Edges | null, right: Edges | null): Edges | null {
  if (left === null) return right;
  if (right === null) return left;
  return [
    Math.min(left[0], right[0]),
    Math.min(left[1], right[1]),
    Math.max(left[2], right[2]),
    Math.max(left[3], right[3]),
  ];
}

const shifted = (edges: Edges, move: Move): Edges => [
  edges[0] + move[0],
  edges[1] + move[1],
  edges[2] + move[0],
  edges[3] + move[1],
];

/**
 * Move the pieces and boxes of a nested drawing apart, level by level.
 *
 * Innermost first, because a box is measured round what it holds, and what it
 * holds has to have been arranged before the box can be. The solve at each
 * level is `removeOverlaps`, the call being reduced weighing what its pieces
 * weigh: a box weighs the most its contents do.
 *
 * Time: over the D levels of the tree, one measure of every box, O(D (P + B)),
 * and one solve per level holding two or more items; P pieces, B boxes.
 * Space: O(P + B).
 */
export function separateNested(
  pieces: readonly Piece[],
  boxes: readonly string[],
  nesting: Nesting,
  gap: number,
): Separation {
  const known = new Set(boxes);
  const container = (box: string): string | undefined => {
    const parent = nesting.parent(box);
    return parent !== undefined && known.has(parent) ? parent : undefined;
  };
  const home = (piece: Piece): string | undefined =>
    piece.box !== undefined && known.has(piece.box) ? piece.box : undefined;

  const childBoxes = new Map<string | undefined, string[]>();
  for (const box of boxes) {
    const at = container(box);
    childBoxes.set(at, [...(childBoxes.get(at) ?? []), box]);
  }
  const ownPieces = new Map<string | undefined, number[]>();
  pieces.forEach((piece, index) => {
    const at = home(piece);
    ownPieces.set(at, [...(ownPieces.get(at) ?? []), index]);
  });

  // Depth by walking up, refusing a box that turns out to be its own ancestor.
  const depths = new Map<string, number>();
  const depth = (box: string): number => {
    const seen = new Set<string>();
    const chain: string[] = [];
    let at: string | undefined = box;
    while (at !== undefined && !depths.has(at)) {
      if (seen.has(at)) throw new RangeError(`box ${at} sits inside itself`);
      seen.add(at);
      chain.push(at);
      at = container(at);
    }
    let base = at === undefined ? 0 : (depths.get(at) as number);
    for (const one of chain.reverse()) depths.set(one, (base += 1));
    return depths.get(box) as number;
  };
  const levels: (string | undefined)[] = [...boxes].sort((left, right) => depth(right) - depth(left));
  levels.push(undefined);

  // Everything each box carries when it moves: the pieces and boxes under it.
  const carried = new Map<string, { pieces: number[]; boxes: string[] }>();
  const gather = (box: string): { pieces: number[]; boxes: string[] } => {
    const held = carried.get(box);
    if (held !== undefined) return held;
    const made = { pieces: [...(ownPieces.get(box) ?? [])], boxes: [box] };
    for (const child of childBoxes.get(box) ?? []) {
      const inner = gather(child);
      made.pieces.push(...inner.pieces);
      made.boxes.push(...inner.boxes);
    }
    carried.set(box, made);
    return made;
  };

  const moves: [number, number][] = pieces.map(() => [0, 0]);
  const shifts = new Map<string, [number, number]>(boxes.map((box) => [box, [0, 0]]));
  const edgesOf = (index: number): Edges => shifted((pieces[index] as Piece).edges, moves[index] as Move);

  for (const level of levels) {
    // Measured afresh on every level, since the level before may have moved
    // what a box holds; memoised within the level, where nothing moves.
    const measured = new Map<string, Edges | null>();
    const extent = (box: string): Edges | null => {
      if (measured.has(box)) return measured.get(box) as Edges | null;
      let inside: Edges | null = null;
      for (const index of ownPieces.get(box) ?? []) inside = union(inside, edgesOf(index));
      for (const child of childBoxes.get(box) ?? []) inside = union(inside, extent(child));
      const drawn = nesting.drawn(box, inside, shifts.get(box) as Move);
      measured.set(box, drawn);
      return drawn;
    };
    const items: { edges: Edges; weight: number; pieces: readonly number[]; boxes: readonly string[] }[] = [];
    for (const index of ownPieces.get(level) ?? []) {
      items.push({ edges: edgesOf(index), weight: (pieces[index] as Piece).weight, pieces: [index], boxes: [] });
    }
    for (const box of childBoxes.get(level) ?? []) {
      const edges = extent(box);
      if (edges === null) continue;
      const held = gather(box);
      const weight = held.pieces.reduce((most, index) => Math.max(most, (pieces[index] as Piece).weight), 1);
      items.push({ edges, weight, pieces: held.pieces, boxes: held.boxes });
    }
    if (items.length < 2) continue;
    let bounds: Edges | null = nesting.room(level, level === undefined ? [0, 0] : (shifts.get(level) as Move));
    for (const { edges } of items) bounds = union(bounds, edges);
    const rects: Rect[] = items.map(({ edges, weight }) => ({
      x: (edges[0] + edges[2]) / 2,
      y: (edges[1] + edges[3]) / 2,
      width: edges[2] - edges[0],
      height: edges[3] - edges[1],
      weight,
    }));
    removeOverlaps(rects, gap, bounds as Edges).forEach(([x, y], index) => {
      const rect = rects[index] as Rect;
      const dx = x - rect.x;
      const dy = y - rect.y;
      if (dx === 0 && dy === 0) return;
      const item = items[index] as (typeof items)[number];
      for (const piece of item.pieces) {
        const move = moves[piece] as [number, number];
        move[0] += dx;
        move[1] += dy;
      }
      for (const box of item.boxes) {
        const move = shifts.get(box) as [number, number];
        move[0] += dx;
        move[1] += dy;
      }
    });
  }
  return { pieces: moves, boxes: shifts };
}
