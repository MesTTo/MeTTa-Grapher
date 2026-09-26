; A value carried from one equation into another and back.
(= (f3 $a $b) (if (== $b 0) finish (f4 $a $b)))
(= (f4 $a $b) (f3 $a (- $b 1)))
!(f3 + 1)
