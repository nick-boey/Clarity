// The Site: serves one Clarity Domain Model and reloads it when a file changes.
// The front end in ../web/ imports the Domain Modelling and Viewing packages unchanged, so the
// browser and the command line read relations back with the same code. That code is TypeScript,
// which a browser cannot run. Where the JavaScript comes from is not decided here: from-source.ts
// makes it from the source on each request, and built.ts serves what the build made ahead of time.

import { FORMAT, GLOSSARY_FILE, MAP_FILE } from "@clarity/authoring";
import { LIKEC4_FILE } from "@clarity/architecture/likec4";
import { SETTINGS_FILE } from "@clarity/architecture/settings";
import { Commands, snapshot, editableRevision, MAX_SOURCE_BYTES } from "./commands.ts";
import { createReadStream, readFileSync, readdirSync, realpathSync, statSync, watch } from "node:fs";
import type { Dirent, FSWatcher } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { basename, extname, join, resolve, sep } from "node:path";
import type { Finding, Model } from "@clarity/model";
import type {
  ArchitecturePayload,
  DocumentPayload,
  DocumentsPayload,
  ErrorPayload,
  HistoryPayload,
  ModelPayload,
  ModulesPayload,
  ReloadEvent,
  SourcePayload,
} from "../payload.ts";

export type { HistoryPayload } from "../payload.ts";

/** Where the files the browser asks for come from. */
export interface BrowserFiles {
  /** The directory that holds the page, its styles and its scripts. */
  dir: string;
  /** The only files outside `dir` the browser may fetch, by the path it asks for them at. */
  shared?: Record<string, string>;
  /** Makes JavaScript of a .ts file, or throws with what is wrong and where. Without it there are no .ts files to serve. */
  script?: (path: string) => string;
}

/** The layout engine for the diagrams. It is a dependency, served from wherever it is installed. */
const installed = createRequire(import.meta.url);
const ELK = installed.resolve("elkjs/lib/elk.bundled.js");
/** Draws the Mermaid in a Document, and is served in the same way. */
const PELE = installed.resolve("pele");

const SCRIPT_TYPE = "text/javascript; charset=utf-8";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": SCRIPT_TYPE,
  ".js": SCRIPT_TYPE,
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

/** The pictures a Document may show. */
const IMAGES = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]);

const DEBOUNCE_MS = 100;
const MAX_SOURCE_LINES = 400;

/** The real path of `relative` inside `root`, or null when it escapes `root` or is not a file. */
function fileInside(root: string, relative: string | null): string | null {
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
function ignored(filename: string | null): boolean {
  if (!filename) return false;
  return filename.split(/[\\/]/).some((part) => part === "node_modules" || part.startsWith(".") || part.endsWith("~"));
}

/**
 * Watch a directory and everything beneath it. `onChange` gets the changed path relative to `root`.
 *
 * On macOS and Windows this is fs.watch with { recursive: true }. On Linux that option (seen with
 * Node 22) stops reporting a file once an editor has saved it by writing a temporary file and
 * renaming it over the original, which is how many editors save. There we watch each directory
 * instead (a directory watch reports its files by name) and add new directories as they appear.
 */
function watchTree(
  root: string,
  onChange: (filename: string | null) => void,
  onError: (error: Error) => void,
): () => void {
  if (process.platform !== "linux") {
    const watcher = watch(root, { recursive: true }, (_event, filename) => onChange(filename));
    watcher.on("error", onError);
    return () => watcher.close();
  }
  const watchers = new Map<string, FSWatcher>(); // directory -> FSWatcher
  const scan = (dir: string): void => {
    if (!watchers.has(dir)) {
      try {
        const watcher = watch(dir, (event, filename) => {
          const changed = filename ? join(dir, filename) : dir;
          if (event === "rename") rescan();
          onChange(changed.slice(root.length + 1));
        });
        watcher.on("error", () => drop(dir));
        watchers.set(dir, watcher);
      } catch {
        return; // gone again before we could watch it
      }
    }
    let entries: Dirent[] = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) if (entry.isDirectory() && !ignored(entry.name)) scan(join(dir, entry.name));
  };
  const drop = (dir: string): void => {
    watchers.get(dir)?.close();
    watchers.delete(dir);
  };
  let pending: NodeJS.Timeout | undefined;
  const rescan = (): void => {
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
    for (const dir of watchers.keys()) drop(dir);
  };
}

