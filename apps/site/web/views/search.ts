// Search over term names, the words to avoid, and definitions. Looking up a word the model says
// to avoid leads to the term to use instead, and says so.

import type { Model, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { fold as disclosure } from "../changes.ts";
import { h, frag } from "../dom.ts";
import { icon } from "../geographic/explore-icons.js";
import { contextHref, termHref } from "../graphs.ts";
import { pageHeading, avoidLine, contextLink, kindBadge, plural, prose, statusBadge, termLink } from "../ui.ts";

/** What a match was found in. */
type Why = "former" | "place" | "name" | "avoid" | "definition";

/** One term a search found, and how. */
export interface SearchResult {
  term: Term;
  /** How good the match is. A higher score comes first. */
  score: number;
  why: Why | null;
  /** The former name or word to avoid that matched. */
  avoided: string | null;
}

const fold = (text: string): string => text.normalize("NFKD").toLowerCase().trim();
const wordStart = (hay: string, q: string): boolean =>
  new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(hay);

/** Ranked matches for a query: exact names first, then words to avoid, then names in part, then definitions. */
export function searchModel(model: Model, query: string, { definitions = true } = {}): SearchResult[] {
  const q = fold(query);
  if (!q) return [];
  const tokens = q.split(/\s+/);
  const contexts = new Map([...model.contexts, ...model.externalSystems].map((c) => [c.id, c.name]));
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
    const former = term.renamedFrom.find((r) => fold(r.name).includes(q));
    if (former && score < 60) [score, why, avoided] = [55, "former", former.name];
    if (!score) {
      const place = fold(
        [
          name,
          contexts.get(term.context),
          term.group,
          term.kind,
          term.status,
          ...term.avoid,
          ...term.renamedFrom.map((r) => r.name),
        ].join(" "),
      );
      if (tokens.every((token) => place.includes(token))) [score, why] = [40, "place"];
    }
    if (!score && definitions && q.length >= 2) {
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

/** Keep the search hit in view even if it occurs late in a long definition. */
function excerpt(text: string, query: string) {
  const match = query ? text.toLowerCase().indexOf(query) : -1;
  const length = Math.max(90, query.length + 48);
  if (text.length <= length) return text;
  const offset = Math.max(0, Math.min(match - 32, text.length - length));
  const start = offset ? Math.max(offset - 12, text.lastIndexOf(" ", offset) + 1) : 0;
  const limit = offset + length;
  if (limit >= text.length) return (start ? "…" : "") + text.slice(start);
  const boundary = text.lastIndexOf(" ", limit);
  const end = boundary > Math.max(start, match + query.length - 1) ? boundary : limit;
  return (start ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
}

function definitionPreview(app: App, term: Term, why: Why | null, query: string) {
  const full = prose(app, term);
  const text = full.textContent ?? "";
  const hit = why === "definition" ? fold(query) : "";
  const preview = excerpt(text, hit);
  const body = h("div", { class: "result-definition" });
  const details = why === "avoid" ? null : avoidLine(term);
  const showFull = () =>
    body.replaceChildren(
      h("p", { class: "definition" }, hit ? marked(text, query) : full.cloneNode(true)),
      ...(details ? [details.cloneNode(true)] : []),
    );
  if (preview === text && !details) {
    showFull();
    return { body, toggle: null };
  }
  const key = JSON.stringify(["search", fold(query), term.id]);
  const toggle = h("button", { type: "button", class: "preview-toggle" });
  const show = (expanded: boolean) => {
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.replaceChildren(
      expanded ? "Show less" : "Show more",
      h("span", { class: "visually-hidden" }, " for " + term.name),
      icon("down"),
    );
    if (expanded) showFull();
    else body.replaceChildren(h("p", { class: "definition excerpt" }, hit ? marked(preview, query) : preview));
  };
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") !== "true";
    app.unfolded.set(key, expanded);
    show(expanded);
  });
  show(app.unfolded.get(key) ?? fold(term.name) === fold(query));
  return { body, toggle };
}

export function searchView(app: App): HTMLDivElement {
  const { model, ix } = app;
  const query = app.route.query.get("q") ?? "";
  const results = searchModel(model, query);
  const contexts = query.trim()
    ? [...model.contexts, ...model.externalSystems.filter((x) => x.groups.length)].filter(
        (c) => fold(c.name).includes(fold(query)) || fold(c.id) === fold(query),
      )
    : [];

  const group = (title: string, rows: SearchResult[], definitions = false) => {
    if (!rows.length) return null;
    const heading = h("h2", {}, title, " ", h("span", { class: "tally" }, rows.length));
    const list = () =>
      h(
        "ol",
        { class: "results" },
        rows.map(({ term, why, avoided }) => {
          const next = term.replacedBy ? ix.termsById.get(term.replacedBy) : null;
          const { body, toggle } = definitionPreview(app, term, why, query);
          return h(
            "li",
            { class: ["result", `by-${why}`] },
            why === "former" ? h("p", { class: "say-instead" }, "Formerly ", marked(avoided ?? "", query)) : null,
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
              toggle,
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
            body,
          );
        }),
      );
    return h(
      "section",
      { class: "matches" },
      definitions
        ? disclosure(
            app,
            "definitions-" + fold(query),
            heading,
            list,
            "definition-matches",
            rows.length === results.length && !contexts.length ? "initial" : false,
          )
        : [heading, list()],
    );
  };
  return h(
    "div",
    { class: "view search-view" },
    pageHeading(app, query.trim() ? frag("Results for “", query.trim(), "”") : "Search"),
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
    group(
      "Matching terms",
      results.filter((r) => r.why !== "definition" && r.why !== "place"),
    ),
    group(
      "Context, group, kind or status",
      results.filter((r) => r.why === "place"),
    ),
    group(
      "In definitions",
      results.filter((r) => r.why === "definition"),
      true,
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
