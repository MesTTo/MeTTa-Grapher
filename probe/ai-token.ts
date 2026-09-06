/** Where a travelling value sits, against the glyph it is becoming. */
import { open } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { blockAt, runOf } from "../src/workspace/run.js";
import { DEFAULT_GRAPHER_SETTINGS as LAW } from "../src/settings.js";

const engine = await open();
try {
  const source = "(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))\n!(fact 3)\n";
  const run = runOf(programReduction(engine, engine.space("&probe"), source).frames, LAW);
  const token = /<g class="mg-sub-token" transform="translate\(([-\d.]+) ([-\d.]+)\)"/g;
  for (let at = 0; at < Math.min(run.count, 40); at += 1) {
    const svg = blockAt(run, at, LAW);
    const spots: string[] = [];
    let found: RegExpExecArray | null;
    token.lastIndex = 0;
    while ((found = token.exec(svg)) !== null) {
      spots.push(`${Number(found[1]).toFixed(1)},${Number(found[2]).toFixed(1)}`);
    }
    if (spots.length > 0) {
      process.stdout.write(`drawing ${at}: ${spots.length} tokens at ${spots.join("  ")}\n`);
    }
  }
} finally {
  engine.dispose();
}
