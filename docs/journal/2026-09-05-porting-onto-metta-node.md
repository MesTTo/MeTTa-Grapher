# Porting onto metta-node
Goal: one language and one renderer. The project draws every frame twice, once
in Python and once in JavaScript kept inside Python string literals, and the
parity tests exist only to hold the two copies together. In TypeScript over
`metta-node` there is one drawing of each thing, and the same code can run in
Node and in a browser because swipl-wasm is the same engine either side.
Constraint: the Python is the oracle. Every layer has to be proven against it
before the next one starts, and the proof has to survive the Python's removal.

## 2026-09-05

Decided: the oracle is the payload, compared per layer, and frozen as fixtures
rather than re-derived by running the Python. The Python is being deleted; its
answers are the record.

Tried: tracing all 241 example programs under both bindings, one process per
program -> 219 identical event for event. The 22 that are not are classified in
`ai-notes/ai-issues.md`: the Python bridge, the missing concurrency and
deadline capabilities of the wasm build, three that are nondeterministic, and
seven that hit a metta-node wire encoder with no tag for a partially applied
function. `!(* 2)` answers `(partial * (2))` under pymetta and throws under
metta-node, which loses the whole trace.

Tried: comparing the two engines' traces as text -> 52 of 241 differed for two
host reasons and no engine reason. Each binding prints the grounded boolean in
its own language, `True` against `true`, and swipl-wasm mounts the checkout at
`/metta` where the native build shows the host path. MeTTa's own spelling is
`True`: 335 uses against 78 across the corpus and 38 against 13 in the engine's
library, so `engine.text` renders it structurally rather than passing
`String(atom)` through. A check on the whole string was not enough, because a
boolean is usually INSIDE something: `(test (assertEqual (+ 40 2) 42) True)`
came back spelled `true` while the outer string was left alone.

Measured: 241 of 241 programs import to a byte-identical graph, and 241 of 241
draw byte-identical SVG.

Tried: `toFixed(6)` for a coordinate -> 104 of the 241 drawings differed in the
last written digit. A tidy layout produces exact halfway values constantly,
because every coordinate is a dyadic rational, and `toFixed` rounds half away
from zero where Python rounds to even. `Intl.NumberFormat` with
`roundingMode: "halfEven"` agrees on every case tried.

Tried: `Math.hypot` -> V8 scales its arguments to avoid overflow and loses the
last bits doing it. At (90, 30) it answers 94.86832980505139 where the plain
square root and Python's correctly rounded `math.hypot` both answer
94.86832980505137. Screen coordinates are bounded by the stage, so every
distance goes through one helper spelling it `Math.sqrt(dx * dx + dy * dy)`.

Open, and not fixable by spelling: `Math.cos` and `Math.sin` disagree with the
platform's libm in the last bit for some angles. It moves 287 sampled outline
coordinates across 30 interpolated frames and reaches no drawing, because a
coordinate is written to three decimals and an outline point to two. All 30 of
those frames draw the same SVG character for character.

Decided: the port is SYNCHRONOUS. metta-node's ask doors are async and its own
documentation states the fence, that iterating one synchronously walks the yield
protocol rather than the answers; `run`, `runOne`, `evalStatus`, `forms` and
`trace` are not. This pipeline is a batch that never streams, so making it async
would colour every layer from the drawing down to the palette for nothing.
`evalStatus` is better than what the Python has, too: the engine says whether an
answer is a `value`, an `empty` from a declined candidate, or a `not-reducible`
term handed back, where the Python has to tell the last two apart by shape.

Rejected: metta-node's `matchTerms` for the analysis channel, though it is a
host-side one-way matcher and pymetta has none. That channel exists so the
matching decision is the ENGINE's rather than a host's, and a host matcher
agreeing most of the time is exactly the kind of agreement that stops being true
quietly. Revisit only if the engine channel becomes unavailable.

Tried: mounting this package's `analysis.pl` by host path -> nothing happened
and nothing was reported. The engine's filesystem is VIRTUAL under swipl-wasm.
`engine.mount(here, here, ...)` puts the directory in, which is what `loadFile`
already does for a library. metta-node has no `registerProlog`; the MeTTa-level
`import_prolog_functions_from_file` is the door both bindings share.

Decided: everything that knows what platform this is lives in one module.
`host.default.ts` is the Node one and holds every filesystem, path and
environment call in the package; `package.json`'s `browser` field points a
bundler at `host.browser.ts`, so the `node:` imports are never resolved rather
than being shimmed. The first version was a run-time seam only and said so
wrongly in its own comment.

Tried: a browser host that writes the two sources through `engine.engine.swipl`
-> that is metta-node's private `#swipl`, and the host would have thrown the
first time anything called it. Its test only imported the module. `Engine`
exposes `mount`, which reads a host DIRECTORY, and nothing that writes bytes
from memory: `writeFile` and `mkdirTree` are members of a private interface.
`Engine.register` takes a host operation, and the three predicates in
`analysis.pl` each read a Prolog surface a TypeScript function cannot reach.
So the browser host answers a null directory and says what that costs: the
engine's own reader token classes, and the relative-import base. Half the
analysis is unaffected, because `analysis.metta` is added as atoms.

Open, and upstream: metta-node cannot boot in a browser at all.
`extensions/node/src/engine.ts:1122` requires `swipl-wasm/dist/swipl-node` by
name and the package has no `browser` field, though swipl-wasm ships
`swipl-web.js`, `.wasm` and `.data` beside it. One conditional import would
close it, and this repository may not make it. The seam here means nothing above
the engine changes when it arrives.

Open, and the largest remaining question: `field.optimal_pack` states the
arrangement as a constraint program and lets OR-Tools CP-SAT search it under a
deterministic budget. There is no CP-SAT for JavaScript. `glpk.js` and
`javascript-lp-solver` are LP and MIP with no `no_overlap_2d`; `potpack` and
`maxrects-packer` are strip packers with a different objective; `highs-js`,
`ortools-wasm` and `@google/ortools` do not exist on the registry. The greedy
contact-point placement CP-SAT is hinted with is a complete answer on its own,
so what is at stake is the improvement, worth one program going from 0.351 to
0.463 of full size.

Fixed along the way, in the Python: `serialize._compose` walked a graph back to
an atom with host recursion where every other walk in the package carries its
own stack, and raised at depth 1,000. It is what the editor uses to SAVE, and
what resolves a directive's target, so neither worked on a deep program. Round
trip holds at 2,500 nested `S` now.

Fixed along the way, in the port: a corpus index carried the engine's own
variable numbering into the head text it displays, so the same program's head
read `$_15` after scanning a hundred others and `$_8` after scanning ten.
Canonicalised by first appearance, which is what the drawing already does.

Tried: `grep -n 'pair' src/align.ts` while reading the alignment surface the
block lane needs -> no output, and `pair` is defined at line 138. `align.ts` and
`frames.ts` each hold a literal NUL byte as a key separator in a template
string, so GNU grep answers `binary file matches` and the wrapper's `-I` skips
them entirely. A search that finds nothing reads exactly like a symbol that is
not there. Written as the escape `\u0000` instead, which is the same character
at runtime and leaves the file text. `src/substitution.ts` had the same defect
and was fixed the same way on 2026-09-04, so this is the second time; the
differential gate now refuses a source file that is not text.

Decided: the block lane is next, and it is the whole reason for the rewrite.
`editor.py` carries a JavaScript re-implementation of `blocks._build`,
`blocks._resized`, `blocks.interpolate`, `blocks._structural_path` and
`blocks._path_key` -- the second renderer, in string literals -- and porting
`blocks.py` is what deletes it rather than translating it twice.

Tried: pinning the block lane's new header to the MeTTaScript commit the Python
cites, `a9a5e7f0c0db3da26af244ba8dcc4762bae8560a` -> `git rev-parse` in the
checkout says "Needed a single revision" and `gh api
repos/MesTTo/MeTTaScript/commits/<it>` answers 422, "No commit found for SHA".
It is the only MeTTaScript hash cited anywhere in this repository and it is in
six Python modules and two TypeScript ones. The real commits are
`67534fdf714ce2c481c76ae78b721c8123a49a47` for `block/layout.ts`,
`264b84125941f467b41b8d202703d2279b1dc182` for `block/geometry.ts`,
`93aa0404aa558c34e07c9e29e2c4871c068312a9` for `block/animate.ts` and
`a4f547c614d90ce3afb3f2b91cc3ae6284ada0e4` for `render.ts`, each the last commit
to touch that file. `src/blocks.ts` cites those; `src/reduction.ts` and
`src/reduce-walk.ts` still carry the unverifiable one and are open.

Tried: `Intl.NumberFormat` with `roundingMode: "halfEven"` for the two-decimal
path numbers, because `graph.ts` already uses it for six places -> 5 of 130
blended paths differed. It does not read the exact double: it rounds the
shortest decimal that PRINTS the double, so it wrote 9.865 as 9.86 where Python
writes 9.87, that double being 9.86500000000000021. `toFixed(2)` does read the
exact value, and matches Python everywhere except a true tie, where the language
specifies the larger candidate and Python rounds to even. A tie at two decimals
is exactly an odd multiple of an eighth, because `odd/200` is a double only when
25 divides the numerator; the port tests for that and picks the even hundredth
itself. 0 differences after.

