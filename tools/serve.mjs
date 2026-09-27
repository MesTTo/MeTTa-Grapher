// Purpose: serve `build/browser` on 127.0.0.1:8733 for `npm run serve`, and `serve` for a test to
//   start on any root and port; `node tools/serve.mjs [root] [port]` names another of either.
// Guarantees: only a file inside the served root is ever read: a request whose decoded path
//   leaves the root is refused with 403, whatever `..` or escape it uses, and so is one reaching
//   a file outside through a symbolic link; a directory is answered by its `index.html`, a
//   directory named without its closing slash is redirected to it, a missing file is 404, a
//   malformed escape 400, and any method but GET or HEAD 405.
// Fails when: a file inside the root is replaced by a link leading out of it between the check
//   and the read; this serves a build to a browser on the same machine and does not defend
//   against a race run by someone who can already write into the build.
// Owns resources: the listening server, which the caller closes; each file is streamed and its
//   stream destroyed if the response closes first.
// Decides: the media types, which are the ones a build writes; anything else is served as
//   `application/octet-stream`.
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
  ".png": "image/png",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".metta": "text/plain; charset=utf-8",
};

/** The media type a file is served as. */
export function typeOf(path) {
  return TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
}

/**
 * Where a request path leads under `root`, or the status refusing it.
 *
 * Decoded once, then joined and normalized under the root, and kept only if it is still inside:
 * the containment check lodges after every `..` and escape has been resolved, which is sirv's
 * guard [source 2026-09-26T21:54:47+10:00: https://github.com/lukeed/sirv/blob/f0113f3f82/packages/sirv/index.mjs#L38-L46].
 */
function located(root, url) {
  const pathname = url.split("?")[0].split("#")[0];
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes("\0")) return { status: 400 };
  const path = normalize(join(root, decoded));
  if (!inside(root, path)) return { status: 403 };
  return { path, slashed: pathname.endsWith("/") };
}

/** Whether `path` is `root` or lies under it. */
function inside(root, path) {
  return path === root || path.startsWith(root + sep);
}

/** Answer one request for a file under `root`, which is already a real path. */
async function answer(root, request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const found = located(root, request.url ?? "/");
  if (found.path === undefined) {
    response.writeHead(found.status).end();
    return;
  }
  let path = found.path;
  // Where the path really leads, links followed, which the lexical check above cannot see; asked
  // before a directory is redirected, so a link leading out is refused however it is named.
  const leads = await realpath(path).catch(() => null);
  if (leads !== null && !inside(root, leads)) {
    response.writeHead(403).end();
    return;
  }
  if ((await stat(path).catch(() => null))?.isDirectory()) {
    if (!found.slashed) {
      const [pathname, query] = (request.url ?? "/").split(/\?(.*)/s);
      response.writeHead(301, { Location: `${pathname}/${query === undefined ? "" : `?${query}`}` }).end();
      return;
    }
    path = join(path, "index.html");
  }
  const real = await realpath(path).catch(() => null);
  if (real !== null && !inside(root, real)) {
    response.writeHead(403).end();
    return;
  }
  const about = real === null ? null : await stat(real).catch(() => null);
  if (about === null || !about.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": typeOf(path), "Content-Length": about.size });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  const stream = createReadStream(real);
  response.on("close", () => stream.destroy());
  stream.pipe(response);
}

/**
 * Serve the files under `root` until the returned server is closed.
 *
 * @param {{ root: string, port?: number, host?: string }} options port 0 takes any free one
 * @returns {Promise<import("node:http").Server>} the server, already listening
 */
export async function serve({ root, port = 8733, host = "127.0.0.1" }) {
  const base = await realpath(resolve(root));
  const server = createServer((request, response) => {
    answer(base, request, response).catch((error) => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
      console.error(error);
    });
  });
  return new Promise((ready, fail) => {
    server.once("error", fail);
    server.listen(port, host, () => ready(server));
  });
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] ?? join(dirname(dirname(fileURLToPath(import.meta.url))), "build", "browser"));
  const port = Number(process.argv[3] ?? 8733);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`a port is a whole number from 0 to 65535, got ${process.argv[3]}`);
    process.exit(1);
  }
  try {
    const server = await serve({ root, port });
    const { address, port: bound } = server.address();
    console.log(`serving ${root} at http://${address}:${bound}/`);
  } catch (error) {
    console.error(`cannot serve ${root} on 127.0.0.1:${port}: ${error.code === "EADDRINUSE" ? "the port is in use; name another after the root" : error.message}`);
    process.exit(1);
  }
}
