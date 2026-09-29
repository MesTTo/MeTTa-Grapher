/** Purpose: keep carry-fit witnesses independent of the browser catalog. */
export const BLOCK_CARRY_PROGRAMS = {
  narrow: "!(let $offset 10 (+ $offset $offset))",
  wide: "!(let $x (long-value alpha beta gamma) (pair $x $x))",
  nested: "!(let $x (data (pair alpha beta) (pair gamma (pair delta epsilon))) (pair $x $x))",
  match: "(edge (long-value alpha beta) b)\n(edge (another-value gamma delta) c)\n!(match &self (edge $x $y) (pair $x $y))",
  state: "!(bind! &state (new-state (long-value alpha beta)))\n!(get-state &state)",
  lambda: "!((|-> ($x) (pair $x $x)) (long-value alpha beta))",
  handover: "!(let $x (long-value alpha beta) $x)",
  equation: "(= (copy $x) (pair $x $x))\n!(copy (long-value alpha beta))",
  siblings: "!(let* (($x (one alpha)) ($y (two beta))) (pair $x $y))",
  case: "!(case (some (long-value alpha beta)) (((none $x) $x) ((some $x) (pair $x $x))))",
  dependent: "(= (guarded-half $n) (let* (($half (floor-div $n 2))) (if (< $half 10) $half nope)))\n!(guarded-half 8)",
  recursive: "(= (fold-nested $f $init ()) $init)\n(= (fold-nested $f $init (cons $x $xs)) (if (is-expr $x) (fold-nested $f (fold-nested $f $init $x) $xs) (fold-nested $f ($f $init $x) $xs)))\n!(fold-nested + 0 (1 (2 3)))",
} as const;
