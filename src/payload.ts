/**
 * Purpose: encode a completed reduction for the shared player, and say the two
 *   things about a run that a renderer holding one turn's terms cannot work out.
 * Assumes: frames arrive already composed, each naming its heads by the program
 *   slot they came from; a substitution record carries the key of the node its
 *   value left, which is the key the frames were reconciled under.
 * Guarantees: nothing here writes into what it was given; a value the last
 *   rewrite carried on is linked to the binding that takes it only when BOTH
 *   claims hold, so a hop is never drawn between two values that merely spell
 *   the same; and shortening the payload takes only source text, leaving the
 *   leading letter and the dotted tail that readers split on.
 * Fails when: a trace event is not a call or an exit, carries an answer on a
 *   call, or carries none on an exit. All three are refused rather than drawn.
 * [source: pettagrapher/anim.py, the Python this was ported from;
 *   commit=b59670748a2369e6b80f120bcd1f6fe0fa35c061]
 * [tested: build/test/payload.test.js; commit=b59670748a2369e6b80f120bcd1f6fe0fa35c061]
 */

import {
  ANSWER_COLOR,
  CANVAS_BG,
  RUNNING_BG,
  TRAY_BORDER,
  regionStyleRecords,
  roleStyleRecords,
} from "./color.js";
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from "./field.js";
import { compareText, roundHalfEven } from "./python.js";
import type { Frame } from "./frames.js";
import { cellsOf } from "./regions.js";
import type { Collected, ReductionFrame } from "./reduce-model.js";
import {
  DEFAULT_GRAPHER_SETTINGS,
  settingsToJson,
  type GrapherSettings,
} from "./settings.js";
import {
  substitutionRecords,
  type BindingRecord,
  type RouteRecord,
  type TrailHop,
} from "./substitution.js";
import type { Atom } from "metta-node";

/**
 * JSON that can be embedded in a `<script>` without closing it, in ASCII.
 *
 * `&`, `<` and `>` are escaped rather than the closing tag being searched for,
 * because a payload holds a program's own source text and a program may write
 * `</script` in a string.
 *
 * Everything above ASCII is escaped too, one UTF-16 unit at a time, which is
 * what Python's `ensure_ascii` does and what makes the embedded text survive a
 * document served in any encoding: `é` is `\u00e9` and an astral character is
 * its two surrogates.
 */
export function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(
      /[\u0080-\uffff]/g,
      (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
    )
    .replaceAll("&", "\\u0026")
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e");
}

/**
 * What each match on this frame bound, and the two cells it moves between.
 *
 * One group per match that bound something, naming the cell holding the call the
 * values came out of and the cell holding the equation instance they go into.
 * Both ends are named per MATCH rather than once for the frame: `(coin)` matches
 * `(= (coin) Heads)` and `(= (coin) Tails)` at the same time, and a context
 * belongs to one of them.
 */
export interface BindingGroup {
  readonly from: string;
  readonly into: string;
  readonly bindings: readonly BindingRecord[];
  /**
   * What this rewrite leaves standing in the term it produces. Not geometry: it
   * is the reason a binding two frames later is the SAME value carried on rather
   * than a value that happens to be spelled the same.
   */
  readonly carried: readonly BindingRecord[];
}

export function bindingGroups(semantic: ReductionFrame): BindingGroup[] {
  if (semantic.matches.length === 0) return [];
  const cells = cellsOf(semantic);
  const [offset, count] = semantic.focus ?? [0, cells.length];
  // The instances are the last cells inside the focus, in `matches` order, which
  // is the order `framesInProgram` names them in.
  const first = offset + count - semantic.matches.length;
  const groups: BindingGroup[] = [];
  semantic.matches.forEach((match, position) => {
    if (match.bindings.length === 0) return;
    groups.push({
      from: cells[offset + match.call] as string,
      into: cells[first + position] as string,
      bindings: substitutionRecords(match.bindings),
      carried: substitutionRecords(match.carried),
    });
  });
  return groups;
}

/**
 * Link a value the last rewrite CARRIED ON to the binding that takes it.
 *
 * A binding is not always the first thing that happened to its value. An
 * equation's body can leave a value standing inside the next call, and the step
 * after binds it from there. Drawn as two unrelated transfers that reads as the
 * value appearing twice; drawn as a hop and then another hop, it reads as the
 * propagation it is.
 *
 * Two separate claims have to hold, and the link is drawn only when both do. The
 * earlier rewrite must have CARRIED the value on, which is read off the
 * equation's own body rather than searched for. And the node the later binding
 * leaves must be the node the earlier one left, which is the key the frames were
 * reconciled under. Together those say the value reached here by being carried:
 * a node inside a redex survives the rewrite only by being written into the
 * body, and one that did not survive gets a new key and no hop.
 *
 * The node's POSITION is deliberately not the link. Between the two rewrites the
 * term reduces around the value, so it moves while remaining the same value.
 * Keying on the path found two of these in the whole corpus; keying on the
 * identity the animation already maintains finds them where they are.
 *
 * One hop back, not the whole history. A value threaded through a fold
 * propagates at every step, and a frame carrying thirty ghosts says less than a
 * frame carrying one.
 */
