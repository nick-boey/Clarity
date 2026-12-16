// The History of the model: what is not yet committed, the terms that changed most, and every
// Revision, newest first, with its Model Changes as sentences.

import type { ModelChange, StoredRevision } from "@clarity/history/changes";
import { changeCounts, moveSentence } from "@clarity/viewing";
import type { App } from "../app.ts";
import { changeList, fold, revisionAnchor, shortHash, when } from "../changes.ts";
import { h } from "../dom.ts";
import type { Child } from "../dom.ts";
import { termHref } from "../graphs.ts";
import type { Past } from "../past.ts";
import { plural } from "../ui.ts";

/** A Revision with more changes than this shows them folded, so that one large commit does not swamp the page. */
const FOLD_ABOVE = 8;
/** How many Revisions are drawn before the reader asks for the rest. */
const SHOWN_AT_FIRST = 50;
const MOST_CHANGED = 10;

export function historyView(app: App): HTMLDivElement {
  const { model, past } = app;
  const page = (...body: Child[]): HTMLDivElement =>
    h(
      "div",
      { class: "view history" },
      h("p", { class: "eyebrow" }, h("a", { href: "#/" }, model.name), " / History"),
      h("h1", {}, "History"),
      body,
    );
  if (!past) return page(h("p", { class: "loading" }, "Reading the History…"));
  const { history } = past;
  if (!history) return page(h("p", { class: "lede" }, past.error ?? "The History could not be read."));

  const revisions = history.revisions.toReversed();
  const unreadable = revisions.filter((r) => r.unreadable).length;
  // A link to one Revision shows it, however far back it is.
  const at = app.route.query.get("at");
  const wanted = at ? revisions.findIndex((r) => revisionAnchor(r.commit) === at) : -1;
  const all = app.route.query.get("all") === "1" || wanted >= SHOWN_AT_FIRST;
  const shown = all ? revisions : revisions.slice(0, SHOWN_AT_FIRST);

  return page(
    h(
      "p",
      { class: "lede" },
      `${plural(revisions.length, "Revision")} on `,
      h("code", {}, history.branch),
      unreadable ? `, ${unreadable} of them Unreadable.` : ".",
    ),
    h(
      "p",
      { class: "hint" },
      "The History is read from Git. It follows the branch ",
      h("code", {}, history.branch),
      ", and every commit on it that changed the model’s files is a Revision.",
    ),
    history.shallow
      ? h(
          "p",
          { class: "notice plain" },
          "Only the newest commits of this repository were fetched, so the History starts later than it began.",
        )
      : null,
    notYetCommitted(app, past),
    mostChanged(app, past),
    h(
      "section",
      {},
      h("h2", {}, "Revisions ", h("span", { class: "tally" }, revisions.length)),
      h("p", { class: "hint" }, "Newest first. Each Revision says what changed in the model since the one before it."),
      revisions.length
        ? h(
            "div",
            { class: "entries" },
            shown.map((r) => revision(app, r)),
          )
        : h("p", { class: "empty" }, "No commit on this branch has changed the model’s files yet."),
      shown.length < revisions.length
        ? h(
            "p",
            { class: "more" },
            h(
              "a",
              { href: app.withQuery({ all: "1", at: null }), dataset: { keepScroll: "1" } },
              `Show all ${revisions.length} Revisions`,
            ),
          )
        : null,
    ),
  );
}

/** "2 terms redefined." */
const counts = (changes: ModelChange[]): string => `${changeCounts(changes)}.`.replace(/^./, (c) => c.toUpperCase());

/** Model Changes as sentences, folded when there are many. */
function changeBlock(app: App, list: ModelChange[], key: string, committed: boolean): Child {
  if (!list.length) return null;
  const sentences = changeList(app, list, { committed, key });
  return list.length <= FOLD_ABOVE ? sentences : fold(app, key, `All ${list.length} changes`, sentences);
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
      h(
        "article",
        { class: "entry revision uncommitted" },
        h("p", { class: "rule-help" }, counts(past.uncommitted)),
        changeBlock(app, past.uncommitted, "uncommitted", false),
      ),
    ),
  );
}

/** The terms now in the model with the most Model Changes. */
function mostChanged(app: App, past: Past): HTMLElement | null {
  const ranked = [...past.lineages.values()]
    .map((lineage) => ({
      lineage,
      term: lineage.term ? app.ix.termsById.get(past.idNow.get(lineage.term) ?? lineage.term) : undefined,
    }))
    .flatMap(({ lineage, term }) => (term ? [{ term, n: lineage.changes.length }] : []))
    .toSorted((a, b) => b.n - a.n || a.term.name.localeCompare(b.term.name))
    .slice(0, MOST_CHANGED);
  if (!ranked.length) return null;
  const contextName = (id: string): string => app.ix.contextsById.get(id)?.name ?? id;
  return h(
    "section",
    {},
    h("h2", {}, "Most changed"),
    h(
      "p",
      { class: "hint" },
      "The terms now in the model with the most Model Changes. Each opens the term’s Timeline.",
    ),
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
  );
}

/** One Revision: its commit, how many changes of each kind, and the changes. An Unreadable one says why instead. */
function revision(app: App, r: StoredRevision): HTMLElement {
  const { commit } = r;
  const id = revisionAnchor(commit);
  return h(
    "article",
    { class: ["entry revision", r.unreadable ? "unreadable" : null], id },
    h(
      "header",
      { class: "entry-head" },
      when(commit),
      h("h3", {}, commit.subject),
      r.unreadable
        ? h(
            "span",
            { class: "badge", title: "The Translator could not read the model’s files as this commit holds them." },
            "Unreadable",
          )
        : null,
      h(
        "span",
        { class: "entry-source revision-meta" },
        commit.author,
        " ",
        h("code", { class: "commit", title: commit.hash }, shortHash(commit)),
      ),
    ),
    r.unreadable
      ? h("p", { class: "rule-help" }, r.reason ?? "The Translator could not read the model’s files in full.")
      : [
          r.moved ? h("p", { class: "rule-help" }, moveSentence(r.moved)) : null,
          h("p", { class: "rule-help" }, counts(r.changes)),
          changeBlock(app, r.changes, id, true),
        ],
  );
}
