;Purpose: ask one question about one rewrite, in MeTTa.
;
;This is the whole of what pettagrapher asks the engine about a step: DOES
;THIS EQUATION APPLY TO THIS CALL, and if it does, what do the head and the
;body look like with the values in place. Everything the drawing says about a
;binding -- which equation fired, what it bound, where each value sat, where
;the body puts it -- is read off this one answer.
;
;Assumes: `unify-mod` and its Atom declaration are imported from minimal_metta_lib, and the
;  space this is loaded into is pettagrapher's own rather than the program's.
;Guarantees: the call is matched AS WRITTEN and comes back as written, so a
;  value that is still a call is still a call in the answer; a candidate the
;  engine declines answers nothing at all.
;Decides: `unify-mod` rather than `unify`. The question is ONE-WAY matching --
;  the head is a pattern and the call is data -- and two-way unification
;  answers a different question, because it will bind the CALL's own variables
;  to force a match the engine would never have fired.

;The library's Atom declaration passes all four parameters as written.
;A second declaration is refused by TSMeTTa, so the library owns it.
;[source: tsmetta@0.0.1-alpha.1 _runtime/lib/minimal_metta_lib/lib.metta]

;One candidate, asked. `$index` is the caller's name for it, so the answer
;says which equation it came from rather than relying on the order the
;alternatives happen to come back in.
;
;The `quote` is not decoration. It is this engine's evaluation BARRIER, and
;without it the answer is evaluated on the way out: the picture of a step
;becomes its result, and `(h plus (g 3))` arrives as whatever `(g 3)` computes
;to.
;
;`Empty` is NO RESULT rather than a symbol, so an equation the matcher
;declines contributes nothing and the caller sees only the ones that fired.
(: pettagrapher-fired (-> Atom Atom Atom Atom %Undefined%))
(= (pettagrapher-fired $index $call $lhs $rhs)
   (unify-mod $call $lhs (quote (pettagrapher-step $index $lhs $rhs)) Empty))
