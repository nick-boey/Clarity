#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { main } from "../../core/src/cli.mjs";
import { load } from "./adapter.mjs";
import { migrate, size } from "./commands.mjs";

main({ format: "GLOSSARY.md with relations", load, modelDir: fileURLToPath(new URL("./model/", import.meta.url)), commands: { migrate, size } });
