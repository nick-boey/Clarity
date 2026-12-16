#!/usr/bin/env node
// The clarity command. It reads the model in the current directory (or --model <dir>) with the
// Translator for the Glossary Format, which is the only Authored Format so far.
import { translator } from "@clarity/authoring";
import { main } from "../src/cli.ts";

await main({ translator, modelDir: process.cwd() });
