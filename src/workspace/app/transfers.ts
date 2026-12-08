/**
 * Purpose: moving a graph by dragging it: finding the space under the drop,
 *   taking the graph out of its program's source and putting it into the
 *   target's, or setting it aside on the open canvas, reducing every program
 *   the move changes before any is published, and easing the moved graph in
 *   from where it was released.
 * Guarantees: graph transfers rewrite source, and fragments on the open canvas
 *   are serialized as inactive comments. A transfer prepares both affected runs
 *   before publishing either source. Drops ease from their released positions
 *   [tested 2026-09-27T06:50:15+10:00: node tools/workspace-page.mjs --check,
 *   which runs tools/workspace-interactions.mjs,
 *   tools/workspace-transitions.mjs and tools/workspace-presentation.mjs].
 * Fails when: the workspace is switched, a program removed or a source changed
 *   while the engine answers: the move is refused with a notice and every
 *   program it touched is put back as it was [source 2026-10-01T00:53:42+10:00:
 *   src/workspace/app/transfers.ts `transferGraph` and its rollbacks].
 * Guarded by: one thread; `transferGraph` reads `activation`, the cards and
 *   both sources again after every await [source 2026-10-01T00:53:42+10:00:
 *   src/workspace/app/transfers.ts `transferGraph`].
 */

import { drawingStep, type Placement } from "../model.js";
import { cellOf } from "../../stage.js";
import { asideComment, changeAside, type Aside, type Inserted } from "../transfer.js";
import type { Nudge } from "../nudge.js";
import { askBlocks, blocksOf, frameAt, restoreRun } from "../run.js";
import type { Workbench, Card } from "./workbench.js";

