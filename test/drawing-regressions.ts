/**
 * Purpose: retain native library sources which exposed drawing faults even
 *   when their rational answers exclude them from the browser catalog.
 * Sources: examples/stdlib-annotated-answers.metta and stdlib-random-lib.metta
 *   in the stdlib-catalog-pre-recorded battery [source
 *   2026-09-29T00:44:55+10:00: ai-tmp/ai-bag-evidence/ai-random-border.metta;
 *   ai-tmp/wt-stdlib-examples/ai-battery-0/examples].
 */
export const DRAWING_REGRESSIONS = {
  annotated: `(fact 0.6 (score a))
(fact 0.3 (score b))
(= (above-half $s) (> $s 0.5))
(rule 1 (trusted $x) (premises (score $x)) (where above-half))
!(match-under &self prob (trusted $x))
!(annotation)
!(explain (match &self (fact $weight $value) $value))
!(top 1 (superpose (a b)))`,
  random: `!(import! &self (library lib_random))
!(with-seed 11 (let $x (let $drawn (random-uniform -4 9) (eval $drawn)) (and (>= $x -4) (<= $x 9))))`,
};
