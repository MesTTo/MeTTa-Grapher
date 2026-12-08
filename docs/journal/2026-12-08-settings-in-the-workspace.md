# Settings in the workspace

The settings layer has always described itself in `docs/settings.md` and in the
equations a program writes into `&mettagrapher`. A reader of the workspace had
to match a setting's path by hand, or find the table, to know what a program
could say. The gear beside Help now opens the same set as a form.

## What the dialog edits

It edits the workspace's own policy, the `GrapherSettings` the canvas draws
with and records programs under. That is the layer the workspace owns. A
program's `(setting …)` equations are resolved over it when that program runs,
so a program still wins for its own evaluation bounds; the dialog says which
ones it set, and does not pretend to rewrite them. Nothing is written into a
program's source.

The alternative, a form that wrote equations back into the selected program,
was rejected because a setting may be computed, a line may govern only the
calls after it, and a reader who opens a settings sheet expects the sheet's
Apply to change the thing in front of them rather than their code.

## One list, three readers

`src/setting-catalog.ts` names every setting once: the path a program writes,
the field it sets, its group, a label, a terse description, the bounds, the
default, where it is read, and what changing it costs. The checks in
`src/settings.ts` and the motion ranges in `src/substitution.ts` still decide
what is accepted; the catalog borrows their maxima and ranges rather than
restating them, and `test/setting-catalog.test.ts` holds the paths to
`SETTING_PATHS` and puts each row's default and a changed value through
`grapherSettings`.

The three readers are the panel's controls, the sentence under each control,
and the effect Apply takes. A setting marked `run` is read while a run is laid
out, so changing it marks every program stale and queues it again; `paint` is
read on every drawing, so the cards are painted again in place; `later` is read
by a GIF, a player or a presentation made after the change, so the canvas does
nothing now.

## A recording that outlives its policy

Programs are recorded asynchronously, often while the dialog is opening.
`settingsRevision` is bumped when an Apply needs new runs, and a recording
checks it when its answer arrives. An answer made under the old policy is
dropped and the program queued again rather than allowed to replace a drawing
the canvas no longer asks for.

## What the panel remembers

Nothing beyond the workspace session. The settings belong to the workspace the
reader opened them in, as its camera and its programs do; a reload starts from
the defaults. Persisting them would need a decision about whether two
workspaces on the page share one policy, which this change does not make.
