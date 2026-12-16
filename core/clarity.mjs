#!/usr/bin/env node
// Clarity's own domain model: GLOSSARY-MAP.md here, and a GLOSSARY.md for each Bounded Context.
// It is read by the Translator for the Glossary Format, which for now lives in prototype 02.
import { fileURLToPath } from "node:url";
import { load } from "../prototypes/02-glossary-md/adapter.mjs";
import { main } from "./src/cli.mjs";

main({ format: "GLOSSARY.md with relations", load, modelDir: fileURLToPath(new URL("./", import.meta.url)) });