Decided: the port keeps the Python's `rounded_rect_path` rather than upstream's.
The first point's incoming pull is the roundness constant here and 0 upstream,
which moves the last control point along a straight edge: `120x26 r12` ends
`0 12.78 0 12 Z` one way and `0 12 0 12 Z` the other, and both draw the same
line. The Python is the differential oracle and the gate compares bytes, so
matching upstream would have separated every block drawing from its oracle for
no change in what is drawn.

Tried: running the built suite from a scratch output directory -> `host.test.ts`
failed with ENOENT on `ai-tmp/src/host.browser.ts`. It reads that file as SOURCE
through `../../`, which assumes the built test sits exactly two levels under the
root. It now walks up to the directory holding `package.json`, which is what
Node's own resolution and `pkg-dir` do.

Fixed along the way, in the Python, both found by probing before porting rather
than after: `boxes_to_primitives` recursed per level where `_build`, `_place`
and `_at_scale` in the same file each carry a stack, and raised between depth
500 and 1,000; and `_identities` built its cross-cell pairing from a dict
comprehension over a SET, so two branch cells collecting on one turn gave the
base an arbitrary one of them, and the same three turns named `[h0]` after
`[h0~2,2]` under `PYTHONHASHSEED=0` and after `[h0~1,2]` under seed 2. An
unstable oracle is not an oracle, so the second had to be fixed before the
differential meant anything.

Decided: one XML escaper for all four SVG writers. `graph.ts` filtered the
characters XML 1.0 refuses, `frames.ts` and `substitution.ts` each had a copy
that did not, and the block lane would have been the fourth. `src/svg.ts` holds
the one policy. No corpus program holds such a character, measured over all 241,
so the frames and substitution fixtures are unchanged.

Open: `structuralPath` drops an empty path component, so `[]` reads back as no
path rather than as one empty component; the two spell one key and nothing tells
them apart. No cell is spelled that way and the Python does the same, so it is
recorded on the function rather than changed, which would make the editor's own
reader of that grammar a third spelling.

Tried: `bind! &mettagrapher (new-space)` then `!(add-atom &mettagrapher ...)` to
put settings equations in a named space -> `(get-atoms &mettagrapher)` answers
`()` and `spaces()` does not list it. pymetta answers the same, so this is not a
metta-node gap: the idiom is a space HANDLE, `engine.space(name)`, written to
directly. metta-node's `Space` has `add(...atoms)`, `clear()`, `has`, `runOne`
and the async ask doors, and no `run(source)` and no `drop()`; the Python's
`configuration.run("...")` becomes `space.add(...forms.map(parse))` and
`configuration.drop()` becomes `clear()`, since `release()` is not the same
thing. `evalStatus(term, space)` evaluates in that space and answers
`value:graph`, `value:320` for a computed one, and `empty:none` for a setting no
equation defines, which is exactly what the exactly-one-answer rule needs.

Tried: comparing the resolved settings against the Python -> 8 differences, all
the same number: sample 4 of the DEFAULT settle curve,
`0.0582565560515946` against `0.05825655605159471`. `Math.exp(-0.24375)` is
`3fe913ef7bd2cd8f` under CPython's libm and `3fe913ef7bd2cd8e` under V8, one unit
in the last place apart; `cos` and `sin` agree at all 65 samples and `exp` agrees
at the other 64. The curve is a constant of the design rather than a
computation, so it is written out as its samples and a test holds the table to
the law it states. 0 differences after. This is the same move a compiler makes
when it ships a table instead of calling libm: a value that must be identical
everywhere cannot be derived from a function no two runtimes round the same way.

Decided: an override that was not given is `undefined` and one that is `null` is
a value, so `framesPerStep` can be set back to automatic. The Python dropped
`None` along with "not given" and could not say it. `SettingsOverrides` spells
each field as `T | undefined` rather than using `Partial`, because under
`exactOptionalPropertyTypes` an omitted property and one written `undefined` are
different types and a caller building overrides from flags has the second.

Open: the Python names `&mettagrapher` in two refusals whatever space is being
read, so reading `&pg-settings-7` reports "&mettagrapher settings must be
equations". The port leaves the space out of those two rather than naming the
wrong one.

Decided: the region layer comes out of `anim.py` as `src/regions.ts` rather than
waiting for the rest of the orchestrator. It is pure over `ReductionFrame`, it
is what `stageProgram` was written to be fed, and both lanes have to get the
same answer from it, so it is a boundary rather than a slice. `programRegions`,
`regionsOf`, `regionOf`, `fannedCells`, `fanFrames`, `cellsOf`, `focusSlots`,
`activeSlots` and `cellOrder` moved together; the payload builders, the tray,
the stage fitting and the drift pass stay in `anim` and still need porting.

Checked before porting: `_regions` iterates a SET of keys, and its `inner` and
`seen` lists are built in that order, so the Python's hash randomisation could
have decided the answer the way it decided `_identities`. It does not: every
list is sorted before it is used, and `parents` is built from an ordered walk.
Deterministic as written.

Tried: feeding `programRegions`'s answer straight into `stageProgram` for all 14
cases -> accepted, every one. That is the composition `anim.block_stage` makes
and the reason both lanes read one function; the test now makes it rather than
assuming it.

Decided: the answer belt is `src/tray.ts` and it owns the `Tray` and `TrayItem`
types, which were declared in `frames.ts` beside the code that DRAWS them.
`frames.ts` keeps `traySvg` and `interpolateTray` and imports the types. One
module builds a thing and another draws it; the type belongs with the builder.

Found while porting: `_tray_view` puts an answer on `rows[min(lane, lanes - 1)]`,
and Python reads a negative index from the END, so an answer claiming lane -1
quietly landed on the last track drawn. The port refuses a lane that is not a
whole number of at least 0. Not reachable from a real trace, where a lane is an
observed completion position, and refusing it is still right: there is no last
track for an answer that says it came off track -1.

Found while porting: `src/index.ts` had not been widened as modules landed, so
`blocks`, `regions`, `settings`, `svg`, `field` and the belt were reachable only
by deep import. Widened, with three names disambiguated: the block lane's
`DEPARTURE` and `leaving` are `BLOCK_DEPARTURE` and `blockLeaving` beside the
graph lane's, and `field.Region`, which is the box TREE, is `RegionNode` beside
`frames.Region`, which is one drawn record.

Found while porting `variables.py`: writing `${head.id} ${node.name}` as the
group key came out of the editor with a literal NUL where the space was, which
is the third time that byte has appeared in a template literal in this port. The
gate added this morning caught it. Replaced with `JSON.stringify([id, name])`,
which is injective for any pair of strings where joining on a separator is only
injective while no id can hold the separator, so this is the better key anyway.

Decided: the package names the EDITOR's `Viewport`, because that is what the
Python's `__all__` names; `frames.Viewport`, which is the box a frame is drawn
in, is `FrameViewport` on the public surface. The editor's zoom bounds are
`VIEW_MIN_SCALE` and `VIEW_MAX_SCALE` beside `field.MIN_SCALE`, which is the
node-size floor and a different quantity entirely.

## 2026-09-05, later

Corrected: the MeTTaScript commit `a9a5e7f0c0db3da26af244ba8dcc4762bae8560a` that
six Python modules cite DOES exist. It is the HEAD of `/home/user/Dev/MeTTaLingo`
on the local branch `feat/one-substrate-symbols`, whose origin is
`MesTTo/MeTTaScript`; no remote branch contains it, which is why
`gh api repos/MesTTo/MeTTaScript/commits/<sha>` answers 422 and why the
`github.com/.../blob/<sha>/...` URL cannot resolve. The earlier entry today
called it nonexistent, which was wrong: what is wrong with the citation is its
URL form, not its commit.

