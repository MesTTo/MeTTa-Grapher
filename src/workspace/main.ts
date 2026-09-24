/** Purpose: mount workspaces backed by one evaluation worker.
 * Owns resources: leaving the page terminates the worker; back-forward caching retains it.
 * [tested: tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */

import { workerBench } from "./worker-client.js";
import { startWorkspaces } from "./workspaces.js";
import { element } from "./dom.js";

const root = document.getElementById("root");
if (root === null) throw new Error("the workspace page has no #root to start in");

try {
  const bench = workerBench(new Worker(new URL("workspace-worker.js", document.baseURI)));
  window.addEventListener("pagehide", (event) => { if (!event.persisted) bench.dispose(); });
  const sessions = startWorkspaces(root, bench);
  Object.defineProperty(globalThis, "workspaceApp", { get: () => sessions.current });
} catch (error) {
  root.append(
    element("div", { class: "ws-boot-failed" }, [
      `The workspace could not start: ${(error as Error).message}`,
    ]),
  );
  throw error;
}
