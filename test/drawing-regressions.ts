/**
 * Purpose: retain native library sources which exposed drawing or continuity
 *   checker faults independently of the browser catalog.
 * Sources: examples/stdlib-annotated-answers.metta in the
 *   stdlib-catalog-pre-recorded battery [source 2026-09-29T00:44:55+10:00:
 *   ai-tmp/wt-stdlib-examples/ai-battery-0/examples].
 * Decides: lib_random's regression is not kept. Drawn natively it held 449
 *   stored forms over 301 frames and ran Node past its 4 GiB heap, and the
 *   user set lib_random aside on 2026-09-29 ("forget about lib random").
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
};

/** Complete query and definition bodies of the four failing catalog programs
 * [source 2026-09-29T01:56:11+10:00: examples/stdlib-*.metta at
 * 3a542a245ca268c67253523cc0d0904531e7b282].
 */
export const FORK_CONTINUITY_REGRESSIONS = {
  "stdlib-minimal-metta": `!(import! &self (library minimal_metta_lib))
!(function (chain (+ 1 2) $x (return $x)))
!(add-atom &self (edge a b))
!(add-atom &self (edge a c))
!(collapse (chain (collapse-bind (match &self (edge a $y) (found $y))) $rows (superpose-bind $rows)))`,
  "stdlib-sorting-and-deduplication": `!(sort ())
!(list_to_set ())
!(exclude-item 1 (1 1 1))
!(collapse (alpha-unique (superpose (1 2 1 3))))
!(collapse (unique (superpose (1 2 1 3))))`,
  "stdlib-registering-prolog-predicates": `!(import! &self (library lib_import))
(: Predicate (-> Expression %Undefined%))
!(check_prolog_function_names (noeval (rung_fresh_one rung_fresh_two)) "example.pl")
!(let $reported (catch (import_prolog_functions (noeval (rung_absent_predicate)))) (unify $reported (Error $ball $context) (repr $ball) no-error))
!(assertzPredicate (Predicate (rung_fact a)))
!(assertzPredicate (Predicate (rung_fact b)))
!(collapse (let $t (callPredicate (Predicate (rung_fact $x))) $x))
!(retractPredicate (Predicate (rung_fact a)))
!(collapse (let $t (callPredicate (Predicate (rung_fact $x))) $x))
!(assertaPredicate (Predicate (rung_fact earliest)))
!(collapse (let $t (callPredicate (Predicate (rung_fact $x))) $x))
!(register_metta_library_path corpus-bundled "/metta/lib")`,
  "stdlib-streamops": `!(collapse (union (superpose (a b b c)) (superpose (b c c d))))
!(collapse (intersection (superpose (a b c c)) (superpose (b c c c d))))
!(collapse (subtraction (superpose (a b b c)) (superpose (b c c d))))`,
};
