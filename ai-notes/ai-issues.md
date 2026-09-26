# Issues found while working

One entry per defect met in passing, whether or not it was fixed here. Newest
first. A fixed entry keeps its diagnosis, because the diagnosis is the part that
is expensive to redo and the part a port has to carry across.

## `npm ci` through a symlinked `node_modules` empties the link's target

Status: repaired, 2026-09-26. The procedure is the fix.

Worktrees here share one install by making `node_modules` a symlink to another
checkout's. `npm ci` (npm 9.2.0, Ubuntu's) run in a worktree whose
`node_modules` is such a link deletes the CONTENTS of the directory it points
at, then replaces the link with a directory of its own and installs there,
saying only `npm WARN reify Removing non-directory <path>/node_modules`. Every
other checkout sharing the target is left with an empty install. Run in
`ai-battery-0`, whose link resolved to the main checkout's install, it emptied
that install, which `npm ci` in the main checkout then restored from its own
lockfile. Reproduced on its own: a link to a directory holding one file, and
`npm ci` over an empty lockfile leaves that directory empty and no link
[tested 2026-09-26T20:51:17+10:00: ai-tmp/ai-npm-symlink-probe].

Before installing in a worktree, `rm node_modules` to drop the link, then
`npm ci`, which reuses the npm cache.

## `git add -A` swept another agent's in-flight file into a commit

Status: accepted, 2026-09-05. Not repaired, deliberately.

Two Codex workers were writing `src/field.ts` and `src/reduction.ts` in this
same checkout while I worked on everything else. Staging with
`git add -A src test tools ...` picked up whichever of their files existed at
that moment: commit `e32053f` contains an intermediate `src/field.ts` of 1,888
lines from a worker explicitly told not to commit.

Nothing was lost. The live file is 1,879 lines and its later work is uncommitted
and untouched, and the worker's probe, test and second fixture are still
untracked. History is NOT being rewritten for it: the snapshot is an early draft
of a file still being worked on, and rewriting to drop it would gain nothing and
put the worker's tree at risk.

The lesson is the staging, not the commit. In a checkout with concurrent
writers, stage the exact paths you own. `git add -A` over a shared directory
takes whatever is there, and what is there is not all yours.

## The verification gate reported green whatever happened

Status: fixed, 2026-09-05, and each fix proved by breaking something.

`tools/differential.sh` had four fail-open paths, and a gate that reports a
green line whatever happened is worse than no gate:

- `npm run build --silent >/dev/null 2>&1` swallowed a build failure, so every
  line below it measured the LAST build rather than this tree.
- The test line ran through `grep`, whose status is the grep's, so a failing
  suite exited zero.
- The four corpus lines read files from earlier sweeps and printed them as if
  fresh.
- A MISSING corpus record printed `never run` and did not fail, so the command
  could pass having looked at no corpus evidence at all.

All four are closed, and each was proved by breaking it: a bad outline exits 1
naming two lines, a missing trace record exits 1 saying NEVER RUN, and a whole
tree exits 0. Each recorded sweep now prints when it was recorded.

Trying to break it found a fifth thing, which is the point of trying. Changing
the `variable` role's fill from `#ffa657` to `#ff0000` did NOT fail the gate:
nothing compared the palette's colours. The comparison covered every role's
OUTLINE and every blend between literal hex values, and never the table those
values come from. `roleStyleRecords`, its editor aliases and `regionStyleRecords`
are in the fixture now, and the same edit fails with `4 differences`.

The counter is a bash lesson too. `WHEN=$(recorded "$file")` increments the
failure counter inside a SUBSHELL, so the first version of the missing-record
check printed NEVER RUN and still exited zero. It sets a variable in the parent
shell instead.

## The reduction port agrees on the drawing for 174 of 241 programs

Status: open, 2026-09-05. This is the measurement, not a claim that it is done.

`reduction` is the semantic core, and it was ported by a worker whose own notes
end "final build, fixture, property, and corpus verification results are filled
after implementation". That verification was never run. This is it, over all 241
example programs, one process per program on each side:

     12  identical
    162  identical but for a diagnostic's wording
     19  the engine itself already differs here
     46  the DRAWING differs
      2  one side answered nothing

The 162 are the same frames with one word different in a `missing` string:
pymetta raises `AssertionFailure` where metta-node raises `EngineError`, and the
message body is identical. That is an exception taxonomy, not a reduction.

The 19 are programs whose ENGINE traces already differ, from the earlier sweep:
the Python bridge, the missing concurrency and deadline capabilities, the
untaggable partial application, and the nondeterministic three.

The 46 are the work. `ai-tmp/port/red-drawn-differs.txt` lists them with the
fields each differs in. Several differ in the NUMBER of calls or frames, which
is the kind that changes what a viewer sees rather than what a log says.

## A refusal that names a value has to name it the way Python does

Status: found and fixed for 22 sites, 2026-09-05; one site left, named below.

A refusal is compared by its MESSAGE. The exception class cannot be compared --
a `ValueError` in Python is a `RangeError` or a `TypeError` here -- and the
message is what a client is told. So every `{value!r}` in the Python is a
contract about the message, and the port interpolated the bare value.

Found by building a differential for visual directives, which nothing covered:
the 241-program corpus sweep draws each program with the directives it writes,
and no corpus program writes a directive VALUE that tells the two readers apart.
Four of the forty cases differed, all of them refusals, all of them the quoting.

The audit that followed is worth repeating on any later port. Normalise every
message on both sides by replacing its slots with one marker, then pair them:

    201 of the Python's 389 messages have a port message of the same shape
     36 of those pairs quote in Python and do not in the port (20 distinct sites)
      2 more say MORE than the Python says

