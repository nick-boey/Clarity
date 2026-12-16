#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { main } from "../../core/src/cli.mjs";
import { load } from "./adapter.mjs";

main({
  format: "GLOSSARY.md + Mermaid",
  load,
  modelDir: fileURLToPath(new URL("./model/", import.meta.url)),
  commands: {
    // Run every diagram through real Mermaid. Loaded on demand: the adapter itself needs no dependency.
    "mermaid-check": async (ctx) => (await import("./mermaid-check.mjs")).mermaidCheck(ctx),
    // Print, or with --write put back, the picture of the Context Map that the lists call for.
    "map-diagram": async (ctx) => (await import("./mermaid-check.mjs")).mapDiagramCommand(ctx),
  },
});
