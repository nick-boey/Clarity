import { definition, termName, termActions, editableSentence } from "./editing.ts";
import { prosePattern } from "./definition.ts";
// The pieces every view is built from: term links, badges, definitions with their mentions linked,
// relations read back as sentences, lint findings and the raw source lines behind a Sentence.

import type { ContextRelationship, Finding, OpenQuestion, Relation, Term } from "@clarity/model";
import { contextRelationshipSentenceParts, relationSentenceParts } from "@clarity/viewing";
import { sourceRef } from "./source.ts";
export { sourceLines, sourceFileButton, sourceRef } from "./source.ts";
import type { App } from "./app.ts";
import type { Child } from "./dom.ts";
import { h, frag } from "./dom.ts";
import { contextHref, termHref } from "./graphs.ts";
import { changeCount } from "./past.ts";

export interface TermLinkOptions {
  /** The words to show, when they are not the term's name. */
  text?: string;
  /** The id of the context the link is read in. The term's own context is named when it is another one, and always when this is null. */
  from?: string | null;
  /** Whether the term's status is shown as a badge. */
  badge?: boolean;
}

export const KIND_HELP: Record<string, string> = {
  entity: "A thing with identity that persists and changes.",
  value: "A description with no identity of its own.",
  event: "Something that happened.",
  action: "Something done, usually a verb.",
  state: "A condition a thing can be in.",
  role: "A part a person or system plays.",
  policy: "A rule that decides.",
  concept: "Anything else.",
};

export const ROLE_HELP: Record<string, string> = {
  core: "Core: what the business competes on.",
  supporting: "Supporting: needed by the core, specific to this business.",
  generic: "Generic: needed, but not specific to this business.",
};

export const TYPE_HELP: Record<string, string> = {
  "is-a": "A is a kind of B",
  has: "A has B (whole and part)",
  references: "A refers to B without owning it",
  "state-of": "A is a state of B",
  produces: "A produces B",
};