The 20 now go through `pythonRepr`. The 2 were brought back into line: an
activation glow named the value where `activation.py` names none, and node
coordinates were refused one axis at a time where `model.py` refuses the pair and
names neither.

`repr` is not `JSON.stringify` and not `String`. A string is quoted with SINGLE
quotes unless it holds one and no double quote; a float is spelled Python's way,
which goes exponential outside `-4 <= exp <= 15` where JavaScript goes outside
`-6 <= exp <= 20`, writes at least two exponent digits, always leaves a
fractional digit, and spells the three non-finite values `inf`, `-inf` and `nan`.
`src/python.ts` does all of that and is compared against CPython over 778 cases.

One thing it cannot do, stated rather than hidden: JavaScript has one number
type, so a value Python holds as the float `4.0` and writes as `4.0` is written
here as `4`. Where the Python converts before it reports -- a curve sample is
`float(value)` before its bound is checked -- the caller says so and the two
agree. Where it reports the value it was HANDED, an integral float is the one
shape this cannot reproduce.

**Still open:** `src/motion.ts` names the value a progress policy answered by the
ATOM's text, where `motion.py` names it with `repr` of the host value the engine
returned. They agree for a plain number and part company for one the engine
spells differently. No differential reaches it, so it is written down rather than
changed on a guess.

## metta-node's Node build is named directly, and a browser bundle can answer it

Status: CLOSED upstream, 2026-09-06. metta-node 0.8.0 has a `browser` export
condition and a browser build of its own: `src/platform-browser.ts` fetches the
runtime it was packed with and hands swipl-wasm's web loader the wasm and the
data, and `tools/build-browser.mjs` stubs the Node branches swipl-wasm keeps.
The five shims this section describes are deleted, and so is the 3.4 MB
JavaScript snapshot `tools/bundle-engine.mjs` wrote; `tools/bundle-workspace.mjs`
copies the package's `_runtime/` beside the page instead. Measured on the twelve
programs the plane opens with, from navigation to the last drawing: 14.56
seconds on the snapshot, 7.20 on the release [min of 4, 2026-09-06].

What follows was written when this looked like an upstream blocker, and is kept
because it is the analysis the upstream fix confirms.

The reason for moving off Python is that one implementation runs in Node and in
the browser, because swipl-wasm is the same engine either side. metta-node does
not currently reach the browser side at all.

`extensions/node/src/engine.ts:1122` is the whole of it:

    const initSWIPL = require("swipl-wasm/dist/swipl-node") as (...)

That is the NODE build of swipl-wasm, named directly, through CommonJS
`require`. metta-node's `package.json` has no `browser` field and its only
export condition is `default`, so a bundler has nothing to swap.

swipl-wasm itself already ships what is needed. Beside `dist/swipl-node.js`
there are `dist/swipl/swipl-web.js`, `dist/swipl/swipl-web.wasm`,
`dist/swipl/swipl-web.data` and `dist/swipl/swipl-bundle.js`
[checked 2026-09-05 in the installed 8.0.6]. What is missing is metta-node
choosing between them.

So the browser needs one conditional import in metta-node, or a `browser` field
mapping the module that holds it. Neither is something this repository may do:
the standing rule is to build only in pettagrapher and never edit PyPeTTa1.

What that means for the port, stated plainly rather than worked around:

- Everything ported so far runs in Node and is proven there.
- `src/host.ts` and `package.json`'s `browser` field mean nothing ABOVE the
  engine will have to change when metta-node grows a browser entry. That was
  worth doing whether or not it comes.
- Until it does, the editor cannot run the engine client-side, and the plan's
  "the editor no longer needs a Python server" does not hold yet. An editor
  built now still needs a process behind it, and that process can be Node
  rather than Python, which is most of the win.

### The resolution

metta-node names the Node build in one `require`, and the bundler is this
repository's. `tools/bundle-workspace.mjs` answers that `require` with
swipl-wasm's own `dist/swipl/swipl-bundle.js` -- the same engine with its
`.data` inlined, which is the build meant for a browser -- and answers the four
Node modules the boot uses with `tools/browser/`:

    node:module   the one require, pointed at the web build
    node:fs       a snapshot of the MeTTa Kernel tree, 135 files and 3.29 MB,
                  written by tools/bundle-engine.mjs
    node:path     POSIX path, which is the only shape the virtual tree has
    node:url      fileURLToPath over the virtual path import.meta.url is set to

Nothing about the boot is special-cased. It walks the snapshot with
`readdirSync` and `statSync` and writes every file into the wasm image with
`readFileSync`, exactly as it does from a disk, because none of that was ever a
Node requirement: it was a requirement for A filesystem.

Measured in Chrome on 2026-09-05: the engine boots, `!(+ 1 2)` answers `3`
through `evalStatus`, `analysis.ts` registers `unify-mod` and reads 267 engine
heads, and a second evaluation takes 4 ms. The workspace bundle is 13.7 MB, of
which 6.2 MB is the engine's wasm and 3.3 MB is its Prolog.

What is still true from the analysis below: the `require` names the Node build,
and there is no `browser` field or export condition to swap it. A consumer who
bundles metta-node WITHOUT this repository's plugin still hits it. The upstream
fix is the same one sentence it always was, and it would delete four files here.

Before that, the same day, measured rather than expected: the DRAWING does not
need the engine, and it runs in a browser on its own. `tools/bundle-browser.mjs` builds
`src/browser.ts` -- 33 of the port's modules, everything from the palette to the
block animation -- into one 150 KiB file that holds no `require`, no `node:`
import and nothing of metta-node but its atom algebra, and a self-contained page
inlining it redraws all 30 frames of `test/fixtures/frames.json` over `file://`
in Chrome, character for character as the Python drew them. What is still
blocked is EVALUATING a program client-side, which is what this section is
about. An editor can now draw a payload in the browser and ask a Node process to
run the program.

