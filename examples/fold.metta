; Purpose: A closure captures a value and, applied, takes its argument into its
; parameter and opens onto its body; map and fold transform a list with it.
!(let $offset 10
   (let $f (|-> ($x) (+ $x $offset))
     (+ ($f 0)
        (foldl-atom (map-atom (1 2 3) $f)
          0 $sum $x (+ $sum $x)))))
