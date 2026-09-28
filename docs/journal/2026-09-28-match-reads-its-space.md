# A match reads its space

The serial refusals and shared landing described here are historical. The
[bag drawing](2026-09-28-bags-move-together.md) replaces them with one verdict
step and distinct forks before copies travel.

Asked for: "the match animation does structurla matching ... a copy of the
atom should be made, and then it should mvoe to the part of the match, where it
would do liek structural matching and like go on top of it ... with the
variable you know, reizing itself", and then: "first it structurally
subsitutes into parent, and then that y, whatever is in y, needs to show a
binding animation to the other y". Before this a `match` was one jump: join's
`(match &self (parent tom $x) (match &self (parent $x $y) $y))` went from the
query to `ann` in a step.

## What is drawn

For `(match &self (parent tom $x) ...)` over `(parent tom bob)` and
`(parent bob ann)`:

1. `(parent bob ann)` is tried: a copy of it goes out from where the atom is
   drawn in `&self` to the pattern and back. The pattern is lit.
2. A copy of `(parent tom bob)` is carried onto the pattern and laid over it.
   `parent` and `tom`, which the copy agrees with, stay drawn under it, and
   `$x` opens for the copy's `bob`, the hole growing to its size. The atom
   stays in the space.
3. The pattern stands bound: `(parent tom bob)`.
4. `bob` fills the template's `$x` from where it now stands in the pattern,
   as a lambda's argument fills its body once it is in its parameter.
5. The filled template takes the match's place, and the inner match does the
   same with `bob` asked about.

Only atoms whose shape could take the pattern are tried: an expression of as
many items with the same head, or a variable on either side, which is what a
space's index would try. An equation or a fact of another relation is never
drawn as tried, since the engine never looks at it.

Several atoms taken at once, as `(match &self (item $x) $x)` over thirty items
takes thirty, are carried onto the pattern on one step, each on its own beat,
and each lands in the alternative its answer is: the frame after draws one
head per answer, and a copy's record names its head there
(`ReductionFrame.fetched`, `RouteRecord.landingCell`).

## Where the prior art is

The Transparent Prolog Machine lines a goal up with each database head, marks
agreement and instantiation, and draws a failed head unification as a short
dead-end bar (Eisenstadt and Brayshaw, IJCAI 1987, section 2.1). ToonTalk hands
out a copy of what is taken from a notebook, and the notebook keeps it (JVLC
1996, p. 17). Hyperon's `MatchOp` queries the space, which keeps its atoms, and
instantiates the template once per binding (`MatchOp::execute_bindings`). The
OCaml stepper shows a match as its body with the pattern's variables replaced
(arXiv 1906.11422, figure 9). The ResearchGraph investigation
`match-animation` found no tool that draws the whole sequence, a copy leaving
the store, laid over the pattern, failing at a place or binding and filling
the template, so this puts together what each does.

## The engine decides

Which atoms the space holds, in its order, is `get-atoms`. Which of them the
pattern takes is `unify` with a bare marker symbol in each branch, and what
each binds is one `match` whose template is the pattern beside the template,
quoted, which answers each taken atom's bound pattern and filled template in
storage order, unevaluated. The walk zips them and gives up, leaving the match
to the engine's own step, if the counts differ. Host unification decides
nothing: it and TSMeTTa's matcher disagree in 470 of 4,508 differential cases.

`unify` could not give the bound pattern itself, because TSMeTTa evaluates the
branch it answers, quoted or not: `(unify (parent tom bob) (parent tom $x)
(quote ((parent tom $x) (match ...))) ...)` answered `((parent tom bob) ann)`,
the inner match run, and a bound `(= (f $a) $b)` came back `True`. Both
`unify` and `match` rename the variables they leave unbound, `$y` coming back
as `$_3`. The walk puts the program's names back by aligning each answer
against the pattern and template as written, place by place
(`spelledAsWritten`).

## Order

The walk draws the atoms the pattern refuses first and then the ones it takes.
That is not the order the engine tries them in. Each atom is tried against the
pattern as written, apart from the others, so no order among them is the
run's, and one order shared by every answer's walk keeps the walks in step,
since `combinePaths` advances them together.

## Holes open only where the landing differs

A landing used to hide the whole hole as the value was prepared over it. For a
copy laid over a pattern that hid `parent` and `tom` too, which is the
agreement the picture is about. Now a landing opens only the places where what
lands differs from what stands there, by the text the landing's drawing puts at
the same place under it (`openedBy` in `src/frames.ts`, the block lane's
`holdingHoles`). A variable's hole differs whole and opens whole, as before.

## The variable resizes as the copy arrives

The graph view reserves a slot's width for the value that lands in it, so a
landing moves nothing (`reservedWidths`). A reservation covered a run of
frames sharing the same node keys, and a match's pattern keeps its keys from
long before its turn, so the run reached back to the answer frame before the
call's turn: two spaces' waiting `(match &store (item $x) $x)` widened its
`$x` there, three frames before anything touched it. A run now also starts at
a frame whose step sets values out, a binding's or a match's copy. A slot
takes its value's size on the step the value sets out, as its hole opens,
which is the variable resizing itself as the copy comes.

## A match that takes nothing

A query is walked once for each answer, so a query with none had nothing to
walk: `!(match &self (parent tom $x) (found $x))` over facts about bob and liz
went from the query to "completed with no answers". Such a query is now
walked to where it fails (`failurePath`): step by step while it has one way
to go, and at a `match` that takes nothing, each atom it could take tried and
refused, after which the match is gone. The walk stops short, drawing no
failure, where it comes to a choice, since a walk is steered by its answer and
this one has none, and where the query fails anywhere but at such a match.

Where a refused atom clashes with the pattern is not marked, as the
Transparent Prolog Machine's dead-end bar marks a failed head.