## metta-node's atom algebra has no browser-reachable door

Status: CLOSED upstream, 2026-09-06. metta-node 0.8.0 exports `./atom`, and its
browser build has no `node:util` import to shim. `tools/browser/metta-node.js`
now re-exports `metta-node/atom` -- the package's own name for the algebra, five
files and 24 KB against the 35 KB of the deep path it used to reach for -- and
`tools/browser/node-util.js` is deleted. What is below is what was measured when
neither existed.

Drawing needs the atom CLASSES and nothing else of the engine: `Expression`,
`Var`, `Sym`, `Grounded`, `exprOf` and `variable`, almost all of them for an
`instanceof`. 71 references across the port's drawing modules, against 383 in
the reduction lane. There is no way to ask metta-node for them on their own.

Measured over the installed package on 2026-09-05, following each `exports`
subpath through its own imports:

| door | modules reached | reaches `dist/engine.js` | bare imports |
| --- | ---: | --- | --- |
| `.` (the only one that re-exports the atoms) | 48 | yes | `acorn`, `node:fs`, `node:module`, `node:path`, `node:url`, `node:util` |
| `dist/atom.js`, which is where they live | 3 | no | `node:util` |

So the atom classes are re-exported from the main entry only, and that entry
reaches `dist/engine.js`, the module whose `require("swipl-wasm/dist/swipl-node")`
is the subject of the section above. esbuild resolves every import of every
reachable module before it shakes anything, so importing one class pulls the
whole graph in and the bundle fails on five Node builtins. `dist/atom.js` itself
is two modules away from clean.

The one thing between it and a browser is `dist/present.js:24`:

    import { inspect } from "node:util";

used once, for `Object.defineProperty(prototype, inspect.custom, ...)`, so that
`console.log` prints an atom the way MeTTa spells it. One property name.

Two changes upstream would open the door:

- an `./atom` entry in `exports` pointing at `dist/atom.js`, so the algebra can
  be asked for without the engine;
- a `browser` field mapping `node:util` to a stub, or reading `inspect.custom`
  lazily rather than at module scope.

Until then, `tools/browser/metta-node.js` and `tools/browser/node-util.js` stand
in for both, each naming the change that deletes it. They are the only two
places the port reaches past a package boundary, `tools/bundle-browser.mjs` is
the only thing that resolves them, and the bundle refuses to be written if
anything else of metta-node gets in: the check names `dist/atom.js`,
`dist/errors.js` and `dist/present.js` and rejects the rest.

## metta-node cannot be handed a file from memory, so a browser loses analysis.pl

Status: half closed, 2026-09-27. TSMeTTa 0.0.1-alpha.2's
`registerProlog({ source })` takes a Prolog file's text, and both hosts now
register `analysis.pl` from its bundled text (`2fb4d15`), so the browser reads
literals by the engine's own reader classes. The relative-import base is still
missing, and now in Node too: TSMeTTa gives `run` and `trace` of source text no
directory its relative imports resolve against, `relativeTo` went because it
had done nothing since the port (`0882bcf`), and the CLI exits 1 on a program
importing a sibling by a bare name. The account below is why it was open.

The port's browser host has to put this package's two engine sources where the
engine can read them, because swipl-wasm's filesystem is virtual. One of them is
fine: `analysis.metta` is ADDED to the analysis space as atoms, so it needs no
file and the matcher works in a browser exactly as it does in Node.

`analysis.pl` cannot be. `import_prolog_functions_from_file` takes a PATH, and
metta-node's `Engine` exposes `mount(hostDir, virtualDir, keep?)`, which READS A
HOST DIRECTORY, and nothing that writes bytes into the engine's filesystem from
memory. `writeFile` and `mkdirTree` exist but are members of a private
`EmscriptenFS` interface, not of `Engine`; the full public member list is
`callingSpace capabilities closed decodeAtom decodeEvent dispose drainOutput
drainStderr encodeAtom encodeValue engineCounters hostValues journals
knownSpaces mount nextWatchId once operation operations provide rawResume
rawStep rawStop read refusals register roundTrip scopes start text unregister`
[checked 2026-09-05 against `dist/engine.d.ts`].

`Engine.register` is not the way round it: it takes a host OPERATION, a
TypeScript function callable from MeTTa, and the three predicates in
`analysis.pl` each read a Prolog-level surface that a TypeScript function cannot
reach.

So in a browser, and only in a browser, two things are lost. The engine's own
reader token classes, so a literal is classified by the drawing's own fallback
rather than by the reader that read it. And the relative-import base, so a
program importing a sibling by a bare name resolves it wherever the page is
served from. `host.browser.ts` answers a NULL directory to say so, and
`analysis.register`, `readerTokens` and `relativeTo` each allow for it; nothing
pretends.

A public `Engine.writeFile` in metta-node would close it entirely. Until then
the browser drawing is the same drawing with two fewer facts in it.

The first version of this host reached into metta-node's private `#swipl.FS`
and would have thrown the first time anything called it. Its test only imported
the module. The test now CALLS `install`, which is the difference between a
host that looks right and one that is.

## The engine adapter is Node-only, and the point of the rewrite is the browser

Status: fixed, 2026-09-05, in `a090c81` and `e32053f`. `src/host.default.ts` is
the only module in the package that touches a filesystem, a path or an
environment variable, and `package.json`'s `browser` field points a bundler at
`host.browser.ts` instead, so the `node:` imports are never resolved rather than
being shimmed. The account below is why.

