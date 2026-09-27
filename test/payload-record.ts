/**
 * Purpose: run the payload layer over the cases in `fixtures/payload-cases.json`
 *   and report what it DECIDED, in the shape of `fixtures/payload-expected.json`.
 * Assumes: the caller hands in a booted engine, because a frame names its terms
 *   as source text. The cases are the arguments the Python pipeline passed this
 *   layer, captured inside a reduction where no public entry produces them, so
 *   they are unit inputs rather than what a named program alone produces: the
 *   capture ran every program in one engine, so every case but `one call` and
 *   `an equation firing` also holds equations other programs had stored (`a
 *   recursive call` holds `twice`; `two calls and a stored fact` holds `twice`,
 *   `fact`, `f3` and `f4`) [source 2026-09-27T12:28:30+10:00:
 *   test/fixtures/payload-cases.json; `semanticOf` parses each term with the
 *   engine it is handed].
 * Guarantees: what is reported is what each function decided rather than what it
 *   echoed. `propagationTrails` (src/graph-frames.ts) returns its input with
 *   trails added, `compacted` returns it with names replaced, and
 *   `playerPayload` returns its inputs inside a fixed envelope, so reporting the
 *   whole answer three times would report the same graph frames three times.
 *   What is echoed is asserted as an identity by the test instead [source
 *   2026-09-27T12:28:30+10:00: test/payload-record.ts `payloadAnswer`;
 *   docs/journal/2026-09-05-porting-onto-metta-node.md, "the payload layer"].
 */