/** The generic rules of docs/model.md, each in one line a domain expert can act on. */
export const RULES: Record<string, string> = {
  syntax: "A file could not be read as written. Terms from it may be missing until it is fixed.",
  "duplicate-term": "A context defines the same term twice. Keep one definition.",
  "unknown-context": "A term or a context relationship names a context that does not exist.",
  "dangling-relation":
    "A relationship points at something that is not a term: the target was renamed, removed or never defined.",
  "ambiguous-target": "A relationship names a term that several contexts define, without saying which one it means.",
  "missing-definition": "A term has no definition, so nobody can check what it means.",
  "invalid-value": "A kind, a status, the type of a relationship or a cardinality is not one of the allowed values.",
  "deprecated-without-replacement": "A term is deprecated but does not say which term to use instead.",
  "uses-deprecated": "A current term still leans on a deprecated one, in a relationship or in its definition.",
  "undefined-mention": "A definition writes a word in bold, as a term, that is not defined anywhere in the model.",
  "unrelated-mention":
    "A term relates to or mentions a term of another context, but the Context Map shows no relationship between the two contexts.",
  "undeclared-outside-term":
    "A term relates to or mentions a term of another context that its own context does not declare among its Outside Terms. A mention of it points at nothing until it is declared.",
  "unused-outside-term":
    "A context declares an Outside Term that none of its terms relates to or mentions. Take the line out.",
  "dangling-outside-term":
    "A context declares an Outside Term that the context it is said to come from does not have: it was renamed, removed or never defined there.",
  "ambiguous-outside-term":
    "A context declares the same name from two contexts, so a definition that mentions it cannot say which is meant.",
  "duplicate-outside-term": "A context declares the same Outside Term twice. Keep one line.",
  "redundant-outside-term":
    "A context declares one of its own terms as an Outside Term. An Outside Term comes from another context.",
  "unused-external-term":
    "An external system has a term that no term of a context relates to or mentions. An external system holds only the words the model takes from it.",
  "avoid-collides": "A word listed as one to avoid is itself a term in the same context.",
  "narrative-break":
    "A term, or a group, is written before everything in its context that it is tied to, and what comes straight after does not use it. A reader going from top to bottom has nothing to attach it to.",
  "orphan-term":
    "A term takes part in no relationship and no definition mentions it. It may be legacy, or its connections may be missing. A context that states no relationship yet is listed once, for all such terms.",
  "relationship-points-downstream":
    "A term states a relationship to a term of a context that needs its own, and that its own is not said to need. State it from the other term, or say in the Context Map that each context needs the other.",
  "old-format-version":
    "The model is written in an older version of its format, which is still read. Run clarity upgrade to rewrite it.",
  "pattern-written":
    "A relationship in the Context Map has a pattern, which this version of the format does not read. Take it out.",
  "is-a-cycle": "“Is a kind of” relationships form a loop.",
  "shared-name":
    "The same name is defined in more than one context. That is normal, but each meaning should be deliberate.",
  "open-question": "Something about the language is not settled, and waits for a Domain Owner to answer it.",
  "untitled-question":
    "An Open Question has no title before its first colon, so the History can follow it only while its wording stays the same.",
  "duplicate-question": "Two Open Questions of one context have the same title, so the History cannot tell them apart.",
  "module-map-missing": "There is no MODULE-MAP.md, so there is nothing to compare the code with.",
  "module-syntax": "A line of the Module Map could not be read as written.",
  "unknown-module-role": "The Module Map gives a Module a role that does not exist.",
  "unknown-module-context": "The Module Map says a Module is built for a context the model does not have.",
  "unknown-module-group": "The Module Map says a Module is built for a Group its context does not have.",
  "duplicate-module": "Two Modules are said to lie in the same place.",
  "missing-module-path": "A Module is said to lie where there is nothing.",
  "mixed-module":
    "One Module decides for several contexts. Each language is easier to keep apart in a Module of its own.",
  "unmapped-context": "The types of a Module are named for a context it is not said to be built for.",
  "split-context": "Several Modules decide for the same context, so a change to its language has to be made in each.",
  "shared-group":
    "Several Modules decide for the same Group. That is normal, but each should decide something different.",
  "term-in-several-modules":
    "Several Modules each declare a type for the same term. They may drift apart, or mean different things.",
  "undeclared-dependency":
    "One Module depends on another, and the Context Map does not say that its context needs the other's.",
  "code-outside-modules": "Projects that no Module of the Module Map holds.",
  "context-without-module": "Contexts that no Module is said to be built for.",
  "architecture-missing": "There is no Architecture Model to read. Clarity reads one written in LikeC4.",
  "architecture-unreadable":
    "LikeC4 could not read a part of the Architecture Model, so it is missing from every Diagram.",
  "architecture-unchecked": "LikeC4 did not say whether it could read every file, so a Diagram may lack a part.",
  "several-architectures": "There is more than one LikeC4 project, and only the largest is shown.",
  "unknown-element-module": "An Element names a Module that the Module Map does not have.",
  "misplaced-element": "An Element lies in one that cannot hold it: a system holds containers, which hold components.",
  "component-without-container": "Components that lie straight in a system, so nothing says what runs them.",
  "module-without-element": "Modules that no Element of the Architecture Model is built from.",
  "undrawn-dependency":
    "The code of one Module depends on another, and the Architecture Model shows no Connection between them.",
  "settings-unreadable": "clarity.toml is not valid TOML, so the defaults are used.",
  "unknown-setting": "clarity.toml says something that Clarity does not know.",
  "unknown-decision-context": "A Decision Record names a context that the model does not have.",
  "decision-without-context": "Decision Records that are tied to no context.",
  "proposed-term": "A term is proposed and waits for a person to accept or reject it.",
};
export const ruleHelp = (code: string): string =>
  RULES[code] ?? "Reported by the adapter that reads this on-disk format.";

const key = (text: string): string => text.trim().toLowerCase();
export const anchorId = (text: string): string => `at-${key(text).replace(/[^a-z0-9]+/g, "-")}`;
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export function kindBadge(kind: string): HTMLSpanElement {
  return h(
    "span",
    { class: "badge kind", title: KIND_HELP[kind] ?? `“${kind}” is not one of the allowed kinds.` },
    kind,
  );
}

