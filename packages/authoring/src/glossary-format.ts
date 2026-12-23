// The Translator for the Glossary Format, the first Authored Format.
//
//   GLOSSARY-MAP.md             the domain, its contexts, external systems and Context Map
//   <context>/GLOSSARY.md       a Bounded Context and optional nested contexts linked by heading
//   <anywhere>/GLOSSARY.md      the terms of an External System, where the map names one for it
//
// A term is a paragraph, `**Term**: definition`, and under it a list with one fact per item:
//
//   **Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**.
//   - _Avoid_: Segment, Hop, Stage
//   - _Kind_: value
//   - _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
//
// Seven keys are reserved: Avoid, Status, Replaced by, Renamed from, Kind, Is a and State of. Any other key is a
// verb of the model's own, and the item is a relation told by that verb. The format is specified
// in docs/glossary-format.md.
//
// After its terms a glossary declares the Outside Terms it takes from other contexts, by name:
//
//   ## From other contexts
//
//   ### Voyage Scheduling
//
//   - **Voyage**
//   - **Port Call**: Here, only one where cargo is loaded or unloaded.
//
// What is not settled about its terms is a list under "## Open questions":
//
//   - **Leg**: whether a change of ship at one berth starts a new one.
//
// A name in bold that is neither a term of the glossary's own context nor declared there points at
// nothing. What a declared term means is read from the context that defines it.
//
// The structure (headings, terms, definitions, `_Key_: value` lines) is read by the shared parser
// in glossary-md.ts. This file gives the keys their meaning and reports what only this
// format can get wrong.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, posix, resolve } from "node:path";
import type {
  CheckAsked,
  Finding,
  RawContext,
  RawContextRelationship,
  RawExternalSystem,
  RawModel,
  RawOpenQuestion,
  RawOutsideTerm,
  RawRelation,
  RawTerm,
  ModelFiles,
  NewFile,
  Severity,
  StartOptions,
  Translated,
  Translator,
} from "@clarity/model";
import { UNREVIEWED, slug } from "@clarity/model";
import { FORMAT_VERSION_KEY, parseGlossary, parseGlossaryMap, readFrontMatter, writesPatterns } from "./glossary-md.ts";
import type { Annotation, LineSource, Section } from "./glossary-md.ts";
import { splitGlossary } from "./shared-glossary.ts";
import { declareOutsideTerms, rename, upgrade } from "./writer.ts";

export { declareOutsideTerms, fileLines, rename, upgrade } from "./writer.ts";

export type { LineSource, Section, SectionLine } from "./glossary-md.ts";

export const MAP_FILE = "GLOSSARY-MAP.md";
export const GLOSSARY_FILE = "GLOSSARY.md";

export const FORMAT = "Glossary Format";
/** The editions of the format this Translator reads, newest first. A map states its own in its front matter. */
export const FORMAT_VERSIONS: readonly string[] = ["3", "2", "1"];
/** The heading of the section of a glossary that declares its Outside Terms. */
export const OUTSIDE_TERMS_SECTION = "From other contexts";
/** The heading of the section of a glossary that holds its Open Questions. */
export const OPEN_QUESTIONS_SECTION = "Open questions";
/**
 * What each edition added to the one before it. Version 2 added the map's "## To review" section
 * and the status "unreviewed": a model that states version 1 and uses either is told to state 2.
 */
const SINCE_VERSION_2 = "2";
/** The two relations Clarity gives a meaning of its own. Every other relation is told by a verb. */
export const RESERVED_RELATIONS: Record<string, string> = {
  "is a": "is-a",
  "state of": "state-of",
};
/** How a quantity is written, and what it stands for. The words are the ones `clarity sentences` prints. */
export const CARDINALITY_WORDS: Record<string, string> = {
  "exactly one": "1",
  "at most one": "0..1",
  "any number of": "0..*",
  "one or more": "1..*",
};
/** The reserved keys, as they are written. A key that is none of these is a verb. */
export const KEYS: readonly string[] = ["Avoid", "Status", "Replaced by", "Renamed from", "Kind", "Is a", "State of"];

const ONCE_ONLY = ["status", "replaced by", "kind"];
const key = (text: string): string => text.trim().toLowerCase();

