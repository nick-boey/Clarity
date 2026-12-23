import { descriptionField, crossingText, editing } from "../editing.ts";
import { outsideTermsOf, questionsOf } from "@clarity/model";
import { h } from "../dom.ts";
import {
  linkTermNames,
  plural,
  prose,
  questionList,
  relationshipSentence,
  sentence,
  sourceRef,
  termLink,
} from "../ui.ts";
import { crossingBetween, crossingCount, crossingSummary } from "./crossings.js";
import { icon } from "./explore-icons.js";

const homeName = (app, id) => app.ix.homesById.get(id)?.name ?? id;
/** What a context says of a Term it takes from another, where its glossary says anything. */
const noteOf = (app, context, term) =>
  app.model.outsideTerms.find((o) => o.context === context && o.target === term.id)?.note;
/** One Outside Term as a context reads it: the name, the Definition its own context gives, and the note. */
function outsideCard(app, context, term, uses) {
  const note = noteOf(app, context, term);
  return h(
    "article",
    { class: "outside-card" },
    h("h3", {}, termLink(app, term), h("small", {}, homeName(app, term.context))),
    h("p", { class: "definition" }, prose(app, term)),
    note ? h("p", { class: "outside-note" }, h("strong", {}, "In " + homeName(app, context) + ": "), note) : null,
    uses,
  );
}
/** The name of the path between two contexts: the way the Context Relationship points, where there is one. */
export function crossingTitle(app, from, to) {
  const { relationship } = crossingBetween(app.model, from, to);
  if (!relationship) return homeName(app, from) + " · " + homeName(app, to);
  if (relationship.mutual) return homeName(app, from) + " ↔ " + homeName(app, to);
  return homeName(app, relationship.downstream) + " → " + homeName(app, relationship.upstream);
}
/**
 * The path between two contexts: the note of the Context Relationship, then the Crossing
 * Relationships and Crossing Mentions counted and listed, the context that needs first.
 */
