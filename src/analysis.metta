;Purpose: ask one question about one rewrite, in MeTTa.
;
;This is the whole of what MeTTaGrapher asks the engine about a step: DOES
;THIS EQUATION APPLY TO THIS CALL, and if it does, what do the head and the
;body look like with the values in place. Everything the drawing says about a
;binding -- which equation fired, what it bound, where each value sat, where
;the body puts it -- is read off this one answer.
;
;Assumes: `unify-mod` and its Atom declaration are imported from minimal_metta_lib, and the
;  space this is loaded into is MeTTaGrapher's own rather than the program's
;  [source 2026-09-27T12:07:34+10:00: src/analysis.ts `register`, which imports
;  MATCHER_LIBRARY into ANALYSIS_SPACE and adds these forms there].
;Guarantees: the call is matched AS WRITTEN and comes back as written, so a
;  value that is still a call is still a call in the answer; a candidate the
;  engine declines answers nothing at all [tested 2026-09-27T12:10:05+10:00:
;  test/analysis.test.ts "which equations apply, and what they bound" and "an
;  equation the engine declines produces no rewrite at all"].
;Decides: `unify-mod` rather than `unify`, with the head as the pattern and
;  the call as the data. It is not one-way matching: it binds a variable in the
;  call where the head holds an atom, and refuses one where the head holds an
;  expression, which `unify` would bind; `src/analysis.ts` gives the cases and
;  the evidence [source 2026-09-27T12:07:34+10:00: src/analysis.ts, the
;  comment above `MATCHER`].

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
(: mettagrapher-fired (-> Atom Atom Atom Atom %Undefined%))
(= (mettagrapher-fired $index $call $lhs $rhs)
   (unify-mod $call $lhs (quote (mettagrapher-step $index $lhs $rhs)) Empty))
