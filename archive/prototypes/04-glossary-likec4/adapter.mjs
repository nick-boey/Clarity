// GLOSSARY.md for the words, LikeC4 for the structure.
//
//   <context>/GLOSSARY.md   name and summary of the context, groups, and per term: definition,
//                           avoid, status, replaced by
//   *.c4                    one element per context, external system and term (its kind), the
//                           relations between terms, the Context Map, and the views
//
// The `.c4` files are read with LikeC4's own language services (`LikeC4.fromWorkspace`), so what
// this adapter sees is exactly what `likec4 validate` and the LikeC4 site see. What it takes from
// them is cached by content hash, because loading the language services costs about half a second
// and a CLI is called many times between edits.
//
// The adapter then joins the two sources and reports every place where they disagree.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseGlossary } from "../../core/src/glossary-md.mjs";
import { KINDS, PATTERNS, ROLES, slug } from "../../core/src/model.mjs";

// The five relation types this prototype was built on. The core has since moved to open verbs.
const RELATION_TYPES = ["is-a", "has", "references", "state-of", "produces"];

/** Words LikeC4 1.61 will not accept as an element identifier. */
export const RESERVED = new Set(
  `and autoLayout border color description dynamic exclude extend false from global head icon import include
   instanceOf is it kind line link metadata multiple navigateTo not notation notes of opacity or order rank
   shape size specification style summary tag tail technology this title true variant view views where with`.split(/\s+/),
);

/**
 * The identifier of a term's element: the slug of its name ("Route Specification" -> `route-specification`,
 * "UN/LOCODE" -> `un-locode`), with a leading underscore where LikeC4 would not accept the slug
 * ("Order" -> `_order`, "3PL" -> `_3pl`).
 */
export function elementId(name) {
  const id = slug(name);
  return RESERVED.has(id) || /^[0-9]/.test(id) || id === "" ? `_${id}` : id;
}

const posix = (path) => path.split(sep).join("/");

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

// --- Reading the LikeC4 half ---------------------------------------------------------------

/**
 * LikeC4's parser can answer one misplaced word with a message thousands of lines long (every
 * token sequence it would have accepted). Keep the first line, and say what is usually wrong.
 */
function oneLine(message) {
  const [first, ...rest] = String(message).split("\n");
  const found = /found `([^`]*)`/.exec(message)?.[1];
  const hint = found && RESERVED.has(found) ? ` \`${found}\` is a LikeC4 keyword: as an identifier write \`_${found}\`.` : "";
  return `${first.replace(/:$/, "")}${rest.length ? ` (${rest.length} alternatives not shown)` : ""}.${hint}`.replace(/\.\./g, ".");
}

/**
 * Everything the adapter needs from LikeC4, as plain data.
 * @returns {Promise<{ diagnostics: object[], defaultTitles: Record<string,string>, index: {title?: string, description?: string, file?: string, line?: number} | null,
 *   elements: {fqn: string, id: string, parent: string|null, kind: string, title: string, tags: string[], description: string, file: string, line: number}[],
 *   relations: {source: string, target: string, kind: string|null, title: string, technology: string|null, description: string, bidirectional: boolean, file: string, line: number}[] }>}
 */
export async function readLikeC4(dir) {
  const { LikeC4 } = await import("likec4");
  const likec4 = await LikeC4.fromWorkspace(dir, { printErrors: false, throwIfInvalid: false, logger: false, watch: false });
  try {
    const fileOf = (path) => posix(relative(dir, path.startsWith("file:") ? fileURLToPath(path) : path));
    const text = (value) => (value == null ? "" : typeof value === "string" ? value : (value.md ?? value.txt ?? "")).trim();
    const diagnostic = (severity) => (d) => ({ severity, code: "likec4", message: oneLine(d.message).split(`${dir}${sep}`).join(""), file: fileOf(d.sourceFsPath), line: d.line + 1 });
    const diagnostics = [...likec4.getErrors().map(diagnostic("error")), ...likec4.getWarnings().map(diagnostic("warning"))];
    const model = likec4.syncComputedModel();
    const where = (params) => {
      try {
        const found = likec4.languageServices.locate(params);
        return found ? { file: fileOf(found.uri), line: found.range.start.line + 1 } : {};
      } catch {
        return {};
      }
    };
    const elements = [...model.elements()].map((e) => ({
      fqn: e.id,
      id: e.name,
      parent: e.parent?.id ?? null,
      kind: e.kind,
      title: e.title,
      tags: [...e.tags],
      description: text(e.$element.description) || text(e.$element.summary),
      ...where({ element: e.id }),
    }));
    const relations = [...model.relationships()].map((r) => ({
      source: r.source.id,
      target: r.target.id,
      kind: r.kind ?? null,
      title: r.title ?? "",
      technology: r.technology ?? null,
      description: text(r.$relationship.description),
      bidirectional: Boolean(r.$relationship.isBidirectional),
      ...where({ relation: r.id }),
    }));
    const defaultTitles = Object.fromEntries(Object.entries(model.$data.specification.relationships ?? {}).map(([kind, spec]) => [kind, spec.title ?? ""]));
    const view = model.$data.views.index;
    const index = view ? { title: view.title ?? undefined, description: text(view.description) || undefined, ...where({ view: "index" }) } : null;
    return { diagnostics, defaultTitles, index, elements, relations };
  } finally {
    await likec4.dispose();
  }
}

