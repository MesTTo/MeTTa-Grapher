# Workspace geometry performance

The browser profile attributed the large space drag cost to resampling node
outlines across every frame and repeatedly measuring sidebar title heights.
The run already owns immutable semantic frames, so geometry preparation can be
demand driven, shape sampling shared by shape, and translated outlines reused.
Immutable.js Seq supplies the demand and cache lifetime precedent:
https://github.com/immutable-js/immutable-js/blob/686b8baf1dc825419f5ded2968b48e3432644aff/src/Seq.js.

For N node occurrences, U distinct shapes and sampling cost S, preparation moves
from N*S sampling work to U*S plus N lookups over a fully visited run. Unvisited
frames retain only their lazy array entries. A translated frame prepares its V
visible nodes in O(V), with no sampling. Graph placement still visits historical
frame coordinates; that cost is not claimed eliminated. Ownership indexing is
O(cells + regions) once per immutable run, followed by constant time lookups.
Space restoration compares exact alpha-normalized multisets instead of computing
a cryptographic digest and then reading the same atoms again.

The first candidate accidentally accepted a second argument in prepareFrame,
breaking its use as Array.map's callback. The browser drawing gate found it.
Translation now has a separate function; a regression exercises the callback.
Demand-only sampling initially shifted work into playback. Sharing sampled
shapes within the run removed that repeated work without a global cache.

Measured in Chrome with CDP profiling, baseline de95a44 and candidate 9b79437.
Machine-readable rows are in
[`docs/benchmarks/2026-09-24-workspace.json`](../benchmarks/2026-09-24-workspace.json).
Programs contain 4, 16 or 64 independent arithmetic calls. Drag columns measure
30 pointer moves; playback measures 121 explicit 17ms clock steps.

| Calls | Graph drag ms before / after | Block drag ms before / after | Retained JS heap MB before / after |
|---:|---:|---:|---:|
| 4 | 75.8 / 17.9 | 62.2 / 12.2 | 27.35 / 17.02 |
| 16 | 397.8 / 60.4 | 327.8 / 36.8 | 35.16 / 19.90 |
| 64 | 3898.3 / 324.8 | 4358.0 / 228.2 | 146.84 / 52.33 |

All twelve drag/playback drawing hashes and cursors agree. At 64 calls the graph
drag median falls from 129.6ms to 10.4ms, block from 142.2ms to 7.2ms. Startup
was 7021ms versus 5909ms. Building the 64-call program was 13305ms versus 10964ms.
Playback totals range from 16 to 107ms; small differences run in both directions
(16-call graph 37.3/39.5ms, 64-call blocks 32.3/35.1ms). These are sampled browser
latencies, not a claim of universal speedup. No frames or detail were removed.

Reproduce with `npm run workspace --silent`, then
`node tools/workspace-page.mjs --measure` in a battery worktree. The harness
writes machine-readable rows and CPU profiles beneath that tree's ai-tmp.
The frozen browser gate passed all 773 drawings. The final battery passed 626
tests, all 15 browser startup programs, and the Chrome interaction suite.
Agenticmind approach: profile-workspace.

After adding separate graph handles and causal animation, the same 64-call
measurement takes 484.0ms for graph dragging and 422.6ms for blocks across 30
pointer moves. That is 8.1 and 10.3 times faster than the original baseline.
The corresponding medians are 15.6 and 13.4ms; retained JS heap is 52.41MB,
64% below the baseline. New grips add visible SVG elements, so their drawing
hashes intentionally differ. Playback totals with those extra elements are
136.0ms in graph view and 89.2ms in blocks across 121 clock steps; the original
baseline measured 107.3 and 32.3ms respectively. The performance gain is in
placement and memory; the new handle UI adds playback cost. Startup is 6071ms
and building the 64-call program is 11090ms. All rows, including small inputs,
are retained in the benchmark JSON under `withGraphHandles`.
