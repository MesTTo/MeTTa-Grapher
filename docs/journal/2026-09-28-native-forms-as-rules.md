# Native forms drawn as their defining rules firing

Asked for: "Native forms should be rendered as their defining rules firing",
after "for let* it should show off like a rule, and showing let like how
factorial does it", "metta can express variadic rest patterns", and "stuff
like map atom, it should show the process of map".

TSMeTTa runs `let*` by rewriting it into nested `let`s at translation time,
and `map-atom`, `filter-atom` and `foldl-atom` as `maplist`, `include` and
`foldl` over a compiled closure, so the walk saw one step from the call to its
answer. Each now fires a rule the repository keeps, drawn the way factorial's
own equation is: the rule in a box beside the call, the call's parts routed in,
the rule materialized, its body in the call's place.

## The rules

`src/rules.metta` holds a rule for the empty list and one that takes the list
apart with a rest pattern for every spelling the engine has:

```metta
(= (let* () $body) $body)
(= (let* (($p $v) (:seg $rest)) $body) (let $p $v (let* $rest $body)))
(= (map-atom ($head (:seg $tail)) $x $body)
   (cons-atom ((|-> ($x) $body) $head) (map-atom $tail $x $body)))
(= (foldl-atom ($head (:seg $tail)) $acc $f)
   (let $next ($f $acc $head) (foldl-atom $tail $next $f)))
```

A body reads the run through `$tail`, which TSMeTTa gives the run's list, so
the only gap is in a head. `filter-atom` keeps an item where its test can
answer True, `(if (is-member True (collapse ...)) ...)`, since the native
commits to the first way the test holds and drops an item whose test answers
nothing; a plain `if` takes a branch per answer, and the property below
catches it.

A rule is read as the walk fires it: matched, its body instantiated, and the
term that makes evaluated afresh, which is how MeTTa reads an equation
(hyperon's `metta_call_return` evaluates a call's result again). TSMeTTa
compiles a function's body once, so the same rules run as its own functions
answer a bare-variable body unevaluated and close a lambda over a bound body as
data (`ts-metta-issues.md` entry 31); the test hands each body to `eval` as the
term it instantiates to.

## Asking the engine

`unify-mod`, which decides whether a program's equation applies, knows the
anonymous gap `...` and reads a named `(:seg $x)` as a two-item expression.
`let` and `unify` evaluate their operands, and `unify` over quoted operands
bound the call's own variables, evaluated its template past one quote and
ran one ask past a 2 GB stack. TSMeTTa's own equation-head matcher is
one-sided, parses a written gap and splices one written in a body, so each rule
`(= L R)` is added to the analysis space as
`(= (mettagrapher-rule L) (quote (mettagrapher-step i L R)))` under
`(-> Atom Atom)`, which passes the call as written. One ask answers every rule
a call fires, read back in the call's own variables: the matched head must be
the call up to their spelling, and each engine variable is renamed to the
call's at the same place. A program's own equation with a rest pattern gets a
probe the same way, added before any speculative scope opens; before this it
was drawn becoming `(wrap (b c) (:seg (b c)))`, a term the engine never makes.

What each spelling evaluates before it acts is a table, `EVALUATED_FIRST`,
measured against the engine: the list always, `foldl-atom`'s seed in the
variable spelling but not the function one (entry 30), and the function
spellings' function, every answer of it, before any item.

## Runs

A rest pattern binds a run of siblings, not a subterm: Mathematica's
`Sequence`, "a sequence of arguments to be spliced automatically into any
function", is the same object. `analysis.matchedSites` reads a head against
the call it matched and a body against what the engine made of it, a gap taking
the siblings between the children aligned from both ends, reported with its
run's length; two gaps in one expression leave the split undecided and nothing
below is read. A binding and a hole carry `run`, and a hole written after a gap
carries where it is written as well as where its value stands.

Both lanes draw a run as one value, the way a block editor drags a stack of
statements below the one picked up: its siblings travel together, outlined by
the pill round all of them, land in the gap and stand there as all of them.
The graph lane hides a hole with everything under it while the value is
prepared over it, which for a gap is the marker and its variable. A run of none
carries nothing, and the bind step fills its holes with `()`.

## Found on the way

- An `if` whose branches share a variable was answered in one jump, since a
  shared variable was read as one the form might bind. A part is now handed
  over as written where a fresh symbol applied to its variables comes back with
  each still free, Prolog's call-then-`var/1` asked of the engine: `match`
  binds its template's variable and `if` binds nothing.
- A rule whose body is one variable, `(= (foldl-atom () $acc $a $x $body)
  $acc)`, carried that value twice onto the call's place, as the rule's body
  and as the call's own copy. The body alone carries it now, as in factorial.
- The step budget cut `(stats-mean (1 2))` over `lib_statistics` at 300 frames
  of 389; it is 1000.
- Two test oracles were narrower than their own statements. The rigid-subtree
  oracle held a hole to its own node, which for a gap left its marker and
  variable counted as untouched; and the no-flicker test paired copies of one
  block nearest first, so a hole and the value waiting hidden 10 units beside
  it swapped partners once the camera panned more than 5 units a drawing. It
  pairs them by least total motion now, the assignment problem solved exactly.

## Held by

`test/rules.test.ts`: each rule answers what its native answers over 300
generated calls of every spelling, with bodies, tests and functions answering
once, several times and never, a mutant filter rule using a plain `if` failing
it; exactly one rule fires on each of 200 settled calls; `matchedSites` reads
400 generated patterns as the generator built them; each native form fires one
rule per item and one for the empty list and ends on the engine's answer; a
program's rest-pattern equation fires spliced; every position `EVALUATED_FIRST`
names is checked against the engine; and a run travels as its siblings in both
lanes.
