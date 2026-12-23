// The Writer for the Glossary Format: the part of the Translator that writes to the files.
//
// It does not print a file from the model. It reads the files as the Parser does, finds the lines
// that state what is to change from the Source Locations the Parser recorded, and rewrites those
// lines only. Every other line, with its line ending, comes back as it was, so a file that nothing
// was asked of is the same byte for byte.

import { normalise } from "@clarity/model";
import type { Model, ModelFiles, Rename, Term, Written, WrittenLine } from "@clarity/model";
import {
  FORMAT_VERSIONS,
  MAP_FILE,
  OUTSIDE_TERMS_SECTION,
  parseRelationValue,
  readParts,
  singulars,
} from "./glossary-format.ts";
import { sharedGlossaries } from "./shared-glossary.ts";
import { FORMAT_VERSION_KEY, upgradeRelationshipLine } from "./glossary-md.ts";

const key = (text: string): string => text.trim().toLowerCase();

/** One line of a file, with the line ending it was written with. */
interface Line {
  text: string;
  /** "\n", "\r\n", or "" for a last line that has none. */
  eol: string;
  /** True when the line is to be taken out. */
  removed?: true;
  /** Lines to be put in directly after this one. */
  added?: string[];
}

/** A file as its lines, which can be changed one at a time and put back together. */
export interface FileLines {
  lines: Line[];
  /** The file's text, with whatever was changed. */
  text: () => string;
}

/** Take a file apart into its lines, keeping each line's ending. */
export function fileLines(text: string): FileLines {
  const lines: Line[] = [];
  const pattern = /(.*?)(\r?\n|$)/gs;
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    lines.push({ text: m[1], eol: m[2] });
    if (m[2] === "") break;
  }
  // The line ending a new line is given: the one the file uses, or "\n" for a file of one line.
  const usual = lines.find((l) => l.eol)?.eol ?? "\n";
  return {
    lines,
    text: () => {
      let out = "";
      lines.forEach((line, i) => {
        const more = line.added?.length ?? 0;
        // A last line with no ending is given one when a line is put in after it.
        if (!line.removed) out += line.text + (line.eol || (more ? usual : ""));
        (line.added ?? []).forEach((added, j) => {
          const last = i === lines.length - 1 && j === more - 1;
          out += added + (last ? line.eol : usual);
        });
      });
      return out;
    },
  };
}

const BULLET = /^\s{0,3}[-*+]\s+(?=_[^_]+_\s*:)/;
const ANNOTATION = /^(\s*(?:[-*+]\s+)?_([^_]+)_\s*:)(.*)$/;
const TERM_NAME = /^(\s*\*\*)(.+?)(\*\*\s*:)(.*)$/;
const BOLD = /\*\*([^*]+)\*\*/g;

/** A `_Key_: value` line: what comes before the value, the key in lower case, and the value. */
function annotation(text: string): { before: string; key: string; value: string } | null {
  if (!/^\s*_/.test(text.replace(BULLET, ""))) return null;
  const m = ANNOTATION.exec(text);
  return m ? { before: m[1], key: key(m[2]), value: m[3] } : null;
}

