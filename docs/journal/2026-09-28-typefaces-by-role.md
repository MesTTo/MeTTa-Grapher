# Typefaces by role, and heads in their notation

Asked for: "not only shapes, but certain letters should have certain shapes, or
for example the lambda would auto be converted to show like an actual lambda",
and then "and also certain fonts".

Every text both lanes drew, the values travelling into holes, the answer belt,
the README's key, the workspace's editor and every export was set in one
family list the reader's machine resolved, DejaVu Sans Mono here, and measured
in cells guessed at 7 units for a node and 10 for a block. `|->`, the head
TSMeTTa closures are written with, was drawn as its three characters and
classed as a control form.

## The faces

Seven cuts of GitHub Next's Monaspace v1.400 ship in `fonts/`, unmodified,
under the SIL Open Font License 1.1. The licence reserves the font names and
the OFL FAQ (2.6) counts subsetting as modification, so every file ships and
every document carries a face whole.

```
role                          face              file
operator                      Krypton Regular   MonaspaceKrypton-Regular.otf
control parallel join async   Krypton Bold      MonaspaceKrypton-Bold.otf
variable                      Radon Italic      MonaspaceRadon-Italic.otf
binder (let let* chain |->)   Radon Bold        MonaspaceRadon-Bold.otf
number string boolean         Xenon Regular     MonaspaceXenon-Regular.otf
function                      Argon Regular     MonaspaceArgon-Regular.otf
symbol spaceref at paren      Neon Regular      MonaspaceNeon-Regular.otf
every caption, label and note Neon Regular      (PLAIN_FACE)
```

A role's face is three independent rules in `src/color.ts`, each typed over
every `NodeRole`, so a role without a face does not compile:

1. The family says what a name belongs to. The engine's machinery is Krypton,
   which Monaspace calls the voice of Copilot. The binding structure is Radon,
   Monaspace's handwriting for tentative ideas, as a hole is until its value
   lands. Literal data is Xenon, the slab serif, since CWEB, lhs2TeX and
   Fortress 1.0 (section 4.16.4) all set literals in typewriter type. The
   program's own definitions are Argon, and any other name and every caption
   is Neon, which Monaspace sets the rest of the code in
   (https://monaspace.githubnext.com).
2. Bold exactly for the special forms, as a reserved word is set: CWEB's `\&`,
   lhs2TeX's `%subst keyword` in `\mathbf` (lhs2TeX.fmt.lit line 292 at
   031efb894d4ded0151438b24faaa45c1d6dccd1e), and A. Sale, "Pascal stylistics
   and reserved words", SP&E 9(10), 1979, https://doi.org/10.1002/spe.4380091004.
3. Italic exactly for a variable: CWEB's `\\`, lhs2TeX's `\Varid` in
   `\mathit`, Fortress 1.0 section 4.16.3, and A. Marcus and R. Baecker, "On
   the Graphic Design of Program Text", Graphics Interface '82, pp. 303-311,
   https://escholarship.org/uc/item/5pg2h27n.

The seven kinds the palette names, variable, the literals, operator, control,
binder, function and symbol, each get a face no other kind has. `|->` is a
binder, since applying it binds its parameters as `let` binds its pattern: the
engine lists both among its special forms, and the walk applies
`((|-> Params Body) Args...)` as a `let` whose pattern is the parameters
(`binderPlaces` in `src/reduce-walk.ts`).

## The glyphs

`GLYPHS` in `src/color.ts` maps whole names only, the way Emacs composes only a
whole symbol (prog-mode.el lines 222-234, `prettify-symbols-default-compose-p`,
at bde4e21f3eec3cfdab5600b0987b4f590e3997c4), so `and` is ∧ while `band` stays
a name.

