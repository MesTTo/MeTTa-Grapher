# Open work

Every reported item, with what is known about each. Struck through when done and
verified. The gate is `npm test`, run in a battery worktree, and
`node tools/workspace-page.mjs --check` for the workspace in Chrome; the engine
is the TSMeTTa release `package.json` pins, installed by `npm ci`.

## Block lane


## Graph lane


## Workspace


## Done and verified

- [x] 111→122 and frame 110: the rule step read as a fade rather than as the
      body being substituted in. The body now moves out of the rule box into
      the call's place as one block while the box fades (6081ce5, 2db3539;
      test/animation-continuity.test.ts "nested rule bodies travel intact
      while their wrappers fade and parents expand", and factorial's step 4
      rendered on 95f3285).
- [x] 264→277: the glyphs lagged their containers, and a container faded in
      where it should stretch open. A slot keeps the outline of what stood in
      it and reshapes round what arrives, and every box is fitted to the
      blocks drawn in it at every moment, so glyph and box move as one
      (2db3539, b946030; test/space-boxes.test.ts, the rigid-subtrees
      oracle, and factorial's step 7 rendered on 95f3285).
- [x] A cold load: each reduction stalled the main thread for 270 to 300 ms.
      The engine runs in one worker, with no engine on the main thread and no
      long task at startup in Chrome (f5c62c2).
- [x] ~~More examples on the plane.~~ Closed by the later request, of
      2026-09-23, for fewer examples each showing a distinct animation: the
      plane opens the eight of `examples/`, the README's.
- [x] ~~Upstream, for MeTTa-Kernel: four metta-node 0.8.0 issues.~~ Closed by
      the move to TSMeTTa 0.0.1-alpha.2. A program writing through a space
      named by a bare symbol draws there and leaves a later program on the
      same engine drawing (ai-tmp/ai-probe-bare-space.mjs, 2026-09-27); the
      other three were metta-node's runtime loading and packaging. TSMeTTa's
      issues are in `ts-metta-issues.md`.
- [x] ~~A pull is a deformation the picture eases out of; raise it if a
      reader wants a pulled node to stay pulled.~~ Closed by the later
      rulings on dragging: a graph moves from its own handle, and a pull
      freezes on release and eases out before the program steps on.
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