/** The old name in a new form, keeping a plural or possessive ending as it was written, or null. */
function reword(text: string, from: string, to: string): string | null {
  const possessive = /[’']s$/i.exec(text)?.[0] ?? "";
  const t = possessive ? text.slice(0, -possessive.length) : text;
  if (key(t) === key(from)) return to + possessive;
  if (/ies$/i.test(t) && key(t.replace(/ies$/i, "y")) === key(from))
    return (/y$/i.test(to) ? `${to.slice(0, -1)}ies` : `${to}s`) + possessive;
  if (/es$/i.test(t) && key(t.slice(0, -2)) === key(from)) return to + t.slice(-2) + possessive;
  if (/s$/i.test(t) && key(t.slice(0, -1)) === key(from)) return to + t.slice(-1) + possessive;
  return null;
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Give a term a new name in every file of the model that uses it. Nothing is written to disk. */
export async function rename(files: ModelFiles, edit: Rename): Promise<Written> {
  const shared = sharedGlossaries(files);
  return shared.written(await renameParts(shared.source, edit));
}

export async function renameParts(files: ModelFiles, { term: id, to: wanted }: Rename): Promise<Written> {
  const refuse = (refused: string): Written => ({ files: {}, changed: [], leftAlone: [], refused });
  const to = wanted.trim().replace(/\s+/g, " ");
  const translated = await readParts(files);
  const { model } = normalise(translated.model);
  const term = model.terms.find((t) => t.id === id);
  if (!term?.source?.line) return refuse(`There is no term "${id}".`);
  const from = term.name;
  const contextName = (context: string): string => model.contexts.find((c) => c.id === context)?.name ?? context;
  const home = contextName(term.context);

  if (!to || /[*\r\n]/.test(to)) return refuse(`"${wanted}" cannot be the name of a term.`);
  if (to === from) return refuse(`"${from}" is already called that.`);
  const recased = key(to) === key(from);
  const neighbours = model.terms.filter((t) => t.context === term.context && t !== term);
  if (neighbours.some((t) => key(t.name) === key(to))) return refuse(`"${to}" is already a term in ${home}.`);
  const avoiding = neighbours.find((t) => t.avoid.some((word) => key(word) === key(to)));
  if (avoiding) {
    return refuse(
      `"${to}" is an Avoided Word of "${avoiding.name}" in ${home}, so it cannot name another term there. Take it off that list first, if it no longer applies.`,
    );
  }
  const formerly = neighbours.find((t) =>
    t.renamedFrom.some((f) => f.context === term.context && key(f.name) === key(to)),
  );
  if (formerly) {
    return refuse(
      `"${formerly.name}" in ${home} says it was renamed from "${to}", so "${to}" cannot name another term there.`,
    );
  }

  const opened = new Map<string, FileLines>();
  const open = (path: string): FileLines | null => {
    const had = opened.get(path);
    if (had) return had;
    const text = files.read(path);
    if (text === null) return null;
    const file = fileLines(text);
    opened.set(path, file);
    return file;
  };
  const changed: WrittenLine[] = [];
  const leftAlone: WrittenLine[] = [];
  /** The line that lists the term's Former Names, where the old name now belongs. */
  let formerNamesAt = "";
  const note = (file: string, line: number, what: string): void => {
    if (!changed.some((c) => c.file === file && c.line === line)) changed.push({ file, line, what });
  };

  // Whether a word in bold, in a definition of `owner`, stands for the term being renamed. A
  // definition's own term is looked for first, as the model does; for any other, the model has
  // already said what each mention points at.
  const names = new Map<string, Set<string>>();
  for (const t of model.terms) names.set(t.context, (names.get(t.context) ?? new Set()).add(key(t.name)));
  const meant = (owner: Term, text: string): boolean => {
    if (owner !== term) return owner.mentions.some((m) => key(m.text) === key(text) && m.target === id);
    for (const form of singulars(text)) {
      if (names.get(owner.context)?.has(key(form))) return key(form) === key(from);
      if ([...names.values()].some((set) => set.has(key(form)))) return false;
    }
    return false;
  };
  const mentions = (owner: Term, text: string): string =>
    text.replace(BOLD, (whole, inner: string) => {
      const word = inner.trim();
      const next = meant(owner, word) ? reword(word, from, to) : null;
      return next ? `**${inner.replace(word, next)}**` : whole;
    });
  /** The term a relation line points at, renamed, when it is the one written there. */
  const target = (value: string): string =>
    value.replace(BOLD, (whole, inner: string) => (key(inner) === key(from) ? `**${to}**` : whole));

  const byFile = new Map<string, Term[]>();
  for (const t of model.terms) {
    if (t.source?.line) byFile.set(t.source.file, [...(byFile.get(t.source.file) ?? []), t]);
  }
  /** The lines of each glossary that belong to a term, so that what is left alone can skip bold words there. */
  const inTerms = new Set<string>();

  for (const [path, terms] of byFile) {
    const file = open(path);
    if (!file) continue;
    const { lines } = file;
    let inFence = false;
    const fenced = lines.map((l) => {
      if (l.text.trim().startsWith("```")) inFence = !inFence;
      return inFence;
    });
    const headings = lines.flatMap((l, i) => (/^#{1,6}\s/.test(l.text.trim()) ? [i + 1] : []));
    terms.sort((a, b) => (a.source?.line ?? 0) - (b.source?.line ?? 0));

    terms.forEach((owner, n) => {
      const start = owner.source?.line ?? 0;
      const end = Math.min(
        terms[n + 1]?.source?.line ?? Infinity,
        headings.find((l) => l > start) ?? Infinity,
        lines.length + 1,
      );
      const pointsHere = new Set(
        owner.relations.filter((r) => r.target === id && r.source?.file === path).map((r) => r.source?.line),
      );
      let said = false; // whether a line of the definition was changed
      let lastOfDefinition = start;
      let before = 0; // the last line of Avoid, Status or Replaced by, which a Renamed from line follows
      let firstAnnotation = 0;
      let formerNames = 0;

      for (let line = start; line < end; line++) {
        const at = lines[line - 1];
        inTerms.add(`${path}:${line}`);
        if (fenced[line - 1]) continue;
        const a = line > start ? annotation(at.text) : null;
        if (!a) {
          // A line of the definition. The first one opens with the term's own name.
          const opening = line === start ? TERM_NAME.exec(at.text) : null;
          const rest = opening ? opening[4] : at.text;
          const reworded = mentions(owner, rest);
          if (reworded !== rest) said = true;
          const text = opening ? `${opening[1]}${owner === term ? to : opening[2]}${opening[3]}${reworded}` : reworded;
          if (text !== at.text) {
            const named = owner === term && opening;
            note(path, line, named ? `the name of "${to}"` : `the definition of "${owner === term ? to : owner.name}"`);
            at.text = text;
          }
          if (!firstAnnotation && at.text.trim() && line === lastOfDefinition + (line === start ? 0 : 1))
            lastOfDefinition = line;
          continue;
        }
        firstAnnotation ||= line;
        if (a.key === "avoid" || a.key === "status" || a.key === "replaced by") before = line;
        if (a.key === "renamed from") formerNames = line;

        if (owner === term && a.key === "avoid") {
          // The new name is no longer a word to avoid for this term: it is the term.
          const words = a.value.split(",").map((w) => w.trim());
          const kept = words.filter((w) => key(w.replace(/^\*\*|\*\*$/g, "")) !== key(to));
          if (kept.length !== words.length) {
            if (kept.filter(Boolean).length) at.text = `${a.before} ${kept.join(", ")}`;
            else at.removed = true;
            note(path, line, `the Avoided Words of "${to}", which no longer list its name`);
          }
          continue;
        }
        if (a.key === "avoid" || a.key === "status" || a.key === "kind" || a.key === "renamed from") continue;

        // A relation, or the replacement of a deprecated term.
        const value = parseRelationValue(a.value);
        const written =
          !value.problem &&
          key(value.name) === key(from) &&
          (value.context
            ? [key(term.context), key(home)].includes(key(value.context))
            : owner.context === term.context);
        const points =
          a.key === "replaced by" ? owner.replacedBy === id && !value.problem : pointsHere.has(line) || written;
        if (!points) continue;
        const next = a.before + target(a.value);
        if (next === at.text) continue;
        at.text = next;
        note(
          path,
          line,
          a.key === "replaced by"
            ? `the replacement of "${owner.name}"`
            : `a term relationship of "${owner === term ? to : owner.name}"`,
        );
      }

      if (owner !== term) {
        if (!said && owner.mentions.some((m) => m.target === id))
          leftAlone.push({
            file: path,
            line: start,
            what: `the definition of "${owner.name}" mentions "${from}" in a way that could not be rewritten`,
          });
        return;
      }

      // The Former Name, so that History reads a rename and not one term removed and another added.
      if (recased) return;
      if (formerNames) {
        const at = lines[formerNames - 1];
        const a = annotation(at.text);
        const listed = (a?.value ?? "").split(",").map((w) => w.trim());
        // A term that takes back a name it once had no longer says it was renamed from it.
        const kept = listed.filter((w) => w && key(w.replace(/\*/g, "")) !== key(to));
        if (!kept.some((w) => key(w.replace(/\*/g, "")) === key(from))) kept.push(from);
        at.text = `${a?.before ?? ""} ${kept.join(", ")}`;
        formerNamesAt = `${path}:${formerNames}`;
        note(path, formerNames, `the Former Names of "${to}"`);
      } else {
        // Where the reference lists it: after Avoid, Status and Replaced by, and before the rest.
        const after = before || lastOfDefinition;
        const pattern = lines.slice(start, end - 1).find((l) => annotation(l.text));
        const bullet = pattern ? (/^\s*(?:[-*+]\s+)?/.exec(pattern.text)?.[0] ?? "- ") : "- ";
        const at = lines[after - 1];
        at.added = [...(at.added ?? []), `${bullet}_Renamed from_: ${from}`];
        changed.push({ file: path, line: after, what: `a Former Name added under "${to}": ${from}` });
      }
    });
  }

  // Where another context declares the term as one of its Outside Terms.
  for (const entry of model.outsideTerms) {
    if (entry.target !== id || !entry.source?.line) continue;
    const file = open(entry.source.file);
    const at = file?.lines[entry.source.line - 1];
    if (!at) continue;
    const next = at.text.replace(BOLD, (whole, inner: string) => (key(inner) === key(from) ? `**${to}**` : whole));
    inTerms.add(`${entry.source.file}:${entry.source.line}`);
    if (next === at.text) continue;
    at.text = next;
    note(entry.source.file, entry.source.line, `an Outside Term of ${contextName(entry.context)}`);
  }

  // Where an Open Question mentions it. A question runs on until the next item, or a heading.
  for (const question of model.openQuestions) {
    if (!question.source?.line) continue;
    const { file: path, line: first } = question.source;
    const lines = open(path)?.lines ?? [];
    for (let line = first; line <= lines.length; line++) {
      const at = lines[line - 1];
      if (line > first && /^(?:#{1,6}|[-*+])\s/.test(at.text)) break;
      if (line > first && /^\S/.test(at.text) && !lines[line - 2].text.trim()) break;
      inTerms.add(`${path}:${line}`);
      const next = at.text.replace(BOLD, (whole, inner: string) => {
        const word = inner.trim();
        const meantHere = question.mentions.some((m) => m.target === id && key(m.text) === key(word));
        const said = meantHere ? reword(word, from, to) : null;
        return said ? `**${inner.replace(word, said)}**` : whole;
      });
      if (next === at.text) continue;
      at.text = next;
      note(path, line, `an Open Question of ${contextName(question.context)}`);
    }
  }

  // What still says the old name in plain words: prose, summaries, the map, lists of Avoided Words.
  // Bold words inside a term are left out, since each of those was either renamed or means another term.
  // Plain words are never rewritten: the same word may be ordinary English there.
  const still = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(from)}(?:e?s)?(?![\\p{L}\\p{N}])`, "u");
  for (const path of translated.files) {
    const file = open(path);
    if (!file) continue;
    file.lines.forEach((line, i) => {
      const where = `${path}:${i + 1}`;
      if (where === formerNamesAt || line.removed) return;
      const text = inTerms.has(where) ? line.text.replace(BOLD, "") : line.text;
      if (still.test(text)) leftAlone.push({ file: path, line: i + 1, what: line.text.trim() });
    });
  }

  const out: Record<string, string> = {};
  for (const [path, file] of opened) {
    const text = file.text();
    if (text !== files.read(path)) out[path] = text;
  }
  const inOrder = (a: WrittenLine, b: WrittenLine): number => a.file.localeCompare(b.file) || a.line - b.line;
  return { files: out, changed: changed.toSorted(inOrder), leftAlone: leftAlone.toSorted(inOrder) };
}

/** The terms of other contexts that each context's own terms and Open Questions relate to or mention, by the context that uses them. */
export function outsideUses(model: Model): Map<string, Set<string>> {
  const byId = new Map(model.terms.map((t) => [t.id, t]));
  const uses = new Map<string, Set<string>>();
  for (const user of [...model.terms, ...model.openQuestions]) {
    const ids = uses.get(user.context) ?? new Set<string>();
    uses.set(user.context, ids);
    const add = (id: string | null): void => {
      if (id && byId.get(id)?.context !== user.context) ids.add(id);
    };
    if ("relations" in user) for (const relation of user.relations) add(relation.target);
    for (const mention of user.mentions) {
      add(mention.target);
      // A name that only one other context defines is the one that was meant.
      if (!mention.target && mention.undeclared?.length === 1) add(mention.undeclared[0]);
    }
  }
  return uses;
}

/** The lines of a glossary's section of Outside Terms: a heading for each context they come from, in the map's order. */
function outsideSection(model: Model, ids: Set<string>, notes: Map<string, string>): string[] {
  const homes = [...model.contexts, ...model.externalSystems];
  const lines: string[] = [];
  for (const home of homes) {
    const terms = model.terms.filter((t) => t.context === home.id && ids.has(t.id));
    if (!terms.length) continue;
    if (!lines.length) lines.push(`## ${OUTSIDE_TERMS_SECTION}`);
    lines.push("", `### ${home.name}`, "");
    for (const term of terms) lines.push(`- **${term.name}**${notes.has(term.id) ? `: ${notes.get(term.id)}` : ""}`);
  }
  return lines;
}

/**
 * A glossary's text with its section of Outside Terms set to the lines given. The section stays
 * where it is; a glossary that has none is given one at its end. With no lines, the section goes.
 */
function withOutsideSection(text: string, section: string[]): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  let inFence = false;
  let start = -1;
  let end = lines.length;
  lines.forEach((line, i) => {
    if (line.trim().startsWith("```")) inFence = !inFence;
    if (inFence) return;
    const heading = /^##\s+(.*)$/.exec(line.trim());
    if (!heading) return;
    if (start < 0 && key(heading[1]) === key(OUTSIDE_TERMS_SECTION)) start = i;
    else if (start >= 0 && end === lines.length) end = i;
  });
  const trimmed = (part: string[]): string[] => {
    const out = [...part];
    while (out.length && !out.at(-1)!.trim()) out.pop();
    return out;
  };
  const before = trimmed(start < 0 ? lines : lines.slice(0, start));
  const after = start < 0 ? [] : lines.slice(end);
  if (start >= 0 && trimmed(lines.slice(start, end)).join("\n") === section.join("\n")) return text;
  if (start < 0 && !section.length) return text;
  const out = [...before, ...(section.length ? ["", ...section] : []), ...(after.length ? ["", ...after] : [""])];
  return out.join(eol);
}

/** The path of the glossary that holds each context's terms. A context with no terms has none here. */
function glossaryPaths(model: Model): Map<string, string> {
  const paths = new Map<string, string>();
  for (const term of model.terms)
    if (term.source?.file && !paths.has(term.context)) paths.set(term.context, term.source.file);
  return paths;
}

/** Write into each glossary the Outside Terms its context uses, keeping what it says of each. */
function declareIn(files: ModelFiles, model: Model, out: Record<string, string>, changed: WrittenLine[]): void {
  const uses = outsideUses(model);
  for (const [context, path] of glossaryPaths(model)) {
    const text = out[path] ?? files.read(path);
    if (text === null) continue;
    const notes = new Map(
      model.outsideTerms
        .filter((o) => o.context === context && o.target && o.note)
        .map((o) => [o.target!, o.note!] as const),
    );
    const ids = uses.get(context) ?? new Set<string>();
    const next = withOutsideSection(text, outsideSection(model, ids, notes));
    if (next === text) continue;
    out[path] = next;
    const had = new Set(model.outsideTerms.filter((o) => o.context === context && o.target).map((o) => o.target!));
    const name = (id: string): string => model.terms.find((t) => t.id === id)?.name ?? id;
    const added = [...ids].filter((id) => !had.has(id)).map(name);
    const removed = model.outsideTerms.filter((o) => o.context === context && !(o.target && ids.has(o.target)));
    const line = text.split(/\r?\n/).findIndex((l) => key(l.replace(/^##\s+/, "")) === key(OUTSIDE_TERMS_SECTION)) + 1;
    if (added.length)
      changed.push({
        file: path,
        line: line || text.split(/\r?\n/).length,
        what: `${added.length === 1 ? "an Outside Term" : `${added.length} Outside Terms`} declared: ${added.join(", ")}`,
      });
    for (const entry of removed)
      changed.push({
        file: path,
        line: entry.source?.line ?? line,
        what: `an Outside Term no longer declared: ${entry.name}`,
      });
    if (!added.length && !removed.length)
      changed.push({ file: path, line: line || 1, what: "the Outside Terms, set in order" });
  }
}

/**
 * Write into each glossary the Outside Terms its context uses: those it relates to or mentions and
 * has not declared are added, and those it declares and no longer uses are taken out. Nothing is
 * written to disk.
 */
export async function declareOutsideTerms(files: ModelFiles): Promise<Written> {
  const shared = sharedGlossaries(files);
  return shared.written(await declareParts(shared.source));
}

async function declareParts(files: ModelFiles): Promise<Written> {
  const translated = await readParts(files);
  if (translated.formatVersion !== FORMAT_VERSIONS[0]) {
    return {
      files: {},
      changed: [],
      leftAlone: [],
      refused: `The model is written in format version ${translated.formatVersion}, which declares no Outside Terms. "clarity upgrade" rewrites it as version ${FORMAT_VERSIONS[0]}, and declares them.`,
    };
  }
  const { model } = normalise(translated.model);
  const out: Record<string, string> = {};
  const changed: WrittenLine[] = [];
  declareIn(files, model, out, changed);
  const inOrder = (a: WrittenLine, b: WrittenLine): number => a.file.localeCompare(b.file) || a.line - b.line;
  return { files: out, changed: changed.toSorted(inOrder), leftAlone: [] };
}

/**
 * Rewrite a model written in format version 1 as the newest version. The map states the new
 * version and writes each relationship from the end that needs to the end that is needed, with no
 * pattern. Each glossary declares the Outside Terms its context uses. Nothing is written to disk.
 */
export async function upgrade(files: ModelFiles): Promise<Written> {
  const shared = sharedGlossaries(files);
  return shared.written(await upgradeParts(shared.source));
}

async function upgradeParts(files: ModelFiles): Promise<Written> {
  const refuse = (refused: string): Written => ({ files: {}, changed: [], leftAlone: [], refused });
  const mapText = files.read(MAP_FILE);
  if (mapText === null) return refuse(`There is no ${MAP_FILE} to upgrade.`);
  const translated = await readParts(files);
  const newest = FORMAT_VERSIONS[0];
  if (translated.formatVersion === newest) return refuse(`The model is already written in format version ${newest}.`);
  const { model } = normalise(translated.model);
  const out: Record<string, string> = {};
  const changed: WrittenLine[] = [];
  const leftAlone: WrittenLine[] = [];

  const eol = mapText.includes("\r\n") ? "\r\n" : "\n";
  const lines = mapText.replace(/^\uFEFF/, "").split(/\r?\n/);
  const next: string[] = [];
  const hasFront = lines[0]?.trim() === "---";
  const close = hasFront ? lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l)) : -1;
  let stated = false;
  let section = "";
  lines.forEach((text, i) => {
    const line = i + 1;
    if (hasFront && i > 0 && i < close) {
      const entry = /^([A-Za-z0-9_-]+)\s*:/.exec(text);
      if (entry?.[1].toLowerCase() === FORMAT_VERSION_KEY) {
        stated = true;
        next.push(`${FORMAT_VERSION_KEY}: ${newest}`);
        changed.push({ file: MAP_FILE, line, what: `the format version, now ${newest}` });
        return;
      }
      if (entry?.[1].toLowerCase() === "allow-patterns") {
        changed.push({ file: MAP_FILE, line, what: "the patterns the model allowed, which are no longer written" });
        return;
      }
    }
    if (hasFront && i === close && !stated) {
      next.push(`${FORMAT_VERSION_KEY}: ${newest}`);
      changed.push({ file: MAP_FILE, line, what: `the format version, now ${newest}` });
    }
    const heading = /^#{2,6}\s+(.*)$/.exec(text.trim());
    if (heading) section = key(heading[1]);
    if (!heading && !section && /^(?:[-*+]\s+)?_Format version_\s*:/i.test(text.trim())) {
      changed.push({ file: MAP_FILE, line, what: "the format version, now stated in the front matter" });
      return;
    }
    if (section === "relationships") {
      const rewritten = upgradeRelationshipLine(text);
      if (rewritten) {
        next.push(...rewritten);
        changed.push({
          file: MAP_FILE,
          line,
          what: rewritten.length
            ? "a relationship, now written from the end that needs to the end that is needed"
            : "two contexts said to go separate ways, which is no longer written",
        });
        return;
      }
    }
    next.push(text);
  });
  if (!hasFront) next.unshift("---", `${FORMAT_VERSION_KEY}: ${newest}`, "---", "");
  out[MAP_FILE] = next.join(eol);

  declareIn(files, model, out, changed);
  const inOrder = (a: WrittenLine, b: WrittenLine): number => a.file.localeCompare(b.file) || a.line - b.line;
  return { files: out, changed: changed.toSorted(inOrder), leftAlone };
}
