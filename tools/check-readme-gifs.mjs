// Purpose: verify the README's animations against their manifest, the example sources and the
//   README's own links, run as `npm run docs:check` and called by `test/readme-gifs.test.ts`.
// Assumes: `docs/media/manifest.json` holds one record per example and view, and
//   `examples/index.json` names every example with the views it is drawn in.
// Guarantees: `checkReadmeGifs` reports every problem it finds rather than the first, each line
//   naming the file and the check it failed, and throws once with all of them; a GIF counts as
//   moving once one composited frame differs from the first in its RGB, as the checker this
//   replaces compared Pillow's `seek` then `convert("RGB")` of each.
// Decides: the frames of a GIF are decoded only until one differs from the first. The SHA-256
//   check already pins every byte of the file, so decoding the rest would verify nothing new.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import omggif from "omggif";

/**
 * Every frame of a GIF as it is shown: each drawn over what the frame before it left, after that
 * frame's disposal, with a transparent pixel keeping what lies under it. The canvas is yielded
 * in place, so a caller wanting to keep a frame copies it. The screen starts as the background
 * colour, which is what shows where no image covers it, and disposal 2 restores a frame's area
 * to it.
 * [source 2026-09-26T21:52:10+10:00: https://www.w3.org/Graphics/GIF/spec-gif89a.txt section 23,
 *   disposal method 2 restores the frame's area to the background and 3 to what it was before]
 * Time: W*H per frame decoded. Space: two W*H*4 canvases, the second only while a frame asks
 *   to be restored.
 */
function* composited(reader, background) {
  const { width, height } = reader;
  const canvas = new Uint8Array(width * height * 4);
  for (let at = 0; at < canvas.length; at += 4) canvas.set(background, at);
  let before = null;
  let last = null;
  for (let index = 0; index < reader.numFrames(); index += 1) {
    if (last !== null && last.disposal === 2) {
      const left = Math.max(0, last.x);
      const right = Math.min(width, last.x + last.width);
      for (let row = Math.max(0, last.y); row < Math.min(height, last.y + last.height); row += 1) {
        for (let at = (row * width + left) * 4; at < (row * width + right) * 4; at += 4) canvas.set(background, at);
      }
    } else if (last !== null && last.disposal === 3 && before !== null) {
      canvas.set(before);
    }
    const info = reader.frameInfo(index);
    before = info.disposal === 3 ? canvas.slice() : null;
    reader.decodeAndBlitFrameRGBA(index, canvas);
    last = info;
    yield canvas;
  }
}

/** Whether two RGBA canvases show different colours anywhere, alpha aside. */
function rgbDiffers(left, right) {
  for (let at = 0; at < left.length; at += 4) {
    if (left[at] !== right[at] || left[at + 1] !== right[at + 1] || left[at + 2] !== right[at + 2]) {
      return true;
    }
  }
  return false;
}

/** Whether any frame of the GIF shows something the first does not. */
function moves(reader, background) {
  let first = null;
  for (const canvas of composited(reader, background)) {
    if (first === null) first = canvas.slice();
    else if (rgbDiffers(canvas, first)) return true;
  }
  return false;
}

/**
 * The logical screen's background colour as RGBA, or transparent where the GIF has no global
 * colour table to index: its index is byte 11, the Logical Screen Descriptor's sixth byte after
 * the six of the header, into the table that starts at byte 13.
 * [source 2026-09-26T21:53:57+10:00: https://www.w3.org/Graphics/GIF/spec-gif89a.txt sections 18
 *   and 19, "the color used for those pixels on the screen that are not covered by an image"]
 */
function backgroundOf(bytes) {
  if ((bytes[10] & 0x80) === 0) return [0, 0, 0, 0];
  const at = 13 + bytes[11] * 3;
  return [bytes[at], bytes[at + 1], bytes[at + 2], 255];
}

/**
 * Check every README animation under `root`, and answer how many records and frames there are.
 *
 * @param {string} root the repository, holding `docs/media/`, `examples/` and `README.md`
 * @returns {Promise<{ records: number, frames: number }>}
 */
export async function checkReadmeGifs(root) {
  const { records } = JSON.parse(await readFile(join(root, "docs", "media", "manifest.json"), "utf8"));
  const examples = JSON.parse(await readFile(join(root, "examples", "index.json"), "utf8"));
  const readme = await readFile(join(root, "README.md"), "utf8");
  const problems = [];
  const wanted = new Set(examples.flatMap((example) => example.views.map((view) => `${example.id}/${view}`)));
  const recorded = records.map((record) => `${record.example}/${record.view}`);
  for (const pair of wanted) {
    if (!recorded.includes(pair)) problems.push(`manifest.json: coverage: no record draws ${pair}`);
  }
  for (const pair of new Set(recorded)) {
    if (!wanted.has(pair)) problems.push(`manifest.json: coverage: ${pair} is not an example's view`);
    const times = recorded.filter((one) => one === pair).length;
    if (times > 1) problems.push(`manifest.json: coverage: ${pair} is recorded ${times} times`);
  }
  let frames = 0;
  for (const record of records) {
    const file = record.file;
    if (!readme.includes(`(docs/media/${file})`)) problems.push(`${file}: README link: README.md does not link it`);
    const bytes = await readFile(join(root, "docs", "media", file));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (sha256 !== record.sha256) problems.push(`${file}: sha256: ${sha256}, manifest says ${record.sha256}`);
    const source = await readFile(join(root, "examples", `${record.example}.metta`), "utf8");
    if (source !== record.source) problems.push(`${file}: source: examples/${record.example}.metta is not the recorded source`);
    let reader;
    try {
      reader = new omggif.GifReader(bytes);
    } catch (error) {
      problems.push(`${file}: decoding: ${error.message}`);
      continue;
    }
    if (reader.numFrames() !== record.frames) {
      problems.push(`${file}: frame count: ${reader.numFrames()}, manifest says ${record.frames}`);
    }
    if (reader.width !== record.width || reader.height !== record.height) {
      problems.push(`${file}: dimensions: ${reader.width}x${reader.height}, manifest says ${record.width}x${record.height}`);
    }
    try {
      if (!moves(reader, backgroundOf(bytes))) problems.push(`${file}: motion: every frame shows what the first does`);
    } catch (error) {
      problems.push(`${file}: decoding: ${error.message}`);
    }
    frames += reader.numFrames();
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));
  return { records: records.length, frames };
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  try {
    const { records, frames } = await checkReadmeGifs(root);
    console.log(`${frames} frames across ${records} moving GIFs; hashes, dimensions, links and canonical sources match.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