export function statusBadge(status: string): HTMLSpanElement | null {
  if (status === "accepted") return null;
  const help: Record<string, string> = {
    unreviewed: "Unreviewed: brought in by Migrate, and not yet considered by a person.",
    proposed: "Proposed: not yet accepted by a person.",
    deprecated: "Deprecated: no longer to be used.",
  };
  return h(
    "span",
    { class: `badge status ${status}`, title: help[status] ?? `“${status}” is not one of the allowed statuses.` },
    status,
  );
}

export function roleBadge(role: string | null): HTMLSpanElement | null {
  if (!role) return null;
  return h("span", { class: `badge role ${role}`, title: ROLE_HELP[role] ?? role }, role);
}

export function contextLink(app: App, id: string): HTMLAnchorElement | HTMLSpanElement {
  const context = app.ix.contextsById.get(id);
  if (context) return h("a", { class: "context-link", href: contextHref(id) }, context.name);
  const external = app.model.externalSystems.find((x) => x.id === id);
  // An External System that has Terms has a page of its own.
  if (external?.groups.length)
    return h(
      "a",
      { class: "context-link external-name", href: contextHref(id), title: "External System" },
      external.name,
    );
  return h(
    "span",
    {
      class: "external-name",
      title: external ? `External system. ${external.summary}` : "Not a context or an external system",
    },
    external?.name ?? id,
  );
}

/** A link to a term, marked when it is proposed or deprecated. `from` adds the context when it differs. */
export function termLink(
  app: App,
  term: Term,
  { text, from, badge = false }: TermLinkOptions = {},
): HTMLAnchorElement | HTMLSpanElement {
  const link = h(
    "a",
    {
      class: ["term-link", term.status !== "accepted" ? term.status : null],
      href: termHref(term.id),
      title: term.status !== "accepted" ? `${term.name} is ${term.status}` : null,
    },
    text ?? term.name,
  );
  const elsewhere =
    from !== undefined && term.context !== from
      ? h("span", { class: "elsewhere" }, ` (${app.ix.homesById.get(term.context)?.name ?? term.context})`)
      : null;
  if (!elsewhere && !badge) return link;
  return h("span", { class: "term-ref" }, link, elsewhere, badge ? statusBadge(term.status) : null);
}

/**
 * A definition as prose. Every **bold** word is a mention: linked to the term the model resolved it to,
 * or visibly marked when it resolved to nothing.
 */
export function prose(app: App, term: Pick<Term, "definition" | "mentions" | "context">): DocumentFragment {
  const mentions = new Map(term.mentions.map((m) => [key(m.text), m]));
  const out = frag();
  const pattern = prosePattern;
  let cursor = 0;
  for (const match of term.definition.matchAll(pattern)) {
    if (match.index > cursor) out.append(term.definition.slice(cursor, match.index));
    cursor = match.index + match[0].length;
    const [, bold, code, star, underscore, linkText, linkUrl] = match;
    if (bold != null) {
      const mention = mentions.get(key(bold));
      const target = mention?.target ? app.ix.termsById.get(mention.target) : null;
      if (target) {
        const link = termLink(app, target, { text: bold });
        link.classList.add("mention");
        if (target.context !== term.context)
          link.title = `${target.name} in ${app.ix.homesById.get(target.context)?.name ?? target.context}${target.status !== "accepted" ? ` (${target.status})` : ""}`;
        out.append(link);
        if (mention?.ambiguous)
          out.append(
            h(
              "sup",
              {
                class: "ambiguous",
                title: "Several contexts define this name. The link goes to the nearest one on the Context Map.",
              },
              "?",
            ),
          );
      } else if (mention) {
        out.append(
          h(
            "span",
            { class: "mention unresolved", title: "Written as a term, but not defined anywhere in the model." },
            bold,
          ),
        );
      } else {
        out.append(h("strong", {}, bold)); // the term naming itself
      }
    } else if (code != null) out.append(h("code", {}, code));
    else if (star != null || underscore != null) out.append(h("em", {}, star ?? underscore));
    else out.append(h("a", { href: linkUrl, rel: "noreferrer" }, linkText));
  }
  if (cursor < term.definition.length) out.append(term.definition.slice(cursor));
  if (!term.definition) out.append(h("span", { class: "missing" }, "No definition."));
  return out;
}

