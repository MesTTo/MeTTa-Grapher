# A workspace you can work in
Goal: a plane holding many programs at once, each of which can be played,
pointed at and changed while it runs.
Constraint: the graph lane's drawing is a string built per frame and handed to
`innerHTML`; nothing about that may be given up to make the plane responsive,
because the same string is what the GIF and the hosted player are written from.

## 2026-09-06

Reported: "when i drag a graph and then press play then it snaps back to
normal smoothly", and "im playing a lot of the animations, dragging has stopped
working properly, i can barely drag, i only move a tiny bit".

Tried: timing the animation loop through `requestAnimationFrame` in a headless
browser -> 1017 ms a frame, p50 = p90 = worst, with seven programs playing.
Rejected as a measurement: a headless page with no compositor hands rAF out
once a second whatever the page is doing, and a spin loop measured the same
1 fps with the workspace idle. Nothing about the workspace was in that number.

Decided: give the workspace a clock of its own. `App.step(ms)` runs one turn of
the loop with the elapsed time supplied, and `App.costs` counts the three phases
a turn can spend time in. Six hundred turns back to back, all twelve programs
playing:

    msPerTurn 3.87   built 0.197 ms each   painted 0.378 ms each   258 fps of headroom

and with seven, 2.05 ms a turn. The cost is linear in the programs playing and
the plane is nowhere near the frame budget. The reported slowness was not the
workspace.

Tried: dragging a node with the drawing paused, driven through `step` -> the
node tracks the pointer exactly, 140 by 100 asked and 140 by 100 got, through
every sample of the gesture. Dragging the card the same way keeps its position
through release and through playback. Neither reproduced the report.

Found: `editable` refused while a program was playing, so a press on a node of a
running program fell through to dragging the whole card. That is the report:
the hand was on a node and the thing that moved was everything.

Decided: `editable` is now a run and step grain, nothing else. A press on a node
stops the film, because a drawing has to hold still to be pulled about, and
pressing play carries on from where it was.

That needs the hit test to work on a drawing in flight, which it could not: it
read `run.frames[step]`, the settled state the drawing is heading FOR, so it
aimed at where each node will be when the step finishes. `Drawn` now carries
both -- `shown`, the interpolated frame actually on screen, and `run[step]`,
which is the only thing that knows a node's path inside its term. Position from
the first, identity from the second. `meshOf` takes the drawn positions too, or
letting go of a node grabbed mid-step moved it by however far the step still had
to travel.

Reported: a dozen programs open in a column a dozen tall. `free` placed each new
program below the lowest, and `organise` filled rows to
`max(canvasWidth / scale, 1200)` -- 1200 units, which fits one drawing of the
default width. Framing all twelve drew each at 0.125 of its size.

Tried: choosing the columns in closed form. `n` boxes of `w` by `h` in `c`
columns make a block `c*w` by `ceil(n/c)*h`, and dropping the ceiling gives
`c = sqrt(A*n*h/w)`. Rejected: the ceiling is most of the answer at small
counts. Five boxes at aspect 0.874 gives `c = 1.48`, rounds to one column, and
one column of five misses the canvas's shape by 0.78 in log aspect where two
columns of three miss by 0.42.

Decided: try every `c` from one to `n` and keep the nearest in log aspect. `n`
is a dozen and the loop is free. A property test over 300 random counts and
aspects asserts no other column count is nearer. Twelve programs now open three
across at 0.205 rather than 0.125.

Found while fixing it: `organise` ran before the runs it packs had arrived.
`add` starts an asynchronous `ensureRun` and returns, so a batch added at boot
was packed from 720 by 360 placeholders. The plane now re-organises as each run
lands, for as long as the reader has not moved anything -- the same condition
`fit` already used.

Reported: "why even show the bar at all? just let me type in this. and then as i
type it naturally changes its shape". The editor was an `<input>` positioned at
a PAGE coordinate inside a canvas that begins after the program list, so it
opened about a sidebar's width to the right of the node it belonged to.

Decided: the editor IS the node. `onScreen` is written as the exact inverse of
the hit test -- same letterbox, same camera, other direction -- so what is typed
into is what was pointed at, and the outline is `sampleShape`, the function the
drawing itself samples. Every keystroke resamples it, so a `+` typed over a
number turns from a pill into a diamond while the reader watches.

Tried: `roleOf` for what the typed text is -> `42` came out the grey of a plain
symbol beside a blue `3`. `roleOf` reads the engine's own reader classes and a
browser has none to read: `readerTokens` answers nothing without a kernel
checkout on disk. Decided: parse the token with the engine and ask `atomRole`,
which is the same question the commit is about to ask and the same answer the
drawing uses.

## 2026-09-06, the equation drawn twice

The birth and pulse described in this section were replaced on 2026-09-29 by
[a lifted rule copy and a fixed-size source light](2026-09-29-a-rule-copy-lifts-off.md),
following the user's rule-firing request.
The 22:08 ruling holds that light halfway to active until the copy arrives,
then releases it, replacing the earlier full-strength flash.

Reported, on `fact` at rule 4: "why even have this rule thing show up at all",
then "it still keeps the rule thing, but it just pulses, AND it doesn't spawn a
new one, but rather the one from the background should move and be it".