Measured, because repointing at a published commit is not free: at that commit
`geometry.ts` and `animate.ts` are blob-identical to the published
`264b8412...` and `93aa0404...`, so those two citations in `src/blocks.ts` are
correct as they stand. `layout.ts` is NOT: the unpublished blob `83cb659175ae`
has `|->` in `LAMBDA_LIKE` where the published `8d7567118f64` has `\`, and
`|->` is what the Python and this port implement. That one citation now names
the checkout, the commit and the blob, and says the commit is unpublished.

The finding about `roundedRectPath` is unaffected and stands: the cited commit's
own `roundedRectPoints` has `lpull: 0` at its first point, where the Python has
the roundness constant, so that divergence is the Python's and the port keeps it
because the Python is the oracle.

## 2026-09-05, the reduction lane

Measured over PeTTa's 241 example programs, `src/reduction.ts` against
`pettagrapher/reduction.py`, by `./ai-tmp/port/reduction-sweep.sh` and
`python3 ai-tmp/port/compare_reduction.py`:

              identical   still differs   engines already differ   nothing
    before          152              68                       20         1
    after           187              33                       20         1

Tried: attributing the gap to the port -> 20 of the 68 were the HARNESS. The
Python probe stopped walking a program after a call whose real run refused, where
`anim.program_reduction` carries on, so the oracle was reporting fewer calls than
the library it stands for. Fixed in the probe.

Found, and each is upstream: the tracer stays armed when a traced program
abolished a wrapped predicate, because `metta_trace_unwrap/1` catches an error
and not a failure; `engine.spaces()` throws on a space whose name has no
ampersand and then lists nothing at all; `speculate` rolls back but runs its goal
as `once`, so there is no rolled-back host callback and two corpus programs'
dual functions and memo tables survive an analysis channel; and `MeTTa.self` is
the engine root where pymetta gives each engine a private space. All four are in
`ai-notes/ai-issues.md`.

Found in the port itself: the isolation restore ran INSIDE `engine.limits`, so
`Space.clear` on the scratch could exceed the analysis inference bound and the
resulting `AggregateError` is not a `MettaError`, which turned one channel's
refusal into the whole call's. 33 calls.

Decided: one more host spelling is normalised, the sixth. The two bindings word
the SAME 2,000,000-inference bound stopping the same walk differently. The bound
itself is kept in the normalised form, so a different bound is still a
difference. It accounted for 8 programs.

Isolation fidelity, the same evidence read a different way -- a call the harness
runs clean in the program's own space and the same side's isolation refuses:

                     isolation refuses a clean call   programs
    Python                                      100         21
    TypeScript                                   37         14

Two Python defects proved rather than reproduced: `isolated` copies base atoms
with `Space.add`, so an equation body's `&self` resolves to the engine root and
`(children-of tom)` answers in the base and not in the isolation; and
`_bound_values` misses a hole that stayed a hole when the engine renamed it,
carrying one binding into two positions.

## 2026-09-05, the stage pass

Tried: comparing `src/stage.ts` against `anim._stage` at the default packing
effort -> 8,986 differences. Two causes, and only one of them was a defect.

`_fade` scales `borderOpacity` as well as the three colours, on the line after
the three; the port had the colours and not the opacity, so every receded node
kept a full-strength outline. Fixed.

The rest was the PACKER, and the measurement that settled it is worth keeping:
at `effort: 0` the two sides agree to the last digit -- every centre, every zoom,
the stage -- and at the default effort they place five sibling space regions
differently. That is the divergence `ai-tmp/ai-field-notes.md` already records:
there is no CP-SAT for JavaScript, and the sequence-pair local search that
replaces it searches differently. It is not a defect in this port, and the
instrumentation says so: identical steps, identical boxes, identical anchors,
identical regions in, different centres out.

Decided: the differential compares at BOTH efforts and asks different things of
each. At effort zero, everything, exactly; that is what says the port is right.
At the default effort, which box each form is in and which boxes are drawn --
both of which agree on all 7 runs -- and the stage size as a BOUND rather than an
equality, because a smaller stage draws the program larger and the port must be
no worse. It is within 0.02% on two runs and 12% better on one.

Tried: asserting that every node sits inside the box its cell was put in -> it
does not, and `_hugged`'s own comment says why: a box is clipped to the room it
was allocated, so a form that overflows its container is inside no box by
GEOMETRY, and guessing the holder by containment finds nothing to hold 904 of
2,794 forms. That is exactly why the holder map travels with the frame. The test
now asserts what is true: the box a cell was put in is one that is drawn.

Fixed along the way: `src/reduce-isolation.ts` and `src/reduce-walk.ts` each pin
a source to a commit of the PeTTa engine repository without naming it, so neither
resolves against this one. Both now say which checkout.

## 2026-09-05, the payload layer

Decided: the record freezes what each function DECIDED, not what it echoed.
`propagationTrails` returns its input with trails added, `compacted` returns it
with names replaced, and `playerPayload` returns its inputs inside a fixed
envelope, so storing all three answers stores the same graph frames three times:
4.5 MB where the decisions are 64 KB. The record holds the trails by where they
were added, the two rename tables, and the envelope; and the test asserts the
IDENTITIES that make that complete -- `playerPayload` returns the same objects it
was handed, `compacted` changes names and no geometry, and adding a trail changes
no other field of any record. That is the same idea `boxMarks` uses: only the
differences travel.

Found: `_safe_json` uses `ensure_ascii=True`, so `é` goes on the wire as
`\u00e9` and an astral character as its two surrogates. `JSON.stringify` emits
them raw. One difference in the comparison, and the reason it matters is that the
payload is embedded in a `<script>` in a document that may be served in any
encoding.

The cases are captured by spying on `anim.frames_in_program`,
`anim._propagation_trails`, `anim.compacted`, `anim._player_payload` and
`anim._lane_count` while `frames_payload` runs, so they are what the real
pipeline produces. `a value carried through two rewrites` is in the set on
purpose: it is the one case with a propagation trail, and the test refuses to
pass if no case in the record has one.

Open: `framesPayload`, `tracePayload` and `reductionPayload` are the three
entries that tie this to the two builders being ported in parallel --
`reductionGraphFrames` and `blockStage` -- and land when those do.

## 2026-09-05, the request checks

Found: `JSON.parse` cannot refuse a repeated field. Python's `json.loads` takes an
`object_pairs_hook` that is handed every key as it is read, which is how
`server._strict_json` refuses a body naming one field twice; `JSON.parse`'s
reviver runs after each object is built, with the duplicate already collapsed to
its last value. `src/requests.ts` reads the duplicate off the TEXT instead,
tracking brace depth and treating a string as a field when the next non-space
character is a colon. The test covers what that reading has to get right: a colon
inside a string, a brace inside a string, an escaped backslash before a quote,
and an escape that spells the same key two ways.

Tried: refusing a body that is not an object with its own message, before
checking its fields -> two differences. `_empty_request` and `_example_request`
each refuse BOTH with one message, because both are a client that did not send
this request at all, and that is what a client is told. Matched.

## 2026-09-05, the graph lane's frame builder

Decided: the comparison is against the Python with ONE line of `field.py`
recompiled -- `settle`'s separation constraints, which drop an active form below
the settling floor and which `src/field.ts:1284` already repairs. A hyperpose fan
has five active forms below that floor and the unrepaired Python stacks all five
at the middle of the box, so 46 values of that run differ for a reason that
belongs to the layer below this one. The probe applies the repair in the module's
own namespace, touches nothing on disk, and reports what it moved, so the one
deviation from the stock Python is measured rather than described.

Tried: comparing the ten runs against the unrepaired Python -> 46 differences, all
of them coordinates, all of them in the one hyperpose run. Repairing that line and
rebuilding -> 0.

Found: `_tree` recovers an edge's two ends by splitting `edge["key"]` at its first
`>`, and a key can hold one. A stored form's slot is named for the form, so
`(= (fact $a) (if (> $a 0) ...))` puts a `>` in every key of that form: the split
names no node, the edge is dropped, and every node reads as a root. 4,097 edges
over eight of thirty sampled corpus programs; 416 of 765 on `!(fact 3)` alone.
Nothing changes because a stored form is identical in every frame that draws it,
and two leaves always pair, so pairing its nodes one at a time reaches the same
assignment as pairing the tree whole -- 0 values differ over those thirty programs
and over all ten captured runs. The port reads `edge.a` and `edge.b`, which the
frame already states and which `_rekey` already maintains for the renderer;
`anim.py` is left alone because the Python is being deleted.

Tried: capturing `!(collapse (hyperpose ((+ 1 1) (+ 2 2))))` twice -> 8 frames and
then 9. The branches run concurrently and the answers arrive in completion order,
which the form's own contract allows. A capture that moves is not an oracle, and
the copy of the fixture the TypeScript reads is made before the probe runs, so a
rewritten record is compared against a stale one. The probe now replays a record
already in the fixture, takes `--recapture` to replace it, and still runs the
pipeline every time so it can say when a fresh capture no longer matches.

Found: a case replayed from a record has not been through `program_reduction`, and
that is where the Python asks the engine what it calls each head it knows. Without
it `add-atom` is a plain symbol rather than a control form: 192 differences, every
one of them a role and its three colours. The record file teaches the engine once
before the first build.

Decided: the passes below the builder write into the frames they are given, the
way the Python's do, and the builder is what promises it answers frames it made
itself. Half of them exist to correct a position another pass decided, so copying
at each step would be five copies of every frame for no gain. The test holds the
promise that matters: the semantic frames come back unchanged, the same run built
twice gives equal frames, and not one frame or node object is shared between them.

Found: no corpus program at packing effort zero makes the camera focus. The stage
is magnified until the drawing fits, so the whole-drawing fit never falls below
`FOCUS_BELOW` and `_acting`, the framing a frame with nothing active holds, and
the centring `_kept` does for a form wider than its box are all unreached by the
captured runs. Two frame sets written by hand cover them, run through `_anchored`
and `_fitted_cameras` in both languages. Line coverage of `src/graph-frames.ts`
went from 95.66% to 99.71% with 100% of its functions.

Open: `bindingGroups`, `BindingGroup` and `propagationTrails` now exist in
`src/graph-frames.ts`, `src/payload.ts` and `src/animation.ts`, because all three
builders need them. The dependency runs one way -- `framesPayload` calls
`reductionGraphFrames` -- so the copy in `graph-frames.ts` is the one to keep.

## 2026-09-05, the block lane's animation

Found: `_block_animation` never passed `pacing.camera_release` to `block_stage`,
so the block lane's camera ignored a setting the graph lane obeys. The parameter
exists on `block_stage` and both callers leave it at its default. Fixed in the
GIF lane. `frames_payload` has the same omission and is left for the payload
track, so the player and the GIF now disagree at a non-default release; at the
shipped 1.06 they agree because every captured pacing carries exactly that.
1,282 of 2,026 frames move at 1.5.

Decided: the oracle REPLAYS a frozen capture rather than re-capturing every run.
`hyperpose` is real concurrency, so two captures of
`!(collapse (hyperpose ((+ 1 2) (+ 3 4) (* 2 5))))` gave 253 frames and then 225:
the branches answer in whatever order their threads finish. Re-capturing per run
would compare the port against a Python that had drawn a different program.
`--capture` re-captures deliberately; three consecutive replays are identical.

Tried: replaying the frames without teaching the palette -> 311 of 2,026 frames
differ, all of them `bind!`, `add-atom` and `superpose` drawn as plain symbols.
`analysis.prepare` reads the engine's head surface once per runtime before
anything is drawn, and the port has no `prepare` yet, so the record module does
`learnHeads(engineHeads(engine))` and `learnTokens(readerTokens(engine))` itself.
Both hosts classify every head these programs use identically, so the eleven-head
difference the analysis line records does not reach this layer.

Found: five expressions measure a travelling value in UTF-16 units where the
Python counts code points -- `src/substitution.ts` 464, 466, 858, 892 and
`src/frames.ts` 232. `(= (hold $x) (kept $x))` `!(hold <three astral glyphs>)`
draws the pill 40.80 units wide in the Python and 69.08 in the port, and 50 of
that run's 141 frames differ. Correcting all five leaves the whole suite green,
483 of 483 when it was measured. Not corrected in that change, because neither
file belonged to it; the astral case is out of the fixture until they are, and
`ai-tmp/port/animation_py.py` carries the entry to add back.

Tried: `!(superpose (a-longer-answer-name-one ... -eight))` as the run whose belt
has to hide answers -> it hides nothing. The stage grows to 2136 units to hold
the widest answer, the belt window grows with the stage, and eight answers then
fit with room to spare. Twenty-six one-letter answers came within 8 units of
overrunning and hid two in isolation but none inside the capture, where earlier
programs leave the engine wider. What overruns reliably is a NARROW call with
many answers: thirty stored `(item x<n>)` atoms matched by
`!(match &self (item $x) $x)` draws `+8 earlier`. The long-answer program is kept
under its own name, because growing the stage to 2136 and then coming back down
to 1723 for the pixel budget is worth a case of its own.

Decided: this layer reports no arrangement difference, unlike the stage pass.
There is no packer in this lane -- neither `blocks.py` nor `blocks.ts` imports
one, and `stageProgram` flows its rows deterministically -- so effort 0 and the
shipped effort 2 draw the same 2,026 frames on both sides. Recorded as four
byte-identical documents rather than as an argument, through
`--pack-effort 0` on each probe.

## 2026-09-05, code points against UTF-16 units

Found: five expressions measured a travelling value with `String.length` where
their Python counterparts use a bare `len` -- `src/substitution.ts` 464, 466,
858, 892 and `src/frames.ts` 232. The block lane's own width formula is
different and deliberately so: `layout.text_units` encodes to UTF-16 on the
Python side precisely to match `String.length`, so every `.length` in a width
formula has to correspond to a `text_units` and these five corresponded to a
`len`.

Decided: one named function rather than `[...text].length` at five call sites.
`codePoints` sits beside `textUnits` in `layout.ts`, so the two counts are one
decision in one place and the comment that tells them apart has one home.
`animation.tokenWidth` had already spelled the spread inline and now calls the
same function.

Tried: adding a run that binds three astral glyphs to the animation record ->
0 differences with the correction, 50 of that run's 141 frames different with
one of the five put back. The record's other thirteen runs are unchanged, which
is what `--capture-only` is for: a full re-capture rewrites every case and
`hyperpose` is real concurrency, so it would move a record the rest of the
comparison is pinned to.

Open: no other `.length` in a width formula was checked against its Python
counterpart line by line. The five were found by running a program that binds an
astral value, which is the only input that tells the two counts apart.

## 2026-09-05, the drawing in a browser

Goal: one file a `file://` document can run, because `editor_page` answers a
self-contained page and a `file://` document cannot load ES modules. That is the
whole reason the Python keeps a second renderer as 2,570 lines of JavaScript in
a string.

