# A plane that holds still while it loads

Asked for: "when it first gets loaded in, it for some reason the camera goes
crazy before then stabliing", "it was before i played any animation, it was
ike when the graphs started loading in", "im not sure why this erratic
behaviour is happening now hwen it didnt used ot happen"; "when i click on a
side panel, on one of the code, the camera shouold pan to the graph"; and "the
example that you are showing, just make it so that they dont overlap each
other, dont actually make it a code or whatever.. just for the examples to be
displayed".

## What it was doing

Recorded frame by frame in Chrome (`ai-tmp/wt-no-python/ai-tmp/ai-camera/`),
the first load at 1280 by 900 snaps the camera once, 76 px. At 1920 by 1080 the
camera jumps 2,094 px and at 2560 by 1440 2,921 px, with a card moving 100 px or
more in 33 to 62 frames, because a larger window shows more examples and each
one that finishes running rearranges the plane.

Two mechanisms compound. `organise` runs after every arrival until the reader
touches the plane, and packs tallest first, so a program learning its height
takes a new place in the order and moves the programs after it, the selected
one among them. `fit` then set the camera to where the selected card was
GOING, while the card is drawn on a spring from where it had been, so on
screen the card jumped away by the whole of the rearrangement and sprang back.

It was new. The same recording scored on each commit since e98226b, the first
on TSMeTTa 0.0.1-alpha.2:

| commit | largest camera jump | frames with a card moving 100 px |
|---|---|---|
| e98226b, 55deed9, 348eda5, cd66353, 7c12bcf | 174 px | 5 to 12 |
| f26dd3d, 969de11 | 2,898 and 2,921 px | 62 |
| 9d487ef, the review build, recorded for 8 s | 2,921 px | 33 |

f26dd3d draws the native forms as their defining rules firing, and the rule
boxes made the `let*` example, 1052 by 526, taller than the factorial it opens
on, 864 by 432, so the tallest-first shelf moved `let*` ahead of the factorial
by 1,100 units the moment it learnt its size. The mechanism was older; the new
sizes exposed it on every load.

## Rooms reserved before the run

A program's room is unknown until it runs, and running is lazy, so any
arrangement built from the rooms known so far is rebuilt as they arrive. The
web meets the same thing as layout shift, content arriving late and pushing
what is on screen, and the standard answer is to reserve the space before the
content arrives, as width and height attributes do for an image.

An example's room is a function of its source and the lane it is drawn in
alone: `start` is always called without settings, so every workspace uses
DEFAULT_GRAPHER_SETTINGS, and a program's own settings are in its source.
`tools/record-boxes.mjs` runs each example through the worker's own `reduce`
and the page's `restoreRun` and `drawingSize`, and writes both lanes' rooms to
`examples/boxes.json` under the digest of the source they came from;
`tools/bundle-sources.mjs` attaches them to the catalog only while the digest
still matches, and `npm run record` does both. Before an example has run,
`boxOf` answers its reserved room, so the first arrangement is the final one
and a card never drawn is placed where it will stay, not sprung there.

The worker runs a page's programs in one engine in whatever order the page
asks, so a reservation holds only if a program's room does not depend on what
ran before it. It does not, for the examples, alone or in either order; a
program that registers reader tokens would break that, since a
`register-token!` outlives its run (reader-class-leak in the record), and no
example registers one.

## The camera frames the card where it is drawn

Until the reader takes the camera, it is set every frame from where the
selected card is drawn, not from where it is going, so a card that slides
carries the camera with it and does not move on screen. CSS scroll anchoring
keeps the node a reader is looking at still in the same way. Anything that
changes what is framed eases into it over the morph duration: a new selection,
a program changing size, the guide letting go. The guide's own move holds its
view until the guide releases it.

A completed press, drag or pan on the canvas takes the camera, and so do the
wheel, the zoom buttons, laying the programs out, framing them all, moving a
space from its keys, and following a program. A cancelled press does not,
because every gesture here puts things back when cancelled, and a motion under
way waits while a press is held so a cancelled press finds it where it was. A
click takes it because the node editor opens over the node under the pointer,
and a plane still framing itself would move under the editor.

## A press on a row brings its graph into view

While the plane frames itself, selecting a program eases the camera onto it.
Once the reader has the camera, a press on a row moves the camera the least
that shows the whole graph at the reader's zoom, zooming out only when the
graph cannot fit; the side panel scrolls its row into view the same way
(`scrollIntoView`'s "nearest"), and Keren's camera window moves only as far as
the target crosses the view's edge ("Scroll Back", GDC 2015). A graph already
on screen whole does not move, so pressing the code of the graph being read
leaves it where it is.

## Weighed and not taken

- A spring on the camera following the automatic view: two springs in series
  let the card drift by their difference.
- Packing in reading order into fixed columns: later programs still glide
  every time an earlier one learns its size, crossing one another.
- Placing a program only once its size is known: an unplaced program has no
  place to be seen from, and the plane runs programs by what is on screen.
- Computing the rooms in the bundler: the Node build would carry none while the
  page did, and no test would see them.

## Found on the way

- A motion onto a program the reader then removed asked for a card that no
  longer existed, threw inside the animation loop and left it believing it
  was running, so nothing on the plane moved again. A motion now ends when
  what it was going to is gone.
- A cancelled space drag took the camera, since moving a space did; only a
  completed gesture does now.
- `waitForFunction` in Playwright treats a returned promise as an answer
  without awaiting it, so the presentation check's wait for the camera to
  rest now asks through `evaluate`, which does.

## Held by

`test/example-boxes.test.ts`: every example's recorded rooms are what its run
takes in each lane, failing and naming the example when one width is off by
one; no example's room depends on what the engine ran before it; and a
reserved room belongs only to its exact source, over 500 generated edits.
`tools/workspace-load.mjs`, run by `node tools/workspace-page.mjs --check`:
loaded at 2560 by 1440, the camera never moves from the first run to the last
and no card moves once on screen, no two cards overlap in any frame, every
example drawn fills exactly its reserved room, a row press eases onto a
program over several frames, and with the reader's camera a row press pans
the least at the same zoom and none for a graph already on screen. Run
against 9d487ef's build the same check fails, the camera moving 2,590 px at
1.3 s of the load.
