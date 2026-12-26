// The build: makes the plain JavaScript that is published, in dist/.
//
//   dist/clarity.js     the command line, every package and the Site's server, as one file
//   dist/web/app.js     the Site's front end, as one file for the browser
//   dist/web/           the page and its styles
//   dist/skills/        the Skills, with the few files the command line reads beside them
//
// Nothing inside this repository needs it: Node runs the .ts files as they are. It exists because
// Node will not do that for a file under node_modules, which is where an installed Clarity lives.
// rolldown makes one bundle for each entry point; `npm pack` and `npm publish` run this first.

import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const root = fileURLToPath(new URL("../", import.meta.url));
const at = (path: string): string => `${root}${path}`;

rmSync(at("dist"), { recursive: true, force: true });

// The command line. Its `import("@clarity/site")` is pointed at the Site that serves built files,
// so the one that takes the types out on each request, and oxc-transform with it, are left out.
await build({
  input: at("apps/cli/bin/clarity.ts"),
  platform: "node",
  resolve: { alias: { "@clarity/site": at("apps/site/src/built.ts") } },
  output: { file: at("dist/clarity.js"), format: "esm", codeSplitting: false },
  logLevel: "warn",
});

// The front end. The two packages it imports go into the bundle, so the page needs no import map.
// Pele stays outside: it is as large as the rest together, and fetched only for a Document with Mermaid.
await build({
  input: at("apps/site/web/app.ts"),
  platform: "browser",
  external: ["pele"],
  output: { file: at("dist/web/app.js"), format: "esm", codeSplitting: false, paths: { pele: "/vendor/pele.js" } },
  logLevel: "warn",
});

/** Replace the one place `from` is written, and stop the build if it is not written exactly once. */
function replaceOnce(text: string, from: RegExp, to: string): string {
  const found = text.match(new RegExp(from.source, `${from.flags.replace("g", "")}g`)) ?? [];
  if (found.length !== 1)
    throw new Error(`build: expected ${from} once in index.html, found it ${found.length} times.`);
  return text.replace(from, to);
}

mkdirSync(at("dist/web"), { recursive: true });
for (const css of ["app.css", "explore.css"]) copyFileSync(at("apps/site/web/" + css), at("dist/web/" + css));
let page = readFileSync(at("apps/site/web/index.html"), "utf8");
page = replaceOnce(page, /[ \t]*<script type="importmap">.*?<\/script>\n/s, "");
page = replaceOnce(page, /src="\/app\.ts"/, 'src="/app.js"');
writeFileSync(at("dist/web/index.html"), page);

// What the command line reads as it runs and cannot be bundled: the Skills it installs, what they
// share, the standing instructions, and the two descriptions that `clarity format` prints.
cpSync(at("skills"), at("dist/skills"), { recursive: true });
copyFileSync(at("packages/stewardship/ground-rules.md"), at("dist/ground-rules.md"));
copyFileSync(at("packages/stewardship/standing-instructions.md"), at("dist/standing-instructions.md"));
for (const name of ["glossary-format.md", "architecture-format.md"])
  copyFileSync(at(`docs/${name}`), at(`dist/${name}`));