/** The transfers part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createTransfers(ctx: Workbench) {
  function dropSpace(clientX: number, clientY: number): { id: string; space: string } | null {
    let found: { id: string; space: string } | null = null;
    let area = Infinity;
    for (const card of ctx.cards.values()) {
      if (!card.program.visible) continue;
      const scene = ctx.drawing.sceneOf(card);
      const ctm = card.node.querySelector("svg")?.getScreenCTM();
      if (scene === null || ctm == null) continue;
      const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      const [scale, x, y] = scene.camera;
      const at = { x: (point.x - x) / scale, y: (point.y - y) / scale };
      for (const region of scene.regions) {
        if (region.style !== "space" || (region.opacity ?? 1) === 0 || at.x < region.x || at.y < region.y ||
          at.x > region.x + region.width || at.y > region.y + region.height) continue;
        const size = region.width * region.height;
        if (size < area) { area = size; found = { id: card.program.id, space: region.key.slice(6) }; }
      }
    }
    return found;
  }

  function worldPoint(clientX: number, clientY: number): Placement {
    const rect = ctx.canvas.getBoundingClientRect();
    return { x: (clientX - rect.left - ctx.workspace.pan.x) / ctx.workspace.scale,
      y: (clientY - rect.top - ctx.workspace.pan.y) / ctx.workspace.scale };
  }

  /** A grip sits outside its graph; membership follows the graph's anchor. */
  function dropAt(point: Placement): ReturnType<typeof dropSpace> {
    const rect = ctx.canvas.getBoundingClientRect();
    return dropSpace(rect.left + ctx.workspace.pan.x + point.x * ctx.workspace.scale,
      rect.top + ctx.workspace.pan.y + point.y * ctx.workspace.scale);
  }

  /** Capture before reparenting, in coordinates shared by every program.
   * Time and space: O(n), n = nodes in the current frame.
   */
  function graphPositions(card: Card, cell: string): Map<string, Placement> {
    const positions = new Map<string, Placement>();
    // Read visible centres only on a drop. Text metrics differ between views;
    // transferring nominal baselines introduces a jump when switching views.
    // Time and space: O(n), n = rendered atoms in this program.
    for (const node of card.node.querySelectorAll<SVGGraphicsElement>(".ws-atom")) {
      if (node.dataset["cell"] !== cell) continue;
      const box = node.getBoundingClientRect();
      positions.set((JSON.parse(node.dataset["path"]!) as number[]).join(","),
        worldPoint(box.x + box.width / 2, box.y + box.height / 2));
    }
    return positions;
  }

  /** Invert the destination layout before painting, then release its offsets.
   * Parent transforms must be inverted too, as in Svelte's FLIP implementation:
   * https://github.com/sveltejs/svelte/blob/803f59b171e1f962c0b0acb20dba2074bc9d2e84/packages/svelte/src/animate/index.js
   */
  function settleDrop(card: Card, inserted: Inserted, at: Placement, path: readonly number[], origins: ReadonlyMap<string, Placement>): void {
    const run = ctx.drawing.visibleRun(card)!;
    const scene = ctx.drawing.sceneOf(card)!;
    const matrix = card.node.querySelector("svg")!.getScreenCTM()!.inverse();
    const room = ctx.canvas.getBoundingClientRect();
    const into = (point: Placement): Placement => {
      const local = new DOMPoint(room.left + ctx.workspace.pan.x + point.x * ctx.workspace.scale,
        room.top + ctx.workspace.pan.y + point.y * ctx.workspace.scale).matrixTransform(matrix);
      return { x: (local.x - scene.camera[1]) / scene.camera[0], y: (local.y - scene.camera[2]) / scene.camera[0] };
    };
    const wanted = [...inserted.prefix, ...path].join(",");
    const from = into(origins.get(path.join(",")) ?? at);
    const drawn = graphPositions(card, inserted.cell);
    if (card.program.view === "graph") {
      const positions = new Map(frameAt(run, 0, ctx.law).nodes.map((node) => [node.key, node]));
      const nodes = run.frames[0]!.nodes.filter((node) => cellOf(node) === inserted.cell)
        .map((node) => ({ ...node, ...positions.get(node.key)! }));
      const anchor = nodes.find((node) => (node.at ?? []).join(",") === wanted) ??
        nodes.find((node) => path.at(-1) === 0 && (node.at ?? []).join(",") === [...inserted.prefix, ...path.slice(0, -1)].join(",")) ??
        nodes.find((node) => (node.at ?? []).join(",") === inserted.prefix.join(",")) ?? nodes[0];
      if (anchor === undefined) throw new RangeError("inserted graph has no drawn nodes");
      const anchorAt = into(drawn.get((anchor.at ?? []).join(","))!);
      for (const node of nodes) {
        const relative = (node.at ?? []).slice(inserted.prefix.length);
        const belongs = inserted.prefix.every((part, i) => node.at?.[i] === part);
        const origin = belongs ? origins.get(relative.join(",")) : undefined;
        const before = origin === undefined ? null : into(origin);
        const current = drawn.get((node.at ?? []).join(","));
        const position = current === undefined ? node : into(current);
        card.nudges.set(node.key, { dx: before === null ? from.x - anchorAt.x : before.x - position.x,
          dy: before === null ? from.y - anchorAt.y : before.y - position.y });
      }
    } else {
      const glyphs = blocksOf(run, ctx.law).primitives[0]!.filter((one) => one.kind === "text" && one.at?.[0] === inserted.cell);
      const atPath = (parts: string) => glyphs.find((one) => one.at!.slice(1).join(",") === parts);
      const anchor = atPath(wanted) ?? atPath([wanted, "0"].filter(Boolean).join(",")) ?? glyphs[0];
      if (anchor === undefined) throw new RangeError("inserted graph has no drawn blocks");
      const anchorAt = into(drawn.get(anchor.at!.slice(1).join(","))!);
      card.cells.set(inserted.cell, { x: from.x - anchorAt.x, y: from.y - anchorAt.y });
      card.placed = null;
    }
    card.returning = { elapsed: 0, automatic: true, nudges: new Map(card.nudges), cells: new Map(card.cells) };
    card.moved += 1;
    ctx.drawing.paintProgram(card.program.id);
    ctx.loop.wake();
  }

  /** Prepare every changed program before publishing either side of a move. */
  async function transferGraph(id: string, cell: string | Aside, target: ReturnType<typeof dropSpace>, at: Placement, rollback: ReadonlyMap<string, Nudge> = new Map(), path: readonly number[] = [], restore?: () => void): Promise<void> {
    const revision = ctx.activation;
    const card = ctx.programs.find(id);
    const original = card.program.source;
    const destination = target === null ? null : ctx.programs.find(target.id);
    const targetSource = destination?.program.source;
    if (destination !== null) { destination.program.playing = false; destination.returning = null; }
    const step = card.program.run === null ? 0 : drawingStep(card.program.run, card.program.cursor);
    const origins = typeof cell === "string" ? graphPositions(card, cell) : new Map<string, Placement>();
    const rollbacks: (() => void)[] = [];
    try {
      await ctx.programs.engineReady();
      if (ctx.cards.get(id) !== card) return;
      if (revision !== ctx.activation) throw new Error("workspace changed during the drop; try again");
      if (destination !== null && ctx.cards.get(destination.program.id) !== destination) throw new Error("destination was removed during the drop");
      if (card.program.source !== original || destination?.program.source !== targetSource) throw new Error("source changed during the drop; try again");
      const snapshot = { source: original, run: card.program.run === null ? null : { semantic: card.program.run.semantic } };
      const taken = typeof cell === "string" ? await ctx.bench.call("take", snapshot, step, cell) :
        { fragment: cell, source: changeAside(original, cell.id, ""), at: original.indexOf(asideComment(cell)) };
      const changed = new Map<Card, string>();
      let inserted: Inserted | null = null;
      if (target === null) {
        const fragment: Aside = { ...taken.fragment, id: typeof cell === "string" ? crypto.randomUUID() : cell.id, ...at };
        const offset = Math.max(0, taken.at);
        changed.set(card, taken.source.slice(0, offset) + asideComment(fragment) + "\n" + taken.source.slice(offset));
      } else if (destination === card) {
        inserted = await ctx.bench.call("put", taken.source, taken.fragment, target.space, Math.max(0, taken.at));
        changed.set(card, inserted.source);
      } else {
        changed.set(card, taken.source);
        // Run after the destination's existing setup, including its equations.
        inserted = await ctx.bench.call("put", targetSource!, taken.fragment, target.space);
        changed.set(destination!, inserted.source);
      }
      const base = ctx.law;
      const prepared = await Promise.all([...changed].map(async ([owner, source]) => {
        const result = await ctx.bench.call("reduce", source, base);
        const run = restoreRun(result.layout);
        // A card drawn as blocks takes its new run laid out as blocks, which
        // the worker makes, so the drop settles on drawn blocks (settleDrop).
        if (owner.program.view === "blocks") await askBlocks(run, base, (semantic, paced) => ctx.bench.call("blocks", semantic, paced));
        return {
          owner,
          source,
          run,
          diagnostics: result.diagnostics,
          fragments: result.fragments,
          settings: result.settings,
        };
      }));
      if (revision !== ctx.activation || ctx.cards.get(id) !== card || card.program.source !== original ||
          (destination !== null && (ctx.cards.get(destination.program.id) !== destination || destination.program.source !== targetSource))) {
        throw new Error("workspace or source changed during the drop; try again");
      }
      for (const { owner } of prepared) {
        const program = { ...owner.program };
        const nudges = new Map(owner.nudges), cells = new Map(owner.cells);
        const returning = owner.returning;
        const fragments = owner.fragments;
        const resolved = owner.resolved;
        rollbacks.push(() => {
          Object.assign(owner.program, program);
          owner.nudges.clear();
          for (const [key, value] of nudges) owner.nudges.set(key, value);
          owner.cells.clear();
          for (const [key, value] of cells) owner.cells.set(key, value);
          owner.returning = returning;
          owner.fragments = fragments;
          owner.resolved = resolved;
          owner.placed = null;
          owner.drawn = "";
        });
      }
      for (const { owner, source, run, diagnostics, fragments, settings: resolved } of prepared) {
        owner.program.source = source;
        owner.program.run = run;
        owner.program.cursor = 0;
        owner.program.playing = false;
        owner.program.error = null;
        owner.program.diagnostics = diagnostics;
        owner.program.stale = false;
        owner.fragments = fragments;
        owner.resolved = { settings: resolved, base };
        owner.nudges.clear();
        owner.cells.clear();
        owner.returning = null;
        owner.placed = null;
        owner.drawn = "";
        ctx.drawing.paintFragments(owner);
        ctx.sidebar.paintEntry(owner.program.id);
        ctx.drawing.paintProgram(owner.program.id);
      }
      if (inserted !== null) settleDrop(destination!, inserted, at, path, origins);
    } catch (error) {
      if (revision !== ctx.activation) ctx.shell.notice("Move cancelled after switching workspaces.", "word");
      else ctx.shell.notice(`Could not move graph: ${(error as Error).message}`, "error");
      for (const rollback of rollbacks) rollback();
      if (ctx.cards.get(id) !== card) return;
      // An edit or removal while the engine was awaited owns the newer state.
      if (card.program.source !== original) return;
      restore?.();
      card.nudges.clear();
      for (const [key, offset] of rollback) card.nudges.set(key, offset);
      card.drawn = "";
      ctx.drawing.paintProgram(id);
      ctx.drawing.paintFragments(card);
      if (destination !== null && destination !== card && ctx.cards.get(destination.program.id) === destination) {
        ctx.sidebar.paintEntry(destination.program.id);
        ctx.drawing.paintProgram(destination.program.id);
        ctx.drawing.paintFragments(destination);
      }
      ctx.sidebar.paintEntry(id);
    }
  }

  return { worldPoint, dropAt, transferGraph };
}

/** What the transfers part offers the others. */
export type Transfers = ReturnType<typeof createTransfers>;
