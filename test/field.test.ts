/**
 * Purpose: hold the field arrangement to its recorded answers and to the
 *   feasibility, determinism, anytime and separation properties it promises.
 * Assumes: `fixtures/field.json` is the input and `fixtures/field-solved.json`
 *   what `field-record.ts` answered for it when `npm run record` last ran.
 * Guarantees: every fixture, packing included, is compared as exact doubles, and
 *   a packing fixture records its search's `worst` beside the lower bound on
 *   it, so a change in packing quality is a reviewed fixture diff; the packing
 *   search is also held to the greedy placement it starts from, to more effort
 *   never scoring worse, and to the bound over generated forms and rooms.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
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
import { roundHalfEven } from "../src/rounding.js";
import { SEPARATION_SLACK } from "../src/vpsc.js";
import {
  CASES,
  makeForm,
  packingBound,
  packingMetrics,
  packingObjective,
  plain,
  samePlacement,
  solveFixture,
  type FieldFixture,
  type PackingMetrics,
} from "./field-record.js";
import { readFixture } from "./fixture.js";

const SOLVED = readFixture<Record<string, unknown>>("field-solved.json");
const PACKING = CASES.filter((fixture) => fixture.mode === "packing");

function fixture(name: string): FieldFixture {
  const found = CASES.find((each) => each.name === name);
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

describe("every fixture solves exactly as recorded", () => {
  for (const each of CASES) {
    test(each.name, () => {
      assert.deepEqual(plain(solveFixture(each)), SOLVED[each.name]);
    });
  }

  test("the fixtures reach every kind of question the solver answers", () => {
    assert.equal(CASES.length, 78);
    assert.equal(PACKING.length, 12);
    assert.deepEqual(
      [...new Set(CASES.map((each) => each.kind))].sort(),
      [
        "arrange",
        "beside",
        "beyond",
        "box",
        "deepWalk",
        "drifted",
        "hugged",
        "magnified",
        "negligible",
        "optimalPack",
        "pack",
        "packedCells",
        "reach",
        "regionWalk",
        "released",
        "settle",
        "settleOvershoot",
        "worthMoving",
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
          plain(optimalPack(answer.forms, answer.rect, each.active ?? [], effort)),
          plain(answer.greedy),
          `${each.name} at effort ${effort}`,
        );
      }
    }
  });

  test("the fixed budget and local generator reproduce every placement", () => {
    for (const each of PACKING) {
      const answer = PACKED.get(each.name) as PackingAnswer;
      assert.deepEqual(
        plain(optimalPack(answer.forms, answer.rect, each.active ?? [], each.effort)),
        plain(answer.placed),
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

  test("more work never scores worse on any fixture", () => {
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

  test("no placement the rounded model accepts goes below the lower bound", () => {
    // A room is sized from the forms it holds, since one much smaller has no
    // placement in the rounded model at all. The search then returns the raw
    // greedy placement, which the model refuses and the bound says nothing
    // about; a placement the search found is never refused.
    const side = fc.double({ min: 0, max: 600, noNaN: true });
    const corner = fc.double({ min: -1000, max: 1000, noNaN: true });
    const share = fc.double({ min: 0.35, max: 3, noNaN: true });
    fc.assert(
      fc.property(
        fc.array(fc.tuple(side, side, fc.boolean()), { minLength: 1, maxLength: 8 }),
        fc.tuple(corner, corner, share, share),
        fc.constantFrom(0, 1 / 4096, 0.002, 0.05, 0.25),
        (shapes, [x, y, shareX, shareY], effort) => {
          const forms = shapes.map(([width, height], index) => new Form(`f${index}`, "r", width, height));
          const active = forms.filter((_form, index) => (shapes[index] as [number, number, boolean])[2])
            .map((form) => form.cell);
          const span = Math.sqrt(forms.reduce(
            (area, form) => area + (form.width + FORM_GAP) * (form.height + FORM_GAP),
            0,
          ));
          const rect: Bounds = [x, y, x + shareX * span, y + shareY * span];
          const placed = optimalPack(forms, rect, active, effort);
          const hint = samePlacement(forms, placed, pack(forms, rect));
          const scored = (() => {
            try {
              return packingObjective(forms, placed, rect, active, hint);
            } catch (error) {
              assert.ok(hint && error instanceof RangeError, `a searched placement was refused: ${String(error)}`);
              return null;
            }
          })();
          fc.pre(scored !== null);
          const bound = packingBound(forms, rect);
          assert.ok(scored.worst >= bound, `worst ${scored.worst} is below the bound ${bound}`);
        },
      ),
    );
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
    // Extent 163,995 weighted by centreWeight(1 active form, limits 633 and
    // 1,305), which is 3,877, plus a centring penalty of 1.
    assert.equal(greedyScore, 163995 * 3877 + 1);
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
});

describe("what an arrangement keeps apart", () => {
  test("an active mark remains in the separation problem", () => {
    const result = solveFixture(fixture("active-negligible")) as [Map<string, Point>, Map<string, Point>];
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
    const result = solveFixture(fixture("componentwise-size")) as {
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
    const [result] = solveFixture(fixture("nested-allocation")) as [{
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
    const result = solveFixture(fixture("changing-split-panes")) as {
      boxes: { key: string }[];
    }[];
    assert.deepEqual(result[0]?.boxes.map((item) => item.key), ["fan/a", "fan/b"]);
    assert.deepEqual(result[1]?.boxes.map((item) => item.key), ["fan/a", "fan/b", "fan/c", "fan/d"]);
  });

  test("dead-band thresholds are checked independently", () => {
    const result = solveFixture(fixture("deadband-thresholds")) as Map<string, Point>;
    assert.deepEqual(result.get("small"), [10, 0]);
    assert.deepEqual(result.get("large"), [5000, 0]);
  });

  test("deep region trees do not consume the JavaScript call stack", () => {
    assert.equal(solveFixture(fixture("deep-region-walk")), 1100);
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
        // The names are MeTTa strings, the way `quoted` in src/engine.ts spells them.
        message: 'form "orphan" names region "missing", which is not declared',
      },
    );
  });

  test("a repeated region object is refused as a non-tree", () => {
    const shared = new Region("shared", "Shared");
    const root = new Region("root", "Root", "space", false, [shared, shared]);
    assert.throws(() => [...root.walk()], /regions must form a tree/);
  });
});
