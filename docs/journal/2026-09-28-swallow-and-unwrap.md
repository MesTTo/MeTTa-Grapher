# Swallow and unwrap, and a case that tries its rows

Asked for: "so do that design, swallow and unwrap, and cases should have a
special animation". The design is the first of three in the lambda research
notes: a lambda consumes its argument through its parameter and then opens onto
its body, after Alligator Eggs' eating, Visual Lambda's cover and fade and
Material's container transform, using only marks the grapher already draws.

## One rule, two binders

Which binders swallow is read off where the value stands, not off the
binder's name. A binder's scope is the common prefix of the paths of its
pattern and its body: `[]` for a `let`, `[0]` for a lambda application,
`[2, i]` for a `case`'s row. A value standing outside that scope, and not at
its root, is taken in: a lambda's arguments beside it, and a `case`'s key
beside its rows. A `let`'s value stands inside its own form, and a `let` is
drawn as before.

Taking the value in is a step of the walk, not an overlay: the state after it
has the value in the pattern's place and gone from its own, and the step
records the move, so the value's node keeps its identity as it travels
(`swallowed` in `src/reduce-walk.ts`). The rows list and the row taken keep
theirs by root-only carries, since their content changes. The value then
binds, fills its variable's other occurrences at once from the pattern, and
the binder opens onto its body, whose absorption is what it was.

`((|-> ($x) (+ $x 1)) 5)` is drawn `((|-> (5) (+ $x 1)))`, `((|-> (5) (+ 5
1)))`, `(+ 5 1)`, 6. That the argument moves into the parameter changes one
display state from before, when the bound frame kept it after the lambda; the
engine holds neither.

## A case sieves its rows

TSMeTTa tries a `case`'s rows in order and commits to the first that matches
(`runtime.pl`, `Goal = (Decide -> Then ; Next)`), as HtDP steps `cond`, one
clause at a time with the false ones dropped. Each row before the one the
engine took is tried on a step of its own, the term standing still while a
copy of the key goes out to the row's pattern and back (`PathState.tried`),
and dropped on the next. Done as one step, the row faded out in the first 45%
of it, before the copy came back. An `Empty` row, the one the engine takes for
a key with no result, is never tried.

The copy is a route of its own phase, `probe`: out and back on one
hop-length, drawn as the key's own drawing, landing nowhere, so nothing is
shaped, lit or hidden where it turns (`probing`, `probeGroups`).

## What lights

A step names what it lights (`ReductionFrame.lit`): the whole application
while a lambda takes its arguments in, the row and the key while a `case`
tries one. The graph view's glow of the form being rewritten lit the
shallowest node a step changed, which on a swallow is only the parameter the
argument lands in, and said nothing of the pair. The block view strokes the
lit blocks with the yellow a binding's destination takes. A fill that crosses
into a lambda from outside it is a value the closure captures, and the lambda
glows while the value crosses, strongest halfway (`captureGlows`); a lambda's
own argument, taken in from beside it, captures nothing.

## A bug the design found

Written with a body of data, `((|-> ($a $b) (pair $a $b)) 1 2)`, the lambda
application was answered unreduced. The walk stops where its term is the
answer up to a closure it holds as its lambda, and `Closures.alignment` took
any atom standing where the lambda stood for its closure: `pair` in `(pair 1
2)`. A value now stands for a lambda only as the closure the engine makes from
that form, which the walk asks for first, or as TSMeTTa's `(partial Name
(Values))` of one that captured values, which no door of the engine reads
back.

## The catalog

The corpus stays eight programs. The closure example applies its closure where
the walk draws it, `(+ ($f 0) (foldl-atom ...))`, answering 46 where it
answered 36, and the sequential-bindings example's `case` tries `(none 0)`
before the row that takes `(some 7)`.
