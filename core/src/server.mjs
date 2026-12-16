// The local site: serves the Clarity Domain Model of one prototype and reloads it when a file changes.
// Node built-ins only. The front end in core/web/ imports model.mjs and render.mjs unchanged,
// so the browser and the CLI read relations back with the same code.

import { createReadStream, readFileSync, readdirSync, realpathSync, statSync, watch } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_DIR = fileURLToPath(new URL("../web/", import.meta.url));
const SRC_DIR = fileURLToPath(new URL("./", import.meta.url));
const MODULES_DIR = fileURLToPath(new URL("../node_modules/", import.meta.url));

/** The only files outside core/web/ the browser may fetch. */
const SHARED = {
  "/core/model.mjs": join(SRC_DIR, "model.mjs"),
  "/core/lint.mjs": join(SRC_DIR, "lint.mjs"),
  "/core/render.mjs": join(SRC_DIR, "render.mjs"),
  "/vendor/elk.js": join(MODULES_DIR, "elkjs/lib/elk.bundled.js"),
};

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const DEBOUNCE_MS = 100;
const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const MAX_SOURCE_LINES = 400;

/** The real path of `relative` inside `root`, or null when it escapes `root` or is not a file. */
function fileInside(root, relative) {
  if (typeof relative !== "string" || relative === "" || relative.includes("\0")) return null;
  try {
    const base = realpathSync(root);
    const path = realpathSync(resolve(base, relative));
    if (!path.startsWith(base.endsWith(sep) ? base : base + sep)) return null;
    return statSync(path).isFile() ? path : null;
  } catch {
    return null;
  }
}

/** A changed path we do not reload for: dependencies, dotfiles and editor leftovers. */
function ignored(filename) {
  if (!filename) return false;
  return String(filename)
    .split(/[\\/]/)
    .some((part) => part === "node_modules" || part.startsWith(".") || part.endsWith("~"));
}

/**
 * Watch a directory and everything beneath it. `onChange` gets the changed path relative to `root`.
 *
 * On macOS and Windows this is fs.watch with { recursive: true }. On Linux that option (seen with
 * Node 22) stops reporting a file once an editor has saved it by writing a temporary file and
 * renaming it over the original, which is how many editors save. There we watch each directory
 * instead (a directory watch reports its files by name) and add new directories as they appear.
 */
function watchTree(root, onChange, onError) {
  if (process.platform !== "linux") {
    const watcher = watch(root, { recursive: true }, (_event, filename) => onChange(filename));
    watcher.on("error", onError);
    return () => watcher.close();
  }
  const watchers = new Map(); // directory -> FSWatcher
  const scan = (dir) => {
    if (!watchers.has(dir)) {
      try {
        const watcher = watch(dir, (event, filename) => {
          const changed = filename ? join(dir, String(filename)) : dir;
          if (event === "rename") rescan();
          onChange(changed.slice(root.length + 1));
        });
        watcher.on("error", () => drop(dir));
        watchers.set(dir, watcher);
      } catch {
        return; // gone again before we could watch it
      }
    }
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) if (entry.isDirectory() && !ignored(entry.name)) scan(join(dir, entry.name));
  };
  const drop = (dir) => {
    watchers.get(dir)?.close();
    watchers.delete(dir);
  };
  let pending = null;
  const rescan = () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      for (const dir of watchers.keys()) {
        try {
          if (!statSync(dir).isDirectory()) drop(dir);
        } catch {
          drop(dir);
        }
      }
      if (!watchers.has(root)) onError(new Error("the directory is gone"));
      else scan(root);
    }, 20);
  };
  scan(root);
  if (!watchers.has(root)) throw new Error("the directory cannot be watched");
  return () => {
    clearTimeout(pending);
    for (const dir of [...watchers.keys()]) drop(dir);
  };
}