Decided: `esbuild` 0.28.2, pinned exactly, as a devDependency. It compiles
TypeScript, it tree-shakes, it emits an IIFE with a global name, and it reports
a `metafile` naming every input, which is what lets the boundary be CHECKED
rather than described. The pattern of asserting over `metafile.inputs` was taken
from a bundle-boundaries contract test in the wild
(github.com/shlokkhemani/rabbithole, `test/contracts/ui-bundle-boundaries.test.mjs`).

Tried: bundling `src/index.ts` for the browser -> 15 resolution errors. The
corpus reader wants `node:fs`, the rasterizer wants `@resvg/resvg-js` and a
`.node` binary, and `metta-node` wants `node:fs`, `node:module`, `node:path`,
`node:url` and `node:util`.

Found: the last of those is not tree-shakeable, because esbuild resolves every
import of every REACHABLE module before it shakes anything. So a module that
merely imports one atom class drags metta-node's whole graph in.

Found: `metta-node` re-exports its atom classes from its main entry only, and
that entry reaches 48 modules including `dist/engine.js`, whose
`require("swipl-wasm/dist/swipl-node")` is the browser blocker already recorded.
`dist/atom.js` -- where the classes live -- reaches three modules and one Node
import, `node:util`, used once for `inspect.custom`. There is no `./atom` in the
package's `exports`. Two shims under `tools/browser/` stand in for the two
upstream changes that would remove them, each naming the change that deletes it.
They are the only reaches past a package boundary in the port.

Tried: bundling each module on its own to see which ones a browser can hold ->
26 of 38. The five that mattered -- `settings`, `stage`, `payload`, `animation`,
`graph-frames`, which is the drawing pipeline -- were held out by ONE import of
ONE constant: `settings.ts` read `DEFAULT_MAX_EVENTS` from `reduction.ts`, and
that pulled the reducer, the engine, `acorn` and five Node builtins behind it.
Moving the constant down to `reduce-model.ts`, which both sides already import,
took it to 31 of 38. The four still out are the corpus reader, the request
checks, the rasterizer and the barrel, and they are out for reasons of their own.

Decided: `src/browser.ts` holds the export list and `src/index.ts` is
`export * from "./browser.js"` plus the six modules a browser cannot hold. One
list rather than two, and a name on one surface is the same name on the other.
`export *` was only possible because `browser.ts` resolves the renames first;
star-exporting the modules directly would have dropped every colliding name
silently, which is what ESM does with an ambiguous star export.

Found: `package.json`'s `browser` field fires for the package's OWN files, which
is what `src/host.ts` claimed and nothing had tested. `host.browser.js` is in the
bundle and `host.default.js` is not. The bundler re-roots the map against the
tree being bundled, because esbuild matches the key against the path under the
package root and a build to a scratch directory would otherwise miss it.

Found: esbuild already writes `</script>` as `<\/script` in a string literal --
but only under `platform: "browser"`; `node` and `neutral` turn it off [esbuild
CHANGELOG 0.12.5, and the 2022 note adding `--supported:inline-script=false`].
It does NOT touch `<!--`, which opens a comment in a script and cannot be
rewritten blindly. So the bundler refuses a bundle carrying either: the first
check says the platform is still browser, the second is the one that does work.
Proved by putting each into a reachable string -> the build failed and named the
position and the surrounding text.

Tried: breaking each check. Adding a module that reaches the reducer -> esbuild
refuses by name. Removing the `browser` field -> refused, host.default.js would
be bundled. Pointing the field at itself -> refused on `node:fs`. A `<!--` in a
drawn string -> refused, in both the readable and the minified output.

Verified: the page opened as a FILE by Chrome redraws all 30 frames of
`test/fixtures/frames.json` exactly as the Python drew them.
`node tools/browser-page.mjs --check` is that run, and it fails rather than
skipping when no browser is found. Breaking `graphFrameSvg` by one unit of
height gives 0 of 30; restoring gives 30 of 30. `npm test` makes the same
comparison with the bundle loaded in a `node:vm` context where `require`,
`process`, `module`, `Buffer` and `__dirname` are all undefined.