`src/engine.ts` reads `process.env.METTA_PATH`, calls `realpathSync` and
`existsSync`, and resolves paths with `node:path` and `node:url`.
`src/analysis.ts` reads `analysis.metta` off the filesystem and mounts a HOST
DIRECTORY into the engine. None of that exists in a browser, and running the
same code in Node and in the browser is the reason the rewrite is happening:
swipl-wasm is the same engine either side.

What each side needs is different in one place only, which is how the engine's
own tree and this package's two engine sources REACH the wasm filesystem. In
Node they are mounted from disk. In a browser they have to be fetched or
bundled and written into the virtual filesystem directly, which swipl-wasm
supports through the same `FS` the mount uses.

So the shape is a small platform seam: one module that answers "give me the
engine, with these sources in it", with a Node implementation and a browser
one, and everything above it unchanged. Nothing else in the port touches a Node
API. It is worth doing before `server` and `editor`, because the editor is
exactly the thing that has to run in a browser without a Python process behind
it.

## Where metta-node has MORE than pymetta: the matching surface

Status: noted, 2026-09-05. Not a gap, and worth knowing before writing around it.

Every atom operation `reduction.py` reaches for exists in metta-node, and its
`matching` module carries several pymetta has no host equivalent for:

    unify(a, b)              matchTerms(pattern, subject)   unifies(a, b)
    substitute(atom, binds)  alphaEqual(a, b)               alphaKey(atom)
    alphaCanonical(atom)     renameVariables(atom, rename)  isGround(atom)
    nameAnonymous(atom)

`matchTerms` is the interesting one. pettagrapher registers PeTTa's `unify-mod`
through Prolog precisely because pymetta's host `unify` is TWO-WAY and would
bind the CALL's variables to force a match the engine would never have fired;
metta-node ships a one-way matcher on the host side.

The port does NOT use it for the analysis. The whole point of that channel is
that the matching decision is the ENGINE's rather than a host's, and a host
matcher answering the same way most of the time is exactly the kind of
agreement that stops being true quietly. `alphaCanonical` and `alphaKey` are
another matter and may well replace what `canonical.ts` does by hand.

## The engine knows eleven fewer heads under metta-node, all of them host bridges

Status: settled, 2026-09-05. It changes what eleven names are DRAWN as.

`analysis.engineHeads` asks `lib_reflect` what the engine calls every head it
knows, and the drawing colours a name by the answer. pymetta reports 276 and
metta-node 265. Every one of the eleven is a bridge to something the host has
and the other does not, and metta-node reports nothing pymetta lacks:

    py-atom  py-call  py-dict  py-dot  py-iter  py-iter-once  py-list  py-tuple
    mork-add-atoms  mork-flush
    mm2-exec

The eight `py-` operations are the Python bridge, which a TypeScript host
cannot have; the two `mork-` ones are the MORK connection; `mm2-exec` is the
minimal-MeTTa executor. Under metta-node all eleven fall through to the
ordinary head lookup and are drawn as plain symbols rather than as operations.

That is arguably the honest drawing -- they are not operations THIS engine has
-- but it is a difference from the Python's picture and it is what the ch11
`python-as-a-notation` programs are made of.

## The two hosts' cosine differs in the last bit, and the two hypots by more

Status: settled in the port, 2026-09-05.

Two floating-point differences turned up between Python and V8, and they need
different answers.

`Math.hypot` in V8 scales its arguments to avoid overflow and loses bits doing
it: at (90, 30) it answers 94.86832980505139 where the plain square root and
Python's correctly rounded `math.hypot` both answer 94.86832980505137. Screen
coordinates are bounded by the stage, so there is nothing to overflow. Every
distance in the port goes through one helper that spells it
`Math.sqrt(dx * dx + dy * dy)`, and that agrees with Python exactly.

`Math.cos` and `Math.sin` are the harder one: V8 has its own implementation and
Python calls the platform's libm, and they disagree in the last bit for some
angles. There is nothing to spell differently. It reaches the sampled node
outlines, where 287 of the coordinates across 30 interpolated frames differ in
the 16th significant digit.

It never reaches a drawing. A coordinate is written to three decimals and an
outline point to two, so all 30 of those frames produce the SAME SVG, character
for character. The frames differential therefore compares the drawn SVG exactly
and the raw outlines to within a tolerance, and says which is which.

`Math.exp` is the third, and it DOES reach something. The default settle law is
a damped spring sampled at 65 points, and `exp(-0.24375)` is `3fe913ef7bd2cd8f`
under CPython's libm and `3fe913ef7bd2cd8e` under V8, one unit in the last place
apart. That is sample 4; `exp` agrees at the other 64 and `cos` and `sin` agree
at all 65. Unlike the outlines, these samples are not rounded before they are
written: they travel whole in the editor payload, so the same program carried
two different curves depending on which host drew it.

A default law is a CONSTANT of the design rather than a computation, so the port
writes the 65 values out and keeps `dampedSpring` beside them, with a test
holding the table to the law. This is what a compiler does when it ships a table
rather than calling libm: a value that has to be identical everywhere cannot be
derived from a function no two runtimes round the same way. The values are
CPython's, because that is what every fixture in this repository was recorded
against.

## metta-node's Space cannot be handed a source, or dropped

Status: open upstream, worked around, 2026-09-05. Small.

pymetta's `Space` has `run(source)`, which loads a whole source text into that
named space, and `drop()`, which clears it and releases its name. metta-node's
`Space` has neither. What it has is `add(...atoms)`, `clear()`, `delete(atom)`,
`has(pattern)`, `runOne(term)`, `release()`, and the async ask doors `atoms`,
`match`, `eval`, `solve`, `derivation`, `watch`, `doc`.