import { readFileSync } from "node:fs";
import type { Atom, MeTTa } from "tsmetta";
import type { Frame } from "../src/frames.js";
import { propagationTrails } from "../src/graph-frames.js";
import {
  compacted,
  framesInProgram,
  laneCount,
  playerPayload,
  safeJson,
  type PlayerPayload,
} from "../src/payload.js";
import { bindingGroups } from "../src/regions.js";
import { frame, type FrameKind, type Match, type ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { text } from "../src/engine.js";
import type { Recorded } from "./fixture.js";

export interface BindingRecordCase {
  readonly name: string;
  readonly value: string;
  readonly path: readonly number[];
}

export interface MatchCase {
  readonly path: number;
  readonly call: number;
  readonly atom: string;
  readonly bindings: readonly BindingRecordCase[];
  readonly carried: readonly BindingRecordCase[];
  readonly holes: readonly BindingRecordCase[];
}

export interface SemanticCase {
  readonly frontier: readonly string[];
  readonly kind: FrameKind;
  readonly label: string;
  readonly focus: readonly [number, number] | null;
  readonly slots: readonly string[] | null;
  readonly collected: readonly {
    readonly key: string;
    readonly atom: string;
    readonly lane: number;
    readonly lanes: number;
  }[];
  readonly turns: readonly (readonly [string, number])[];
  readonly spaces: readonly (readonly [string, string])[];
  readonly matches: readonly MatchCase[];
  readonly moves: readonly (readonly [number, readonly number[], readonly number[]])[];
}

export interface InProgramCase {
  readonly frames: readonly SemanticCase[];
  readonly before: readonly (readonly [string, string])[];
  readonly after: readonly (readonly [string, string])[];
  readonly slot: string;
  readonly collected: readonly {
    readonly key: string;
    readonly atom: string;
    readonly lane: number;
    readonly lanes: number;
  }[];
  readonly turns: readonly (readonly [string, number])[];
  readonly spaces: readonly (readonly [string, string])[];
}

export interface PayloadCase {
  readonly framesInProgram: readonly InProgramCase[];
  readonly laneCount: readonly { readonly frames: readonly SemanticCase[] }[];
  readonly semantic?: readonly SemanticCase[];
  readonly graphFrames?: readonly Frame[];
  readonly events?: readonly unknown[];
  readonly frontiers?: readonly (readonly string[])[];
  readonly blocks?: readonly unknown[] | null;
  readonly syntheticBoundary?: boolean;
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/payload-cases.json", import.meta.url), "utf8"),
) as Record<string, PayloadCase>;

function matchOf(engine: MeTTa, record: MatchCase): Match {
  const binding = (one: BindingRecordCase): { name: string; value: Atom; path: number[] } => ({
    name: one.name,
    value: engine.parse(one.value),
    path: [...one.path],
  });
  return {
    path: record.path,
    call: record.call,
    atom: engine.parse(record.atom),
    bindings: record.bindings.map((one) => binding(one)),
    carried: record.carried.map((one) => binding(one)),
    holes: record.holes.map((one) => binding(one)),
  };
}

export function semanticOf(engine: MeTTa, record: SemanticCase): ReductionFrame {
  return frame(
    record.frontier.map((source) => engine.parse(source)),
    record.kind,
    record.label,
    {
      focus: record.focus,
      slots: record.slots,
      collected: record.collected.map((one) => ({
        key: one.key,
        atom: engine.parse(one.atom),
        lane: one.lane,
        lanes: one.lanes,
      })),
      turns: record.turns,
      spaces: record.spaces,
      matches: record.matches.map((one) => matchOf(engine, one)),
      moves: record.moves.map(([head, from, to]) => [head, [...from], [...to]] as const),
    },
  );
}

/** One frame in the shape the recorded file writes it. */
function semanticRecord(one: ReductionFrame, text: (atom: Atom) => string): SemanticCase {
  return {
    frontier: one.frontier.map((atom) => text(atom)),
    kind: one.kind,
    label: one.label,
    focus: one.focus,
    slots: one.slots === null ? null : [...one.slots],
    collected: one.collected.map((each) => ({
      key: each.key,
      atom: text(each.atom),
      lane: each.lane,
      lanes: each.lanes,
    })),
    turns: one.turns.map((pair) => [pair[0], pair[1]] as const),
    spaces: one.spaces.map((pair) => [pair[0], pair[1]] as const),
    matches: one.matches.map((match) => ({
      path: match.path,
      call: match.call,
      atom: text(match.atom),
      bindings: match.bindings.map((each) => ({
        name: each.name,
        value: text(each.value),
        path: [...each.path],
      })),
      carried: match.carried.map((each) => ({
        name: each.name,
        value: text(each.value),
        path: [...each.path],
      })),
      holes: match.holes.map((each) => ({
        name: each.name,
        value: text(each.value),
        path: [...each.path],
      })),
    })),
    moves: one.moves.map(([head, from, to]) => [head, [...from], [...to]] as const),
  };
}

/** Every trail this pass added, by where it added it. */
function trailsOf(frames: readonly Frame[]): unknown[] {
  const found: unknown[] = [];
  frames.forEach((one, index) => {
    (one.substitutions ?? []).forEach((record, position) => {
      if (record.trail !== undefined) found.push([index, position, record.trail]);
    });
  });
  return found;
}

/** The two tables `compacted` renamed by, read off the two payloads. */
function renamesOf(before: PlayerPayload, after: PlayerPayload): unknown {
  const cells: Record<string, string> = {};
  const keys: Record<string, string> = {};
  before.frames.forEach((was, index) => {
    const now = after.frames[index] as Frame;
    was.nodes.forEach((oldNode, at) => {
      const newNode = now.nodes[at] as (typeof now.nodes)[number];
      keys[oldNode.key] = newNode.key;
      if (oldNode.cell) cells[String(oldNode.cell)] = String(newNode.cell);
    });
  });
  return { cells, keys };
}

/** The payload without the four fields it merely carries through. */
function envelopeOf(payload: PlayerPayload): Record<string, unknown> {
  const made: Record<string, unknown> = { ...payload };
  for (const field of ["events", "frames", "frontiers", "blocks"]) delete made[field];
  return made;
}

/** One case, in the shape the frozen record is written in. */
export function payloadAnswer(
  engine: MeTTa,
  each: PayloadCase,
  text: (atom: Atom) => string,
): Record<string, unknown> {
  const answer: Record<string, unknown> = {
    framesInProgram: each.framesInProgram.map((one) =>
      framesInProgram(
        one.frames.map((record) => semanticOf(engine, record)),
        one.before.map(([key, source]) => [key, engine.parse(source)] as const),
        one.after.map(([key, source]) => [key, engine.parse(source)] as const),
        one.slot,
        one.collected.map((item) => ({
          key: item.key,
          atom: engine.parse(item.atom),
          lane: item.lane,
          lanes: item.lanes,
        })),
        new Map(one.turns.map(([slot, turn]) => [slot, turn])),
        one.spaces,
      ).map((made) => semanticRecord(made, text)),
    ),
    laneCount: each.laneCount.map((one) =>
      laneCount(one.frames.map((record) => semanticOf(engine, record))),
    ),
  };
  if (each.graphFrames === undefined) return answer;
  const semantic = (each.semantic as readonly SemanticCase[]).map((record) =>
    semanticOf(engine, record),
  );
  const trailed = propagationTrails(semantic, each.graphFrames);
  answer["trails"] = trailsOf(trailed);
  const made = playerPayload(
    each.events as readonly unknown[],
    trailed,
    each.frontiers as readonly (readonly string[])[],
    {
      settings: DEFAULT_GRAPHER_SETTINGS,
      syntheticBoundary: each.syntheticBoundary as boolean,
      blocks: each.blocks ?? null,
    },
  );
  answer["envelope"] = envelopeOf(made);
  answer["renames"] = renamesOf(made, compacted(made));
  return answer;
}

/** Every answer, in the shape the frozen record is written in. */
export function payloadAnswers(
  engine: MeTTa,
  text: (atom: Atom) => string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(CASES)) {
    out[name] = payloadAnswer(engine, each, text);
  }
  out["safeJson"] = Object.fromEntries(
    ["plain", "a & b", "<script>", "</script>", "é\u{1d518}", '"quoted"'].map((one) => [
      one,
      safeJson(one),
    ]),
  );
  return out;
}

export { bindingGroups };

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "payload-expected.json": (engine) => payloadAnswers(engine, text),
};
