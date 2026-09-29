// Purpose: package the browser workspace as a GitHub Pages site.
// Guarantees: dist/site carries browser artifacts, runnable examples and licence
//   notices; relative links in THIRD-PARTY-NOTICES.md retain their targets.
// [source 2026-09-28T23:40:50+10:00: the copy operations below and examples/README.md]
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "build", "browser");
const target = join(root, "dist", "site");
const html = await readFile(join(source, "workspace.html"), "utf8");
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await writeFile(join(target, "index.html"), html);
await writeFile(join(target, ".nojekyll"), "");
await cp(join(source, "workspace.js"), join(target, "workspace.js"));
await cp(join(source, "workspace-worker.js"), join(target, "workspace-worker.js"));
await cp(join(source, "workspace-video.js"), join(target, "workspace-video.js"));
await cp(join(source, "_runtime"), join(target, "_runtime"), { recursive: true });
await cp(join(source, "fonts"), join(target, "fonts"), { recursive: true });
await cp(join(root, "examples"), join(target, "examples"), { recursive: true });
for (const name of ["LICENSE", "THIRD-PARTY-NOTICES.md"]) await cp(join(root, name), join(target, name));
console.log(`GitHub Pages site: ${target}`);
