// A prototype, used by nothing in Clarity. It reads questions that are still open about a model
// from three ways of writing them, into one shape, and hands each back as a Note.
//
//   section   a list under "## Open questions" in a glossary, as clarity-review writes it today
//   beside    a "_Question_" line under the term, or under the relationship, it is about
//   record    a QUESTIONS.md beside the map, with a heading for each question

import { MAP_FILE, filesOnDisk, translator } from "@clarity/authoring";
import { check } from "@clarity/checking";
import { homeName } from "@clarity/model";
import type { Finding, Model, ModelFiles, Relation, Source, Term, Translated, Translator } from "@clarity/model";

export const FORMS = ["section", "beside", "record"] as const;
export type Form = (typeof FORMS)[number];
export const RECORD_FILE = "QUESTIONS.md";

/** What a question is about: a term, or how one term is related to another. */
export interface Subject {
  term: string;
  /** The other end, where the question is about a relationship. */
  other?: string;
  /** The relationship as the model states it. Left out when it states none, which may be the question. */
  relation?: Relation;
}

export interface OpenQuestion {
  text: string;
  about: Subject[];
  /** The other terms the question names in bold. */
  touches: string[];
  /** The id of the context whose Domain Owner can answer it. */
  askedOf: string;
  options: string[];
  /** Only a record keeps a question once it has been answered. */
  answer?: string;
  source: Source;
}

export interface QuestionsRead {
  questions: OpenQuestion[];
  findings: Finding[];
}

/** A question as it was written, before its names are looked up. */
interface Written {
  /** The context the names are read in, or null where each has to say its own. */
  home: string | null;
  about: string;
  text: string;
  askedOf?: string;
  options: string[];
  answer?: string;
  /** Set where the place a question is written says what it is about. */
  subject?: Subject;
  source: Source;
}

const ITEM = /^(\s*)[-*+]\s+(.*)$/;
const KEYED = /^_([^_]+)_\s*:\s*(.*)$/;
const NAME = String.raw`\*\*[^*]+\*\*(?:\s+\([^)]+\))?`;
const SUBJECT = `${NAME}(?:\\s*(?:->|→)\\s*${NAME})?`;
const SUBJECTS = new RegExp(`^(${SUBJECT}(?:\\s*,\\s*${SUBJECT})*)\\s*:\\s*(.*)$`);
const ONE_NAME = /\*\*([^*]+)\*\*(?:\s+\(([^)]+)\))?/g;
const lower = (text: string): string => text.trim().toLowerCase();
const glossariesOf = (files: ModelFiles): string[] =>
  files.paths().filter((p) => p.split("/").at(-1) === "GLOSSARY.md");

/** Takes a line written under a question into it. */
function add(question: Written, line: string): void {
  const text = line.trim();
  const keyed = KEYED.exec(text.replace(/^[-*+]\s+/, ""));
  const key = keyed ? lower(keyed[1]) : "";
  if (key === "asked of") question.askedOf = keyed![2];
  else if (key === "option") question.options.push(keyed![2]);
  else if (key === "answer") question.answer = keyed![2];
  else if (key === "about") question.about = keyed![2];
  else if (text) question.text = `${question.text} ${text}`.trim();
}

function readSection(files: ModelFiles, model: Model): Written[] {
  const out: Written[] = [];
  for (const file of glossariesOf(files)) {
    const home = model.contexts.find(
      (c) => !c.inline && model.terms.some((t) => t.context === c.id && t.source?.file === file),
    );
    let inside = false;
    let current: Written | null = null;
    (files.read(file) ?? "").split(/\r?\n/).forEach((raw, i) => {
      if (/^#{1,2}\s/.test(raw)) {
        inside = /^##\s+open questions\s*$/i.test(raw);
        current = null;
      } else if (inside) {
        const item = ITEM.exec(raw);
        if (item && !item[1]) {
          const read = SUBJECTS.exec(item[2]);
          current = {
            home: home?.id ?? null,
            about: read?.[1] ?? "",
            text: read?.[2] ?? item[2],
            options: [],
            source: { file, line: i + 1 },
          };
          out.push(current);
        } else if (current) add(current, raw);
      }
    });
  }
  return out;
}