/**
 * @param {object} options
 * @param {string} options.format     The name of the on-disk format, shown in the header.
 * @param {string} options.modelDir   The directory watched and read.
 * @param {() => Promise<{model: object, diagnostics: object[]}>} options.loadModel   Loads, normalises and lints. May throw.
 * @param {number} [options.port]
 * @param {string} [options.host]     Defaults to the loopback address: the site is for the person at this machine.
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function serve({ format, modelDir, loadModel, port = 4600, host = process.env.HOST ?? "127.0.0.1" }) {
  const root = resolve(modelDir);

  /** What /api/model answers with. `model` is always the last one that loaded. */
  const state = { format, modelDir: root, version: 0, loadedAt: null, loadMs: null, model: null, diagnostics: [], error: null };
  const clients = new Set();

  const broadcast = (event, data) => {
    for (const client of clients) client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let loading = null;
  let again = false;
  async function reload() {
    if (loading) {
      again = true;
      return loading;
    }
    loading = (async () => {
      do {
        again = false;
        const started = performance.now();
        try {
          const { model, diagnostics } = await loadModel();
          state.model = model;
          state.diagnostics = diagnostics ?? [];
          state.loadedAt = new Date().toISOString();
          state.error = null;
        } catch (error) {
          // Keep the last good model and say what went wrong.
          state.error = { message: String(error?.message ?? error), stack: String(error?.stack ?? ""), at: new Date().toISOString() };
        }
        state.loadMs = Math.round((performance.now() - started) * 10) / 10;
        state.version += 1;
      } while (again);
      loading = null;
      broadcast("reload", { version: state.version, ok: !state.error });
    })();
    return loading;
  }

  await reload();

  let timer = null;
  const changed = (filename) => {
    if (ignored(filename)) return;
    clearTimeout(timer);
    timer = setTimeout(reload, DEBOUNCE_MS);
  };
  let stopWatching = () => {};
  try {
    stopWatching = watchTree(root, changed, (error) => process.stderr.write(`clarity: stopped watching ${root}: ${error.message}\n`));
  } catch (error) {
    process.stderr.write(`clarity: cannot watch ${root} (${error.message}); the site will not reload on change.\n`);
  }

  const send = (res, status, body, type = "application/json; charset=utf-8") => {
    const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
    res.end(payload);
  };

  const sendFile = (req, res, path) => {
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "cache-control": "no-cache" });
    if (req.method === "HEAD") return res.end();
    createReadStream(path).on("error", () => res.destroy()).pipe(res);
  };

  /** The raw lines of a model file around a location, so a reader can see what a claim looks like on disk. */
  const source = (query) => {
    const file = query.get("file");
    const path = fileInside(root, file);
    if (!path) return { status: 404, body: { error: `No such file in the model directory: ${file ?? ""}` } };
    if (statSync(path).size > MAX_SOURCE_BYTES) return { status: 413, body: { error: `${file} is too large to show.` } };
    const all = readFileSync(path, "utf8").split(/\r?\n/);
    if (all.length > 1 && all.at(-1) === "") all.pop();
    const number = (name) => (query.get(name) != null && /^\d+$/.test(query.get(name)) ? Number(query.get(name)) : null);
    const line = number("line");
    const context = Math.min(number("context") ?? 6, MAX_SOURCE_LINES);
    // Either an explicit range (from, to) or a window of `context` lines either side of `line`.
    let from = number("from") ?? (line != null ? line - context : 1);
    let to = number("to") ?? (line != null ? line + context : from + MAX_SOURCE_LINES - 1);
    from = Math.max(1, Math.min(from, all.length || 1));
    to = Math.max(from, Math.min(to, all.length, from + MAX_SOURCE_LINES - 1));
    const lines = all.slice(from - 1, to).map((text, i) => ({ n: from + i, text }));
    return { status: 200, body: { file, line, from, to, total: all.length, lines } };
  };

  const server = createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url, "http://localhost");
    } catch {
      return send(res, 400, { error: "Bad request" });
    }
    const path = decodeURIComponent(url.pathname);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Read only" });

    if (path === "/api/model") return send(res, 200, state);
    if (path === "/api/source") {
      const { status, body } = source(url.searchParams);
      return send(res, status, body);
    }
    if (path === "/api/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
      res.write(`retry: 1000\nevent: hello\ndata: ${JSON.stringify({ version: state.version })}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return undefined;
    }
    if (path.startsWith("/api/")) return send(res, 404, { error: "No such endpoint" });

    if (SHARED[path]) return sendFile(req, res, SHARED[path]);
    const asset = fileInside(WEB_DIR, path === "/" ? "index.html" : path.replace(/^\/+/, ""));
    if (asset) return sendFile(req, res, asset);
    return send(res, 404, "Not found", "text/plain; charset=utf-8");
  });

  // Keep idle event streams open through proxies and laptop sleeps.
  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(": ping\n\n");
  }, 25_000);
  heartbeat.unref();

  await new Promise((done, fail) => {
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") {
        fail(new Error(`Port ${port} is already in use. Stop the other server or pick another port: clarity serve --port ${port + 1}`));
      } else if (error.code === "EACCES") {
        fail(new Error(`Not allowed to listen on port ${port}. Pick a port above 1024: clarity serve --port 4600`));
      } else {
        fail(error);
      }
    });
    server.listen(port, host, done);
  }).catch((error) => {
    stopWatching();
    clearInterval(heartbeat);
    // The CLI prints the stack of anything thrown; this is the user's to fix, so keep it to one plain line.
    error.stack = `clarity: ${error.message}`;
    throw error;
  });

  const shown = host === "127.0.0.1" || host === "::1" ? "localhost" : host;
  const url = `http://${shown}:${server.address().port}/`;
  const terms = state.model?.terms.length ?? 0;
  process.stdout.write(
    `Clarity  ${url}\n  format  ${format}\n  model   ${root}\n  ${state.error ? `could not load: ${state.error.message}` : `${terms} terms loaded in ${state.loadMs} ms`}\n  watching for changes, Ctrl+C to stop\n`,
  );

  return {
    url,
    close: () =>
      new Promise((done) => {
        stopWatching();
        clearInterval(heartbeat);
        clearTimeout(timer);
        for (const client of clients) client.end();
        server.close(() => done());
        server.closeAllConnections?.();
      }),
  };
}