export function crossingDetails(app, from, to) {
  const { relationship, out, back } = crossingBetween(app.model, from, to);
  const body = h("section", { class: "area-details crossing-details" });
  if (relationship) {
    const { head, crossing } = relationshipSentence(app, relationship);
    body.append(
      h("p", { class: "area-summary" }, head),
      crossing || editing(app)
        ? h("p", {}, crossingText(app, relationship, linkTermNames(app, crossing ?? "", [from, to])))
        : null,
    );
  } else
    body.append(
      h(
        "p",
        { class: "area-summary" },
        "The Context Map states no Context Relationship between these two, and their Terms use one another.",
      ),
    );
  const ways = relationship && !relationship.mutual && relationship.downstream !== out.from ? [back, out] : [out, back];
  for (const way of ways) {
    const title = homeName(app, way.from) + " to " + homeName(app, way.to);
    body.append(h("h2", {}, title), h("p", { class: "crossing-count" }, crossingCount(way)));
    if (way.relationships.length)
      body.append(
        h(
          "details",
          { open: true },
          h("summary", {}, plural(way.relationships.length, "Crossing Relationship")),
          ...way.relationships.map(({ from: term, relation }) => h("p", {}, sentence(app, term, relation))),
        ),
      );
    if (way.mentions.length) {
      const targets = new Map();
      for (const { from: term, target } of way.mentions) {
        if (!targets.has(target)) targets.set(target, []);
        targets.get(target).push(term);
      }
      body.append(
        h(
          "details",
          { open: true },
          h("summary", {}, plural(way.mentions.length, "Crossing Mention")),
          ...[...targets].map(([target, terms]) =>
            h(
              "p",
              {},
              termLink(app, target),
              " is mentioned by ",
              terms.map((term, i) => [i ? ", " : null, termLink(app, term)]),
              ".",
            ),
          ),
        ),
      );
    }
  }
  if (relationship?.source)
    body.append(h("p", { class: "area-source" }, sourceRef(app, relationship.source, { label: "Source" })));
  return body;
}
/** The Outside Terms one Term uses, each with its Definition, so the reader need not leave the context. */
export function termOutside(app, term) {
  const uses = new Map();
  for (const relation of term.relations) {
    const target = relation.target ? app.ix.termsById.get(relation.target) : undefined;
    if (!target || target.context === term.context) continue;
    if (!uses.has(target)) uses.set(target, []);
    uses.get(target).push(h("p", { class: "outside-use" }, sentence(app, term, relation)));
  }
  for (const target of crossingSummary(app.model).mentionsOf.get(term.id) ?? [])
    if (!uses.has(target)) uses.set(target, [h("p", { class: "outside-use muted" }, "Mentioned in the definition.")]);
  if (!uses.size) return null;
  return h(
    "section",
    { class: "outside-terms" },
    h("h2", {}, "From other contexts"),
    ...[...uses].map(([target, lines]) => outsideCard(app, term.context, target, lines)),
  );
}
export function areaDetails(app, area, visit, cross) {
  const { model, ix } = app;
  const context = ix.homesById.get(area.context);
  const members = model.terms.filter((t) => t.context === context.id && (!area.group || t.group === area.group));
  const head = h("section", { class: "area-details" });
  const description = area.group ? context.groupDescriptions?.[area.group] : context.summary;
  const field = descriptionField(app, context.id, area.group);
  if (field || description)
    head.append(
      h(
        "p",
        { class: "area-summary" },
        field ??
          (area.group
            ? prose(app, { definition: description, context: context.id, mentions: [] })
            : linkTermNames(app, description, [context.id])),
      ),
    );
  if (!area.group && members.length) {
    const connections = (term) => term.relations.length + (ix.incoming.get(term.id)?.length ?? 0);
    const accepted = members.filter((term) => term.status === "accepted");
    const start = (accepted.length ? accepted : members).reduce((best, term) =>
      connections(term) > connections(best) ? term : best,
    );
    head.append(
      h("p", {}, "Start with ", termLink(app, start), start.status === "accepted" ? "" : " (" + start.status + ")"),
    );
  }
  if (!area.group && context.groups.length) {
    head.append(
      h("h2", {}, "Groups"),
      ...context.groups.map((name) =>
        h(
          "button",
          {
            class: "area-row",
            onclick: () => visit(context.id, name),
          },
          h("strong", {}, name),
          h("small", {}, plural(members.filter((t) => t.group === name).length, "term")),
          icon("next"),
        ),
      ),
    );
  }
  const terms = members.filter((t) => area.group || !t.group);
  if (terms.length) {
    head.append(
      h("h2", {}, area.group || !context.groups.length ? "Terms" : "Other terms"),
      ...terms.map((t) =>
        h(
          "div",
          { class: "area-row" },
          termLink(app, t),
          h("small", {}, t.status === "accepted" ? t.kind : t.status),
          icon("next"),
        ),
      ),
    );
  }
  if (area.group) {
    // Use Sentences to show the Term Relationships in and around the Group.
    const ids = new Set(members.map((t) => t.id));
    const within = [],
      crossing = [];
    for (const term of model.terms)
      for (const rel of term.relations) {
        const a = ids.has(term.id),
          b = rel.target && ids.has(rel.target);
        if (!a && !b) continue;
        (a && b ? within : crossing).push(h("p", {}, sentence(app, term, rel)));
      }
    if (within.length) head.append(h("h2", {}, "How they relate"), ...within);
    if (crossing.length)
      head.append(h("details", {}, h("summary", {}, "Outside this group (" + crossing.length + ")"), ...crossing));
  } else {
    // Every context this one is joined to, by the Context Map or by what its Terms use.
    const joined = [...crossingSummary(model).pairs.values()].filter((p) => p.a === context.id || p.b === context.id);
    const links = model.contextRelationships.filter(
      (r) =>
        (r.upstream === context.id || r.downstream === context.id) &&
        !joined.some(
          (p) => (p.a === r.upstream && p.b === r.downstream) || (p.a === r.downstream && p.b === r.upstream),
        ),
    );
    if (joined.length || links.length) head.append(h("h2", {}, "Connections"));
    for (const { a, b } of joined) {
      const other = a === context.id ? b : a;
      const { relationship, out, back } = crossingBetween(model, context.id, other);
      const summary = relationship ? relationshipSentence(app, relationship) : null;
      head.append(
        h(
          "details",
          {},
          h("summary", {}, homeName(app, other)),
          summary ? h("p", {}, summary.head) : h("p", {}, "The Context Map states no Context Relationship."),
          summary?.crossing && h("p", {}, linkTermNames(app, summary.crossing, [context.id, other])),
          h(
            "p",
            { class: "crossing-count" },
            homeName(app, context.id) + " to " + homeName(app, other) + ": " + crossingCount(out),
            h("br"),
            homeName(app, other) + " to " + homeName(app, context.id) + ": " + crossingCount(back),
          ),
          h("button", { class: "explore-neighbours", onclick: () => cross(context.id, other) }, "Show what crosses"),
        ),
      );
    }
    // An External System that has no Terms has no place on the map, and so no path to choose.
    for (const rel of links) {
      const other = rel.downstream === context.id ? rel.upstream : rel.downstream;
      const { head: summary, crossing } = relationshipSentence(app, rel);
      head.append(
        h(
          "details",
          {},
          h("summary", {}, homeName(app, other)),
          h("p", {}, summary),
          crossing && h("p", {}, linkTermNames(app, crossing, [context.id, other])),
        ),
      );
    }
    const questions = questionsOf(model, context.id);
    if (questions.length)
      head.append(h("h2", {}, "Open questions"), questionList(app, questions, { readIn: context.id }));
    const outside = outsideTermsOf(model, context.id);
    if (outside.length) {
      head.append(h("h2", {}, "From other contexts"));
      const sources = [...new Set(outside.map((use) => use.term.context))];
      for (const source of sources) {
        const taken = outside.filter((use) => use.term.context === source);
        head.append(
          h(
            "details",
            { class: "outside-terms" },
            h("summary", {}, homeName(app, source), h("small", {}, plural(taken.length, "term"))),
            ...taken.map((use) => outsideCard(app, context.id, use.term, null)),
          ),
        );
      }
    }
    if (context.source)
      head.append(h("p", { class: "area-source" }, sourceRef(app, context.source, { label: "Source" })));
  }
  return head;
}
