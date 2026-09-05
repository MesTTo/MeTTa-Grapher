/**
 * Purpose: pin the field arrangement port to frozen Python answers and to the
 *   feasibility, determinism, anytime, and defect-repair properties it claims.
 * Assumes: `field.json` is the shared input and `field-solved.json` is output
 *   from `ai-tmp/port/field_py.py` under the pinned Python environment.
 * Guarantees: all ordinary operations are compared as exact IEEE-754 values;
 *   the search replacement is compared to CP-SAT by area and drawn scale.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  FORM_GAP,
  Form,
  REGION_PAD,
  Region,
  Step,
  arrange,
  optimalPack,
  pack,
  type Bounds,
  type Point,
} from "../src/field.js";
import { SEPARATION_SLACK } from "../src/vpsc.js";
import {
  exact,
  makeForm,
  packingMetrics,
  packingObjective,
  readFixtures,
  solveFixture,
  type FieldFixture,
  type PackingMetrics,
} from "../probe/field.js";

const read = (name: string): unknown => JSON.parse(
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"),
);

const CASES = readFixtures();
const SOLVED = read("field-solved.json") as Record<string, unknown>;
const EXACT = CASES.filter((fixture) => fixture.mode === "exact");
const PACKING = CASES.filter((fixture) => fixture.mode === "packing");
const DEFECTS = new Map(
  CASES.filter((fixture) => fixture.mode === "python-defect")
    .map((fixture) => [fixture.name, fixture]),
);

function fixture(name: string): FieldFixture {
  const found = DEFECTS.get(name) ?? CASES.find((each) => each.name === name);
  assert.ok(found, `fixture ${name} exists`);
  return found;
}

function formsOf(each: FieldFixture): Form[] {
  assert.ok(each.forms, `${each.name} has forms`);
  return each.forms.map(makeForm);
}

interface PackingAnswer {
  forms: Form[];
  rect: Bounds;
  placed: Map<string, Point>;
  greedy: Map<string, Point>;
  metrics: PackingMetrics;
  greedyMetrics: PackingMetrics;
}

const PACKED = new Map<string, PackingAnswer>();
for (const each of PACKING) {
  const forms = formsOf(each);
  assert.ok(each.rect && each.active && each.effort !== undefined);
  const placed = optimalPack(forms, each.rect, each.active, each.effort);
  const greedy = pack(forms, each.rect);
  PACKED.set(each.name, {
    forms,
    rect: each.rect,
    placed,
    greedy,
    metrics: packingMetrics(forms, placed, each.rect),
    greedyMetrics: packingMetrics(forms, greedy, each.rect),
  });
}

function fromHex(value: string): number {
  if (value === "nan") return Number.NaN;
  if (value === "inf") return Infinity;
  if (value === "-inf") return -Infinity;
  const matched = /^(-?)0x([01])\.([0-9a-f]+)p([+-]\d+)$/.exec(value);
  assert.ok(matched, `valid hexadecimal float ${value}`);
  const fraction = matched[3] as string;
  const significand = Number(matched[2]) + Number.parseInt(fraction, 16) / 16 ** fraction.length;
  const sign = matched[1] === "-" ? -1 : 1;
  return sign * significand * 2 ** Number(matched[4]);
}

interface FrozenPacking {
  metrics: Record<keyof PackingMetrics, string>;
  greedyMetrics: Record<keyof PackingMetrics, string>;
  positions: Record<string, [string, string]>;
}

interface FrozenArrangement {
  centres: Record<string, [string, string]>;
  zooms: Record<string, string>;
  boxes: { key: string }[];
}

function frozenPacking(name: string): FrozenPacking {
  return SOLVED[name] as FrozenPacking;
}

function roundHalfEven(value: number): number {
  const below = Math.floor(value);
  const fraction = value - below;
  if (fraction < 0.5) return below;
  if (fraction > 0.5) return below + 1;
  return below % 2 === 0 ? below : below + 1;
}

function modelOverlap(
  left: Form,
  leftAt: Point,
  right: Form,
  rightAt: Point,
): boolean {
  const reachX = (
    roundHalfEven(left.width + FORM_GAP) + roundHalfEven(right.width + FORM_GAP)
  ) / 2;
  const reachY = (
    roundHalfEven(left.height + FORM_GAP) + roundHalfEven(right.height + FORM_GAP)
  ) / 2;
  return Math.abs(leftAt[0] - rightAt[0]) < reachX
    && Math.abs(leftAt[1] - rightAt[1]) < reachY;
}

function samePlacement(
  forms: readonly Form[],
  left: ReadonlyMap<string, Point>,
  right: ReadonlyMap<string, Point>,
): boolean {
  return forms.every((form) => {
    const a = left.get(form.cell);
    const b = right.get(form.cell);
    return a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1];
  });
}

describe("Python differential", () => {
  for (const each of EXACT) {
    test(`${each.name}: exact double agreement`, () => {
      assert.deepEqual(exact(solveFixture(each)), SOLVED[each.name]);
    });
  }

  test("the frozen ordinary corpus has the intended breadth", () => {
    assert.equal(EXACT.length, 60);
    assert.equal(EXACT.length + DEFECTS.size, 66);
    assert.deepEqual(
      [...new Set(EXACT.map((each) => each.kind))].sort(),
      [
        "arrange",
        "beside",
        "beyond",
        "box",
        "drifted",
        "hugged",
        "magnified",
        "negligible",
        "pack",
        "packedCells",
        "reach",
        "regionWalk",
        "released",
        "settle",
        "settleOvershoot",
      ],
    );
  });
});

describe("deterministic anytime packing", () => {
  test("effort zero is the exact greedy placement", () => {
    for (const each of PACKING) {
      const answer = PACKED.get(each.name) as PackingAnswer;
      for (const effort of [0, 0.0001]) {
        assert.deepEqual(
          exact(optimalPack(answer.forms, answer.rect, each.active ?? [], effort)),
          exact(answer.greedy),
          `${each.name} at effort ${effort}`,
        );
      }
    }
  });

  test("the fixed budget and local generator reproduce every placement", () => {
    for (const each of PACKING) {
      const answer = PACKED.get(each.name) as PackingAnswer;
      assert.deepEqual(
        exact(optimalPack(answer.forms, answer.rect, each.active ?? [], each.effort)),
        exact(answer.placed),
        each.name,
      );
    }
  });

  test("no result overlaps and all corpus fixtures preserve the greedy incumbent", () => {
    for (const each of PACKING) {
      const answer = PACKED.get(each.name) as PackingAnswer;
      for (let first = 0; first < answer.forms.length; first += 1) {
        for (let second = first + 1; second < answer.forms.length; second += 1) {
          const left = answer.forms[first] as Form;
          const right = answer.forms[second] as Form;
          assert.equal(
            modelOverlap(
              left,
              answer.placed.get(left.cell) as Point,
              right,
              answer.placed.get(right.cell) as Point,
            ),
            false,
            `${each.name}: ${left.cell} and ${right.cell}`,
          );
        }
      }
      assert.ok(
        answer.metrics.scale + 1e-12 >= answer.greedyMetrics.scale,
        `${each.name}: ${answer.metrics.scale} below greedy ${answer.greedyMetrics.scale}`,
      );
      assert.ok(
        answer.metrics.area <= answer.greedyMetrics.area + 1e-9,
        `${each.name}: ${answer.metrics.area} above greedy ${answer.greedyMetrics.area}`,
      );
    }
  });

  test("more work preserves the CP objective on every fixture", () => {
    const budgets = [0, 0.0001, 1 / 4096, 0.002, 0.01, 0.1, 0.25, 0.5, 1, 2];
    for (const each of PACKING) {
      const answer = PACKED.get(each.name) as PackingAnswer;
      let previous = Infinity;
      for (const effort of budgets) {
        const placed = optimalPack(answer.forms, answer.rect, each.active ?? [], effort);
        const objective = packingObjective(
          answer.forms,
          placed,
          answer.rect,
          each.active ?? [],
          samePlacement(answer.forms, placed, answer.greedy),
        ).score;
        assert.ok(
          objective <= previous,
          `${each.name} worsened from ${previous} to ${objective} at effort ${effort}`,
        );
        const scale = packingMetrics(answer.forms, placed, answer.rect).scale;
        assert.ok(
          scale + 1e-12 >= answer.greedyMetrics.scale,
          `${each.name} fell below greedy scale at effort ${effort}`,
        );
        previous = objective;
      }
    }
  });

  test("the rounded greedy hint is a scored incumbent", () => {
    const forms = [
      new Form("f0", "r", 50, 231, 1),
      new Form("f1", "r", 351, 159, 0.2),
      new Form("f2", "r", 60, 168, 0.2),
      new Form("f3", "r", 287, 22, 0.2),
    ];
    const rect: Bounds = [0, 0, 211, 435];
    const active = ["f0"];
    const greedy = pack(forms, rect);
    const placed = optimalPack(forms, rect, active, 0.002);
    const greedyScore = packingObjective(forms, greedy, rect, active, true).score;
    const placedScore = packingObjective(
      forms,
      placed,
      rect,
      active,
      samePlacement(forms, placed, greedy),
    ).score;
    assert.equal(greedyScore, 671723521);
    assert.ok(placedScore <= greedyScore, `${placedScore} exceeds greedy ${greedyScore}`);
  });

  test("a fractional region origin translates every searched coordinate", () => {
    const each = fixture("optimal-half-even-dimensions");
    const forms = formsOf(each);
    const shifted = each.rect as Bounds;
    const origin: Bounds = [0, 0, shifted[2] - shifted[0], shifted[3] - shifted[1]];
    const atOrigin = optimalPack(forms, origin, each.active ?? [], each.effort);
    const translated = optimalPack(forms, shifted, each.active ?? [], each.effort);
    for (const form of forms) {
      const before = atOrigin.get(form.cell) as Point;
      const after = translated.get(form.cell) as Point;
      assert.deepEqual(after, [before[0] + shifted[0], before[1] + shifted[1]], form.cell);
    }
  });

  test("quality against CP-SAT stays within the measured fixture envelope", () => {
    let scaleBetter = 0;
    let scaleEqual = 0;
    let scaleWorse = 0;
    let areaBetter = 0;
    let areaEqual = 0;
    let areaWorse = 0;
    let worstScaleRatio = Infinity;
    let worstAreaRatio = Infinity;
    for (const each of PACKING) {
      const answer = PACKED.get(each.name) as PackingAnswer;
      const oracle = frozenPacking(each.name);
      const oracleScale = fromHex(oracle.metrics.scale);
      const oracleArea = fromHex(oracle.metrics.area);
      const scaleRatio = answer.metrics.scale / oracleScale;
      const areaRatio = oracleArea / answer.metrics.area;
      worstScaleRatio = Math.min(worstScaleRatio, scaleRatio);
      worstAreaRatio = Math.min(worstAreaRatio, areaRatio);
      if (Math.abs(scaleRatio - 1) <= 1e-12) scaleEqual += 1;
      else if (scaleRatio > 1) scaleBetter += 1;
      else scaleWorse += 1;
      if (Math.abs(areaRatio - 1) <= 1e-12) areaEqual += 1;
      else if (areaRatio > 1) areaBetter += 1;
      else areaWorse += 1;
    }
    assert.deepEqual(
      { better: scaleBetter, equal: scaleEqual, worse: scaleWorse },
      { better: 2, equal: 8, worse: 2 },
    );
    assert.deepEqual(
      { better: areaBetter, equal: areaEqual, worse: areaWorse },
      { better: 4, equal: 6, worse: 2 },
    );
    assert.ok(worstScaleRatio >= 0.9683908045977);
    assert.ok(worstAreaRatio >= 0.9340326551573);
  });
});

describe("proved Python defect repairs", () => {
  test("the frozen oracle exhibits all six deliberately repaired defects", () => {
    assert.equal(DEFECTS.size, 6);
    for (const each of DEFECTS.values()) {
      assert.notDeepEqual(exact(solveFixture(each)), SOLVED[each.name], each.name);
    }

    const activeOld = SOLVED["defect-active-negligible"] as [
      Record<string, [string, string]>,
      Record<string, [string, string]>,
    ];
    const activeAt: Point = [
      fromHex(activeOld[0].active?.[0] as string),
      fromHex(activeOld[0].active?.[1] as string),
    ];
    const otherAt: Point = [
      fromHex(activeOld[0].other?.[0] as string),
      fromHex(activeOld[0].other?.[1] as string),
    ];
    assert.ok(
      Math.abs(activeAt[0] - otherAt[0]) < (1 + 400) / 2 + FORM_GAP - SEPARATION_SLACK
      && Math.abs(activeAt[1] - otherAt[1]) < (1 + 200) / 2 + FORM_GAP - SEPARATION_SLACK,
    );

    const componentOld = SOLVED["defect-componentwise-size"] as FrozenArrangement[];
    assert.equal(fromHex((componentOld[1] as FrozenArrangement).zooms.r as string), 2);

    const nestedOld = SOLVED["defect-nested-allocation"] as FrozenArrangement[];
    assert.deepEqual(nestedOld[0]?.centres.middle, nestedOld[0]?.centres.bottom);
    const childOld = nestedOld[0]?.boxes[0];
    const leafOld = nestedOld[0]?.boxes[1];
    assert.ok(childOld && leafOld);
    assert.deepEqual(
      { ...childOld, key: "same", label: "same" },
      { ...leafOld, key: "same", label: "same" },
    );

    const panesOld = SOLVED["defect-changing-split-panes"] as FrozenArrangement[];
    assert.deepEqual(
      panesOld[0]?.boxes.map((item) => item.key),
      ["fan/a", "fan/b", "fan/c", "fan/d"],
    );

    const deadbandOld = SOLVED["defect-deadband-thresholds"] as Record<string, [string, string]>;
    assert.equal(fromHex(deadbandOld.large?.[0] as string), 5020);
    assert.deepEqual(
      SOLVED["defect-deep-region-walk"],
      { error: "RecursionError: maximum recursion depth exceeded" },
    );
  });

  test("an active mark remains in the separation problem", () => {
    const result = solveFixture(fixture("defect-active-negligible")) as [Map<string, Point>, Map<string, Point>];
    const active = result[0].get("active") as Point;
    const other = result[0].get("other") as Point;
    assert.ok(
      Math.abs(active[0] - other[0])
        >= (1 + 400) / 2 + FORM_GAP - SEPARATION_SLACK - 1e-6
      || Math.abs(active[1] - other[1])
        >= (1 + 200) / 2 + FORM_GAP - SEPARATION_SLACK - 1e-6,
    );
  });

  test("changing orientation reserves both maximum dimensions", () => {
    const result = solveFixture(fixture("defect-componentwise-size")) as {
      centres: Map<string, Point>;
      zooms: Map<string, number>;
      boxes: { x: number; y: number; width: number; height: number }[];
    }[];
    const last = result[1] as typeof result[number];
    const centre = last.centres.get("c") as Point;
    const zoom = last.zooms.get("r") as number;
    const box = last.boxes[0] as { x: number; y: number; width: number; height: number };
    assert.ok(centre[0] - 10 * zoom >= box.x - REGION_PAD);
    assert.ok(centre[0] + 10 * zoom <= box.x + box.width + REGION_PAD);
    assert.ok(centre[1] - 150 * zoom >= box.y - REGION_PAD);
    assert.ok(centre[1] + 150 * zoom <= box.y + box.height + REGION_PAD);
    assert.ok(zoom < 2, "both 300-unit axes constrain the single run-wide zoom");
  });

  test("every nested region partitions its own forms from its children", () => {
    const [result] = solveFixture(fixture("defect-nested-allocation")) as [{
      centres: Map<string, Point>;
      boxes: { key: string; x: number; y: number; width: number; height: number }[];
    }];
    assert.notDeepEqual(result.centres.get("middle"), result.centres.get("bottom"));
    const child = result.boxes.find((item) => item.key === "child");
    const leaf = result.boxes.find((item) => item.key === "leaf");
    assert.ok(child && leaf);
    assert.notDeepEqual(child, leaf);
  });

  test("split panes belong to their own frame", () => {
    const result = solveFixture(fixture("defect-changing-split-panes")) as {
      boxes: { key: string }[];
    }[];
    assert.deepEqual(result[0]?.boxes.map((item) => item.key), ["fan/a", "fan/b"]);
    assert.deepEqual(result[1]?.boxes.map((item) => item.key), ["fan/a", "fan/b", "fan/c", "fan/d"]);
  });

  test("dead-band thresholds are checked independently", () => {
    const result = solveFixture(fixture("defect-deadband-thresholds")) as Map<string, Point>;
    assert.deepEqual(result.get("small"), [10, 0]);
    assert.deepEqual(result.get("large"), [5000, 0]);
  });

  test("deep region trees do not consume the JavaScript call stack", () => {
    assert.equal(solveFixture(fixture("defect-deep-region-walk")), 1100);
    let leaf = new Region("r1099", "leaf");
    for (let index = 1098; index >= 0; index -= 1) {
      leaf = new Region(`r${index}`, String(index), "space", false, [leaf]);
    }
    const answer = arrange(
      [new Step([new Form("deep", "r1099", 20, 62, 1)], ["deep"])],
      [leaf],
      { width: 800, height: 440, effort: 0, minScale: 0 },
    );
    assert.equal(answer.length, 1);
    const centre = answer[0]?.centres.get("deep") as Point;
    assert.ok(Math.abs(centre[0] - 400) < 1e-9);
    assert.ok(Math.abs(centre[1] - 231) < 1e-9);
  });
});

describe("input boundaries", () => {
  test("packing rejects budgets that cannot name a finite step count", () => {
    const forms = [new Form("a", "r", 10, 10), new Form("b", "r", 10, 10)];
    assert.throws(
      () => optimalPack(forms, [0, 0, 100, 100], [], Infinity),
      { name: "RangeError", message: "packing effort must be finite and non-negative, got Infinity" },
    );
    assert.throws(
      () => optimalPack(forms, [0, 0, 100, 100], [], -Infinity),
      { name: "RangeError", message: "packing effort must be finite and non-negative, got -Infinity" },
    );
    assert.throws(
      () => optimalPack(forms, [0, 0, 100, 100], [], Number.NaN),
      { name: "RangeError", message: "packing effort must be finite and non-negative, got NaN" },
    );
    assert.throws(
      () => optimalPack(forms, [0, 0, 100, 100], [], -1),
      { name: "RangeError", message: "packing effort must be finite and non-negative, got -1" },
    );
    assert.throws(
      () => optimalPack(forms, [0, 0, 100, 100], [], Number.MAX_VALUE),
      { name: "RangeError", message: `packing effort exceeds the deterministic step range, got ${Number.MAX_VALUE}` },
    );
  });

  test("a non-positive stage is refused", () => {
    assert.throws(
      () => arrange([], [], { width: 0, height: 440 }),
      { name: "RangeError", message: "stage must be positive, got 0x440" },
    );
  });

  test("a form cannot name an undeclared region", () => {
    assert.throws(
      () => arrange(
        [new Step([new Form("orphan", "missing", 10, 10)])],
        [],
        { width: 800, height: 440 },
      ),
      {
        name: "RangeError",
        // Single quotes, which is what the Python's `{form.cell!r}` writes.
        message: "form 'orphan' names region 'missing', which is not declared",
      },
    );
  });

  test("a repeated region object is refused as a non-tree", () => {
    const shared = new Region("shared", "Shared");
    const root = new Region("root", "Root", "space", false, [shared, shared]);
    assert.throws(() => [...root.walk()], /regions must form a tree/);
  });
});
