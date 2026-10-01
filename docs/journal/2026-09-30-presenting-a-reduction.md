# Presenting a reduction

Asked for on 2026-09-30, after a CLI that writes GIFs: "what about like, to go
step by step, so that i can control like.. to go step by step.. not just like,
printing out an animation. like to be able to do it interactively", then "its
not for termianl graphics, its for like, website graphics" and "for like doing
a presentation".

## What it is made of

`mettagrapher present` writes one HTML page, a slide for each program. Nothing
in it is new machinery; it is four parts the package already had, composed.

The stepping is the workspace's own playhead. `beginStep` and `advanceStep` in
`src/workspace/model.ts` play one transition over the run's recorded drawings in
`Pace.morphMs` and hold on the settled state, a press during a step finishing
that step first ([stepping plays the transition](2026-09-29-stepping-plays-the-transition.md)).
A deck adds only what happens at a slide's edges: `pressed` in `src/present.ts`
says whether a press steps within the slide, moves to the next slide's opening
or the previous slide's last state, or does nothing at an end of the deck.

The drawing is the workspace's. Each lane is `drawingMarkupOf` or
`blockMarkupAt` through the run's own camera, painted by the workspace's keyed
`painter`, so a deck shows what a workspace card shows.

A run crosses from Node into the page as the workspace's worker sends one: the
codec in `src/workspace/codec.ts` carries the settings' curves and the engine's
atoms as a packet. `deckOf` reduces each program in an engine of its own, as
`renderReductionGif` does, so no program's space reaches the next, and learns
the engine's heads and reader tokens once, since they belong to the engine.

The page is the browser bundle, inline. `deckPage` writes the bundle
`tools/bundle-browser.mjs` checks, the faces as `data:` URLs and the deck as a
packet written with `safeJson`, whose escaping keeps a program's own
`</script>` inside its string. Exporting the deck from `src/browser.ts` put
`src/workspace/paint.ts` in that bundle, and the bundle refused it: the painter
separated parsed pieces with `<!--mg-piece-->` comments, and a `<!--` inside an
inlined script element puts the HTML parser in its escaped state. The separator
is now an `mg-piece` element, which both the page's parser and xmldom read as
an element.

## The keys

The keys are reveal.js's, since a presentation clicker is made to send them:
next on N, PageDown, Right and Space, back on P, PageUp, Left and Shift+Space,
Home and End for the first and last slide, B, V, period and slash to black the
screen, the slash being a Logitech presenter's black-screen button, F for full
screen and ? for the list
([keyboard.js](https://github.com/hakimel/reveal.js/blob/f8c9ec3bb3b288e061b166fba5e4975920dd5cd4/js/controllers/keyboard.js#L264-L380)).
A deck adds 1, 2 and 3 for the graph lane, the block lane and both, and Shift
with Left or Right for the slide's opening and last state. The address keeps
the place as `#slide/step`, so a reload opens on it.

## Side by side

Both lanes share the page's height rather than its width. A run's drawing keeps
one size through the run, so each lane's column is as wide as its drawing is
for that height. Equal columns drew the wider graph lane smaller than the
blocks. The exports lay the two lanes out differently (`sideBySideLayout` in
`src/workspace/run.ts`), because a GIF has a fixed pixel budget and a page has
whatever window it is opened in.

## What was checked

`test/present.test.ts` walks generated decks forwards through every settled
state of every slide and back, reads a deck back from its packet and compares
its drawings with the ones the package makes directly, in both lanes, and
holds the page to three script elements and no outside reference when a
program and a title write `</script>` and `<!--`. `test/cli.test.ts` runs the
command. `npm run present:check` opens a deck in Chrome over `file://` and
presses through it: each press plays one step and holds on the next, back
plays it in reverse, a slide's end hands on and back returns, the ends hold,
the view keys lay out one lane or two, the black screen and the key list open
and close, a reload keeps the place, a click steps, and nothing throws.
