#!/usr/bin/env node
// The clarity command. It reads the model in the current directory (or --model <dir>) with the
// Translator for the Glossary Format, which is the only Authored Format so far.
import { FORMAT, load } from "@clarity/authoring";
import { main } from "../src/cli.ts";

await main({ format: FORMAT, load, modelDir: process.cwd() });