The equation `(= (fact $a) ...)` is an atom of the program and is drawn in the
box of the space it lives in. When it fires, a second copy of it appears in the
green rule box beside the call. Two pictures of one thing, and the reader has to
align them by eye to see that they are the same.

Tried: recording the stored equation on the match, as `Match.equation`, so the
instance could name the atom it came from. Rejected: the frame already says it.
The instance's own atom IS the stored atom while the instance is unbound, so
`instancesOf` reads the pair off the frontier by atom identity, and stops
answering the moment the variables are filled -- which is exactly the window
where the instance is arriving and a birth has somewhere to come from. That
dropped a field from two data models, a JSON record, four test loaders and the
nested-state prefixing the field would have needed.

Rejected: giving the instance the equation's node keys, so the two would be one
node moving. Both are on screen at the same time and a frame cannot hold one
node twice, which is the rule the Web's view transitions enforce by name. The
relation is a BIRTH, not an identity: `emerges` opens the instance from a point
at the equation and carries it to its own place, which is what a shared element
transition does when the element it came from stays where it is. It also holds
when two calls match the same equation at once, where a shared identity cannot.

Decided: `grownFromEquations` runs after `rekey`, on final keys, pairing the
instance's nodes to the equation's by their path inside the term -- the two are
the same term, so the paths correspond exactly. On `!(fact 3)` all fourteen
nodes of `h1~m0` grow out of the fourteen of `s1:(= (fact $a) ...)`, four times,
once per level of the recursion.

The pulse is `sin(pi * amount)` on the equation's own nodes, twelve per cent of
swell at the peak and nothing at either end, so a settled drawing is exactly
what it was and the firing is something that happens rather than a state the
equation is left in.

### What the missing field was hiding

`redexes` was added to the model on 2026-09-06 and never added to the capture
record, so `graph-frames-cases.json` rebuilt frames with none. The generator
says so and nobody was reading it: `3 of 10 records rebuild the frames the run
produced`, against `10 of 10` before. Both languages were being handed nothing,
so the pairing it drives was never compared.

With the record carrying it, one disagreement fell out at once. On
`!(match &self (the-answer $v) $v)` the Python answered `redexes ((0, ()),)` and
the TypeScript `()`. Traced with a spy on `combinePaths`: the Python walked the
call and found the rewrite, the TypeScript did not walk it at all.

metta-node's derivation hands back a proof for that call whose only child is a
`fact`, with no step for the call itself. `proofPath` found no root, returned the
query and the answer with nothing between them, and that counted as the answer
being represented -- so `enginePath` never ran. PyPeTTa's derivation hands back
no proof at all for the same call, so it fell through to the walk.

Decided: a proof with no step for its own call explains nothing, and answering
that pair is worse than not answering. `proofPath` answers null there, in both
languages, and the walk is given the answer instead. The two now agree.

Also found: the hosted player in `anim.py` never got the shallowest-arrival rule
that `frames.ts` and `frames.py` got on 2026-09-06, so a departing node was
absorbed into whichever arrival the map happened to end with. Four renderers,
two of them fixed.

## 2026-09-06, selection is not computation

`1ecf20d` fixed frames 297 to 304 -- `(* 1 1)` becoming `1` no longer lets the
answer take one operand's identity and slide up -- and broke
`test_a_discarded_redex_splits_from_what_replaced_it`, which had guarded the
opposite case since 2026-09-02: `(if True X 1)` becoming `X`, where `X` keeps
its identity and moves to where the form stood.

The gate did not catch it. Everything the gate compares is one language against
the other, and the change was made identically in both, so all 23 lines stayed
green for a whole commit while a stated behaviour was red in `tests/`. The
Python suite is in the gate now.

The two cases are the same shape to anything that looks at them. Both rewrite a
form at a path; both produce something spelled like one of its children;
`(* 1 1)` -> `1` even matches TWO children, and `(* 2 1)` -> `2` matches one, so
neither text, structure nor arity separates them.

Tried: keying on the head -- a control form selects, a grounded call computes.
Rejected: `car`, `match` and an equation `(= (id $x) $x)` all select too, and
the drawing would be classifying heads it has no business classifying.

Tried: subtree equality, so a promotion is a child that survives entire.
Rejected for the same reason: `1` and `1` are equal subtrees.

Decided: the walk already knows, and was throwing it away. `visualSuccessors`
builds the successor for `if` and `superpose` out of one of the form's own
items; it says so in the label it writes, "select the active branch". That fact
is now `Successor.promoted`, prefixed by `inside` like every other path, carried
onto the path state and out as the third part of a redex: where what replaced
the form STOOD in it, or null when the answer is new. `markRewrites` spares that
subtree.

Measured on `!(fact 3)`: step 6 `promoted=[2]`, departing `if True 1`; step 27
`promoted=[2,2,2,3]`, departing `if False × 0 fact − 0 1`; step 28
`promoted=null`, departing `× 1 1`. Both requirements hold at once, decided by
the run.

## 2026-09-06, colouring the source, and what that turned up

Reported: "i need syntax colouring, look at dev/mettalsp, i have a typescript
syntax colouring that is powered by mettascript, but you port that into
metta-node".

