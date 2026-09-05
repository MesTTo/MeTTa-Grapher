// Every rectangle fixture solved, from the TypeScript.
import { readFileSync } from "node:fs";
import { removeOverlaps, type Rect } from "../src/vpsc.js";

// The exact double, so a comparison cannot be decided by how each side rounds.
function hex(value: number): string {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  if (value === 0) return "0x0.0p+0";
  const sign = value < 0 ? "-" : "";
  const exponent = Number((bits >> 52n) & 0x7ffn) - 1023;
  const mantissa = (bits & 0xfffffffffffffn).toString(16).padStart(13, "0");
  return `${sign}0x1.${mantissa}p${exponent >= 0 ? "+" : ""}${exponent}`;
}

interface Case {
  name: string;
  rects: Rect[];
  separation: number;
  bounds: [number, number, number, number] | null;
}

const cases = JSON.parse(readFileSync("test/fixtures/rects.json", "utf8")) as Case[];
const out: Record<string, string[][]> = {};
for (const each of cases) {
  out[each.name] = removeOverlaps(
    each.rects,
    each.separation,
    each.bounds ?? undefined,
  ).map(([x, y]) => [hex(x), hex(y)]);
}
console.log(JSON.stringify(out, Object.keys(out).sort(), 1));
