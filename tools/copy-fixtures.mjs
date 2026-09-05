// Fixtures next to the tests that read them, and the engine sources next to
// the module that mounts them.
//
// `tsc` emits only what it compiles, so a `.json` a test reads through
// `import.meta.url` is not there when the test runs from `build/`. Copied
// rather than imported, because these files are records of what another
// implementation answered and are compared as data, not typed as code.
import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const into = join(root, "build", "test", "fixtures");
await mkdir(into, { recursive: true });
await cp(join(root, "test", "fixtures"), into, { recursive: true });

// `analysis.metta` and `analysis.pl` are asked of the ENGINE, not compiled, so
// `tsc` does not carry them and `analysis.ts` resolves them beside itself.
for (const name of ["analysis.metta", "analysis.pl"]) {
  await cp(join(root, "src", name), join(root, "build", "src", name));
}
