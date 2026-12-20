// The Site run from its source, as it is inside Clarity's own repository: nothing is built.
// Each .ts file the browser asks for is served as JavaScript with its types taken out, and the
// page's import map sends the two packages the front end imports back to this server.
// oxc-transform takes the types out.

import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";
import { transformSync } from "oxc-transform";
import { startSite } from "./server.ts";
import type { ServeOptions, Site } from "./server.ts";

export type { HistoryPayload, ServeOptions, Site } from "./server.ts";

/** The JavaScript made from each .ts file served so far, by path, and the file's modification time when it was made. */
const stripped = new Map<string, { mtimeMs: number; code: string }>();

/**
 * A TypeScript file as JavaScript the browser can run. Only the types are taken out: the imports
 * stay as written, so the browser asks this server for each .ts file a script imports.
 * The result is kept until the file is modified. Throws, with what is wrong and where, when the
 * file cannot be read as TypeScript.
 */
function strip(path: string): string {
  const { mtimeMs } = statSync(path);
  const kept = stripped.get(path);
  if (kept?.mtimeMs === mtimeMs) return kept.code;
  const { code, errors } = transformSync(path, readFileSync(path, "utf8"), {
    lang: "ts",
    sourceType: "module",
    typescript: { onlyRemoveTypeImports: true },
  });
  if (errors.length) throw new Error(errors.map((error) => error.codeframe ?? error.message).join("\n"));
  stripped.set(path, { mtimeMs, code });
  return code;
}

export async function serve(options: ServeOptions): Promise<Site> {
  const tiptap = fileURLToPath(new URL("../web/tiptap.ts", import.meta.url));
  const bundle = await rolldown({ input: tiptap, platform: "browser" });
  const { output } = await bundle.generate({ format: "esm", codeSplitting: false });
  await bundle.close();
  return startSite(options, {
    dir: fileURLToPath(new URL("../web/", import.meta.url)),
    // The page's import map names these two.
    shared: {
      "/packages/model.ts": fileURLToPath(import.meta.resolve("@clarity/model")),
      "/packages/viewing.ts": fileURLToPath(import.meta.resolve("@clarity/viewing")),
    },
    script: (path) => (path === tiptap ? output[0].code : strip(path)),
  });
}