So loading a configuration space is `space.add(...forms.map((form) =>
engine.parse(form)))` rather than `space.run(source)`, and clearing one is
`clear()` rather than `drop()`. `release()` is documented as "mark this space
releasable, and release it", which is not the same thing as pymetta's `drop`:
that one also unregisters a provider and cancels the space's subscriptions.

Neither costs anything the settings layer needs. Both are worth knowing before
reaching for the Python's spelling.

Not a gap, and worth writing down because it cost an hour: `!(bind! &name
(new-space))` followed by `!(add-atom &name ...)` leaves `(get-atoms &name)`
answering `()` and the name absent from `spaces()`. BOTH bindings do this. The
idiom is the space HANDLE, `engine.space(name)` or `m.space(name)`, written to
directly.

## OR-Tools CP-SAT has no TypeScript equivalent, and the arrangement uses it

Status: open, 2026-09-05. Blocks `field.ts`, and only the part of it that packs.

`field.optimal_pack` states the arrangement as a constraint program -- one
interval variable per form per axis, one `no_overlap_2d`, an objective
minimising the bounding box against the box's own aspect -- and lets CP-SAT
search it under a DETERMINISTIC time budget, so the same program packs the same
way on a fast machine and a slow one. Two-dimensional packing is NP-hard and
this is what constraint solvers are good at.

Searched for a JavaScript or WebAssembly CP-SAT and found none. What exists is
`glpk.js` 5.0.0 and `javascript-lp-solver` 1.0.3, which are LP/MIP and have no
`no_overlap_2d`: encoding 2D non-overlap as a MIP needs four big-M binaries per
PAIR of forms, and the Python already records that 30 forms defeated CP-SAT
itself until it was hinted. `potpack` and `maxrects-packer` are heuristic bin
packers with a different objective -- they fill a strip, they do not minimise a
bounding box against an aspect ratio. `highs-js`, `ortools-wasm` and
`@google/ortools` do not exist on the registry.

It is not fatal, because the greedy contact-point placement is a complete
answer on its own: CP-SAT is hinted WITH it, and the Python says outright that
"even a budget of zero returns that". What is lost is the improvement, and the
improvement is measurable -- one program's drawing went from 0.351 to 0.463 of
full size [measured 2026-09-02, in the Python].

The intended answer is to keep the greedy placement as the starting point and
improve it with a deterministic local search, which is what CP-SAT is doing
anyway: start from the hint, improve the bounding box, stop on a budget, and
return the best answer held. Floorplanning has the prior art for the
representation -- sequence pairs [Murata, Fujiyoshi, Nakatake, Kajitani, 1996],
B*-trees, O-trees -- and annealing over one of those is the standard method.
Whatever is written has to be measured against the Python's CP-SAT arrangement
over the corpus, by the scale each program is drawn at, before it can replace
it.

## Composing a graph back to an atom recursed, and broke at depth 1,000

Status: fixed in the Python, 2026-09-05, and the port carries the stack version.

`serialize._compose` walked the tree with Python recursion where every other
walk in the package carries its own stack and says why: a term is as deep as a
program makes it, and `ch12` builds 2,500 nested `S`.

    depth  100: composed, 401 characters
    depth 1000: RecursionError: maximum recursion depth exceeded
    depth 2500: RecursionError: maximum recursion depth exceeded

It is not a corner: `compose_atom` is what `graph_to_atoms` uses to write a
graph back to source, so the editor could not save a deep program, and what
`graph._matches` uses to resolve a directive's target, so no directive could be
drawn over one either. Post-order over an explicit stack now, round trip holding
at 2,500, and the 444 Python tests still pass.

## What metta-node cannot do that pymetta can, found while porting

Status: open, 2026-09-05. Found by tracing all 241 example programs under both.
219 trace identically; these are the 22 that do not, by cause.

Status: superseded, 2026-09-27. The grapher runs on TSMeTTa 0.0.1-alpha.2, not
metta-node or pymetta. On it `registerProlog({ source })` registers `analysis.pl`
from its text in Node and in a browser (`2fb4d15`), `Engine.mount` takes a host
and a virtual directory and Node mounts every host directory live, and a
`hyperpose` is still refused, now with a `PlatformCapabilityError`. The wire
failures below were not re-run against it.

**A partially applied function cannot cross the wire.** Seven programs, and it
throws rather than degrading, so the whole trace is lost.

    !(* 2)     pymetta -> (partial * (2))
               metta-node -> EngineError: metta_node_encode/2: Unknown error
               term: metta_node_untaggable(partial(*,[2]))
    !(* 2 3)   both -> 6

Two token shapes have no wire tag: `partial(F, Args)` from a partial
application, and an open list `[42,10|_8538]`. `04-specialize.metta` and
`04-partialdef.metta` are both in this set, and `04-specialize` is the program
the anchoring work was measured on, so the port cannot use it as a fixture until
this is answered.

**The wasm build has no concurrency and no deadlines.** Six programs.
`(hyperpose ...)` and `(timeout N Expr)` are refused with `CapabilityError: this
build does not have the concurrency capability` / `the deadlines capability`,
and `lib_thread` will not load. Not a bug: swipl-wasm is single-threaded.
Anything the drawing says about parallel branches has to come from somewhere
else, or those programs draw as refusals.

**No Python host.** Five programs in `ch11-python-as-a-notation` call into
Python objects. A TypeScript host cannot answer them, and nothing in the port
changes that.

**Three are nondeterministic** by nature: `01-measure`, `02-math_exp_random`,
`07-datetime`. A differential over them needs a fixed clock and seed, not a
fix.

