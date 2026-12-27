// The first Check: code uses no Avoided Word and no Deprecated Term in its names.
//
// This Check Adapter knows no programming language. It sets comments and strings aside as well as
// it can without one, takes every name that is left, splits it into words (`routePlan`,
// `route_plan`, `RoutePlan` and `ROUTE_PLAN` are all "route plan") and looks for the words the
// model says not to use. A file is held only to the words of the context whose Context Scope it
// lies in, so a word that one context avoids is never reported in the code of another.

import type { Finding, Model, Term } from "@clarity/model";
import { codeFiles } from "./checks.ts";
import type { CheckAdapter, CheckInput } from "./checks.ts";

export const AVOIDED_WORDS = "avoided-words";

/** The files read when the model does not say which: common languages whose comments and strings are told apart below. */
export const DEFAULT_EXTENSIONS: readonly string[] = [
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "rb",
  "go",
  "rs",
  "java",
  "kt",
  "cs",
  "swift",
  "php",
];

const HASH_COMMENTS = new Set(["py", "rb", "php", "sh"]);
const NO_SLASH_COMMENTS = new Set(["py", "rb", "sh"]);
const TRIPLE_QUOTES = new Set(["py"]);
// In Rust a single quote also opens a lifetime, which never closes.
const NO_SINGLE_QUOTES = new Set(["rs"]);

// Words a language keeps for itself. A name that is one of these was not chosen by anyone.
const KEYWORDS = new Set(
  (
    "abstract and any as async await bool boolean break case catch char class const continue def default defer " +
    "delete do double dyn elif else end enum export extends false final finally float fn for from func function " +
    "go if impl implements import in int interface is let long match mod module namespace new nil none not null " +
    "number object of or override package pass private protected pub public return self static string struct " +
    "super switch then this throw throws trait true try type typeof undefined unless use val var void when where " +
    "while with yield"
  ).split(" "),
);

/** The text with every comment and string blanked out, and every line still on its own line. */
export function codeOnly(text: string, extension: string): string {
  const out: string[] = [];
  const hash = HASH_COMMENTS.has(extension);
  const slash = !NO_SLASH_COMMENTS.has(extension);
  const triple = TRIPLE_QUOTES.has(extension);
  const single = !NO_SINGLE_QUOTES.has(extension);
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k++) out.push(text[k] === "\n" ? "\n" : " ");
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    if ((slash && two === "//") || (hash && c === "#")) {
      const end = text.indexOf("\n", i);
      const to = end < 0 ? text.length : end;
      blank(i, to);
      i = to;
    } else if (slash && two === "/*") {
      const end = text.indexOf("*/", i + 2);
      const to = end < 0 ? text.length : end + 2;
      blank(i, to);
      i = to;
    } else if (triple && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      const end = text.indexOf(text.slice(i, i + 3), i + 3);
      const to = end < 0 ? text.length : end + 3;
      blank(i, to);
      i = to;
    } else if (c === '"' || c === "`" || (c === "'" && single)) {
      // A string runs to its closing quote. Only one in backticks may run over a line.
      const overLines = c === "`";
      let to = i + 1;
      for (; to < text.length; to++) {
        const at = text[to];
        if (at === c || (at === "\n" && !overLines)) break;
        if (at === "\\") to += 1;
      }
      to = Math.min(text.length, text[to] === c ? to + 1 : to);
      blank(i, to);
      i = to;
    } else {
      out.push(c);
      i += 1;
    }
  }
  return out.join("");
}

/** The words of a name: "routePlan", "route_plan", "ROUTE_PLAN" and "route-plan" are all ["route", "plan"]. */
export function wordsOf(name: string): string[] {
  return name
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/(\p{L})(\p{N})/gu, "$1 $2")
    .replace(/(\p{N})(\p{L})/gu, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
}

/** A word or phrase with nothing but its letters and digits, so that however a name joins its words it reads the same. */
export const joined = (text: string): string => wordsOf(text).join("");

/** What a run of words may stand for when it is a plural. */
export function singulars(text: string): string[] {
  const forms = [text];
  if (text.endsWith("ies")) forms.push(`${text.slice(0, -3)}y`);
  if (text.endsWith("es")) forms.push(text.slice(0, -2));
  if (text.endsWith("s")) forms.push(text.slice(0, -1));
  return forms;
}

/** A word that code in one context must not use in a name, and why. */
interface Unwanted {
  /** The word as the model writes it. */
  word: string;
  /** The term that avoids it, or the Deprecated term itself. */
  term: Term;
  deprecated: boolean;
}

