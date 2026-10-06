; Purpose: A closure captures a value and, applied, takes its argument into its
; parameter and opens onto its body; map-atom and foldl-atom fire their
; definitions as rules, one item at a time.
!(let $offset 10
   (let $f (|-> ($x) (+ $x $offset))
     (+ ($f 0)
        (foldl-atom (map-atom (1 2 3) $f)
          0 $sum $x (+ $sum $x)))))
