// Purpose: package the browser workspace as a GitHub Pages site.
// Guarantees: only browser artifacts and licence notices enter dist/site; the
//   bundled faces go in as fonts/ with their licence.
// [tested: node tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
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
await cp(join(source, "_runtime"), join(target, "_runtime"), { recursive: true });
await cp(join(source, "fonts"), join(target, "fonts"), { recursive: true });
for (const name of ["LICENSE", "THIRD-PARTY-NOTICES.md"]) await cp(join(root, name), join(target, name));
console.log(`GitHub Pages site: ${target}`);
