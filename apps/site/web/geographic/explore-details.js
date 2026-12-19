import { h } from "../dom.ts";
import { linkTermNames, plural, relationshipSentence, sentence, sourceRef, termLink } from "../ui.ts";
import { icon } from "./explore-icons.js";
export function areaDetails(app, area, visit) {
  const { model, ix } = app;
  const context = ix.contextsById.get(area.context);
  const members = model.terms.filter((t) => t.context === context.id && (!area.group || t.group === area.group));
  const head = h("section", { class: "area-details" });
  if (!area.group && context.summary)
    head.append(h("p", { class: "area-summary" }, linkTermNames(app, context.summary, [context.id])));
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
    // Groups have no authored description. Show the actual statements about their terms.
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
    const links = model.contextRelationships.filter((r) => r.upstream === context.id || r.downstream === context.id);
    if (links.length) head.append(h("h2", {}, "Connections"));
    for (const rel of links) {
      const other = rel.downstream === context.id ? rel.upstream : rel.downstream;
      const { head: summary, crossing } = relationshipSentence(app, rel);
      const name = ix.contextsById.get(other)?.name ?? model.externalSystems.find((e) => e.id === other)?.name ?? other;
      head.append(
        h(
          "details",
          {},
          h("summary", {}, name),
          h("p", {}, summary),
          crossing && h("p", {}, linkTermNames(app, crossing, [context.id, other])),
        ),
      );
    }
    if (context.source)
      head.append(h("p", { class: "area-source" }, sourceRef(app, context.source, { label: "Source" })));
  }
  return head;
}