Open: `editorPage` will want the same inlining, and the escape it needs lives in
`tools/browser-page.mjs` today. One home when the editor lands.

## 2026-09-05, what the page was playing

Found: the first version of the browser page played `test/fixtures/frames.json`,
which is the INTERPOLATION layer's own case set -- two or three nodes and one
step, drawn in the top-left corner of an 800x440 canvas. It is the right fixture
for testing `interpolate`, and as an animation it is two dots fading. The page
described itself as redrawing "every frame of the reference fixture", which was
true and told the reader nothing about what they were looking at.

Decided: the page plays what the tool actually draws. `reduction_graph_frames`
needs atoms, so it stays on the Node side and its frames are captured; the page
does what a player does with them -- prepare each frame, walk the transition
samples, interpolate on the progress and settle laws, draw the SVG -- which is
`raster._graph_animation`'s loop after the frames are built. Three programs, 48
frames, 736 drawings.

Tried: embedding the drawings to compare against -> 25.7 MB. The page carries one
digest per drawing instead, FNV-1a over the UTF-8 BYTES with the byte length in
front, and three whole drawings per run as exact anchors. Bytes rather than
characters because Python counts code points and JavaScript counts UTF-16 units,
which is the same distinction `codePoints` exists for. The gate still compares
all 736 as whole strings, because it has the Python beside it and nothing has to
fit in a file.

Verified: 745 of 745 over `file://` in Chrome, and the same comparison in a
`node:vm` context with no `require`, `process` or `module`. Capturing the three
runs twice gives byte-identical fixtures; none of them uses a hyperpose, which
is the form that does not reduce the same way twice.

## 2026-09-05, answering the way Python answers

Found: `graph.ts` read a visual directive's number with `Number`, the same
defect the mapper answers had. Reading it the JavaScript way takes `0x10` as 16,
`0b101` as 5, `0o17` as 15 and `""` as 0, all of which `float` refuses, and
refuses `1_000` and `\u0661\u0662\u0663`, which `float` reads as 1000 and 123.
`(size heat 0x10)` drew a node at 16 where the Python refused the program.

Decided: one `pythonFloat` below both callers rather than the grammar twice.
`graph.ts` cannot import `requests.ts` -- that would pull the corpus reader and
its `node:fs` into the browser bundle -- so it had to live lower down, and that
is what made a home for the cross-language answers worth having.

Tried: matching Python's `float` exactly -> it accepts ANY decimal digit, not
just `0` to `9`, so `\u0661\u0662\u0663` is 123 and mixed sets are fine.
JavaScript exposes `\p{Nd}` as a predicate and not as a value. Checked over all
1,114,112 code points with `unicodedata`: 71 maximal runs of `Nd`, every length a
multiple of ten, every digit equal to its distance from the run's start modulo
ten, longest run 50. Five digit sets are immediately adjacent to another --
`1d7ce`, `1d7d8`, `1d7e2`, `1d7ec` and `116d0` -- so walking down to the first
non-digit and subtracting is wrong on its own and the modulo is what makes it
right. Derived from the runtime's own tables rather than tabulated, so it stays
true as Unicode grows.

Found, by building a differential for visual directives: four refusals differed
only in how they NAME the value. The Python writes `{name!r}` and the port
interpolated the bare text, so `unsupported visualization directive size-by`
against `... 'size-by'`. A refusal is compared by its message -- the exception
class differs between the languages -- so that is a difference a client sees.

Tried: auditing the whole port for it. Normalising every message on both sides
by replacing its slots with a marker pairs 201 of the Python's 389 messages with
a port message of the same shape; 36 of those pairs quote in Python and not in
the port, which is 20 distinct sites. Two more say MORE than the Python: an
activation glow names the value where the Python names none, and node
coordinates were refused one axis at a time where the Python refuses the pair
and names neither.

Decided: one `pythonRepr` for all of them, with an optional `float` for the
sites where the Python has already converted. `repr` of a string is quoted --
single quotes unless the string holds one and no double quote -- and `repr` of a
float is not JavaScript's spelling: Python goes exponential outside
`-4 <= exp <= 15` where JavaScript goes outside `-6 <= exp <= 20`, writes at
least two exponent digits, always leaves a fractional digit, and spells the
three non-finite values `inf`, `-inf` and `nan`. Verified against CPython over
473 strings, including 450 random ones across the BMP and the astral planes, and
185 floats: no differences.

Open: `motion.ts` names the value a progress policy answered by the ATOM's text
where the Python names it with `repr` of the host value it got back. The two
agree for a plain number and part company for one the engine spells differently;
no differential reaches it, so it is left as it is and written down here rather
than changed on a guess.

Decided: `src/python.ts`, not `field.ts`. `compareText` and `roundHalfEven` were
in the packer because the packer needed them first, and ten modules now ask for
one of these four. The alternative was `color.ts` importing the arrangement
solver in order to quote a name in an error message.

## 2026-09-05, one bindingGroups

Decided: `regions.ts`, not `graph-frames.ts`. Three tracks ported the same
function within a day of each other because all three builders need it, and the
two recommendations that came back pointed at different lanes. Neither lane is
right: `animation.ts` importing `graph-frames.ts` would pull the whole graph lane
into the block lane, and the reverse is a cycle. `regions.ts` is below all three
and already answers the neighbouring question -- which cells a frame shows -- so
this one, which two cells a match moves between, belongs beside it.

Kept the copy that guards. Two of the three name the cell at an index and refuse
by name when a match points outside its own frame; the third indexed straight in
and would have answered a group whose two ends are `undefined` and whose values
were then routed nowhere. Removing the other two also made four imports dead in
each of the three files, which is the sign that they were only ever there for the
copy.

## 2026-09-05, the program walk

Decided: `program_reduction` becomes `src/program.ts` with the private helpers
it stands on -- the field, the space each slot belongs to, the belt's status
line, the per-space read cache, and which spaces get a box -- and `store_forms`
beside them rather than in `serialize.ts`, so the change stays inside the files
this track owns while `src/workspace/` is being written. It moves back when
`prepareSourceQuery` lands.

Found, in the Python: `program_reduction`'s `stored()` counts this library's own
reduction scratch among the spaces it photographs before and after a call, and
`reduction.isolated` mints that scratch DURING the first call. So the two
photographs always differ on the first call of every program, `ran(form)` is
skipped, and that call's writes never happen: `!(add-atom &self (learned 7))`
followed by `!(match &self (learned $v) $v)` answered `True` and then nothing,
where the function's own docstring says running the call is what puts the atom
in the field. The port excludes every space the engine or this port owns; the
oracle applies the same one-line repair in its own namespace, the way the frame
builder's oracle repairs `field.settle`, and reports what it moves: 23 values of
one program and inert on the other fourteen.

Found, in the port: `reductionTrace` mapped the reduction scratch back to the
CALLER's space name. `rehome` had made `&self` and the caller's space the same
thing on the way in, so the inverse has to choose, and the caller's name is the
wrong choice: a program run in `&pg-program` was drawn calling
`(add-atom &pg-program (learned 7))` for exactly the frames in which that call
was running, while the same call waiting its turn beside it still said `&self`.
It maps back to `&self` now. 6 differences over two of fifteen programs before,
0 after, and the identity for a caller that passes no space, which is every
reduction the corpus sweep and the reduction fixtures record.

Decided: `bounds` is folded into the options as one callback rather than left
out. Both Python callers pass it and both pass the same thing -- their own
settings resolver, run again between calls -- so a program that writes
`(= (setting evaluation max-steps) 3)` configures the calls that follow the line
that wrote it. A case proves it end to end: the call before the directive draws
32 frames and the call after it draws 6.

Decided: the answer carries what reaches the TRAY rather than the Python's list
of queries. The queries are three lines of already-exported surface --
`queryIndexes`, `tracedClaim`, `headIndex` -- and the tray is recoverable only
from the last frame's belt.

Tried: comparing the walk against the Python over 15 programs -> 0 differences,
137 frames and 19 answers, with both sides pinned to the same engine commit. No
case uses `hyperpose`: it is real concurrency, and a walk cannot be replayed from
a frozen capture the way the block lane's animation is, because running the
program IS what is being compared.

## 2026-09-05, one drawing of the block lane at a time

Decided: `blockPlan` and `blockDrawing`, with `blockAnimation` as the two
together. The seam is what depends on the run against what depends on the index,
and the old loop already respected it: it read `primitives`, `regions`, `belts`,
`views` and `routed` at `n` and `n - 1` and never read back what it had drawn.
`src/workspace/run.ts` had already made this cut for the graph lane, so
`BlockPlan` takes `Run`'s four fields and their wording -- `count`, `durations`,
`width`, `height` -- and the workspace addresses either lane the same way.