export function propagationTrails(
  semanticFrames: readonly ReductionFrame[],
  frames: readonly Frame[],
): Frame[] {
  if (semanticFrames.length !== frames.length) {
    throw new RangeError(
      `propagationTrails was given ${frames.length} frames and ` +
        `${semanticFrames.length} of what they mean`,
    );
  }
  let carriedOn = new Map<string, TrailHop>();
  return frames.map((frame, index) => {
    const semantic = semanticFrames[index] as ReductionFrame;
    const drawn = new Set(frame.nodes.map((node) => node.key));
    // A node the frame stopped drawing ends its chain. Keeping the entry would
    // let a key minted again later inherit a hop from a node that is not the one
    // it names.
    carriedOn = new Map([...carriedOn].filter(([key]) => drawn.has(key)));
    const transfers: RouteRecord[] = [];
    const substitutions = (frame.substitutions ?? []).map((record) => {
      if ((record.phase ?? "transfer") !== "transfer") return record;
      const hop = carriedOn.get(record.sourceKey);
      const made: RouteRecord =
        hop !== undefined && hop.value === record.value
          ? { ...record, trail: [hop] }
          : record;
      transfers.push(made);
      return made;
    });
    if (transfers.length === 0) return { ...frame, substitutions };
    // What this frame's rewrites carry on, held at the ORIGIN of the same match:
    // the ghost is drawn where the value was picked up, which is the place it
    // will have left by the time the next hop is drawn.
    const origins = new Map<string, RouteRecord>();
    for (const record of transfers) {
      origins.set(JSON.stringify([record.cell, record.variable]), record);
    }
    const next = new Map(carriedOn);
    for (const group of bindingGroups(semantic)) {
      for (const entry of group.carried) {
        const record = origins.get(JSON.stringify([group.from, entry.variable]));
        if (record === undefined || record.sourceKey === "") continue;
        next.set(record.sourceKey, {
          x: record.originX,
          y: record.originY,
          value: record.value,
          role: record.role,
          width: record.originWidth,
          scale: record.scale,
        });
      }
    }
    carriedOn = next;
    return { ...frame, substitutions };
  });
}

/**
 * How many ways one call ran at once, or 1 when it ran the one way.
 *
 * A hyperpose call starts every source lane together, and its first parallel
 * frame IS those lanes, so the belt below splits the same number of ways the fan
 * above does.
 */
export function laneCount(frames: readonly ReductionFrame[]): number {
  for (const frame of frames) {
    if (frame.kind === "parallel") return Math.max(1, frame.frontier.length);
  }
  return 1;
}

/**
 * Each frame as the WHOLE program, with one call at its current step.
 *
 * `before` and `after` are the program's other calls as (slot, atom) pairs, in
 * source order. They are the same atoms frame after frame, so they key the same,
 * hold still, and read as what they are: other calls waiting their turn. Drawing
 * only the reduced call let the player pair its nodes with an unrelated call's
 * and morph one into the other.
 *
 * Each head is named by the program slot it came from rather than by its
 * position, so a call that finishes and leaves does not rename the rest.
 */
