# Block ink keyed by what it is

The block lane hands the page each drawing as markup keyed element by element,
and both the page and the ink oracle of test/no-flicker.test.ts pair one
drawing's elements with the next's by key. A pair is one element drawn
changing; an element without a partner appears or goes. So the key decides
what a transition can show as continuous.

## What was keyed

A block path's ink was keyed by its identity and its path's command letters.
An outline is drawn in more curves while it morphs than once it settles, so a
block whose outline settled became a new element at full strength with
nothing about the block changed: join's `[h2,3]` read 24 curves at 0.99999 of
step 12 and 8 at 1.

Keyed by its identity and its role in the block instead, the departing copy of
a block a transition cross-fades, which the transition names `${key}:x`, kept
the `:x` in its role. Where a step opened, the old element's paint dropped
from 1 to 0 while a new element's rose from 0. With role keys the fitted
carries of test/no-flicker.test.ts cut in 72 places, 42 of them departing
copies.

## What an element is now

`inkOf` in `src/blocks.ts` keys a block element by what it is, never by what
it holds, since an element whose key changes is made anew, as a keyed list's
key must not change ([React, rules of keys](https://react.dev/learn/rendering-lists#rules-of-keys)):

- its identity, or its key without the departing `:x` where it has none;
- its role in its block, the key with the block's path taken out: `b:` its
  surface, `h:` a hole, `o:` and `r:` its outlines, `t:` its glyph, and the
  layers named after them;
- what no transition can blend, its dash and its spelling, a glyph's matte
  taking its glyph's spelling.

`morphable` reads the same two, so a pair that must cross over, a glyph whose
spelling changes, is two elements with two keys by construction, and every
other pair morphs as one element. Outlines whose command letters differ morph
through `morphPath` in `src/morph-path.ts`, which splits curves to a common
count.

A view transition decides what continues the same way: its groups "transition
size and position ... while their visual states cross-fade"
([CSS View Transitions 1, 1.6](https://www.w3.org/TR/css-view-transitions-1/)),
and react-transition-group's
[SwitchTransition](https://reactcommunity.org/react-transition-group/switch-transition)
keys a child by its text, so a change of text is a new child.

## What was checked

`test/blocks.test.ts` holds the rule as a property over glyphs and backings:
a pair whose dash and spelling stay keeps one key through the transition,
an outline gaining or losing curves among them, and any other pair is two
keys, the departing copy's its old element's. On the commit before this one
the property fails, a square backing morphing into a rounded one becoming a
new element.
