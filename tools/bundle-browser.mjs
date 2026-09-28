// Purpose: bundle the drawing and TSMeTTa atom algebra for a browser.
//
// `tools/browser-page.mjs` writes ONE self-contained HTML document that a
// reader opens over `file://`, where a document cannot load ES modules, so the
// script inside it has to be one file. Making one file out of a module graph is
// what a bundler does, so the page runs this package's own block layout, frame
// interpolation and substitution motion rather than a second copy of them.
//
// What comes out is checked rather than hoped for. A browser bundle that has
// quietly picked up `node:fs` or the engine still BUILDS; it fails when a
// reader opens the page. So this refuses to write a bundle whose inputs are not
// exactly the ones a browser can hold, and refuses one whose text carries a
// `require`, a `node:` specifier, the engine, or a sequence that would end the
// `<script>` element it is going to be pasted into.
//
// Assumes: `tsc` has already emitted the tree being bundled.
// Guarantees: `mettagrapher.js` and `mettagrapher.min.js` define the global
//   `mettagrapher` and reach no Node API; `mettagrapher.meta.json` says what
//   went in, so a test can hold the boundary without bundling again.
// Fails when: any of the checks below. It exits 1 and names what it found.

import * as esbuild from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DRAWING_PACKAGES, installedClosure } from "./bundle-inputs.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// Which tree was emitted, so a build to a scratch directory bundles the same
// way `npm run build` does.
const out = resolve(root, process.argv[2] ?? "build");
const shims = join(root, "tools", "browser");

const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const require_ = createRequire(join(root, "package.json"));
const tsmetta = dirname(require_.resolve("tsmetta/package.json"));

/**
 * `package.json`'s `browser` map, re-rooted at the tree being bundled.
 *
 * The map is the DECLARATION -- it is what vite, webpack or rollup read when
 * they bundle this package, and `src/host.ts` names it as the seam that keeps
 * the `node:` imports out of a browser. Its keys are written against the
 * package's own `build/`, so applying them here as well is what lets a build to
 * another directory get the same substitution; esbuild would otherwise miss
 * them, since it matches the key against the path under the package root.
 */
const substituted = new Map();
for (const [from, to] of Object.entries(pkg.browser ?? {})) {
  substituted.set(join(out, relative("build", from)), join(out, relative("build", to)));
}
if (substituted.size === 0) {
  console.error("package.json has no browser field, so host.default.js would be bundled");
  process.exit(1);
}
const substitutedNames = [...substituted.keys()].map((path) =>
  path.slice(path.lastIndexOf("/") + 1).replace(/\./g, "\\."),
);

const browserView = {
  name: "browser-view",
  setup(build) {
    build.onResolve({ filter: new RegExp(`(${substitutedNames.join("|")})$`) }, (args) => {
      const target = substituted.get(resolve(args.resolveDir, args.path));
      return target === undefined ? null : { path: target };
    });
    // The bare specifier means the atom algebra here, and the shim it resolves
    // to says why. Everything else the package offers is asked for by its own
    // subpath and resolves through the package's `exports`.
    build.onResolve({ filter: /^tsmetta$/ }, () => ({
      path: join(shims, "tsmetta.js"),
    }));
  },
};

/** Every input a browser bundle of this package may legitimately hold. */
function unexpected(inputs) {
  const allowed = [
    join(out, "src") + "/",
    shims + "/",
    // The package's own browser build, of which this takes one entry,
    // `tsmetta/atom`. Its chunks are named by content hash, so naming them
    // here would be a lockfile in the wrong place -- what says the engine did
    // not come with them is `FORBIDDEN` below, which refuses the text `swipl`,
    // and the module count and size this prints on every run.
    join(tsmetta, "browser") + "/",
    // What the drawing measures text with, and what that depends on.
    ...installedClosure(root, DRAWING_PACKAGES).map((directory) => directory + "/"),
  ];
  return inputs.filter((input) => {
    const path = resolve(root, input);
    return !allowed.some((each) => (each.endsWith("/") ? path.startsWith(each) : path === each));
  });
}

