/**
 * Purpose: answer every question the geometry, palette, measurement and
 *   alignment modules are asked in `pure.test.ts`, in the shape of
 *   `fixtures/pure.json`.
 * Guarantees: the answer is JSON data, as the recorded file holds it; nothing
 *   here needs an engine.
 */

import { numbering, pair, type Tree } from "../src/align.js";
import {
  ROLE_STYLES,
  heatColor,
  lerpColor,
  regionStyleRecords,
  roleOf,
  roleStyleRecords,
} from "../src/color.js";
import { shorten, textUnits } from "../src/layout.js";
import { pointsAttr, sampleShape } from "../src/shapes.js";
import type { Recorded } from "./fixture.js";

export interface PureAnswers {
  palette: unknown;
  paletteAliases: unknown;
  regions: unknown;
  shapes: Record<string, string>;
  blend: Record<string, string>;
  heat: Record<string, string>;
  shorten: Record<string, string>;
  units: Record<string, number>;
  roles: Record<string, string>;
  align: Record<string, unknown>;
}

/** A number as a key; a whole number is written with `.0`, as the recorded keys spell it. */
export const numberKey = (value: number): string =>
  Number.isInteger(value) ? value.toFixed(1) : String(value);

export const tree = (
  marks: Record<string, [string, string]>,
  children: Record<string, string[]>,
  roots: string[],
): Tree => ({
  marks: new Map(Object.entries(marks)),
  children: new Map(Object.entries(children)),
  roots,
});

/** The four things a reduction step does to a subtree, and one that does none. */
export const ALIGNMENTS: Record<string, [Tree, Tree]> = {
  unchanged: [
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
  ],
  "head rewritten": [
    tree({ a: ["f", "symbol"], b: ["1", "number"], c: ["2", "number"] }, { a: ["b", "c"] }, ["a"]),
    tree({ a: ["g", "symbol"], b: ["1", "number"], c: ["2", "number"] }, { a: ["b", "c"] }, ["a"]),
  ],
  "contracted to a descendant": [
    tree(
      { a: ["if", "control"], b: ["True", "boolean"], c: ["X", "symbol"], d: ["1", "number"] },
      { a: ["b", "c", "d"] },
      ["a"],
    ),
    tree({ a: ["X", "symbol"] }, {}, ["a"]),
  ],
  "hole filled": [
    tree({ a: ["$n", "variable"] }, {}, ["a"]),
    tree({ a: ["3", "number"] }, {}, ["a"]),
  ],
  "nothing survived": [
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
    tree({ a: ["k", "control"], b: ["9", "number"], c: ["8", "number"] }, { a: ["b", "c"] }, ["a"]),
  ],
};

/** The labels `shorten` is asked to fit, and the limits it is asked to fit them to. */
const LABELS: readonly (readonly [string, string])[] = [
  ["short", "short"],
  ["long", "a".repeat(60)],
  ["quoted", `"${"x".repeat(70)}"`],
  ["greek", "π".repeat(60)],
  ["astral", "𝔘".repeat(40)],
];

/**
 * The names asked for their role. The literals say whether the engine's reader
 * classes reached this host at all: the string class opens with an inline flag,
 * and a host that dropped the class read a quoted string as a symbol.
 */
const NAMES = [
  "$x", "&self", "@here", "True", "False", "+", "if", "hyperpose",
  "collapse", "spawn", "42", "foo", "=", "let*", "settled?",
  '"hi"', '""', '"a b"', "-3", "1.5", "1.0e-9", "42.", "0x10",
];

/** How one alignment case pairs its nodes and numbers its subtrees. */
export function alignment([before, after]: [Tree, Tree]): unknown {
  const found = new Map<string, string>();
  const emerged = new Map<string, string>();
  pair(before, after, "a", "a", found, emerged);
  return {
    found: Object.fromEntries(found),
    emerged: Object.fromEntries(emerged),
    numbers: numbering(before, after).map((each) => Object.fromEntries(each)),
  };
}

/** Every answer, in the shape the recorded file is written in. */
export function pureAnswers(): PureAnswers {
  const shapes: Record<string, string> = {};
  for (const role of Object.keys(ROLE_STYLES).sort()) {
    for (const width of [24, 47, 68, 131]) {
      for (const scale of [1.0, 0.6]) {
        for (const count of [8, 24]) {
          shapes[`${role}@${width}x${numberKey(scale)}`] = pointsAttr(
            sampleShape(role, width, count, scale),
          );
        }
      }
    }
  }
  const blend: Record<string, string> = {};
  for (const a of ["#0d1117", "#a371f7", "#ffffff"]) {
    for (const b of ["#f85149", "#39c5cf", "#000000"]) {
      for (const amount of [0.0, 0.25, 0.5, 0.75, 1.0]) {
        blend[`${a}->${b}@${numberKey(amount)}`] = lerpColor(a, b, amount);
      }
    }
  }
  const heat: Record<string, string> = {};
  for (const amount of [0.0, 0.1, 0.49, 0.5, 0.51, 0.9, 1.0]) heat[numberKey(amount)] = heatColor(amount);
  const shortened: Record<string, string> = {};
  for (const [name, text] of LABELS) {
    for (const limit of [48, 10, 4]) shortened[`${name}:${limit}`] = shorten(text, limit);
  }
  const units: Record<string, number> = {};
  for (const text of ["abc", "π", "𝔘", "a𝔘b"]) units[text] = textUnits(text);
  const roles: Record<string, string> = {};
  for (const name of NAMES) roles[name] = roleOf(name);
  return {
    palette: JSON.parse(JSON.stringify(roleStyleRecords())),
    paletteAliases: JSON.parse(JSON.stringify(roleStyleRecords(true))),
    regions: JSON.parse(JSON.stringify(regionStyleRecords())),
    shapes,
    blend,
    heat,
    shorten: shortened,
    units,
    roles,
    align: Object.fromEntries(
      Object.entries(ALIGNMENTS).map(([name, pairOfTrees]) => [name, alignment(pairOfTrees)]),
    ),
  };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "pure.json": () => pureAnswers(),
};
