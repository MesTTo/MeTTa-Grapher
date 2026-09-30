# Repainting only what changed

The workspace painted each drawing by setting its card's `innerHTML` to the
whole SVG: 38 to 135 thousand characters a frame, parsed into a fresh tree of
elements that replaced the last one, and styled and laid out again from
nothing. Between two consecutive drawings most of it is the same. Keyed by the
`data-ink` attribute every drawn element already carries, 64 to 76 percent of a
drawing's elements keep byte-identical markup from one drawing to the next, 24
to 36 percent change, and under 1 percent enter or leave (fold and factorial,
both lanes, every consecutive pair).

Replaying the same 120 recorded frames of Generate, prune and collect into a
live SVG, once by replacing it whole and once by replacing only the camera
group's children whose markup changed:

| Lane | Method | Paint call, median | Style | Layout | Whole task |
|---|---|---:|---:|---:|---:|
| Blocks | whole | 2.9 ms | 0.91 ms | 0.64 ms | 8.5 ms |
| Blocks | keyed | 1.2 ms | 0.37 ms | 0.23 ms | 5.8 ms |
| Graph | whole | 5.1 ms | 1.59 ms | 0.88 ms | 13.4 ms |
| Graph | keyed | 1.7 ms | 0.52 ms | 0.37 ms | 11.5 ms |

So each lane now answers a drawing as keyed markup (`src/markup.ts`): a tree
whose leaves are the strings the lane already wrote, each primitive, node,
edge and glow under its `data-ink` key and the rest under the part it is (the
regions, a bag's layers, the substitution overlays, the belt), and whose
branches are the svg element and the camera's group. Writing the tree out
gives the string every export, GIF and digest reads, and every drawing digests
as it did. The workspace paints the tree into the card with
`src/workspace/paint.ts`: an svg element and the camera group are kept, taking
only the attributes their open tag changed; a leaf whose markup is the one
painted last keeps its nodes; everything new or changed in a frame is parsed
in one parse, by the page's own HTML parser inside an svg element as
`innerHTML` would; and the nodes are put in order with udomdiff's algorithm,
which skips common heads and tails and keeps runs already in order.

The workspace also sets things on drawn elements after painting them: the
space handles it appends to the svg, and the atom marks, root handles and
keyboard moves `graphRoots` sets on nodes and glyphs. With elements kept
between drawings, a mark left from one drawing would be wrong in the next, and
a key handler added every frame would pile up on a kept element. Each card now
keeps a log of what it set, the attributes with the values they replaced, the
classes it added and the handlers, and takes it back latest first before the
next drawing is marked, so every kept element is as its markup drew it. The
space handles replace their own last group.

Marking by position had its own fault. `graphRoots` paired the frame's nodes
with the drawing's `.mg-node` elements by index, but the graph lane paints
nodes layer by layer, so whenever a node is raised (a held equation, the
active expression) the document's order is not the frame's, and the marks and
handles went to other nodes' elements. Each node is now paired with its
element by the key its `data-ink` carries.

`test/paint.test.ts` paints generated sequences of keyed drawings through
@xmldom/xmldom and holds the host equal to a parse of the whole markup after
every paint, with exactly the new or changed parts parsed; reusing a changed
leaf or skipping a changed open tag's attributes fails it. In Chrome,
`tools/workspace-painting.mjs` plays factorial and Generate, prune and collect
in both lanes and across lane switches and compares every repainted card with
a fresh parse of its markup; a reuse bug planted in the bundle fails it at the
first drawing.

Every drawing of nine catalog programs and 400 of subset-sum digest as they
did before the lanes built trees, so the files are unchanged byte for byte.

Three interleaved rounds in Chrome, each program playing 120 frames in each
lane, the median per frame with the whole-string painting and with the keyed
painter:

| Program, lane | Task before | Task after | Style before | Style after | Layout before | Layout after |
|---|---:|---:|---:|---:|---:|---:|
| Factorial, blocks | 7.90 ms | 7.47 ms | 0.67 ms | 0.52 ms | 0.70 ms | 0.58 ms |
| Factorial, graph | 10.17 ms | 7.57 ms | 1.15 ms | 0.51 ms | 0.98 ms | 0.75 ms |
| Generate, prune and collect, blocks | 10.83 ms | 8.97 ms | 0.92 ms | 0.65 ms | 0.83 ms | 0.65 ms |
| Generate, prune and collect, graph | 10.23 ms | 8.88 ms | 1.23 ms | 0.60 ms | 0.88 ms | 0.76 ms |

The frame's whole task falls by 0.4 to 2.6 ms, most in the graph lane, whose
drawings are larger. Elements a page keeps are not a leak: after 1000 frames
and a forced collection the page holds 2538 DOM nodes against 2469 with whole
repainting in the block lane, 2419 against 2392 in the graph lane.
