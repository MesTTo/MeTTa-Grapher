/**
 * Purpose: hold `tools/serve.mjs` to what `npm run serve` promises, by requests
 *   against a running server.
 * Assumes: the served tree is written under `build/serve-root/`, which every
 *   build deletes, and the server listens on a free port of 127.0.0.1.
 * Owns resources: one server, closed after the last request.
 */

import assert from "node:assert/strict";
import { mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../serve-root/", import.meta.url));
const OUTSIDE = fileURLToPath(new URL("../serve-outside/", import.meta.url));
const BROWSER = fileURLToPath(new URL("../browser/", import.meta.url));

type Serve = (options: { root: string; port?: number; host?: string }) => Promise<Server>;
const { serve, typeOf } = (await import(new URL("../../tools/serve.mjs", import.meta.url).href)) as {
  serve: Serve;
  typeOf: (path: string) => string;
};

/** Every file the fixture root holds, by its path under the root. */
const FILES: Record<string, string> = {
  "index.html": "<p>home</p>",
  "app.js": "1;",
  "app.mjs": "export {};",
  "look.css": "p{}",
  "data.json": "{}",
  "app.js.map": "{}",
  "picture.svg": "<svg/>",
  "moving.gif": "GIF89a",
  "still.png": "png",
  "engine.wasm": "wasm",
  "program.metta": "!(+ 1 2)",
  "notes.bin": "bytes",
  "inside/index.html": "<p>inside</p>",
};

let server: Server;
let port: number;

before(async () => {
  await rm(ROOT, { recursive: true, force: true });
  await rm(OUTSIDE, { recursive: true, force: true });
  await mkdir(join(ROOT, "inside"), { recursive: true });
  await mkdir(join(ROOT, "bare"), { recursive: true });
  for (const [path, body] of Object.entries(FILES)) await writeFile(join(ROOT, path), body);
  // A file and a directory outside the root, each reached from inside it by a link.
  await mkdir(OUTSIDE, { recursive: true });
  await writeFile(join(OUTSIDE, "secret.txt"), "not served");
  await writeFile(join(OUTSIDE, "index.html"), "not served");
  await symlink(join(OUTSIDE, "secret.txt"), join(ROOT, "linked.txt"));
  await symlink(OUTSIDE, join(ROOT, "linked"));
  await symlink(join(ROOT, "index.html"), join(ROOT, "alias.html"));
  server = await serve({ root: ROOT, port: 0 });
  port = (server.address() as AddressInfo).port;
});

after(() => {
  server.close();
});

/** One request, sent with its path exactly as written. */
function fetched(
  path: string,
  method = "GET",
): Promise<{ status: number; headers: IncomingHttpHeaders; body: string }> {
  return new Promise((done, fail) => {
    const sent = request({ host: "127.0.0.1", port, path, method }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => (body += chunk));
      response.on("end", () => done({ status: response.statusCode ?? 0, headers: response.headers, body }));
    });
    sent.on("error", fail);
    sent.end();
  });
}

describe("npm run serve", () => {
  test("a file is served whole, as the media type its extension names", async () => {
    const types: Record<string, string> = {
      "index.html": "text/html; charset=utf-8",
      "app.js": "text/javascript; charset=utf-8",
      "app.mjs": "text/javascript; charset=utf-8",
      "look.css": "text/css; charset=utf-8",
      "data.json": "application/json; charset=utf-8",
      "app.js.map": "application/json; charset=utf-8",
      "picture.svg": "image/svg+xml",
      "moving.gif": "image/gif",
      "still.png": "image/png",
      "engine.wasm": "application/wasm",
      "program.metta": "text/plain; charset=utf-8",
      "notes.bin": "application/octet-stream",
    };
    for (const [path, type] of Object.entries(types)) {
      const answer = await fetched(`/${path}`);
      assert.equal(answer.status, 200, path);
      assert.equal(answer.headers["content-type"], type, path);
      assert.equal(answer.body, FILES[path], path);
      assert.equal(answer.headers["content-length"], String(Buffer.byteLength(FILES[path] as string)), path);
    }
  });

  test("a directory is its index, and one named without its slash is sent to it", async () => {
    assert.equal((await fetched("/")).body, FILES["index.html"]);
    assert.equal((await fetched("/inside/")).body, FILES["inside/index.html"]);
    const bare = await fetched("/inside?x=1");
    assert.equal(bare.status, 301);
    assert.equal(bare.headers.location, "/inside/?x=1");
    assert.equal((await fetched("/inside")).headers.location, "/inside/");
  });

  test("a missing file, and a directory with no index, are not found", async () => {
    assert.equal((await fetched("/missing.html")).status, 404);
    assert.equal((await fetched("/bare/")).status, 404);
  });

  test("nothing outside the served root is read, whatever the path does to leave it", async () => {
    // `/..` is removed by any client that normalizes a URL, so these are sent
    // raw; the escapes are decoded only after the path is split into segments.
    for (const path of ["/..%2f..%2fpackage.json", "/%2e%2e%2f%2e%2e%2fpackage.json", "/inside/..%2f..%2f..%2fpackage.json"]) {
      assert.equal((await fetched(path)).status, 403, path);
    }
    // A link inside the root leads out of it: refused, file or directory.
    for (const path of ["/linked.txt", "/linked", "/linked/", "/linked/secret.txt"]) {
      const answer = await fetched(path);
      assert.equal(answer.status, 403, path);
      assert.notEqual(answer.body, "not served", path);
    }
    // And a link that stays inside is followed.
    assert.equal((await fetched("/alias.html")).body, FILES["index.html"]);
  });

  test("a malformed escape is a bad request, and only GET and HEAD are served", async () => {
    assert.equal((await fetched("/%E0%A4%A")).status, 400);
    assert.equal((await fetched("/a%00b")).status, 400);
    const head = await fetched("/index.html", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body, "");
    const posted = await fetched("/index.html", "POST");
    assert.equal(posted.status, 405);
    assert.equal(posted.headers.allow, "GET, HEAD");
  });

  test("every file this package builds for the browser is served as a type the table names", async () => {
    // Not TSMeTTa's `_runtime/`, which `npm run workspace` copies beside the page
    // whole: its engine reads each asset as bytes, through `fetch` then
    // `arrayBuffer` or `text`, whatever it is served as, and compiles the one
    // `.wasm` with `compileStreaming` or, failing that, from its bytes
    // [source 2026-09-26T22:00:22+10:00: tsmetta 0.0.1-alpha.2
    // browser/shared-DT2B3OWY.js compileEngine, browser/shared-6DGDTSE6.js].
    const unnamed: string[] = [];
    const walk = async (directory: string): Promise<void> => {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "_runtime") await walk(path);
        }
        else if (typeOf(path) === "application/octet-stream") unnamed.push(extname(path) || entry.name);
      }
    };
    await walk(BROWSER);
    assert.deepEqual([...new Set(unnamed)], []);
  });
});