/** The message and stack of whatever was thrown, which need not be an Error. */
function thrown(error: unknown): { message: string; stack: string } {
  const object = typeof error === "object" && error !== null ? error : {};
  const message = "message" in object ? object.message : null;
  const stack = "stack" in object ? object.stack : null;
  return { message: String(message ?? error), stack: typeof stack === "string" ? stack : "" };
}

export interface ServeOptions {
  /** The name of the on-disk format, shown in the header. */
  format: string;
  /** The directory watched and read. */
  modelDir: string;
  /** Loads, normalises and lints. May throw. */
  loadModel: () => Promise<{ model: Model; diagnostics: Finding[] }>;
  /** Reads the History of the model and what the Working Copy changes. Without it the Site has no History to show. */
  loadHistory?: () => Promise<HistoryPayload>;
  /** Reads the Module Map and sets it beside the code. Without it the Site has no Module Matrix to show. */
  loadModules?: () => Promise<ModulesPayload>;
  /** Reads the Architecture Model and the Module Map. Without it the Site has no Diagrams to show. */
  loadArchitecture?: () => Promise<ArchitecturePayload>;
  /** Finds the Documents and Decision Records. Without it the Site has none to show. */
  loadDocuments?: () => Promise<DocumentsPayload>;
  /** Reads one Markdown file, by its path from the root. Null when there is none. */
  loadDocument?: (path: string) => Promise<DocumentPayload | null>;
  port?: number;
  /** Defaults to the loopback address: the site is for the person at this machine. */
  host?: string;
}

/** A running Site. */
export interface Site {
  url: string;
  close: () => Promise<void>;
}