The portable piece of that project is
`docs-site/.vitepress/theme/metta-highlight.ts`, forty lines, same author,
Apache-2.0: one regular expression whose alternatives are tried in the order
that makes a `;` inside a string not a comment. Its `mh-*` classes are its own
palette; ours is the engine's, so the tokeniser is ported and the colours are
not. A bare word asks `roleOf`, which reads the engine's head surface, so `if`
is the yellow it is drawn in and `+` is the red, and a name is the same colour
in the text as in the picture of it.

The field is a `<textarea>` over a `<pre>`: the colour is behind, the field is
transparent with a visible caret, and the two carry identical metrics. That is
the overlay `react-simple-code-editor` and `highlight-within-textarea` use;
CodeJar's contenteditable is the other way and brings a contenteditable's caret
bugs. Measured in the page: the two layers agree to 0 pixels in x, y and width.

### What the colouring turned up

`0` came out the grey of a plain symbol. `roleOf` reads the engine's reader
classes and a browser has none: `analysis.pl` needs a path to mount and there is
none there. `host.browser.ts` already said "a literal is classified by the
drawing's own fallback" -- and there was no fallback. The classes are four short
patterns the engine hands over; `color.ts` ships a copy of them and
`analysis.test.ts` asks the engine whether they are still what it says.

Asking the engine for them turned up a second thing. Its string class is
`(?s)^".*"$`, and `(?s)` is an inline flag JavaScript takes only as a flag on
the whole expression: `new RegExp('^(?:(?s)^".*"$)$')` throws, and `learnTokens`
caught it and dropped the class without a word. Python's `re` reads the flag
where it stands. So `roleOf('"hi"')` answered `symbol` in one language and
`string` in the other, in NODE as well as in a browser, for as long as the
classes have been read.

The gate did not catch that either. Its palette lane compares `roleOf` over
fifteen names with nothing taught, so both sides answer `symbol` to every
literal and agree about nothing; there is no string in the list. Both sides of
that lane now teach themselves the engine's four classes first and answer for
`"hi"`, `""`, `"a b"`, `-3`, `1.5`, `1.0e-9`, `42.` and `0x10`. The flag is
translated rather than dropped, and a flag with no equivalent here is still
refused rather than guessed at.

## 2026-09-06, the block that fell out of its own rewrite

Reported: "at `(> 3 0)` and then it is `True`, the blob segment behind it is
still grey, so why does it have to fade out just to fade back in? It should just
change it to True and reshape the blob if it needs to be longer".

Measured on `!(fact 3)`: at turn 4 the condition block at position `[h1,1]`
carries the identity `[h1~m0,2,1]`, inherited from the equation instance whose
body rose into the call. At turn 5, where `(> 3 0)` has become `True`, it
carries `[h1,1]` -- a fresh name. Nothing pairs the two, so the whole blob fades
out and another fades in.

The block lane names blocks by aligning the two term trees, and no alignment
pairs a three-child expression with the leaf that replaced it. The run does:
turn 5's redex is `[[0,[1],null]]`, the rewrite happened at position 1.

Tried: imposing the run's account over the alignment -> the call's own block
lost `[h1~m0,2]` and took `[h1]`. The rule step's redex is `[]`, the whole head,
and the alignment had paired that head with the equation instance's body ACROSS
two cells. The redex says the same thing with the cell left out, so imposing it
cost the body its rise into the call's place.

Decided: fill in, do not impose. The run's pairing applies where the alignment
found nothing. Measured after: `[h1] -> [h1~m0,2]` and `[h1,1] -> [h1~m0,2,1]`
on both sides of the step, and one primitive gained continuity across it --
`path:[h1~m0,2,1]`, the condition's own outline -- with none lost. The blob
reshapes; the glyphs `>`, `3` and `0` still leave and `True` still arrives,
because the text really did change.

The first version of the regression case proved nothing: a condition written
straight into turn 0 is named by its own position, and the positional fallback
at turn 1 gives the same name, so the two agree without anyone pairing them. The
case is now shaped the way a real run reaches it -- the bound equation beside
the call, the body rising into it, then the condition rewriting inside that body
-- and the test asserts BOTH that the run's account pairs them and that the
alignment alone does not.

`test/blocks-record.ts` and the Python oracle both had to be given the pairs as
well, or the comparison would have covered a path neither side takes: the
fixture's run cases carry `rewrites` now.

## 2026-09-06, the container that blinked on over nothing

Reported: "a container blinks off on an unrelated step".

A slot keeps a container so a value arriving where a term stood is drawn inside
the outline that said where the term was. The rule was "on the turn AFTER the
slot held a term", and a turn later is whatever step happens to come next.
Measured on `!(fact 3)`: turn 8 is the equation arriving beside the call and
rewrites nothing, and it kept `[h1~m0,2,2] 2`, the container turn 7's rewrite
had left. The outline blinked on over a step that touched nothing.

Decided: a slot keeps its container on the turn its term was REWRITTEN, which
the run says. Consulted only where a leaf now stands -- `alone` is the one
caller -- so a slot that is still an expression draws its own outline and this
says nothing about it.

That made `Rewrites` carry POSITIONS rather than joined keys: the slot a
container belongs to is the position's parent and its last step, and a key
cannot be taken apart again because a cell may hold a comma.

