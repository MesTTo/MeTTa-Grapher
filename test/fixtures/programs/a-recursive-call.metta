; An equation that calls itself until its condition fails.
(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))
!(fact 3)
