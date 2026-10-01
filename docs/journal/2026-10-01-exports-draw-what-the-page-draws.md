# Exports draw what the page draws

The user reported that what the workspace exports is not what the page shows.

## Why they differed

Every drawing of a run chose a camera. The workspace drew through the run's
own, `"run"`: one view fitted to everything every turn draws, which never
moves. Every export drew through `"turn"`: a camera that framed each call on
what that call drew, eased its zoom between calls at `animation
camera-release`, zoomed onto the call and its rule when a call was too wide to
read whole, and panned as little as keeping each turn in view allowed
(`fittedCameras`, `fittedViews` and the taut-string pan of `src/taut.ts`).
That covered Share's picture, GIF and video, the command line's `gif`,
`renderReductionGif` and the README's GIFs.

The two were chosen apart on purpose. A reader owns the workspace's camera,
panning and zooming a program and locking it to follow, and a camera that
moved at every turn moved everything under the reader, what a step left alone
included: collapse's drawing panned from 248 to -102 to 162 and zoomed from
1.51 to 2 between steps 29 and 35 while its space's edges stood still. A file
has no reader, so the turn's own camera framed what was happening. Measured
over the catalog, the two parted widely: at two-spaces' last drawing the
export's graph camera was 94.8% closer than the page's and 701 units away,
let-star's 59.4% and 295 units, and the block lane's 16 to 37%.

A GIF was also drawn smaller than the page draws the same program: every
animation shrank until all its frames together fit a hundred million pixels
(`MAX_TOTAL_PIXELS`, `withinPixelBudget`), so a 31-step `(fact 3)` came out
711 by 451. The budget's reason was memory, every frame decoded before the GIF
is assembled, which stopped being true when `src/raster.ts` began taking each
frame's raster from a generator and writing it before drawing the next.

## The change

One camera frames every drawing. `reductionGraphFrames` gives every frame of a
graph run `wholeCamera` as its viewport, `interpolate` draws through the
viewports it is given, and the block lane draws every turn through
`plan.whole`. Nothing takes a camera any more: `frameAt`, `drawingOf`,
`blockAt`, `blockSceneOf`, `blockDrawingAt` and the workspace's parts lost the
argument, and an export is the page's drawing at the page's size. A placed
run's frames carry their base run's camera, as they did, so dragging a space
still moves what is drawn and never the view onto it.

What only the per-turn camera used goes with it: `fittedCameras`,
`fittedViews`, `FOCUS_BELOW`, `segments` in `src/stage.ts`, `released` and
`CAMERA_RELEASE`, the taut-string solver and its tests, the hand-written
frame sets that exercised the camera's action framing, and the
`animation camera-release` setting, which is now refused as the other retired
settings are. The pixel budget goes too: `exportSize`, `sideBySideLayout` and
`scaledSize` take no frame count, the side-by-side layout still fits the
largest side, and Share's panel no longer warns that a GIF was drawn smaller
than asked. `scaledSize` moved into `src/workspace/export-options.ts`, where
`outputSize` sizes a picture or GIF by it, so the panel's plan and
`scaledAnimation` compute one size one way.

## What this gives up

An export of a large program no longer zooms onto the call that is running;
it shows the whole run as the page first shows it, and a reader who wants a
closer picture exports at a larger size, as the page's reader zooms. That is
the trade the user's report asks for: the file is the page.

## Verification

The fixtures and GIFs are regenerated through `npm run record` and
`npm run docs:gifs`. `test/export-views.test.ts` and `test/block-room.test.ts`
hold every export view to the page's size and drawing, `test/space-boxes.test.ts`
holds each lane's camera still across every drawing of every recorded run, and
`test/bag-camera.test.ts` keeps every badge a match draws inside the one camera.