The two Python tests that guard the container had to be given the run's account
too, and their fixture now carries it. That is the change in a sentence: the
container was a consequence of the shapes, and it is a consequence of what
happened.

## 2026-09-06, how a binding propagates

Reported: "the 2 is not transitioning at the same pace that the 1 is, it should
feel like it is a part of the blob"; then, asked whether the arrival stagger
should go, "it is not just in any order, it is like propagating down: it gets
substituted, and then arrows come out of it to then substitute it further
down"; then "even the factorial substitution isn't correct, it needs to start
from the top and then it substitutes downwards"; and "you'll have to use metta
to analyse this properly, to figure out how bindings propagate".

Measured first. On `!(fact 3)` the four bound values land five drawings apart --
one settles at drawing 17, the next at 18, the next at 19, the last at 22 --
which is `arrival-stagger` at 0.28 spreading them over 84% of the step. Every
block glyph of the same step is exactly half way at half the step, so the pace
difference is entirely between the travelling values and not inside the blob.

The order was the wrong thing to argue about. `geometryRecords` found a value's
destinations by matching a node's TEXT against the variable's name, and kept
them in the order the nodes were painted in. So the order was the layout's, and
every arrow came from one point: the value in the call, fanned out.

The engine already answers this. `analysis.sites(pattern, filled)` walks a term
against its own filled copy and reports every variable occurrence in DOCUMENT
ORDER -- the order the equation is written, which is the order it is read. It is
what `bindings` and `carried` are already built from; the third question, where
the holes are in the equation drawn beside the call, was never asked. It is now:
`Match.holes`, from `sites(instance, bound)`, both of which `rewriteStates`
already has in hand.

Decided: the value fills the first hole from the call, and each hole after that
from the hole before it. Measured on `!(fact 3)`:

    3   at [1]        -> $a at [1,1]
    $a  at [1,1]      -> $a at [2,1,1]
    $a  at [2,1,1]    -> $a at [2,2,1]
    $a  at [2,2,1]    -> $a at [2,2,2,1,1]

which is the head's `$a` first, then the test's, then the multiplication's, then
the one inside the recursive call. The stagger then stops being an arbitrary
delay: each hop starts where the last one landed.

Two things fell out. The fan spacing goes -- each hop has its own two ends now,
and the spread existed to keep several arrows from one point readable. And the
ghost a carried value leaves has to be taken from the FIRST hop of the chain,
not the last: the last hop's source is a hole, and a ghost left there points at
the wrong thing. Three renderers keep that map and all three had to change.

Two tests said "the node an arrow leaves holds the value". Under propagation
only the first hop does; the rest leave the hole the hop before them filled,
which is drawn as the variable it still is -- the instance is unbound until the
bind step -- with the value that just landed sitting on it. The tests say that
now.

## 2026-09-06, drawing what can be seen

Reported: "it gets really laggy real fast if I have several graphs playing... if
it is out of view, stop animating, but keep the time running so that when you go
back it starts from that frame".

The earlier measurement of 3.87 ms a turn for twelve programs was of the
workspace's own work and excluded the browser's layout and paint, which is what
a reader feels. Culling is the answer either way: the cursor advances in the
loop whatever happens, and only the drawing is skipped.

Tried: asking the canvas for its size in the visibility test -> 11.02 ms a turn,
worse than doing nothing. Reading a rectangle forces a layout, and asking per
program per frame is twelve of them a frame. Decided: the size is remembered and
the resize observer, which already exists, updates it.

Measured after: twelve programs all in view, 2.26 ms a turn -- faster than the
3.87 the loop cost before any of this. Zoomed in so most are off screen, 0.24 ms
a turn and 86 drawings built where 3880 were built before, with every cursor
still advancing.

Also reported: "when dragging it keeps thinking I'm dragging the [other graph]".
A drawing paints outside its own box -- the SVG is `overflow: visible`, which is
what lets a form spill past the card holding it -- so a program's faint edge lay
over its neighbour and took the press. A press now goes to the drawing whose
nearest node is nearest, which is the same question `formAt` answers inside one
drawing.

And the drag itself rebuilt the whole SVG on every step of the spring sheet: a
string handed to `innerHTML`, re-parsed to move a dozen nodes. It moves what is
already drawn now, which is what a force graph does -- it keeps its objects and
writes their new positions. Matched by ORDER, because nothing in the markup
carries a key and adding one would change a drawing compared byte for byte
against the Python; a count that does not line up falls back to drawing the
frame properly.

## 2026-09-06, the engine as a release rather than a checkout

The dependency was `file:../PyPeTTa1/PeTTa/extensions/node`, somebody's working
checkout, and the installed copy was a day behind it. Asked for the latest
release: metta-node is not on any registry -- `private: true`, with a
`refuse-early-publish` guard -- so the release is the tag, `v0.8.0`, the commit
that is also `Release pymetta 0.8.0`.

Decided: a detached worktree at the tag, `repos/petta-v0.8.0`, which is the
ruling this journal already made for the Python engine on 2026-09-04 and applied
to nothing else. `tools/pin-engine.mjs` provisions it -- a worktree from a
checkout beside this one when there is one, a shallow clone of the public
repository when there is not -- builds `extensions/node`, and packs it.

