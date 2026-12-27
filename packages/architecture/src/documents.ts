// The Documents and Decision Records of a repository: which there are, which Bounded Context each
// is about, and what one of them says. clarity.toml settles which files count (settings.ts).

import { readFileSync, realpathSync } from "node:fs";
import { basename, posix, resolve, sep } from "node:path";
import type { ContextScope, Model } from "@clarity/model";
import type { DecisionRecord, DocumentContent, DocumentSummary, DocumentSurvey, Inline, Target } from "./document.ts";
import { pick } from "./files.ts";
import { frontMatter, linksIn, parseMarkdown, titleOf, words } from "./markdown.ts";
import { MODULE_MAP_FILE } from "./module-map.ts";
import { readSettings, SETTINGS_FILE } from "./settings.ts";
import type { Settings } from "./settings.ts";

export interface SurveyInput {
  model: Model;
  dir: string;
  scopes: ContextScope[];
  leftOut: string[];
}

/** The files of the model itself, which the Site shows in its own way. */
const OWN_FILES = new Set(["GLOSSARY.md", "GLOSSARY-MAP.md"]);
const isMarkdown = (path: string): boolean => /\.(md|markdown)$/i.test(path);

/** Where an address written in the file at `path` leads. */
function targetFrom(path: string, href: string): Target {
  if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(href)) return { url: href };
  const [file, ...rest] = href.split("#");
  let [to, at] = [file, rest.join("#")];
  try {
    [to, at] = [decodeURIComponent(file), decodeURIComponent(at)];
  } catch {
    // Written with a bare "%", so it is meant as it stands.
  }
  if (!to) return { at };
  const joined = to.startsWith("/") ? to.slice(1) : posix.join(posix.dirname(path), to);
  return isMarkdown(joined) ? { document: joined, ...(at ? { at } : {}) } : { file: joined };
}

