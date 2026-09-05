// The substitution motion, from the TypeScript, over the shared fixtures.
import { readFileSync } from "node:fs";
import { canonicalAtom } from "../src/canonical.js";
import { open } from "../src/engine.js";
import {
  DEFAULT_SUBSTITUTION_MOTION, geometryRecords, interpolateSubstitutions,
  miniature, substitutionOverlaySvg, substitutionRecords, trailArc,
  type Binding, type DrawnNode, type MatchGroup, type RouteRecord,
} from "../src/substitution.js";
import type { TokenSurface } from "../src/color.js";

interface Fixtures {
  miniatures: string[];
  bindings: { name: string; bindings: { name: string; value: string; path: number[] }[] }[];
  routes: {
    name: string;
    surface?: TokenSurface;
    groups: { from: string; into: string; bindings: { name: string; value: string; path: number[] }[] }[];
    nodes: DrawnNode[];
  }[];
  hops: { x: number; y: number; value: string; role: string; width: number; scale: number; toX: number; toY: number; bend: number }[];
}

const engine = await open();
const fixtures = JSON.parse(readFileSync("test/fixtures/substitution.json", "utf8")) as Fixtures;
const bind = (b: { name: string; value: string; path: number[] }): Binding => ({
  name: b.name, value: engine.parse(b.value), path: b.path,
});

const out: Record<string, unknown> = {};
out["miniature"] = Object.fromEntries(
  fixtures.miniatures.map((source) => [source, miniature(canonicalAtom(engine.parse(source)))]),
);
out["records"] = Object.fromEntries(
  fixtures.bindings.map((each) => [each.name, substitutionRecords(each.bindings.map(bind))]),
);

const routed = (each: Fixtures["routes"][number]): RouteRecord[] => {
  const groups: MatchGroup[] = each.groups.map((g) => ({
    from: g.from, into: g.into, bindings: substitutionRecords(g.bindings.map(bind)),
  }));
  return geometryRecords(groups, each.nodes, { tokenSurface: each.surface ?? "graph" });
};

out["geometry"] = Object.fromEntries(fixtures.routes.map((each) => [each.name, routed(each)]));

const moved: Record<string, unknown> = {};
for (const each of fixtures.routes) {
  const records = routed(each);
  const first = records.map((r) => ({ ...r, phase: "source" }));
  const second = records.map((r) => ({ ...r, phase: "transfer" }));
  for (const amount of [0.0, 0.25, 0.5, 0.75, 1.0]) {
    for (const morph of [false, true]) {
      const placements = interpolateSubstitutions(first, second, amount, DEFAULT_SUBSTITUTION_MOTION, morph);
      moved[`${each.name}@${amount.toFixed(2)}/${morph ? "True" : "False"}`] = {
        placements: placements.map(({ trail: _trail, ...rest }) => rest),
        svg: substitutionOverlaySvg(placements),
      };
    }
  }
}
out["interpolated"] = moved;
out["trailArc"] = fixtures.hops.map((h) =>
  trailArc({ x: h.x, y: h.y, value: h.value, role: h.role, width: h.width, scale: h.scale }, h.toX, h.toY, h.bend),
);
console.log(JSON.stringify(out));
engine.dispose();