**No `registerProlog`.** pymetta's `Space.register_prolog(path=, names=)` is how
`analysis.prepare` installs pettagrapher's own `analysis.pl` and gets
`pettagrapher_reader_tokens` as a MeTTa operation. metta-node has no equivalent
method. The MeTTa-level `import_prolog_functions_from_file` is reachable from
both, so the route exists; it is the method that is missing.

**The engine's filesystem is virtual.** Under swipl-wasm the checkout is mounted
at `/metta`, and a host path is not visible to the engine at all: importing
`/home/user/Dev/pettagrapher/pettagrapher/analysis.pl` did nothing and reported
no error. `m.engine.mount(hostDir, virtualDir, keep)` is the way in, and
`loadFile` already uses it to mount a file's own directory at the same absolute
path. The port has to mount its own `.pl` and `.metta` before importing them.

**`Space.eval` and `MeTTa.eval` return different shapes.** `m.eval(term)` yields
atoms; `space.eval(term)` yields rows keyed by variable, so `[...space.eval(x)]`
gives `{answers: ...}` objects rather than atoms. Not a gap, a difference that
reads as one until it is written down.

## The two host bindings spell the boolean differently

Status: settled in the port, 2026-09-05.

The engine answers `!(== 1 1)` with a GROUNDED host value, and each binding
prints its own language's spelling: pymetta gives `True`, metta-node gives
`true`. On a text comparison of traces that alone separates 52 of 241 corpus
programs, every one of which has an identical event count and identical
structure.

MeTTa's own spelling is `True`: 335 uses against 78 in the example corpus, and
38 against 13 in the engine's own library. So a drawing that reads `true` is
showing JavaScript, not MeTTa. The port's engine adapter renders grounded
booleans as `True` and `False` rather than passing `String(atom)` through.

## metta-node cannot answer the effect-plan question

Status: open, 2026-09-05. Blocks `reduction.ts`, not the layers under it.

`reduction._spawns` asks `space.effect_plan(query)` whether a call reaches
`thread_spawn` or `thread_await`, and picks the isolation strategy on the
answer. The engine predicate is `metta_host_goal_effect_plan/4` in
`engine/metta/effects.pl`, and the Python extension reaches it through its own
bridge predicate `metta_py_world_effect_plan`. metta-node's bridge has
`metta_node_declare_effect` and nothing that reaches the plan.

It is not reachable at the MeTTa level either: `!(effect-plan (thread_spawn
(+ 1 2)))` comes back as `(effect-plan (thread_spawn 3))`, unevaluated, so it is
not a symbol the engine knows. `m.effectOf(name)` answers per operation, not per
target, and answers `unknown` for both thread words while `+` answers
`pureStructural`.

A bridge predicate in `extensions/node/extension.pl` mirroring the Python one
would be the direct fix, but the standing rule is to build only in pettagrapher
and never edit PyPeTTa1, so it has to be answered from this side. Walking the
query for the two words would lose the nested compiled calls the engine's own
plan follows, and would be a silent fidelity loss in exactly the concurrency
programs the check exists for; whatever is done instead has to say plainly what
it does not know.

## metta-node installed as a file: dependency looks for the engine in the wrong tree

Status: CLOSED, 2026-09-06, by installing the PACKED release rather than the
directory. `npm run pin-engine` builds the pinned checkout and packs it, and
`package.json` depends on the tarball, so `_runtime/` is in the installed
package and the boot finds the engine inside itself. npm's directory fetcher is
what loses it: `browser/` and `_runtime/` are both gitignored, and it drops
them where `npm pack` keeps them. `npm test` needs no environment now.

What follows is what was measured when the dependency was a directory.

`npm install file:../PyPeTTa1/PeTTa/extensions/node` symlinks the package, which
never runs its `prepack`, so `tools/bundle-runtime.mjs` never copies `engine/`
and `lib/` into `_runtime/`. Booting then falls back to searching for a checkout
and resolves against the CONSUMER's root:

    SourceNotFoundError: /home/user/Dev/pettagrapher is not a MeTTa Kernel
    checkout: /home/user/Dev/pettagrapher/engine/metta.pl is not there.

`metta({ root: "/home/user/Dev/PyPeTTa1/PeTTa" })` boots. The engine root has to
be resolved explicitly rather than left to the package, and the fallback search
should arguably start from the package's own real path rather than the
consumer's.

## Leads for MeTTa-Kernel, found while moving onto 0.8.0

Status: open upstream, 2026-09-06. None of these is a change this repository
may make; each is what a consumer measured, written down so it can be raised.

- A space named by a BARE symbol poisons every later program on the same
  engine. `examples/ch04-.../07-add_atom_fun_space.metta` writes through
  `(= (space) my_space_name)`, which the catalogue creates on purpose
  [source: engine/spaces/catalog.pl:79]. Afterwards, any later program walked
  on that engine dies with

      EngineError: metta_node_decode/2: Unknown error term:
      metta_node_undecodable([e,2,s,collapse,e,2,s,'get-atoms',p,my_space_name])
      (not a wire atom the Node binding writes)

  so an error term carrying a bare-named space cannot be decoded, and what
  reaches the reader is the decoder's complaint rather than the engine's own
  reason. Deterministic: `08-spacefunction.metta` alone gives 27 frames; after
  `07`, it throws; so does `09-selfprog`, `10-subtract_atom` and
  `04-02/01-matchsingle` [ai-tmp/ai-leak-probe.mjs, 2026-09-06]. Narrower
  probes do NOT reproduce it -- `engine.spaces()`, `storedAtoms` by name, and
  the `atoms` command over `space.reference` all answer for `my_space_name` on
  a fresh engine [ai-tmp/ai-barespace-repro{,2,3}.mjs] -- so the trigger needs
  the program walk's context and is not reduced further yet. What it costs a
  consumer: the workspace boots ONE engine and gives each program its own
  space, so one corpus program takes the rest of the plane down with it; 4 of
  24 corpus programs added to the plane drew nothing for this reason.

