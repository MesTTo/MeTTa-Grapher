/**
 * Purpose: hold `tools/check-readme-gifs.mjs` to passing the README's real
 *   animations, and to failing, by file and by check, each way one can be wrong.
 * Assumes: the repository root holds `docs/media/`, `examples/` and `README.md`;
 *   the tampered trees are written under `build/readme-gifs/`, which every build
 *   deletes.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { gifEncoder } from "../src/raster.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SCRATCH = fileURLToPath(new URL("../readme-gifs/", import.meta.url));

type Check = (root: string) => Promise<{ records: number; frames: number }>;
const { checkReadmeGifs } = (await import(
  new URL("../../tools/check-readme-gifs.mjs", import.meta.url).href
)) as { checkReadmeGifs: Check };

interface MediaRecord {
  file: string;
  example: string;
  view: string;
  source: string;
  frames: number;
  width: number;
  height: number;
  sha256: string;
}

interface Tree {
  root: string;
  record: MediaRecord;
  write(record: MediaRecord): Promise<void>;
}

/**
 * A tree holding one of the real animations, the smallest, with its manifest
 * record, its example, the example index naming only that view, and a README
 * linking it; what `tamper` does to it is the only thing wrong with it.
 */
async function treeWith(name: string, tamper: (tree: Tree) => Promise<void>): Promise<string> {
  const { records } = JSON.parse(
    await readFile(join(ROOT, "docs", "media", "manifest.json"), "utf8"),
  ) as { records: MediaRecord[] };
  const record = [...records].sort((a, b) => a.frames - b.frames)[0] as MediaRecord;
  const root = join(SCRATCH, name);
  await rm(root, { recursive: true, force: true });
  await mkdir(join(root, "docs", "media"), { recursive: true });
  await mkdir(join(root, "examples"), { recursive: true });
  await copyFile(join(ROOT, "docs", "media", record.file), join(root, "docs", "media", record.file));
  await copyFile(join(ROOT, "examples", `${record.example}.metta`), join(root, "examples", `${record.example}.metta`));
  await writeFile(
    join(root, "examples", "index.json"),
    JSON.stringify([{ id: record.example, views: [record.view] }]),
  );
  await writeFile(join(root, "README.md"), `![one](docs/media/${record.file})\n`);
  const write = (changed: MediaRecord): Promise<void> =>
    writeFile(join(root, "docs", "media", "manifest.json"), JSON.stringify({ records: [changed] }));
  await write(record);
  await tamper({ root, record, write });
  return root;
}

/** The one problem a tampered tree is refused for. */
async function refusal(root: string): Promise<string> {
  try {
    await checkReadmeGifs(root);
  } catch (error) {
    return (error as Error).message;
  }
  return assert.fail(`${root} was accepted`);
}

describe("the README's animations", () => {
  test("every real animation is recorded, linked, sourced and moving", async () => {
    const { records, frames } = await checkReadmeGifs(ROOT);
    assert.ok(records > 0 && frames > records, `${records} records, ${frames} frames`);
  });

  test("the untouched one-animation tree passes, so each refusal below is its tamper's alone", async () => {
    const root = await treeWith("untouched", async () => {});
    assert.equal((await checkReadmeGifs(root)).records, 1);
  });

  const tampers: [string, (tree: Tree) => Promise<void>, (file: string) => string][] = [
    [
      "one byte of the GIF changed",
      async ({ root, record }) => {
        const path = join(root, "docs", "media", record.file);
        const bytes = await readFile(path);
        const at = Math.floor(bytes.length / 2);
        bytes[at] = (bytes[at] as number) ^ 0xff;
        await writeFile(path, bytes);
      },
      (file) => `${file}: sha256:`,
    ],
    [
      "a dimension the manifest gets wrong",
      ({ record, write }) => write({ ...record, width: record.width + 1 }),
      (file) => `${file}: dimensions:`,
    ],
    [
      "a frame count the manifest gets wrong",
      ({ record, write }) => write({ ...record, frames: record.frames + 1 }),
      (file) => `${file}: frame count:`,
    ],
    [
      "a source that is not the example's",
      ({ record, write }) => write({ ...record, source: `${record.source};\n` }),
      (file) => `${file}: source:`,
    ],
    [
      "a README that does not link it",
      ({ root }) => writeFile(join(root, "README.md"), "no animations here\n"),
      (file) => `${file}: README link:`,
    ],
    [
      "a view the manifest draws twice",
      ({ record, root }) =>
        writeFile(
          join(root, "docs", "media", "manifest.json"),
          JSON.stringify({ records: [record, record] }),
        ).then(() => undefined),
      () => "manifest.json: coverage:",
    ],
    [
      "every frame the same",
      async ({ root, record, write }) => {
        // Three copies of one picture, at the recorded size, with the manifest
        // brought up to date, so standing still is the only thing wrong.
        const encoder = await gifEncoder();
        const rgba = new Uint8Array(record.width * record.height * 4).fill(200);
        const palette = encoder.quantize(rgba, 256);
        const index = encoder.applyPalette(rgba, palette);
        const gif = encoder.GIFEncoder();
        for (let frame = 0; frame < 3; frame += 1) {
          gif.writeFrame(index, record.width, record.height, { palette, delay: 100 });
        }
        gif.finish();
        const bytes = gif.bytes();
        await writeFile(join(root, "docs", "media", record.file), bytes);
        await write({
          ...record,
          frames: 3,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      },
      (file) => `${file}: motion:`,
    ],
  ];
  for (const [name, tamper, says] of tampers) {
    test(`${name} is refused, naming the file and the check`, async () => {
      let file = "";
      const root = await treeWith(name.replaceAll(" ", "-"), async (tree) => {
        file = tree.record.file;
        await tamper(tree);
      });
      assert.ok((await refusal(root)).includes(says(file)), `${name}: ${await refusal(root)}`);
    });
  }
});
