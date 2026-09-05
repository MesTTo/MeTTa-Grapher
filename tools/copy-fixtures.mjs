// Fixtures next to the tests that read them.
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
