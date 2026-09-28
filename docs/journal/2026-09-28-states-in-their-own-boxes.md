# States in their own boxes, and tokens read as MeTTa reads them

The [recorded-run architecture](2026-09-29-one-recorded-run.md) supersedes the
snapshot walk and token-based handle reconciliation described here. It closes
the stored-state identity gap below by recording the program's own allocation.

Asked for: "and also states, they should have a special animation". A state
was drawn only as its handle, `&state-#0`, in a space name's outline wherever
a term held it, and a hover said what it held. Nothing on screen was the
state itself.

## What is drawn

For the recorded program

```metta
!(bind! &counter (new-state 0))
!(change-state! &counter 5)
!(get-state &counter)
```

1. `(new-state 0)` makes the state. A box of its own appears, solid and
   orange, and `0` is carried out of the form into it. The form becomes the
   state's handle, `(bind! &counter &state-#1)`, and the box is labelled
   `&state-#1`.
2. `bind!` answers `True`, and from that step the state is named by the
   token: the box reads `&counter`, and so do the calls after it.
3. `(change-state! &counter 5)` carries `5` out of the form into the box over
   the `0` there, which it replaces.
4. `(get-state &counter)` lights the `5` in the box, a copy goes out along a
   route onto where the read stood, and the box keeps its value.

A state made and used inside one form, as the runtime example's
`(let $cell (new-state 1) ...)` does, is drawn the same way, named by its
handle throughout.

## Where the prior art is

The ResearchGraph investigation `state-animation` read Jsvee, Aalto
University's expression-level program animator (Aalto-LeTech/jsvee, master,
`actions.js` and `ui_utils.js`). It draws a variable read by moving a clone
of the value into the evaluation while the variable keeps it
(`addValueFromVariable`, `animateMove` with `moveOriginal=false`), and an
assignment by carrying the incoming token over the old value's place and then
removing the old value (`assign`). It shows allocating an instance and
producing a reference to it as two operations (`createInstance`, then
`addReference`). UUhistle never lets a variable hold two values at once, and
Scratch's variable monitor draws a name beside a value. The drawing above
uses those four points. No source found in the investigation animates the
overwritten value leaving, so the old value is replaced where it stands.

A state is a store, as a space is, and a read is a copy out of a store, as a
match's is: the read uses the match's copy (`ReductionFrame.fetched`) onto the
form itself, with no template to fill.

## The engine decides which steps touch a state

The walk reads a step's role off the engine: `get-type` of the head says where
the state and the value are, `(-> $t (StateMonad $t))` making one,
`(-> (StateMonad $t) $t Bool)` writing, `(-> (StateMonad $t) $t)` reading and
`(-> Symbol %Undefined% Bool)` naming. The engine's own plan of the form's
effects (`Space.effectPlan`) says the head is an operation the engine performs,
a read `readOnlyLookup` and the rest `writesState`. A function a program
defines, typed like `get-state` and calling it, lists only `get-state` in its
plan, so its equations are drawn and the `get-state` they reach is the read
(`stateRole` in `src/reduce-walk.ts`). No name decides any of it.

What a state holds at a frame is the last value written into it, folded over
the frames (`withNames` in `src/program.ts`). A call's walk leaves nothing
behind in the engine, so the engine cannot be asked what a state held part
way through.

## Reading a program as MeTTa reads it

Drawing the counter program showed it was never read as MeTTa reads it.
`bind!` registers a token the reader replaces "during the parsing of the rest
of the program" (TSMeTTa's `control.pl`, `'bind!'`, citing the MeTTa
standard library reference). The grapher read the whole source before any of
it ran, so every later `&counter` stayed a symbol. `(get-state &counter)` was
then refused, and `(change-state! &counter 5)` quietly made a second state
named `&counter`, which is why the program seemed to work.
`(bind! &store (new-space))` then `(add-atom &store ...)` worked the same way,
by a second space made by name. `(+ &six 1)` after `(bind! &six 6)` answered
an error.

Only TSMeTTa's loader substitutes bound tokens; `engine.forms`, the `parse`
builtin and `sread` do not. So each form is read through the loader, quoted
so nothing in it runs, once the forms before it have run (`readSources`).
After a form whose effect plan can write has run, the forms after it are read
again, since only such a form can have bound a token. A loader run costs about
0.4 ms and 0.2 ms more per form it reads. A token is retired with the space
of the program that bound it, so it reaches no program after it.

A call's walk runs in a snapshot of the engine that still numbers the states
and spaces it makes on from the engine's count, so the state a walk makes is
`&state-#0` where the call's own run makes `&state-#1`. Read back through the
token after the run, the run's handle is the one every frame is drawn with
(`sameAs`).

## Named as the program names it

A token names nothing until its `bind!` has run, so a state or a space the
engine made is drawn in the terms by its handle up to that step and by the
token after it. Names come from each walk's `bind!` step and, for a form that
ran without being animated, from comparing each form as written with how the
loader now reads it: wherever a written symbol reads as a state or a space,
that symbol names it.

A state's box appears with the state, beside the handle its making step
shows, so it is labelled by the handle until the `bind!` and by the token
after, in both lanes (`stateLabels`). A space's box stands from the first
frame a call waiting on it is drawn in, and those calls spell the space by
its token, so a space, its atoms and each copy read out of it are named by the
token throughout. The handle stays the key of a state's cell and box.

## Which box a call stands in

A call stands in the box of the space it addresses when its turn comes, read
with the tokens the forms before it bound (`callSpace` over the form as read
at its turn), on every frame of the run. A call waiting its turn is drawn in
the space it will address, and a call never changes boxes. Two-spaces' calls
on `&store` stand in its box from the first frame, as they did when the box
was found by spelling, and a call on a state stands in the space it runs in,
where it stood in a box of its own named for the state's token. Boxing each
call by what its term held at each frame instead moved two-spaces' five calls
from `&self` into `&store`'s box at the `bind!` step, which broke the
untouched-forms and containment tests and left the workspace no `&store` box
to drop a call on before the `bind!` had run.

## Known gap

A state made inside a call and stored in a space, with no token, is drawn by
the walk's handle in that call's frames and by the run's in the field
afterwards, since nothing ties the two handles together.

## Verification

`test/state-walk.test.ts` checks 24 generated programs of one to three
states, each made and bound to a token and then written and read, against a
model of what each state holds and against the engine's own answers: each
query's closing frame, each write's carry and each read's copy, in both lanes.
It also checks a state passed through `let`, a function a program defines
that reads a state, and the box's name in both lanes. `test/program.test.ts`
checks that a form is read with the tokens bound before it, that a token
reaches no later program, and that a space the engine made is named by its
token from its binding, animated or not.