export function framesInProgram(
  frames: readonly ReductionFrame[],
  before: readonly (readonly [string, Atom] | readonly [string, Atom, string])[],
  after: readonly (readonly [string, Atom])[],
  slot: string,
  collected: readonly Collected[],
  turns: ReadonlyMap<string, number>,
  spaces: readonly (readonly [string, string])[] = [],
): ReductionFrame[] {
  // What a parallel call shows is two different lists at two moments: its
  // BRANCHES, once, and then the answers observed so far, growing. They are
  // named apart because they are not each other. Sharing one name made one cell
  // the first branch in one frame and the first answer in the next, so it
  // reserved room for the larger and its pane came out three times its
  // siblings'.
  const kinds = frames.map((frame) => frame.kind);
  const marks = kinds.map((kind, index) => {
    // The alternatives a collapse is gathering are separate terms and have to be
    // named apart, or all of them share the call's one name and a reconciler
    // pairs the first with the second.
    if (kind === "join-wait") return "c";
    if (kind !== "parallel") return "";
    return index > 0 && kinds[index - 1] === "parallel" ? "a" : "b";
  });
  const sortedTurns = [...turns].sort(
    (left, right) => compareText(left[0], right[0]) || left[1] - right[1],
  );
  return frames.map((frame, position) => {
    const heads = frame.frontier.length;
    // The equation instances are the LAST heads of the frontier. They go with
    // the call they are matching and are part of what the frame is about, so
    // they stay inside the focus rather than joining the calls waiting theirs.
    const calls = heads - frame.matches.length;
    const mark = marks[position] as string;
    const names: string[] = [];
    for (const item of before) names.push(item[0]);
    for (let index = 0; index < calls; index += 1) {
      // A fan names EVERY branch, including the first. Letting branch zero keep
      // the call's own name made it share a placement cell with the call, so it
      // was measured at the size of the whole term and its pane came out four
      // times the size of its siblings'. An ordinary WIDENING is the other way
      // round: the call is gone and its alternatives stand where it stood, so
      // the first keeps its name and the rest are new cells.
      names.push(
        mark !== "" ? `${slot}~${mark}${index}` : index === 0 ? slot : `${slot}~${index}`,
      );
    }
    // Named after the PATH the instance belongs to, which is what `matches`
    // carries, so an instance keeps one cell for as long as its path is
    // matching.
    for (const match of frame.matches) names.push(`${slot}~m${match.path}`);
    for (const [key] of after) names.push(key);
    return {
      ...frame,
      frontier: [
        ...before.map((item) => item[1]),
        ...frame.frontier,
        ...after.map(([, atom]) => atom),
      ],
      focus: [before.length, heads] as const,
      slots: names,
      collected: [...collected],
      turns: sortedTurns,
      spaces,
    };
  });
}

/** The whole payload a player reads. */
export interface PlayerPayload {
  readonly events: readonly unknown[];
  readonly frames: readonly Frame[];
  readonly frontiers: readonly (readonly string[])[];
  readonly blocks: readonly unknown[] | null;
  readonly nominalStage: { readonly width: number; readonly height: number };
  readonly duration: number;
  readonly autoplay: boolean;
  readonly loop: boolean;
  readonly syntheticBoundary: boolean;
  readonly loopHold: number;
  readonly substitutionMotion: unknown;
  readonly activationGlow: unknown;
  readonly settings: unknown;
  readonly roleStyles: unknown;
  readonly regionStyles: unknown;
  readonly gif: unknown;
  readonly colors: unknown;
}

export function playerPayload(
  events: readonly unknown[],
  frames: readonly Frame[],
  frontiers: readonly (readonly string[])[],
  options: {
    readonly settings: GrapherSettings;
    readonly syntheticBoundary: boolean;
    readonly blocks?: readonly unknown[] | null;
  },
): PlayerPayload {
  const settings = options.settings;
  const outputWidth = roundHalfEven(settings.width * settings.scale);
  return {
    events,
    frames,
    frontiers,
    // One entry per frame, or nothing at all for a trace of bare terms that
    // never had program slots to place.
    blocks: options.blocks ?? null,
    // The stage before any magnification. A player compares a frame's own stage
    // against this to know how far the drawing was magnified, and so how much
    // larger than its panel the picture is meant to be.
    nominalStage: { width: STAGE_WIDTH, height: STAGE_HEIGHT },
    duration: settings.morphMs,
    autoplay: settings.autoplay,
    loop: settings.loop,
    syntheticBoundary: options.syntheticBoundary,
    loopHold: settings.holdMs,
    substitutionMotion: { ...settings.substitutionMotion },
    activationGlow: { ...settings.activationGlow },
    settings: settingsToJson(settings),
    roleStyles: roleStyleRecords(),
    regionStyles: regionStyleRecords(),
    gif: {
      width: outputWidth,
      height: roundHalfEven(outputWidth * 0.55),
      stepMs: settings.stepMs,
      holdMs: settings.holdMs,
      maxFrames: settings.maxFrames,
      framesPerStep: settings.framesPerStep,
    },
    colors: {
      canvas: CANVAS_BG,
      running: RUNNING_BG,
      answer: ANSWER_COLOR,
      trayBorder: TRAY_BORDER,
    },
  };
}

/** Whether one character is a letter, the way Python's `str.isalpha` asks. */
const LETTER = /^\p{L}/u;

