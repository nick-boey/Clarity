// Search over term names, the words to avoid, and definitions. Looking up a word the model says
// to avoid leads to the term to use instead, and says so.

import type { Model, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { h, frag } from "../dom.ts";
import { contextHref, termHref } from "../graphs.ts";
import { avoidLine, contextLink, kindBadge, plural, prose, statusBadge, termLink } from "../ui.ts";

/** What a match was found in. */
type Why = "name" | "avoid" | "definition";

/** One term a search found, and how. */
export interface SearchResult {
  term: Term;
  /** How good the match is. A higher score comes first. */
  score: number;
  why: Why | null;
  /** The word to avoid that matched, when that is what was found. */
  avoided: string | null;
}

const fold = (text: string): string => text.normalize("NFKD").toLowerCase().trim();
const wordStart = (hay: string, q: string): boolean =>
  new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(hay);

/** Ranked matches for a query: exact names first, then words to avoid, then names in part, then definitions. */
export function searchModel(model: Model, query: string): SearchResult[] {
  const q = fold(query);
  if (!q) return [];
  const tokens = q.split(/\s+/);
  const results: SearchResult[] = [];
  for (const term of model.terms) {
    const name = fold(term.name);
    const definition = fold(term.definition.replace(/\*\*/g, ""));
    let score = 0;
    let why: Why | null = null;
    let avoided: string | null = null;
    if (name === q) [score, why] = [100, "name"];
    else if (name.startsWith(q)) [score, why] = [80, "name"];
    else if (wordStart(name, q)) [score, why] = [70, "name"];
    else if (name.includes(q)) [score, why] = [60, "name"];
    for (const word of term.avoid) {
      const w = fold(word);
      const s = w === q ? 95 : w.startsWith(q) ? 65 : w.includes(q) && q.length >= 3 ? 50 : 0;
      if (s > score) [score, why, avoided] = [s, "avoid", word];
    }
    if (!score && q.length >= 2) {
      if (definition.includes(q)) [score, why] = [wordStart(definition, q) ? 25 : 20, "definition"];
      else if (tokens.length > 1 && tokens.every((t) => `${name} ${definition}`.includes(t)))
        [score, why] = [10, "definition"];
    }
    if (!score) continue;
    if (term.status === "deprecated") score -= 2;
    results.push({ term, score, why, avoided });
  }
  results.sort((a, b) => b.score - a.score || a.term.name.localeCompare(b.term.name));
  return results;
}

/** The text with every occurrence of the query marked. */
function marked(text: string, query: string): DocumentFragment {
  const q = fold(query);
  const out = frag();
  const lower = text.toLowerCase();
  let cursor = 0;
  let at = q ? lower.indexOf(q) : -1;
  while (at >= 0) {
    out.append(text.slice(cursor, at), h("mark", {}, text.slice(at, at + q.length)));
    cursor = at + q.length;
    at = lower.indexOf(q, cursor);
  }
  out.append(text.slice(cursor));
  return out;
}

export function searchView(app: App): HTMLDivElement {
  const { model, ix } = app;
  const query = app.route.query.get("q") ?? "";
  const results = searchModel(model, query);
  const contexts = query.trim()
    ? model.contexts.filter((c) => fold(c.name).includes(fold(query)) || fold(c.id) === fold(query))
    : [];

  return h(
    "div",
    { class: "view search-view" },
    h("p", { class: "eyebrow" }, h("a", { href: "#/" }, model.name), " / Search"),
    h("h1", {}, query.trim() ? frag("Results for “", query.trim(), "”") : "Search"),
    !query.trim()
      ? h("p", { class: "lede" }, "Type a term, a word you would normally use, or a phrase from a definition.")
      : null,
    query.trim() && !results.length && !contexts.length
      ? h(
          "p",
          { class: "empty" },
          "No term, word to avoid or definition matches. If the business uses this word, the model may be missing a term.",
        )
      : null,
    results.length
      ? h("p", { class: "hint" }, plural(results.length, "term"), ". Press Enter to open the first.")
      : null,
    h(
      "ol",
      { class: "results" },
      results.map(({ term, why, avoided }) => {
        const next = term.replacedBy ? ix.termsById.get(term.replacedBy) : null;
        return h(
          "li",
          { class: ["result", `by-${why}`] },
          why === "avoid"
            ? h(
                "p",
                { class: "say-instead" },
                "“",
                marked(avoided ?? "", query),
                "” is a word to avoid in ",
                contextLink(app, term.context),
                ". Say ",
                h("a", { class: "term-link strong", href: termHref(term.id) }, term.name),
                " instead.",
              )
            : null,
          h(
            "div",
            { class: "result-head" },
            h(
              "a",
              {
                class: ["result-name", "term-link", term.status !== "accepted" ? term.status : null],
                href: termHref(term.id),
              },
              why === "name" ? marked(term.name, query) : term.name,
            ),
            kindBadge(term.kind),
            statusBadge(term.status),
            h(
              "span",
              { class: "entry-context" },
              "in ",
              contextLink(app, term.context),
              term.group ? ` · ${term.group}` : null,
            ),
          ),
          term.status === "deprecated"
            ? h(
                "p",
                { class: "replacement" },
                next
                  ? frag("Deprecated. Say ", termLink(app, next, { from: term.context }), " instead.")
                  : "Deprecated, and no term is named to use instead.",
              )
            : null,
          h(
            "p",
            { class: "definition" },
            why === "definition" ? marked(term.definition.replace(/\*\*/g, ""), query) : prose(app, term),
          ),
          why === "avoid" ? null : avoidLine(term),
        );
      }),
    ),
    contexts.length
      ? h(
          "section",
          {},
          h("h2", {}, "Contexts"),
          h(
            "ul",
            { class: "plain" },
            contexts.map((c) =>
              h(
                "li",
                {},
                h("a", { class: "context-link", href: contextHref(c.id) }, c.name),
                h("span", { class: "muted" }, ` — ${c.summary}`),
              ),
            ),
          ),
        )
      : null,
  );
}
