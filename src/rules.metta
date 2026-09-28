;Purpose: the MeTTa definition of each form TSMeTTa runs natively that has
;  one, drawn firing where the walk reaches the form: let*, and every spelling
;  of map-atom, filter-atom and foldl-atom.
;
;Each form has a rule for the empty list and one that takes the list apart
;with a rest pattern, ($head (:seg $tail)), the head matched to the first item
;and $tail to the run of the rest. A rule body reads the run through $tail,
;which TSMeTTa gives the run's projection, the list of the rest, so every gap is
;in a head [source: tsmetta@0.0.1-alpha.2
;_runtime/engine/spaces/segment_matching.pl, metta_seq_head_match and the
;projection note above it; measured 2026-09-28T01:52:21+10:00:
;ai-tmp/wt-binding/ai-tmp/ai-rules/ai-seg-match.mjs, whose (mapx (1 2 3) ...)
;binds $tail to (2 3), and to () for a list of one].
;
;A rule is read as the walk fires it: the call matched against its head, its
;body instantiated with what the head bound, and the term that makes evaluated
;afresh, which is how MeTTa reads an equation, the result of a call evaluated
;again [source: hyperon-experimental 3f76dc460da6961f57f69f6c3e550c59c74ada83
;lib/src/metta/runner/stdlib/stdlib.metta, let*'s else branch returning
;$template to be evaluated]. TSMeTTa run on one of these as a function of its
;own compiles its body once instead, so a body that is a bare variable answers
;that variable's value unevaluated, (+ 1 2) for (+ 1 2), and a lambda over one
;closes over the value as data, (map-atom (0) $x (+ $x 1))'s rule answering
;((+ $_1 1)) where the native answers (1) [measured 2026-09-28T01:47:45+10:00
;and 2026-09-28T10:10:34+10:00: ai-tmp/wt-binding/ai-tmp/ai-rules/ai-seg-probe2.mjs
;and ai-equiv-one.mjs].
;
;Assumes: the engine these rules are asked of is TSMeTTa 0.0.1-alpha.2, whose
;  natives they describe, and they are added to MeTTaGrapher's own analysis
;  space as probes, never to a program's space, where they would never fire:
;  the translator takes each of these heads first [source: tsmetta@0.0.1-alpha.2
;  _runtime/engine/translator/special_forms.pl lines 953-968, and runtime.pl
;  lines 24-25 for let*].
;Guarantees: each rule, fired as the walk fires it under a head of its own,
;  answers what the native form answers, in order, over generated lists,
;  patterns and bodies, bodies with several answers and with none among them
;  [tested 2026-09-28T10:35:03+10:00: test/rules.test.ts "each defining rule
;  answers what the native form answers", 300 generated calls].
;Fails when: a form is not one these rules take apart, a let* item that is
;  not a (pattern value) pair among them; no rule fires, and the walk leaves
;  the form to the engine. foldl-atom's function spelling hands a seed that is
;  a call to its operator unevaluated, which refuses it, where the rule's let
;  evaluates the first application whole, a divergence reported in
;  ts-metta-issues.md [measured 2026-09-28T02:23:01+10:00:
;  ai-tmp/wt-binding/ai-tmp/ai-rules/ai-spellings.mjs, (foldl-atom (cdr-atom (1
;  2 3)) (seed) (|-> ($a $x) (+ $a $x))) answering (Error (+ (seed) 2) ...)
;  where the variable spelling answers 105].
;Decides: the rules are written as the engine's own clauses run, not as
;  hyperon's reference defines them through decons-atom, chain and return,
;  since a drawing of those steps shows the machinery rather than the form
;  [source: hyperon-experimental 3f76dc460da6961f57f69f6c3e550c59c74ada83
;  lib/src/metta/runner/stdlib/stdlib.metta, let* at lines 552-559 and
;  map-atom at 474-483].

;let* is a let per pair, the rest of the pairs left to the let* inside it:
;TSMeTTa rewrites (let* ((P V) R...) B) into (let P V (let* (R...) B)) before
;it evaluates anything [source: runtime.pl lines 24-25,
;letstar_to_rec_let([[Pat,Val]|Rest],Body,[let,Pat,Val,Out])]. With no pair
;left the body is what is evaluated.
(= (let* () $body) $body)
(= (let* (($p $v) (:seg $rest)) $body) (let $p $v (let* $rest $body)))

;The spellings with a variable and a body close over the body once and apply
;that closure to each item: maplist, include and foldl over
;collection_closure([ItemVar], Body) and, for foldl-atom,
;collection_closure([ItemVar, AccVar], Body), the item first [source:
;special_forms.pl lines 953-968]. The closure is the lambda it is compiled
;from, applied here where the native applies it. filter-atom keeps an item
;where the test CAN answer True: include/3 commits to the first way
;metta_condition_holds, call(Closure, Item, true), succeeds [source:
;runtime.pl line 1522], so a test answering False and then True keeps the item
;once and a test with no answer drops it, which (if $test ...) would not: it
;takes a branch per answer [measured 2026-09-28T02:28:16+10:00:
;ai-tmp/wt-binding/ai-tmp/ai-rules/ai-once.mjs and ai-if-cond.mjs,
;(filter-atom (1 2) $y (superpose (False True))) answering (1 2) once].
(= (map-atom () $x $body) ())
(= (map-atom ($head (:seg $tail)) $x $body)
   (cons-atom ((|-> ($x) $body) $head) (map-atom $tail $x $body)))
(= (filter-atom () $x $test) ())
(= (filter-atom ($head (:seg $tail)) $x $test)
   (if (is-member True (collapse ((|-> ($x) $test) $head)))
       (cons-atom $head (filter-atom $tail $x $test))
       (filter-atom $tail $x $test)))
(= (foldl-atom () $acc $a $x $body) $acc)
(= (foldl-atom ($head (:seg $tail)) $acc $a $x $body)
   (foldl-atom $tail ((|-> ($x $a) $body) $head $acc) $a $x $body))

;The spellings with a function apply it to each item, and foldl-atom's to the
;running value and the item, in that order; filter-atom keeps an item where
;the application can answer True, committing as the other spelling does
;[source: _runtime/engine/metta/control.pl lines 2180-2206, map_atom_,
;filter_atom_ and foldl_atom_, each reduce([Operator, ...]), filter_atom_'s
;inside (Cond -> Then ; Else)].
(= (map-atom () $f) ())
(= (map-atom ($head (:seg $tail)) $f)
   (cons-atom ($f $head) (map-atom $tail $f)))
(= (filter-atom () $f) ())
(= (filter-atom ($head (:seg $tail)) $f)
   (if (is-member True (collapse ($f $head)))
       (cons-atom $head (filter-atom $tail $f))
       (filter-atom $tail $f)))
(= (foldl-atom () $acc $f) $acc)
(= (foldl-atom ($head (:seg $tail)) $acc $f)
   (let $next ($f $acc $head) (foldl-atom $tail $next $f)))
