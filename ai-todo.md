# Open work

Every reported item, with what is known about each. Struck through when done and
verified. The gate is `PY=/home/user/Dev/.venv-pypetta/bin/python bash
tools/differential.sh`; the engine is the release `package.json` pins, put on
disk by `npm run pin-engine`, and nothing needs `METTA_PATH` any more.

## Block lane

- [ ] 111→122 and frame 110: the rule step reads as a fade rather than as the
  body being substituted in.
- [ ] 264→277: the glyphs lag their containers, and a container fades in where
  it should STRETCH OPEN to admit what is being put inside it, the way a Scratch
  block resizes to accept the block being dropped into it.

## Graph lane


## Workspace

- [ ] More examples on the plane. A dozen are there; the reader has asked for
  more.
- [ ] A cold load: the boot is a second, twelve reductions are three and a
  half, drawing is thirty milliseconds. Reductions now run one per task with
  the ones in view first, so the first drawing is up at 1.5 s instead of 5.0;
  each reduction still stalls the main thread for 270 to 300 ms. The next step
  is the engine in a worker, which metta-node 0.8.0 tests booting itself.
- [ ] Upstream, for MeTTa-Kernel, and reported: a space named by a bare symbol
  poisons every later program on one engine, so 4 of 24 corpus programs added
  to the plane draw nothing; `prepareRuntime` fetches and validates the runtime
  on every boot with no memo; the boot hands swipl-wasm the module as
  `wasmBinary`, which V8 cannot code-cache the way it caches
  `instantiateStreaming` from a fetch (unverified); and installing the package
  DIRECTORY drops `browser/` and `_runtime/` where packing it keeps them. All
  four are in `ai-notes/ai-issues.md` with their reproductions.
- [ ] A pull is now a deformation the picture eases out of, so only a form the
  reader CARRIED survives in the saved nudges. That is the force-graph
  behaviour asked for and it reverses the older "a nudge is a reader saying
  where that thing belongs" for the pull gesture. Raise it if a reader wants a
  pulled node to stay pulled; the mesh already has the two rates apart.

## Done and verified

- [x] Dragging is a force graph's drag: d3-force's mechanics over the run's own
      layout, so a link keeps its length and lets what hangs off it turn, the
      release carries what was moving, and the picture eases back to the run's
      drawing exactly. Reported 2026-09-06, "it should be like a force graph".
- [x] The plane opens with every drawing where `organise` put it. The animation
      loop used to stop on its first turn, because a spring handed no elapsed
      time answered that it was not moving.
- [x] Organise and fit at the top, with zoom controls, in a joined stack.
- [x] Real SVG icons, no emoji, with a test that keeps them out.
- [x] The application fills the window.
- [x] Zooming passes over the grid rather than stretching it.
- [x] A rule box says which firing it is.
- [x] The line from a call to its own argument stops blinking out.
- [x] Blocks are painted by nesting depth, so a removed container no longer
      covers the body that replaced it.
- [x] Dragging a node deforms its form; dragging a form carries it.
- [x] A bound value propagates down the equation from the top, each hop leaving
      where the last one landed, in the order the engine says the holes are
      written.
- [x] The engine is metta-node 0.8.0, a release, pinned in `package.json` and
      installed as a packed tarball with an integrity hash; `npm test` and the
      Python suite run with no environment, against the same tree; the
      workspace runs the package's own browser build, the five shims and the
      snapshot bundler are gone, and the gate opens the workspace in a browser
      and refuses unless one engine booted and drew every program.
- [x] The workspace booted an engine per program (twelve for twelve); the boot
      promise is memoized now.
- [x] The first program appeared only when the twelfth was reduced; programs
      reduce one per task now, the ones in view first.
- [x] An off-screen program keeps its clock and stops redrawing; a press goes to
      the drawing it is nearest; a drag moves what is drawn instead of redrawing
      it.
- [x] A container is kept on the step that changed the slot, so it no longer
      blinks on over a step that touched nothing.
- [x] A block rewritten in place keeps its identity, so it changes its text and
      reshapes instead of fading out and back in.
- [x] A program's source is coloured as it is typed, with the drawing's own
      palette; and a literal gets the class the engine gave it in a browser and
      in both languages, which it did not.
- [x] The line's colour blend takes the colour the node is drawn, so a function
      and an answer are not invisible in it.
- [x] The sidebar can be dragged wider, and its rows dragged into another order.
- [x] A promoted subterm keeps its identity where a computed value does not, and
      the gate runs both languages' own suites.
- [x] The run records which subterm each step rewrote, and 297 to 304 merges
      upward instead of reusing the left side as the right.
- [x] The record the two languages are compared over carries those redexes, so
      the pairing they drive is actually compared. It was not, and the first
      comparison found a real disagreement on `(match ...)`.
- [x] The rule box no longer holds a second copy of an equation already on
      screen: the instance grows out of the atom in the space, and that atom
      pulses once to say it fired.
- [x] The editor is the node, in place, and changes shape as it is typed.
- [x] A running program can be pointed at and edited; only frame grain refuses.
- [x] The plane opens with a dozen programs, in rows rather than a column.
