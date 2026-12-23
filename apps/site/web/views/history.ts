// The History of the model: what is not yet committed, the terms that changed most, and every
// Revision, newest first, with its Model Changes as sentences.

import type { ModelChange, StoredRevision } from "@clarity/history/changes";
import { changeCounts, moveSentence } from "@clarity/viewing";
import type { App } from "../app.ts";
import { changeList, day, fold, revisionAnchor, shortHash, when } from "../changes.ts";
import { append, h } from "../dom.ts";
import { icon } from "../geographic/explore-icons.js";
import { historyFilters } from "../history-filters.ts";
import { historyRange } from "../history-range.ts";
import { termOfLineage, termsOfChange } from "../past.ts";
import type { Term } from "@clarity/model";
import type { Child } from "../dom.ts";
import { termHref } from "../graphs.ts";
import type { Past } from "../past.ts";
import { pageHeading, plural } from "../ui.ts";

/** A Revision with more changes than this shows them folded, so that one large commit does not swamp the page. */
const FOLD_ABOVE = 8;
/** How many Revisions are drawn before the reader asks for the rest. */
const SHOWN_AT_FIRST = 50;
const MOST_CHANGED = 10;

export function historyView(app: App, linkedHistory?: URLSearchParams): HTMLDivElement {
  const { past } = app;
  const page = (...body: Child[]): HTMLDivElement =>
    h("div", { class: "view history" }, pageHeading(app, "History"), body);
  if (!past) return page(h("p", { class: "loading" }, "Reading the History…"));
  const { history } = past;
  if (!history) return page(h("p", { class: "lede" }, past.error ?? "The History could not be read."));

  const revisions = history.revisions.toReversed();
  const unreadable = revisions.filter((r) => r.unreadable).length;
  const view = page(
    h(
      "p",
      { class: "lede" },
      `${plural(revisions.length, "Revision")} on `,
      h("code", {}, history.branch),
      unreadable ? `, ${unreadable} of them Unreadable.` : ".",
    ),
    history.shallow
      ? h(
          "p",
          { class: "notice plain" },
          "Only the newest commits of this repository were fetched, so the History starts later than it began.",
        )
      : null,
  );
  // The map keeps its own Selection in the address. Do not replace it with History filters.
  const inPage = app.route.parts[0] === "history";
  const query = inPage ? app.route.query : (linkedHistory ?? new URLSearchParams());
  if (!revisions.length) {
    const pending = h("div", { class: "history-results" });
    const filters = historyFilters(app, past, query, drawPending);
    function drawPending() {
      if (!past) return;
      pending.replaceChildren();
      append(pending, [notYetCommitted(app, { ...past, uncommitted: past.uncommitted.filter(filters.matches) })]);
    }
    drawPending();
    append(view, [
      past.uncommitted.length ? h("div", { class: "history-tools island" }, filters.element, pending) : pending,
      h("p", { class: "empty" }, "No commit on this branch has changed the model’s files yet."),
    ]);
    return view;
  }

  const range = historyRange(
    revisions,
    query,
    () => show(true),
    (id) => app.ix.homesById.get(id)?.name ?? id,
  );
  const filters = historyFilters(app, past, query, () => scope(true));
  const results = h("div", { class: "history-results" });
  const status = h("span", { role: "status", class: "tally" });
  const heading = h("h2", {}, "Revisions ", status);
  const newest = revisions.reduce((latest, r) => (day(r.commit) > latest ? day(r.commit) : latest), "");
  let scoped: StoredRevision[] = [];
  let all = query.get("all") === "1";
  const at = query.get("at");
  view.append(h("div", { class: "history-tools island" }, filters.element, range.element), results);
  function scope(update: boolean) {
    scoped = revisions.flatMap((r) => {
      const changes = filters.active ? r.changes.filter(filters.matches) : r.changes;
      if (filters.active && !changes.length) return [];
      return [{ ...r, changes }];
    });
    range.scope(scoped);
    show(update);
  }
  function show(update: boolean) {
    if (!past) return;
    if (update) {
      all = false;
      if (inPage)
        app.replaceQuery({ ...filters.query, from: range.from, to: range.to, at: null, all: null, range: null });
    }
    const entries = scoped.filter((r) => day(r.commit) >= range.from && day(r.commit) <= range.to);
    const wanted = !update && at ? entries.findIndex((r) => revisionAnchor(r.commit) === at) : -1;
    const shown = all || wanted >= SHOWN_AT_FIRST ? entries : entries.slice(0, SHOWN_AT_FIRST);
    status.textContent = String(entries.length);
    const list = h(
      "section",
      { class: "matching-revisions" },
      heading,
      entries.length
        ? h(
            "div",
            { class: "entries" },
            shown.map((r) => revision(app, r)),
          )
        : h(
            "p",
            { class: "empty" },
            scoped.length
              ? "No matching Revisions in these dates. Try All dates."
              : "No Revisions match these filters.",
          ),
      shown.length < entries.length
        ? h(
            "p",
            { class: "more" },
            h(
              "a",
              {
                href: inPage ? app.withQuery({ all: "1", from: range.from, to: range.to, at: null }) : "#/history",
                dataset: { keepScroll: "1" },
                onclick: (e: Event) => {
                  e.preventDefault();
                  all = true;
                  if (inPage) app.replaceQuery({ all: "1", from: range.from, to: range.to, at: null });
                  show(false);
                },
              },
              `Show all ${entries.length} Revisions`,
            ),
          )
        : null,
    );
    results.replaceChildren();
    append(results, [
      range.to === newest
        ? notYetCommitted(app, { ...past, uncommitted: past.uncommitted.filter(filters.matches) })
        : null,
      mostChanged(app, past, entries),
      list,
    ]);
  }
  scope(false);
  return view;
}

