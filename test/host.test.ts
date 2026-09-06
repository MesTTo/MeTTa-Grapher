/**
 * Purpose: the platform seam is the only thing that knows what platform this
 *   is, and everything above it works the same whichever host is installed.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { engineRoot, open } from "../src/engine.js";
import { host, useHost, type Host } from "../src/host.js";
import { DEFAULT_HOST } from "../src/host.default.js";
import { ANALYSIS_SPACE, register, rewrites } from "../src/analysis.js";

/**
 * The repository root, found the way every JavaScript tool finds it: walk up
 * until a directory holds `package.json`.
 *
 * This test reads SOURCE, and how far the built file sits below the root is a
 * property of the output directory rather than a fact about the repository.
 * Counting `..` assumed `build/test`, so the suite could not be run from a build
 * anywhere else.
 * [source: the find-up rule Node's own module resolution and `pkg-dir` use]
 */
function repositoryRoot(): string {
  let at = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(at, "package.json"))) {
    const above = dirname(at);
    if (above === at) throw new Error("no package.json above this test");
    at = above;
  }
  return at;
}

describe("what differs between Node and a browser", () => {
  test("the default host finds the engine's own tree", () => {
    assert.match(engineRoot() ?? "", /^\//);
    assert.equal(typeof host().install, "function");
    // And it is this platform's own, reached without anything asking for it.
    assert.equal(host(), DEFAULT_HOST);
  });

  test("the browser host reads no file and no environment", async () => {
    // Which is the whole point: `package.json`'s `browser` field points a
    // bundler at it instead of the Node one, so the `node:` imports never enter
    // a browser bundle.
    const browser = await import("../src/host.browser.js");
    const source = readFileSync(
      join(repositoryRoot(), "src", "host.browser.ts"),
      "utf8",
    );

    assert.doesNotMatch(source, /node:|process\./);
    // And it is CALLED here, not merely imported: a host that only looked right
    // was reaching into metta-node's private `#swipl` and would have thrown the
    // first time anything asked it.
    const installed = browser.DEFAULT_HOST.install(
      undefined as unknown as Parameters<typeof browser.DEFAULT_HOST.install>[0],
    );

    assert.match(installed.question, /pettagrapher-fired/);
    // Null, because metta-node exposes `mount`, which reads a host directory,
    // and nothing that writes bytes into the engine's filesystem from memory.
    // A browser therefore cannot hand the engine `analysis.pl` at all.
    assert.equal(installed.directory, null);
    // The engine's own tree, beside the page. metta-node 0.8.0 FETCHES the
    // runtime it was packed with from a directory the caller names, and
    // `tools/bundle-workspace.mjs` copies that directory to `_runtime/` next to
    // the page. Absolute, because a relative root is resolved against a default
    // the package builds out of `import.meta.url`, which an IIFE has none of.
    const had = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      value: { baseURI: "https://example.test/where/page.html" },
      configurable: true,
    });
    try {
      assert.equal(
        browser.DEFAULT_HOST.root(),
        "https://example.test/where/_runtime/",
      );
    } finally {
      if (had === undefined) delete (globalThis as { document?: unknown }).document;
      else Object.defineProperty(globalThis, "document", had);
    }
  });

  test("what a platform cannot install is absent rather than fatal", async () => {
    // The three predicates `analysis.pl` defines are the engine's reader token
    // classes and the relative-import base. Without them a literal reads as the
    // drawing's own fallback makes it and an import resolves where it did
    // before, which is a smaller drawing rather than no drawing.
    const real = host();
    const engine = await open();
    useHost({ root: real.root, install: () => ({ directory: null, question: "" }) });
    try {
      const { readerTokens, relativeTo } = await import("../src/analysis.js");

      assert.deepEqual(readerTokens(engine), []);
      assert.equal(relativeTo(engine, "/somewhere", () => "ran"), "ran");
    } finally {
      useHost(real);
      engine.dispose();
    }
  });

  test("a host that installs the sources itself is enough", async () => {
    // A browser has no filesystem to mount from: it writes the two sources
    // into the wasm filesystem instead. This stands in for that by handing the
    // question over directly and mounting nothing but the one file the Prolog
    // import needs.
    const real = host();
    const engine = await open();
    let asked = 0;
    const bundled: Host = {
      root: () => real.root(),
      install: (each) => {
        asked += 1;
        return real.install(each);
      },
    };
    useHost(bundled);
    try {
      register(engine);
      const [found] = rewrites(engine, engine.parse("(fact 3)"), [
        [engine.parse("(fact $n)"), engine.parse("(* $n (fact (- $n 1)))")],
      ]);

      assert.equal(asked, 1, "the seam was asked exactly once");
      assert.ok(found !== undefined, "and the matcher still answered");
      assert.equal(ANALYSIS_SPACE, "&pettagrapher-analysis");
    } finally {
      useHost(real);
      engine.dispose();
    }
  });
});