- `prepareRuntime` fetches and validates the whole runtime manifest on every
  boot, with no memo per root. Twelve boots were twelve fetches and twelve
  validations of a 3.3 MB document. A consumer that boots once does not care;
  one that boots per document or per worker will. [measured: twelve
  `runtime.json` requests in the network panel before the workspace memoized
  its boot, one after; 2026-09-06]
- The boot hands swipl-wasm the module as `wasmBinary`, an ArrayBuffer. V8
  code-caches a module compiled through `WebAssembly.compileStreaming` or
  `instantiateStreaming` from a fetch response, keyed by URL, and has no key for
  bytes handed over in memory, so every page load compiles 2.1 MB of wasm from
  scratch. [assumed: from V8's published description of its wasm code cache;
  not measured here, and the streaming path has its own `Content-Type`
  requirement to check]
- `npm install` of the package DIRECTORY drops `browser/` and `_runtime/`,
  which `files` lists and `.gitignore` ignores; `npm pack` keeps them. Their
  `dist-consumer.mjs` lane consumes a directory and may never see the packed
  shape. [measured: `npm install --install-links` of the checkout gave `dist/`,
  `bridge.pl`, `examples/`, `README.md`; `npm pack --ignore-scripts` of the
  same tree lists 299 files including both; 2026-09-06]

## This Node is not built with TypeScript support

Status: settled, 2026-09-05.

`node file.ts` fails with a parse error and `node --experimental-strip-types`
fails with `ERR_NO_TYPESCRIPT` on Node v22.22.1 here, so this build has no
Amaro. Tests compile through `tsc` first and run as `node --test build/test/*.
test.js`, which is what metta-node's own `test` script does; its `test:source`
script, which runs `.ts` directly, cannot work in this environment.

## A private helper silently shadowed another one 1,900 lines away

Status: fixed, 2026-09-05.

`pettagrapher/anim.py` already had `_held(handle: Space) -> list[Atom]` at line
2045, which reads the atoms out of a space and is called from `_defined_heads`
and from the field builder. Adding a second module-level `def _held(...)` for an
unrelated clamp rebound the name, so both call sites started passing a `Space`
to a five-argument numeric function.

What made it expensive: both call sites are wrapped in
`except (MettaError, ValueError, TypeError): continue`. The `TypeError` from the
arity mismatch was caught and skipped, so the atomspace came back EMPTY and the
failure surfaced as `frames[-1].frontier == []` in seven reduction tests — an
engine-looking symptom, in a different file, from a layout-only edit. Two
separate A/B runs against the pre-change tree pointed at the layout change and
were both correct and both useless, because the mechanism was a name.

The check that found it: `grep -n '_held\b' pettagrapher/*.py`, which shows two
`def`s. Worth running for any new private helper in a 4,000-line module.

Left standing: `except (MettaError, ValueError, TypeError)` around those reads.
`TypeError` there catches programming errors as if they were engine failures.
Pre-existing, and narrowing it is a separate change with its own evidence.

## The anchoring pass applied the maximum offset where it meant to apply none

Status: fixed, 2026-09-05. Full account in
`docs/journal/2026-09-04-transitions-that-say-what-the-rewrite-did.md`.

`_within` returned `wanted` when no region contained the form. The offset is
subtracted from every node, so that branch applied the largest available move
rather than none, and chained it. 3,467 nodes off a 3,011-wide stage on
`13-patrick_iterate_quad.metta`, one at x=12,418, camera down to 0.26.

The reason it was not obvious: the docstring described the intended behaviour
correctly ("left where the layout put it"), so reading the function did not
show the defect. Only the sign of the return value did.

## Three probe processes span at 99% CPU for two hours

Status: understood, 2026-09-05. No fix needed; a rule for probes.

An A/B probe that called `program_reduction` twice in one process hung. The
first arm completed and the second spun. `ai-notes/ai-pymetta-findings.md`
records the same thing: engine state accumulates across runs in one process, and
`gallery.render` already uses a separate session per program for this reason.

Two consequences for any measurement script:

- Run the engine ONCE and vary only the pure part. The fixed A/B does one
  `program_reduction` and two `frames_payload` calls over a deep copy, and takes
  30 seconds instead of not finishing.
- Use `python -u`. The first arm's result was sitting in a stdout buffer the
  whole time the second arm spun, so the output file looked empty and the run
  looked dead from the first line rather than the second.

## A stale copy of the whole package sits inside `ai-tmp`

Status: open.

`ai-tmp/flake-check/pettagrapher/` is a complete copy of the package from an
earlier flake check, and `ai-tmp/test_diag_order.py` imports from it. A bare
`pytest` collects that file, fails to import `_contractions` from the COPY's
`reduction.py`, and stops before running anything. `pytest tests` is unaffected.

It also means a stray `sys.path` order can import the frozen copy instead of the
working tree. Delete both when the scratch directory is next cleaned.

## One corpus program's reduction cannot be recorded by either binding

Status: understood and bounded, 2026-09-05. Not a port defect.

`ch22-a-reasoner-you-can-serve/22-03-search/06-greedy_chess.metta` is 2,821
lines with exactly ONE runnable form, `!(main_loop)`, and that call plays a whole
game of chess. Its reduction trace is the search, and neither binding finishes
recording it:

*   Under pymetta, `reduction_py.py` ran for 100 minutes and wrote a 4.2 GB JSON
    file without terminating, on a disk that was already at 92%. It was killed.
    Every sweep since bounds each program with `timeout 300`.
