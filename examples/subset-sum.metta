; Purpose: gen-bin-list offers every selection of the numbers at once, and test-solution keeps the one whose numbers sum to the target and prunes every other with empty.
; Adapted from the metta-lang.dev tutorial "Free variables and nondeterminism again, recursively",
; https://metta-lang.dev/docs/learn/tutorials/eval_intro/recursion_vars.html
; The task has three numbers rather than four, so eight selections are searched rather than sixteen; 3 + 17 = 20 is still the only one.

; random bit
(= (bin) 0)
(= (bin) 1)
; binary list with the same number of elements
(= (gen-bin-list ()) ())
(= (gen-bin-list (:: $x $xs))
   (:: (bin) (gen-bin-list $xs))
)
; sum of products of elements of two lists
(= (scalar-product () ()) 0)
(= (scalar-product (:: $x $xs) (:: $y $ys))
   (+ (* $x $y) (scalar-product $xs $ys))
)
; check the candidate solution
(= (test-solution $numbers $solution $target-sum)
   (if (== (scalar-product $numbers $solution)
           $target-sum)
       $solution
       (empty)
   )
)
; task
(= (task) (:: 3 (:: 10 (:: 17 ()))))
! (test-solution (task) (gen-bin-list (task)) 20)
