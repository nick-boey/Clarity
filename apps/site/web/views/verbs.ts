// Every verb the model's relations use, most used first, each with the relations it tells.
// It is the page to read when a team wants fewer verbs, used the same way each time.

import { verbs } from "@clarity/model";
import type { Relation, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { h } from "../dom.ts";
import { anchorId, contextLink, joinList, plural, sentence, sourceRef } from "../ui.ts";

export function verbsView(app: App): HTMLDivElement {
  const { model } = app;
  const list = verbs(model);
  const total = list.reduce((n, v) => n + v.uses, 0);
  const once = list.filter((v) => v.uses === 1).length;
  const told = (verb: string): { term: Term; relation: Relation }[] =>
    model.terms.flatMap((term) =>
      term.relations.filter((r) => r.verb === verb).map((relation) => ({ term, relation })),
    );

  return h(
    "div",
    { class: "view verbs" },
    h("p", { class: "eyebrow" }, h("a", { href: "#/" }, model.name), " / Verbs"),
    h("h1", {}, "Verbs"),
    h(
      "p",
      { class: "lede" },
      list.length
        ? `${plural(list.length, "verb")} tell ${plural(total, "term relationship")}. ${once} ${once === 1 ? "is" : "are"} used once.`
        : "No term relationship in this model is told by a verb.",
    ),
    list.length
      ? h(
          "p",
          { class: "hint" },
          "A verb is the model's own word for how one term is related to another. Where two verbs say the same thing, settle on one: fewer verbs, used the same way each time, make a model easier to read.",
        )
      : null,
    list.map((v) =>
      h(
        "section",
        { class: "rule" },
        h("h3", { id: anchorId(`verb-${v.verb}`) }, v.verb, " ", h("span", { class: "tally" }, v.uses)),
        v.similar.length
          ? h(
              "p",
              { class: "rule-help" },
              "Turns on the same word as ",
              joinList(
                v.similar.map((s) =>
                  h("a", { href: app.withQuery({ at: anchorId(`verb-${s}`) }), dataset: { keepScroll: "1" } }, s),
                ),
              ),
              ".",
            )
          : null,
        h(
          "ul",
          { class: "reading-list" },
          told(v.verb).map(({ term, relation }) =>
            h(
              "li",
              {},
              h(
                "div",
                { class: "reading-row" },
                sentence(app, term, relation),
                h(
                  "span",
                  { class: "reading-meta" },
                  h("span", { class: "sentence-from" }, "from ", contextLink(app, term.context)),
                  sourceRef(app, relation.source ?? term.source),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