Rejected: a store of drawings on the plan, which is what `Run.drawings` is. For
`!(fact 3)` the drawings are 12.5 MB against the plan's 2.5 MB, and holding them
is the cost the split exists to avoid; how many to keep and when to drop them is
a policy, and it belongs to whoever is showing them. Revisit if a caller turns
out to redraw the same index in a loop, where the eviction rule would be the
lane's business after all.

Rejected: clamping an out-of-range index the way `drawingOf` does. This module
refuses an empty run, a frame whose heads and terms disagree, and a match naming
a head the frame has not got; answering the nearest drawing to one the plan has
not got is the same kind of fallback. The workspace clamps its cursor before it
draws, so the refusal is only ever reached by a defect.

Decided: hold `transitionSamples` on the plan rather than work the addressing out
again from the index. The graph lane spells the same arithmetic a second time in
`between`; holding the samples keeps one spelling of when a drawing happens, and
it costs 54 characters of JSON a drawing against a drawing's 18,524 characters of
SVG.

Measured, `!(fact 3)` at the record's pacing, 32 turns as 342 drawings of
678x430: the plan 23 ms and 2.5 MB, one drawing 0.40 ms at the median over three
processes and 1,026 draws each (0.374 ms forwards against 0.355 ms backwards in
one of them), the whole animation 181 ms and 12.5 MB. The plan does not multiply
by `perStep`: at 1, 4, 11 and 24 frames a step it is 2.52, 2.53, 2.76 and
2.58 MB while the animation is 1.2, 4.6, 12.5 and 27.2 MB. On the record's
largest run, 123 turns, the plan is 13.0 to 14.7 MB and the animation runs from
6.6 MB to 159.7 MB. A plan costs what a run's geometry costs and finer sampling
is free, which at `perStep` 1 or 2 leaves the plan the larger of the two; what
holds at every pacing is that a whole animation exists all at once and a drawing
does not.

Tried: breaking it two ways to see what catches. Shifting the sample addressing
by one fails the fourteen frozen per-case digests and NOT the new
plan-against-animation test, which is right -- both doors share the code, so that
test can only catch the two parting company, and the Python's frozen answers
catch the shared path. Making a drawing depend on the one before it
(`travel * (lastDrawn === index - 1 ? 1 : 0.999)`) fails the out-of-order test,
which is the one thing only it can see.

Found: three `[measured: ...]` tags on `src/animation.ts` still named 2,026
frames across thirteen runs, and one of them said no astral case was in the
fixture. `4e614f7` added that case and changed `tokenWidth` without re-deriving
them. Re-derived: 1366 of 2167 frames move at a camera release of 1.5 rather
than the shipped 1.06 (the same 1366 on both sides), 0 of 2167 differ at packing
effort 0, and the astral run compares at 0 differences.
```
```markdown
`src/animation.ts`: the block lane's whole animation path, which is
`anim.block_stage` and `raster._block_animation` with the pacing and the bounds a
rendering falls inside. Split so a workspace can draw ONE frame: `blockPlan` does
the per-run work and `blockDrawing` answers one drawing of it by index, in any
order, and `blockAnimation` is the two together and byte-identical to what it
answered before.

## 2026-09-05, the workspace

Goal: a plane with many programs on it, each animating where it was put, each
editable, in a browser.

Found: metta-node runs in a browser. It names the Node build of swipl-wasm in
one `require` and finds its engine tree with four `node:fs` calls, and neither is
a Node requirement -- one is a module and the other is a filesystem, and a
bundler decides what both mean. `tools/bundle-engine.mjs` writes the MeTTa
Kernel tree as a 3.29 MB snapshot in the shape a published package has, which is
the branch `findEngineRoot` prefers, so the boot runs unchanged. Measured in
Chrome: `!(+ 1 2)` answers `3`, `analysis.ts` registers `unify-mod` and reads
267 heads, 4 ms per later evaluation. This was recorded here as an upstream
blocker; that note is corrected rather than deleted, because the analysis of WHY
is what the solution rests on.

Tried: drawing each program inside a bordered card, the way a window manager
does -> wrong. A program is a drawing on the plane, the way a curve is: no
frame, no plate, and the air inside its box belongs to the plane, so dragging
there pans rather than moving the program. `pointer-events` is what does it,
since an SVG shape is only hit where it is painted and a `fill="none"` plate is
never painted.

Decided: two grains, and the distinction is what the rest turns on. A STEP is a
settled state the reduction passed through, so its nodes are where they came to
rest and are the only thing that can be pointed at; a FRAME is one of the
drawings between two settled states, where everything is in flight. `editable`
is false for every frame that is not settled, which is what a reader asked for
after catching a wrong move by stepping through frames.

Decided: an edit is expressed as SOURCE and reduced again rather than patched
into the frames. At the opening state the frontier IS the program, so the edit
rewrites the source; at a later settled state everything up to there happened,
so those states are kept and the edited one is reduced onward. Editing `21` at
step 2 kept two states and turned 6 steps into 8.

Found: a frontier at a later state holds two kinds of thing, and only one of
them is a question. Asking an equation INSTANCE is asking the engine to run an
equation, and `(= (twice $a) (* 2 $a))` as a call answers with a refusal about
running `*` backwards. They are the last cells inside the focus, in `matches`
order, which is how `binding_groups` names them.

Decided: the drag lags rather than tracks, on the mass-spring model Compiz's
wobbly windows use. An easing curve cannot overshoot on release or carry
momentum through a direction change, and both are what the effect is. Measured
in the page: the card leans to 8 degrees and stretches 6% at speed, and settles
within a frame of the cursor stopping.

Tried: `will-change: transform` on every program -> a compositing layer each,
whether or not it is going anywhere. It is set while a program is moving and
taken off when it stops.

## 2026-09-05, the chrome, the plane and the sheet

Goal: a reader looked at the workspace and named five things: organise and fit
belong at the top, the zoom needs symbols, do not use emoji, the sidebar reads
as generated, and dragging a node should bring what it is joined to.
Constraint: whatever replaces them has to be an existing design, not one
invented here.

Tried: reading Desmos's own page rather than recalling it -> its zoom is a
JOINED COLUMN of square buttons at the top right of the graph, and its
expression list has no card at all: a 34-pixel numbered gutter, hairline rows,
one accent, and every option only on the focused row. Both are adopted whole.

Decided: the chrome's palette is the DRAWINGS' palette. `src/color.ts` is
GitHub's dark set already -- `#79c0ff` for a number, `#7ee787` for a form,
`#f85149` for an answer -- so the panel takes its surfaces, rules and text from
the same set instead of a second palette beside it. The accent moves from
`#7c9cf5`, which is the periwinkle every generated interface reaches for, to
Primer's own `#2f81f7`.

Tried: auditing the old sidebar against the published lists of what marks an
interface as generated -> it had six of them. Emoji as buttons; cards nested
four deep, each with its own radius, border and background; one radius
everywhere; a coloured glow around the focused item; a generic title with two
wide word-buttons under it; and every control shown on every row at equal
weight. Each is now: Lucide geometry, one flat row per program, radius only
where something is actually a box, the OTHERS fading instead of the focused one
glowing, an icon-only toolbar, and options only on the open row.
[source: developersdigest.tech/blog/ai-design-slop-and-how-to-spot-it, sixteen
patterns; world.hey.com/kostac "Spot the Slop", seven defaults]

Decided: icons are shape DATA, not markup and not characters. An emoji is drawn
by whichever font the reader's system reaches for, at a weight this page does
not choose, carrying a colour that ignores the button it sits in. `icons.ts`
holds Lucide's geometry as `path`/`rect`/`circle` tuples built through
`createElementNS`, so `dom.ts`'s rule that only `draw` parses markup still
holds. A test walks every name, and a second scans `src/workspace/*.ts` and the
page for `\p{So}` or `\p{Extended_Pictographic}` so a character cannot come
back as a button.

Found: the application was as tall as its text. `.ws` asked for `height: 100%`
of `#root`, which had no height, and a percentage against an auto height is
auto. Saying it on `#root` too was the whole fix.

Tried: the grid scaling with the zoom, which is what it did -> the reader said
it felt like moving the squares rather than passing over them, and they were
right: `patternTransform` carried `scale(scale)`, so a square grew with the
plane without bound. Rejected.
Decided: size the pattern in SCREEN pixels and only translate it, and step what
a square MEASURES through the 1, 2, 5 ladder -- d3's `tickSpec`, whose factor
comes from comparing the mantissa against sqrt(50), sqrt(10) and sqrt(2), the
geometric midpoints, so the choice is the nearest one in log space.
Measured in the page over 24 presses of the zoom buttons across the whole
range: the fine spacing stays between 16.6 and 40 pixels and never leaves it.
The fine grid fades to 0.015 at 16.6 pixels and comes back at 31.9, which is
the ladder stepping as a crossfade rather than a jump.
[source: d3-array/src/ticks.js `tickSpec`]

