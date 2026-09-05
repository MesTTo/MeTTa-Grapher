/**
 * Purpose: the commands run, write what they say they write, and refuse by
 *   name rather than by stack.
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const CLI = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const PROGRAM = "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)\n";

/** A directory this test owns, under the system's own temporary root. */
function scratch(): string {
  return mkdtempSync(join(tmpdir(), "pettagrapher-cli-"));
}

describe("the command line", () => {
  test("trace prints one line per step the engine took", async () => {
    const where = scratch();
    const path = join(where, "fact.metta");
    writeFileSync(path, PROGRAM);
    const { stdout } = await run("node", [CLI, "trace", path]);

    assert.match(stdout, /^d0 call \(fact 3\)$/m);
    assert.match(stdout, /^d0 exit \(fact 3\) -> 6$/m);
  });

  test("svg writes a drawing to the file it was given", async () => {
    const where = scratch();
    const path = join(where, "fact.metta");
    const out = join(where, "fact.svg");
    writeFileSync(path, PROGRAM);
    await run("node", [CLI, "svg", path, out]);

    const drawn = readFileSync(out, "utf8");
    assert.match(drawn, /^<svg /);
    assert.match(drawn, /class="mg-node/);
  });

  test("an unknown command is refused by name, with a failing status", async () => {
    const failed = await run("node", [CLI, "flibble"]).catch((error: unknown) => error);

    assert.ok(failed instanceof Error);
    assert.match(String((failed as { stderr?: string }).stderr), /unknown command flibble/);
  });

  test("no command at all prints what the commands are", async () => {
    const failed = await run("node", [CLI]).catch((error: unknown) => error);
    const said = String((failed as { stdout?: string }).stdout);

    assert.match(said, /pettagrapher <command>/);
    for (const command of ["trace", "svg", "page", "index"]) {
      assert.match(said, new RegExp(`\\n  ${command} `));
    }
  });
});
