// The Site as it runs once Clarity is built and installed: the browser's code was made ahead of
// time (scripts/build.ts), so the files are served as they are and nothing is transformed.
// The build puts this file's code into dist/clarity.js and the browser's files beside it in
// dist/web/, which is why the directory is named relative to where this code runs.

import { fileURLToPath } from "node:url";
import { startSite } from "./server.ts";
import type { ServeOptions, Site } from "./server.ts";

export type { HistoryPayload, ServeOptions, Site } from "./server.ts";

export function serve(options: ServeOptions): Promise<Site> {
  return startSite(options, { dir: fileURLToPath(new URL("./web/", import.meta.url)) });
}
