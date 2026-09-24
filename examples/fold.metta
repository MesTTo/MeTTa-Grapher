; Purpose: A closure captures a value; map and fold transform an expression.
!(let $offset 10
   (let $f (|-> ($x) (+ $x $offset))
     (foldl-atom (map-atom (1 2 3) $f)
       0 $sum $x (+ $sum $x))))
