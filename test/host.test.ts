/**
 * Purpose: the platform seam is the only thing that knows what platform this
 *   is, and everything above it works the same whichever host is installed.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { engineRoot, open } from "../src/engine.js";
import { host, useHost, type Host } from "../src/host.js";
import { DEFAULT_HOST } from "../src/host.default.js";
import { ANALYSIS_SPACE, register, rewrites } from "../src/analysis.js";

describe("what differs between Node and a browser", () => {
  test("the default host finds the engine's own tree", () => {
    assert.match(engineRoot(), /^\//);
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
      fileURLToPath(new URL("../../src/host.browser.ts", import.meta.url)),
      "utf8",
    );

    assert.equal(typeof browser.DEFAULT_HOST.install, "function");
    assert.doesNotMatch(source, /node:|process\./);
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
