// The MeTTa Kernel release this repository is built and measured against, put
// on disk and packed into the tarball `package.json` depends on.
//
// The engine used to be somebody's working checkout, and it moved: between one
// sweep and the next `ch07/06-peano.metta` went from 302 frames to 4, and the
// cause was three commits landing in their tree in half an hour
// [docs/journal/2026-09-04, fifteenth thread]. A release is a fixed commit, and
// a tarball of it has an integrity hash npm records, so `npm ci` gets the same
// engine every time and a difference in a drawing is a difference in this
// repository.
//
// Assumes: `git` and `npm` are on PATH, and either a MeTTa Kernel checkout is
//   beside this one or the release can be fetched from `mettaKernel.repository`.
// Guarantees: on success `repos/petta-<release>` is at the release commit with
//   `extensions/node` built, and `repos/metta-node-<release>.tgz` is the packed
//   package `package.json` names. Running it again is a no-op that repacks.
// Fails when: the release is not in any reachable repository, or the checkout
//   on disk is at a different commit. Both throw rather than building against
//   an engine nobody named.
// Owns resources: the git worktree it adds, which `git worktree remove` takes
//   back; nothing here deletes a tree it did not create.
// Decides: the package is installed from a TARBALL rather than from the
//   checkout directory, because the two directories metta-node lists in `files`
//   -- `browser/` and `_runtime/` -- are gitignored, and npm's directory
//   fetcher drops them where `npm pack` keeps them. Without `_runtime/` the
//   installed package carries no engine and every consumer needs `METTA_PATH`.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/**
 * The pin, checked.
 *
 * `mettaKernel` is written out rather than derived so that a test, a shell
 * script and a Python conftest can each READ where the engine is without three
 * copies of the same join; the checks here are what keep the four strings from
 * drifting apart.
 */
export function pinned(pkg = manifest) {
  const pin = pkg.mettaKernel;
  for (const field of ["release", "repository", "checkout", "package"]) {
    if (typeof pin?.[field] !== "string") {
      throw new Error(`package.json has no mettaKernel.${field}`);
    }
  }
  if (!pin.checkout.endsWith(pin.release) || !pin.package.includes(pin.release)) {
    throw new Error(
      `mettaKernel names release ${pin.release}, checkout ${pin.checkout} and ` +
        `package ${pin.package}. All three have to say the same release.`,
    );
  }
  const wanted = `file:${pin.package}`;
  if (pkg.dependencies?.["metta-node"] !== wanted) {
    throw new Error(
      `package.json depends on metta-node at ${pkg.dependencies?.["metta-node"]}, ` +
        `and mettaKernel.package is ${pin.package}. One of the two is stale.`,
    );
  }
  return { ...pin, tarball: pin.package };
}

/** Checkouts to take the release from before reaching for the network. */
const NEARBY = ["../PyPeTTa1/PeTTa", "../MeTTa-Kernel"];

function git(where, ...args) {
  return execFileSync("git", ["-C", where, ...args], { encoding: "utf8" }).trim();
}

function run(where, command, ...args) {
  execFileSync(command, args, { cwd: where, stdio: "inherit" });
}

/** A checkout beside this one that already has the release, or null. */
function lender(release) {
  for (const candidate of NEARBY) {
    const where = resolve(root, candidate);
    if (!existsSync(join(where, ".git"))) continue;
    try {
      git(where, "rev-parse", "--verify", "--end-of-options", `${release}^{commit}`);
      return where;
    } catch {
      // The tag is not in that checkout. Try the next one.
    }
  }
  return null;
}

/** The release on disk, taken from a checkout beside this one or cloned. */
function provision(release, repository, into) {
  if (existsSync(join(into, ".git"))) {
    const here = git(into, "rev-parse", "HEAD");
    const wanted = git(into, "rev-parse", "--verify", "--end-of-options", `${release}^{commit}`);
    if (here !== wanted) {
      throw new Error(
        `${into} is at ${here}, and ${release} is ${wanted}. Remove it, or check ` +
          `it out at the release, before building against it.`,
      );
    }
    return "already there";
  }
  mkdirSync(join(root, "repos"), { recursive: true });
  const nearby = lender(release);
  if (nearby !== null) {
    // A worktree rather than a clone: it shares the object store, costs the
    // working tree alone, and leaves the lender's own checkout untouched.
    git(nearby, "worktree", "add", "--detach", into, release);
    return `worktree of ${nearby}`;
  }
  if (typeof repository !== "string") {
    throw new Error(
      `no checkout beside this one has ${release}, and package.json names no ` +
        `mettaKernel.repository to clone it from`,
    );
  }
  execFileSync("git", ["clone", "--branch", release, "--depth", "1", repository, into], {
    stdio: "inherit",
  });
  return `clone of ${repository}`;
}

const { release, repository, checkout, tarball } = pinned();
const into = join(root, checkout);
console.log(`${release}: ${provision(release, repository, into)}`);

const pkg = join(into, "extensions", "node");
if (!existsSync(join(pkg, "node_modules"))) {
  // `--ignore-scripts` so playwright's postinstall does not fetch browsers this
  // repository never opens; typescript and esbuild both resolve without it.
  run(pkg, "npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund");
}
run(pkg, "npm", "run", "build:dist", "--silent");
run(pkg, "npm", "run", "build:browser", "--silent");
// `--ignore-scripts` so `postpack` does not delete the `_runtime/` the pack
// just put in the tarball.
run(pkg, "npm", "pack", "--ignore-scripts", "--pack-destination", join(root, "repos"));
// npm names the tarball after the package's own version, which says nothing
// about which release it came from. The name here does.
const packed = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
renameSync(
  join(root, "repos", `${packed.name}-${packed.version}.tgz`),
  join(root, tarball),
);
console.log(`packed ${tarball} from ${packed.name}@${packed.version}; npm install to use it`);
