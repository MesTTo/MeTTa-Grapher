/**
 * Purpose: carry every bound value in `fixtures/substitution.json` into the
 *   holes that take it, in the shape of `fixtures/substitution-expected.json`.
 * Assumes: the caller hands in a booted engine, which is only asked to parse, so
 *   nothing a case does is left behind for the next.
 * Guarantees: the answer is JSON data, as the recorded file holds it.
 */

import type { MeTTa } from "tsmetta";
import { canonicalAtom } from "../src/canonical.js";
import type { TokenSurface } from "../src/color.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  geometryRecords,
  interpolateSubstitutions,
  miniature,
  substitutionOverlaySvg,
  substitutionRecords,
  trailArc,
  type Binding,
  type DrawnNode,
  type MatchGroup,
  type RouteRecord,
} from "../src/substitution.js";
import { readFixture, type Recorded } from "./fixture.js";

interface BindingSpec {
  name: string;
  value: string;
  path: number[];
}

export interface RouteCase {
  name: string;
  surface?: TokenSurface;
  groups: { from: string; into: string; bindings: BindingSpec[] }[];
  nodes: DrawnNode[];
}

export interface SubstitutionCases {
  miniatures: string[];
  bindings: { name: string; bindings: BindingSpec[] }[];
  routes: RouteCase[];
  hops: {
    x: number;
    y: number;
    value: string;
    role: string;
    width: number;
    scale: number;
    toX: number;
    toY: number;
    bend: number;
  }[];
}

export interface SubstitutionAnswers {
  miniature: Record<string, unknown>;
  records: Record<string, unknown>;
  geometry: Record<string, unknown>;
  interpolated: Record<string, unknown>;
  trailArc: unknown[];
}

export const CASES = readFixture<SubstitutionCases>("substitution.json");

/** Where a route is sampled, and whether the moving value morphs on the way. */
const AMOUNTS = [0.0, 0.25, 0.5, 0.75, 1.0];
const MORPHS = [false, true];

/** One binding with its value parsed. */
export function bindingOf(engine: MeTTa, spec: BindingSpec): Binding {
  return { name: spec.name, value: engine.parse(spec.value), path: spec.path };
}

/** Each value of one route, from where it sat to the holes that take it. */
export function routed(engine: MeTTa, each: RouteCase): RouteRecord[] {
  const groups: MatchGroup[] = each.groups.map((group) => ({
    from: group.from,
    into: group.into,
    bindings: substitutionRecords(group.bindings.map((spec) => bindingOf(engine, spec))),
  }));
  return geometryRecords(groups, each.nodes, { tokenSurface: each.surface ?? "graph" });
}

/** The key one sampled route is recorded under. */
export function interpolatedKey(each: RouteCase, amount: number, morph: boolean): string {
  return `${each.name}@${amount.toFixed(2)}/${morph ? "True" : "False"}`;
}

/** Every answer, in the shape the recorded file is written in. */
export function substitutionAnswers(engine: MeTTa): SubstitutionAnswers {
  const interpolated: Record<string, unknown> = {};
  for (const each of CASES.routes) {
    const records = routed(engine, each);
    const first = records.map((record) => ({ ...record, phase: "source" }));
    const second = records.map((record) => ({ ...record, phase: "transfer" }));
    for (const amount of AMOUNTS) {
      for (const morph of MORPHS) {
        const placements = interpolateSubstitutions(
          first,
          second,
          amount,
          DEFAULT_SUBSTITUTION_MOTION,
          morph,
        );
        interpolated[interpolatedKey(each, amount, morph)] = {
          placements: placements.map(({ trail: _trail, ...rest }) => rest),
          svg: substitutionOverlaySvg(placements),
        };
      }
    }
  }
  return JSON.parse(
    JSON.stringify({
      miniature: Object.fromEntries(
        CASES.miniatures.map((source) => [source, miniature(canonicalAtom(engine.parse(source)))]),
      ),
      records: Object.fromEntries(
        CASES.bindings.map((each) => [
          each.name,
          substitutionRecords(each.bindings.map((spec) => bindingOf(engine, spec))),
        ]),
      ),
      geometry: Object.fromEntries(CASES.routes.map((each) => [each.name, routed(engine, each)])),
      interpolated,
      trailArc: CASES.hops.map((hop) =>
        trailArc(
          { x: hop.x, y: hop.y, value: hop.value, role: hop.role, width: hop.width, scale: hop.scale },
          hop.toX,
          hop.toY,
          hop.bend,
        ),
      ),
    }),
  ) as SubstitutionAnswers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "substitution-expected.json": (engine) => substitutionAnswers(engine),
};