Tried: a picked-up node moving on its own with its immediate neighbours
following at a third of its travel -> the reader wanted the whole thing it is
joined to, deforming. Rejected: a per-node lag toward a fraction of one other
node's offset has no shape to restore, so a tree pulled by its root arrives
bent.
Decided: Compiz's wobbly-window model with its 4x4 lattice replaced by the
graph the frame already is. `springExertForces` pushes both ends of every edge
by half the error in their offset; `modelStepObject` damps by friction and
integrates one step per 15 milliseconds; the grabbed node is `immobile` and
placed at the pointer. Its constants are that plugin's own: mass 15, friction
3, spring 8.
[source: WayfireWM/wayfire plugins/wobbly/wobbly.c and wobbly.h; friction and
spring_k defaults from metadata/wobbly.xml]

Why an offset spring rather than a distance one: the constraint is the offset
VECTOR, so a connected component has exactly one shape and exactly one free
motion, sliding. Pinning the grabbed node removes it, and the only place the
rest can settle is the same shape moved by the same amount. That is a testable
claim rather than a feel, and the test asserts it.

Measured in the page, dragging `if` out of `(= (fact $a) (if (> $a 0) ...))`:
mid-drag the grabbed node is at +288.7 while nodes further down the tree trail
at +257.5 and +254.3, a 34-unit spread. On release all fourteen settle to
+288.6 within 0.4 of each other, and `(fact 3)`, which is a component of its
own, stays at 0.

Open: a region box does not follow a component dragged out of it. A region is
the boundary of a SPACE, and moving a form by hand is the reader rearranging
the picture rather than moving the atom into another space, so the box staying
is arguably right -- but it has not been put to a reader.

Found, costing an hour in the wrong place: the browser answered with fifteen
Prolog syntax errors naming five files, at lines that read as comments on disk.
The bundle had `<<<<<<< HEAD` as the second line of `engine/spaces/foreign.pl`.
`tools/bundle-engine.mjs` snapshots somebody else's working tree, and it had
caught that tree mid-merge.
Decided: refuse a file with a conflict marker rather than shipping it. The
snapshot is a build artifact of a checkout that can be in any state, and a
half-merged engine reaching a browser is a defect with no way to say so.

Found: `display: none` on the collapsed list takes it out of the grid, so the
canvas becomes the first item and takes the zero track. Measured: the canvas
went to 0 and the list stayed at 300. A zero track with the list still in flow
gives canvas 1280 and list 0.

Found: `paintEntry` bound `select` to the row on every repaint. It replaces the
row's children, not the row, so a listener stacked up per repaint. Bound once,
where the row is made.

## 2026-09-05, the pairing that crossed a box

Goal: a reader watching the recursive call said frames 32 to 42 were "out of
wack". Constraint: the port is held to the Python character for character, so
whatever is wrong has to be wrong in both and fixed in both.

Found, by rendering the window rather than reading it: at drawing 36 the
instance's leaves are stacked two to a node on top of the reduced body's nodes
-- `h1~m0.1.0.0` "3" and `h1~m0.1.0.1` "0" both at 326,94, `h1~m0.1.1.0` "3"
and `h1~m0.1.1.1` "fact" both at 413,94, `h1~m0.1.1.1.0.0` "3" and
`h1~m0.1.1.1.0.1` "1" both at 442,190. Between drawings 35 and 38 they cross
the picture at up to 220 units a frame, dragging their edges with them.

Cause: `rankedPairs` groups what may pair by `slot`, and a call and the equation
instance drawn beside it SHARE a slot -- `h1` -- while sitting in different
cells, `h1` and `h1~m0`. So the instance's `if`, `>`, `*` and `-` paired with
the reduced body's six hundred units away and travelled there. Their leaves are
excluded from ranked pairing, so each one then took the anchor rule's answer --
the first node up its parent chain still on screen -- which was its parent's new
placement on the far side.

This is the same motion `rekey` already refuses: "a call and the equation drawn
beside it share a slot and are two separate things in two separate boxes, so
pairing across them let the equation's body claim the instance's keys and fly 21
nodes two thousand units out of the rule box into the call's" [2026-09-03,
ch05/06-specializecyclic.metta]. `rekey` guards the boundary when it assigns
keys; the player did not guard it when it paired frames, so the flight came back
one layer down.

Decided: group by `cell`. Both docstrings already claimed the rule -- "two
top-level forms are independent, so a node of one never becomes a node of
another" -- and named the wrong field to enforce it. Changed in
`src/frames.ts` and `pettagrapher/frames.py` together, so parity is kept rather
than traded.

Rejected: widening the ranked pairing to include leaves. It would pair values by
nearest twin across the whole frame, which is a guess about which `3` is which,
and the reader has asked for no heuristics. The leaves need no rule of their own
once their parents stop crossing the box.

Measured, port against itself before and after: `a recursive call` 40 of 342
drawings change, `an equation firing` 27 of 169, `two spaces` 0 of 225. Only
the transitions where a call and its matched instance are both on screen move,
which is what the change is about.

## 2026-09-06, the line that blinked out

Goal: a reader said the line from `fact` to `3` disappears on frame two of the
recursive call.

Found: drawing 1 draws 13 edges where the settled frame either side draws 14,
and the missing one is exactly that line. From drawing 2 it comes back at 0.05
and creeps up -- 0.13, 0.26, 0.42 -- while both nodes it joins sit still at full
strength the whole time. Drawing 2 also holds TWO nodes keyed `h1.0`, one at
0.05 and one at 1.00, at the same point.

Cause: step 1 carries four substitution records in the `source` phase, all with
`sourceKey: "h1.0"` and `value: "3"`, because the call's argument is about to be
moved into the equation's variables. `available()` refuses to pair a node that is
handing its value off, so step 1's `h1.0` never paired with step 0's. The old one
was drawn by `sourceHandoff` -- itself turning into the token, at full strength,
which is right -- and the new one by `single`, fading in from nothing. Edges are
looked up by the arriving key, so they took the fading copy.

This is half of a defect already reported on 2026-09-02 and half fixed. That fix
narrowed the exclusion to "the transition it hands off IN", which cured the
transfer beat; the source beat itself still drew the node twice.

Decided: a node handing its value off is the same node either side of the beat
and is placed ONCE, as the handoff. The arriving copy is skipped and the handoff
placement answers for that key, so edges attach to the thing that is actually on
screen. The renderer's own header already promises a surviving node is not drawn
twice; this restores it.

Tried: asserting the two invariants over `frames.json`, the two-frame fixtures ->
they pass with the defect still in. That fixture holds no transition where a node
hands its value off, so the assertions were vacuous.
Decided: assert them over a real run instead. `player-cases.json` carries the
recursive call, which hands `3` off four times. Removing the fix now fails with
`step 1@0.1: h1.0 is placed twice` and `step 1@0: 14 lines are in both settled
frames and only 13 are drawn`, which is the report in the reader's own terms.

Open, and asked for next: the recursion does not read as a descent. The stack is
real and is in the drawing -- `(* 3 (* 2 (* 1 (fact 0))))`, four deep, unwinding
-- but the rule box lands at exactly `569,62 310x320` on all four firings, so
they look like the same event four times. The depth is NOT recorded: `focus` is
`[1,2]` and `matches` is `{path: 0, call: 0}` at every one of steps 1, 8, 15 and
22, and `rekey` has renamed the paths that would have carried it, so the redex
node is `h1.1` at three of the four. What IS exact is the ordinal of the firing:
how many matches have been made in this cell at or before this step.

## 2026-09-06, saying which firing a rule box is

Goal: make the recursion read as a descent. The stack is real -- the term grows
to `(* 3 (* 2 (* 1 (fact 0))))` and unwinds -- but the four firings looked like
one event happening four times.

Rejected: stepping the box down-right per level. 2026-09-03 already ruled on
this from the other direction: the side an equation is placed on is chosen once
per call rather than per frame, because "a cell that changes sides between
frames reads as movement the program did not make". Moving it per firing is the
same claim with a different name. Revisit only if a reader asks for the boxes to
coexist, which would make position mean something.

Found: the depth is not recorded. `focus` is `[1,2]` and `matches` is
`{path: 0, call: 0}` at every one of steps 1, 8, 15 and 22, and `rekey` has
renamed the paths that would have carried it -- the redex is `h1.1` at three of
the four. What IS exact is how many times the box has BEGUN: a box present in a
frame and absent in the one before is a new firing, and counting those over the
run gives 1, 2, 3, 4 with no inference.

Decided: say it in the label. `rule`, then `rule 2`, `rule 3`, `rule 4`. A box
that fires once is left plain -- `!(twice 21)` still reads `rule` -- because
numbering a single firing claims there is a second.

Tried: counting in `field.ts`'s `arrange`, where the boxes are built -> wrong
layer. `placed.keys()` there is the room ALLOCATION, which holds the rule key on
every turn of the run, so the box "began" once and the count was dropped as a
single firing. `hugged` is what drops a box holding nothing, and the drawn
regions are the ones that come and go.
Decided: count on the drawn regions, in the pass that already owns run-wide
facts. `firings` in `regions.ts`, called from `reductionGraphFrames` for the
graph lane and from the block plan for the block lane, so a reader switching
lanes is told the same thing.

