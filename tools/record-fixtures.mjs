/**
 * Purpose: rewrite every recorded fixture under test/fixtures from what the
 *   compiled record modules compute, in one canonical JSON form, so a change in
 *   behaviour shows up as a reviewable diff of those files.
 * Assumes: `npm run build` has compiled every `test/*-record.ts` into
 *   `build/test`, which `npm run record` does first; each exports `RECORDED`,
 *   the files it writes mapped to a recorder taking a freshly booted engine.
 * Guarantees: every file is claimed by exactly one module, or nothing is
 *   written; each module runs in a process of its own and each recorder gets an
 *   engine of its own, so no recorder sees another's atoms or palette; a file is
 *   written only when its canonical text changed, so running twice changes
 *   nothing [tested 2026-09-26T18:19:54+10:00: npm run record after npm test left
 *   all 23 files unchanged]; a value JSON cannot hold exactly is refused with its
 *   path, by `canonicalJson` in `test/fixture.ts`.
 * Fails when: a recorder throws, answers something other than JSON data, or a
 *   named file has no recorder; the command then exits 1 and says which.
 * Owns resources: one child process per record module and one engine per
 *   recorder inside it, each disposed however the recorder ends.
 * Decides: how many modules record at once, which is `node --test`'s own default.
 *
 * `npm run record` rewrites every file; `npm run record -- blocks-expected.json`
 * rewrites the named ones.
 */

import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { byCodePoint } from "tsmetta";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const built = join(root, "build", "test");
const fixtures = join(root, "test", "fixtures");

/** Every compiled record module and the files it claims, refusing a file claimed twice. */
async function claims() {
  const owners = new Map();
  const modules = readdirSync(built).filter((name) => name.endsWith("-record.js")).sort(byCodePoint);
  for (const name of modules) {
    const { RECORDED } = await import(pathToFileURL(join(built, name)).href);
    if (RECORDED === null || typeof RECORDED !== "object") {
      throw new TypeError(`build/test/${name} exports no RECORDED table`);
    }
    for (const [file, recorder] of Object.entries(RECORDED)) {
      if (typeof recorder !== "function") throw new TypeError(`${name} records ${file} with no function`);
      const earlier = owners.get(file);
      if (earlier !== undefined) throw new Error(`${file} is claimed by both ${earlier} and ${name}`);
      owners.set(file, name);
    }
  }
  return owners;
}

/** Run one module's recorders, each on its own engine, and write what changed. */
async function recordModule(name, wanted) {
  const { RECORDED } = await import(pathToFileURL(join(built, name)).href);
  const { canonicalJson } = await import(pathToFileURL(join(built, "fixture.js")).href);
  const { open } = await import(pathToFileURL(join(root, "build", "src", "engine.js")).href);
  for (const [file, recorder] of Object.entries(RECORDED)) {
    if (wanted.size > 0 && !wanted.has(file)) continue;
    const engine = await open();
    let value;
    try {
      value = await recorder(engine);
    } finally {
      engine.dispose();
    }
    const text = `${canonicalJson(value)}\n`;
    const target = join(fixtures, file);
    const before = existsSync(target) ? readFileSync(target, "utf8") : null;
    if (before !== text) writeFileSync(target, text);
    const verdict = before === text ? "unchanged" : before === null ? "created" : "rewrote";
    console.log(`${verdict} test/fixtures/${file}`);
  }
}

/** One child process per module, `workers` at a time, in module order in the output. */
async function recordAll(owners, wanted) {
  const modules = [...new Set(
    [...owners].filter(([file]) => wanted.size === 0 || wanted.has(file)).map(([, name]) => name),
  )];
  // The same concurrency `node --test` runs these modules' tests at by default:
  // os.availableParallelism() - 1, never less than one
  // [source: https://nodejs.org/api/cli.html#--test-concurrency].
  const workers = Math.max(1, availableParallelism() - 1);
  const results = new Array(modules.length);
  let next = 0;
  async function worker() {
    while (next < modules.length) {
      const index = next;
      next += 1;
      results[index] = await new Promise((resolve) => {
        const child = spawn(
          process.execPath,
          [fileURLToPath(import.meta.url), "--module", modules[index], ...wanted],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
        let output = "";
        child.stdout.on("data", (chunk) => { output += chunk; });
        child.stderr.on("data", (chunk) => { output += chunk; });
        child.on("close", (code, signal) => resolve({ name: modules[index], code, signal, output }));
      });
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, modules.length) }, worker));
  let failed = 0;
  for (const { name, code, signal, output } of results) {
    process.stdout.write(output);
    if (code !== 0) {
      failed += 1;
      console.error(`build/test/${name} failed (${signal ?? `exit ${code}`})`);
    }
  }
  return failed;
}

const argv = process.argv.slice(2);
if (argv[0] === "--module") {
  await recordModule(argv[1], new Set(argv.slice(2)));
} else {
  const wanted = new Set(argv);
  const owners = await claims();
  for (const file of wanted) {
    if (!owners.has(file)) throw new Error(`no record module writes ${file}`);
  }
  process.exitCode = (await recordAll(owners, wanted)) === 0 ? 0 : 1;
}
