// The analysis, from the TypeScript, over the shared fixtures.
import { readFileSync } from "node:fs";
import { canonicalText } from "../src/canonical.js";
import { open, text } from "../src/engine.js";
import {
  bindingsOf, carriedOf, engineHeads, readerTokens, register, rewrites, sites,
} from "../src/analysis.js";

interface Fixtures {
  sites: { name: string; pattern: string; filled: string }[];
  rewrites: { name: string; call: string; equations: [string, string][] }[];
}

const engine = await open();
register(engine);
const fixtures = JSON.parse(readFileSync("test/fixtures/analysis.json", "utf8")) as Fixtures;
const show = (site: readonly [unknown, unknown, readonly number[]]): unknown[] => [
  canonicalText(text(site[0])), canonicalText(text(site[1])), [...site[2]],
];

const out: Record<string, unknown> = {};
out["sites"] = Object.fromEntries(
  fixtures.sites.map((each) => [
    each.name,
    sites(engine.parse(each.pattern), engine.parse(each.filled)).map(show),
  ]),
);
out["rewrites"] = Object.fromEntries(
  fixtures.rewrites.map((each) => {
    const equations = each.equations.map(
      ([lhs, rhs]) => [engine.parse(lhs), engine.parse(rhs)] as const,
    );
    return [
      each.name,
      rewrites(engine, engine.parse(each.call), equations).map((r) => ({
        index: r.index,
        lhs: canonicalText(text(r.lhs)),
        rhs: canonicalText(text(r.rhs)),
        matched: canonicalText(text(r.matched)),
        contractum: canonicalText(text(r.contractum)),
        bindings: bindingsOf(r).map(show),
        carried: carriedOf(r).map(show),
      })),
    ];
  }),
);
const heads = engineHeads(engine);
out["heads"] = { count: heads.size, sample: [...heads].sort().slice(0, 6) };
out["tokens"] = readerTokens(engine);
console.log(JSON.stringify(out));
engine.dispose();
