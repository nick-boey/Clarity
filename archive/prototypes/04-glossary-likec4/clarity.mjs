#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../../core/src/cli.mjs";
import { findTerms } from "../../core/src/model.mjs";
import { load } from "./adapter.mjs";

const likec4 = fileURLToPath(new URL("./node_modules/likec4/bin/likec4.mjs", import.meta.url));

/** `likec4 <args…>`: LikeC4's own CLI on the model directory, e.g. `likec4 validate`, `likec4 start --port 4614`. */
function runLikeC4({ modelDir }) {
  // The core CLI hands a command its arguments with the options taken out, so read them again.
  const [sub = "validate", ...rest] = process.argv.slice(3);
  const sources = ["gen", "export"].includes(sub) ? [rest.shift(), modelDir, ...rest].filter(Boolean) : [modelDir, ...rest];
  return spawnSync(process.execPath, [likec4, sub, ...sources], { stdio: "inherit" }).status ?? 1;
}

/**
 * `where <term>`: every line that would have to change if the term were renamed or moved. A term
 * is spread over its glossary, its element, and the relations other contexts' files draw to it.
 */
function where({ model, args, modelDir, print }) {
  const [term] = findTerms(model, args.join(" "));
  if (!term) {
    print(`No term "${args.join(" ")}".`);
    return 1;
  }
  const at = (source) => `${source.file}:${source.line}`;
  const seen = new Set([at(term.source)]);
  print(`${term.name} (${term.context})\n  defined        ${at(term.source)}`);
  for (const r of term.relations) {
    seen.add(at(r.source));
    print(`  relation out   ${at(r.source)}  -[${r.type}]-> ${r.target}`);
  }
  for (const other of model.terms) {
    for (const r of other.relations.filter((x) => x.target === term.id)) {
      seen.add(at(r.source));
      print(`  relation in    ${at(r.source)}  ${other.id} -[${r.type}]->`);
    }
  }
  const word = new RegExp(`(^|[^A-Za-z])${term.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?([^A-Za-z]|$)`);
  const walk = (dir) => readdirSync(dir).sort().flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
  for (const path of walk(modelDir).filter((p) => /\.(md|c4)$/.test(p))) {
    const file = relative(modelDir, path).split("\\").join("/");
    readFileSync(path, "utf8").split("\n").forEach((text, i) => {
      if (word.test(text) && !seen.has(`${file}:${i + 1}`)) print(`  written        ${file}:${i + 1}  ${text.trim().slice(0, 90)}`);
    });
  }
  return 0;
}

main({
  format: "GLOSSARY.md + LikeC4",
  load,
  modelDir: fileURLToPath(new URL("./model/", import.meta.url)),
  commands: { likec4: runLikeC4, where },
});
