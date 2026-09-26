; Stored facts wide enough that the drawing is magnified to keep its nodes readable.
(= (fib $n) (if (< $n 2) $n (+ (fib (- $n 1)) (fib (- $n 2)))))
(note this-program-is-wide-enough-to-need-magnifying)
(another stored fact with a long tail of symbols in it)
!(fib 5)
