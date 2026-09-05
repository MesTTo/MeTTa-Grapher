// Every corpus program's forms, queries and round trip, from the TypeScript.
import { readFileSync } from "node:fs";
import { open, text } from "../src/engine.js";
import { canonicalAtom, canonicalText } from "../src/canonical.js";
import {
  parseProgramTops, programForms, queryIndexes, tracedClaim,
  headIndex, fromSource, toSource, graphToAtoms, parseLeaf,
  type TopForm,
} from "../src/serialize.js";

const engine = await open();
const leafOf = (name: string) => parseLeaf(engine, name);
for (const path of process.argv.slice(2)) {
  const source = readFileSync(path, "utf8");
  const tops = parseProgramTops(engine, source);
  const content = programForms(engine, source);
  const { indexes, explicit } = queryIndexes(content);
  const graph = fromSource(engine, source);
  console.log(JSON.stringify({
    tops: tops.map((f) => ({ atom: text(f.atom), bang: f.bang, source: f.source })),
    content: content.map((f) => text(canonicalAtom(f.atom))),
    indexes,
    explicit,
    claims: indexes.map((at) => text(canonicalAtom(tracedClaim((content[at] as TopForm).atom)))),
    head: indexes.length > 0 ? headIndex(content).index : null,
    // Per FORM, because each equation numbers its own variables and
    // renumbering the whole program conflates two equations' $_0.
    roundTrip: toSource(graph, leafOf).split("\n").map(canonicalText).join("\n"),
    composed: graphToAtoms(graph, leafOf).map((a) => text(canonicalAtom(a))),
  }));
}
engine.dispose();
