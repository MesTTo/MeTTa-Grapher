# The playback loop is obeyed

The Settings dialog exposed `playback loop`, but changing it did nothing in the
workspace: it was read only by `playerPayload`, where a player page starts, and
the canvas's own playback never asked it. `advancePlayback` wrapped every run
onto its opening drawing unconditionally, so both values of the setting looked
identical.

## What the clock does now

`advancePlayback` takes `loop`. With it on, the clock still reduces elapsed time
modulo the run's total and wraps as before. With it off, it stops at the end of
the last drawing's hold and answers `ended`, and the workspace's loop clears
that program's `playing` flag. Nothing else in the transport changes: Play at
the final drawing still starts the program again from the beginning, and one
step still seeks exactly where it did.

The setting is marked `live` in the catalog: the canvas reads it as it plays, so
Apply needs no repaint and no new recording, and a program already running
obeys the new value on its next frame.

Its default is still `False`, as it is for a player page. A fresh workspace
therefore stops on the last drawing; setting Loop to True makes continuous
playback wrap, which is now the same answer the setting always claimed to give.
