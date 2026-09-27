/**
 * Purpose: hold the payload layer to its recorded decisions, and to the
 *   identities that let the record store the decisions alone.
 * Assumes: `fixtures/payload-expected.json` is what `payload-record.ts` answered
 *   when `npm run record` last ran [tested 2026-09-27T12:26:52+10:00: every
 *   comparison here passed against the file, which the run at
 *   2026-09-27T11:40:54+10:00 left unchanged].
 * Guarantees: what each function decided is compared against the record, and
 *   what it merely CARRIES THROUGH is asserted to be carried through unchanged,
 *   so the two together say as much as storing the whole answer would [tested
 *   2026-09-27T12:26:52+10:00: "what the payload layer decides" and "what the
 *   payload layer carries through unchanged"].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open, text } from "../src/engine.js";
import type { Frame } from "../src/frames.js";
import { propagationTrails } from "../src/graph-frames.js";
import {
  compacted,
  framesInProgram,
  laneCount,
  playerPayload,
  requireTraceEvent,
  safeJson,
  type TraceEvent,
} from "../src/payload.js";
import { bindingGroups } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CASES, payloadAnswer, semanticOf } from "./payload-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, Record<string, unknown>>>("payload-expected.json");

let engine: MeTTa;

before(async () => {
  engine = await open();
});

after(() => {
  engine.dispose();
});

describe("what the payload layer decides", () => {
  for (const [name, each] of Object.entries(CASES)) {
    test(name, () => {
      assert.deepEqual(payloadAnswer(engine, each, text), EXPECTED[name]);
    });
  }

  test("JSON that can be embedded in a script tag, in ASCII", () => {
    assert.deepEqual(
      Object.fromEntries(
        ["plain", "a & b", "<script>", "</script>", "é\u{1d518}", '"quoted"'].map((one) => [
          one,
          safeJson(one),
        ]),
      ),
      EXPECTED["safeJson"],
    );
  });
});

describe("what the payload layer carries through unchanged", () => {
  const heavy = Object.entries(CASES).filter(([, each]) => each.graphFrames !== undefined);

  test("there is a case with a value carried through two rewrites", () => {
    // Or the trail path is not exercised at all and the comparison above says
    // nothing about it.
    const trailed = Object.values(EXPECTED).some(
      (one) => Array.isArray(one["trails"]) && (one["trails"] as unknown[]).length > 0,
    );
    assert.ok(trailed, "no case in the record has a propagation trail");
  });

  test("a payload carries its events, frontiers and blocks through untouched", () => {
    for (const [name, each] of heavy) {
      const made = playerPayload(
        each.events as readonly unknown[],
        each.graphFrames as readonly Frame[],
        each.frontiers as readonly (readonly string[])[],
        {
          settings: DEFAULT_GRAPHER_SETTINGS,
          syntheticBoundary: each.syntheticBoundary as boolean,
          blocks: each.blocks ?? null,
        },
      );
      assert.equal(made.events, each.events, name);
      assert.equal(made.frontiers, each.frontiers, name);
      assert.equal(made.blocks, each.blocks ?? null, name);
      assert.equal(made.frames, each.graphFrames, name);
    }
  });

  test("shortening a payload changes names and nothing else", () => {
    for (const [name, each] of heavy) {
      const made = playerPayload(
        each.events as readonly unknown[],
        each.graphFrames as readonly Frame[],
        each.frontiers as readonly (readonly string[])[],
        {
          settings: DEFAULT_GRAPHER_SETTINGS,
          syntheticBoundary: each.syntheticBoundary as boolean,
          blocks: each.blocks ?? null,
        },
      );
      const short = compacted(made);
      // Every field but the frames is the same object, and every frame has the
      // same number of nodes and edges holding the same geometry.
      for (const field of ["events", "frontiers", "blocks", "gif", "settings"] as const) {
        assert.deepEqual(short[field], made[field], `${name}: ${field} changed`);
      }
      short.frames.forEach((now, index) => {
        const was = made.frames[index] as Frame;
        assert.equal(now.nodes.length, was.nodes.length, name);
        assert.equal(now.edges.length, was.edges.length, name);
        now.nodes.forEach((node, at) => {
          const old = was.nodes[at] as (typeof was.nodes)[number];
          assert.deepEqual([node.x, node.y, node.width], [old.x, old.y, old.width], name);
        });
      });
    }
  });

  test("adding trails leaves every other field of every record alone", () => {
    for (const [name, each] of heavy) {
      const semantic = (each.semantic ?? []).map((record) => semanticOf(engine, record));
      const trailed = propagationTrails(semantic, each.graphFrames as readonly Frame[]);
      trailed.forEach((now, index) => {
        const was = (each.graphFrames as readonly Frame[])[index] as Frame;
        assert.equal(now.nodes, was.nodes, `${name}: the nodes were rebuilt`);
        assert.equal(now.edges, was.edges, `${name}: the edges were rebuilt`);
        (now.substitutions ?? []).forEach((record, at) => {
          const old = (was.substitutions ?? [])[at] as (typeof record) | undefined;
          assert.ok(old !== undefined);
          assert.deepEqual(
            { ...record, trail: undefined },
            { ...old, trail: undefined },
            `${name}: a record changed by more than its trail`,
          );
        });
      });
    }
  });

  test("nothing it was given is written into", () => {
    for (const [name, each] of heavy) {
      const semantic = (each.semantic ?? []).map((record) => semanticOf(engine, record));
      const was = JSON.stringify(each.graphFrames);
      propagationTrails(semantic, each.graphFrames as readonly Frame[]);
      assert.equal(JSON.stringify(each.graphFrames), was, name);
    }
  });
});

describe("what the payload layer refuses", () => {
  test("a trace event says what it is, and carries an answer only on an exit", () => {
    const term = engine.parse("(f 1)");
    const good: TraceEvent = { depth: 0, kind: "call", term };
    assert.equal(requireTraceEvent(good, 0), good);
    assert.throws(() => requireTraceEvent({ ...good, depth: -1 }, 0), /depth/);
    assert.throws(() => requireTraceEvent({ ...good, depth: 1.5 }, 0), /depth/);
    assert.throws(
      () => requireTraceEvent({ ...good, kind: "step" as never }, 3),
      /trace event 3 kind/,
    );
    assert.throws(() => requireTraceEvent({ ...good, answer: term }, 0), /must not carry/);
    assert.throws(
      () => requireTraceEvent({ depth: 0, kind: "exit", term }, 0),
      /must carry an answer/,
    );
  });
});

describe("what a frame's matches say the values did", () => {
  test("one group per match that bound something, naming both its cells", () => {
    for (const [name, each] of Object.entries(CASES)) {
      for (const record of each.laneCount) {
        for (const one of record.frames) {
          const semantic = semanticOf(engine, one);
          const groups = bindingGroups(semantic);
          const bound = semantic.matches.filter((match) => match.bindings.length > 0);
          assert.equal(groups.length, bound.length, name);
          const cells = new Set(semantic.slots ?? []);
          for (const group of groups) {
            if (cells.size === 0) continue;
            assert.ok(cells.has(group.from), `${name}: ${group.from} is not a cell`);
            assert.ok(cells.has(group.into), `${name}: ${group.into} is not a cell`);
          }
        }
      }
    }
  });

  test("a frame with no matches has no groups", () => {
    const semantic = semanticOf(engine, {
      frontier: ["(f 1)"],
      kind: "query",
      label: "query",
      focus: [0, 1],
      slots: ["h0"],
      collected: [],
      turns: [],
      spaces: [],
      matches: [],
      moves: [],
    });
    assert.deepEqual(bindingGroups(semantic), []);
  });
});

describe("how many ways one call ran", () => {
  test("the first parallel frame is the lanes", () => {
    for (const [name, each] of Object.entries(CASES)) {
      each.laneCount.forEach((record, index) => {
        const frames = record.frames.map((one) => semanticOf(engine, one));
        const lanes = laneCount(frames);
        assert.ok(lanes >= 1, name);
        const first = frames.find((one) => one.kind === "parallel");
        assert.equal(
          lanes,
          first === undefined ? 1 : Math.max(1, first.frontier.length),
          `${name} ${index}`,
        );
      });
    }
  });
});

describe("a program is drawn whole while one call reduces", () => {
  test("every frame gets one slot per head, and the focus names the call", () => {
    for (const [name, each] of Object.entries(CASES)) {
      for (const one of each.framesInProgram) {
        const made = framesInProgram(
          one.frames.map((record) => semanticOf(engine, record)),
          one.before.map(([key, source]) => [key, engine.parse(source)] as const),
          one.after.map(([key, source]) => [key, engine.parse(source)] as const),
          one.slot,
          [],
          new Map(one.turns.map(([slot, turn]) => [slot, turn])),
          one.spaces,
        );
        made.forEach((frame, index) => {
          assert.equal(
            frame.slots?.length,
            frame.frontier.length,
            `${name} frame ${index}: ${frame.slots?.length} slots for ${frame.frontier.length} heads`,
          );
          const [offset, count] = frame.focus as readonly [number, number];
          assert.equal(offset, one.before.length, name);
          assert.equal(
            count,
            (one.frames[index] as (typeof one.frames)[number]).frontier.length,
            name,
          );
          assert.equal(new Set(frame.slots).size, frame.slots?.length, `${name}: two heads share a slot`);
        });
      }
    }
  });
});
