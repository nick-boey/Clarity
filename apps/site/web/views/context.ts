import { contextNameField, descriptionField, editing } from "../editing.ts";
// One Bounded Context: its place on the map, then its language, as a glossary or as bare sentences.

import { outsideTermsOf } from "@clarity/model";
import type { Context, ContextRelationship, Relation, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { h } from "../dom.ts";
import { contextHref, contextMapGraph, termGraph } from "../graphs.ts";
import {
  anchorId,
  contextLink,
  kindBadge,
  plural,
  prose,
  roleBadge,
  segmented,
  sentence,
  sourceRef,
  statusBadge,
  termEntry,
  termFindings,
  termLink,
  ROLE_HELP,
} from "../ui.ts";
import { termGraphMermaid } from "@clarity/viewing";
import { relationshipList } from "./overview.ts";

export function contextView(app: App, id: string): HTMLDivElement | null {
  const { model, route } = app;
  // An External System that has Terms is read as a context is, and is not one of the model's own.
  const home = app.ix.homesById.get(id);
  if (!home) return null;
  const external = !app.ix.contextsById.has(id);
  const context: Context = { ...home, role: "role" in home ? home.role : null };
  const terms = model.terms.filter((t) => t.context === id);
  const stats = app.contextStats.get(id)!;
  const mode = route.query.get("view") === "sentences" ? "sentences" : "glossary";
  const relationships = model.contextRelationships.filter((r) => r.upstream === id || r.downstream === id);
  const groups = [...context.groups, null]
    .map((group) => ({ group, terms: terms.filter((t) => (t.group ?? null) === group) }))
    .filter((g) => g.terms.length || (g.group && editing(app)));

  return h(
    "div",
    { class: "view context" },
    h(
      "p",
      { class: "eyebrow" },
      h("a", { href: "#/" }, model.name),
      external ? " / External System" : " / Bounded Context",
    ),
    h("h1", {}, contextNameField(app, id, context.name), " ", roleBadge(context.role)),
    context.summary || (editing(app) && !external)
      ? h("p", { class: "lede" }, descriptionField(app, id) ?? context.summary)
      : null,
    h(
      "p",
      { class: "facts" },
      plural(stats.terms, "term"),
      stats.proposed ? h("span", { class: "fact proposed" }, `${stats.proposed} proposed`) : null,
      stats.deprecated ? h("span", { class: "fact deprecated" }, `${stats.deprecated} deprecated`) : null,
      stats.errors ? h("span", { class: "fact error" }, plural(stats.errors, "error")) : null,
      stats.warnings ? h("span", { class: "fact warning" }, plural(stats.warnings, "warning")) : null,
      context.role && ROLE_HELP[context.role] ? h("span", { class: "fact muted" }, ROLE_HELP[context.role]) : null,
      h("span", { class: "fact" }, sourceRef(app, context.source)),
    ),

    h(
      "section",
      {},
      h("h2", {}, "Neighbours on the Context Map"),
      relationships.length
        ? neighbours(app, context, relationships)
        : h("p", { class: "empty" }, "The Context Map relates this context to nothing. Is it really on its own?"),
    ),

    h(
      "section",
      {},
      h(
        "div",
        { class: "section-bar" },
        h("h2", {}, "Language ", h("span", { class: "tally" }, terms.length)),
        segmented(
          app,
          "view",
          [
            ["glossary", "Glossary"],
            ["sentences", "Sentences"],
          ],
          mode,
        ),
      ),
      mode === "glossary"
        ? h(
            "p",
            { class: "hint" },
            "Each term as the model defines it. Words in a definition that are themselves terms are links.",
          )
        : h("p", { class: "hint" }, "Read each Term Relationship as a plain Sentence and decide whether it is true."),
      terms.length ? null : h("p", { class: "empty" }, "This context defines no terms yet."),
      groups.map(({ group, terms: inGroup }) =>
        mode === "glossary" ? glossaryGroup(app, context, group, inGroup) : sentenceGroup(app, context, group, inGroup),
      ),
      mode === "sentences" ? fromOutside(app, context) : null,
    ),
    outsideTerms(app, context),
  );
}

/** The Outside Terms of a context: each Term it takes from another, with the Definition that context gives it. */
function outsideTerms(app: App, context: Context): HTMLElement | null {
  const uses = outsideTermsOf(app.model, context.id);
  if (!uses.length) return null;
  const sources = [...new Set(uses.map((use) => use.term.context))];
  return h(
    "section",
    { class: "outside-terms" },
    h("h2", {}, "From other contexts ", h("span", { class: "tally" }, uses.length)),
    h(
      "p",
      { class: "hint" },
      "Terms that ",
      context.name,
      " uses and another context defines. Each Definition is the one its own context gives.",
    ),
    sources.map((source) => {
      const taken = uses.filter((use) => use.term.context === source);
      return h(
        "section",
        { class: "group" },
        h("h3", { class: "group-title" }, contextLink(app, source), " ", h("span", { class: "tally" }, taken.length)),
        h(
          "div",
          { class: "entries" },
          taken.map(({ term, note }) =>
            h(
              "article",
              { class: ["entry", "outside-entry", term.status !== "accepted" ? term.status : null] },
              h(
                "header",
                { class: "entry-head" },
                h("h4", {}, termLink(app, term)),
                kindBadge(term.kind),
                statusBadge(term.status),
              ),
              h("p", { class: "definition" }, prose(app, term)),
              note ? h("p", { class: "outside-note" }, h("strong", {}, `In ${context.name}: `), note) : null,
            ),
          ),
        ),
      );
    }),
  );
}

/** The slice of the Context Map around one context, beside the sentences that say the same. */
function neighbours(app: App, context: Context, relationships: ContextRelationship[]): HTMLDivElement {
  const row = h("div", { class: "neighbours" });
  row.append(
    app.besideOrBelow(row, contextMapGraph(app.model, { focus: context.id }), {
      share: 5 / 11,
      gap: 16,
      label: `${context.name} and its neighbours on the Context Map`,
    }),
    relationshipList(app, relationships),
  );
  return row;
}

function groupHeading(app: App, id: string, group: string | null, terms: Term[]): HTMLHeadingElement {
  return h(
    "h3",
    { class: "group-title", id: anchorId(group ?? "ungrouped") },
    group ? contextNameField(app, id, group, true) : "Ungrouped",
    " ",
    h("span", { class: "tally" }, terms.length),
  );
}

/**
 * What a group's heading says of it, as prose. A name in bold links to the term of that name: in this
 * context where it has one, or else in the first context that does.
 */
function groupDescription(app: App, context: Context, group: string | null): HTMLParagraphElement | null {
  const field = group && descriptionField(app, context.id, group);
  if (field) return h("p", { class: "group-description" }, field);
  const text = group === null ? undefined : context.groupDescriptions?.[group];
  if (!text) return null;
  const named = (name: string): Term | undefined => {
    const all = app.model.terms.filter((t) => t.name.toLowerCase() === name.toLowerCase());
    return all.find((t) => t.context === context.id) ?? all[0];
  };
  const mentions = [...text.matchAll(/\*\*([^*]+)\*\*/g)].map(([, name]) => ({
    text: name,
    target: named(name)?.id ?? null,
  }));
  return h("p", { class: "group-description" }, prose(app, { definition: text, mentions, context: context.id }));
}

function glossaryGroup(app: App, context: Context, group: string | null, terms: Term[]): HTMLElement {
  const graph = termGraph(app.model, app.ix, { context: context.id, group });
  return h(
    "section",
    { class: "group" },
    context.groups.length ? groupHeading(app, context.id, group, terms) : null,
    groupDescription(app, context, group),
    graph.edges.length
      ? app.diagram(graph, {
          label: `Term Relationships of the terms under ${group ?? context.name}`,
          caption: "Dashed boxes are terms from another group or context.",
          mermaid: () => termGraphMermaid(app.model, { context: context.id, ...(group ? { group } : {}) }),
        })
      : null,
    h(
      "div",
      { class: "entries" },
      terms.map((t) => termEntry(app, t, { showChanges: true })),
    ),
  );
}

function sentenceRow(
  app: App,
  term: Term,
  relation: Relation,
  { qualify = true }: { qualify?: boolean } = {},
): HTMLLIElement {
  return h(
    "li",
    {},
    h(
      "div",
      { class: "reading-row" },
      sentence(app, term, relation, { qualify }),
      h(
        "span",
        { class: "reading-meta" },
        relation.type === "verb" ? null : h("span", { class: "relation-type" }, relation.type),
        sourceRef(app, relation.source ?? term.source),
      ),
    ),
  );
}

function sentenceGroup(app: App, context: Context, group: string | null, terms: Term[]): HTMLElement {
  const silent = terms.filter((t) => !t.relations.length);
  return h(
    "section",
    { class: "group" },
    context.groups.length ? groupHeading(app, context.id, group, terms) : null,
    groupDescription(app, context, group),
    terms.some((t) => t.relations.length)
      ? h(
          "ol",
          { class: "reading-list" },
          terms.flatMap((t) => t.relations.map((r) => sentenceRow(app, t, r))),
        )
      : null,
    silent.length
      ? h(
          "p",
          { class: "silent" },
          "No term relationship stated by: ",
          silent.map((t, i) => [i ? ", " : null, termLink(app, t)]),
          ".",
        )
      : null,
    terms.map((t) =>
      (app.findingsByTerm.get(t.id) ?? []).some((d) => d.severity !== "info")
        ? h(
            "div",
            { class: "sentence-findings" },
            h(
              "span",
              { class: "sentence-findings-term" },
              termLink(app, t),
              " ",
              kindBadge(t.kind),
              statusBadge(t.status),
            ),
            termFindings(app, t),
          )
        : null,
    ),
  );
}

/** What terms of other contexts say about terms of this one. */
function fromOutside(app: App, context: Context): HTMLElement | null {
  const rows: { term: Term; relation: Relation }[] = [];
  for (const term of app.model.terms) {
    if (term.context === context.id) continue;
    for (const relation of term.relations) {
      const target = relation.target ? app.ix.termsById.get(relation.target) : undefined;
      if (target?.context === context.id) rows.push({ term, relation });
    }
  }
  if (!rows.length) return null;
  return h(
    "section",
    { class: "group" },
    h("h3", { class: "group-title" }, "Said by other contexts ", h("span", { class: "tally" }, rows.length)),
    h("p", { class: "hint" }, "Term relationships that terms of other contexts state to terms of ", context.name, "."),
    h(
      "ol",
      { class: "reading-list" },
      rows.map(({ term, relation }) =>
        h(
          "li",
          {},
          h(
            "div",
            { class: "reading-row" },
            sentence(app, term, relation, { qualify: false }),
            h(
              "span",
              { class: "reading-meta" },
              h("span", { class: "sentence-from" }, "from ", contextLink(app, term.context)),
              relation.type === "verb" ? null : h("span", { class: "relation-type" }, relation.type),
              sourceRef(app, relation.source ?? term.source),
            ),
          ),
        ),
      ),
    ),
  );
}

export { contextHref };