/** Puts links into text that mentions Decision Records, as in "ADR 0012". */
function mentionsOf(
  decisions: string[],
  { mentions }: Settings["decisions"],
  self: string,
): (text: string) => Inline[] {
  if (!mentions.length) return (text) => [text];
  const byNumber = new Map<string, string[]>();
  for (const path of decisions) {
    const number = /^\d+(?=\D)/.exec(basename(path))?.[0];
    if (number) byNumber.set(number, [...(byNumber.get(number) ?? []), path]);
  }
  const forms = mentions.map((form) =>
    form
      .split("{number}")
      .map((part) => part.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"))
      .join("(\\d+)"),
  );
  const any = new RegExp(`(?<![\\w-])(?:${forms.join("|")})(?![\\w])`, "g");
  return (text) => {
    const out: Inline[] = [];
    let from = 0;
    for (const found of text.matchAll(any)) {
      const number = found.slice(1).find(Boolean) ?? "";
      const paths = byNumber.get(number) ?? [];
      // Two with one number: nobody can tell which is meant.
      if (paths.length !== 1 || paths[0] === self) continue;
      if (found.index > from) out.push(text.slice(from, found.index));
      out.push({ type: "link", to: { document: paths[0] }, content: [found[0]] });
      from = found.index + found[0].length;
    }
    if (from < text.length) out.push(text.slice(from));
    return out;
  };
}

function contentOf(path: string, text: string, decisions: string[], settings: Settings): DocumentContent {
  const { values, body } = frontMatter(text);
  const blocks = parseMarkdown(body, {
    target: (href) => targetFrom(path, href),
    mentions: mentionsOf(decisions, settings.decisions, path),
  });
  const first = blocks.findIndex((b) => b.type === "heading" && b.depth === 1);
  const heading = blocks[first];
  const title = heading?.type === "heading" ? words(heading.content) : (values.title?.[0] ?? basename(path));
  return { path, title, blocks: blocks.filter((_, i) => i !== first) };
}

/** Find the Documents and Decision Records, and say which contexts each is about. */
export function surveyDocuments({ model, dir, scopes, leftOut }: SurveyInput): DocumentSurvey {
  const { settings, findings } = readSettings(dir);
  const read = (path: string): string => readFileSync(resolve(dir, path), "utf8");
  const ids = new Set(model.contexts.map((c) => c.id));
  for (const id of Object.keys(settings.contexts))
    if (!ids.has(id))
      findings.push({
        severity: "error",
        code: "unknown-setting",
        message: `In ${SETTINGS_FILE}, "documents.contexts.${id}" names no context of the model.`,
        file: SETTINGS_FILE,
      });

  /** The innermost scope a path lies in. */
  const scopeOf = (path: string): ContextScope | undefined =>
    scopes
      .filter((s) => s.dir === "" || path.startsWith(`${s.dir}/`))
      .toSorted((a, b) => b.dir.length - a.dir.length)[0];
  const decisionPaths = pick(dir, "", settings.decisions, leftOut).filter(isMarkdown);
  const isDecision = new Set(decisionPaths);

  const listed = (path: string): boolean =>
    isMarkdown(path) && !isDecision.has(path) && !OWN_FILES.has(basename(path)) && path !== MODULE_MAP_FILE;
  const about = new Map<string, Set<string>>();
  for (const scope of scopes) {
    const chosen = { ...settings.documents, ...settings.contexts[scope.context] };
    for (const path of pick(dir, scope.dir, chosen, leftOut)) {
      if (!listed(path)) continue;
      // What lies beside a glossary further in is about that context, not about the one around it.
      const inner = scopeOf(path);
      const further = inner && inner.dir !== scope.dir && (!scope.dir || inner.dir.startsWith(`${scope.dir}/`));
      if (!further) about.set(path, (about.get(path) ?? new Set()).add(scope.context));
    }
  }

  // One about the whole repository is about no context, unless it also lies beside a glossary.
  for (const path of pick(dir, "", { include: settings.documents.whole, exclude: settings.documents.exclude }, leftOut))
    if (listed(path) && !about.has(path)) about.set(path, new Set());

  const { linkBy } = settings.decisions;
  const linked = new Map<string, Set<string>>();
  const documents = [...about].map(([path, contexts]): DocumentSummary => {
    const { title, blocks } = contentOf(path, read(path), decisionPaths, settings);
    if (linkBy.includes("documents"))
      for (const to of linksIn(blocks))
        if ("document" in to && isDecision.has(to.document))
          for (const id of contexts) linked.set(to.document, (linked.get(to.document) ?? new Set()).add(id));
    return { path, title, contexts: [...contexts] };
  });

  const byName = new Map(model.contexts.flatMap((c) => [c.id, c.name].map((n) => [n.toLowerCase(), c.id] as const)));
  const decisions = decisionPaths.map((path): DecisionRecord => {
    const { values, body } = frontMatter(read(path));
    const contexts = new Set(linked.get(path));
    if (linkBy.includes("front-matter"))
      for (const name of values[settings.decisions.contexts] ?? []) {
        const id = byName.get(name.toLowerCase());
        if (id) contexts.add(id);
        else
          findings.push({
            severity: "warning",
            code: "unknown-decision-context",
            message: `The Decision Record says it is about "${name}", and the model has no such context.`,
            file: path,
          });
      }
    const scope = linkBy.includes("location") ? scopeOf(path) : undefined;
    if (scope) contexts.add(scope.context);
    return {
      path,
      title: titleOf(body) ?? values.title?.[0] ?? basename(path),
      contexts: model.contexts.filter((c) => contexts.has(c.id)).map((c) => c.id),
      status: values[settings.decisions.status]?.join(", ") ?? "",
      modules: values[settings.decisions.modules] ?? [],
    };
  });
  const loose = decisions.filter((d) => !d.contexts.length);
  if (loose.length)
    findings.push({
      severity: "info",
      code: "decision-without-context",
      message: `${loose.length === 1 ? "One Decision Record is" : `${loose.length} Decision Records are`} tied to no context, such as ${loose[0].path}.`,
    });
  const glossaries = Object.fromEntries(scopes.map((s) => [posix.join(s.dir, "GLOSSARY.md"), s.context]));
  return { documents, decisions, glossaries, findings };
}

/** Read one Markdown file of the repository, or give null when there is none at that path. */
export function readDocument(dir: string, path: string, leftOut: string[] = []): DocumentContent | null {
  const root = realpathSync(dir);
  let real: string;
  try {
    real = realpathSync(resolve(root, path));
  } catch {
    return null;
  }
  const inside = real.startsWith(root.endsWith(sep) ? root : root + sep);
  const hidden = path.split("/").some((part) => part.startsWith(".") || part === "node_modules");
  if (!inside || hidden || !isMarkdown(real)) return null;
  const { settings } = readSettings(dir);
  const text = readFileSync(real, "utf8");
  return contentOf(path, text, pick(dir, "", settings.decisions, leftOut).filter(isMarkdown), settings);
}
