# An outline per kind

Reported over the graph view: "the shaped heads should be different", and "I
don't like the diamond shape when it comes to long horizontal words because it
stretches out and becomes ugly".

Two defects, both in `src/shapes.ts` and `src/color.ts`. A diamond's side
vertices sat at the label's ends, so its slope was the node's half height over
the label's half width: at 6 above the middle, where a 12-unit label's glyphs
reach, a diamond is 0.45 of its half width across, and any label of two
cells or more stood outside it at its corners. `get-metatype` and `remove-atom` were
slivers their labels spilled out of. And the engine names 228 builtins and 61
special forms, and `ROLE_STYLES` drew 284 of those 289 heads as that diamond,
operators red and control forms yellow, while a hexagon was the list's, the
parallel form's and `collapse`'s (`ai-tmp/ai-shapes/heads.mjs`). A notation
giving one symbol to two constructs leaves colour alone to tell them apart,
which Moody's "Physics of Notations" (IEEE TSE 2009,
https://doi.org/10.1109/TSE.2009.67) calls a failure of semiotic clarity.

## Ends, not stretches

An outline is now two ends and a flat middle, and each end's size is fixed by
the node's height, not its label: a label lengthens only the middle. That is how
Blockly's Zelos renderer draws a hexagonal block, each point half the block's
height wide however long its text (`makeHexagonal` in
`packages/blockly/core/renderers/zelos/constants.ts`), which is how a Scratch
boolean takes long text. Six kinds of end, `corner` (a radius), `oval` (half an
ellipse), `chamfer`, `point`, `notch` and `slant`, parametrise every outline;
the left end is the right one turned half a turn, which is its mirror for all
but `slant`, where it makes the parallelogram. Each end's depth leaves the label
clear, and `test/outlines.test.ts` holds every role's outline to containing its
whole label, for any length up to the shortening limit and any scale, over
2,000 generated cases. The variable's ellipse failed the same test past nine
cells, so it is an `oval` whose ends are half an ellipse 16 wide: a short name
is the same ellipse as before, and a long one keeps its ends.

## Which kind is which

Chosen by drawing every role at a short and a long label under candidate
mappings and reading the sheets (`ai-tmp/ai-shapes/legend/`). An operator the
engine computes is chamfered, like a chip, and near round when short; a control
form, which decides what is evaluated, is pointed, the flowchart's decision
with a flat middle; a binder is notched, as a name tag is; `hyperpose` and
`collapse` lean, still one pair. A list is square, as a bracket is, since the
pointed control form would otherwise sit beside the list's old hexagon. Values
keep the pill, symbols and functions the rounded box, booleans the tighter one.
A function keeps a symbol's outline, being the name it is, and an async head a
value's pill; colour tells those apart.

The static drawing, `graphSvg`, drew its own rects, ellipses and diamonds
beside `shapes.ts`'s polygons, whose header said the two could not drift. It
now draws `outline`'s polygon too; its recorded SVGs changed in those elements
and nowhere else.

A key, `docs/media/legend.svg`, is drawn by the drawing's own `nodeSvg` and
`edgeSvg`, which the frame writer now calls for every node and line, from a
table typed over every role so a role without a row does not compile.
`npm run docs:gifs` writes it and `test/legend.test.ts` holds the committed file
to what the code draws now.
