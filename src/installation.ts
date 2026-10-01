/**
 * Purpose: say which packages a copy of the command line needs and cannot
 *   find, from the `dependencies` its package declares.
 * Guarantees: `missing` names exactly the packages whose resolution fails
 *   with ERR_MODULE_NOT_FOUND, in the order given, and hands any other failure
 *   on unchanged [tested 2026-10-01T11:57:13+10:00: test/cli.test.ts "a copy without its
 *   dependencies names each one it lacks"].
 */
import { readFileSync } from "node:fs";

/** The packages a package.json declares it runs with, none when it cannot be read. */
export function declaredDependencies(packageJson: URL): string[] {
  let text: string;
  try { text = readFileSync(packageJson, "utf8"); }
  catch { return []; }
  const dependencies = (JSON.parse(text) as { dependencies?: Record<string, string> }).dependencies;
  return Object.keys(dependencies ?? {});
}

/** The packages of `names` that `resolve` cannot find. */
export function missing(names: readonly string[], resolve: (name: string) => unknown): string[] {
  return names.filter((name) => {
    try {
      resolve(name);
      return false;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ERR_MODULE_NOT_FOUND") return true;
      throw error;
    }
  });
}

/** The package an ERR_MODULE_NOT_FOUND names, or null for a missing file rather than a package. */
export function lackingPackage(error: unknown): string | null {
  if ((error as NodeJS.ErrnoException | null)?.code !== "ERR_MODULE_NOT_FOUND") return null;
  return /^Cannot find package '([^']+)'/.exec((error as Error).message)?.[1] ?? null;
}
