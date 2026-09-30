/** Purpose: mount workspaces backed by one pool of evaluation workers.
 * Owns resources: leaving the page terminates every worker; back-forward caching retains them.
 * [tested: tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */

import { poolLimit, workerPool } from "./worker-client.js";
import { startWorkspaces } from "./workspaces.js";
import { element } from "./dom.js";

const root = document.getElementById("root");
if (root === null) throw new Error("the workspace page has no #root to start in");

try {
  // Chromium alone reports the device's memory, which lib.dom does not declare.
  const { deviceMemory } = navigator as Navigator & { readonly deviceMemory?: number };
  const limit = poolLimit(navigator.hardwareConcurrency, deviceMemory);
  const bench = workerPool(() => new Worker(new URL("workspace-worker.js", document.baseURI)), limit);
  window.addEventListener("pagehide", (event) => { if (!event.persisted) bench.dispose(); });
  const sessions = startWorkspaces(root, bench);
  Object.defineProperty(globalThis, "workspaceApp", { get: () => sessions.current });
  // How many programs record at once, which the page checks read rather than re-derive.
  Object.defineProperty(globalThis, "workspaceCapacity", { value: bench.capacity });
} catch (error) {
  root.append(
    element("div", { class: "ws-boot-failed" }, [
      `The workspace could not start: ${(error as Error).message}`,
    ]),
  );
  throw error;
}
