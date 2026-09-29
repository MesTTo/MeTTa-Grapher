# Retained connections change colour

The reported factorial drawing 149 belongs to the transition from drawings 139
through 167 at default workspace settings. The graph's `if` condition changes
from `(> 3 0)` to `True`. The block lane has no binding route in that transition.
The recording names the replacement: `first.emerges` maps `h1.0` to
`h1~m0.1.0`. The parent stays `h1~m0.1`.

The graph keyed this line by both node keys. The removed condition's edge faded
out and its replacement's edge faded in, despite both representing the same
argument connection. At drawing 152 their opacities were 0.037130382 and
0.433291328. Even where their strokes overlap, source-over compositing gives
only `1 - (1 - 0.037130382) * (1 - 0.433291328) = 0.454333438`.
The repaired drawing has one stroke at opacity one.
[measured 2026-09-29T17:47:47+10:00: `ai-tmp/ai-connector-after.jsonl`,
compared with `ai-tmp/ai-connector-before.jsonl` on `87f1064`].

An edge retained by child identity, including an edge changing parent, keeps
its existing connection. A recorded replacement inherits the consumed root's
incoming connection. The origin must be gone, the arrival must be the
replacement's root, and the old connection can be consumed only once. Copies
and new internal edges therefore keep their existing entrance fades, and
removed edges keep their exits. No term name or drawing number selects this
behaviour.

The transfer is the attribute tween used by
[D3's transition implementation](https://github.com/d3/d3-transition/blob/v3.0.1/src/transition/attr.js):
retain the object and interpolate the attributes it changes. This would not
transfer if the recorded origin survived as a separate occurrence or if every
descendant naming that origin inherited its incoming edge. Those are the
copy and root checks above. Other possible mappings, retained graphics objects,
database identity migration, and object tracking, establish the same identity
principle but supply no closer implementation than the existing child-keyed
tree transition.

Endpoint colours use the project's `lerpColor`, its existing
[OKLab interpolation](https://bottosson.github.io/posts/oklab/). Presence stays
independent of node entrance and exit alpha. A carried drawing still owns its
masked internal strokes; the connection joining it to the surrounding form
stays visible. Crossfading two strokes was rejected because complementary
alpha still leaves a dip under source-over compositing.

The destination can briefly have both its departing and arriving outlines.
`clipCoveredLine` reuses `clipLine` and the polygon ray intersection to end the
single stroke at the first visible border. It records which outline supplies
that border, preserving `DrawnEdge.into` and the border tests. A virtual endpoint
unrelated to the drawn silhouettes would leave the line inside a hollow node.
The clipping costs O(log p + c p) time and O(1) space, with c covers and p sampled
points per outline; unchanged parents reuse their already drawn outline.

`test/connectors.test.ts` checks arbitrary progress, positions and widths,
colour interpolation, copies, exits and the exposed replacement border. Its
corpus property visits every drawing of `CATALOG` and `PROGRAMS`, both lanes,
and compares connection alpha with the smaller endpoint alpha using
source-over compositing. Both lanes' binding routes pass through the shared
substitution renderer. The existing border, held-edge and rearrangement tests
guard the geometric and argument contracts.

The first corpus sweep found fold drawing 586's child `h0~m0.1` moving
from the removed parent `h0~m0` to `h0.2.2.1`. Its two endpoints do not
persist, and its interpolated parent outline temporarily overlaps the child.
That counterexample exposed an overly broad oracle which selected by child
alone. The property now requires the same parent at both ends, while allowing
a recorded root replacement at its argument port. Clipping a connection while
its parent disappears is outside the claim about two retained endpoints.

The evidence directory is the main checkout's
`ai-tmp/ai-user-fix/labels-connectors/`. Eight pictures per version sample
drawings 139, 143, 147, 151, 155, 159, 163 and 167, spaced by four drawings.
The `before-connector-*.png` and `after-connector-connector-*.png` files retain
the comparison. Exact edge values are retained in this worktree's
`ai-tmp/ai-connector-before.jsonl` and `ai-tmp/ai-connector-after.jsonl`.
Full-gate revisions, counts and regeneration hashes belong to the
`rho-labels-connector-colour` record beside the separate label verdict.
