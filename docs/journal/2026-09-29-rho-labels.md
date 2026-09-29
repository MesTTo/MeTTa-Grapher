# Rewrite rules labelled with rho

The user chose rho on 2026-09-29: a box that fires once reads `ρ`, and repeated
firings carry superscript counts. Subscripts and indexed step arrows were
rejected because a subscript names a different rule, not another firing.
The record carries that decision as `ruling-rho-labels` and the implementation
as `rho-labels-connector-colour`.

This replaces only the word `rule` and the typography of its existing count.
It preserves the counting rule settled in
[the porting journal](2026-09-05-porting-onto-metta-node.md#2026-09-06-saying-which-firing-a-rule-box-is):
a single firing is unnumbered; repeated firings are counted from one.
Thus `rule` becomes `ρ`, while `rule 1`, `rule 2`, `rule 3` become
`ρ¹`, `ρ²`, `ρ³`. `firings()` still counts each box beginning after an absence
at its own call. It does not infer recursion depth or assign rule identities.

Both lanes and the key use `ruleLabel`. Decimal digits are converted to their
Unicode superscripts, so the notation includes multi-digit counts. The symbol
uses the rewrite-rule notation `ρ : l → r` cited by the brief from Terese,
*Term Rewriting Systems*, Cambridge University Press, 2003, chapter 2,
ISBN 9780521391153. The superscript is the user's application-count convention.

The existing plain Monaspace Neon face contains rho and all ten superscript
digits. A source-file probe also found them in every other bundled face.
The labels use 14-unit type in the existing caption band so the smaller
superscript glyphs remain legible. Page fonts and export fonts come from the
same bundled files; no font or dependency is added.

Verification holds the decimal conversion over generated positive safe
integers, the unchanged firing count for a single equation and recursive
factorial in both lanes and exported SVGs, and every label character in the
bundled font maps. The focused label and font battery passed all 15 tests
[tested 2026-09-29T17:34:02+10:00: `ai-battery-1/ai-tmp/ai-labels-focused.log`,
snapshot `f4e2298fb96c0693ecaa8bb6d6986aefb72ee610`].

Chrome's platform-font inspection reports only the custom Monaspace Neon face
for `ρ` and `ρ³` in both lanes, with one and two glyphs respectively. The four
pictures are `graph-rho.png`, `graph-rho3.png`, `blocks-rho.png` and
`blocks-rho3.png` under the main checkout's
`ai-tmp/ai-user-fix/labels-connectors/`; `chrome-fonts.json` records the font
selection [measured 2026-09-29T17:50:39+10:00].

The same four drawings were exported through the production Picture, GIF and
Video functions in the isolated Chrome configuration used by the workspace
gate. All twelve files decode. Picture pixels equal the bundled-font reference;
GIF and Video glyph pixels are closer to it than to a counterfactual changing
only the rho labels to serif. The differing glyph masks contain 42, 66, 43 and
71 pixels. `export-fonts.json` and the `*-export.png`, `*-export.gif` and
`*-export.webm` files retain the comparisons and outputs
[measured 2026-09-29T17:56:57+10:00]. The attached desktop Chrome instead
returned an undecodable 110-byte WebM; this receipt uses the working isolated
browser and makes no claim to have repaired that desktop-browser condition.

Full regeneration and gate verdicts are attached to `rho-labels-connector-colour`
in the record. The label and connector changes remain separate commits.

Gate preparation exposed three pre-existing failures in `test/rearranging.test.ts`:
`no step is labelled reduce the bound rule to its body`. The unchanged base
`87f1064` fails the same assertions before reaching their geometry checks.
The native recorder calls that step an equation. Those tests now select the
recorded rule replacement and binding promotion, preserving their original
geometry assertions independently of the step's descriptive prose.