/** The lines of one file that hold questions, each with the line of the term or relationship above it. */
function besideLines(text: string): { line: number; under: number; first: boolean; text: string }[] {
  const out: { line: number; under: number; first: boolean; text: string }[] = [];
  let under = 0;
  let depth = -1;
  text.split(/\r?\n/).forEach((raw, i) => {
    const item = ITEM.exec(raw);
    const question = item && /^_Question_\s*:\s*(.*)$/i.exec(item[2]);
    if (question) {
      depth = item[1].length;
      out.push({ line: i + 1, under, first: true, text: question[1] });
    } else if (depth >= 0 && raw.trim() && /^\s*/.exec(raw)![0].length > depth) {
      out.push({ line: i + 1, under, first: false, text: raw });
    } else {
      depth = -1;
      if (raw.startsWith("**") || item) under = i + 1;
    }
  });
  return out;
}

function readBeside(files: ModelFiles, model: Model): Written[] {
  const out: Written[] = [];
  for (const file of glossariesOf(files)) {
    const terms = model.terms
      .filter((t) => t.source?.file === file)
      .toSorted((a, b) => (a.source?.line ?? 0) - (b.source?.line ?? 0));
    for (const { line, under, first, text } of besideLines(files.read(file) ?? "")) {
      if (!first) {
        add(out.at(-1)!, text);
        continue;
      }
      const term = terms.findLast((t) => (t.source?.line ?? 0) < line);
      const relation = term?.relations.find((r) => r.source?.line === under);
      const indented = /^\s/.test((files.read(file) ?? "").split(/\r?\n/)[line - 1]);
      out.push({
        home: term?.context ?? null,
        about: "",
        text,
        options: [],
        ...(term
          ? {
              subject: { term: term.id, ...(indented && relation?.target ? { other: relation.target, relation } : {}) },
            }
          : {}),
        source: { file, line },
      });
    }
  }
  return out;
}

function readRecord(files: ModelFiles): Written[] {
  const out: Written[] = [];
  (files.read(RECORD_FILE) ?? "").split(/\r?\n/).forEach((raw, i) => {
    const heading = /^##\s+(.*)$/.exec(raw);
    if (heading)
      out.push({ home: null, about: "", text: heading[1], options: [], source: { file: RECORD_FILE, line: i + 1 } });
    else if (out.length) add(out.at(-1)!, raw);
  });
  return out;
}

/** A term by name: the context's own, then the Outside Terms it declares, then the context in brackets. */
function lookUp(model: Model, home: string | null, name: string, inContext?: string): Term | undefined {
  const forms = [name, name.replace(/s$/i, "")].map(lower);
  const named = (context: string): Term | undefined =>
    model.terms.find((t) => t.context === context && forms.includes(lower(t.name)));
  if (inContext) {
    const at = contextCalled(model, inContext);
    return at ? named(at) : undefined;
  }
  if (!home) return undefined;
  const outside = model.outsideTerms.find((o) => o.context === home && forms.includes(lower(o.name)))?.target;
  return named(home) ?? model.terms.find((t) => t.id === outside);
}

const contextCalled = (model: Model, text: string): string | undefined =>
  [...model.contexts, ...model.externalSystems].find((c) => [lower(c.id), lower(c.name)].includes(lower(text)))?.id;

