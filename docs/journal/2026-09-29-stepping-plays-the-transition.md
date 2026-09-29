# Stepping plays the recorded transition

The workspace has a **Steps** grain and two buttons, **Back one** and **On
one**. These previously assigned the adjacent settled drawing directly.
Chrome on `1b351bc` measured drawing 0 changing to 28 on the press, with
playback stopped; another 275 ms still showed drawing 28. Both lanes did
this, although the transition's recorded duration was 550 ms. The user's
2026-09-29 request is recorded as `step-animates` and `step-plays-transition`.

In Steps, a button now plays the adjacent transition and stops. Back one
visits its drawings in reverse order. The clock traverses the existing
samples linearly in time, leaving geometry and easing to the renderer that
continuous playback already uses. Its duration is the transition's
`Pace.morphMs`, divided by the selected speed: a 550 ms step takes 550 ms at
100%, and a longer step keeps its recorded time. There is no settled hold
before a step begins. The GIF's rounded sample delays do not change this
duration.

The model is a bounded playhead, as in
[GSAP's `Timeline.tweenTo`](https://github.com/greensock/GSAP/blob/13e2b790546426a1a2e0e9b409f3f8dc6d6611f2/src/gsap-core.js#L1838-L1865):
time advances linearly between two endpoints, independently of the animated
properties. Here the endpoints are recorded drawing indices, and the
existing workspace clock drives them. No animation dependency or second
renderer is needed. This correspondence depends on seeking an immutable
run; it would not hold if visiting a drawing executed the program again.

A second step press first consumes the active destination, then replaces
the one pending transition. It never appends work. A paused intermediate
drawing instead travels to its nearest settled neighbour in the requested
direction, taking only the remaining share of the transition's time. Play
returns to continuous playback from the current drawing. Scrubbing and
changing the grain cancel a step; switching lanes retains its clock.
Reduced motion seeks immediately, including when that preference changes
during a step. **Frames** and the timeline remain direct inspection tools.

`test/step-playback.test.ts` generates paces, interrupted presses and elapsed
chunks. It also reduces generated equations, bindings, matches and collected
alternatives one program at a time, records each lane's continuous-playback
drawing hashes, and compares every forward and reversed step sample with
them. `tools/workspace-stepping.mjs` makes the same comparison through the
real Chrome controls, saves start, middle and end pictures in both
directions and lanes, and checks interruption, pause, speed, scrubbing,
Frames, lane switching, boundaries and reduced motion. It is included in
the workspace page check.
