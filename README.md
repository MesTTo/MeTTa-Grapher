# MeTTaGrapher

> [!WARNING]
> MeTTaGrapher is unfinished and has some bugs.

Watch MeTTa evaluate. Follow a value into a rule, through its copies, and back into the expression that called it.

TSMeTTa executes each program once. MeTTaGrapher records that run's evaluations,
branches, bindings and effects, then builds both drawing lanes from the record.
Drawing a step never evaluates it again. Equal answers remain separate alternatives,
and a state keeps the handle the native run gave it.

## Try it

The workspace runs at [mestto.github.io/mettagrapher](https://mestto.github.io/mettagrapher/). To run it from a checkout:

```sh
npm ci
npm run workspace
npm run serve
```

Open [localhost:8733/workspace.html](http://localhost:8733/workspace.html). Node 22.18 or later is required. TSMeTTa and its WebAssembly runtime come with the install.

The workspace dropdown opens on **Examples**. Choose **Empty workspace** for a blank sidebar and canvas, or use **+** beside the dropdown to create one. Switching keeps each workspace’s programs, layout and camera for this tab, and pauses its playback. Export source before closing or reloading the tab.

The **?** button beside the GitHub icon opens the key, which draws every outline, line and mark as a drawing draws it and says what it means, and from there an interactive walkthrough. Follow the highlighted controls and try them as you go.

Drag a graph by its root, or a space by its label. Moving a graph into another space updates the code and reruns its original call there. Moving it onto the open canvas sets it aside. **Play** eases moved graphs back into their layout.

The sidebar's Share icon opens the export panel beside it. It saves the program's source, or exports a picture (PNG or SVG), a GIF or a video (MP4 or WebM) of the graph lane, the block lane or both. Sizes are 1× to 4× for a picture or GIF, 720p to 4K for a video, or any width. The background is the canvas colour or transparent. **Advanced** sets a video's encoding, frame rate, quality, speed and how long it holds the answer. The panel says what the file will be before it is made, and the browser remembers your choices.

In the graph view a node's outline and typeface say what it is, and a dotted line leads to an argument its form takes as written rather than evaluating it first, such as an `if`'s two branches; the block view outlines such an argument dotted. Every drawing is set in GitHub Next's [Monaspace](https://github.com/githubnext/monaspace), bundled in [fonts/](fonts/LICENSE): what the engine computes and the forms that decide what it evaluates in Krypton, a variable in Radon italic and the form that binds it in Radon, a number, string or truth value in Xenon, a name the program writes equations for in Argon, and any other name in Neon, with every special form bold. A head the engine defines with a sign of its own is drawn as that sign: `|->` as λ, `implies` as ⇒, `forall` as ∀, `empty` as ∅ and `sqrt-math` as √, beside `*` as × and the other operators.

![What each outline, typeface, line and mark in the two views means](docs/media/legend.svg)

Each program below is short and shows one kind of animation, or a few that go together; scroll on for the next. The first eight open the Examples workspace after the tour, which opens first and shows every kind of step and mark the two views draw in one program. The rest come from the [standard-library catalog](examples/README.md) in the app’s chooser, grouped by topic and searchable by what each program shows. Selecting a program adds it to your workspace. The browser evaluates viewed programs in background workers, several at once, so evaluation leaves the controls responsive.

<!-- examples:start -->

### [A tour of every animation](examples/tour.metta)

Every kind of step and mark in one program: a space write and a removal, a fork whose matches judge every stored edge at once, a pruned branch and a collapse, recursion over a rest pattern, a closure, a case that tries its rows, and a state.

![A tour of every animation, graph view](docs/media/tour-graph.gif)

![A tour of every animation, blocks view](docs/media/tour-blocks.gif)

### [Factorial: recursive substitution](examples/factorial.metta)

Recursive rules, copied bindings and parent-before-child replacement.

![Factorial: recursive substitution, graph view](docs/media/factorial-graph.gif)

![Factorial: recursive substitution, blocks view](docs/media/factorial-blocks.gif)

### [Deconstruct and rebuild a pattern](examples/pattern-equation.metta)

Whole expressions bind to nested patterns and move to different argument positions.

![Deconstruct and rebuild a pattern, graph view](docs/media/pattern-equation-graph.gif)

### [Join two relations](examples/join.metta)

Each match copies the stored fact it takes onto its pattern and fills its template from what the pattern binds, so the inner match asks about bob.

![Join two relations, graph view](docs/media/join-graph.gif)

### [Sequential and pattern bindings](examples/let-star.metta)

Let* fires its definition as a rule, a let for its first pair around a let* of the rest; case tries its key against each row in turn and takes it into the pattern of the first that matches.

![Sequential and pattern bindings, blocks view](docs/media/let-star-blocks.gif)

### [Generate, prune and collect answers](examples/collapse.metta)

Alternatives split, an empty branch disappears, and collapse collects the stream.

![Generate, prune and collect answers, graph view](docs/media/collapse-graph.gif)

### [Write, query and evaluate in another space](examples/two-spaces.metta)

Space creation, writes, removals and evaluation in a different context.

![Write, query and evaluate in another space, graph view](docs/media/two-spaces-graph.gif)

### [Map a closure, then fold its values](examples/fold.metta)

A closure captures a value and, applied, takes its argument into its parameter and opens onto its body; map-atom and foldl-atom fire their definitions as rules, one item at a time.

![Map a closure, then fold its values, blocks view](docs/media/fold-blocks.gif)

### [Types, state and handled errors](examples/runtime.metta)

Grounded calls return type information, state values and a caught refusal.

![Types, state and handled errors, graph view](docs/media/runtime-graph.gif)

<!-- examples:end -->

## Use the library

Render a program's reduction as a GIF from TypeScript or JavaScript:

```js
import { writeFile } from "node:fs/promises";
import { renderReductionGif } from "mettagrapher";

const gif = await renderReductionGif("!(+ 2 (* 2 20))", { view: "graph" });
await writeFile("sum.gif", gif);
```

Or from the command line, where `--view` is `blocks`, `graph` or `side-by-side`:

```sh
npx mettagrapher gif sum.metta sum.gif --view side-by-side
```

Or present it step by step, for a talk or a screen share. `present` writes one
HTML page, a slide for each program it is given:

```sh
npx mettagrapher present factorial.metta collapse.metta --view side-by-side --out talk.html
```

The page opens in any browser, with no server, and loads nothing. →, Space,
PageDown or a presentation clicker plays the next step and holds on its result,
and a program's last step hands on to the next program. ← plays a step back,
Home and End go to the first and the last program, 1, 2 and 3 show the graph
lane, the block lane or both, B blacks the screen, F fills it and ? lists the
keys. The address keeps the place, so a reload opens where you were.

A program can choose its own view, size and pacing, and bound its recorded explanation, with equations in `&mettagrapher`. A line that sets a bound governs the calls after it. A view or setting passed to `renderReductionGif` overrides the program's own. In the workspace a program's drawing bounds apply, and the canvas keeps its own view and pacing. [Settings](docs/settings.md) lists every setting with its range and default.

```metta
!(add-atom &mettagrapher (= (setting output view) side-by-side))
!(add-atom &mettagrapher (= (setting output width) 480))
(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))
!(fact 4)
```

`graphSvg` draws atoms as one SVG:

```js
import { graphSvg } from "mettagrapher";
import { S } from "tsmetta";

const svg = graphSvg([S.fact(3)]);
```

The browser workspace records TSMeTTa's native execution. Its current runtime cannot execute native-thread operations such as `hyperpose`; those are excluded from the runnable example library. [The architecture journal](docs/journal/2026-09-29-one-recorded-run.md) describes the recording boundary and its native differential tests.

## Build and publish

`npm run site` builds `dist/site` for static hosting. The [GitHub Pages workflow](.github/workflows/pages.yml) builds it on this machine under [act](https://nektos.github.io/act/) and publishes it to the `gh-pages` branch, which Pages serves at [mestto.github.io/mettagrapher](https://mestto.github.io/mettagrapher/). See [deployment](docs/deployment.md).

`npm test` checks the TypeScript implementation. `npm run docs:gifs` evaluates the examples and regenerates every GIF above through the workspace renderers. [The export manifest](docs/media/manifest.json) records each source, computed answers, dimensions, frame count, and file hash.

[MIT licence](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
