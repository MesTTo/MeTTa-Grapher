# Faint ink keeps its projections

Sorting and deduplication's completed answer frontier lost its departing
subtrees between UI drawings 768 and 769. The node fade was continuous. Its
projection was not: the graph renderer removed nodes below opacity 0.02,
while their bag shadows and hatching still used the bag's stronger opacity.
At eased progress 0.441, each of three bags dropped five silhouettes.
The block lane's lettering mask likewise stayed opaque until its glyph
disappeared. Its pill width was continuous; the apparent five-pixel jump was
one sample of the enclosing reflow.

Every projected shape now carries the opacity of the ink producing it.
Shadows, hatching, witness marks and lettering masks multiply that opacity
by their own strength. A projection reaches zero with its source, so removing
zero paint cannot change the picture. The badge follows opacity-weighted
bounds, which keep its position continuous when a faint extremity retires.
Positive opacity is no longer a reason to discard a node or decoration.

The rule follows SVG's group compositing model: ancestor and local opacity
multiply. [SVG 2, Rendering Model, sections 3.2 and 3.6.1](https://www.w3.org/TR/2018/CR-SVG2-20181004/render.html).
The source need not become a DOM animation; both lanes still derive each
drawing from the recorded endpoints and a time sample.

The earlier `no-flicker` check compared node and block opacity against a
half-strength threshold. It did not inspect projected paint. The visual
continuity check covered layout ownership, body identity and hidden holes.
Neither could see a faint node producing a stronger shadow or an opaque
lettering mask. Their new SVG oracle parses the actual output, multiplies
ancestor and channel opacity, follows pattern and mask references, and
subdivides suspect intervals to distinguish a continuous fade from a cut.
Zero-width and zero-length strokes have zero coverage even when their paint
is opaque. Recorded forks and binding departures supply the only identity
handover relations; spelling and proximity supply none.

The broader check also exposed endpoint cuts in rewrite glows, answer
captions, belt furniture and binding outlines. Those now preserve their
fade through the boundary. Block opacity retains three decimal places, as
the graph lane does. A short route fades with its exposed length rather
than disappearing at the overlap-padding threshold. A hole and its bound
surface crossfade while the value's own colours remain unchanged.
The minimal-MeTTa lesson also exposed a forwarded arrow reverting to its
unfitted source outline at the next step, and a retained outline taking its
new stroke width before its shape had moved. A forwarded route now reads the
same fitted source geometry through reflow; stroke width interpolates with
the retained outline's other dimensions.
A graph source that finishes a read as its binding token now retains that
appearance in the prepared endpoint, so the following transfer starts with
the same border and outline instead of resetting to the raw node palette.
The fixture checks also exposed an older test that imposed one global depth
order on unrelated cells. Since 21f65e6, each cell is a complete paint surface.
The corrected test replaces a container within one cell using distinct
identities, and a generated property keeps other cells separate while checking
each parent's order against its descendants.

The XML reader is the pinned development dependency `@xmldom/xmldom` 0.9.12.
It keeps the oracle independent of SVG string construction and needs no
browser process for the catalog sweep. Definitions are indexed once per
drawing, so following their references is linear in elements and references.
The production browser bundle does not import it.

The unchanged a5aba0e renderer fails the new sorting regression with
`graph mg-bag-shadow cuts from 3.221999999999999 to 0.5369999999999999 at 0.441`.
The record's `all-ink-continuity` approach retains that baseline and the
verification receipts.