// Other spellings of a reserved key. None is a verb of a domain, so a line with one is a slip even
// when a term in bold follows it.
const KEY_SPELLINGS: Record<string, string> = {
  "is-a": "Is a",
  isa: "Is a",
  "is an": "Is a",
  "is a kind of": "Is a",
  "state-of": "State of",
  "is a state of": "State of",
  "replaced-by": "Replaced by",
  replacedby: "Replaced by",
  "use instead": "Replaced by",
  "superseded by": "Replaced by",
  "renamed-from": "Renamed from",
  formerly: "Renamed from",
  "formerly called": "Renamed from",
  previously: "Renamed from",
  "was called": "Renamed from",
  "old name": "Renamed from",
  synonyms: "Avoid",
  "do not use": "Avoid",
  type: "Kind",
  deprecated: "Status",
  state: "Status",
};
// Words people write when they mean a reserved key, which a domain may also use as a verb. A line
// with one is a slip only when it cannot be read as a relation.
const KEY_LOOKALIKES: Record<string, string> = {
  "kind of": "Is a",
  "type of": "Is a",
  extends: "Is a",
  "status of": "State of",
  supersedes: "Renamed from",
  aliases: "Avoid",
};
// The keys of the format this one grew out of, where the verb was written inside the value.
const OLD_KEYS: Record<string, string> = {
  has: "has",
  "refers to": "refers to",
  produces: "produces",
};
// What people write when they mean one of the cardinalities.
const CARDINALITY_ALIASES: Record<string, string> = {
  "1": "exactly one",
  "0..1": "at most one",
  "0..*": "any number of",
  "1..*": "one or more",
  "*": "any number of",
  "0..n": "any number of",
  "1..n": "one or more",
  "zero or more": "any number of",
  "zero or one": "at most one",
  "one or many": "one or more",
  "at least one": "one or more",
  "exactly 1": "exactly one",
  "zero or many": "any number of",
  "0 or more": "any number of",
  "1 or more": "one or more",
};
/** A verb is plain words: letters, digits, spaces, hyphens and apostrophes. */
const VERB = /^[\p{L}\p{N}][\p{L}\p{N} '’-]*$/u;

/** Why the value of a relation line cannot be read. */
export interface RelationProblem {
  code: string;
  message: string;
}

/** What the value of a relation line says, when it can be read. */
export interface RelationTarget {
  /** The name of the term it points at. */
  name: string;
  /** The context named in brackets after the term, as it was written. */
  context?: string;
  /** The words before the quantity. */
  label?: string;
  /** What the quantity stands for: one of the values of CARDINALITY_WORDS. */
  cardinality?: string;
  /** Never there. It is what tells a value that was read from one that was not. */
  problem?: undefined;
}

export type RelationValue = RelationTarget | { problem: RelationProblem };

/** A `_Key_: value` line of a file, with whether it was a list item. */
interface AnnotationLine extends Annotation {
  listed: boolean;
}

/** A relation as a glossary states it. */
export interface GlossaryRelation extends RawRelation {
  source: LineSource;
  /** How the target was written. It is taken off before the model is handed over. */
  written?: { name: string; qualified: boolean };
}

/** A term as one glossary states it, without the context the glossary is for. */
export interface GlossaryTerm extends RawTerm {
  name: string;
  group: string | null;
  definition: string;
  avoid: string[];
  renamedFrom?: { name: string; context?: string }[];
  relations: GlossaryRelation[];
  source: LineSource;
}

/** One GLOSSARY.md as `readGlossary` reads it. */
export interface Glossary {
  title: string | null;
  summary: string;
  groups: string[];
  /** What each group's heading says of it, where it says anything. */
  groupDescriptions: Record<string, { text: string; line: number }>;
  terms: GlossaryTerm[];
  /** The `##` sections other than "Language". */
  sections: Section[];
  diagnostics: Finding[];
}

export interface ReadGlossaryOptions {
  /** Resolve the name in a `(Context)` qualifier; null when unknown. */
  contextId?: (name: string) => string | null;
  /** For "did you mean". */
  contextNames?: string[];
  /** The id of the context this file holds. */
  ownContext?: string | null;
}

/** Two terms a sentence joins, and the relation line that would say so. */
export interface ProsePair {
  subject: string;
  object: string;
  suggestion: string;
}

/** A sentence of a "## Relationships" section that joins terms. */
export interface ProseRelationship {
  sentence: string;
  line: number;
  /** The title of the section it is in. */
  section: string;
  pairs: ProsePair[];
}

/** What `load` returns: what every Translator hands over, with the format version and the files always there. */
export interface Loaded extends Translated {
  files: string[];
  formatVersion: string;
}

/** What `loadFile` returns. */
export interface LoadedFile extends Translated {
  /** The file's `##` sections other than "Language". */
  sections: Section[];
  /** The file's contents. */
  text: string;
}

/** A context whose glossary is to be read: one the map lists, or one found when there is no map. */
interface ListedContext {
  fragment?: string;
  id: string;
  parent?: string;
  name: string | null;
  path: string;
  role: string | null;
  summary: string;
  underReview?: true;
  source?: LineSource;
}

/** A term with the id of the context whose glossary states it. */
interface PlacedTerm extends GlossaryTerm {
  context: string;
}

/** A context of the model while its files are read. */
interface ReadContext extends RawContext {
  id: string;
  name: string;
  groups: string[];
}

/** The model while its files are read: a raw model with every list present. */
interface ReadModel extends RawModel {
  contexts: ReadContext[];
  externalSystems: RawExternalSystem[];
  contextRelationships: RawContextRelationship[];
  terms: PlacedTerm[];
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

/** The nearest of `candidates` to `text`, when it is near enough to be a slip of the hand. */
export function nearest(text: string, candidates: readonly string[]): string | null {
  const t = key(text);
  let best: { candidate: string; d: number } | null = null;
  for (const candidate of candidates) {
    const d = distance(t, key(candidate));
    if (d <= Math.max(1, Math.floor(key(candidate).length / 3)) && (!best || d < best.d)) best = { candidate, d };
  }
  return best?.candidate ?? null;
}

/** What a table holds under a name. A name such as "constructor" is not in any table. */
const held = (table: Record<string, string>, name: string): string | undefined =>
  Object.hasOwn(table, name) ? table[name] : undefined;

const didYouMeanKey = (text: string): string | null =>
  held(KEY_SPELLINGS, key(text)) ?? held(KEY_LOOKALIKES, key(text)) ?? nearest(text, KEYS);

/** The forms a word in running prose may stand for: "Legs" -> "Leg", "Itineraries" -> "Itinerary". */
export function singulars(text: string): string[] {
  const t = text.trim().replace(/[’']s$/i, "");
  const forms = [t];
  if (/ies$/i.test(t)) forms.push(t.replace(/ies$/i, "y"));
  if (/es$/i.test(t)) forms.push(t.replace(/es$/i, ""));
  if (/s$/i.test(t)) forms.push(t.replace(/s$/i, ""));
  return forms;
}

/**
 * Read the value of a relation line: `[quantity] **Target** [(Context)]`. Words before the
 * quantity come back as `label`; in this format there should be none, since the verb is the key.
 */
export function parseRelationValue(value: string): RelationValue {
  const bold = [...value.matchAll(/\*\*(.+?)\*\*/g)];
  if (bold.length === 0) {
    const link = /\[([^\]]+)\]\([^)]*\)/.exec(value);
    const guess = (
      link
        ? link[1]
        : (value
            .replace(/\([^)]*\)\s*$/, "")
            .trim()
            .split(/\s+/)
            .slice(-1)[0] ?? "")
    ).replace(/[*_]/g, "");
    const hint = link
      ? " A link is not read: to point into another context, name it in brackets after the term, as in **Voyage** (Voyage Scheduling)."
      : "";
    return {
      problem: {
        code: "target-not-bold",
        message: `The term it points at must be written in bold${guess ? `: **${guess}**` : ", as in **Leg**"}.${hint}`,
      },
    };
  }
  if (bold.length > 1) {
    return {
      problem: {
        code: "malformed-relation",
        message: `It names ${bold.length} terms (${bold.map((b) => b[0]).join(", ")}). One term relationship per line: repeat the key on a line of its own for each.`,
      },
    };
  }
  const [whole, name] = bold[0];
  const before = value.slice(0, bold[0].index).trim();
  const after = value.slice(bold[0].index + whole.length).trim();

  let context: string | undefined;
  if (after) {
    const qualifier = /^\(([^()]+)\)$/.exec(after);
    if (!qualifier) {
      const plural = /^(s|es)\b/.test(value.slice(bold[0].index + whole.length));
      const message = plural
        ? `Write the term's name exactly as it is defined, without a plural ending: ${whole}, not ${whole}${after}.`
        : `"${after}" follows the term. Only the name of another context in brackets may follow it, as in "**Voyage** (Voyage Scheduling)"; a verb goes before the term.`;
      return { problem: { code: "malformed-relation", message } };
    }
    context = qualifier[1].trim();
  }

  let label = before;
  let cardinality: string | undefined;
  const lower = before.toLowerCase();
  for (const [words, value_] of Object.entries(CARDINALITY_WORDS)) {
    if (lower === words || lower.endsWith(` ${words}`)) {
      cardinality = value_;
      label = before.slice(0, before.length - words.length).trim();
      break;
    }
  }
  if (!cardinality) {
    for (const [alias, words] of Object.entries(CARDINALITY_ALIASES)) {
      if (lower === alias || lower.endsWith(` ${alias}`)) {
        return {
          problem: {
            code: "malformed-relation",
            message: `"${alias}" is not how a number is written here. Write "${words}": the four are ${Object.keys(CARDINALITY_WORDS).join(", ")}.`,
          },
        };
      }
    }
  }
  if (/[*_[\]]/.test(label)) {
    return {
      problem: {
        code: "malformed-relation",
        message: `"${label}" has Markdown in it. Only a quantity may come before the term.`,
      },
    };
  }
  return {
    name: name.trim(),
    ...(context ? { context } : {}),
    ...(label ? { label } : {}),
    ...(cardinality ? { cardinality } : {}),
  };
}

// The shared parser wants `_Key_: value` at the start of a line. Here every such line is a list
// item, so that GitHub shows each on a line of its own, and the bullet is taken off first.
const BULLET = /^\s{0,3}[-*+]\s+(?=_[^_]+_\s*:)/;
const ANNOTATION = /^_([^_]+)_\s*:\s*(.*)$/;

/** Every `_Key_: value` line of the file, by line number, with whether it was a list item. */
function annotationLines(lines: string[]): Map<number, AnnotationLine> {
  const found = new Map<number, AnnotationLine>();
  let inFence = false;
  lines.forEach((raw, i) => {
    if (raw.trim().startsWith("```")) inFence = !inFence;
    if (inFence) return;
    const listed = BULLET.test(raw);
    const m = ANNOTATION.exec(raw.replace(BULLET, "").trim());
    if (m)
      found.set(i + 1, {
        key: m[1].trim(),
        value: m[2].trim(),
        listed,
        line: i + 1,
      });
  });
  return found;
}

/** Read one GLOSSARY.md. `file` is its path, as diagnostics should show it. */
export function readGlossary(
  text: string,
  file: string,
  { contextId = () => null, contextNames = [], ownContext = null }: ReadGlossaryOptions = {},
): Glossary {
  const diagnostics: Finding[] = [];
  const report = (severity: Severity, code: string, message: string, line?: number): void => {
    diagnostics.push({
      severity,
      code,
      message,
      file,
      ...(line ? { line } : {}),
    });
  };

  const lines = text.split(/\r?\n/);
  const parsed = parseGlossary(lines.map((l) => l.replace(BULLET, "")).join("\n"), file);
  diagnostics.push(...parsed.diagnostics);
  const reported = new Set(parsed.diagnostics.map((d) => d.line));
  const annotations = annotationLines(lines);
  const headingLines = lines.map((l, i) => (/^#{1,6}\s/.test(l.trim()) ? i + 1 : 0)).filter(Boolean);

  if (!lines.some((l) => /^##\s+Language\s*$/.test(l.trim()))) {
    report(
      "error",
      "no-language-section",
      `There is no "## Language" heading, so no term in this file can be read. Terms go under "## Language", in "### Group" sections.`,
      1,
    );
  }

  const resolveTarget = (target: RelationTarget, line: number, what: string): string | null => {
    if (!target.context) return target.name;
    const id = contextId(target.context);
    if (!id) {
      const guess = nearest(target.context, contextNames);
      report(
        "error",
        "unknown-context",
        `${what} names the context "${target.context}", which the map does not list.${guess ? ` Did you mean (${guess})?` : ""}`,
        line,
      );
      return null;
    }
    if (id === ownContext) {
      report(
        "warning",
        "redundant-qualifier",
        `${what} says (${target.context}), but that is this file's own context. Leave the brackets out.`,
        line,
      );
    }
    return `${id}/${target.name}`;
  };

  const plainAvoid: number[] = [];
  const terms = parsed.terms.map((t, i): GlossaryTerm => {
    const start = t.source.line;
    const nextTerm = parsed.terms[i + 1]?.source.line ?? Infinity;
    const nextHeading = headingLines.find((l) => l > start) ?? Infinity;
    const end = Math.min(nextTerm, nextHeading, lines.length + 1);
    const own: AnnotationLine[] = [];
    for (let line = start + 1; line < end; line++) {
      const annotation = annotations.get(line);
      if (annotation) own.push(annotation);
    }

    // Layout: every key is a list item. `_Avoid_` on a plain line is how older glossaries have it;
    // it is still read, and reported once for the file below.
    for (const a of own) {
      if (a.listed) continue;
      if (key(a.key) === "avoid") plainAvoid.push(a.line);
      else
        report(
          "warning",
          "annotation-layout",
          `Write "_${a.key}_" as a list item ("- _${a.key}_: ${a.value}"). On a plain line it runs into the definition when the file is shown on GitHub.`,
          a.line,
        );
    }
    // The shared parser warns of stray text only after a key it does not itself know. Cover the rest.
    if (own.length) {
      for (let line = own[0].line + 1; line < end; line++) {
        const stray = lines[line - 1].trim();
        if (stray && !annotations.has(line) && !reported.has(line)) {
          report(
            "warning",
            "syntax",
            `Text after the annotations of "${t.name}" is not part of its definition; move it above them.`,
            line,
          );
        }
      }
    }

    const seenOnce = new Map<string, number>();
    const seenRelations = new Map<string, number>();
    const relations: GlossaryRelation[] = [];
    const renamedFrom: { name: string; context?: string }[] = [];
    let replacedBy: string | undefined;
    for (const a of own) {
      const k = key(a.key);
      if (ONCE_ONLY.includes(k)) {
        if (seenOnce.has(k)) {
          report(
            "error",
            "duplicate-annotation",
            `"${t.name}" has "_${a.key}_" twice (also on line ${seenOnce.get(k)}). A term has one; the last one written is the one read.`,
            a.line,
          );
        } else seenOnce.set(k, a.line);
      }
      if (k === "replaced by") {
        const target = parseRelationValue(a.value);
        if (target.problem) {
          report("error", target.problem.code, `"${t.name}", _Replaced by_: ${target.problem.message}`, a.line);
        } else if (target.label || target.cardinality) {
          report(
            "error",
            "malformed-relation",
            `"${t.name}", _Replaced by_: only the term may be named, as in "_Replaced by_: **${target.name}**".`,
            a.line,
          );
        } else {
          replacedBy = resolveTarget(target, a.line, `"${t.name}", _Replaced by_,`) ?? undefined;
        }
        continue;
      }
      if (k === "avoid" || k === "status" || k === "kind") continue; // read by the shared parser
      if (k === "renamed from") {
        // Old names are plain words, since they are no longer terms: "Leg" or "Leg (Routing)".
        for (const written of a.value
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean)) {
          const m = /^\*{0,2}([^*()]+?)\*{0,2}(?:\s*\(([^()]+)\))?$/.exec(written);
          if (!m) {
            report(
              "error",
              "malformed-relation",
              `"${t.name}", _Renamed from_: "${written}" should be an old name in plain words, with the context it was in after it in brackets if that was another one.`,
              a.line,
            );
            continue;
          }
          const context = m[2] ? contextId(m[2].trim()) : ownContext;
          if (m[2] && !context) {
            const guess = nearest(m[2], contextNames);
            report(
              "error",
              "unknown-context",
              `"${t.name}", _Renamed from_, names the context "${m[2].trim()}", which the map does not list.${guess ? ` Did you mean (${guess})?` : ""}`,
              a.line,
            );
            continue;
          }
          renamedFrom.push({
            name: m[1].trim(),
            ...(context ? { context } : {}),
          });
        }
        continue;
      }
      const target = parseRelationValue(a.value);
      const reserved = held(RESERVED_RELATIONS, k);
      if (!reserved) {
        // Any other key is a verb, whatever the word, when the line reads as a relation. A slip in a
        // reserved key would otherwise pass as one, so two things are reported as the slip: another
        // spelling of a reserved key, and a key that looks like a reserved one on a line that
        // cannot be read as a relation.
        const slip =
          held(KEY_SPELLINGS, k) !== undefined ||
          target.problem?.code === "target-not-bold" ||
          ((target.problem !== undefined || Boolean(target.label)) && held(KEY_LOOKALIKES, k) !== undefined);
        const guess = slip ? didYouMeanKey(a.key) : null;
        if (guess) {
          report(
            "error",
            "unknown-annotation",
            `"_${a.key}_" under "${t.name}" is not a key of this format. Did you mean "_${guess}_"? The reserved keys are ${KEYS.map((x) => `_${x}_`).join(", ")}; any other key is a verb and is followed by one term in bold.`,
            a.line,
          );
          continue;
        }
        if (!VERB.test(a.key)) {
          report(
            "error",
            "malformed-relation",
            `"_${a.key}_" under "${t.name}" should be a verb in plain words, such as "_is sailed on_".`,
            a.line,
          );
          continue;
        }
      }
      if (target.problem) {
        report("error", target.problem.code, `"${t.name}", _${a.key}_: ${target.problem.message}`, a.line);
        continue;
      }
      if (reserved && (target.label || target.cardinality)) {
        report(
          "error",
          "malformed-relation",
          `"${t.name}", _${a.key}_: only the term may be named, as in "_${a.key}_: **${target.name}**".`,
          a.line,
        );
        continue;
      }
      if (!reserved && target.label) {
        const verb = held(OLD_KEYS, k) ? target.label : `${a.key} ${target.label}`;
        const quantity = Object.entries(CARDINALITY_WORDS).find(([, v]) => v === target.cardinality)?.[0];
        report(
          "error",
          "malformed-relation",
          `"${t.name}", _${a.key}_: "${target.label}" comes before the term. The verb is the key: write "- _${verb}_: ${quantity ? `${quantity} ` : ""}**${target.name}**${target.context ? ` (${target.context})` : ""}".`,
          a.line,
        );
        continue;
      }
      const type = reserved ?? "verb";
      const verb = reserved ? "" : key(a.key).replace(/\s+/g, " ");
      const written = `${type}|${verb}|${key(target.name)}|${key(target.context ?? "")}`;
      if (seenRelations.has(written)) {
        report(
          "warning",
          "duplicate-annotation",
          `"${t.name}" states the same term relationship twice (also on line ${seenRelations.get(written)}).`,
          a.line,
        );
        continue;
      }
      seenRelations.set(written, a.line);
      const resolved = resolveTarget(target, a.line, `"${t.name}", _${a.key}_,`);
      if (!resolved) continue;
      relations.push({
        type,
        target: resolved,
        ...(verb ? { label: verb } : {}),
        ...(target.cardinality ? { cardinality: target.cardinality } : {}),
        source: { file, line: a.line },
        written: { name: target.name, qualified: Boolean(target.context) },
      });
    }
    if (replacedBy && t.status !== "deprecated") {
      report(
        "warning",
        "replacement-without-deprecation",
        `"${t.name}" names a replacement but is not deprecated. Add "- _Status_: deprecated", or take "_Replaced by_" away.`,
        seenOnce.get("replaced by"),
      );
    }

    return {
      name: t.name,
      group: t.group,
      ...(t.kind ? { kind: t.kind } : {}),
      ...(t.status ? { status: t.status } : {}),
      definition: t.definition,
      avoid: t.avoid,
      ...(replacedBy ? { replacedBy } : {}),
      ...(renamedFrom.length ? { renamedFrom } : {}),
      relations,
      source: t.source,
    };
  });

  if (plainAvoid.length) {
    report(
      "warning",
      "annotation-layout",
      `${plainAvoid.length === 1 ? `"_Avoid_" is` : `${plainAvoid.length} "_Avoid_" lines are`} on a plain line under the definition. Write each as the first list item under its term: "- _Avoid_: …".`,
      plainAvoid[0],
    );
  }

  if (parsed.groups.length) {
    for (const t of terms.filter((term) => !term.group))
      report(
        "warning",
        "ungrouped-term",
        `"${t.name}" is under "## Language" but under no "### Group" heading.`,
        t.source.line,
      );
  }

  return {
    title: parsed.title,
    summary: parsed.summary,
    groups: parsed.groups,
    groupDescriptions: parsed.groupDescriptions,
    terms,
    sections: parsed.sections,
    diagnostics,
  };
}

// The old habit this format replaces: a "## Relationships" section of sentences that no tool reads.
const CARDINALITY_IN_PROSE: [RegExp, string][] = [
  [/\b(one or more|at least one|one or many)\b/i, "one or more"],
  [/\b(zero or more|any number of|zero or many)\b/i, "any number of"],
  [/\b(at most one|zero or one|an optional)\b/i, "at most one"],
  [/\b(exactly one|a single|only one)\b/i, "exactly one"],
];

/** A relation line that says what a sentence between two bold terms says, as nearly as can be guessed. */
export function suggestRelationLine(between: string, targetName: string): string {
  let verb = between
    .trim()
    .replace(/[.,;:]+$/, "")
    .trim();
  let cardinality = "";
  for (const [pattern, words] of CARDINALITY_IN_PROSE) {
    if (pattern.test(verb)) {
      cardinality = `${words} `;
      verb = verb.replace(pattern, " ");
      break;
    }
  }
  verb = verb
    .replace(/\b(an|a|the|its|their|each|every|some)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (/^(is|are) (a|an) (state|status) of$/.test(verb) || /^(is|are) (a|an) (state|status)$/.test(verb))
    return `- _State of_: **${targetName}**`;
  if (/^(is|are)( a| an)?( kind| type| sort| form)?( of)?$/.test(verb) && verb !== "is of" && verb !== "are of")
    return `- _Is a_: **${targetName}**`;
  return `- _${VERB.test(verb) ? verb : "refers to"}_: ${cardinality}**${targetName}**`;
}

/**
 * The sentences of a glossary's "## Relationships" sections that join two terms, each with the
 * terms it names and a suggested relation line.
 * `termName` gives the defined name a bold word stands for, or null.
 */
export function proseRelationships(
  sections: Section[],
  termName: (text: string) => string | null,
): ProseRelationship[] {
  const found: ProseRelationship[] = [];
  for (const section of sections.filter((s) => /^relationships?$/i.test(s.title))) {
    for (const { text, line } of section.lines) {
      if (!/^\s*[-*+]\s+/.test(text)) continue;
      const sentence = text.replace(/^\s*[-*+]\s+/, "").trim();
      const bold = [...sentence.matchAll(/\*\*([^*]+)\*\*/g)];
      const named = bold.flatMap((b) => {
        const name = termName(b[1]);
        return name ? [{ at: b.index, end: b.index + b[0].length, name }] : [];
      });
      if (named.length < 2) continue;
      const [subject, ...rest] = named;
      const pairs: ProsePair[] = [];
      let from = subject.end;
      for (const object of rest) {
        if (object.name === subject.name) continue;
        const between = sentence
          .slice(from, object.at)
          .replace(/^(e?s)\b/, "")
          .replace(/^\s*(,|and|or)\s+/, "");
        pairs.push({
          subject: subject.name,
          object: object.name,
          suggestion: suggestRelationLine(between || "", object.name),
        });
        from = object.end;
      }
      if (pairs.length) found.push({ sentence, line, section: section.title, pairs });
    }
  }
  return found;
}

/** Whether a path is one of the files the Glossary Format keeps a model in. */
export function holdsModel(path: string): boolean {
  const parts = path.split("/");
  const name = parts.at(-1);
  if (name !== GLOSSARY_FILE && name !== MAP_FILE) return false;
  return !parts.slice(0, -1).some((part) => part === "node_modules" || part.startsWith("."));
}

/** The directories that hold a model, among the paths of model files: those with a map in them. */
export function modelRoots(paths: string[]): string[] {
  return paths.filter((p) => p === MAP_FILE || p.endsWith(`/${MAP_FILE}`)).map((p) => p.slice(0, -MAP_FILE.length));
}

/** The model files below a directory on disk. */
export function filesOnDisk(dir: string): ModelFiles {
  const walk = (at: string, prefix: string): string[] => {
    const out: string[] = [];
    for (const name of readdirSync(at).toSorted()) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const path = join(at, name);
      if (statSync(path).isDirectory()) out.push(...walk(path, `${prefix}${name}/`));
      else if (holdsModel(`${prefix}${name}`)) out.push(`${prefix}${name}`);
    }
    return out;
  };
  return {
    paths: () => walk(dir, ""),
    read: (path) => {
      try {
        return readFileSync(join(dir, path), "utf8");
      } catch {
        return null;
      }
    },
  };
}

/** The glossaries among the files, leaving out those under a directory that has a map of its own. */
export function findGlossaries(paths: string[]): string[] {
  // A directory with a map of its own holds another model, and is left to that map.
  const nested = paths
    .filter((p) => p !== MAP_FILE && p.endsWith(`/${MAP_FILE}`))
    .map((p) => p.slice(0, -MAP_FILE.length));
  return paths.filter(
    (p) =>
      (p === GLOSSARY_FILE || p.endsWith(`/${GLOSSARY_FILE}`)) &&
      holdsModel(p) &&
      !nested.some((dir) => p.startsWith(dir)),
  );
}

function unknownMapSections(text: string, file: string, diagnostics: Finding[], version: string): void {
  const reviewSection = version !== "1";
  const known = ["contexts", ...(reviewSection ? ["to review"] : []), "external systems", "relationships", "left out"];
  let section: { title: string; line: number; warned: boolean } | null = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const heading = /^(#{2,6})\s+(.*)$/.exec(raw.trim());
    if (heading) {
      section = { title: heading[2].trim(), line: i + 1, warned: false };
      return;
    }
    if (section && !known.includes(key(section.title)) && !section.warned && /^[-*]\s/.test(raw.trim())) {
      section.warned = true;
      if (key(section.title) === "to review") {
        diagnostics.push({
          severity: "error",
          code: "unknown-map-section",
          message: `"## To review" is read from version ${SINCE_VERSION_2} of the Glossary Format, and this map states version ${version}. Write "${FORMAT_VERSION_KEY}: ${SINCE_VERSION_2}" in its front matter.`,
          file,
          line: section.line,
        });
        return;
      }
      const guess =
        nearest(section.title, ["Contexts", "To review", "External systems", "Relationships", "Left out"]) ??
        (/relation/i.test(section.title) ? "Relationships" : /system/i.test(section.title) ? "External systems" : null);
      diagnostics.push({
        severity: "error",
        code: "unknown-map-section",
        message: `The list under "${section.title}" is not read: the map's sections are Contexts, To review, External systems, Relationships and Left out.${guess ? ` Did you mean "## ${guess}"?` : ""}`,
        file,
        line: section.line,
      });
    }
  });
}

/**
 * Check what can only be checked once every file is read, and strip what the core does not need.
 * A relation whose target is defined only in another context must say so in brackets, so that
 * the text never hides that a boundary is crossed.
 */
function finish(model: ReadModel, diagnostics: Finding[]): Translated {
  const homes = [...model.contexts, ...model.externalSystems];
  const byContext = new Map<string, Set<string>>(homes.map((c) => [c.id ?? "", new Set()]));
  for (const t of model.terms) byContext.get(t.context)?.add(key(t.name));
  const nameOf = (id: string): string => homes.find((c) => c.id === id)?.name ?? id;
  for (const term of model.terms) {
    for (const relation of term.relations) {
      if (!relation.written) continue;
      const { name, qualified } = relation.written;
      delete relation.written;
      if (qualified || byContext.get(term.context)?.has(key(name))) continue;
      const elsewhere = [...byContext]
        .filter(([id, names]) => id !== term.context && names.has(key(name)))
        .map(([id]) => id);
      if (elsewhere.length === 1) {
        diagnostics.push({
          severity: "warning",
          code: "unqualified-target",
          message: `"${term.name}" points at "${name}", which ${nameOf(term.context)} does not define; ${nameOf(elsewhere[0])} does. Write **${name}** (${nameOf(elsewhere[0])}) so the line shows it crosses a boundary.`,
          ...relation.source,
        });
      }
    }
  }
  return { model, diagnostics };
}

const OUTSIDE_ITEM = /^[-*+]\s+\*\*(.+?)\*\*\s*(?::\s*(.*))?$/;

/** Whether a `##` section of a glossary is the one that declares its Outside Terms. */
export const declaresOutsideTerms = (section: Section): boolean => key(section.title) === key(OUTSIDE_TERMS_SECTION);

/**
 * The Outside Terms a glossary declares under "## From other contexts": a "### Context" heading
 * for each context it takes words from, and under it a list item for each term, by name in bold,
 * with a note after a colon where the word is narrowed here.
 */
export function outsideTermsDeclared(
  sections: Section[],
  file: string,
  context: string,
  diagnostics: Finding[],
): RawOutsideTerm[] {
  const out: RawOutsideTerm[] = [];
  const found = sections.filter(declaresOutsideTerms);
  if (found.length > 1) {
    diagnostics.push({
      severity: "warning",
      code: "syntax",
      message: `There are ${found.length} "## ${OUTSIDE_TERMS_SECTION}" sections (also on line ${found[0].line}). Keep one.`,
      file,
      line: found[1].line,
    });
  }
  for (const section of found) {
    let from: string | null = null;
    for (const { text, line } of section.lines) {
      const trimmed = text.trim();
      const heading = /^#{3,6}\s+(.*)$/.exec(trimmed);
      if (heading) {
        from = heading[1].trim();
        continue;
      }
      if (!/^[-*+]\s/.test(trimmed)) continue; // prose between the lists is allowed
      const item = OUTSIDE_ITEM.exec(trimmed);
      if (!item) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message: `An Outside Term is written: - **Name**, or - **Name**: how the word is narrowed here.`,
          file,
          line,
        });
        continue;
      }
      if (from === null) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message: `"${item[1]}" is under no "### Context" heading, so it does not say which context it comes from.`,
          file,
          line,
        });
        continue;
      }
      out.push({
        context,
        from,
        name: item[1].trim(),
        ...(item[2]?.trim() ? { note: item[2].trim() } : {}),
        source: { file, line },
      });
    }
  }
  return out;
}

