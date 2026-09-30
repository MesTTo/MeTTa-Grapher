# A pool of workers records programs side by side

Since [one recorded run](2026-09-29-one-recorded-run.md) the page boots a fresh
TSMeTTa engine for every program it records, in one worker. The first program
became ready sooner, but the opening programs then recorded one after another:
all eight took 13,471.7 ms against 9,334.1 ms before. Each boot is 1.0 to
2.7 s of the worker's time, and the other cores sat idle.

The page now records in a pool, `workerPool` in
`src/workspace/worker-client.ts`. A source operation (`ready`, `forms`,
`format`, `edit`, `take`, `put`) reads or edits source through a worker's
metadata engine, so every one goes to the first worker, whose engine persists
between them. A recording (`reduce`) or a layout needs only its arguments. It
goes to the first live worker with nothing in flight, and a new worker starts
while every live one is busy and fewer than the limit exist. One request-id
sequence numbers every worker's requests, so an id names one request whichever
worker answers it.

This is not the pool the earlier entry turned down. That one kept booted
engines waiting, which moves boots earlier and holds idle worlds without
removing any work. Here every recording still boots its own engine when it
starts; recordings run on separate cores at the same time instead of queueing
behind one another.

## The first program records alone

The first pool run started five workers at once. At load average 55 on 32
cores, the selected program became ready at 7,564 ms against 2,593 to 3,493 ms
for one worker: the parallel boots competed with the recording the reader was
waiting for. The drain in `src/workspace/app.ts` therefore records one program
until the workspace shows a run, then opens the pool's full capacity.

Five interleaved pairs from one snapshot, the same harness
(`node tools/workspace-page.mjs --measure --startup-only`), at load average 55
to 60 on 32 cores:

| Pair | First ready, one worker | First ready, pool | All eight, one worker | All eight, pool |
|---:|---:|---:|---:|---:|
| 1 | 2,779 ms | 2,548 ms | 12,969 ms | 9,732 ms |
| 2 | 3,318 ms | 2,850 ms | 14,985 ms | 11,381 ms |
| 3 | 3,183 ms | 3,577 ms | 16,840 ms | 13,953 ms |
| 4 | 3,530 ms | 4,273 ms | 18,528 ms | 12,079 ms |
| 5 | 2,898 ms | 3,043 ms | 14,580 ms | 11,096 ms |
| Median | 3,183 ms | 3,043 ms | 14,985 ms | 11,381 ms |

First readiness moves both ways within the pairs, from 468 ms sooner to 743 ms
later. All eight arrive sooner in every pair, by 2.9 to 6.4 s. The longest
main-thread tasks in both arms are the page's own start and the first program's
drawing: 121 to 243 ms with the pool, 136 to 164 ms with one worker.

## What an idle worker keeps

After startup settles and every realm has been collected, the page's renderer
process holds 242 to 247 MiB with one worker and 476 to 477 MiB with the four
this startup used, three runs each, measured as proportional set size. A
worker's realm keeps about 78 MiB with nothing to do: the compiled runtime and
its fetched data, which TSMeTTa shares between the boots in one realm. A burst
that started a worker per core would have kept that many realms for the page's
life.

So the pool retires any worker but the first a task after its last answer, if
no call reached it meanwhile. Piscina retires a worker above `minThreads` the
same way, after `idleTimeout`, which is 0 by default
([source](https://github.com/piscinajs/piscina/blob/055e0c4e1c2cdfb751fb8abc89c9d1acf67a18a1/src/index.ts#L436-L449)).
The drain hands a freed worker its next recording in the task that freed it,
so a worker is never retired in the middle of a burst. The first worker stays:
it holds the metadata engine.

After a startup that started four workers and retired three, the renderer
holds 266 to 281 MiB, three runs: within 40 MiB of one worker throughout,
against 476 to 477 MiB with all four kept. Each figure is the proportional set
size of Chrome's renderer process for the page, read from
`/proc/<pid>/smaps_rollup` after three rounds of garbage collection in the page
and every live worker.

A worker started cold costs its first boot about 0.7 s more than a warm one: in
the one-worker arm the first boot took 2.0 to 2.7 s and later boots 1.0 to
1.9 s. A later burst of two or more programs still finishes sooner on cold
workers side by side than on the one warm worker in turn, and a single
recording, such as an edit's, always finds the warm first worker idle.

The limit is ONNX Runtime Web's default WebAssembly thread count, half the
logical processors and at most four
([source](https://github.com/microsoft/onnxruntime/blob/39e585ff2bf8c91739424aacabbab027f4d9aa17/js/web/lib/backend-wasm.ts#L54)),
so it counts physical cores and never exceeds the four this startup used. A
device reporting 2 GiB of memory or less gets one worker and 4 GiB or less two,
as tikzjax bounds its pool of WebAssembly TeX engines
([source](https://github.com/rod2ik/tikzjax/blob/8228128a03112efd735309bdaa292cca5a3500df/src/index.js#L5510-L5530)).
Only Chromium reports the device's memory; elsewhere the processor count
decides. `poolLimit` holds the rule, and `test/workspace-worker.test.ts` checks
it against both sources' cases and as properties over generated devices.

## The page check

`tools/workspace-page.mjs --check` counted the pool the moment the first
program was ready. The pool was still starting workers for the programs after
it, so the live list of workers, one filtered copy of it and the server's
count of runtime fetches were read at different moments, and the check failed
with 4 workers against 1. It now waits until every recording the page asked
for has answered. The drain posts its next request in the task that delivers
an answer, so no polling task sees every request answered while a visible
program still waits. It then checks the pool once: only evaluation workers,
between one and the capacity of them, one runtime fetch each, then every
worker but the first retired.

The measurement harness read each program's boot timing from inside the worker
that recorded it. A retired worker takes its timings with it, so each answer
now carries its own timing to the page.