/**
 * Sequences that must not survive into the output.
 *
 * The first four are the engine and the platform. Resolution already refuses a
 * `node:` import, so finding one in the TEXT means it was made external rather
 * than resolved, and `swipl` means TSMeTTa's engine got in
 * behind the atom algebra.
 *
 * The last two are the DOCUMENT. This bundle is pasted inside a `<script>`
 * element of a self-contained page, and an HTML parser ends that element at the
 * first `</script`, whatever the JavaScript around it means. esbuild already
 * writes that one as `<\/script`, which is the same string to JavaScript and
 * not a tag to HTML -- but only under `platform: "browser"`, and `node` and
 * `neutral` turn it off [source: esbuild CHANGELOG 0.12.5 and the 2022 note
 * adding `--supported:inline-script=false`]. So this check is what says the
 * platform is still browser. `<!--` esbuild does not touch: it opens a comment
 * in a script, so rewriting it blindly would change what the code means, and
 * `<!--` followed by `<script` puts the parser in a state where the element
 * does not end where it looks like it ends. Refusing is the safe half, and no
 * bundle has yet carried one.
 */
const FORBIDDEN = ['require(', '"node:', "'node:", "swipl", "</script", "<!--"];

/** One bundle, with everything about it that is not `minify` said once. */
async function bundled(minify) {
  return esbuild
    .build({
      entryPoints: [join(out, "src", "browser.js")],
      bundle: true,
      write: false,
      metafile: true,
      format: "iife",
      globalName: "mettagrapher",
      // `browser` is not decoration: it is what makes esbuild read the
      // `browser` field, and what makes it write `</script>` as `<\/script`.
      platform: "browser",
      // What the package's own `tsconfig.json` targets, so the bundle is the
      // same JavaScript the tests run.
      target: ["es2023"],
      minify,
      legalComments: "none",
      plugins: [browserView],
      logLevel: "silent",
    })
    .catch((error) => {
      for (const each of error.errors ?? []) {
        console.error(`${each.text} (${each.location?.file ?? "?"})`);
      }
      console.error(
        "\nA browser bundle refuses a module that reaches the engine or a Node API. " +
          "Take it out of src/browser.ts, or move what it needs below that boundary.",
      );
      process.exit(1);
    });
}

const readable = await bundled(false);
const minified = await bundled(true);

let failed = false;
// Resolution visits unused dynamic imports too. Contributions name the modules
// actually emitted after tree shaking; both boundaries are checked below.
const resolved = Object.keys(readable.metafile.inputs).sort();
const inputs = [...new Set(Object.values(readable.metafile.outputs).flatMap(output =>
  Object.entries(output.inputs).filter(([, contribution]) => contribution.bytesInOutput > 0).map(([name]) => name),
))].sort();
const strays = unexpected(resolved);
if (strays.length > 0) {
  console.error("a browser bundle must not hold these:", ...strays.map((s) => `\n  ${s}`));
  failed = true;
}
const has = (name) => resolved.some((input) => input.endsWith(`/src/${name}`));
if (!has("host.browser.js") || has("host.default.js")) {
  console.error(
    "the browser field did not substitute the host: " +
      `host.browser.js ${has("host.browser.js") ? "in" : "MISSING"}, ` +
      `host.default.js ${has("host.default.js") ? "PRESENT" : "out"}`,
  );
  failed = true;
}
for (const [name, built] of [
  ["mettagrapher.js", readable],
  ["mettagrapher.min.js", minified],
]) {
  const text = built.outputFiles[0].text;
  for (const forbidden of FORBIDDEN) {
    const at = text.indexOf(forbidden);
    if (at < 0) continue;
    console.error(
      `${name} carries ${JSON.stringify(forbidden)} at ${at}: ` +
        JSON.stringify(text.slice(Math.max(0, at - 60), at + 60)),
    );
    failed = true;
  }
}
if (failed) process.exit(1);

await mkdir(join(out, "browser"), { recursive: true });
await writeFile(join(out, "browser", "mettagrapher.js"), readable.outputFiles[0].text);
await writeFile(join(out, "browser", "mettagrapher.min.js"), minified.outputFiles[0].text);
await writeFile(
  join(out, "browser", "mettagrapher.meta.json"),
  JSON.stringify(
    {
      inputs: inputs.map((input) => relative(root, resolve(root, input))),
      resolved: resolved.map((input) => relative(root, resolve(root, input))),
      bytes: {
        readable: readable.outputFiles[0].text.length,
        minified: minified.outputFiles[0].text.length,
      },
    },
    null,
    2,
  ),
);
