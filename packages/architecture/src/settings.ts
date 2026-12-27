// clarity.toml: which Documents Clarity shows for each Bounded Context, and how it finds the
// Decision Records and ties them to a context. It lies beside GLOSSARY-MAP.md. Everything in it has
// a default, so a repository needs one only where its files lie somewhere else.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Finding } from "@clarity/model";
import { parse, TomlError } from "smol-toml";

export const SETTINGS_FILE = "clarity.toml";

/** Which files to take. The patterns are explained in files.ts. */
export interface Selected {
  include: string[];
  exclude: string[];
}

/** The ways a Decision Record can be tied to a Bounded Context. */
export const LINKS = ["front-matter", "documents", "location"] as const;
export type LinkBy = (typeof LINKS)[number];

export interface Settings {
  /** Beside each glossary, and for the whole: files from the root that are about no one context. */
  documents: Selected & { whole: string[] };
  /** By the id of a context: what holds for it in place of the above. */
  contexts: Record<string, Partial<Selected>>;
  /** From the root. */
  decisions: Selected & {
    linkBy: LinkBy[];
    /** How a Decision Record is named in prose, with {number} for the number its file name starts with. */
    mentions: string[];
    /** The keys of its front matter that name its contexts, the paths of its Modules, and its status. */
    contexts: string;
    modules: string;
    status: string;
  };
}

export const DEFAULTS: Settings = {
  documents: { include: ["*.md"], exclude: ["AGENTS.md", "CLAUDE.md"], whole: ["ARCHITECTURE.md"] },
  contexts: {},
  decisions: {
    include: ["docs/adr/*.md", "docs/adrs/*.md", "docs/decisions/*.md", "doc/adr/*.md"],
    exclude: ["README.md", "index.md", "template.md"],
    linkBy: ["front-matter", "documents"],
    mentions: ["ADR {number}", "ADR-{number}"],
    contexts: "contexts",
    modules: "modules",
    status: "status",
  },
};

type Table = Record<string, unknown>;
const isTable = (value: unknown): value is Table =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

export interface SettingsRead {
  settings: Settings;
  findings: Finding[];
}

/** Read clarity.toml in `dir`. What it does not say, or says wrongly, keeps its default. */
export function readSettings(dir: string): SettingsRead {
  let text: string;
  try {
    text = readFileSync(join(dir, SETTINGS_FILE), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return { settings: DEFAULTS, findings: [] };
    throw error;
  }
  return parseSettings(text);
}

export function parseSettings(text: string): SettingsRead {
  const findings: Finding[] = [];
  let root: Table;
  try {
    root = parse(text);
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    // The message goes on to draw the line, which the Finding points at anyway.
    const message = error.message.split("\n")[0].replace(/^Invalid TOML document: /, "");
    findings.push({
      severity: "error",
      code: "settings-unreadable",
      message: `${SETTINGS_FILE} is not valid TOML: ${message}. The defaults are used in its place.`,
      file: SETTINGS_FILE,
      line: error.line,
    });
    return { settings: DEFAULTS, findings };
  }

  const wrong = (key: string, problem: string): void => {
    findings.push({
      severity: "error",
      code: "unknown-setting",
      message: `In ${SETTINGS_FILE}, "${key}" ${problem}.`,
      file: SETTINGS_FILE,
    });
  };
  /** The table at `key`, with whatever is not one of `known` reported. */
  const table = (from: Table, key: string, path: string, known: string[] | null): Table => {
    const value = from[key];
    if (value === undefined) return {};
    if (!isTable(value)) {
      wrong(path, "is not a table");
      return {};
    }
    for (const name of Object.keys(value))
      if (known && !known.includes(name)) wrong(`${path}.${name}`, `is no setting. Use ${known.join(", ")}`);
    return value;
  };
  const texts = (from: Table, key: string, path: string): string[] | undefined => {
    const value = from[key];
    if (value === undefined || isTexts(value)) return value;
    wrong(`${path}.${key}`, 'is not a list of texts, such as ["*.md"]');
    return undefined;
  };
  const word = (from: Table, key: string, fallback: string): string => {
    const value = from[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (value !== undefined) wrong(`decisions.${key}`, "is not a text");
    return fallback;
  };

  for (const name of Object.keys(root))
    if (name !== "documents" && name !== "decisions") wrong(name, "is no setting. Use documents, decisions");
  const documents = table(root, "documents", "documents", ["include", "exclude", "whole", "contexts"]);
  const perContext = table(documents, "contexts", "documents.contexts", null);
  const contexts: Settings["contexts"] = {};
  for (const id of Object.keys(perContext)) {
    const path = `documents.contexts.${id}`;
    const own = table(perContext, id, path, ["include", "exclude"]);
    const [include, exclude] = [texts(own, "include", path), texts(own, "exclude", path)];
    contexts[id] = { ...(include && { include }), ...(exclude && { exclude }) };
  }
  const known = ["include", "exclude", "link-by", "mentions", "contexts", "modules", "status"];
  const decisions = table(root, "decisions", "decisions", known);
  const linkBy = texts(decisions, "link-by", "decisions")?.filter((way): way is LinkBy => {
    if ((LINKS as readonly string[]).includes(way)) return true;
    wrong("decisions.link-by", `has "${way}", which is not one of ${LINKS.join(", ")}`);
    return false;
  });
  const mentions = texts(decisions, "mentions", "decisions")?.filter((form) => {
    if (form.split("{number}").length === 2) return true;
    wrong("decisions.mentions", `has "${form}", which does not have {number} in it once`);
    return false;
  });
  return {
    settings: {
      documents: {
        include: texts(documents, "include", "documents") ?? DEFAULTS.documents.include,
        exclude: texts(documents, "exclude", "documents") ?? DEFAULTS.documents.exclude,
        whole: texts(documents, "whole", "documents") ?? DEFAULTS.documents.whole,
      },
      contexts,
      decisions: {
        include: texts(decisions, "include", "decisions") ?? DEFAULTS.decisions.include,
        exclude: texts(decisions, "exclude", "decisions") ?? DEFAULTS.decisions.exclude,
        linkBy: linkBy ?? DEFAULTS.decisions.linkBy,
        mentions: mentions ?? DEFAULTS.decisions.mentions,
        contexts: word(decisions, "contexts", DEFAULTS.decisions.contexts),
        modules: word(decisions, "modules", DEFAULTS.decisions.modules),
        status: word(decisions, "status", DEFAULTS.decisions.status),
      },
    },
    findings,
  };
}
