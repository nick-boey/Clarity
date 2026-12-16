#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { main } from "../../core/src/cli.mjs";
import { load } from "./adapter.mjs";

main({
  format: "Context Mapper Language (CML)",
  load,
  modelDir: fileURLToPath(new URL("./model/", import.meta.url)),
  commands: {
    // Second opinions from the real Context Mapper tooling (Java; see tools/install.mjs).
    "cml-validate": async (context) => (await import("./official.mjs")).cmlValidate(context),
    "cml-generate": async (context) => (await import("./official.mjs")).cmlGenerate(context),
  },
});