/**
 * The Open Questions a glossary holds under "## Open questions": a list item for each, which runs
 * on until the next item, a heading or a paragraph of its own. Under it, "_Asked of_" names the
 * context whose Domain Owner can answer, and each "_Option_" is an answer put forward. Anything
 * else in the section is prose, so nothing written there can be an error.
 */
export function openQuestions(sections: Section[], file: string, context: string): RawOpenQuestion[] {
  const out: RawOpenQuestion[] = [];
  for (const section of sections) {
    if (key(section.title) !== key(OPEN_QUESTIONS_SECTION)) continue;
    let question: (RawOpenQuestion & { text: string; options: string[] }) | null = null;
    let inFence = false;
    let afterBlank = false;
    for (const { text, line } of section.lines) {
      const trimmed = text.trim();
      if (trimmed.startsWith("```")) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      if (!trimmed) {
        afterBlank = true;
        continue;
      }
      const item = /^[-*+]\s+(.*)$/.exec(trimmed);
      const indented = /^\s/.test(text);
      // The bullet of a "_Key_: value" item may already have been taken off.
      const keyed = /^_([^_]+)_\s*:\s*(.*)$/.exec(item ? item[1] : trimmed);
      const said = question && keyed ? key(keyed[1]) : "";
      if (question && keyed && said === "asked of") question.askedOf = keyed[2].trim();
      else if (question && keyed && said === "option") question.options.push(keyed[2]);
      else if (item && !indented) {
        question = { context, text: item[1], options: [], source: { file, line } };
        out.push(question);
      } else if (/^#{1,6}\s/.test(trimmed) || (afterBlank && !indented)) question = null;
      else if (question) question.text += ` ${item ? item[1] : trimmed}`;
      afterBlank = false;
    }
  }
  return out;
}

/** Flag what a "## Relationships" section says that no relation line says. */
function checkProse(
  sections: Section[],
  file: string,
  context: string,
  model: ReadModel,
  diagnostics: Finding[],
): void {
  const own = model.terms.filter((t) => t.context === context);
  const termName = (text: string): string | null => {
    for (const form of singulars(text)) {
      const found = own.find((t) => key(t.name) === key(form)) ?? model.terms.find((t) => key(t.name) === key(form));
      if (found) return found.name;
    }
    return null;
  };
  const points = (from: string, to: string): boolean =>
    model.terms.some(
      (t) => key(t.name) === key(from) && t.relations.some((r) => key(r.written?.name ?? "") === key(to)),
    );
  const joined = (a: string, b: string): boolean => points(a, b) || points(b, a);
  const sentences = proseRelationships(sections, termName);
  let covered = 0;
  for (const s of sentences) {
    const missing = s.pairs.filter((p) => !joined(p.subject, p.object));
    if (!missing.length) {
      covered += 1;
      continue;
    }
    for (const p of missing) {
      diagnostics.push({
        severity: "warning",
        code: "prose-relationship",
        message: `"${s.sentence}" joins ${p.subject} and ${p.object}, but only in prose: no term relationship says so. Under **${p.subject}**, perhaps: ${p.suggestion}`,
        file,
        line: s.line,
      });
    }
  }
  const first = sections.find((s) => /^relationships?$/i.test(s.title));
  if (covered && sentences.length && first) {
    diagnostics.push({
      severity: "info",
      code: "prose-relationship",
      message: `${covered} of the ${sentences.length} sentences under "## ${first.title}" repeat what term relationships already state. They can be deleted: "clarity sentences" prints them from the relations.`,
      file,
      line: first.line,
    });
  }
}

/**
 * The directories and files a map's "## Left out" section names: glossaries that sit below the map
 * and are deliberately not part of the model, such as fixtures and archives.
 * Each is a list item that starts with a path in backticks; what follows the path says why.
 */
function leftOut(text: string, diagnostics: Finding[]): string[] {
  const paths: string[] = [];
  let inSection = false;
  text.split(/\r?\n/).forEach((raw, i) => {
    const heading = /^#{2,6}\s+(.*)$/.exec(raw.trim());
    if (heading) {
      inSection = key(heading[1]) === "left out";
      return;
    }
    if (!inSection || !/^[-*+]\s/.test(raw.trim())) return;
    const path = /^[-*+]\s+`([^`]+)`/.exec(raw.trim());
    if (path) paths.push(posix.normalize(path[1]).replace(/\/+$/, ""));
    else
      diagnostics.push({
        severity: "error",
        code: "syntax",
        message: `An item under "## Left out" starts with a path in backticks, as in "- \`archive/\` — why it is left out".`,
        file: MAP_FILE,
        line: i + 1,
      });
  });
  return paths;
}

/** The key in the map's front matter that names the Checks to run, separated by commas. */
export const CHECKS_KEY = "checks";

/**
 * The Checks a map's front matter asks for: `checks: avoided-words`. Any other key that begins
 * with the name of a Check and a hyphen is an option of that Check: `avoided-words-skip: Path`.
 */
function checksAsked(entries: Map<string, { value: string; line: number }>): CheckAsked[] {
  const asked = entries.get(CHECKS_KEY);
  if (!asked) return [];
  const names = [
    ...new Set(
      asked.value
        .split(",")
        .map((name) => key(name))
        .filter(Boolean),
    ),
  ];
  return names.map((check) => {
    const options: Record<string, string> = {};
    for (const [name, { value }] of entries) {
      if (name.startsWith(`${check}-`)) options[name.slice(check.length + 1)] = value;
    }
    return { check, options, source: { file: MAP_FILE, line: asked.line } };
  });
}

/** A key of format version 1, in the map's front matter, that named the patterns a model allowed. */
const ALLOW_PATTERNS_KEY = "allow-patterns";

/** The directories below the top that have a map of their own, and so hold another model. */
function nestedModels(paths: string[]): string[] {
  return paths.filter((p) => p !== MAP_FILE && p.endsWith(`/${MAP_FILE}`)).map((p) => p.slice(0, -MAP_FILE.length - 1));
}

/**
 * The text of a glossary with its front matter set aside. A glossary may have front matter for
 * other tools to read; the format version is not stated there, and is reported when it is.
 */
function glossaryText(raw: string, file: string, diagnostics: Finding[]): string {
  const front = readFrontMatter(raw, file);
  diagnostics.push(...front.diagnostics);
  const version = front.entries.get(FORMAT_VERSION_KEY);
  if (version) {
    diagnostics.push({
      severity: "warning",
      code: "format-version-misplaced",
      message: `The format version is stated once for the whole model, in the front matter of ${MAP_FILE}. Here it is not read: take the line out.`,
      file,
      line: version.line,
    });
  }
  return front.body;
}

/** Read the model kept below a directory on disk. */
export async function load(dir: string): Promise<Loaded> {
  return read(filesOnDisk(dir));
}

/** Read the model kept in any set of files: a directory on disk, or the files of one commit. */
export async function read(source: ModelFiles): Promise<Loaded> {
  return readModel(source, false);
}

/** The Writer supplies each part of a shared Glossary as a standalone text. */
export async function readParts(source: ModelFiles): Promise<Loaded> {
  return readModel(source, true);
}

async function readModel(source: ModelFiles, parts: boolean): Promise<Loaded> {
  const diagnostics: Finding[] = [];
  const model: ReadModel = {
    name: undefined,
    summary: "",
    contexts: [],
    externalSystems: [],
    contextRelationships: [],
    terms: [],
  };
  const glossaries = findGlossaries(source.paths());
  const mapText = source.read(MAP_FILE);
  let listed: ListedContext[];
  let systems: ListedContext[] = [];
  let excluded: string[] = [];
  let formatVersion = FORMAT_VERSIONS[0];
  let checks: CheckAsked[] = [];

  if (mapText !== null) {
    const front = readFrontMatter(mapText, MAP_FILE);
    checks = checksAsked(front.entries);
    const text = front.body;
    // A version this Clarity does not know is reported below, and the files are read as the newest.
    const readAs = (version?: string): string | undefined =>
      version === undefined ? undefined : FORMAT_VERSIONS.includes(version) ? version : FORMAT_VERSIONS[0];
    let map = parseGlossaryMap(text, MAP_FILE, readAs(front.entries.get(FORMAT_VERSION_KEY)?.value));
    if (!front.entries.has(FORMAT_VERSION_KEY) && map.versionInBody)
      map = parseGlossaryMap(text, MAP_FILE, readAs(map.versionInBody.value));
    diagnostics.push(...front.diagnostics, ...map.diagnostics);
    if (map.versionInBody) {
      diagnostics.push({
        severity: "warning",
        code: "format-version-misplaced",
        message: `The format version is written in the front matter: three lines at the very top of the map, above its title. Write "---", then "${FORMAT_VERSION_KEY}: ${map.versionInBody.value}", then "---", and take this line out.`,
        file: MAP_FILE,
        line: map.versionInBody.line,
      });
    }
    const stated = front.entries.get(FORMAT_VERSION_KEY) ?? map.versionInBody;
    formatVersion = stated && FORMAT_VERSIONS.includes(stated.value) ? stated.value : FORMAT_VERSIONS[0];
    unknownMapSections(text, MAP_FILE, diagnostics, formatVersion);
    excluded = leftOut(text, diagnostics);
    if (stated && !FORMAT_VERSIONS.includes(stated.value)) {
      diagnostics.push({
        severity: "error",
        code: "unknown-format-version",
        message: `The map says format version "${stated.value}". This Clarity reads ${FORMAT_VERSIONS.length === 1 ? `version ${FORMAT_VERSIONS[0]}` : `versions ${FORMAT_VERSIONS.join(", ")}`}, and reads the files as the newest of those.`,
        file: MAP_FILE,
        line: stated.line,
      });
    }
    formatVersion = map.version;
    if (formatVersion !== FORMAT_VERSIONS[0]) {
      diagnostics.push({
        severity: "warning",
        code: "old-format-version",
        message: `The model is written in format version ${formatVersion}. Version ${FORMAT_VERSIONS[0]} writes a relationship from the context that needs to the one that is needed, with no pattern, and has each glossary declare the terms it takes from other contexts. "clarity upgrade" rewrites the files.`,
        file: MAP_FILE,
        ...(stated ? { line: stated.line } : {}),
      });
    } else if (front.entries.has(ALLOW_PATTERNS_KEY)) {
      diagnostics.push({
        severity: "warning",
        code: "pattern-written",
        message: `"${ALLOW_PATTERNS_KEY}" is not read: a relationship has no pattern. Take the line out.`,
        file: MAP_FILE,
        line: front.entries.get(ALLOW_PATTERNS_KEY)!.line,
      });
    }
    model.name = map.name ?? undefined;
    model.summary = map.summary;
    model.externalSystems = map.externalSystems.map(({ path: _path, ...system }) => ({ ...system, groups: [] }));
    model.contextRelationships = map.contextRelationships;
    // Version 1 has no "To review": its contexts are reported there, and read as any other.
    listed = map.contexts.map(({ underReview, ...c }) => ({
      ...c,
      ...(underReview && formatVersion !== "1" ? { underReview } : {}),
      path: posix.normalize(parts ? c.path : c.path.replace(/#.*$/, "")),
      ...(c.path.includes("#") ? { fragment: c.path.slice(c.path.indexOf("#") + 1) } : {}),
    }));
    systems = map.externalSystems.flatMap((s) =>
      s.path === undefined ? [] : [{ ...s, role: null, path: posix.normalize(s.path.replace(/#.*$/, "")) }],
    );
  } else {
    // No map: every glossary found is a context, named by its H1. Enough to read old files with.
    diagnostics.push({
      severity: "error",
      code: "map-missing",
      message: `There is no ${MAP_FILE}. Each GLOSSARY.md found is read as a context of its own, with no Context Map between them.`,
      file: MAP_FILE,
    });
    listed = glossaries.map((path) => ({
      id: path.includes("/") ? path.split("/").slice(-2)[0] : "glossary",
      name: null,
      path,
      role: null,
      summary: "",
    }));
  }

  const layouts = new Map<string, ReturnType<typeof splitGlossary>>();
  const seenIds = new Map<string, ListedContext>();
  const files: { entry: ListedContext; text: string | null }[] = [];
  for (const entry of listed) {
    const line = entry.source?.line;
    const first = seenIds.get(entry.id);
    if (first) {
      // With no map the id comes from the directory's name, so two directories of one name collide.
      if (first.source?.line)
        diagnostics.push({
          severity: "error",
          code: "duplicate-context",
          message: `The map lists the context \`${entry.id}\` twice (also on line ${first.source.line}).`,
          file: MAP_FILE,
          line,
        });
      else
        diagnostics.push({
          severity: "error",
          code: "duplicate-context",
          message: `${first.path} and ${entry.path} would both be the context \`${entry.id}\`, so only the first is read. A ${MAP_FILE} gives each its own id.`,
          file: entry.path,
        });
      continue;
    }
    seenIds.set(entry.id, entry);
    const raw = source.read(entry.path);
    let text: string | null = null;
    if (entry.fragment !== undefined && !entry.parent)
      diagnostics.push({
        severity: "error",
        code: "syntax",
        file: MAP_FILE,
        line,
        message: "Indent a link to a nested heading under its parent Bounded Context.",
      });
    if (raw !== null) {
      if (!parts && !layouts.has(entry.path)) layouts.set(entry.path, splitGlossary(raw, entry.path, diagnostics));
      const layout = layouts.get(entry.path);
      if (parts) text = glossaryText(raw, entry.path, diagnostics);
      else if (entry.fragment !== undefined) {
        const child = layout?.children.get(entry.fragment);
        if (!child)
          diagnostics.push({
            severity: "error",
            code: "syntax",
            file: MAP_FILE,
            line,
            message: `No heading for #${entry.fragment} under ## Nested contexts in ${entry.path}.`,
          });
        else text = "\n".repeat(child.offset) + child.text;
      } else
        text = glossaryText(
          layout ? layout.before + "\n".repeat(layout.end - layout.start) + layout.after : raw,
          entry.path,
          diagnostics,
        );
    } else
      diagnostics.push({
        severity: "error",
        code: "glossary-missing",
        message: `The map lists ${entry.name} at ${entry.path}, and there is no such file.`,
        file: MAP_FILE,
        line,
      });
    files.push({ entry, text });
    const title = text === null ? null : (/^#\s+(.*)$/m.exec(text)?.[1].trim() ?? null);
    model.contexts.push({
      id: entry.id,
      ...(entry.fragment !== undefined ? { inline: true } : {}),
      ...(entry.parent ? { parent: entry.parent } : {}),
      name: entry.name ?? title ?? entry.id,
      role: entry.role,
      summary: entry.summary,
      groups: [],
      ...(entry.underReview ? { underReview: true } : {}),
      ...(entry.source ? { source: entry.source } : {}),
    });
  }
  for (const [path, layout] of layouts) {
    if (!layout && !listed.some((c) => c.path === path && c.fragment !== undefined)) continue;
    const entries = listed.filter((c) => c.path === path);
    if (entries.filter((c) => c.fragment === undefined).length !== 1)
      diagnostics.push({
        severity: "error",
        code: "syntax",
        file: MAP_FILE,
        line: entries[0].source?.line,
        message: `List ${path} once without a fragment for the Bounded Context that owns the file.`,
      });
    for (const [anchor, child] of layout?.children ?? []) {
      const links = entries.filter((c) => c.fragment === anchor);
      if (!links.length)
        diagnostics.push({
          severity: "warning",
          code: "glossary-unlisted",
          file: path,
          line: child.line,
          message: `List ${path}#${anchor} under its parent in ${MAP_FILE} to include its Terms.`,
        });
      if (links.length > 1)
        diagnostics.push({
          severity: "error",
          code: "syntax",
          file: MAP_FILE,
          line: links[1].source?.line,
          message: `List ${path}#${anchor} only once.`,
        });
    }
  }
  // Only another enclosing Glossary can contradict the map. Sibling
  // directories are a normal reason to state a parent explicitly.
  const byDirectory = new Map(
    files.filter((f) => f.entry.fragment === undefined).map(({ entry }) => [posix.dirname(entry.path), entry]),
  );
  const byId = new Map(model.contexts.map((c) => [c.id, c]));
  for (const { entry } of files) {
    if (entry.fragment !== undefined) continue;
    let directory = posix.dirname(entry.path);
    while (directory !== "." && posix.dirname(directory) !== directory) {
      directory = posix.dirname(directory);
      const parent = byDirectory.get(directory);
      if (!parent) continue;
      if (!entry.parent) {
        // A folder can enclose a context that the map puts above it.
        // Reject the inferred link that closes the loop, keeping the explicit ones.
        let ancestor = byId.get(parent.id);
        while (ancestor?.parent && ancestor.id !== entry.id) ancestor = byId.get(ancestor.parent);
        if (ancestor?.id === entry.id)
          diagnostics.push({
            severity: "error",
            code: "context-cycle",
            message: `Inferring "${parent.name}" as the parent of "${entry.name}" would make a Bounded Context contain itself. Check the map indentation and Glossary paths.`,
            file: MAP_FILE,
            line: entry.source?.line,
            context: entry.id,
          });
        else byId.get(entry.id)!.parent = parent.id;
      } else if (entry.parent !== parent.id)
        diagnostics.push({
          severity: "warning",
          code: "context-parent-mismatch",
          message: `The Glossary Map places "${entry.name}" under "${seenIds.get(entry.parent)?.name ?? entry.parent}", but ${entry.path} is inside "${parent.name}". Clarity uses the map. Check the indentation and Glossary paths.`,
          file: MAP_FILE,
          line: entry.source?.line,
          context: entry.id,
        });
      break;
    }
  }
  // An external system that has terms keeps them in a glossary of its own, which the map names.
  const systemIds = new Set<string>();
  for (const entry of systems) {
    if (seenIds.has(entry.id)) {
      diagnostics.push({
        severity: "error",
        code: "duplicate-context",
        message: `The map lists \`${entry.id}\` twice (also on line ${seenIds.get(entry.id)?.source?.line}).`,
        file: MAP_FILE,
        line: entry.source?.line,
      });
      continue;
    }
    seenIds.set(entry.id, entry);
    systemIds.add(entry.id);
    const raw = source.read(entry.path);
    if (raw === null)
      diagnostics.push({
        severity: "error",
        code: "glossary-missing",
        message: `The map lists ${entry.name} at ${entry.path}, and there is no such file.`,
        file: MAP_FILE,
        line: entry.source?.line,
      });
    files.push({ entry, text: raw === null ? null : glossaryText(raw, entry.path, diagnostics) });
  }
  for (const path of glossaries) {
    if (excluded.some((out) => path === out || path.startsWith(`${out}/`))) continue;
    if (!listed.some((entry) => entry.path === path) && !systems.some((entry) => entry.path === path)) {
      diagnostics.push({
        severity: "warning",
        code: "glossary-unlisted",
        message: `${path} is not listed in ${MAP_FILE}, so its terms are not part of the model. Add a line for it under "## Contexts".`,
        file: path,
        line: 1,
      });
    }
  }

  const homes = [...model.contexts, ...model.externalSystems];
  const contextId = (name: string): string | null =>
    homes.find((c) => key(c.name ?? "") === key(name) || key(c.id ?? "") === key(name))?.id ?? null;
  const contextNames = homes.map((c) => c.name ?? "");
  const sectionsToCheck: {
    sections: Section[];
    file: string;
    context: string;
  }[] = [];
  const outside: RawOutsideTerm[] = [];
  const questions: RawOpenQuestion[] = [];
  for (const { entry, text } of files) {
    if (text === null) continue;
    const context = systemIds.has(entry.id)
      ? model.externalSystems.find((s) => s.id === entry.id)
      : model.contexts.find((c) => c.id === entry.id);
    if (!context) continue;
    const glossary = readGlossary(text, entry.path, {
      contextId,
      contextNames,
      ownContext: entry.id,
    });
    diagnostics.push(...glossary.diagnostics);
    if (entry.name !== null && glossary.title === null) {
      diagnostics.push({
        severity: "warning",
        code: "title-mismatch",
        message: `${entry.path} has no "# " heading. The map calls it "${entry.name}", so it should begin "# ${entry.name}".`,
        file: entry.path,
        line: 1,
      });
    } else if (entry.name !== null && glossary.title !== entry.name) {
      const child = entry.fragment && layouts.get(entry.path)?.children.get(entry.fragment);
      const titleLine = child ? child.line : text.split(/\r?\n/).findIndex((l) => /^#\s/.test(l)) + 1;
      diagnostics.push({
        severity: "warning",
        code: "title-mismatch",
        message: `The heading is "${child ? "###" : "#"} ${glossary.title}" but the map calls it "${entry.name}". The map's name is the one used; make the two agree.`,
        file: entry.path,
        line: titleLine,
      });
    }
    if (
      glossary.summary &&
      entry.summary &&
      glossary.summary.replace(/\s+/g, " ") !== entry.summary.replace(/\s+/g, " ")
    ) {
      diagnostics.push({
        severity: "warning",
        code: "summary-mismatch",
        message: `The map describes ${context.name} in other words than the paragraph that opens ${entry.path}. The glossary's paragraph is the one used; leave the map's line without a description.`,
        file: MAP_FILE,
        line: entry.source?.line,
      });
    }
    if (glossary.summary) context.summary = glossary.summary;
    context.groups = glossary.groups;
    const described = Object.entries(glossary.groupDescriptions);
    if (formatVersion === "1")
      // Version 1 has no descriptions of groups: the text is reported as it always was.
      for (const [, { line }] of described)
        diagnostics.push({
          severity: "warning",
          code: "syntax",
          message: `Text under ## Language that belongs to no term. A group may open with a description from version ${SINCE_VERSION_2} of the Glossary Format: write "${FORMAT_VERSION_KEY}: ${SINCE_VERSION_2}" in the map's front matter.`,
          file: entry.path,
          line,
        });
    else if (described.length)
      context.groupDescriptions = Object.fromEntries(
        described.map(([group, { text: description }]) => [group, description]),
      );
    for (const term of glossary.terms) {
      if (term.status === UNREVIEWED && formatVersion === "1")
        diagnostics.push({
          severity: "error",
          code: "invalid-value",
          message: `"${term.name}" has status "${UNREVIEWED}", which is read from version ${SINCE_VERSION_2} of the Glossary Format, and the map states version 1. Write "${FORMAT_VERSION_KEY}: ${SINCE_VERSION_2}" in the map's front matter.`,
          file: entry.path,
          line: term.source?.line,
        });
      model.terms.push({ ...term, context: entry.id });
    }
    outside.push(...outsideTermsDeclared(glossary.sections, entry.path, entry.id, diagnostics));
    questions.push(...openQuestions(glossary.sections, entry.path, entry.id));
    sectionsToCheck.push({
      sections: glossary.sections,
      file: entry.path,
      context: entry.id,
    });
  }
  // Terms are handed over in the order of their files' paths, whatever order the map lists the
  // contexts in, so that a finding about a name two contexts share lands on the same one each time.
  const pathOf = new Map(files.map(({ entry }) => [entry.id, entry.path]));
  model.terms = model.terms
    .map((term, i) => ({ term, i }))
    .toSorted((a, b) => (pathOf.get(a.term.context) ?? "").localeCompare(pathOf.get(b.term.context) ?? "") || a.i - b.i)
    .map(({ term }) => term);
  for (const { sections, file, context } of sectionsToCheck) checkProse(sections, file, context, model, diagnostics);
  // Format versions 1 and 2 declared no Outside Terms, and with no map there is nothing to declare them against.
  if (mapText !== null && !writesPatterns(formatVersion)) model.outsideTerms = outside;
  model.openQuestions = questions;

  return {
    ...finish(model, diagnostics),
    formatVersion,
    files: [
      ...(mapText !== null ? [MAP_FILE] : []),
      ...new Set(files.filter((f) => f.text !== null).map((f) => f.entry.path)),
    ],
    // A context's code is whatever lies in the directory its glossary sits in, and below it. An
    // external system has no code here, and so no scope.
    scopes: files
      .filter((f) => f.text !== null && f.entry.fragment === undefined && !systemIds.has(f.entry.id))
      .map(({ entry }) => ({
        context: entry.id,
        dir: entry.path.includes("/") ? posix.dirname(entry.path) : "",
      })),
    checks,
    leftOut: [...excluded, ...nestedModels(source.paths())],
  };
}

