#!/usr/bin/env node
/**
 * Purpose: start `mettagrapher`, first naming the packages it needs if the
 *   copy it runs from cannot find them.
 * Assumes: the package's own package.json stands two folders above this file,
 *   as it does in the published package and in a checkout's build.
 * Guarantees: npm runs this file with node, since it starts with the line npm
 *   asks a bin file to start with [source 2026-10-01T05:54:44+10:00:
 *   https://docs.npmjs.com/cli/v10/configuring-npm/package-json#bin, "starts
 *   with #!/usr/bin/env node, otherwise the scripts are started without the
 *   node executable"]. A copy of the build without its dependencies ends with
 *   status 1 and one line naming each package it lacks, where it ended with
 *   Node's ERR_MODULE_NOT_FOUND stack [reported 2026-10-01: a copy vendored
 *   without its node_modules failed on tsmetta] [tested 2026-10-01T11:57:13+10:00:
 *   test/cli.test.ts "a copy without its dependencies names each one it
 *   lacks"]; any other failure to load is thrown as it was.
 */
import { declaredDependencies, lackingPackage, missing } from "./installation.js";

try {
  await import("./commands.js");
} catch (error) {
  const lacking = lackingPackage(error);
  if (lacking === null) throw error;
  const declared = declaredDependencies(new URL("../../package.json", import.meta.url));
  const named = missing(declared, (name) => import.meta.resolve(name));
  const packages = named.length === 0 ? [lacking] : named;
  const listed = packages.length === 1 ? packages[0]! : `${packages.slice(0, -1).join(", ")} and ${packages.at(-1)!}`;
  process.stderr.write(
    `mettagrapher cannot find ${listed}, which it needs; install it with its dependencies ` +
      "(npm install mettagrapher, or npm install in its folder) rather than copying its build alone\n",
  );
  process.exitCode = 1;
}
