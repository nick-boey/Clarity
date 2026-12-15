#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { main } from "../../core/src/cli.mjs";
import { load } from "./adapter.mjs";

main({ format: "Context Mapper Language (CML)", load, modelDir: fileURLToPath(new URL("./model/", import.meta.url)) });
