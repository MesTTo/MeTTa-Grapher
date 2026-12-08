/**
 * Purpose: share native fidelity regressions between recording and full drawing.
 * Source: TSMeTTa-valid cases whose derivation or trace channels disagreed
 * with the runtime, reproduced in test/record-run.test.ts and documented in
 * docs/journal/2026-09-29-one-recorded-run.md.
 */
import { EngineError, alphaKey, exprOf, type Atom, type MeTTa, type Space } from "tsmetta";
import { Closures } from "../src/closures.js";
import { text } from "../src/engine.js";
import { analyseRecord } from "../src/record-analysis.js";
import { recordCall } from "../src/record-run.js";
import type { PathState } from "../src/reduce-model.js";

/** Paths of one run, each answer carried by its own recorded exit. */
export function recordedPaths(engine: MeTTa, space: Space, query: Atom): readonly (readonly PathState[])[] {
  const run = recordCall(engine, query, space);
  const answers = run.result.filter(row => row.status !== "empty").map(row => row.answer);
  return analyseRecord(query, answers, run.events, {
    maxSteps: 1000, showPruned: false, stepOver: [], closures: new Closures(),
  }).paths;
}

/** Direct native census; no MeTTa expression is evaluated by this check. */
export function nativeContents(engine: MeTTa): unknown {
  const states = engine.engine.once("findall([Cell,Wire], (metta_engine:metta_state_value(Cell,Value), metta_node:metta_node_encode(Value,Wire)), Rows)").Rows;
  return {
    states: JSON.stringify(states),
    spaces: engine.spaces().map(identity => {
      const space = engine.space(identity);
      // Native digests deliberately refuse stored closures with captures.
      // Retain that refusal, and compare the exact owned rows in either case.
      let digest: string | { readonly refused: string };
      try { digest = space.digest(); }
      catch (error) {
        if (!(error instanceof EngineError)) throw error;
        digest = { refused: error.message };
      }
      const rows = engine.engine.start(["atoms", space.reference]).syncAll().map(event => {
        if (event.kind !== "answer") throw new Error(`native census returned ${event.kind}`);
        return event.atom;
      });
      return [text(identity), { digest, atoms: alphaKey(exprOf(rows)) }];
    })
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  };
}

export const RECORD_REGRESSIONS = [
  "!(let $s (new-state 7) (add-atom &self (holder $s)))\n!(match &self (holder $x) (get-state $x))",
  "!(let $c (new-state 1) (superpose ((get-state $c) (+ 1 (get-state $c)))))",
  "!(atom_concat (car-atom (atom_chars abc)) bc)",
  ...["size-atom", "sort-atom", "unique-atom"].map((name) => `!(${name} 5)`),
  "(p 1) (p 1) !(match &self (p $x) $x)",
  "!(superpose (1 1))",
  "!(let $x (superpose ()) (+ $x 1))",
  "!(test-no-answer (superpose ()))",
  "!(assert-answers true (my-check 1) (1 2) (1 2))",
  "!(assert-includes-answers true (my-check 2) (1 2 3) (1 2))",
  "(: apply (-> Atom %Undefined% %Undefined%))\n(= (apply (lambda $var $body) $arg) (eval (let $var $arg $body)))\n(= (applyL1) (apply (lambda $x (+ $x 1)) 2))\n(= (applyL2) (apply (lambda ($x $y) (+ $x $y)) (2 7)))\n!(maplist (|-> ($a) (+ 1 $a)) (1 2 3))",
  "(= (tx-three) 1)\n(= (tx-three) 2)\n(= (tx-three) 3)\n(= (tx-body) (noeval (superpose ((+ 1 1) (+ 2 2)))))\n(= (spin $n) (if (== $n 0) done (spin (- $n 1))))\n!(call (msort (3 1 2)))",
  "(kb 1)\n(kb 2)\n!(foldall + (match &self (kb $n) (+ $n 1)) 0)",
  "(= (store $atom) (stored $atom))\n!(bind! &guarded (new-space))\n!(add-atom &guarded (= (store $atom) (if (== $atom bad) refused (super (store $atom)))))",
  "!(import! &self (library lib_patrick))\n(= (mirror $A) (let $A (@ $L (cons $head $tail)) (append (reverse $L) $tail)))\n!(mirror (h a n n e s))",
  // MeTTa-Examples@1e42d9bba48d6585368f23ede7d4808a56fe1cce,
  // ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/13-migrating_and_counting.metta.
  "!(import! &self (library lib_spaces))\n!(add-atom &ledger (n 1))\n!(add-atom &ledger (n 2))\n!(add-atom &ledger (m 9))\n!(assertEqual (match-count &ledger ($head $tail)) (space-atom-count &ledger))",
  // MeTTa-Examples@1e42d9bba48d6585368f23ede7d4808a56fe1cce,
  // ch12-testing/01-he_assert.metta, using the native assertion prelude.
  "!(assertAlphaEqual (h $x $y) (h $a $b))\n!(assertEqualToResult (+ 1 2) (3))\n(= (adder) ($x))\n!(assertAlphaEqualToResult (adder) (($y)))\n!(assertIncludes (superpose (1 2 3)) (2))\n!(assertEqualMsg (+ 1 2) (- 6 3) \"sums differ\")\n!(assertAlphaEqualMsg (h $x $y) (h $a $b) \"not alpha equal\")\n!(assertEqualToResultMsg (+ 1 2) (3) \"not the expected result\")\n!(assertAlphaEqualToResultMsg (adder) (($y)) \"not alpha equal\")",
  "!(exp 0)\n!(== (with-seed 42 (random-int 0 100)) (with-seed 42 (random-int 0 100)))\n!(== (with-seed 5 (random-float 0.0 1.0)) (with-seed 5 (random-float 0.0 1.0)))",
  "!(add-atom &self (cell (|-> ($x) (- $x 7))))\n!(match &self (cell $g) ($g 5))",
  "!(let $k 4 (let $f (|-> ($x) (- $x $k)) (add-atom &self (cell $f))))\n!(match &self (cell $g) ($g 5))",
  "!(maplist (|-> ($a) (+ 1 $a)) (1 2 3))",
  "!(call (msort (3 1 2)))",
];