/** `readLikeC4`, remembered for as long as no file under `dir` changes. Set CLARITY_NO_CACHE=1 to bypass. */
async function readLikeC4Cached(dir, files) {
  if (process.env.CLARITY_NO_CACHE) return readLikeC4(dir);
  const version = JSON.parse(readFileSync(new URL("./node_modules/likec4/package.json", import.meta.url), "utf8")).version;
  const hash = createHash("sha256").update(`likec4-adapter-4 likec4@${version}\0`);
  for (const file of files) hash.update(`${posix(relative(dir, file))}\0`).update(readFileSync(file)).update("\0");
  const cacheDir = join(tmpdir(), "clarity-likec4-cache");
  const cacheFile = join(cacheDir, `${hash.digest("hex").slice(0, 32)}.json`);
  if (existsSync(cacheFile)) {
    try {
      return JSON.parse(readFileSync(cacheFile, "utf8"));
    } catch {
      // A damaged cache entry is the same as none.
    }
  }
  const result = await readLikeC4(dir);
  try {
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(cacheFile, JSON.stringify(result));
  } catch {
    // The cache is a convenience; not being able to write it is not an error.
  }
  return result;
}

// --- Joining it with the glossaries --------------------------------------------------------

export async function load(dir) {
  const files = walk(dir);
  const likec4 = await readLikeC4Cached(dir, files.filter((f) => /\.(c4|likec4|md|json)$/.test(f)));
  // LikeC4 reports an unresolved reference twice on the same line; once is enough.
  const unresolved = new Set(likec4.diagnostics.filter((d) => /^Could not resolve reference/.test(d.message)).map((d) => `${d.file}:${d.line}`));
  const diagnostics = likec4.diagnostics.filter((d) => !(/^(Target|Source) not resolved/.test(d.message) && unresolved.has(`${d.file}:${d.line}`)));
  const report = (severity, code, message, at) => diagnostics.push({ severity, code, message, ...(at?.file ? { file: at.file } : {}), ...(at?.line ? { line: at.line } : {}) });

  const byFqn = new Map(likec4.elements.map((e) => [e.fqn, e]));
  const roots = likec4.elements.filter((e) => !e.parent);
  const contextElements = roots.filter((e) => e.kind === "context");
  const model = {
    name: likec4.index?.title,
    summary: likec4.index?.description,
    contexts: [],
    externalSystems: roots.filter((e) => e.kind === "external").map((e) => ({ id: e.id, name: e.title, summary: e.description, source: { file: e.file, line: e.line } })),
    contextRelationships: [],
    terms: [],
  };

  for (const e of likec4.elements) {
    if (!e.parent && e.kind !== "context" && e.kind !== "external") {
      report("error", "misplaced-element", `"${e.title}" (${e.kind}) stands outside every context. A term is written inside its context: extend <context> { ${e.id} = ${e.kind} '${e.title}' }.`, e);
    } else if (e.parent && (e.kind === "context" || e.kind === "external")) {
      report("error", "misplaced-element", `"${e.title}" is a ${e.kind} written inside "${byFqn.get(e.parent)?.title}". Contexts and external systems stand at the top level.`, e);
    } else if (e.parent && byFqn.get(e.parent)?.kind !== "context") {
      report("error", "misplaced-element", `"${e.title}" is written inside the term "${byFqn.get(e.parent)?.title}". Terms do not nest: write it directly inside the context and relate the two with -[has]->.`, e);
    }
  }

  // The glossaries, one per directory named after a context.
  const glossaries = new Map();
  for (const path of files.filter((f) => /(^|[\\/])GLOSSARY\.md$/.test(f))) {
    const file = posix(relative(dir, path));
    const id = file.split("/").slice(-2, -1)[0];
    const glossary = parseGlossary(readFileSync(path, "utf8"), file);
    diagnostics.push(...glossary.diagnostics);
    if (!id) {
      report("error", "glossary-without-context", `${file} is not in a directory named after a context, so it belongs to none.`, { file, line: 1 });
      continue;
    }
    glossaries.set(id, { file, ...glossary });
    if (!contextElements.some((c) => c.id === id)) {
      report("error", "glossary-without-context", `${file} describes a context "${id}", but no .c4 file declares ${id} = context '${glossary.title ?? id}'.`, { file, line: 1 });
    }
    for (const term of glossary.terms) {
      if (term.kind) report("warning", "kind-in-glossary", `"${term.name}" has a _Kind_ line, which is ignored: the kind of a term is the kind of its LikeC4 element.`, term.source);
    }
  }

  // Which element stands for which glossary term. `expected` is what the glossary asks for.
  const expected = new Map(); // "<context>.<element id>" -> glossary term
  for (const [contextId, glossary] of glossaries) {
    for (const term of glossary.terms) {
      const fqn = `${contextId}.${elementId(term.name)}`;
      if (!expected.has(fqn)) expected.set(fqn, { ...term, context: contextId });
    }
  }
  const termElements = likec4.elements.filter((e) => e.parent && byFqn.get(e.parent)?.kind === "context" && e.kind !== "context" && e.kind !== "external");
  const elementOfTerm = new Map(); // glossary term -> element
  const termOfElement = new Map(); // element fqn -> glossary term
  const unmatched = [];
  for (const e of termElements) {
    const term = expected.get(e.fqn);
    if (term) {
      elementOfTerm.set(term, e);
      termOfElement.set(e.fqn, term);
      if (term.name !== e.title) {
        report("error", "title-mismatch", `Element ${e.fqn} is titled "${e.title}", but ${glossaries.get(e.parent).file} writes the term "${term.name}". The title must be the term's name, letter for letter.`, e);
      }
    } else {
      unmatched.push(e);
    }
  }
  const lost = new Set([...expected.values()].filter((t) => !elementOfTerm.has(t)));
  for (const e of unmatched) {
    const sameName = (t) => t.name.toLowerCase() === e.title.toLowerCase();
    const here = [...lost].find((t) => t.context === e.parent && sameName(t));
    const elsewhere = [...lost].find((t) => t.context !== e.parent && (sameName(t) || elementId(t.name) === e.id));
    if (here) {
      lost.delete(here);
      report("error", "id-mismatch", `Element ${e.fqn} stands for the term "${here.name}", so its identifier must be \`${elementId(here.name)}\` (the slug of the name), not \`${e.id}\`.`, e);
    } else if (elsewhere) {
      lost.delete(elsewhere);
      report("error", "wrong-context", `Element ${e.fqn} is in ${e.parent}, but "${elsewhere.name}" is defined in ${elsewhere.source.file}. Move the element into \`extend ${elsewhere.context} { … }\`, or the definition into ${e.parent}/GLOSSARY.md.`, e);
    } else if (!glossaries.has(e.parent)) {
      // Reported once for the context below.
    } else {
      report("error", "element-without-term", `Element ${e.fqn} ("${e.title}") has no term in ${glossaries.get(e.parent).file}. Define **${e.title}** there, or remove the element.`, e);
    }
  }
  for (const term of lost) {
    report("error", "term-without-element", `"${term.name}" is defined here but has no element in LikeC4. Add \`${elementId(term.name)} = <kind> '${term.name}'\` inside \`extend ${term.context} { … }\`.`, term.source);
  }

  // Contexts, in the order LikeC4 declares them; terms in the order the glossary lists them.
  for (const c of contextElements) {
    const glossary = glossaries.get(c.id);
    const roles = c.tags.filter((t) => ROLES.includes(t));
    if (roles.length !== 1) report("warning", "context-role", `Context ${c.id} carries ${roles.length ? roles.map((r) => `#${r}`).join(" and ") : "none"} of the tags #${ROLES.join(", #")}; it needs exactly one.`, c);
    if (!glossary) {
      report("error", "context-without-glossary", `Context ${c.id} ("${c.title}") has no ${c.id}/GLOSSARY.md, so none of its terms has a definition.`, c);
    } else if (glossary.title !== c.title) {
      report("error", "title-mismatch", `Context ${c.id} is titled "${c.title}", but ${glossary.file} is headed "# ${glossary.title}".`, c);
    }
    model.contexts.push({
      id: c.id,
      name: glossary?.title ?? c.title,
      summary: glossary?.summary ?? "",
      role: roles[0] ?? null,
      groups: glossary?.groups ?? [],
      source: { file: c.file, line: c.line },
    });
    for (const term of glossary?.terms ?? []) {
      const element = elementOfTerm.get(expected.get(`${c.id}.${elementId(term.name)}`) ?? term);
      if (element?.description) {
        report("warning", "definition-in-likec4", `Element ${element.fqn} has a description. What "${term.name}" means is written once, in ${glossary.file}; LikeC4 holds only how it relates.`, element);
      }
      model.terms.push({
        context: c.id,
        name: term.name,
        group: term.group,
        ...(element && KINDS.includes(element.kind) ? { kind: element.kind } : {}),
        ...(term.status ? { status: term.status } : {}),
        definition: term.definition,
        avoid: term.avoid,
        ...(term.replacedBy ? { replacedBy: term.replacedBy } : {}),
        relations: [],
        source: term.source,
        element: element?.fqn,
      });
    }
  }
  const termByElement = new Map(model.terms.filter((t) => t.element).map((t) => [t.element, t]));

  // Relations. Between two top-level elements it is the Context Map; between two terms, a relation.
  for (const r of likec4.relations) {
    const source = byFqn.get(r.source);
    const target = byFqn.get(r.target);
    if (!source || !target) continue;
    const arrow = `${r.source} ${r.kind ? `-[${r.kind}]->` : "->"} ${r.target}`;
    if (!source.parent && !target.parent) {
      if (!PATTERNS.includes(r.kind)) {
        report("error", "unknown-relation-kind", `${arrow}: a relationship between contexts is written with one of the Context Map patterns, -[${PATTERNS.join("]-> , -[")}]->.`, r);
        continue;
      }
      model.contextRelationships.push({ upstream: source.id, downstream: target.id, pattern: r.kind, description: r.description, source: { file: r.file, line: r.line } });
      continue;
    }
    if (!source.parent || !target.parent) {
      report("error", "mixed-relation", `${arrow} joins a term and a ${!source.parent ? source.kind : target.kind}. Relate two terms, or two contexts.`, r);
      continue;
    }
    if (!RELATION_TYPES.includes(r.kind)) {
      report("error", "unknown-relation-kind", `${arrow}: a relation between terms is written with one of -[${RELATION_TYPES.join("]-> , -[")}]->${r.kind ? "" : "; a bare -> says nothing about what kind of relation it is"}.`, r);
      continue;
    }
    if (r.bidirectional) {
      report("error", "bidirectional-relation", `${r.source} -[${r.kind}]<-> ${r.target}: a relation between terms has a direction. Write it from the term that declares it, with ->.`, r);
      continue;
    }
    const from = termByElement.get(r.source);
    const to = termByElement.get(r.target);
    if (!from || !to) continue; // An end with no glossary term was reported above, once.
    const label = r.title && r.title !== likec4.defaultTitles[r.kind] ? r.title : undefined;
    from.relations.push({
      type: r.kind,
      target: `${to.context}/${to.name}`,
      ...(label ? { label } : {}),
      ...(r.technology ? { cardinality: r.technology } : {}),
      source: { file: r.file, line: r.line },
    });
  }
  for (const term of model.terms) {
    delete term.element;
    term.relations.sort((a, b) => (a.source.file === b.source.file ? a.source.line - b.source.line : 0));
  }

  // After a syntax error LikeC4 recovers by guessing, so whole runs of elements go missing or end up
  // nested in the wrong place. The differences that follow from that are noise: report the cause only.
  const syntaxError = diagnostics.find((d) => d.code === "likec4" && d.severity === "error" && /^(Expecting|Redundant input|Reserved word)/.test(d.message));
  if (syntaxError) {
    const derived = new Set(["term-without-element", "element-without-term", "misplaced-element", "wrong-context", "id-mismatch", "context-without-glossary", "glossary-without-context", "mixed-relation", "unknown-relation-kind"]);
    const consequence = /^(Invalid parent-child relationship|Could not resolve reference|Target not resolved|Source not resolved)/;
    const kept = diagnostics.filter((d) => !derived.has(d.code) && !(d.code === "likec4" && consequence.test(d.message)));
    const dropped = diagnostics.length - kept.length;
    diagnostics.length = 0;
    diagnostics.push(...kept);
    if (dropped) report("warning", "checks-skipped", `${dropped} further findings were held back because ${syntaxError.file} does not parse; they are probably consequences of that. Fix the syntax error and run lint again.`, syntaxError);
  }

  if (!likec4.index?.title) {
    report("warning", "domain-name", "No `view index` with a title: the title and description of the index view (the Context Map) are the name and summary of the domain.", likec4.index ?? undefined);
  }
  return { model, diagnostics };
}
