; Purpose: Space creation, writes, removals and evaluation in a different context.
(item home)
!(bind! &store (new-space))
!(add-atom &store (item away))
!(match &store (item $x) $x)
!(add-atom &store (= (double $x) (* 2 $x)))
!(evalc (double 7) &store)
!(remove-atom &store (item away))
!(match &self (item $x) $x)
