/**
 * Purpose: name routed catalog failures at the exact checks their owners must repair.
 * Decides: only a listed program/check pair is a TODO; every original assertion still runs.
 * [source 2026-09-29T00:42:28+10:00: ai-tmp/ai-stdlib-coverage.md and ai-battery-0/ai-tmp/ai-gate-stdlib-catalog-pre-recorded-test.log]
 */
import { CATALOG } from "../src/workspace/catalog.js";

type Check = "diagnostics" | "answers" | "closure" | "rooms-forward" | "rooms-reverse" | "flicker" | "packing" | "isolation";
interface Pending {
  readonly id: string;
  readonly owner: "recorded-run" | "bag-drawing";
  readonly checks: readonly Check[];
  readonly repro: string;
}

export const PENDING_EXAMPLES: readonly Pending[] = [
  { id: "stdlib-casecomputed", owner: "recorded-run", checks: ["diagnostics"], repro: "(switch 1 (numbered-cases)) expects literal cases during derivation" },
  { id: "stdlib-lambda", owner: "recorded-run", checks: ["diagnostics", "isolation"], repro: "(maplist (|-> ($a) (+ 1 $a)) (1 2 3)) calls missing apply:'[|]'/4 during derivation" },
  { id: "stdlib-swi-term-doors", owner: "recorded-run", checks: ["diagnostics", "isolation"], repro: "(atom_concat (car-atom (atom_chars abc)) bc) passes an unevaluated list during derivation" },
  { id: "stdlib-queue-fold", owner: "recorded-run", checks: ["diagnostics", "isolation"], repro: "(foldl enqueue (a b c) (empty-queue)) calls missing apply:enqueue/3 during derivation" },
  { id: "stdlib-atomops", owner: "recorded-run", checks: ["diagnostics", "isolation"], repro: "(size-atom 5), (sort-atom 5) and (unique-atom 5) reject integers during derivation" },
  { id: "stdlib-patrick", owner: "recorded-run", checks: ["diagnostics"], repro: "(mirror (h a n n e s)) has trace exit event 2 with no open call" },
  { id: "stdlib-holfunctions", owner: "recorded-run", checks: ["diagnostics", "isolation"], repro: "(f1a) and (f3a) call missing apply predicates during derivation" },
  { id: "stdlib-thin-forms", owner: "recorded-run", checks: ["diagnostics"], repro: "(test-no-answer (superpose ())) fails only during derivation" },
  { id: "stdlib-super", owner: "recorded-run", checks: ["diagnostics", "answers", "rooms-forward", "rooms-reverse"], repro: "the store override loses native answers and its room changes after earlier programs" },
  { id: "stdlib-registering-prolog-predicates", owner: "recorded-run", checks: ["diagnostics"], repro: "(check_prolog_function_names (noeval (list))) receives a list during derivation" },
  { id: "stdlib-constructive-negation", owner: "recorded-run", checks: ["diagnostics"], repro: "(collapse (flies $who)) has trace exit event 6 with no open call" },
  { id: "stdlib-foldallmatch", owner: "recorded-run", checks: ["diagnostics"], repro: "foldallmatch calls missing aggregate:(+)/2 during derivation" },
  { id: "stdlib-migrating-and-counting", owner: "recorded-run", checks: ["diagnostics", "answers", "closure"], repro: "migration calls aggregate:reduce/3, answers 3 instead of True and draws lambda_c2fcc2aab6226152 in settled turns 13–22" },
  { id: "stdlib-owned-records", owner: "recorded-run", checks: ["diagnostics"], repro: "transaction receives uninstantiated arguments during derivation" },
  { id: "stdlib-single-occurrence-subtraction", owner: "recorded-run", checks: ["diagnostics"], repro: "transaction receives uninstantiated arguments during derivation" },
  { id: "stdlib-assert-answers", owner: "recorded-run", checks: ["diagnostics"], repro: "assertion succeeds natively and fails during derivation" },
  { id: "stdlib-he-assert-native", owner: "recorded-run", checks: ["answers"], repro: "!(assertEqualToResult (+ 1 2) (3)) answers 3 instead of True" },
  { id: "stdlib-functionhead2", owner: "recorded-run", checks: ["diagnostics"], repro: "the unselected corpus candidate has trace exit event 14 with no open call" },
  { id: "two-spaces", owner: "recorded-run", checks: ["rooms-reverse"], repro: "Graph grows from 929×465 to 936×468 after the reversed catalog" },
  { id: "stdlib-exp-and-seeded-randomness", owner: "recorded-run", checks: ["packing"], repro: "repeated seeded random-int/random-float calls produce different packing certificates in fresh engines" },
  { id: "stdlib-minimal-metta", owner: "bag-drawing", checks: ["flicker"], repro: "drawing 365 removes h4 and h4.0 at opacity 1" },
  { id: "stdlib-sorting-and-deduplication", owner: "bag-drawing", checks: ["flicker"], repro: "drawings 253 and 393 remove h3 and h4 at opacity 1" },
  { id: "stdlib-registering-prolog-predicates", owner: "bag-drawing", checks: ["flicker"], repro: "drawings 561 and 1065 remove h6 and h10 at opacity 1" },
  { id: "stdlib-streamops", owner: "bag-drawing", checks: ["flicker"], repro: "drawings 1, 141 and 281 remove h0, h1 and h2 at opacity 1" },
];

const idsBySource = new Map(CATALOG.map(({ id, source }) => [source, id]));

export function pendingReason(pending: Pending): string {
  const file = CATALOG.some(({ id }) => id === pending.id) ? `examples/${pending.id}.metta` : `examples/corpus.json (${pending.id})`;
  return `${pending.id}: repro ${file}; ${pending.repro}; waiting on ${pending.owner}`;
}

export function exampleTodo(id: string, check: Check): string | false {
  const pending = PENDING_EXAMPLES.find((one) => one.id === id && one.checks.includes(check));
  return pending === undefined ? false : pendingReason(pending);
}

export function sourceTodo(source: string, check: Check): string | false {
  return exampleTodo(idsBySource.get(source) ?? "", check);
}
