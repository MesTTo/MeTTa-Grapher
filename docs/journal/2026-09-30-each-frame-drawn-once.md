# Each playback frame is drawn once

A playing program should fit a frame in 16.7 ms. Measured in Chrome at 1600 by
1000 over 120 frames of playback, it did not: Generate, prune and collect took
20 to 28 ms a frame in the block lane and 21 to 23 ms in the graph lane,
factorial 17 to 19 ms. Script was 7 to 18 ms of each frame; style
recalculation and layout together 1.5 to 3 ms.

Chrome's profile of the block lane showed the frame's sample computed three
times. `paintProgram` draws the drawing, then `spaceHandles` asked
`sceneOf(card)` for the scene the handles sit in, and then asked
`blockSceneOf(..., "run")` again for the regions the lane drew. Each call ran
the whole interpolation of the sample, `blockInkAt`, again: 267 ms of scene
against 536 ms of drawing over the 120 frames. The graph lane did the same
through `frameAt`. The card placement loop also wrote every card's
`transform` every frame whether it had moved or not, 178 ms of the same
profile.

The three computations are one pure function of one set of arguments, so the
second and third are now reads. `blockInkAt` and `blockSceneAt` in
`src/animation.ts` keep the last sample each plan was asked for, its ink and
its scene under each camera; `frameAtSample` in `src/workspace/run.ts` keeps
the last frame each run was drawn at, under each camera, for one settings
object. A plan and a run are never edited once made and a sample is its turn
and amount, so those are the whole key. One entry per plan is enough, since a
frame asks for one sample and each playing program has its own plan.
`spaceHandles` reads its lane's scene once and adds the empty home to a copy,
and a card's `transform` is written only when it changes.

`test/frame-once.test.ts` asks one run any generated sequence of drawings,
cameras and lanes and compares every answer with an identical run that is
made to compute each answer afresh; a repeated question returns the same
object. Every drawing of nine catalog programs and 400 of subset-sum digest
identically to the build before the change (`tools/drawing-time.mjs`).

Three interleaved rounds in Chrome, each program playing 120 frames in each
lane, the median per frame before and after:

| Program, lane | Script before | Script after | Task before | Task after |
|---|---:|---:|---:|---:|
| Factorial, blocks | 6.13 ms | 4.52 ms | 9.87 ms | 8.44 ms |
| Factorial, graph | 7.86 ms | 6.05 ms | 13.02 ms | 11.24 ms |
| Generate, prune and collect, blocks | 9.11 ms | 6.66 ms | 14.06 ms | 11.77 ms |
| Generate, prune and collect, graph | 8.09 ms | 6.19 ms | 13.14 ms | 11.46 ms |

Script falls by 23 to 27 percent in every case. Task is all the renderer's
work in the frame, script, style, layout, parsing and paint. The frames were
already held to the display's 60 Hz, so the wall time per frame stays about
17 ms; what the change buys is headroom under that interval, which a slower
machine or a larger program spends.

The row of a playing program was rewritten the same way. `paintWhere` set its
position label, its closed-row peek line and its scrubber's range and value
every frame, although in the step grain a position lasts a whole step: 54 ms
of self time over 120 frames of Generate, prune and collect once the drawing
itself was cheaper. Each is now written only when it differs from what the row
shows.
