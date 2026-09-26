/**
 * Purpose: the platform seam is the only thing that knows what platform this
 *   is, it is only where the engine's runtime lives, and everything above it
 *   works the same whichever host is installed.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { engineRoot, open } from "../src/engine.js";
import { host, useHost, type Host } from "../src/host.js";
import { DEFAULT_HOST } from "../src/host.default.js";
import { ANALYSIS_SPACE, readerTokens, register, rewrites } from "../src/analysis.js";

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
    // And it is CALLED here, not merely imported. The engine's own tree, beside
    // the page: TSMeTTa FETCHES the runtime it was packed with from a directory
    // the caller names, and `tools/bundle-workspace.mjs` copies that directory
    // to `_runtime/` next to the page. Absolute, because a relative root is
    // resolved against a default the package builds out of `import.meta.url`,
    // which an IIFE has none of.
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

  test("a host is only where the runtime is, and the analysis registers from text", async () => {
    // Everything the analysis hands the engine is text this package bundles, so
    // a host that says nothing but where the runtime lives is enough for the
    // matcher and for the reader's classes, which is what the browser's is.
    const real = host();
    let asked = 0;
    const rootOnly: Host = {
      root: () => {
        asked += 1;
        return real.root();
      },
    };
    useHost(rootOnly);
    try {
      const engine = await open();
      try {
        register(engine);
        const [found] = rewrites(engine, engine.parse("(fact 3)"), [
          [engine.parse("(fact $n)"), engine.parse("(* $n (fact (- $n 1)))")],
        ]);

        assert.equal(asked, 1, "the seam was asked once, for the root to boot from");
        assert.ok(found !== undefined, "and the matcher still answered");
        assert.ok(
          readerTokens(engine).some(([, constructor, origin]) => constructor.name === "number" && origin === "shipped"),
          "and the reader's own classes came back",
        );
        assert.equal(ANALYSIS_SPACE, "&pettagrapher-analysis");
      } finally {
        engine.dispose();
      }
    } finally {
      useHost(real);
    }
  });
});