Found, and self-inflicted: a gate run reported "the block animation, 13 runs,
269 differences". Nothing was wrong -- the gate was comparing a port rebuilt
mid-run against a Python that had not been changed yet, because the build was
run while the gate was going. Re-run on a still tree: 0 differences. Do not
build while the gate is running.

## 2026-09-06, what covers what in the block lane

Goal: a reader on block frame 35 saw a large empty box over the content, with
`(> 3 0)` and `(* 3 (fact (- 3 1)))` faintly visible underneath, and read the
cause off the picture: "its because its up higher in the z index... it should
not be on top".

Found: at drawing 34 the departing equation block -- 251x131 at translate(208.91
264), opacity 0.99 -- is the LAST shape emitted, and the arriving body sits at
translate(221 296), inside it. The progress curve starts slowly, so at the first
drawing of the step a block that is leaving is still at 0.99 and covers what
replaced it completely.

`interpolate` appends everything leaving after everything else. The graph lane
had the same defect and it was fixed: "The call that is reducing is drawn on
top. Nodes were emitted in the order they were built and a node that is LEAVING
is built last, so what the rewrite had thrown away was drawn over what it was
doing" [CHANGELOG]. The block lane never got that rule.

Tried: putting every departing block first -> wrong for a different case. Blocks
NEST and a container's fill covers what is inside it, so a leaving CHILD would
be buried by the parent it sits in and vanish rather than fade.
Decided: order by nesting depth, and at one depth put what is leaving
underneath. A key's components are its cell and then its path inside that cell,
so counting them compares nesting.

Found: this is pinned to the renderer it was ported from.
`test_the_block_transition_matches_the_renderer_it_was_ported_from` runs
MeTTaScript's own `interpolate` and compares frame for frame, and
`test_the_block_transition_matches_between_python_and_the_editor` runs the
editor's copy against the Python's. Both failed.
Decided: change the editor's copy too -- it is in this repository,
`pettagrapher/editor.py` -- so Python and the editor still agree, and declare
the divergence from the upstream renderer the way the DEPARTURE one already is.
That test now compares the rows BY KEY rather than in painting order, because
the order is the divergence, and asserts each law separately. Its departure
check paired rows positionally and had to be paired by key for the same reason.

Found: the reference's order coincides with ours on that test's fixture, which
is one level deep, so the divergence is not exercised there. Pinned instead by
`test_a_removed_container_is_painted_under_what_replaced_it`, which nests.

Open, reported and not yet done: a block whose text changes cross-fades rather
than changing its text and reshaping; a value pulsating at frame 79; a
substituted value moving at a different pace from the blob it is part of; and
the transition at 111 to 122.

## 2026-09-06, asking the run which subterm became which

Goal: a reader named four more things in the block lane and, more importantly,
the method: "you literally have metta to analyse the program for you, you can
figure out exactly which is which", then "do not use host analysis with
heuristics", then "no honest analysis or heuristics".

Tried: `pair()`'s `emerged`, which `identities` computes and throws away ->
rejected on the reader's instruction. It is a structural alignment of two trees
on the host. It is what the whole block identity model already runs on, but that
is not a reason to build more on it.

Tried: asking the engine. `engine/ext_points.pl` publishes fourteen events --
function, cache, compile and atom events -- and none of them is a per-rewrite
event naming the redex. `metta_host_dispatch_proof_step/6` is a `host_service`,
contributed BY an extension rather than a door to read, and the seam beside it
says a host may not answer these by re-walking the term. `m.trace` gives call
and exit events, which name a call and its answer but not where it sat.
So the ENGINE does not publish it.

Found: the WALK already computes it. `Successor.at` is "where inside the term
the rewrite happened", built by `visualSuccessors` and prefixed by `inside` as
the successor comes back up the term -- and `rewriteStates` dropped it, because
`PathState` had nowhere to put it. The reader was right that the information
exists; it was being discarded one layer below where it was wanted.

Decided: record it. `PathState.redex` and `ReductionFrame.redexes`, the latter
per advancing head the way `moves` already is, read with the same
`focus[0]` offset that `carryValues` documents. Verified on `!(fact 3)`: step 5
answers `[[0,[1]]]`, which is `(> 3 0)` inside `(if (> 3 0) ...)`, and step 7
answers `[[0,[2,1]]]`, which is `(- 3 1)` inside `(* 3 (fact (- 3 1)))`. Both
are exactly the subterm that reduced.

This is the foundation the remaining reports need: what stood at that path
became what stands there, stated by the run, so neither lane has to align two
trees to find it.

Open: the consumers. A block whose text changes still cross-fades rather than
reshaping; a container blinks off on an unrelated step; a substituted value
moves on a different clock from the blob it is part of; and a substitution reads
as a fade rather than a container opening to admit what is being put in it.

## 2026-09-06, dragging a form and dragging a node are two gestures

Goal: a reader on the node drag: "i am trying to move a person, but then it
moves the whole picture", and then "i am dragging your arm, and then it pulls
the rest of the body, whereas before, you would drag my arm, and it would just
stretch my arm, and my body wouldnt move". And separately: "i didnt say to drag
the whole window, i meant to drag the actual graphs, individual graphs".

So three behaviours were on the table and two were wrong. Before 5c40a38 a node
moved alone and its form stayed. After it the whole connected component
translated, because the springs constrain only the offsets BETWEEN nodes and
every rigid placement satisfies them equally -- the shape is restored, and the
shape is restored anywhere. That is the "whole picture" the reader saw. This
supersedes the 2026-09-05 entry above, which recorded the rigid translation as
the wanted answer; the condition that changed is that a reader watched it.

Decided: hold every node to where it BELONGS as well as to its neighbours.
`HOME_K` against `SPRING_K` sets how fast the pull dies away: on a chain the
displacement falls by L a hop where L + 1/L - 2 = HOME_K / SPRING_K, and 0.7
against 8 is about three quarters. Measured in the page, pulling the `if` of a
stored equation 306 units: `if` +306, its neighbours +208 and +185, the next
+124, the far `-` and its arguments +71 to +84, and the separate `(fact 3)` call
+0. The arm goes where the hand is, the body comes along less and less, and
what it is not joined to does not move.

Decided: two gestures, not one. A press ON a node deforms its form; a press
anywhere else over a form CARRIES that form, all of it, springs and shape
intact, which is the rigid behaviour with the home term left out. Only a press
over neither reaches the program itself. That is what "individual graphs" asks
for: the thing being moved is the form, not everything drawn beside it.

Found: `nodeAt` wants the point INSIDE a node's own box, which is right for
opening its editor and too strict for aiming at one -- a node group carries its
label below the shape, so the middle of what a reader sees is not always inside
it. Aiming uses a 26-unit reach; editing still uses the box.

Found: `formAt` was a second copy of the conversion from a page point to the
drawing's own coordinates, which is exactly the conversion that missed by three
nodes on 2026-09-05 when it only divided by the width. One `atFrame` now, so
that defect cannot be fixed in one copy and left in the other.

## 2026-09-06, the answer is not one of its own children

Goal: frames 297 to 304, "the left side doesnt get merged upwards, but rather,
it gets reused as the right one".

Found: `(* 1 1)` -> `1`. `pair`'s third case is a CONTRACTION to a descendant --
what `(if True X 1)` -> `X` does -- and structurally `(* 1 1)` -> `1` looks
exactly like it, so the answer inherited a child's identity and the drawing slid
that child up into the answer's place. The run knows better: `redexes` says the
whole form at that path was rewritten.

Decided, after two wrong shapes:
1. Marking every node under the redex as consumed and every node under it in the
   next frame as produced, and dropping any pairing touching either -> too
   blunt. A node inside a redex CAN survive, by being written into the body, and
   that is exactly what `_propagation_trails` reads. It took every propagation
   trail in the corpus away.
2. The same, applied before `carryValues` so the carried values are put back ->
   still wrong, because a trail can be carried by a rewrite whose `moves` is
   empty.
3. The narrow claim, which is all the report needs: the node a rewrite PRODUCES,
   at the redex's own position, may not take the identity of a node STRICTLY
   inside the form it replaced. A rewrite in place may keep the redex root's
   identity; it may not keep a child's.

Found on the way, and the reason the two implementations disagreed on 20 of 736
drawings: `replacements` -- which says, for a node that is going, what took its
place -- was built by iterating `emerges` and keeping whichever came LAST. A
whole subtree names the same origin, so the winner was decided by map order, and
map order is not preserved: the port reads that map back from a recorded run,
where it has been sorted, while the Python has it in insertion order. The two
absorbed a departing node into different nodes.
Decided: the ROOT of what replaced it wins, by its own path length, ties by
name. A rewrite glues its replacement in at one place, so that is the place,
and the answer no longer depends on an order nothing preserves.