/** "2 terms redefined." */
const counts = (changes: ModelChange[]): string => `${changeCounts(changes)}.`.replace(/^./, (c) => c.toUpperCase());

/** Model Changes as sentences, folded when there are many. */
function changeBlock(app: App, list: ModelChange[], key: string, committed: boolean): Child {
  if (!list.length) return null;
  const sentences = () => changeList(app, list, { committed, key });
  return list.length <= FOLD_ABOVE
    ? sentences()
    : [
        h("p", { class: "change-counts" }, counts(list)),
        fold(app, key, `All ${list.length} changes`, sentences, "all-changes"),
      ];
}

/** What the Working Copy changes and is not yet committed, or why that could not be worked out. */
function notYetCommitted(app: App, past: Past): HTMLElement | null {
  if (past.uncommittedError) {
    return h("section", {}, h("h2", {}, "Not yet committed"), h("p", { class: "notice plain" }, past.uncommittedError));
  }
  if (!past.uncommitted.length) return null;
  return h(
    "section",
    {},
    h("h2", {}, "Not yet committed ", h("span", { class: "tally" }, past.uncommitted.length)),
    h("p", { class: "hint" }, "What the Working Copy changes since the newest commit."),
    h(
      "div",
      { class: "entries" },
      h("article", { class: "entry revision uncommitted" }, changeBlock(app, past.uncommitted, "uncommitted", false)),
    ),
  );
}

/** The terms now in the model with the most Model Changes. */
function mostChanged(app: App, past: Past, entries: StoredRevision[]): HTMLElement | null {
  const totals = new Map<Term, number>();
  for (const r of entries)
    for (const change of r.changes) {
      for (const { lineage } of termsOfChange(change)) {
        const term = termOfLineage(app, past, lineage);
        if (term) totals.set(term, (totals.get(term) ?? 0) + 1);
      }
    }
  const ranked = [...totals]
    .map(([term, n]) => ({ term, n }))
    .toSorted((a, b) => b.n - a.n || a.term.name.localeCompare(b.term.name))
    .slice(0, MOST_CHANGED);
  if (!ranked.length) return null;
  const contextName = (id: string): string => app.ix.homesById.get(id)?.name ?? id;
  return fold(
    app,
    "most-changed",
    "Most changed",
    () =>
      h(
        "ol",
        { class: "jump most-changed" },
        ranked.map(({ term, n }) =>
          h(
            "li",
            {},
            h(
              "a",
              {
                class: "jump-item",
                href: `${termHref(term.id)}?at=timeline`,
                title: `${term.name} in ${contextName(term.context)}`,
              },
              h("span", { class: "jump-n" }, n),
              h("span", { class: "visually-hidden" }, n === 1 ? " change: " : " changes: "),
              term.name,
              // A name that several contexts define says which one is meant.
              app.sharedNames.has(term.name.toLowerCase())
                ? h("span", { class: "muted" }, `(${contextName(term.context)})`)
                : null,
            ),
          ),
        ),
      ),
    "history-most",
  );
}

/** Lead with the matching Model Changes. The commit may be about an unrelated Term. */
function revision(app: App, r: StoredRevision): HTMLElement {
  const { commit } = r;
  const id = revisionAnchor(commit);
  return h(
    "article",
    { class: ["entry revision", r.unreadable && "unreadable"], id },
    when(commit),
    h(
      "div",
      { class: "revision-changes" },
      r.unreadable
        ? [
            h("span", { class: "badge" }, "Unreadable"),
            h("p", { class: "rule-help" }, r.reason ?? "The Translator could not read the model’s files in full."),
          ]
        : [
            r.moved ? h("p", { class: "change-counts" }, moveSentence(r.moved)) : null,
            !r.moved && !r.changes.length ? h("p", { class: "change-counts" }, counts(r.changes)) : null,
            changeBlock(app, r.changes, id, true),
          ],
    ),
    fold(
      app,
      id + "|commit",
      [
        icon("history"),
        "Commit details",
        h("span", { class: "visually-hidden" }, " for " + day(commit) + " " + shortHash(commit)),
      ],
      () =>
        h(
          "div",
          { class: "revision-meta" },
          h("strong", {}, commit.subject),
          h("span", {}, commit.author, " · ", h("code", { class: "commit", title: commit.hash }, shortHash(commit))),
        ),
      "commit-details",
    ),
  );
}
