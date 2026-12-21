import { crossingRemoval, crossingText, editing } from "../editing.ts";
// The Context Map: the picture, each relationship as a sentence, and the contexts with what needs attention in each.

import type { ContextRelationship } from "@clarity/model";
import type { App } from "../app.ts";
import { h } from "../dom.ts";
import { contextHref, contextMapGraph } from "../graphs.ts";
import {
  anchorId,
  selectionHeading,
  contextLink,
  finding,
  linkTermNames,
  plural,
  relationshipSentence,
  roleBadge,
  sourceRef,
} from "../ui.ts";
import { contextMapMermaid } from "@clarity/viewing";

export function relationshipList(app: App, relationships: ContextRelationship[]): HTMLOListElement {
  return h(
    "ol",
    { class: "reading-list relationships", id: "relationship-list" },
    relationships.map((r) => {
      const { head, crossing } = relationshipSentence(app, r);
      const remove = crossingRemoval(app, r);
      if (remove) head.append(remove);
      return h(
        "li",
        {},
        h("div", { class: "reading-row" }, head, h("span", { class: "reading-meta" }, sourceRef(app, r.source))),
        crossing || editing(app)
          ? h(
              "p",
              { class: "crossing" },
              h("span", { class: "crossing-label" }, "Crosses the boundary"),
              crossingText(app, r, linkTermNames(app, crossing ?? "", [r.upstream, r.downstream])),
            )
          : null,
      );
    }),
  );
}

const count = (n: number, cls: string): HTMLTableCellElement => h("td", { class: ["num", n ? cls : "zero"] }, n || "–");

export function overview(app: App): HTMLDivElement {
  const { model } = app;
  const proposed = model.terms.filter((t) => t.status === "proposed");
  const loose = app.looseFindings.filter((d) => d.severity !== "info");
  return h(
    "div",
    { class: "view overview" },
    selectionHeading("Domain", [], model.name, [
      h("a", { href: app.withQuery({ at: "contexts" }) }, plural(model.contexts.length, "bounded context")),
      model.contextRelationships.length
        ? h(
            "a",
            { href: app.withQuery({ at: "relationships" }) },
            plural(model.contextRelationships.length, "relationship"),
          )
        : null,
      plural(model.terms.length, "term"),
    ]),
    proposed.length
      ? h(
          "p",
          { class: "proposed-links" },
          h(
            "a",
            { href: "#/review?at=" + anchorId("Proposed terms") },
            plural(proposed.length, "proposed term") + " to review",
          ),
        )
      : null,
    model.summary ? h("p", { class: "lede" }, model.summary) : null,

    h(
      "section",
      {},
      h("h2", {}, "Context Map"),
      model.contexts.length || model.externalSystems.length
        ? app.diagram(contextMapGraph(model), {
            label: "The Context Map",
            details: model.contextRelationships.length ? "relationship-list" : undefined,
            caption:
              "Arrows run from the upstream side to the downstream side. A line without an arrowhead is a symmetric relationship. Dashed boxes are external systems.",
            mermaid: () => contextMapMermaid(model),
          })
        : h("p", { class: "empty" }, "The model has no contexts yet."),
    ),

    h(
      "section",
      {},
      h(
        "h2",
        { id: "relationships" },
        "Relationships ",
        h("span", { class: "tally" }, model.contextRelationships.length),
      ),
      h(
        "p",
        { class: "hint" },
        "Each line is a claim about how two parts of the business depend on each other. Read it aloud: is it true?",
      ),
      model.contextRelationships.length
        ? relationshipList(app, model.contextRelationships)
        : h("p", { class: "empty" }, "No relationships between contexts are recorded."),
      loose.length
        ? h(
            "div",
            { class: "findings" },
            loose.map((d) => finding(app, d)),
          )
        : null,
    ),

    h(
      "section",
      {},
      h("h2", { id: "contexts" }, "Bounded Contexts ", h("span", { class: "tally" }, model.contexts.length)),
      h(
        "table",
        { class: "contexts" },
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            h("th", {}, "Context"),
            h("th", {}, "Role"),
            h("th", { class: "num" }, "Terms"),
            h("th", { class: "num" }, "Proposed"),
            h("th", { class: "num" }, "Deprecated"),
            h("th", { class: "num" }, "Errors"),
            h("th", { class: "num" }, "Warnings"),
          ),
        ),
        h(
          "tbody",
          {},
          model.contexts.map((c) => {
            const stats = app.contextStats.get(c.id)!;
            return h(
              "tr",
              {
                class: "row-link",
                onclick: (event) => {
                  if (!(event.target instanceof Element && event.target.closest("a")))
                    location.hash = contextHref(c.id);
                },
              },
              h(
                "td",
                {},
                h("a", { class: "context-name", href: contextHref(c.id) }, c.name),
                c.parent ? h("small", {}, " in ", app.ix.contextsById.get(c.parent)?.name) : null,
                c.summary ? h("p", { class: "cell-summary" }, c.summary) : null,
              ),
              h("td", {}, roleBadge(c.role)),
              h("td", { class: "num" }, stats.terms),
              stats.proposed
                ? h(
                    "td",
                    { class: "num proposed" },
                    h("a", { href: contextHref(c.id), title: "Proposals in " + c.name }, stats.proposed),
                  )
                : count(0, "proposed"),
              count(stats.deprecated, "deprecated"),
              count(stats.errors, "error"),
              count(stats.warnings, "warning"),
            );
          }),
        ),
      ),
    ),

    model.externalSystems.length
      ? h(
          "section",
          {},
          h("h2", {}, "External systems ", h("span", { class: "tally" }, model.externalSystems.length)),
          h(
            "dl",
            { class: "externals" },
            model.externalSystems.map((x) => [
              h("dt", {}, contextLink(app, x.id)),
              h(
                "dd",
                {},
                x.summary,
                " ",
                x.groups.length ? plural(app.contextStats.get(x.id)?.terms ?? 0, "term") + ". " : null,
                neighbours(app, x.id),
              ),
            ]),
          ),
        )
      : null,
  );
}

function neighbours(app: App, id: string): HTMLSpanElement | null {
  const ends = app.model.contextRelationships
    .filter((r) => r.upstream === id || r.downstream === id)
    .map((r) => (r.upstream === id ? r.downstream : r.upstream));
  if (!ends.length) return null;
  return h(
    "span",
    { class: "muted" },
    "Talks to ",
    [...new Set(ends)].map((end, i) => [i ? ", " : null, contextLink(app, end)]),
    ".",
  );
}

export { plural };
