// Fixtures next to the tests that read them, and the engine sources next to
// the module that mounts them.
//
// `tsc` emits only what it compiles, so a `.json` a test reads through
// `import.meta.url` is not there when the test runs from `build/`, and neither
// is a program under `fixtures/programs/`. Copied rather than imported, because
// these files are inputs and the answers `npm run record` wrote for them, read
// and compared as data rather than typed as code.
import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// Which tree was emitted, so a build to a scratch directory can be run the same
// way as the one `npm run build` makes.
const out = join(root, process.argv[2] ?? "build");
const into = join(out, "test", "fixtures");
await mkdir(into, { recursive: true });
await cp(join(root, "test", "fixtures"), into, { recursive: true });

// `analysis.metta` and `analysis.pl` are asked of the ENGINE, not compiled, so
// `tsc` does not carry them and `analysis.ts` resolves them beside itself.
for (const name of ["analysis.metta", "analysis.pl"]) {
  await cp(join(root, "src", name), join(out, "src", name));
}