/** A relation read back as a sentence, with both terms linked. */
export function sentence(
  app: App,
  term: Term,
  relation: Relation,
  { qualify = true }: { qualify?: boolean } = {},
): HTMLSpanElement {
  const parts = relationSentenceParts(app.model, term, relation, { qualify });
  return editableSentence(
    app,
    term,
    relation,
    h(
      "span",
      { class: ["sentence", relation.target ? null : "broken"] },
      parts.map((part) => {
        const linked = part.term ? app.ix.termsById.get(part.term) : null;
        return linked ? termLink(app, linked, { text: part.text }) : part.text;
      }),
    ),
  );
}

/** A Context Map relationship as a sentence with both ends linked. What crosses the boundary is returned apart. */
export function relationshipSentence(
  app: App,
  relationship: ContextRelationship,
): { head: HTMLSpanElement; crossing: string | null } {
  const parts = contextRelationshipSentenceParts(app.model, relationship);
  const head = h(
    "span",
    { class: "sentence" },
    parts.filter((p) => !p.description).map((p) => (p.end ? contextLink(app, p.end) : p.text)),
  );
  return { head, crossing: relationship.description || null };
}

/**
 * Prose that is not a definition (what crosses a boundary), with the names of the terms of the given
 * contexts linked where they are written with a capital, as the model writes them.
 */