/** Reads the questions of a model written in one of the three forms. */
export function readQuestions(form: Form, files: ModelFiles, model: Model): QuestionsRead {
  const written = { section: readSection, beside: readBeside, record: readRecord }[form](files, model);
  const questions: OpenQuestion[] = [];
  const findings: Finding[] = [];
  for (const w of written) {
    const warn = (message: string): void => {
      findings.push({ severity: "warning", code: "dangling-question", message, ...w.source });
    };
    const about: Subject[] = w.subject ? [w.subject] : [];
    for (const [subject] of w.about.matchAll(new RegExp(SUBJECT, "g"))) {
      const ends = [...subject.matchAll(ONE_NAME)].map(([, name, context]) => ({
        name,
        term: lookUp(model, w.home, name, context),
      }));
      const missing = ends.find((e) => !e.term);
      if (missing) {
        warn(
          `A question is about "${missing.name}", which is not a term here. Settle it, or name the term it is about.`,
        );
        continue;
      }
      const [from, to] = ends.map((e) => e.term!);
      const relation = to && from.relations.find((r) => r.target === to.id);
      about.push({ term: from.id, ...(to ? { other: to.id } : {}), ...(relation ? { relation } : {}) });
    }
    if (!about.length && !w.about) warn(`"${w.text}" names no term it is about.`);
    const ends = new Set(about.flatMap((s) => (s.other ? [s.term, s.other] : [s.term])));
    const touches = [...w.text.matchAll(ONE_NAME)].flatMap(
      ([, name, context]) => lookUp(model, w.home, name, context)?.id ?? [],
    );
    const asked = w.askedOf === undefined ? undefined : contextCalled(model, w.askedOf);
    if (w.askedOf !== undefined && !asked) warn(`A question is asked of "${w.askedOf}", which is not a context.`);
    questions.push({
      text: w.text,
      about,
      touches: [...new Set(touches)].filter((id) => !ends.has(id)),
      askedOf: asked ?? w.home ?? model.terms.find((t) => t.id === about[0]?.term)?.context ?? "",
      options: w.options,
      ...(w.answer ? { answer: w.answer } : {}),
      source: w.source,
    });
  }
  return { questions, findings };
}

const nameOf = (model: Model, id: string): string => model.terms.find((t) => t.id === id)?.name ?? id;

/** "Leg is sailed on Voyage", or "Leg -> Voyage (no relationship stated)". */
export function subjectText(model: Model, s: Subject): string {
  if (!s.other) return nameOf(model, s.term);
  const [from, to] = [nameOf(model, s.term), nameOf(model, s.other)];
  if (!s.relation) return `${from} -> ${to} (no relationship stated)`;
  return `${from} ${s.relation.label ?? s.relation.type} ${to}`;
}

export const isOpen = (q: OpenQuestion): boolean => q.answer === undefined;

/** Whether a question should be shown with a term: it is about it, or is about its relationship, or names it. */
export const concerns = (q: OpenQuestion, id: string): boolean =>
  q.about.some((s) => s.term === id || s.other === id) || q.touches.includes(id);

/** Each open question as a Note, on the first term it is about. */
export function notes(model: Model, questions: OpenQuestion[]): Finding[] {
  return questions.filter(isOpen).map((q) => ({
    severity: "info",
    code: "open-question",
    message: `${q.about.map((s) => subjectText(model, s)).join(", ") || "The model"}: ${q.text} (For a Domain Owner of ${homeName(model, q.askedOf)}.)`,
    ...q.source,
    ...(q.about[0] ? { term: q.about[0].term } : {}),
    context: q.askedOf,
  }));
}

/** The files as today's Translator can read them: "beside" lines are emptied, so every line keeps its number. */
function withoutQuestions(form: Form, files: ModelFiles): ModelFiles {
  if (form !== "beside") return files;
  return {
    paths: () => files.paths(),
    read: (path) => {
      const text = files.read(path);
      if (text === null || path === MAP_FILE) return text;
      const lines = text.split(/\r?\n/);
      for (const { line } of besideLines(text)) lines[line - 1] = "";
      return lines.join("\n");
    },
  };
}

/** The questions a model on disk holds. */
export async function questionsIn(form: Form, dir: string): Promise<QuestionsRead & { model: Model }> {
  const files = filesOnDisk(dir);
  const { model } = check(await translator.read(withoutQuestions(form, files)));
  return { model, ...readQuestions(form, files, model) };
}

/** Today's Translator, which also reads the questions and reports each as a Note. */
export function withQuestions(form: Form): Translator {
  const read = async (files: ModelFiles): Promise<Translated> => {
    const translated = await translator.read(withoutQuestions(form, files));
    const { model } = check(structuredClone(translated));
    const { questions, findings } = readQuestions(form, files, model);
    return { ...translated, diagnostics: [...translated.diagnostics, ...findings, ...notes(model, questions)] };
  };
  return { ...translator, read, load: (dir) => read(filesOnDisk(dir)) };
}