/** What one context asks of the names in its code. */
interface Language {
  name: string;
  unwanted: Map<string, Unwanted>;
  /** The names of its terms. A name that uses a term is not blamed for a shorter word inside it. */
  terms: Set<string>;
}

function languages(model: Model, skip: Set<string>): Map<string, Language> {
  const byContext = new Map<string, Language>(
    model.contexts.map((c) => [c.id, { name: c.name, unwanted: new Map(), terms: new Set() }]),
  );
  for (const term of model.terms) {
    if (term.status !== "deprecated") byContext.get(term.context)?.terms.add(joined(term.name));
  }
  for (const term of model.terms) {
    const language = byContext.get(term.context);
    if (!language) continue;
    const add = (word: string, deprecated: boolean): void => {
      const k = joined(word);
      if (!k || skip.has(k) || language.terms.has(k) || language.unwanted.has(k)) return;
      language.unwanted.set(k, { word, term, deprecated });
    };
    if (term.status === "deprecated") add(term.name, true);
    else for (const word of term.avoid) add(word, false);
  }
  return byContext;
}

/** The unwanted words a name uses, leaving out any that lie inside the name of a term. */
function unwantedIn(name: string, language: Language): Unwanted[] {
  const words = wordsOf(name);
  const spans: { from: number; to: number; hit: Unwanted | null }[] = [];
  for (let from = 0; from < words.length; from++) {
    let together = "";
    for (let to = from; to < words.length; to++) {
      together += words[to];
      for (const form of singulars(together)) {
        if (language.terms.has(form)) spans.push({ from, to, hit: null });
        const hit = language.unwanted.get(form);
        if (hit) spans.push({ from, to, hit });
      }
    }
  }
  const found = new Set<Unwanted>();
  for (const span of spans) {
    if (!span.hit) continue;
    const insideTerm = spans.some((other) => !other.hit && other.from <= span.from && other.to >= span.to);
    if (!insideTerm) found.add(span.hit);
  }
  return [...found];
}

const NAME = /[\p{L}_$][\p{L}\p{N}_$]*/gu;
const list = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

function run(input: CheckInput): Finding[] {
  const { model, options } = input;
  const extensions = list(options.extensions);
  const byContext = languages(model, new Set(list(options.skip).map(joined)));
  const findings: Finding[] = [];
  const say = (name: string, hit: Unwanted, language: Language): string => {
    if (!hit.deprecated)
      return `"${name}" uses "${hit.word}", which ${language.name} says to avoid. The term is "${hit.term.name}".`;
    const replacement = model.terms.find((t) => t.id === hit.term.replacedBy);
    return `"${name}" uses "${hit.word}", which is deprecated in ${language.name}.${replacement ? ` The term to use instead is "${replacement.name}".` : ""}`;
  };
  const report = (hit: Unwanted, message: string, file: string, line?: number): void => {
    findings.push({
      severity: "warning",
      code: hit.deprecated ? "deprecated-term-in-code" : "avoided-word-in-code",
      message,
      file,
      ...(line ? { line } : {}),
      term: hit.term.id,
    });
  };

  for (const { path, context, text } of codeFiles(input, extensions.length ? extensions : DEFAULT_EXTENSIONS)) {
    const language = byContext.get(context);
    if (!language?.unwanted.size) continue;
    const fileName = path.slice(path.lastIndexOf("/") + 1);
    const extension = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase();

    // The file's own name is a name too.
    const stem = fileName.replace(/\..*$/, "");
    for (const hit of unwantedIn(stem, language)) report(hit, `The file name ${say(fileName, hit, language)}`, path);

    // Each name is reported once for the file, where it first appears, with how often it is used.
    const uses = new Map<string, { line: number; times: number }>();
    codeOnly(text, extension)
      .split("\n")
      .forEach((code, i) => {
        for (const [name] of code.matchAll(NAME)) {
          if (KEYWORDS.has(name)) continue;
          const use = uses.get(name);
          if (use) use.times += 1;
          else uses.set(name, { line: i + 1, times: 1 });
        }
      });
    for (const [name, { line, times }] of uses) {
      for (const hit of unwantedIn(name, language)) {
        report(
          hit,
          `${say(name, hit, language)}${times > 1 ? ` It is used ${times} times in this file.` : ""}`,
          path,
          line,
        );
      }
    }
  }
  return findings;
}

/** The Check Adapter for the first Check, for any language whose names are plain words joined together. */
export const avoidedWords: CheckAdapter = {
  check: AVOIDED_WORDS,
  summary: "Code uses no Avoided Word and no Deprecated Term in its names.",
  run,
};