/**
 * Read one GLOSSARY.md on its own, as a model of a single context with no map.
 * This is how an existing glossary is tried out before anything is changed.
 */
export async function loadFile(path: string): Promise<LoadedFile> {
  const file = basename(path);
  const front = readFrontMatter(readFileSync(resolve(path), "utf8"), file);
  const text = front.body;
  const title = /^#\s+(.*)$/m.exec(text)?.[1].trim() ?? basename(dirname(resolve(path)));
  const id =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "glossary";
  const glossary = readGlossary(text, file, {
    contextId: (name) => (key(name) === key(title) || key(name) === id ? id : null),
    contextNames: [title],
    ownContext: id,
  });
  const model: ReadModel = {
    name: title,
    summary: glossary.summary,
    contexts: [
      {
        id,
        name: title,
        role: null,
        summary: glossary.summary,
        groups: glossary.groups,
        ...(Object.keys(glossary.groupDescriptions).length
          ? {
              groupDescriptions: Object.fromEntries(
                Object.entries(glossary.groupDescriptions).map(([group, { text: description }]) => [
                  group,
                  description,
                ]),
              ),
            }
          : {}),
      },
    ],
    externalSystems: [],
    contextRelationships: [],
    terms: glossary.terms.map((t) => ({ ...t, context: id })),
  };
  const diagnostics = [...front.diagnostics, ...glossary.diagnostics];
  checkProse(glossary.sections, file, id, model, diagnostics);
  return { ...finish(model, diagnostics), sections: glossary.sections, text };
}

