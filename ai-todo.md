# Open work

Every reported item, with what is known about each. Struck through when done and
verified. The gate is `PY=/home/user/Dev/.venv-pypetta/bin/python
METTA_PATH=/home/user/Dev/PyPeTTa1/PeTTa bash tools/differential.sh`.

## In flight

- [ ] **Graph 297→304: the left side is reused as the right instead of merging
  upward.** Cause found: `pair` reads `(* 1 1)` -> `1` as a contraction onto a
  surviving child, so the answer inherits a child's identity. The run's recorded
  `redexes` says the whole form was rewritten. Marking consumed/produced nodes
  from it and dropping those pairings works on the port; the Python mirror
  disagrees on 20 of 736 drawings, all in the first five drawings of each rule
  step, where the departing call absorbs. Marks, `found`, and `emerges` all
  compare identical between the two sides, so the divergence is downstream of
  them. Bisect running with the deletion disabled and the marking kept.

## Block lane

- [ ] `(> 3 0)` -> `True` cross-fades the whole blob instead of changing the
  text and reshaping the container. The two blocks share a key and differ in
  identity, so nothing pairs them. Now answerable from `redexes`.
- [ ] A container blinks off on an unrelated step. A slot keeps its container
  for exactly one turn after it held a term, so the drop lands on whatever step
  comes next. Persistent containers were tried and rejected in `bc9288f` for
  leaving rings round every computed number, so the answer is to tie the drop to
  the step that settled the value.
- [ ] A substituted value moves at a different pace from the blob it is part of.
  It should feel like part of the blob.
- [ ] 111→122 and frame 110: the rule step reads as a fade rather than as the
  body being substituted in.
- [ ] 264→277: the glyphs lag their containers, and a container fades in where
  it should STRETCH OPEN to admit what is being put inside it, the way a Scratch
  block resizes to accept the block being dropped into it.

## Graph lane

- [ ] **The rule box is a SECOND copy of an equation already on screen.**
  Reported on `fact` at rule 4. The equation `(= (fact $a) (if (> $a 0) ...))`
  is an atom of the program and is drawn faint in the graph. When it fires, a
  bright copy of it fades in inside a green `rule 4` box beside the call, so the
  same equation is on screen twice and the reader has to align them by eye.
  What it should do:
  - The box stays. It is what says which equation fired and which firing it is.
  - The equation is NOT drawn twice. The faint atom already in the background
    MOVES into the box and becomes its contents, so the reader watches the
    equation they can see get picked up and applied.
  - The firing itself is shown as a PULSE on that atom. Just a pulse; nothing
    else moves because of it.
  Elegant and parametrised, and decided by asking MeTTa which equation fired
  rather than by host analysis. The mechanism is node identity: the background
  atom's nodes and the instance's nodes have to share keys, and the tweening
  already moves anything that does.

- [ ] The colour blend along an edge does not show for purple. Reported as not
  generalised or parametrised: seen on `fact`.
- [ ] The node editor is a floating bar. It should be typed in place, on the
  node, and the node should change shape and colour as it is typed -- a `+` typed
  into a number becoming a pill rather than a diamond.
- [ ] The editor opens in the wrong place: `openEditor` positions with client
  coordinates inside a canvas that starts after the sidebar, so it lands about
  a sidebar's width to the right.

## Workspace

- [ ] Drag the sidebar's edge to resize it.
- [ ] Drag a sidebar row vertically to reorder the programs.
- [ ] Syntax colouring, ported from `dev/mettalsp`'s TypeScript colourer onto
  metta-node.
- [ ] Atom dragging is choppy. It should be real physics, the way d3-force runs
  a simulation, rather than what it does now.
- [ ] Pausing an animation should still allow moving things.
- [ ] Open the workspace with several programs loaded, so they can be tried
  without adding each by hand.

## Done and verified

- [x] Organise and fit at the top, with zoom controls, in a joined stack.
- [x] Real SVG icons, no emoji, with a test that keeps them out.
- [x] The application fills the window.
- [x] Zooming passes over the grid rather than stretching it.
- [x] A rule box says which firing it is.
- [x] The line from a call to its own argument stops blinking out.
- [x] Blocks are painted by nesting depth, so a removed container no longer
      covers the body that replaced it.
- [x] Dragging a node deforms its form; dragging a form carries it.
- [x] The run records which subterm each step rewrote.