*   Under metta-node, `node build/probe/reduction.js` on the same program ends
    `Aborted (core dumped)`, which is V8 exhausting its heap. Reproduced twice,
    in two separate sweeps.

So the corpus sweeps are 240 of 241 on both sides, and greedy_chess is the one.
That is the right answer rather than a gap to close: a drawing of a whole chess
search is not a drawing anyone can look at, and the bounds a program can set --
`(setting evaluation max-steps)`, `max-events` and `max-inferences` -- are the
mechanism for exactly this. What is worth doing is making the refusal say so
rather than dying: the TypeScript probe should hit `maxEvents` and record a
bounded prefix, the way `Trace.stopped` already names the bound that cut a
recording, instead of running until the heap gives out.

The source is also the deepest in the corpus at 16 levels of nesting, measured
over every `.metta` file under `PeTTa/examples`; nothing else passes 10. The
depth is not what defeats it, the search is.

## A trace can leave the engine's tracer armed for the rest of the process

Status: open upstream, worked around in the port, 2026-09-05.

`tracer.pl`'s `metta_trace_end` unwraps each wrapped predicate and then retracts
its session. `metta_trace_unwrap/1` catches an ERROR but not a FAILURE, and
`unwrap_predicate/2` fails for a predicate the traced program abolished, so
`maplist/2` stops at that one and the session flag is never retracted. Every
later `trace` on that engine then refuses with `metta_trace_source/3: No
permission to trace evaluation 'nested'`.

Reproduced by tracing `!(remove-all-atoms &box)` in a space holding
`lib_spaces`: afterwards the engine reports `session=yes wrapped=12`, where
pymetta ends the same trace `session=no wrapped=0`
(`ai-tmp/port/trace-leak8.mjs` against `ai-tmp/port/trace_leak_py2.py`).

`traceSync` works around it by running the tracer's own teardown with a tolerant
unwrap. It reached 10 calls across 7 corpus programs, each of which lost its
whole trace channel.

## One space with a bare name makes the whole registry unreadable

Status: open upstream, degraded gracefully in the port, 2026-09-05.

Any symbol is a legal space name to the engine, and `(= (space) my_space_name)`
with a write through it is a corpus example. `engine.spaces()` then throws
`WireError: the p tag carries an ampersand-prefixed space name, not
"my_space_name"` and lists NOTHING, so nothing can be photographed or released
and every call in that program is lost (`ai-tmp/port/barespace.mjs`).
`engine.space("my_space_name")` is not a way round it: it answers a handle for
`&my_space_name`, which is a different space.

The port now degrades the way the Python's `_photograph` does and reports the
reason in `Reduction.missing`, so one unreadable registry costs the isolation
rather than the program.

## There is no rolled-back host callback

Status: open upstream, 2026-09-05. This is the effect-plan gap, measured.

pymetta's `Space.transaction(callable)` plus a raise gives the Python oracle a
complete rollback of memo tables, Prolog assertions, dual functions and compiled
specialisations. metta-node has two scopes and neither is that one: `transaction`
COMMITS when its goal answers, and `speculate` rolls back but runs its goal as
`once`, so a nondeterministic command answers once inside it and a `collapse` is
needed to see the rest (`ai-tmp/port/speculate.mjs`).

Two of the 33 remaining corpus differences are exactly this: a built dual
function and a memo table are not space atoms, so photograph-and-restore cannot
undo them.

## `MeTTa.self` is the engine root, and `MeTTa.run` takes no space

Status: open upstream, 2026-09-05.

pymetta gives each `MeTTa()` a private `&pyspace_N` and `Space.run` loads a
program into it. metta-node's `MeTTa.self` IS the engine root, and `run` takes no
space at all, so a program's own rows are visible twice while it is being copied
into an analysis scratch. Two corpus programs differ only for this, and both
become identical when the program is loaded into a NAMED space instead
(`ai-tmp/port/reduction-named.mjs`).

## Three more places the two languages do not answer the same question

Status: settled in the port, 2026-09-05. Recorded because each was found by a
comparison rather than by reading, and the next one will be too.

**`JSON.parse` cannot see a repeated field.** Python's `json.loads` takes an
`object_pairs_hook` that is handed every key as it is read, which is how
`server._strict_json` refuses a body that names one field twice. `JSON.parse`'s
reviver is called AFTER each object is built, with the duplicate already
collapsed to its last value, so it cannot see one. `src/requests.ts` reads the
duplicate off the TEXT instead, tracking brace depth and treating a string as a
field when the next non-space character is a colon. A client that sent two meant
one of them and which one is not knowable, so the request is refused rather than
half-honoured.

**`Intl.NumberFormat` does not read a double's exact value.** It rounds the
shortest decimal that PRINTS the double, so `roundingMode: "halfEven"` writes
9.865 as 9.86 where Python's `round(x, 2)` writes 9.87, that double being
9.86500000000000021. `Number.prototype.toFixed` does read the exact value and
agrees with Python everywhere except a true tie, where the language specifies the
larger candidate and Python rounds to even. A tie at two decimals is exactly an
odd multiple of an eighth, because `odd/200` is a double only when 25 divides the
numerator. `src/blocks.ts` tests for that case and picks the even hundredth
itself. This is recorded here as well as in the journal because
`Intl.NumberFormat` is the obvious tool and it is the wrong one.

**The default sort is by UTF-16 code unit and Python's is by code point.** They
differ for astral characters: `"\u{1d518}"` sorts before `"\uffff"` in Python and
after it in JavaScript. `field.compareText` is the shared comparator and every
list the Python sorts now goes through it. The last place that did not was
`corpus.scan`, which sorts the `.metta` paths it found; no corpus path holds an
astral character, which is why 241 programs compared identical while the sort was
still the wrong one.
