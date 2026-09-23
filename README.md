# MeTTaGrapher

Watch MeTTa evaluate. Follow a value into a rule, through its copies, and back into the expression that called it.

![Factorial evaluated as a graph](docs/media/factorial-graph.gif)

The same program, as nested blocks. The rule body moves into the call while its parent grows to hold it.

![Factorial evaluated as nested blocks](docs/media/factorial-blocks.gif)

## Try it

```sh
npm ci
npm run workspace
npm run serve
```

Open [localhost:8733/workspace.html](http://localhost:8733/workspace.html). Node 22.18 or later is required. TSMeTTa and its WebAssembly runtime come with the install.

Choose **Examples** for 54 editable programs covering equations, matching, bindings, control flow, multiple answers, spaces, lists, higher-order functions, types, state, and errors. Selecting an example evaluates its source. Editing it runs the changed program.

Drag a graph by its root, or a space by its label. Moving a graph into another space updates the code. Moving it onto the open canvas sets it aside and disables execution. **Play** eases moved graphs back into their layout. The sidebar's Share icon exports source, PNG, GIF, or video.

## Patterns and nested calls

`(swap (pair left right))` binds a nested pattern and swaps its values.

![Pattern matching and substitution](docs/media/pattern-equation-graph.gif)

`(quad 3)` expands into nested calls to `double`.

![Nested equations in block view](docs/media/nested-calls-blocks.gif)

## More than one answer

`superpose` opens alternatives. Each branch produces its own answer.

![Superpose branches in graph view](docs/media/superpose-graph.gif)

`collapse` collects those answers into an expression.

![Collapse collecting alternatives in block view](docs/media/collapse-blocks.gif)

## Bindings and decisions

In `let*`, later bindings use earlier values.

![Sequential bindings](docs/media/let-star-graph.gif)

`case` selects the first matching arm and carries its bindings into the result.

![Case selection in block view](docs/media/case-blocks.gif)

## Spaces that change

One call adds `(learned 7)`. The next call finds it.

![Writing and querying a space](docs/media/space-write-graph.gif)

`&self` and `&store` keep separate facts.

![Two spaces with independent contents](docs/media/two-spaces-graph.gif)

## Functions over expressions

Pass `increment` to `map-atom`.

![Mapping a named function](docs/media/map-function-blocks.gif)

`foldl-atom` passes an accumulator through `(1 2 3 4)` to produce `10`.

![Folding an expression](docs/media/fold-graph.gif)

## Use the library

Python:

```python
import mettagrapher

mettagrapher.save_gif(
    "sum.gif",
    "!(+ 2 (* 2 20))",
    view="graph",
)
```

Install the native PeTTa Python runtime first, then `python -m pip install -e .`. See the [Python API](docs/python-api.md) for installation, live spaces, rendering settings, and the localhost editor. The Python import changed from `pettagrapher` to `mettagrapher`.

TypeScript / JavaScript, from this built package:

```js
import * as mettagrapher from "mettagrapher";
import { S } from "tsmetta";

const svg = mettagrapher.graphSvg([S.fact(3)]);
```

The browser workspace uses TSMeTTa for evaluation and tracing. Its current runtime cannot execute native-thread operations such as `hyperpose`; those are excluded from the runnable example library.

## Build and publish

`npm run site` builds `dist/site` for static hosting. The [GitHub Pages workflow](.github/workflows/pages.yml) deploys when the repository is public and Pages uses **GitHub Actions** as its source. The repository stays private until its owner changes its visibility. See [deployment](docs/deployment.md).

`npm test` checks the TypeScript implementation. `npm run docs:gifs` evaluates the examples and regenerates every GIF above through the workspace renderers. [The export manifest](docs/media/manifest.json) records each source, computed answers, dimensions, frame count, and file hash.

[MIT licence](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
