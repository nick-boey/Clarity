#!/usr/bin/env node
// Clarity's own domain model: GLOSSARY-MAP.md here, and a GLOSSARY.md for each Bounded Context.
// It is read by the Translator for the Glossary Format, in authoring/.
import { fileURLToPath } from "node:url";
import { FORMAT, load } from "./authoring/glossary-format.mjs";
import { main } from "./src/cli.mjs";

main({ format: FORMAT, load, modelDir: fileURLToPath(new URL("./", import.meta.url)) });
