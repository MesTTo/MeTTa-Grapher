# The workspace in parts

`src/workspace/app.ts` had grown to 2,982 lines, 2,646 of them one function.
`start()` held every piece of the workspace's state as a local binding and every
concern as an inner function: the page it builds, the program list, each
program's life, painting, moving graphs between spaces, the source field, the
transport, the node editor, the camera, presses on the canvas and the animation
loop. Any function could read or write any binding, so only reading the whole
closure said who owned what.

It is now eleven parts under `src/workspace/app/`, each a module exporting
`create<Part>(ctx)`, and `start()` makes them over one context, `Workbench` in
`src/workspace/app/workbench.ts`. Nothing the workspace does changed.

| Part | Lines | Owns | Sets on the context |
|---|---:|---|---|
| shell | 358 | the page's elements, the export panel, the list's width, notices, the canvas's resize observer | `list`, `canvas`, `rule`, `world`, `empty`, `sharing`, `room` |
| sidebar | 233 | each program's row, selection, reordering rows | |
| programs | 313 | adding a program, the reduction queue and its drain, the engine's readiness | |
| drawing | 378 | painting cards, space handles, graph-root marks, fragments, culling, each card's spring | |
| transfers | 238 | dragging a graph into another space, another program or aside | |
| source | 186 | the source field's colouring, formatting and committing | |
| transport | 300 | each program's controls and what they do | |
| editing | 229 | the node editor | |
| camera | 402 | zoom, framing, easing along `zoomPath`, who holds the camera, laying cards out, the guide's hold | `touched` |
| input | 365 | presses on the canvas, from press to release or cancel, and the wheel | `gesture` |
| loop | 162 | `setActive` and the one animation loop | `active`, `activation` |

`app.ts` is 146 lines: the `App` interface and `start()`. The context,
188 lines, holds nineteen fields besides the parts: the page's root, the bench,
the settings, the workspace, the cards, the costs, the source fields' painters
and the list of cancels `setActive` runs, which `start()` sets and no part
reassigns, and the eleven above, each set by one part alone and read by
others. Everything else is private to the part that uses it: the camera's
`motion`, the loop's clock, the editor's open node, the reduction queue.

## A letrec, translated

The closure's functions call one another in cycles: painting calls the camera,
the camera calls painting, nine parts call `find`. Its statements also run once,
in order, as the workspace is put together, building elements and adding
listeners. That is Scheme's `letrec`, and it has a standard translation
(Waddell, Sarkar and Dybvig, "Fixing Letrec", Higher-Order and Symbolic
Computation 18, 2005, doi:10.1007/s10990-005-4878-3): bind the functions, and
the bindings whose values only allocate, first; then assign every other binding
in the order the original evaluated it. Each part's `create` makes its
functions and the state that only allocates (literals, collections, detached
elements, an unobserved `ResizeObserver`), and everything else its section did
runs in its `attach()`. `start()` makes every part before any attaches, then
attaches them in the order their statements ran: shell, editing, camera, input,
loop. So every effect keeps its order, and a part reaches another only through
`ctx.<part>`, which holds every part by the time any part runs. The one clock
read among the bindings, the loop's `last = performance.now()`, is declared when
the loop is made and assigned where it was.

## One writer each

Before the split four bindings had two writing sections: the loop's clock
`last`, which the api's `step` also advanced; the press `gesture`, which
removing a program also cleared; the camera's `motion`, which the loop eased
and dropped; and the canvas's size `room`, which `setActive` measured again. A
commit before the split gives each one writer. The writer outside the owner
calls a function of the owner that runs the statements it ran, where it ran
them: `advance(ms)` is the api's `step`; `forget(id)` ends a removed program's
press; `moveCamera(elapsed)` and `stopMotion()` are what the loop did to the
camera; `measure()` and `stopMeasuring()` are what `setActive` did to the
canvas's observer. The two other readers of `motion`, the guide's reveal and
the listeners that let the guide's camera go, moved into the camera with them,
and the New program button calls `add` itself rather than through the api.

The section markers in `start()` then named the parts, following the concerns
it mixed: painting and graph transfers became two parts, as did the rows and
the source field, and the transport's controls joined what they operate.

## Generated, and checked two ways

The parts were generated from that commit's `app.ts` by a codemod on the
TypeScript checker (`ai-tmp/ai-split-app.mjs`), which resolves every reference
to decide what each binding is and refuses anything that would reorder an
effect: a binding set before the first marker that does more than allocate, a
part whose attach statements another part's split, a field two parts set.

An independent check (`ai-tmp/ai-split-check.mjs`) prints the original
`start()` and the split without comments and with the context's rewrites
undone: the same 167 statements and 12 module-level declarations, the 44
statements that run once in the same order, and for each of the nineteen
fields exactly as many `ctx.<field>` as the checker finds references to that
binding in the original.

A differential run (`ai-tmp/ai-split-differential.mjs`) drives `start()` from
the build before the change, the build after the ownership commit and the
build after the split under happy-dom in Node, with the engine in process and
its answers passed through the worker's codec: the four opening examples
added, played, stepped, scrubbed and switched between lanes and grains, rows
selected, the camera zoomed and panned, graphs and spaces dragged and dropped,
a program removed mid-drag, sources edited and formatted, the guide walked to
its reveals and let go, the workspace put away and brought back, then a seeded
random walk. After every action it records the page, the workspace, each
card's painted markup and offsets, the cost counts, focus, pointer captures,
frames and timers. Over eight seeds of 215 to 245 actions the three builds'
records are byte-identical, and the run tells apart a split whose camera eases
half the way, one that skips ruling the grid and one whose `forget` leaves the
press behind: at the fifth action, before the first, and at the fifty-seventh.
The page check in Chrome (`tools/workspace-page.mjs --check`) is what drives
the workspace in a real browser.

## A test that runs it

The harness became `test/workspace-app.test.ts`, the first test that runs the
workspace itself. It starts `start()` in a happy-dom page with the engine in
process behind the worker's codec, and after every action checks that the
camera is finite, the world is drawn at the camera and the grid ruled for it,
the page holds one card and one row per program in their order and numbered
from 1, only the selected row is open, every cursor lies within its run and the
open row's transport reads where its program is. Five scenarios hold what the
parts promise each other: every opening example runs and draws once framed, a
press that travels pans by exactly the drag, removing a program mid-drag ends
the drag, a camera move ends where it was going whether or not motion is
reduced, and a workspace put away stops its loop and its measuring and comes
back where it was. Eight seeded random walks of 60 actions follow. It fails
builds carrying each of the three planted bugs above, and runs in about half a
minute alone. Its walks found one defect the split kept as it was: a scrub of a
program a drag is holding is ignored but leaves the slider where the reader
moved it, so the slider reads a position the program is not at until the row
is painted again.
