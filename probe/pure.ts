// Shapes and alignment, from the TypeScript, as the JSON `ai-tmp/port/pure_py.py`
// prints from the Python. Nothing here touches the engine.
import { sampleShape, pointsAttr } from "../src/shapes.js";
import {
  ROLE_STYLES, lerpColor, heatColor, learnTokens, roleOf,
  regionStyleRecords, roleStyleRecords,
} from "../src/color.js";
import { shorten, textUnits } from "../src/layout.js";
import { numbering, pair, type Tree } from "../src/align.js";

// Python writes a whole float as `1.0`; this spells a key the same way, so the
// two dumps can be compared line for line.
const key = (value: number): string =>
  Number.isInteger(value) ? value.toFixed(1) : String(value);

// The engine's own reader classes, as it writes them. Held here so the lane
// compares a TAUGHT palette: untaught, both sides answer `symbol` for every
// literal and agree about nothing. `test/analysis.test.ts` asks the engine
// whether these are still what it says.
const READER_CLASSES: [string, string][] = [
  ["(?s)^\".*\"$", "string"],
  ["[+-]?[0-9]+", "number"],
  ["[+-]?[0-9]+([.][0-9]+)?[eE][+-]?[0-9]+", "number"],
  ["[+-]?[0-9]+[.][0-9]+", "number"],
];
learnTokens(READER_CLASSES);

const out: Record<string, unknown> = {};
// The palette itself, which nothing else compares.
out["palette"] = roleStyleRecords();
out["paletteAliases"] = roleStyleRecords(true);
out["regions"] = regionStyleRecords();

const shapes: Record<string, string> = {};
for (const role of Object.keys(ROLE_STYLES).sort()) {
  for (const width of [24, 47, 68, 131]) {
    for (const scale of [1.0, 0.6]) {
      for (const count of [8, 24]) {
        shapes[`${role}@${width}x${key(scale)}`] = pointsAttr(
          sampleShape(role, width, count, scale),
        );
      }
    }
  }
}

const blend: Record<string, string> = {};
for (const a of ["#0d1117", "#a371f7", "#ffffff"]) {
  for (const b of ["#f85149", "#39c5cf", "#000000"]) {
    for (const t of [0.0, 0.25, 0.5, 0.75, 1.0]) {
      blend[`${a}->${b}@${key(t)}`] = lerpColor(a, b, t);
    }
  }
}

const heat: Record<string, string> = {};
for (const t of [0.0, 0.1, 0.49, 0.5, 0.51, 0.9, 1.0]) heat[key(t)] = heatColor(t);

// Named rather than measured, because Python counts code points and JavaScript
// counts UTF-16 units, so `length` alone spells the astral case's key two ways.
const short: Record<string, string> = {};
for (const [name, text] of [
  ["short", "short"], ["long", "a".repeat(60)], ["quoted", `"${"x".repeat(70)}"`],
  ["greek", "π".repeat(60)], ["astral", "𝔘".repeat(40)],
] as const) {
  for (const limit of [48, 10, 4]) short[`${name}:${limit}`] = shorten(text, limit);
}

const units: Record<string, number> = {};
for (const text of ["abc", "π", "𝔘", "a𝔘b"]) units[text] = textUnits(text);

const roles: Record<string, string> = {};
for (const name of ["$x", "&self", "@here", "True", "False", "+", "if", "hyperpose",
  "collapse", "spawn", "42", "foo", "=", "let*", "settled?",
  // Literals, which say whether the engine's classes reached this host at all:
  // the string class opens with an inline flag one of the two hosts took where
  // it stood and the other threw away.
  '"hi"', '""', '"a b"', "-3", "1.5", "1.0e-9", "42.", "0x10"]) roles[name] = roleOf(name);

const tree = (
  marks: Record<string, [string, string]>,
  children: Record<string, string[]>,
  roots: string[],
): Tree => ({
  marks: new Map(Object.entries(marks)),
  children: new Map(Object.entries(children)),
  roots,
});

const CASES: Record<string, [Tree, Tree]> = {
  unchanged: [
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
  ],
  "head rewritten": [
    tree({ a: ["f", "symbol"], b: ["1", "number"], c: ["2", "number"] }, { a: ["b", "c"] }, ["a"]),
    tree({ a: ["g", "symbol"], b: ["1", "number"], c: ["2", "number"] }, { a: ["b", "c"] }, ["a"]),
  ],
  "contracted to a descendant": [
    tree({ a: ["if", "control"], b: ["True", "boolean"], c: ["X", "symbol"], d: ["1", "number"] },
      { a: ["b", "c", "d"] }, ["a"]),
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

const align: Record<string, unknown> = {};
for (const [name, [before, after]] of Object.entries(CASES)) {
  const found = new Map<string, string>();
  const emerged = new Map<string, string>();
  pair(before, after, "a", "a", found, emerged);
  align[name] = {
    found: Object.fromEntries(found),
    emerged: Object.fromEntries(emerged),
    numbers: numbering(before, after).map((each) => Object.fromEntries(each)),
  };
}

console.log(JSON.stringify({ ...out, shapes, blend, heat, shorten: short, units, roles, align }));