/** "order-taking" -> "Order Taking". */
function titled(text: string): string {
  return text
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * The files that start a model: a Glossary Map, and a first Glossary when there is none to list.
 * A Glossary that is already there is listed in the map and left as it is, which is how a
 * repository with glossaries and no map gets one. The Writer changes files that are there and makes no
 * new ones, so the text comes from a template. Null when there is already a map.
 */
export function startModel(files: ModelFiles, options: StartOptions): NewFile[] | null {
  const { contextDir } = options;
  const name = titled(options.name) || "Domain";
  const paths = files.paths();
  if (paths.includes(MAP_FILE)) return null;
  const found = findGlossaries(paths);
  const out: NewFile[] = [];
  const contexts: { name: string; path: string }[] = found.map((path) => {
    const body = readFrontMatter(files.read(path) ?? "", path).body;
    const title = /^#\s+(.*)$/m.exec(body)?.[1].trim();
    return {
      name: title || titled(path.split("/").at(-2) ?? name) || name,
      path,
    };
  });

  // A first glossary, when there is none or a directory was named for one.
  const dir = posix.normalize(contextDir ?? ".").replace(/^(\.\/)+|\/+$/g, "");
  const first = dir === "." || dir === "" ? GLOSSARY_FILE : `${dir}/${GLOSSARY_FILE}`;
  if ((!found.length || contextDir !== undefined) && !found.includes(first) && files.read(first) === null) {
    const context = first === GLOSSARY_FILE ? name : titled(first.split("/").at(-2) ?? "") || name;
    contexts.push({ name: context, path: first });
    out.push({
      path: first,
      text: [
        `# ${context}`,
        "",
        "Say in one paragraph what this context is about.",
        "",
        "## Language",
        "",
        "### First terms",
        "",
        "**Example Term**: A word that the people who work in this domain say, and what they mean by it, in a sentence or two. Put a term of your own in its place.",
        "- _Avoid_: Sample term",
        "- _Status_: proposed",
        "- _has_: one or more **Example Part**",
        "",
        '**Example Part**: A second term, here to show how one term is related to another. The last line under **Example Term** reads back as "An Example Term has one or more Example Parts".',
        "- _Status_: proposed",
        "",
      ].join("\n"),
    });
  }

  const ids = new Set<string>();
  const lines = contexts.map((context) => {
    const base = slug(context.name) || "context";
    let id = base;
    for (let n = 2; ids.has(id); n += 1) id = `${base}-${n}`;
    ids.add(id);
    return `- [${context.name}](${context.path}) \`${id}\``;
  });
  out.unshift({
    path: MAP_FILE,
    text: [
      "---",
      `${FORMAT_VERSION_KEY}: ${FORMAT_VERSIONS[0]}`,
      "---",
      "",
      `# ${name}`,
      "",
      "Say in one paragraph what this domain is.",
      "",
      "## Contexts",
      "",
      ...lines,
      "",
    ].join("\n"),
  });
  return out;
}

/** The Translator for the Glossary Format. */
export const translator: Translator = {
  format: FORMAT,
  load,
  read,
  holdsModel,
  modelRoots,
  writer: { rename, upgrade, declareOutsideTerms },
  versions: FORMAT_VERSIONS,
  start: (dir, options) => startModel(filesOnDisk(dir), options),
};