Tried: depending on the worktree DIRECTORY, `file:repos/petta-v0.8.0/extensions/node`
-> the installed copy had `dist/` and `bridge.pl` and neither `browser/` nor
`_runtime/`, though the package lists both in `files`. npm's directory fetcher
applies the package's `.gitignore` inside the directories `files` names, and
both are gitignored there; `npm pack` on the same directory keeps them, 299
files and 12.9 MB. Decided: depend on the TARBALL. The lockfile then records an
integrity hash, which a directory dependency has none of, and `_runtime/` is in
the installed package.

That last part is what made `npm install && npm test` true for the first time.
`_runtime/` is the engine the release carries, so `host.default.ts` finds it
beside the package and `METTA_PATH` is no longer needed to run the suite: 594
tests with no environment set, where every engine-touching one failed before.

Two seams had to name the same tree. Pointing `METTA_PATH` at the release while
`conftest.py` still defaulted to the sibling checkout put two kernel trees in one
process, and SWI-Prolog refused: `No permission to redefine module json_codec
(Already loaded from .../PeTTa/engine/json_codec.pl)`, six tests failing on a
clash that said nothing about either tree. The release is named once, in
`package.json`'s `mettaKernel`, and the conftest, the gate and the corpus test
read it.

Also separated: the ENGINE root and the CORPUS root, which `engineRoot()` used
to answer together. The packed `_runtime/` boots an engine and holds no example
programs, so `test/corpus.test.ts` asks for a checkout of its own.

## 2026-09-06, deleting the browser port we had written

metta-node 0.8.0 ships what `ai-notes/ai-issues.md` had been asking for since
the port began: an `./atom` subpath, a `browser` export condition, and a browser
build whose platform module fetches the runtime and hands swipl-wasm's web
loader the wasm and the data.

The upgrade broke the workspace first, and quietly. esbuild resolves with the
`browser` condition under `platform: "browser"`, so the bare `metta-node` in the
workspace bundle stopped meaning `dist/index.js` and started meaning
`browser/index.js` -- the page loaded, then twelve `Not allowed to load local
resource: file:///metta-node/_runtime/runtime.json`, because the bundler defines
`import.meta.url` as a fake file URL and the new platform builds its fetch base
out of it.

Decided: stop porting the boot. `tools/browser/node-fs.js`, `node-module.js`,
`node-path.js`, `node-url.js` and `node-util.js` are deleted, and so is
`tools/bundle-engine.mjs`, which wrote a 3.4 MB JavaScript snapshot of the
kernel tree for `node-fs.js` to walk. The bundler copies the package's own
`_runtime/` beside the page, `src/host.browser.ts` names that directory, and
`metta({ root })` takes it -- the shape metta-node's own Chromium test passes.
Nothing was lost by it: `workspace-page.mjs` has always written a page that
loads its script from beside itself rather than one self-contained file.

Measured, twelve programs on the plane, navigation to the last drawing, same
browser and same method:

    the snapshot bundle, 13.4 MB, pre-0.8.0     14.56 s   min of 4
    the release's browser build, 1.2 MB          9.45 s   min of 2
    ... and booting the engine once              7.20 s   min of 4

The last line is a defect the measurement found rather than anything about the
release. `ready()` in `src/workspace/main.ts` was

    if (engine === null) { const booted = await open(); ... engine = booted; }

and twelve cards ask for the engine in the same tick. A null check does not
survive an `await`: all twelve booted, eleven wasm instances were left
unreferenced, and the last assignment won. It was invisible while the sources
came from an object in memory; twelve fetches of `runtime.json` in the network
panel are what showed it. Caching the PROMISE is the fix, and forgetting it on
rejection is what keeps a retry meaningful.

The drawing bundle went the same way for its own reason: it used to reach past
the package's `exports` for `metta-node/dist/atom.js` because there was no
subpath to ask for. `metta-node/atom` is that subpath. Five files and 24 KB of
the package's browser build against the 35 KB deep path, 156 KiB minified either
way, and the test that pinned three module NAMES now pins the entry and refuses
anything from outside `browser/`, because chunk names are content hashes and
would change with every release.

## 2026-09-06, opening the workspace in a browser, from the gate

The upgrade broke the workspace without failing a test, so the gate now opens
it: `tools/workspace-page.mjs --check` serves `build/browser` from its own
process, drives headless Chrome over it with `--dump-dom`, and refuses unless
every `ws-card` has a `ws-graph` with a drawing in it and `runtime.json` was
asked for exactly once, which is how many engines booted. `Cache-Control:
no-store` on what it serves is what makes the count mean that: a second boot
cannot be answered from the browser's cache.

Tried: `execFileSync` around the browser, the way `browser-page.mjs --check`
waits -> the check ran for thirty minutes and served nothing. The server lives
in the same process, and a synchronous wait blocks the event loop that answers
it; the browser waited for `workspace.html` for as long as virtual time let it,
which is forever. A throwaway copy of the server with a request log showed zero
requests. Decided: `execFile`, awaited, with a two-minute watchdog at twenty
times the run's length, so a browser that stalls fails the gate instead of
holding it.

