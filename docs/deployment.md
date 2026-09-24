# GitHub Pages

The site is a static build of the TSMeTTa workspace. It needs no application server.

```sh
npm ci
npm run site
python3 -m http.server 8733 --directory dist/site
```

`dist/site` contains `index.html`, `workspace.js`, `workspace-worker.js`, TSMeTTa's matching `_runtime` directory, and licence notices. Keep them together. Runtime URLs resolve relative to the page, including under `/mettagrapher/`. A custom content security policy must allow the same-origin worker and WebAssembly runtime.

Workspaces are retained for the lifetime of the browser tab. Export source through Share before a reload or deployment refresh; there is no browser-storage migration. The example source is bundled from `examples/` on every build.

When the repository becomes public, select **Settings → Pages → Build and deployment → Source → GitHub Actions**. The Pages workflow runs on public conversion, pushes to `main`, and manual dispatch. If conversion happens before Pages is enabled, rerun the workflow after enabling it. Its public URL will be [mestto.github.io/mettagrapher](https://mestto.github.io/mettagrapher/).

The workflow skips deployment while the repository is private. No visibility change is part of the build. Follow [GitHub's Pages workflow setup](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for repository permissions and the `github-pages` environment.

To validate the published layout locally, run `node tools/workspace-page.mjs --check --site` after `npm run site`. This serves the actual artifact under `/mettagrapher/` and checks engine boot, editing, exports, graph movement, keyboard controls, and narrow screens in Chrome. Set `PETTAGRAPHER_CHROME` if Chrome is not in a standard system location.

To roll back a deployment, revert the affected commit on `main` and let the workflow rebuild. Changing repository visibility does not replace the built artifact; the deployment job does.

# Imports

Python now installs and imports as `mettagrapher`. Change `import pettagrapher` and `from pettagrapher...` to `mettagrapher`, then reinstall the package. Submodule names and rendering calls are unchanged. The native Python library still requires PeTTa's Python runtime.

The Node package and command are also named `mettagrapher`. Build with `npm run build` before importing the checkout. Neither package has been published to a package registry by this change.
