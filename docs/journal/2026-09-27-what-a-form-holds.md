# What a form holds

The graph lane was to draw an argument its form takes as written differently
from one evaluated before the form acts, and the walk already knows which is
which: `heldPositions` in `src/reduce-walk.ts` is where it will not descend
before stepping the form. The record already held a doubt about it
(`walk-holds-expression-args`): its mask held every parameter typed `Atom` or
`Expression`, the mask of an earlier reference semantics, where TSMeTTa holds
`Atom` alone. A drawing of that mask would have drawn the doubt.

## The engine as the oracle

Declaring `(: f (-> T Atom))` and `(= (f $x) (got $x))` and asking `!(f A)`
answers `(got A)` exactly when the engine passes `A` as written. Over eleven
types, the walk and the engine disagreed on five
(`ai-tmp/ai-shapes/held-oracle.mjs`): the walk held `Expression`, which the
engine evaluates, and evaluated `(Annotated Atom (MinLen 2))`, `(:Atom Number)`,
`(:Expression Number)` and a type declared `DontEvalType`, which the engine
holds. The engine's rule is `non_evaluated_parameter_type` (tsmetta
0.0.1-alpha.2, `_runtime/engine/translator/typing.pl` lines 903-915): `Atom`,
a refinement `(Annotated T ...)` of a held type, a two-item type-position
modifier `(:Atom T)` or `(:Expression T)` (`_runtime/engine/metta/terms.pl`
lines 415-422), and a type declared `DontEvalType`. `passedAsWritten` is that
rule, and `test/held-arguments.test.ts` asks the engine about fifteen types,
including the unregistered `(:Other Number)`, the three-item
`(:Atom Number Extra)` and a refinement of `Number`.

## A special form is its own translation

Applied to every head, the rule drew `(superpose ((dead) live))` reducing
`(dead)` to `(empty)` inside the list. TSMeTTa never does that: it translates
`superpose` into one branch per element (`special_forms.pl` line 405,
`build_superpose_branches` in `runtime.pl` lines 514-519), so the list is
never evaluated whole. The typing rule governs a call; a special form is
decided by its own `translate_special_dl` clause. Every special form declaring
an `Expression` parameter was read: `|->` and `sealed` keep theirs as data,
`superpose` and `hyperpose` branch over theirs, `case` and `switch` are
already the binders' (`binderPlaces`), and `map-atom`, `filter-atom` and
`foldl-atom` evaluate their list, and `foldl-atom` its seed, before acting
(`special_forms.pl` lines 953-968). So a special form reads `Expression` as
held, and the three collection forms are named in `COLLECTING` beside the
binders, with the clause each follows.

Which heads are special forms is the engine's own list, `(special-forms)`, as
`analysis.engineHeads` already reads it for the palette. Asked lazily, the
first time the walk met a typed head, it changed the walk: the question
imports `lib_reflect` into the analysis space, and asked part way through
`(choose)`'s walk it turned the three-step superpose into the five-step one
again, where asked before the walk it changed nothing, on the committed build
as on this one (`ai-tmp/ai-probe-choose-heads.mjs`). `reductionTrace`, which
every walk goes through, now asks on entry and `specialFormsOf` keeps the
answer per engine. The earlier journal on engine state the analysis leaves
behind (2026-09-03) is the same class of trap; the mechanism this time was
measured, not traced.

What moved: no recorded reduction, frame or program answer, since none of
them calls an `Expression`-typed builtin or folds a computed list. The
closure example gains the step `(foldl-atom (11 12 13) 0 $sum $x (+ $sum $x))`
between the `let`s handing over and the answer, and the docs GIF of it is
regenerated.

## Drawing it

Reported beside the outlines: "perhaps also the connections, they could have
different strokes to represent something". With the walk's mask the engine's
own, a line into an argument its form takes as written is dotted, and every
other line solid. TSMeTTa has no door for a special form's arguments
(`ts-metta-issues.md` entry 29), so what is dotted is exactly what the walk
leaves to the form: an `if`'s branches, a `let`'s pattern and body, `quote`'s
and `catch`'s argument, `get-type`'s and `get-metatype`'s.

Where it is read. `reductionTrace` reads each frame's `held` after the walk,
with the types the call ran under, by the walk's own `heldArguments`: every
argument of every call in focus, and of a rule's instance only its body's,
since the instance's head is the call it rewrites. Counted from the first head
in focus, as `redexes` are, it survives `framesInProgram` putting the call
into the program's field. A call waiting its turn would otherwise have turned
dotted the moment its turn came, a change nothing caused, so `programReduction`
adds each waiting call's, read before the call's effects for the frames it ran
in and after them for the frames it leaves, since an effect can declare a
type. A stored atom is evaluated nowhere and has none.

How it is drawn. A dot 1.4 long every 4.5 (`HELD_DOT`, `HELD_PERIOD`, since
2026-09-28 in `src/layout.ts`, where the block view reads them too), shorter
than the line is wide, so it reads as dots beside
the binding routes' 3-on-2.5 dashes. Each of a line's eight colour segments is
offset by where it starts, so the dots run on across the blend. Part way to
held the dashes lengthen and the gaps close, so a line a step changes eases
between dotted and solid on its child's clock rather than switching.

Verification: `test/held-edges.test.ts` holds every held line in both catalog
runs to exactly the frame's `held` by cell and path, every `if`'s branches and
`let`'s pattern and body to held and their other arguments to solid, a
waiting call to the same held arguments as in its turn, and a line a step
makes held to easing from solid to dotted without going back.