Tried: `--virtual-time-budget=120000`, the drawing page's value -> not answered
after thirty minutes either, and for a different reason: virtual time does not
pass while the page is busy, and boot plus twelve reductions is one busy
stretch, so the budget is spent afterwards by the animation loop. Measured,
twelve of twelve drawn at every budget: 500 and 2,000 in 5.5 seconds, 20,000 in
7.6 seconds, 120,000 not within thirty minutes. Decided: 2,000.

The check discriminates, checked by mutation: with the boot memo taken out it
refuses with `the engine booted 12 times for 12 programs`; with `_runtime/`
renamed away it refuses with `1 of 12 programs were drawn`; the real page
passes, `one engine booted and drew 12 of 12 programs`, in six seconds.

And the README's `npm run pin-engine; npm install && npm test` was proven on a
fresh copy of the tree with no `repos/`, no `node_modules` and no checkout
beside it: `pin-engine` took the clone path from GitHub, the tarball it packed
had the integrity the lockfile records, and 594 tests passed with no
environment set [ai-tmp/fresh-clone.log, 2026-09-06].

## 2026-09-06, a press on the grid

Reported: "even when I am not dragging a graph, it is still thinking I'm
dragging a graph and moving it"; then, asked: "I am actively dragging, just not
the graph, but the background, like the grid".

The routing added the same day for the neighbour-picking report asked every
drawing within `NEARBY` of the press -- 200 pixels, the culling margin, borrowed
for a job it was never for -- how far its nearest node was, at ANY distance,
and gave the press to the nearest. So a press on the grid 150 pixels from a
card, and nowhere near a node, dragged the card. Before the routing, the topmost
box decided, and a press outside every box panned; the routing fixed the
overlap and broke the grid.

Decided: `pressedAmong`, a pure rule in `edit.ts`. A drawing is a candidate
only when its nearest node is within the reach `formAt` already uses to say a
press inside one drawing is over a form at all, 90 frame units, and the
nearest candidate wins; none is the plane. A program with nothing drawn yet is
its card, and a press inside the card is on it. The box is not consulted for a
drawn program at all. Five tests pin it, on two drawings of the same nodes 150
pixels apart so one's nodes sit inside the other's box: a press on the grid is
on nothing; the box a press lands in does not decide it; of two nodes within
reach the nearer wins, by a pixel either way; and the reach is the same bound
`formAt` answers to.

## 2026-09-06, where a cold load goes

`App.costs` charges two more phases, `booted` and `reduced`, so the page can
say where its own load goes. The first version charged every program's wait for
the engine and every program's wait for its reduction, and both were wrong in
the same way: twelve programs ask in one tick, every wait overlaps the one
boot, and the twelve reductions run back to back as microtasks, so the k-th
program's wait was the sum of the first k reductions -- 10.7 seconds of boot
and 38.7 of reduction for a page that was drawn in 4.7. Decided: the boot's
wait is charged once, memoized in the app the way the bench memoizes the boot,
and `Bench.reduce` takes the engine and is synchronous, so a reduction is
charged with `charge` as its own time.

Measured, headless Chrome over `build/browser`, twelve programs, three runs
[command=`node ai-tmp/ai-costs-probe.mjs`]:

    all drawn at         4,979  4,972  5,209 ms
    booted, once           846  1,193  1,092
    reduced, twelve      3,544  3,248  3,527
    built + painted         29     30     29

So the boot is a second, the drawing thirty milliseconds, and twelve
reductions are three and a half seconds -- 270 to 300 ms each -- on one
synchronous stretch of the main thread during which nothing paints: the first
program appears when the twelfth is done. Open: yield between reductions so the
first drawing is up after the boot and one reduction, and reduce the programs
in view first, the way drawing already stops for the ones out of it.

## 2026-09-06, one reduction per task, the ones in view first

Decided, from the split above: `ensureRun` queues, and `drain` takes one
program per task -- reduces it, paints it, gives it its room -- and yields to
the event loop before the next, so the browser paints and the reader's input
runs between reductions. Which program is next is asked at every turn:
`onScreenNow`, the predicate drawing already culls by, and otherwise the order
they asked in, so a program the reader pans to while the rest are queued is
the next one reduced. One failed boot is one notice, with every waiting
program showing why it has nothing to show, where it was twelve notices.

Measured, headless Chrome over `build/browser`, twelve programs, three runs
[command=`node ai-tmp/ai-costs-probe.mjs`]:

    first drawn at    1,844  2,482  1,547 ms   (was 4,979: the first appeared with the last)
    all drawn at      6,433  6,290  5,251      (was 4,979  4,972  5,209)
    booted, once      1,162  1,700  1,016
    reduced, twelve   4,354  3,663  3,549

The first drawing is up three and a half seconds sooner; the twelfth is up
about three hundred milliseconds later, which is what twelve paints between
twelve reductions cost. With the plane zoomed to three times by the wheel
before anything had been reduced, so that four programs were in view, the
order drawn was p2 p3 p4 p5 p6 p7 then p8 p9 p10 p1 p11 p12: the four in view
and the two within the 200-pixel culling margin first, then the rest.

Open: a reduction is 270 to 300 ms of the main thread and cannot be sliced
finer than one program, so the page still stalls for that long between paints
while it loads. Off the main thread is the next step, and metta-node 0.8.0
tests booting in a worker itself.

