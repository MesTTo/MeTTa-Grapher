/**
 * Purpose: the commands run, write what they say they write, and refuse by
 *   name rather than by stack.
 * Assumes: each test's files go under `build/cli/`, which every build deletes.
 */

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { FACES } from "../src/color.js";
import { readDeck } from "../src/present.js";
import { facesIn } from "../src/typefaces.js";
import { missing } from "../src/installation.js";

const run = promisify(execFile);
const CLI = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const SCRATCH = fileURLToPath(new URL("../cli/", import.meta.url));
const PROGRAM = "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)\n";
/** A program that sets its own pacing, so a GIF of it is a handful of frames. */
const QUICK = "!(add-atom &mettagrapher (= (setting animation frames-per-step) 1))\n!(+ 1 2)\n";

/** A directory this test owns, under the build's own scratch. */
function scratch(): string {
  mkdirSync(SCRATCH, { recursive: true });
  return mkdtempSync(join(SCRATCH, "run-"));
}

/** The logical screen a GIF declares, as its header spells it. */
function screen(bytes: Buffer): string {
  assert.equal(bytes.subarray(0, 6).toString("latin1"), "GIF89a");
  return `${bytes.readUInt16LE(6)}x${bytes.readUInt16LE(8)}`;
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

  // TSMeTTa's tracer printed nothing for a program asking only `match`
  // [reported 2026-10-01: `cli.js trace grapher/facts.metta` printed no lines].
  test("trace prints the matches of a program whose questions are matches", async () => {
    const where = scratch();
    const path = join(where, "facts.metta");
    writeFileSync(path, "(depends app express)\n(depends express debug)\n\n!(match &self (depends app $x) $x)\n");
    const { stdout } = await run("node", [CLI, "trace", path]);

    assert.equal(stdout, "d0 call (match &self (depends app $x) $x)\nd0 exit (match &self (depends app $x) $x) -> express\n");
  });

  test("trace names a form the engine refused and fails", async () => {
    const where = scratch();
    const path = join(where, "missing.metta");
    writeFileSync(path, "!(import! &self nosuchmodule)\n!(+ 1 2)\n");
    const failed = await run("node", [CLI, "trace", path]).catch((error: unknown) => error);

    assert.equal((failed as { code?: number }).code, 1);
    assert.match(String((failed as { stderr?: string }).stderr), /nosuchmodule/);
  });

  // A reader that has what it wants closes the pipe; the next write fails with
  // EPIPE, which ended the command with an unhandled 'error' stack
  // [measured 2026-10-01T04:33:30+10:00: `cli.js trace resolve.metta | head`].
  test("a reader that stops reading early ends the command quietly", async () => {
    const where = scratch();
    const path = join(where, "down.metta");
    // Enough lines to outlast a pipe's buffer after the reader has gone.
    writeFileSync(path, "!(add-atom &mettagrapher (= (setting evaluation max-events) 100000))\n" +
      "(= (down $n) (if (> $n 0) (down (- $n 1)) 0))\n!(down 3000)\n");
    const child = spawn("node", [CLI, "trace", path], { stdio: ["ignore", "pipe", "pipe"] });
    let said = "";
    child.stderr.on("data", (chunk: Buffer) => { said += chunk.toString(); });
    child.stdout.once("data", () => child.stdout.destroy());
    const status = await new Promise<number | null>((done) => child.on("close", (code) => done(code)));

    assert.equal(said, "");
    assert.equal(status, 0);
  });

  test("index counts one head as one head", async () => {
    const where = scratch();
    writeFileSync(join(where, "fact.metta"), PROGRAM);
    writeFileSync(join(where, "two.metta"), `${PROGRAM}!(fact 2)\n`);
    const { stdout } = await run("node", [CLI, "index", where]);

    assert.match(stdout, /^fact\.metta +1 head$/m);
    assert.match(stdout, /^two\.metta +2 heads$/m);
  });

  // npm links a bin file as the command itself, so one that does not start
  // with this line is run without node [source: npm's package.json
  // documentation, bin]; `npx mettagrapher` could not start.
  test("the command starts with the line npm runs a bin file with node by", () => {
    assert.ok(readFileSync(CLI, "utf8").startsWith("#!/usr/bin/env node\n"));
  });

  // A copy of the build without its node_modules failed on tsmetta with
  // Node's ERR_MODULE_NOT_FOUND stack [reported 2026-10-01, a vendored copy].
  test("a copy without its dependencies names each one it lacks", async () => {
    const where = scratch();
    // A resolve hook finds neither package, as a copy without them would not.
    writeFileSync(join(where, "hide.mjs"), `const HIDDEN = ["tsmetta", "@resvg/resvg-js"];
export async function resolve(specifier, context, next) {
  if (HIDDEN.some((name) => specifier === name || specifier.startsWith(name + "/"))) {
    const error = new Error("Cannot find package '" + specifier + "' imported from " + context.parentURL);
    error.code = "ERR_MODULE_NOT_FOUND";
    throw error;
  }
  return next(specifier, context);
}
`);
    writeFileSync(join(where, "register.mjs"), `import { register } from "node:module";\nregister("./hide.mjs", import.meta.url);\n`);
    const failed = await run("node", ["--import", join(where, "register.mjs"), CLI, "--help"]).catch((error: unknown) => error);

    assert.equal((failed as { code?: number }).code, 1);
    assert.equal(String((failed as { stderr?: string }).stderr),
      "mettagrapher cannot find @resvg/resvg-js and tsmetta, which it needs; install it with its dependencies " +
        "(npm install mettagrapher, or npm install in its folder) rather than copying its build alone\n");
    const unresolved = (name: string): never => { throw Object.assign(new Error(name), { code: "ERR_MODULE_NOT_FOUND" }); };
    assert.deepEqual(missing(["a", "b", "c"], (name) => name === "b" ? name : unresolved(name)), ["a", "c"]);
    assert.throws(() => missing(["a"], () => { throw new TypeError("not a lookup failure"); }), TypeError);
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
    // It stands alone: every face its text is set in travels inside it.
    for (const face of facesIn(drawn, FACES)) {
      assert.ok(drawn.includes(`@font-face{font-family:"${face.family}";font-weight:${face.weight};font-style:${face.style};src:url(data:font/otf;base64,`), face.file);
    }
    assert.ok(facesIn(drawn, FACES).length > 0, "the drawing names no bundled face");
  });

  test("gif writes the reduction as an animation in the view it is given", async () => {
    const where = scratch();
    const path = join(where, "sum.metta");
    writeFileSync(path, QUICK);
    const screens = new Map<string, string>();
    for (const view of ["graph", "blocks", "side-by-side"]) {
      const out = join(where, `${view}.gif`);
      await run("node", [CLI, "gif", path, out, "--view", view]);
      screens.set(view, screen(readFileSync(out)));
    }
    assert.equal(new Set(screens.values()).size, 3, JSON.stringify([...screens]));
  });

  test("gif without a file writes the animation to standard output", async () => {
    const where = scratch();
    const path = join(where, "sum.metta");
    writeFileSync(path, QUICK);
    const { stdout } = await run("node", [CLI, "gif", path], { encoding: "buffer", maxBuffer: 1 << 26 });
    assert.match(screen(stdout), /^\d+x\d+$/);
  });

  test("--view is refused where nothing is animated, and so is a view nothing draws", async () => {
    const where = scratch();
    const path = join(where, "sum.metta");
    writeFileSync(path, QUICK);
    const elsewhere = await run("node", [CLI, "svg", path, "--view", "graph"]).catch((error: unknown) => error);
    assert.match(String((elsewhere as { stderr?: string }).stderr), /--view is an option of gif and present alone/);
    const sideways = await run("node", [CLI, "gif", path, "--view", "sideways"]).catch((error: unknown) => error);
    assert.match(
      String((sideways as { stderr?: string }).stderr),
      /--view must be one of blocks, graph, side-by-side, got sideways/,
    );
  });

  test("present writes one page that presents each program it is given as a slide", async () => {
    const where = scratch();
    const first = join(where, "fact.metta"), second = join(where, "sum.metta");
    writeFileSync(first, PROGRAM);
    writeFileSync(second, QUICK);
    const out = join(where, "deck.html");
    await run("node", [CLI, "present", first, second, "--view", "side-by-side", "--title", "Two programs", "-o", out], { maxBuffer: 1 << 26 });

    const page = readFileSync(out, "utf8");
    assert.match(page, /^<!doctype html>/);
    assert.match(page, /<title>Two programs<\/title>/);
    const packet = /<script id="deck-packet" type="application\/json">([^<]*)<\/script>/.exec(page)?.[1];
    assert.ok(packet !== undefined);
    const deck = readDeck(JSON.parse(packet));
    assert.deepEqual([deck.view, deck.slides.map((slide) => slide.name)], ["side-by-side", ["fact", "sum"]]);
  });

  test("present without --out writes the page to standard output, and wants a program", async () => {
    const where = scratch();
    const path = join(where, "sum.metta");
    writeFileSync(path, QUICK);
    const { stdout } = await run("node", [CLI, "present", path], { maxBuffer: 1 << 26 });
    assert.match(stdout, /^<!doctype html>[^]*<\/html>\n$/);
    const none = await run("node", [CLI, "present"]).catch((error: unknown) => error);
    assert.match(String((none as { stderr?: string }).stderr), /present wants a program/);
  });

  test("--out and --title are refused by the commands that do not take them", async () => {
    const where = scratch();
    const path = join(where, "sum.metta");
    writeFileSync(path, QUICK);
    const out = await run("node", [CLI, "svg", path, "--out", join(where, "x.svg")]).catch((error: unknown) => error);
    assert.match(String((out as { stderr?: string }).stderr), /--out is an option of present alone/);
    const titled = await run("node", [CLI, "gif", path, "--title", "t"]).catch((error: unknown) => error);
    assert.match(String((titled as { stderr?: string }).stderr), /--title is an option of present alone/);
  });

  test("an unknown command is refused by name, with a failing status", async () => {
    const failed = await run("node", [CLI, "flibble"]).catch((error: unknown) => error);

    assert.ok(failed instanceof Error);
    assert.match(String((failed as { stderr?: string }).stderr), /unknown command flibble/);
  });

  test("no command at all prints what the commands are", async () => {
    const failed = await run("node", [CLI]).catch((error: unknown) => error);
    const said = String((failed as { stdout?: string }).stdout);

    assert.match(said, /mettagrapher <command>/);
    for (const command of ["trace", "svg", "page", "gif", "present", "index"]) {
      assert.match(said, new RegExp(`\\n  ${command} `));
    }
  });
});
