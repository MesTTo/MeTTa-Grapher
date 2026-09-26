; Two heads: a test reads as the claim it is about, a plain call as itself.
(parent tom bob)
(parent bob ann)
(= (fact $n) (if (== $n 0) 1 (* $n (fact (- $n 1)))))
!(test (fact 5) 120)
!(match &self (parent $who bob) $who)