## 2026-09-07, the loop that stopped on its first turn

Found while setting a drag measurement up, not while looking for it: the plane
opens with every drawing at the place the FIRST one was put. `p1` was drawn at
(460, 260) and belonged at (474.5, 3460.5), which is where `organise` had put
it before any card moved, and `App.costs.stepped.count` was 1 and stayed 1
through 800 ms of a page that was drawing nothing. A bare
`requestAnimationFrame` loop in the same page ran at 16.7 ms a frame, so the
browser was handing frames out; the workspace had stopped asking for them.

`wake` sets `last = performance.now()` and asks for a frame. A frame's
timestamp is when that frame BEGAN, which can precede the moment `wake` read
the clock, so the first turn is handed a negative elapsed time. `follow` clamps
it to zero, integrates nothing, and answered "not moving" -- because it
reported whether it had INTEGRATED rather than whether the card was still
travelling. Nothing else was busy, `turn` set `running = false`, and no frame
was ever asked for again. Any wake that lands on a stale timestamp does this.

Decided: `follow` answers from the STATE. It is at rest when it is within
`REST` of its target and slower than `REST`, and moving otherwise, whatever
this call did with the time it was given. And `turn` clamps the elapsed time
forward, so a stale timestamp cannot run the clock backwards into the springs.

Measured after, on a fresh boot of the same page: 29 turns instead of 1, and
every one of the twelve cards drawn at exactly the position `organise` gave it.

## 2026-09-07, the drag, as a force graph does it

Goal: "the graphs are still not fluent and smooth like 3d graphs ... like the
graph when I drag it ... it should be like a force graph" [reported
2026-09-06]. The reference is force-graph and 3d-force-graph, which run
d3-force.
Constraint: the base drawing is the run's own picture and is compared byte for
byte against the Python, so the layout's node positions are not up for
negotiation. A drag is a set of NUDGES over it.

Measured before, so there was something to argue with. The gesture is driven by
`App.step(16.7)` with one pointer move per turn -- this browser hands
`requestAnimationFrame` out about once a second whatever the page is doing, an
idle page giving 3 frames in 2000 ms, so a real-time trace measures the
compositor -- pulling the `if` of "a recursive call" 260 by 140 screen pixels
over 900 ms at a zoom of 0.878 and letting go at speed
[probe=ai-tmp/ai-drag-probe.js]:

    node        share of the drag, x / y      coasted   ended up
    if          0.9836 / 0.9836                0.00 px   290.5 px from home
    x           0.5940 / 0.5941                0.82 px   175.4 px from home
    fact        0.3970 / 0.3970                1.42 px   117.2 px from home
    1           0.2294 / 0.2294                5.03 px    67.8 px from home

Three things are in that table. Every node's share of the drag is the SAME on
both axes, to four decimals, for every node: the picture can stretch along the
hand's direction and can do nothing else, because a spring that restores the
offset VECTOR between two nodes gives a response that is linear and cannot
turn. Nothing carries: the near neighbours travel under a pixel after the hand
goes, out of a 260-pixel drag. And nothing comes back: the sheet settles in 100
to 301 ms wherever it was left, keeping a nudge on all fourteen nodes for good,
so the drawing is never the run's own again. `slide` held its fast path
throughout -- 0 built, 0 painted over 198 turns, 0.141 ms a turn -- so what the
reader was seeing was the model, not the drawing cost.

Tried: adopting d3-force as a dependency. Rejected. What is wanted is not a
force LAYOUT -- the run drew the layout -- but a force-directed DEFORMATION
around one, so the half of the library that searches for a layout is unused and
the half that is wanted is arithmetic: the tick loop, the link force, the
positioning force, the collision resolution. Against that: four packages
(d3-force, d3-quadtree, d3-dispatch, d3-timer) inside a workspace bundle whose
guard exists to keep it auditable; a simulation that starts a `d3-timer` on
construction and has to be `stop()`ped because the workspace has its own loop
and a deterministic `App.step`; a Barnes-Hut quadtree for components of at most
21 nodes; and `jiggle`'s random source inside a picture that is compared byte
for byte. Decided: port the mechanics, with the upstream file and commit named
beside each one.
[source: d3-force v3.0.0 `src/simulation.js`, `src/link.js`, `src/collide.js`,
`src/x.js`, upstream commit 44492c7db3859da5120768af50f6d4bfee4e6939;
3d-force-graph v1.79.0 `src/3d-force-graph.js` for the press-and-release
protocol, upstream commit 39d782e8701b823faedde6a7a82128fd1b3cb601]

Decided: the LAYOUT is the equilibrium. A link rests at the length the layout
drew it, the crowding rests at the room the layout left, and every node is held
to where the drawing puts it, so every force is exactly zero on the run's own
picture. That is what makes it safe to run a simulation over a drawing that is
compared byte for byte: nothing can move a picture nobody has dragged, and a
property test over random layouts asserts exactly that.

Decided against d3's own crowding radius. Seven of the twelve opening programs
draw some pair of nodes closer than their own half-widths -- `setting` and
`evaluation` overlap by 81 units in "a program that sets its own bounds",
`x` and `fact` by 57 in "a longer recursion" -- so a force that pushed nodes
apart to their drawn size would shove those drawings apart before anyone
touched them [measured: ai-tmp/ai-drag-frames.json]. A pair keeps the room the
layout gave it, capped at 28 units, which is zero at rest by construction.

