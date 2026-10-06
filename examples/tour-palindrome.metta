; Purpose: A list is a palindrome when its ends are equal and what lies between them is one. Each firing carries the run between the ends as one value, the end written after the gap lands where the filled instance holds it, and the rule's box counts its firings.
(= (pal ()) True)
(= (pal ($x)) True)
(= (pal ($x (:seg $middle) $x)) (pal $middle))

!(pal (l e v e l))