/** Start a Site that sends the browser the files it is given. */
export async function startSite(
  {
    format,
    modelDir,
    loadModel,
    loadHistory,
    loadModules,
    loadArchitecture,
    loadDocuments,
    loadDocument,
    port = 4600,
    host = process.env.HOST ?? "127.0.0.1",
  }: ServeOptions,
  browser: BrowserFiles,
): Promise<Site> {
  const root = resolve(modelDir);
  const shared: Record<string, string> = { ...browser.shared, "/vendor/elk.js": ELK, "/vendor/pele.js": PELE };

  /** What /api/model answers with. `model` is always the last one that loaded. */
  const state: ModelPayload = {
    format,
    modelDir: root,
    version: 0,
    loadedAt: null,
    loadMs: null,
    model: null,
    diagnostics: [],
    error: null,
  };
  const commands = format === FORMAT && ["127.0.0.1", "::1", "localhost"].includes(host) ? new Commands(root) : null;
  const clients = new Set<ServerResponse>();

  const broadcast = (event: string, data: ReloadEvent): void => {
    for (const client of clients) client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let loading: Promise<void> | null = null;
  let again = false;
  async function reload(): Promise<void> {
    if (loading) {
      again = true;
      return loading;
    }
    loading = (async () => {
      do {
        again = false;
        const started = performance.now();
        try {
          delete state.revision;
          const before = commands ? snapshot(root) : null;
          const { model, diagnostics } = await loadModel();
          if (before) state.revision = await editableRevision(root, before);
          state.model = model;
          state.diagnostics = diagnostics ?? [];
          state.loadedAt = new Date().toISOString();
          state.error = null;
        } catch (error) {
          // Keep the last good model and say what went wrong.
          state.error = { ...thrown(error), at: new Date().toISOString() };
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

  let timer: NodeJS.Timeout | undefined;
  // What lies outside the glossaries. A change to one of these has to redraw the page all the same.
  let surroundingsChanged = false;
  const surrounds = (path: string): boolean =>
    path === SETTINGS_FILE ||
    LIKEC4_FILE.test(path) ||
    (/\.(md|markdown)$/i.test(path) && basename(path) !== GLOSSARY_FILE && basename(path) !== MAP_FILE);
  /** Reading an Architecture Model takes seconds, so pages that ask at the same time share one answer. */
  let asked: Promise<ArchitecturePayload> | null = null;
  const changed = (filename: string | null): void => {
    if (ignored(filename)) return;
    asked = null;
    if (filename && surrounds(filename.replaceAll("\\", "/"))) surroundingsChanged = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const redraw = surroundingsChanged;
      surroundingsChanged = false;
      // The watcher also sees our own atomic replacements and unrelated source changes.
      // Repainting twice would discard the next field the author has already focused.
      if (commands && state.revision && !redraw) {
        try {
          if (snapshot(root).revision === state.revision) return;
        } catch {
          /* reload will show the error */
        }
      }
      void reload();
    }, DEBOUNCE_MS);
  };
  let stopWatching = () => {};
  try {
    stopWatching = watchTree(root, changed, (error) =>
      process.stderr.write(`clarity: stopped watching ${root}: ${error.message}\n`),
    );
  } catch (error) {
    process.stderr.write(
      `clarity: cannot watch ${root} (${thrown(error).message}); the site will not reload on change.\n`,
    );
  }

  const send = (
    res: ServerResponse,
    status: number,
    body:
      | string
      | Buffer
      | ModelPayload
      | HistoryPayload
      | ModulesPayload
      | ArchitecturePayload
      | DocumentsPayload
      | DocumentPayload
      | SourcePayload
      | ErrorPayload,
    type = "application/json; charset=utf-8",
  ): void => {
    const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
    res.end(payload);
  };

  /** A TypeScript file, as JavaScript. */
  const sendScript = (
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
    script: (path: string) => string,
  ): void => {
    let code: string;
    try {
      code = script(path);
    } catch (error) {
      // Broken code would fail in the browser with less to go on, so say what is wrong instead.
      return send(res, 500, `${thrown(error).message}\n`, "text/plain; charset=utf-8");
    }
    res.writeHead(200, { "content-type": SCRIPT_TYPE, "cache-control": "no-cache" });
    res.end(req.method === "HEAD" ? undefined : code);
  };

  const sendFile = (
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
    headers: Record<string, string> = {},
  ): void => {
    if (extname(path) === ".ts" && browser.script) return sendScript(req, res, path, browser.script);
    res.writeHead(200, {
      "content-type": TYPES[extname(path).toLowerCase()] ?? "application/octet-stream",
      "cache-control": "no-cache",
      ...headers,
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(path)
      .on("error", () => res.destroy())
      .pipe(res);
  };

  /** The raw lines of a model file around a location, so a reader can see what a claim looks like on disk. */
  const source = (query: URLSearchParams): { status: number; body: SourcePayload | ErrorPayload } => {
    const file = query.get("file");
    const path = fileInside(root, file);
    if (file === null || !path)
      return { status: 404, body: { error: `No such file in the model directory: ${file ?? ""}` } };
    if (statSync(path).size > MAX_SOURCE_BYTES)
      return { status: 413, body: { error: `${file} is too large to show.` } };
    const all = readFileSync(path, "utf8").split(/\r?\n/);
    const full = query.get("full") === "1" && (file === MAP_FILE || basename(file) === GLOSSARY_FILE);
    // A full-file editor needs the last empty line to preserve the final newline.
    if (!full && all.length > 1 && all.at(-1) === "") all.pop();
    const number = (name: string): number | null => {
      const value = query.get(name);
      return value != null && /^\d+$/.test(value) ? Number(value) : null;
    };
    const line = number("line");
    const context = Math.min(number("context") ?? 6, MAX_SOURCE_LINES);
    // Either an explicit range (from, to) or a window of `context` lines either side of `line`.
    let from = number("from") ?? (line != null ? line - context : 1);
    let to = number("to") ?? (line != null ? line + context : from + MAX_SOURCE_LINES - 1);
    from = Math.max(1, Math.min(from, all.length || 1));
    if (full) {
      from = 1;
      to = all.length;
    } else to = Math.max(from, Math.min(to, all.length, from + MAX_SOURCE_LINES - 1));
    const lines = all.slice(from - 1, to).map((text, i) => ({ n: from + i, text }));
    return { status: 200, body: { file, line, from, to, total: all.length, lines } };
  };

  /**
   * The History, read when it is asked for. One reading follows another and none run side by side:
   * a reading adds the commits it finds to the History Store, and two at once would add them twice.
   */
  let lastReading: Promise<unknown> = Promise.resolve();
  const history = (read: () => Promise<HistoryPayload>): Promise<HistoryPayload> => {
    const reading = lastReading.then(read);
    lastReading = reading.catch(() => {});
    return reading;
  };

  let writing = false;
  async function changeModel(req: IncomingMessage, res: ServerResponse) {
    if (!commands || !state.revision) return send(res, 403, { error: "This model is read-only." });
    if (req.headers["content-type"] !== "application/json") return send(res, 415, { error: "Expected JSON." });
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        // The previous and new Markdown can each contain JSON escapes.
        if (body.length > MAX_SOURCE_BYTES * 4 + 65536) return send(res, 413, { error: "Change too large." });
      }
      const { revision, edit } = JSON.parse(body);
      if (edit?.kind === "source" && typeof edit.text === "string" && Buffer.byteLength(edit.text) > MAX_SOURCE_BYTES)
        return send(res, 413, { error: "The source is too large to save." });
      if (writing || revision !== state.revision)
        return send(res, 409, { error: "The model changed. Reload before trying again." });
      writing = true;
      try {
        const saved = await commands.run(revision, edit);
        clearTimeout(timer);
        await reload();
        return send(res, 200, JSON.stringify({ revision: saved }));
      } finally {
        writing = false;
      }
    } catch (error) {
      return send(res, 400, { error: thrown(error).message });
    }
  }
  const server = createServer((req, res) => {
    let url: URL;
    try {
      url = new URL(req.url ?? "", "http://localhost");
    } catch {
      return send(res, 400, { error: "Bad request" });
    }
    const path = decodeURIComponent(url.pathname);
    if (path === "/api/edit" || path === "/api/folders") {
      const authority = req.headers.host;
      const local = ["localhost", "127.0.0.1", "[::1]"].some((name) => authority === name + ":" + req.socket.localPort);
      if (!commands || !local || (path === "/api/edit" && req.headers.origin !== "http://" + authority))
        return send(res, 403, { error: "Only available on the local Site." });
      if (path === "/api/edit" && req.method === "POST") return void changeModel(req, res);
      if (path === "/api/folders" && req.method === "GET") {
        try {
          return send(res, 200, JSON.stringify(snapshot(root).folders));
        } catch (error) {
          return send(res, 400, { error: thrown(error).message });
        }
      }
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Read only" });

    if (path === "/api/model") return send(res, 200, state);
    if (path === "/api/source") {
      const { status, body } = source(url.searchParams);
      return send(res, status, body);
    }
    if (path === "/api/history") {
      if (!loadHistory) return send(res, 404, { error: "This site was started without a History to show." });
      history(loadHistory).then(
        (payload) => send(res, 200, payload),
        (error: unknown) => send(res, 500, { error: thrown(error).message }),
      );
      return undefined;
    }
    if (path === "/api/modules") {
      if (!loadModules) return send(res, 404, { error: "This site was started without a Module Map to show." });
      loadModules().then(
        (payload) => send(res, 200, payload),
        (error: unknown) => send(res, 500, { error: thrown(error).message }),
      );
      return undefined;
    }
    if (path === "/api/architecture") {
      if (!loadArchitecture) return send(res, 404, { error: "This site was started without an Architecture Model." });
      const mine = (asked ??= loadArchitecture());
      const done = (): void => {
        if (asked === mine) asked = null;
      };
      mine.then(done, done);
      mine.then(
        (payload) => send(res, 200, payload),
        (error: unknown) => send(res, 500, { error: thrown(error).message }),
      );
      return undefined;
    }
    if (path === "/api/documents") {
      if (!loadDocuments) return send(res, 404, { error: "This site was started without Documents to show." });
      loadDocuments().then(
        (payload) => send(res, 200, payload),
        (error: unknown) => send(res, 500, { error: thrown(error).message }),
      );
      return undefined;
    }
    if (path === "/api/document") {
      const file = url.searchParams.get("path") ?? "";
      if (!loadDocument) return send(res, 404, { error: "This site was started without Documents to show." });
      loadDocument(file).then(
        (payload) =>
          payload
            ? send(res, 200, payload)
            : send(res, 404, { error: `There is no Markdown file at ${file || "that path"}.` }),
        (error: unknown) => send(res, 500, { error: thrown(error).message }),
      );
      return undefined;
    }
    if (path === "/api/document-image") {
      const file = url.searchParams.get("path");
      const image = file && !ignored(file) && IMAGES.has(extname(file).toLowerCase()) ? fileInside(root, file) : null;
      if (!image) return send(res, 404, { error: "There is no such picture." });
      // An SVG can hold a script. Opened by its own address it is to run none.
      return sendFile(req, res, image, { "content-security-policy": "sandbox" });
    }
    if (path === "/api/events") {
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-store",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      });
      res.write(`retry: 1000\nevent: hello\ndata: ${JSON.stringify({ version: state.version })}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return undefined;
    }
    if (path.startsWith("/api/")) return send(res, 404, { error: "No such endpoint" });

    if (Object.hasOwn(shared, path)) return sendFile(req, res, shared[path]);
    const asset = fileInside(browser.dir, path === "/" ? "index.html" : path.replace(/^\/+/, ""));
    if (asset) return sendFile(req, res, asset);
    return send(res, 404, "Not found", "text/plain; charset=utf-8");
  });

  // Keep idle event streams open through proxies and laptop sleeps.
  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(": ping\n\n");
  }, 25_000);
  heartbeat.unref();

  await new Promise<void>((done, fail) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        fail(
          new Error(
            `Port ${port} is already in use. Stop the other server or pick another port: clarity serve --port ${port + 1}`,
          ),
        );
      } else if (error.code === "EACCES") {
        fail(new Error(`Not allowed to listen on port ${port}. Pick a port above 1024: clarity serve --port 4600`));
      } else {
        fail(error);
      }
    });
    server.listen(port, host, done);
  }).catch((error: Error) => {
    stopWatching();
    clearInterval(heartbeat);
    // The CLI prints the stack of anything thrown; this is the user's to fix, so keep it to one plain line.
    error.stack = `clarity: ${error.message}`;
    throw error;
  });

  const shown = host === "127.0.0.1" || host === "::1" ? "localhost" : host;
  const address = server.address();
  const url = `http://${shown}:${typeof address === "object" && address ? address.port : port}/`;
  const terms = state.model?.terms.length ?? 0;
  process.stdout.write(
    `Clarity  ${url}\n  format  ${format}\n  model   ${root}\n  ${state.error ? `could not load: ${state.error.message}` : `${terms} terms loaded in ${state.loadMs} ms`}\n  watching for changes, Ctrl+C to stop\n`,
  );

  return {
    url,
    close: () =>
      new Promise<void>((done) => {
        stopWatching();
        clearInterval(heartbeat);
        clearTimeout(timer);
        for (const client of clients) client.end();
        server.close(() => done());
        server.closeAllConnections?.();
      }),
  };
}