| head | glyph | what the engine does with it | notation |
|---|---|---|---|
| `\|->` | λ | TSMeTTa's lambda, a special form | lhs2TeX's `\` as `\lambda` (lhs2TeX.fmt.lit line 308); Emacs lisp-mode's prettified `lambda` (lisp-mode.el line 187) |
| `implies` | ⇒ | material implication, `implies/3` in operators.pl | HTML `&Implies;` |
| `forall` | ∀ | whether a test holds of every value, special_forms.pl | HTML `&ForAll;` |
| `empty` | ∅ | no answer at all, `empty/1` in operators.pl | HTML `&emptyset;` |
| `sqrt-math` | √ | square root, `'sqrt-math'/2` in operators.pl | HTML `&Sqrt;` |

Some stay names. `union`, `intersection` and `member` each have an expression
twin, `union-atom`, `intersection-atom` and `is-member`, that one glyph would
draw alike, and TSMeTTa's union is an append. `subtraction` stays because ∖ is
in no bundled face, `==` because = spells MeTTa's own equations, and
`pow-math` because mathematics writes a power as a superscript. ↦ for `|->`
was rejected too: it is Fortress's infix map arrow, and the drawing is prefix.

A node keeps the atom's own text for its title and its editor, so the editor
shows `|->` where the node draws λ. The belt and the travelling values draw a
whole atom through the same speller as a node's text, so a value reads the same
in all three places.

## The cell

Every glyph of every bundled face advances 1240 of 2000 units, 0.62 em
(opentype.js 2.0.0 over each file's `hmtx`). `ADVANCE` in `src/typefaces.ts`
is that ratio, and every cell is computed from it at the size its text is drawn:
`CHAR_W` is 12 x 0.62 = 7.44 where it was 7, the block lane's `unitWidth` 17 x
0.62 = 10.54 where it was 10, and a travelling token `fontSize x ADVANCE` a
cell.

Non-integer cells exposed two exact float comparisons in `src/blocks.ts`.
Fourteen cells of 10.54 summed to 13.999999999999996, which left flat a form
the stacking cutoff stacks. And two profile rows ending at one edge,
198.75428571428571 and 198.75428571428569 at scale 1.2571, were read as a step,
which cut a notch a corner's radius deep. A form's children are now counted in
whole cells, and rows within a billionth of the shorter one are one edge.

## How the faces reach each renderer

| renderer | how the faces get there |
|---|---|
| Node GIFs and PNG frames | resvg-js `fontFiles` are the seven files, with system fonts loaded for any character they lack |
| workspace page, review build, static site | `@font-face` rules over the served `fonts/`, written from the same table |
| self-contained browser page, CLI `svg` and `page` | `@font-face` with `data:` URLs of the faces the text names |
| workspace PNG, GIF and video | the canvas rasterizer draws up to 64 frames from one SVG image carrying the faces as `data:` URLs, the only kind an SVG image loads |
| README key, `docs/media/legend.svg` | text outlined as paths in its faces, since GitHub shows an SVG as an image, which loads no font |
| side-by-side export | the lanes nested as SVG viewports, so one set of faces serves both |

Carrying the faces costs about 60 ms an image, so frames are drawn in batches:
a frame of the factorial GIF takes 14.9 ms at 64 frames an image against
206.7 ms drawn alone, and every frame is pixel-identical to its drawing alone
at 16, 32, 64 and 128. Frames that share a document each name their ids apart
(`animationOf`), so no frame resolves another's glow filter.

A canvas has no fonts-ready event for an SVG image. Rather than add a timing
yield nobody could verify, the Chrome check asserts that a picture draws the
same on its first draw and once settled, differently without its faces, and
exactly as the saved PNG.

## Pictures inspected

Frames of the regenerated GIFs, cut with ffmpeg and enlarged:

- `factorial-graph.gif` frame 280: the rule box's caption `rule 4` in Neon,
  `fact` in Argon, the numbers in Xenon's slab `1`, `if` in Krypton Bold, and
  `=`, `>`, `×` and `−` in Krypton, each label inside its node with room on
  both sides.
- `let-star-blocks.gif` frames 30, 150 and 250: `let*` and `let` in Radon
  Bold, `$x` and `$y` in Radon Italic, the numbers in Xenon, `case` in Krypton
  Bold, `some` and `none` in Neon. The `let*` rule fires beside its call and
  ends on `+ 3 12`.
- `fold-blocks.gif` frames 205, 210 and 215: `|->` drawn λ in the program's
  closure and in the rule's body, and `(:seg $tail)` drawn as written while
  `11`, `(12 13)` and `0` travel into `$head`, `$tail` and `$acc`.
- `docs/media/legend.svg`: every role of the key in its face, and the
  captions in Neon.

## Held by

`test/typefaces.test.ts`: `fonts/` holds exactly the seven faces and the
licence, each file is the family, weight and style it is named for, every glyph
of every face advances `ADVANCE`, every character a drawing writes from a table
is in every face, a generated label is `textUnits x CHAR_W` wide in every face
(500 runs), every role is set in the face its three rules give it, and every
text either lane or a standalone drawing sets names a bundled face.
`test/glyphs.test.ts`: no two names draw alike and every name mapped is one
the engine defines, `|->` is drawn λ in both lanes and measured by what it
draws, and the belt and travelling values draw an atom as its node does.
`tools/workspace-typography.mjs`, run by `node tools/workspace-page.mjs
--check`: six faces load in Chrome, the source field's 343 coloured characters
stand within 0.016 px of the field's own across the faces, and a picture and a
360-frame GIF are drawn in the faces.
