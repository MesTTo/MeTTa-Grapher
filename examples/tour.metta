; Purpose: Every kind of step and mark in one program: a space write and a removal, a second space, &other, and a write into it, a fork whose matches judge every stored edge at once, a pruned branch and a collapse, recursion over a rest pattern, a closure, a case that tries its rows, and a state.
; Guarantees: both views show every kind test/tour-kinds.ts reads from the
;   drawing's own definitions, a parallel step and the hyperpose box excepted
;   [assumed 2026-10-06T14:38:59+11:00, not run since &other was added:
;   test/tour.test.ts], and each ! form below but the two that make &other and
;   write into it shows a kind the tour loses without it [measured
;   2026-10-01T00:27:10+10:00, before those two: ai-tmp/ai-tour-coverage.mjs].
;   Those two show a second space beside &self, its box named by the token
;   bound to it, by request rather than for a kind of their own.

; Coloured edges. A loop is an edge from a node to itself.
(edge a a red)
(edge b c red)
(edge d d blue)

; A list is a palindrome when its ends are equal and what lies between them is one.
(= (pal ()) True)
(= (pal ($x)) True)
(= (pal ($x (:seg $middle) $x)) (pal $middle))

; Draw the branches a search prunes, which a drawing otherwise leaves out.
!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))

; The new edge travels from the call into the space.
!(add-atom &self (edge e e blue))

; One branch per colour, each matching that colour's loops. Every stored edge
; is judged at once, numbered by the pattern judging it: taken, refused, or a
; near miss, where only $x being both b and c fails. Each taken copy lands in
; an alternative of its own, green's branch finds nothing and is pruned, and
; collapse gathers what is left.
!(collapse (let $c (superpose (red blue green)) (match &self (edge $x $x $c) $x)))

; The edge leaves the space.
!(remove-atom &self (edge b c red))

; A second space gets a box of its own, named &other by the token bound to
; it, and the edge &self let go is carried into it.
!(bind! &other (new-space))
!(add-atom &other (edge b c red))

; Each firing carries the run between the ends as one value, and the rule's
; box counts its firings.
!(pal (l e v e l))

; let fills $k inside the lambda, which captures it; the lambda then takes 5
; into its parameter and opens onto its body.
!(let $k 10 ((|-> ($x) (+ $x $k)) 5))

; case tries its key against each row: (none 0) refuses it, (some $x) takes it.
!(case (some 7) ((none 0) ((some $x) (+ $x 1))))

; A state gets a box of its own and its first value, is named by its token,
; then a new value replaces the old one, and a read copies it out.
!(bind! &counter (new-state 0))
!(change-state! &counter 5)
!(get-state &counter)
