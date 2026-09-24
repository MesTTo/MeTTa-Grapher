; Purpose: Recursive rules, copied bindings and parent-before-child replacement.
(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))
!(fact 3)
