import { h, frag } from "../dom.ts";
import { changeLine } from "../changes.ts";
import { termsOfChange } from "../past.ts";
import { termLink } from "../ui.ts";
export function changesByTerm(app) {
  const byId = new Map();
  for (const change of app.past?.uncommitted ?? []) {
    for (const { term } of termsOfChange(change)) {
      if (!byId.has(term)) byId.set(term, []);
      byId.get(term).push(change);
    }
  }
  return byId;
}
export function changeKind(t, changes) {
  if (changes?.some((c) => c.kind === "term-added")) return "added";
  if (changes?.length) return "amended";
  return t.status === "proposed" ? "proposal" : t.status === "deprecated" ? "deprecated" : "";
}
export function impact(app, term, notes, changes) {
  const query = app.route.query;
  const why = notes ? query.get("why") : null;
  const decision = notes ? query.get("decision") : null;
  const links = new Set();
  for (const r of term.relations) {
    const target = app.ix.termsById.get(r.target ?? "");
    if (target && target !== term) links.add(target);
  }
  for (const incoming of app.ix.incoming.get(term.id) ?? []) if (incoming.from !== term) links.add(incoming.from);
  if (!links.size && !why && !decision && !changes?.length) return null;
  return h(
    "div",
    { class: "handover" },
    why ? h("p", {}, h("strong", {}, "Why this change"), why) : null,
    decision ? h("p", {}, h("strong", {}, "Decision needed"), decision) : null,
    changes?.map((c, i) =>
      c.kind === "term-redefined"
        ? h("p", { class: "old-definition" }, h("strong", {}, "Previous definition"), c.from.replaceAll("**", ""))
        : h(
            "div",
            { class: "change-fact" },
            changeLine(app, c, {
              committed: false,
              self: term.id,
              key: "explore-" + term.id + "-" + i,
            }),
          ),
    ),
    links.size
      ? h(
          "div",
          { class: "affected" },
          h("strong", {}, "Directly related"),
          [...links].map((other, i) => frag(i ? ", " : "", termLink(app, other))),
        )
      : null,
  );
}
