// Compare the Verbs a team uses and read their Sentences in the originating Bounded Context.
import { verbs } from "@clarity/model";
import type { App } from "../app.ts";
import { fold } from "../changes.ts";
import { h } from "../dom.ts";
import { icon } from "../geographic/explore-icons.js";
import { picker } from "../geographic/explore-picker.js";
import { claim } from "../reading.ts";
import { pageHeading, anchorId, joinList, plural } from "../ui.ts";

const verbId = (verb: string) => anchorId("verb-" + verb);

export function verbsView(app: App): HTMLDivElement {
  const { model, route } = app;
  const list = verbs(model);
  const page = h("div", { class: "view verbs" }, pageHeading(app, "Verbs"));
  if (!list.length) {
    page.append(
      h(
        "p",
        { class: "lede" },
        "No Verbs yet. Add a Term Relationship under a Term in the glossary, for example “- _delivers_: exactly one **Order**”. The Verb and its Sentence will appear here.",
      ),
    );
    return page;
  }

  const search = h("input", {
    type: "search",
    "aria-label": "Search Verbs",
    placeholder: "Search Verbs",
    value: route.query.get("q") ?? "",
  });
  const sort = picker(
    null,
    "Sort by",
    [
      { value: "uses", text: "Most used" },
      { value: "name", text: "A–Z" },
    ],
    route.query.get("sort") === "name" ? "name" : "uses",
  );
  const from = route.query.get("from");
  const context = picker(
    null,
    "Bounded Context",
    [
      { value: "", text: "All contexts" },
      ...[...model.contexts, ...model.externalSystems.filter((x) => x.groups.length)]
        .map((c) => ({ value: c.id, text: c.name }))
        .toSorted((a, b) => a.text.localeCompare(b.text)),
    ],
    from && app.ix.homesById.has(from) ? from : "",
  );
  const summary = h("p", { class: "lede", role: "status" });
  const results = h("div", {});
  page.append(
    summary,
    h("div", { class: "page-filters" }, h("label", { class: "find-box" }, icon("search"), search), sort, context),
    results,
  );

  function draw(at: string | null) {
    const q = search.value.trim().toLowerCase();
    const source = context.dataset.value;
    const byName = sort.dataset.value === "name";
    const matches = list
      .filter((v) => v.verb.toLowerCase().includes(q))
      .map((v) => ({ ...v, uses: source ? (v.contexts[source] ?? 0) : v.uses }))
      .filter((v) => v.uses)
      .toSorted((a, b) => (byName ? 0 : b.uses - a.uses) || a.verb.localeCompare(b.verb));
    const total = matches.reduce((n, v) => n + v.uses, 0);
    const once = matches.filter((v) => v.uses === 1).length;
    const frequency = once && matches.length > 1 ? ` ${once} ${once === 1 ? "is" : "are"} used once.` : "";
    summary.textContent = matches.length
      ? `${plural(matches.length, "Verb")} across ${plural(total, "Term Relationship")}.${frequency}`
      : "No matching Verbs. Try another search or Bounded Context.";
    const linked = matches.find((v) => verbId(v.verb) === at);
    const visible = new Set(matches.map((v) => v.verb));
    results.className = matches.length ? "entries" : "";
    results.replaceChildren(
      ...matches.map((v, index) => {
        const id = verbId(v.verb);
        const row = fold(
          app,
          id,
          [h("span", {}, v.verb), h("span", { class: "row-meta" }, plural(v.uses, "use"))],
          () => {
            const similar = v.similar.filter((s) => visible.has(s));
            return [
              similar.length
                ? h(
                    "p",
                    { class: "rule-help" },
                    "Turns on the same word as ",
                    joinList(similar.map((s) => h("a", { href: app.withQuery({ at: verbId(s) }) }, s))),
                    ".",
                  )
                : null,
              h(
                "ul",
                { class: "reading-list" },
                model.terms.flatMap((term) =>
                  source && term.context !== source
                    ? []
                    : term.relations
                        .filter((r) => r.verb === v.verb)
                        .map((r) => claim(app, term, r, { from: term.context, foldHistory: true })),
                ),
              ),
            ];
          },
          "fold-row verb",
          linked ? linked === v : index === 0 ? "initial" : false,
        );
        row.id = id;
        return row;
      }),
    );
  }

  function update() {
    // Keep the controls mounted while typing, and restore the filter on Back or a live redraw.
    app.replaceQuery({
      q: search.value || null,
      sort: sort.dataset.value === "name" ? "name" : null,
      from: context.dataset.value || null,
      at: null,
    });
    draw(null);
  }
  search.addEventListener("input", update);
  sort.addEventListener("change", update);
  context.addEventListener("change", update);
  // Refresh the Sentences without closing an open picker or taking focus from search.
  page.addEventListener("pastready", () => draw(app.route.query.get("at")));
  draw(route.query.get("at"));
  return page;
}
