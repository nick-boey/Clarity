// One Bounded Context, with its language and its neighbours on the Context Map.

import type { Context, ContextRelationship, Relation, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { diagramFold } from "../changes.ts";
import { h } from "../dom.ts";
import { claim } from "../reading.ts";
import { contextHref, contextMapGraph, termGraph } from "../graphs.ts";
import {
  anchorId,
  kindBadge,
  pageTabs,
  plural,
  selectionHeading,
  segmented,
  joinList,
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
  const context = app.ix.contextsById.get(id);
  if (!context) return null;
  const terms = model.terms.filter((t) => t.context === id);
  const proposals = terms.filter((t) => t.status === "proposed");
  const connected = terms.filter((t) => t.relations.length || app.ix.incoming.get(t.id)?.length).length;
  const stats = app.contextStats.get(id)!;
  const mode = route.query.get("view") === "sentences" ? "sentences" : "glossary";
  const showNeighbours = route.query.get("panel") === "neighbours";
  const relationships = model.contextRelationships.filter((r) => r.upstream === id || r.downstream === id);
  const groups = [...context.groups, null]
    .map((group) => ({ group, terms: terms.filter((t) => (t.group ?? null) === group) }))
    .filter((g) => g.terms.length);

  return h(
    "div",
    { class: "view context" },
    selectionHeading(
      "Bounded context",
      [h("a", { href: "#/overview" }, model.name)],
      context.name,
      [
        context.role && h("span", { title: ROLE_HELP[context.role] }, context.role),
        plural(stats.terms, "term"),
        groups.length ? plural(groups.length, "group") : null,
      ],
      "context-title",
    ),
    context.summary ? h("p", { class: "lede" }, context.summary) : null,
    h(
      "p",
      { class: "facts" },
      terms.length ? h("span", {}, connected + " of " + terms.length + " terms have Relations") : null,
      stats.deprecated ? h("span", { class: "fact deprecated" }, `${stats.deprecated} deprecated`) : null,
      stats.errors ? h("span", { class: "fact error" }, plural(stats.errors, "error")) : null,
      stats.warnings ? h("span", { class: "fact warning" }, plural(stats.warnings, "warning")) : null,
      h("span", { class: "fact" }, sourceRef(app, context.source)),
    ),

    proposals.length
      ? h(
          "p",
          { class: "proposed-links" },
          h("strong", {}, "Proposed "),
          joinList(proposals.map((t) => termLink(app, t))),
        )
      : null,
    h(
      "section",
      { class: "context-sections" },
      h(
        "div",
        { class: "section-bar", id: "language" },
        pageTabs(
          "Bounded context",
          [
            { id: "language", label: "Language", href: app.withQuery({ panel: null, at: null }) },
            { id: "neighbours", label: "Neighbours", href: app.withQuery({ panel: "neighbours", at: null }) },
          ],
          showNeighbours ? "neighbours" : "language",
        ),
        !showNeighbours &&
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
      h(
        "div",
        {
          id: "neighbours-panel",
          role: "tabpanel",
          "aria-labelledby": "neighbours-tab",
          hidden: !showNeighbours,
          tabindex: 0,
        },
        showNeighbours &&
          (relationships.length
            ? neighbours(app, context, relationships)
            : h("p", { class: "empty" }, "This context has no neighbours on the Context Map.")),
      ),
      h(
        "div",
        {
          id: "language-panel",
          role: "tabpanel",
          "aria-labelledby": "language-tab",
          hidden: showNeighbours,
          tabindex: 0,
        },
        !showNeighbours && [
          h("h2", { class: "visually-hidden" }, "Language"),
          mode === "glossary"
            ? h(
                "p",
                { class: "hint" },
                "Each term as the model defines it. Words in a definition that are themselves terms are links.",
              )
            : h(
                "p",
                { class: "hint" },
                "Every relation between terms, read back as a plain sentence. Each one is a claim to confirm or dispute.",
              ),
          terms.length ? null : h("p", { class: "empty" }, "This context defines no terms yet."),
          mode === "sentences" && terms.length > 0 && !connected
            ? h(
                "p",
                { class: "notice plain" },
                "No Relations yet. Pick two terms in the Glossary and add a line such as ",
                h("code", {}, "- _has_: exactly one **Destination**"),
                " under the first, using the second term’s name.",
              )
            : null,
          groups.map(({ group, terms: inGroup }) =>
            mode === "glossary"
              ? glossaryGroup(app, context, group, inGroup)
              : sentenceGroup(app, context, group, inGroup),
          ),
          mode === "sentences" ? fromOutside(app, context) : null,
        ],
      ),
    ),
  );
}

/** The slice of the Context Map around one context, beside the sentences that say the same. */
function neighbours(app: App, context: Context, relationships: ContextRelationship[]): HTMLDivElement {
  const row = h("div", { class: "neighbours" });
  row.append(
    app.besideOrBelow(row, contextMapGraph(app.model, { focus: context.id }), {
      share: 5 / 11,
      details: "relationship-list",
      gap: 16,
      label: `${context.name} and its neighbours on the Context Map`,
    }),
    relationshipList(app, relationships),
  );
  return row;
}

function groupHeading(group: string | null, terms: Term[]): HTMLHeadingElement {
  return h(
    "h3",
    { class: "group-title", id: anchorId(group ?? "ungrouped") },
    group ?? "Ungrouped",
    " ",
    h("span", { class: "tally" }, terms.length),
  );
}

function glossaryGroup(app: App, context: Context, group: string | null, terms: Term[]): HTMLElement {
  const graph = termGraph(app.model, app.ix, { context: context.id, group });
  const name = group ?? "Ungrouped";
  const entries = anchorId(name) + "-entries";
  return h(
    "section",
    { class: "group" },
    groupHeading(group, terms),
    graph.edges.length
      ? diagramFold(app, name, () =>
          app.diagram(graph, {
            details: entries,
            label: `Relations of the terms under ${name}`,
            caption: "Dashed boxes are terms from another group or context.",
            mermaid: () => termGraphMermaid(app.model, { context: context.id, ...(group ? { group } : {}) }),
          }),
        )
      : null,
    h(
      "div",
      { class: "entries", id: entries },
      terms.map((t) => termEntry(app, t, { showChanges: true })),
    ),
  );
}

function sentenceGroup(app: App, _context: Context, group: string | null, terms: Term[]): HTMLElement {
  const silent = terms.filter((t) => !t.relations.length);
  return h(
    "section",
    { class: "group" },
    groupHeading(group, terms),
    terms.some((t) => t.relations.length)
      ? h(
          "ol",
          { class: "claims" },
          terms.flatMap((t) => t.relations.map((r) => claim(app, t, r, { foldHistory: true }))),
        )
      : null,
    silent.length
      ? h(
          "p",
          { class: "silent" },
          "No relations declared by: ",
          silent.map((t, i) => [i ? ", " : null, termLink(app, t)]),
          ".",
        )
      : null,
    terms.map((t) =>
      (app.findingsByTerm.get(t.id) ?? []).some((d) => d.severity !== "info")
        ? h(
            "div",
            { class: "claim-findings" },
            h(
              "span",
              { class: "claim-findings-term" },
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
    h("p", { class: "hint" }, "Relations that terms of other contexts declare on terms of ", context.name, "."),
    h(
      "ol",
      { class: "claims" },
      rows.map(({ term, relation }) =>
        claim(app, term, relation, { qualify: false, from: term.context, foldHistory: true }),
      ),
    ),
  );
}

export { contextHref };