/**
 * The Easy test of Nil and Zar's dependent-type backward chainer over
 * demo0.mm, which a user ran in the workspace: its search backtracks through
 * many recorded calls, so it unwinds calls by the hundred. Recorded with a
 * garbage collection forced at every sweep of unwound calls, it crashed the
 * engine while the recorder still swept them from an undo/1 goal [measured
 * 2026-10-01T03:16:50+10:00: ai-tmp/bc/ai-probe-equiv.mjs on the 83dcaa7
 * build with garbage_collect in that goal, "memory access out of bounds"
 * after 636 ms].
 */
export const BACKWARD_CHAINER_EASY = `;;;;;;;;;
;; Nat ;;
;;;;;;;;;
(: Nat Type)
(: Z Nat)
(: S (-> Nat Nat))
(: fromNumber (-> Number Nat))
(= (fromNumber $n) (if (<= $n 0) Z (S (fromNumber (- $n 1)))))
(: fromNat (-> Nat Number))
(= (fromNat Z) 0)
(= (fromNat (S $k)) (+ 1 (fromNat $k)))

(: bc
  (-> $a ; Knowledge base space
      Nat ; Maximum depth
      $b ; Query
      $b)) ; Result

(= (bc $knowledge_base $_ (: $proof $theorem))
   (match $knowledge_base (: $proof $theorem) (: $proof $theorem)))

(= (bc $knowledge_base (S $depth) (: ($proof_rule $premise_proof) $theorem))
   (let*
     (((: $proof_rule (-> (: $premise_proof $premise_type) $theorem))
       (bc
         $knowledge_base
         $depth
         (: $proof_rule (-> (: $premise_proof $premise_type) $theorem))))
      ((: $premise_proof $premise_type)
       (bc $knowledge_base $depth (: $premise_proof $premise_type))))
     (: ($proof_rule $premise_proof) $theorem)))

(= (bc
  $knowledge_base
  (S $depth)
  (: ($proof_rule $premise_proof1 $premise_proof2) $theorem))
   (let*
     (((: $proof_rule
         (-> (: $premise_proof1 $premise_type1)
             (: $premise_proof2 $premise_type2)
             $theorem))
       (bc
         $knowledge_base
         $depth
         (: $proof_rule
           (-> (: $premise_proof1 $premise_type1)
               (: $premise_proof2 $premise_type2)
               $theorem))))
      ((: $premise_proof1 $premise_type1)
       (bc $knowledge_base $depth (: $premise_proof1 $premise_type1)))
      ((: $premise_proof2 $premise_type2)
       (bc $knowledge_base $depth (: $premise_proof2 $premise_type2))))
     (: ($proof_rule $premise_proof1 $premise_proof2) $theorem)))

(= (bc
  $knowledge_base
  (S $depth)
  (: ($proof_rule $premise_proof1 $premise_proof2 $premise_proof3) $theorem))
   (let*
     (((: $proof_rule
         (-> (: $premise_proof1 $premise_type1)
             (: $premise_proof2 $premise_type2)
             (: $premise_proof3 $premise_type3)
             $theorem))
       (bc
         $knowledge_base
         $depth
         (: $proof_rule
           (-> (: $premise_proof1 $premise_type1)
               (: $premise_proof2 $premise_type2)
               (: $premise_proof3 $premise_type3)
               $theorem))))
      ((: $premise_proof1 $premise_type1)
       (bc $knowledge_base $depth (: $premise_proof1 $premise_type1)))
      ((: $premise_proof2 $premise_type2)
       (bc $knowledge_base $depth (: $premise_proof2 $premise_type2)))
      ((: $premise_proof3 $premise_type3)
       (bc $knowledge_base $depth (: $premise_proof3 $premise_type3))))
     (: ($proof_rule $premise_proof1 $premise_proof2 $premise_proof3) $theorem)))

(= (bc
  $knowledge_base
  (S $depth)
  (: ($proof_rule $premise_proof1 $premise_proof2 $premise_proof3
   $premise_proof4)
    $theorem))
   (let*
     (((: $proof_rule
         (-> (: $premise_proof1 $premise_type1)
             (: $premise_proof2 $premise_type2)
             (: $premise_proof3 $premise_type3)
             (: $premise_proof4 $premise_type4)
             $theorem))
       (bc
         $knowledge_base
         $depth
         (: $proof_rule
           (-> (: $premise_proof1 $premise_type1)
               (: $premise_proof2 $premise_type2)
               (: $premise_proof3 $premise_type3)
               (: $premise_proof4 $premise_type4)
               $theorem))))
      ((: $premise_proof1 $premise_type1)
       (bc $knowledge_base $depth (: $premise_proof1 $premise_type1)))
      ((: $premise_proof2 $premise_type2)
       (bc $knowledge_base $depth (: $premise_proof2 $premise_type2)))
      ((: $premise_proof3 $premise_type3)
       (bc $knowledge_base $depth (: $premise_proof3 $premise_type3)))
      ((: $premise_proof4 $premise_type4)
       (bc $knowledge_base $depth (: $premise_proof4 $premise_type4))))
     (: ($proof_rule $premise_proof1 $premise_proof2 $premise_proof3
      $premise_proof4)
       $theorem)))

(= (bc
  $knowledge_base
  (S $depth)
  (: ($proof_rule $premise_proof1 $premise_proof2 $premise_proof3
   $premise_proof4 $premise_proof5)
    $theorem))
   (let*
     (((: $proof_rule
         (-> (: $premise_proof1 $premise_type1)
             (: $premise_proof2 $premise_type2)
             (: $premise_proof3 $premise_type3)
             (: $premise_proof4 $premise_type4)
             (: $premise_proof5 $premise_type5)
             $theorem))
       (bc
         $knowledge_base
         $depth
         (: $proof_rule
           (-> (: $premise_proof1 $premise_type1)
               (: $premise_proof2 $premise_type2)
               (: $premise_proof3 $premise_type3)
               (: $premise_proof4 $premise_type4)
               (: $premise_proof5 $premise_type5)
               $theorem))))
      ((: $premise_proof1 $premise_type1)
       (bc $knowledge_base $depth (: $premise_proof1 $premise_type1)))
      ((: $premise_proof2 $premise_type2)
       (bc $knowledge_base $depth (: $premise_proof2 $premise_type2)))
      ((: $premise_proof3 $premise_type3)
       (bc $knowledge_base $depth (: $premise_proof3 $premise_type3)))
      ((: $premise_proof4 $premise_type4)
       (bc $knowledge_base $depth (: $premise_proof4 $premise_type4)))
      ((: $premise_proof5 $premise_type5)
       (bc $knowledge_base $depth (: $premise_proof5 $premise_type5))))
     (: ($proof_rule $premise_proof1 $premise_proof2 $premise_proof3
      $premise_proof4 $premise_proof5)
       $theorem)))

!(bind! &kbe (new-space))
!(add-atom
  &kbe
  (: a1 (-> (: $ter (⟨=⟩ $t $r)) (: $tes (⟨=⟩ $t $s)) (⟨=⟩ $r $s))))
!(add-atom &kbe (: a2 (⟨=⟩ (⟨+⟩ $t ⟨0⟩) $t)))
!(test (bc &kbe (fromNumber 1) (: $prf (⟨=⟩ $t $t))) (: (a1 a2 a2) (⟨=⟩ $t $t)))`;