Decided: the home force is not scaled by alpha, which is the one departure from
d3. Alpha is an annealing schedule for a layout being searched for; this is the
statement that the picture belongs where the run drew it, and that does not
cool. Measured with it scaled the way d3 scales every force: twelve seconds
after the same pull, fourteen nudges are still standing and the picture is 0.40
units short of home, so the drawing never becomes the run's own again and
`drawingOf` can never hand back the one it already built. Unscaled: zero nudges
and an exact return [probe=ai-tmp/ai-drag-tune.mjs].

Decided: alpha is held at 1 while a hand is on the drawing, where d3-drag holds
a simulation at 0.3. d3's 0.3 keeps a layout that is still being searched for
from racing away under the hand; there is no layout to search for here, and
alpha decaying from 1 toward 0.3 during a drag would change the SHAPE under the
hand as the drag went on -- the one-hop share drifts by 0.19 to 0.31 over a
900 ms drag when alpha is allowed to move. Holding it constant makes the same
drag give the same shape however long it has been held.

The one number left to choose was how firmly a node is held to where it
belongs, which sets both how far the pull reaches and how fast the picture
comes back. Swept over the real frame [probe=ai-tmp/ai-drag-tune.mjs]:

    HOME    one hop   two hops   within a unit of home   fastest step back
    0.04    0.51      0.23       1400 ms                 33.5 units
    0.06    0.46      0.20        867 ms                 42.7 units
    0.089   0.40      0.17        500 ms                 55.0 units
    0.12    0.35      0.13        367 ms                 66.6 units

Nothing overshoots home at any of them. Decided: 0.06, for the gentler snap
back and the wider reach; the return is a rubber band, so how hard it snaps is
set by how far the reader pulled and not by how fast they were moving.

Decided: carrying a form keeps a stiffer constant of its own, 0.4. Carrying is
a placement and pulling is a deformation: the lag is the whole effect of a pull
and a defect in a carry, and at 0.06 the far side of a carried form trailed the
hand by an eighth of the travel -- 41 units of a 329-unit carry, where the model
this replaces trailed by about two. At 0.4 it trails by 1.2% and settles 250 ms
after the hand goes, and every node of the form ends at exactly the same offset.

Decided: the crowding acts within one form and not across forms, and the
simulation covers the whole DRAWING. The two are separate: one mesh per drawing
is what lets a second press arm the one that is still easing back, rather than
building a new one from a picture that is halfway home; keeping the crowding
inside a form is what keeps the reader's rule that a form they are not touching
does not move [reported 2026-09-06, "i am trying to move a person, but then it
moves the whole picture"]. Revisit the second if a reader asks for forms to get
out of each other's way; the force is zero at rest either way, so widening it
would not disturb a settled drawing.

Measured after, the same gesture, the same zoom, back to back on one page with
no reload between them -- which is itself the point, because each run started
from the run's own picture:

    node        share of the drag, x / y      coasted   ended up
    if          1.0002 / 1.0002                0.00 px   exactly home
    x           0.4595 / 0.4070                2.74 px   exactly home
    fact        0.2025 / 0.2090                2.30 px   exactly home
    1           0.0013 / -0.0015               0.64 px   exactly home

The two axes now differ -- 0.4595 against 0.4070 is a node swinging around the
one it hangs from rather than sliding beside it -- and pushing the same node
INTO the form rather than out of it makes the point harder: `fact` takes 0.2096
of the hand's x and 0.011 of its y, and `1` takes +0.0132 of the x and -0.0693
of the y, in the opposite direction to the drag. Letting go while the hand is
still moving carries the neighbours 2.3 to 2.7 pixels further; letting go after
holding the node still for 400 ms carries them 0.00, 0.00 and 0.04. The picture
is within half a pixel of home 919 ms after the hand goes and then exactly
there: every one of the sixteen drawn nodes sits at its layout position to the
last bit, and the nudge map is empty, so the next drawing is the run's own.

`slide` still holds its fast path -- 0 built, 0 painted over 198 turns -- and a
turn of the loop with twelve programs on the plane costs 0.39 to 0.46 ms
against 0.141 before, which is the price of the links, the crowding and the
home force over a whole drawing rather than one component.

Carrying measured in the same page, pressing 60 units from the nearest node so
the press is over the form rather than on one of its nodes, and moving 231 by
116 units: all fourteen nodes of the equation end at the same offset to within
3.4e-13 units -- the shape is kept to a rounding error, not to the bit, because
what the hand travels is added to each node's own place and the sum is rounded
against a different number for each -- the form stays where it was put, the
`(fact 3)` beside it does not move at all, and it settles fifteen turns after
the hand goes, trailing the hand by 9.6 units at the middle of the drag.

Open: the drag is driven through `App.step` in the page and through the pure
functions in `npm test`, but there is no test of `App.step` itself in the
suite, because the workspace needs a document to start and the hit test needs a
LAYOUT -- jsdom answers every `getBoundingClientRect` with zeros, and a press
would land nowhere. What covers that path is the browser gate and the measured
runs above.