export function linkTermNames(app: App, text: string, contextIds: string[]): DocumentFragment | string {
  const candidates = new Map<string, Term>();
  for (const id of contextIds) {
    for (const t of app.model.terms)
      if (t.context === id && t.name && !candidates.has(t.name)) candidates.set(t.name, t);
  }
  const names = [...candidates.keys()].toSorted((a, b) => b.length - a.length);
  if (!names.length) return text;
  const escape = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\w-])(${names.map(escape).join("|")})(?![\\w-])`, "g");
  const out = frag();
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) out.append(text.slice(cursor, match.index));
    const term = candidates.get(match[1]);
    out.append(term ? termLink(app, term) : match[0]);
    cursor = match.index + match[0].length;
  }
  out.append(text.slice(cursor));
  return out;
}

/** A finding's message with the term it is about turned into a link, where the message names it. */
function messageWithLink(app: App, message: string, term: Term): DocumentFragment {
  const quoted = `"${term.name}"`;
  const at = message.indexOf(quoted);
  if (at < 0) return frag(termLink(app, term, { from: null }), ": ", message);
  return frag(message.slice(0, at), termLink(app, term), message.slice(at + quoted.length));
}

/** One lint finding, shown next to what it is about. */
export function finding(
  app: App,
  d: Finding,
  { showTerm = false, showCode = true }: { showTerm?: boolean; showCode?: boolean } = {},
): HTMLDivElement {
  const term = d.term ? app.ix.termsById.get(d.term) : null;
  // A parser's message often carries an excerpt of the file after its first line; keep that as it was laid out.
  const [message, ...excerpt] = d.message.split("\n");
  const shown = excerpt.join("\n").replace(/^\n+|\s+$/g, "");
  return h(
    "div",
    { class: `finding ${d.severity}` },
    h(
      "span",
      { class: "finding-mark", title: d.severity },
      { error: "Error", warning: "Warning", info: "Note" }[d.severity] ?? d.severity,
    ),
    h(
      "span",
      { class: "finding-body" },
      showTerm && term ? messageWithLink(app, message, term) : message,
      showCode ? h("span", { class: "finding-code", title: ruleHelp(d.code) }, d.code) : null,
    ),
    sourceRef(app, d.file ? { file: d.file, line: d.line } : null),
    shown ? h("pre", { class: "finding-excerpt" }, shown) : null,
  );
}

/** The findings about one term, errors and warnings first. Notes are left to the status badge and the Review page. */
export function termFindings(app: App, term: Term, { notes = false }: { notes?: boolean } = {}): HTMLDivElement | null {
  const list = (app.findingsByTerm.get(term.id) ?? []).filter((d) => notes || d.severity !== "info");
  if (!list.length) return null;
  return h(
    "div",
    { class: "findings" },
    list.map((d) => finding(app, d)),
  );
}

/**
 * Open Questions as a list, each with the terms it mentions linked. One read in a context whose
 * Domain Owner cannot answer it says whose can.
 */
export function questionList(
  app: App,
  questions: OpenQuestion[],
  { readIn, self }: { readIn: string; self?: string },
): HTMLUListElement {
  const written = (question: OpenQuestion, text: string): DocumentFragment =>
    // The term whose page this is stands in bold, and is not linked to itself.
    prose(app, {
      definition: text,
      mentions: question.mentions.filter((m) => !self || m.target !== self),
      context: question.context,
    });
  return h(
    "ul",
    { class: "open-questions" },
    questions.map((q) =>
      h(
        "li",
        {},
        h(
          "p",
          {},
          q.title
            ? [h("span", { class: "question-title" }, written(q, q.title)), written(q, q.text.slice(q.title.length))]
            : written(q, q.text),
        ),
        q.options?.length
          ? h(
              "ul",
              { class: "question-options" },
              q.options.map((option) => h("li", {}, written(q, option))),
            )
          : null,
        h(
          "p",
          { class: "question-facts" },
          q.askedOf !== readIn ? h("span", {}, "For a Domain Owner of ", contextLink(app, q.askedOf)) : null,
          q.context !== readIn ? h("span", {}, "Asked in ", contextLink(app, q.context)) : null,
          sourceRef(app, q.source),
          h("code", { title: "The id of this question, from its title" }, q.id),
        ),
      ),
    ),
  );
}

/** Words that must not be used for a term. */
export function avoidLine(term: Term): DocumentFragment | null {
  const former = term.renamedFrom ?? [];
  if (!term.avoid.length && !former.length) return null;
  return frag(
    term.avoid.length
      ? h(
          "p",
          { class: "avoid" },
          h("span", { class: "avoid-label" }, "Do not say"),
          term.avoid.map((word) => h("span", { class: "avoid-word" }, word)),
        )
      : null,
    former.length
      ? h(
          "p",
          { class: "avoid" },
          h("span", { class: "avoid-label" }, "Renamed from"),
          former.map((r) => h("span", { class: "avoid-word" }, r.name)),
        )
      : null,
  );
}

/** Page tabs share one keyboard stop, with the current tab kept in the address. */
export function pageTabs(groupLabel: string, choices: { id: string; label: Child; href: string }[], selected: string) {
  const tabs = h("div", { role: "tablist", "aria-label": groupLabel });
  for (const { id, label, href } of choices) {
    tabs.append(
      h(
        "a",
        {
          id: id + "-tab",
          role: "tab",
          "aria-selected": String(id === selected),
          "aria-controls": id + "-panel",
          tabindex: id === selected ? 0 : -1,
          href,
        },
        label,
      ),
    );
  }
  tabs.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = event.target;
    if (!(current instanceof HTMLAnchorElement)) return;
    let next: Element | null;
    if (event.key === "Home") next = tabs.firstElementChild;
    else if (event.key === "End") next = tabs.lastElementChild;
    else if (event.key === "ArrowLeft") next = current.previousElementSibling ?? tabs.lastElementChild;
    else if (event.key === "ArrowRight") next = current.nextElementSibling ?? tabs.firstElementChild;
    else if (event.key === " ") next = current;
    else return;
    if (next instanceof HTMLAnchorElement) {
      event.preventDefault();
      next.focus({ preventScroll: true });
      next.click();
    }
  });
  return tabs;
}

/** A switch between a few views of the same page, kept in the address so reloads and links keep it. */
export function segmented(
  app: App,
  name: string,
  options: [value: string, label: string][],
  current: string,
  groupLabel = "Language",
): HTMLDivElement {
  return h(
    "div",
    { class: "segmented", role: "group", "aria-label": groupLabel },
    options.map(([value, label]) =>
      h(
        "a",
        {
          "aria-current": value === current ? "page" : null,
          class: value === current ? "on" : null,
          href: app.withQuery({ [name]: value === options[0][0] ? null : value, at: null }),
          dataset: { keepScroll: "1" },
        },
        label,
      ),
    ),
  );
}

/**
 * One term as it reads in a glossary: name, kind and status, definition, words to avoid, relations, findings.
 * `showChanges` adds how many Model Changes the History holds for it, once the History has arrived.
 */
export function termEntry(
  app: App,
  term: Term,
  { showContext = false, showChanges = false }: { showContext?: boolean; showChanges?: boolean } = {},
): HTMLElement {
  const changes = showChanges && app.past ? changeCount(app.past, term.id) : 0;
  return h(
    "article",
    { class: ["entry", term.status !== "accepted" ? term.status : null], id: anchorId(term.id) },
    h(
      "header",
      { class: "entry-head" },
      h(showContext ? "h3" : "h4", {}, termName(app, term, termLink(app, term))),
      kindBadge(term.kind),
      statusBadge(term.status),
      termActions(app, term),
      showContext
        ? h(
            "span",
            { class: "entry-context" },
            "in ",
            contextLink(app, term.context),
            term.group ? ` · ${term.group}` : null,
          )
        : null,
      changes
        ? h(
            "a",
            {
              class: "entry-changes",
              href: `${termHref(term.id)}?at=timeline`,
              title: `The History holds ${plural(changes, "Model Change")} for ${term.name}. Open its Timeline.`,
            },
            plural(changes, "change"),
          )
        : null,
      h("span", { class: "entry-source" }, sourceRef(app, term.source, { context: 8 })),
    ),
    replacement(app, term),
    h("p", { class: "definition" }, definition(app, term, prose(app, term))),
    avoidLine(term),
    term.relations.length
      ? h(
          "ul",
          { class: "reading-list compact" },
          term.relations.map((r) => h("li", {}, sentence(app, term, r))),
        )
      : null,
    termFindings(app, term),
  );
}

/** For a deprecated term, what to say instead; for a term that replaced others, which. */
export function replacement(app: App, term: Term): HTMLParagraphElement | null {
  const next = term.replacedBy ? app.ix.termsById.get(term.replacedBy) : null;
  const replaced = app.ix.replaces.get(term.id) ?? [];
  if (term.status !== "deprecated" && !replaced.length) return null;
  return h(
    "p",
    { class: "replacement" },
    term.status === "deprecated"
      ? next
        ? frag("Deprecated. Say ", termLink(app, next, { from: term.context }), " instead.")
        : "Deprecated, and no term is named to use instead."
      : null,
    replaced.length
      ? frag(
          term.status === "deprecated" ? " " : null,
          "Replaces ",
          joinList(replaced.map((t) => termLink(app, t, { from: term.context }))),
          ".",
        )
      : null,
  );
}

/** "a, b and c" out of nodes. */
export function joinList(nodes: Node[]): DocumentFragment {
  const out = frag();
  nodes.forEach((node, i) => {
    if (i > 0) out.append(i === nodes.length - 1 ? " and " : ", ");
    out.append(node);
  });
  return out;
}

/** What the reader selected, where it belongs, and the facts that identify it. */
export function selectionHeading(
  kind: string,
  parents: Child[],
  title: Child,
  facts: Child[] = [],
  titleClass?: string | null,
  actions?: Child,
) {
  const details = facts.filter(Boolean);
  return h(
    "header",
    { class: "selection-heading" },
    h(
      "div",
      { class: "selection-top" },
      h(
        "p",
        { class: "selection-kind" },
        h("span", {}, kind),
        parents.map((parent, i) => [h("i", { "aria-hidden": "true" }, i ? "›" : "·"), parent]),
      ),
      actions,
    ),
    h("h1", { class: titleClass }, title),
    details.length
      ? h(
          "p",
          { class: "selection-facts" },
          details.map((fact, i) => [i ? " · " : null, fact]),
        )
      : null,
  );
}

export function termFacts(app: App, term: Term) {
  const incoming = (app.ix.incoming.get(term.id) ?? []).filter((i) => i.from !== term);
  return [
    h("span", { title: KIND_HELP[term.kind] }, term.kind),
    term.status !== "accepted" && term.status,
    plural(term.relations.length + incoming.length, "relationship"),
  ];
}

export function pageHeading(app: App, title: Child) {
  return selectionHeading("Domain", [h("a", { href: "#/overview" }, app.model.name)], title);
}
