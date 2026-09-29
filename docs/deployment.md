# GitHub Pages

The site is a static build of the TSMeTTa workspace. It needs no application server.

```sh
npm ci
npm run site
node tools/serve.mjs dist/site 8733
```

`dist/site` contains `index.html`, `workspace.js`, `workspace-worker.js`, TSMeTTa's matching `_runtime` directory, fonts, and licence notices. Its `examples/` directory carries the runnable sources, provenance and upstream license notices linked from `THIRD-PARTY-NOTICES.md`. Keep them together. Runtime URLs resolve relative to the page, including under `/mettagrapher/`. A custom content security policy must allow the same-origin worker and WebAssembly runtime.

Workspaces are retained for the lifetime of the browser tab. Export source through Share before a reload or deployment refresh; there is no browser-storage migration. The example source is bundled from `examples/` on every build. The catalog's `opening` flags select the initial eight programs independently of the chooser and README exports; adding a lesson does not add startup evaluations.

The export panel keeps the reader's export choices in the browser's local storage under `mettagrapher.export`, and nothing else is stored there. A value the page cannot read is replaced by the defaults, with a notice. Where the browser refuses storage, the choices last until the tab closes. The video encoder is a separate file, `workspace-video.js`, loaded only when a video is asked about, so a deployment serves it beside `workspace.js`.

When the repository becomes public, select **Settings → Pages → Build and deployment → Source → GitHub Actions**. The Pages workflow runs on public conversion, pushes to `main`, and manual dispatch. If conversion happens before Pages is enabled, rerun the workflow after enabling it. Its public URL will be [mestto.github.io/mettagrapher](https://mestto.github.io/mettagrapher/).

The workflow skips deployment while the repository is private. No visibility change is part of the build. Follow [GitHub's Pages workflow setup](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for repository permissions and the `github-pages` environment.

To validate the published layout locally, run `node tools/workspace-page.mjs --check --site` after `npm run site`. This serves the actual artifact under `/mettagrapher/` and checks engine boot, editing, exports, graph movement, keyboard controls, and narrow screens in Chrome. Set `METTAGRAPHER_CHROME` if Chrome is not in a standard system location. The check keeps Chrome's profile in the checkout's `ai-tmp/`, and its socket and shared memory in `$XDG_RUNTIME_DIR`, or the system temp directory where that is unset.

To roll back a deployment, revert the affected commit on `main` and let the workflow rebuild. Changing repository visibility does not replace the built artifact; the deployment job does.

# Package name

The Node package and its command are named `mettagrapher`. Build with `npm run build` before importing the checkout. The package has not been published to a registry.