/**
 * Every identity in this payload shortened, keeping its shape.
 *
 * A form is named by its whole source text, and every node of every frame
 * carries four of those names. Over one corpus program they were 54.8% of the
 * node payload, and one frame holding 45,520 nodes came to 93 MB.
 *
 * Only the SOURCE TEXT goes. What is left says the same things about a name that
 * its spelling already did: the leading letter, because a slot beginning `s` is
 * a space where one beginning `h` is a call, and the dotted tail, because a
 * substitution's target names the cell it lands in as its prefix. Both are read,
 * here and by tests, so shortening a name to an opaque number would take
 * structure off the wire along with the weight.
 *
 * Done on the way OUT rather than when the payload is built, so what the library
 * answers still says what each form is.
 */
export function compacted(payload: PlayerPayload): PlayerPayload {
  const cells = new Map<string, string>();
  const cellName = (value: string): string => {
    const known = cells.get(value);
    if (known !== undefined) return known;
    // The leading letter is kept and the rest replaced, so `s1:(= ...)` becomes
    // `s4` and stays distinguishable from a call's `h0`.
    const head = LETTER.test(value.slice(0, 1)) ? value.slice(0, 1) : "c";
    const name = `${head}${cells.size}`;
    cells.set(value, name);
    return name;
  };
  const keys = new Map<string, string>();
  /** A node key is its cell, then the path under it. Only the cell part is
   *  replaced, so the tail a reader splits on is still there. */
  const keyName = (value: string | null | undefined, cell: string): string | null => {
    if (value === null || value === undefined) return null;
    const known = keys.get(value);
    if (known !== undefined) return known;
    const renamed =
      cell !== "" && value.startsWith(cell)
        ? cellName(cell) + value.slice(cell.length)
        : value;
    keys.set(value, renamed);
    return renamed;
  };

  const frames = payload.frames.map((frame) => {
    const nodes = frame.nodes.map((node) => {
      const cell = String(node.cell ?? "");
      const made: Record<string, unknown> = { ...node };
      made["key"] = keyName(node.key, cell);
      made["parent"] = keyName(node.parent, cell);
      if ("cell" in node) made["cell"] = cellName(cell);
      if (node.slot) made["slot"] = cellName(String(node.slot));
      return made;
    });
    const edges = frame.edges.map((edge) => {
      const a = keys.get(edge.a) ?? edge.a;
      const b = keys.get(edge.b) ?? edge.b;
      return { ...edge, a, b, key: `${a}>${b}` };
    });
    const made: Record<string, unknown> = { ...frame, nodes, edges };
    if (frame.substitutions !== undefined) {
      made["substitutions"] = frame.substitutions.map((record) => ({
        ...record,
        ...(record.sourceKey === ""
          ? {}
          : { sourceKey: keys.get(record.sourceKey) ?? record.sourceKey }),
        ...(record.targetKey === ""
          ? {}
          : { targetKey: keys.get(record.targetKey) ?? record.targetKey }),
        ...(record.cell === "" ? {} : { cell: cellName(record.cell) }),
      }));
    }
    const emerges = frame.emerges;
    if (emerges !== undefined && Object.keys(emerges).length > 0) {
      made["emerges"] = Object.fromEntries(
        Object.entries(emerges).map(([arriving, origin]) => [
          keys.get(arriving) ?? arriving,
          keys.get(origin) ?? origin,
        ]),
      );
    }
    return made as unknown as Frame;
  });
  return { ...payload, frames };
}

/**
 * One reduction step, as a caller synthesising call and exit events builds it.
 *
 * Depth is the nesting level, kind is the call or the exit, term is what
 * reduced, and answer carries an exit's result and stays null on a call.
 */
export interface TraceEvent {
  readonly depth: number;
  readonly kind: "call" | "exit";
  readonly term: Atom;
  readonly answer?: Atom | null;
}

/** One trace event, checked, or the reason it is not one. */
export function requireTraceEvent(event: TraceEvent, index: number): TraceEvent {
  if (!Number.isInteger(event.depth) || event.depth < 0) {
    throw new RangeError(`trace event ${index} depth must be a whole number of at least 0`);
  }
  if (event.kind !== "call" && event.kind !== "exit") {
    throw new RangeError(
      `trace event ${index} kind must be 'call' or 'exit', got '${String(event.kind)}'`,
    );
  }
  const answer = event.answer ?? null;
  if (event.kind === "call" && answer !== null) {
    throw new RangeError(`trace event ${index} call must not carry an answer`);
  }
  if (event.kind === "exit" && answer === null) {
    throw new RangeError(`trace event ${index} exit must carry an answer`);
  }
  return event;
}

export { DEFAULT_GRAPHER_SETTINGS };
