/**
 * Purpose: provision the frozen Python oracle and example corpus.
 * Assumes: git can fetch referenceKernel.repository from package.json.
 * Guarantees: an existing checkout must match its release and be clean.
 *   [source: tools/pin-reference.mjs:provision; commit=25688ea0aeeb8437e26cc73f9e5475def94f82e6]
 * Owns resources: repos/ holds the reference checkout until explicitly removed.
 * Decides: TSMeTTa comes from npm; this checkout never supplies the app runtime.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { referenceKernel: pin } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
for (const field of ["release", "repository", "checkout"]) {
  if (typeof pin?.[field] !== "string" || pin[field].length === 0) {
    throw new Error(`package.json has no referenceKernel.${field}`);
  }
}
const into = join(root, pin.checkout);
const git = (...args) => execFileSync("git", ["-C", into, ...args], { encoding: "utf8" }).trim();

function provision() {
  if (!existsSync(join(into, ".git"))) {
    mkdirSync(dirname(into), { recursive: true });
    execFileSync("git", ["clone", "--branch", pin.release, "--depth", "1", pin.repository, into], {
      stdio: "inherit",
    });
  }
  const wanted = git("rev-parse", "--verify", "--end-of-options", `${pin.release}^{commit}`);
  if (git("rev-parse", "HEAD") !== wanted || git("status", "--porcelain", "--untracked-files=no")) {
    throw new Error(`${into} must be a clean checkout of ${pin.release} (${wanted})`);
  }
  console.log(`Python reference and corpus: ${into} at ${wanted}`);
}
provision();
