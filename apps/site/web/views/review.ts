// The queue of things that need a person: what is proposed, what is deprecated, what the lint rules
// found, and the names that mean different things in different contexts.

import type { Finding, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { h, frag } from "../dom.ts";
import type { Child } from "../dom.ts";
import {
  anchorId,
  avoidLine,
  contextLink,
  finding,
  joinList,
  kindBadge,
  plural,
  prose,
  ruleHelp,
  sentence,
  sourceRef,
  statusBadge,
  termEntry,
  termLink,
} from "../ui.ts";

/** One part of the Review page: its title, how many things it holds, the tone it is shown in and what draws it. */
type Section = [title: string, n: number, tone: string, body: () => Child];

export function reviewView(app: App): HTMLDivElement {
  const { model, data } = app;
  const unreviewed = model.terms.filter((t) => t.status === "unreviewed");
  const proposed = model.terms.filter((t) => t.status === "proposed");
  const deprecated = model.terms.filter((t) => t.status === "deprecated");
  const errors = data.diagnostics.filter((d) => d.severity === "error");
  const warnings = data.diagnostics.filter((d) => d.severity === "warning" && d.code !== "orphan-term");
  const orphans = data.diagnostics.filter((d) => d.code === "orphan-term");
  const shared = [...app.sharedNames.values()];
  const notes = data.diagnostics.filter(
    (d) => d.severity === "info" && !["proposed-term", "shared-name"].includes(d.code),
  );

  const all: Section[] = [
    ["Errors", errors.length, "error", () => byRule(app, errors)],
    ["Unreviewed terms", unreviewed.length, "proposed", () => proposedSection(app, unreviewed)],
    ["Proposed terms", proposed.length, "proposed", () => proposedSection(app, proposed)],
    ["Deprecated terms", deprecated.length, "deprecated", () => deprecatedSection(app, deprecated)],
    ["Warnings", warnings.length, "warning", () => byRule(app, warnings)],
    ["Orphan terms", orphans.length, "warning", () => orphanSection(app, orphans)],
    ["Shared names", shared.length, "info", () => sharedSection(app, shared)],
    ["Notes", notes.length, "info", () => byRule(app, notes)],
  ];
  const sections = all.filter(([, n]) => n > 0);

  const intro: Record<string, string> = {
    Errors:
      "The model contradicts itself or points at something that is not there. Fix these first: other views may be incomplete until they are.",
    "Unreviewed terms":
      "Terms brought in by Migrate in the words of an older glossary. Nobody has considered them yet: a Review takes each through with a person who owns the domain.",
    "Proposed terms":
      "Terms somebody (often an agent) has suggested. Each needs a person to say: yes, we use this word and this is what it means; or no.",
    "Deprecated terms":
      "Words the model says are no longer to be used. Check that each names its replacement and that nothing still leans on it.",
    Warnings: "Things that are allowed but usually mean the model and the business have drifted apart.",
    "Orphan terms": ruleHelp("orphan-term"),
    "Shared names":
      "The same word defined in more than one context. Read the meanings side by side: each should be deliberately different.",
    Notes: "For information.",
  };

  return h(
    "div",
    { class: "view review" },
    h("p", { class: "eyebrow" }, h("a", { href: "#/" }, model.name), " / Review"),
    h("h1", {}, "Review"),
    h(
      "p",
      { class: "lede" },
      sections.length
        ? "What the model needs a person to decide."
        : "Nothing is waiting for a decision: no proposed or deprecated terms, and the lint rules found nothing.",
    ),
    sections.length
      ? h(
          "nav",
          { class: "jump", "aria-label": "Sections" },
          sections.map(([title, n, tone]) =>
            h(
              "a",
              {
                class: `jump-item ${tone}`,
                href: app.withQuery({ at: anchorId(title) }),
                dataset: { keepScroll: "1" },
              },
              h("span", { class: "jump-n" }, n),
              title,
            ),
          ),
        )
      : null,
    sections.map(([title, n, tone, body]) =>
      h(
        "section",
        { class: `review-section ${tone}` },
        h("h2", { id: anchorId(title) }, title, " ", h("span", { class: "tally" }, n)),
        h("p", { class: "hint" }, intro[title]),
        body(),
      ),
    ),
  );
}

function proposedSection(app: App, terms: Term[]): HTMLDivElement {
  return h(
    "div",
    { class: "entries" },
    terms.map((t) => termEntry(app, t, { showContext: true })),
  );
}

function deprecatedSection(app: App, terms: Term[]): HTMLDivElement {
  const { ix } = app;
  return h(
    "div",
    { class: "entries" },
    terms.map((t) => {
      const next = t.replacedBy ? ix.termsById.get(t.replacedBy) : null;
      const users = [
        ...new Set([...(ix.incoming.get(t.id) ?? []).map((i) => i.from), ...(ix.mentionedBy.get(t.id) ?? [])]),
      ].filter((u) => u.status !== "deprecated" && u !== next);
      return h(
        "article",
        { class: "entry deprecated" },
        h(
          "header",
          { class: "entry-head" },
          h(
            "h4",
            { class: "swap" },
            termLink(app, t),
            h("span", { class: "swap-arrow", "aria-label": "is replaced by" }, "→"),
            next ? termLink(app, next, { from: t.context }) : h("span", { class: "missing" }, "no replacement named"),
          ),
          h("span", { class: "entry-context" }, "in ", contextLink(app, t.context)),
          h("span", { class: "entry-source" }, sourceRef(app, t.source, { context: 8 })),
        ),
        h("p", { class: "definition" }, prose(app, t)),
        users.length
          ? h(
              "p",
              { class: "still-used" },
              "Still used by ",
              joinList(users.map((u) => termLink(app, u, { from: t.context }))),
              ".",
            )
          : h("p", { class: "muted small" }, "No current term relates to it or mentions it."),
      );
    }),
  );
}

function byRule(app: App, diagnostics: Finding[]): HTMLDivElement[] {
  const groups = new Map<string, Finding[]>();
  for (const d of diagnostics) groups.set(d.code, [...(groups.get(d.code) ?? []), d]);
  return [...groups].map(([code, list]) =>
    h(
      "div",
      { class: "rule" },
      h("h3", { id: anchorId(`rule-${code}`) }, h("code", {}, code), " ", h("span", { class: "tally" }, list.length)),
      h("p", { class: "rule-help" }, ruleHelp(code)),
      h(
        "div",
        { class: "findings" },
        list.map((d) => finding(app, d, { showTerm: true, showCode: false })),
      ),
    ),
  );
}

function orphanSection(app: App, diagnostics: Finding[]): DocumentFragment {
  const termOf = (d: Finding): Term | undefined => (d.term ? app.ix.termsById.get(d.term) : undefined);
  const terms = diagnostics.map(termOf).filter((t) => t !== undefined);
  const rest = diagnostics.filter((d) => !termOf(d));
  return frag(
    h(
      "div",
      { class: "entries" },
      terms.map((t) => termEntry(app, t, { showContext: true })),
    ),
    rest.length
      ? h(
          "div",
          { class: "findings" },
          rest.map((d) => finding(app, d)),
        )
      : null,
  );
}

function sharedSection(app: App, shared: Term[][]): HTMLDivElement[] {
  return shared.map((terms) =>
    h(
      "div",
      { class: "shared" },
      h("h3", {}, `“${terms[0].name}”`, " ", h("span", { class: "muted" }, `in ${plural(terms.length, "context")}`)),
      h(
        "div",
        { class: "meanings" },
        terms.map((t) =>
          h(
            "article",
            { class: "meaning" },
            h("p", { class: "meaning-context" }, contextLink(app, t.context)),
            h("h4", {}, termLink(app, t), " ", kindBadge(t.kind), statusBadge(t.status)),
            h("p", { class: "definition" }, prose(app, t)),
            avoidLine(t),
            t.relations.length
              ? h(
                  "ul",
                  { class: "reading-list compact" },
                  t.relations.map((r) => h("li", {}, sentence(app, t, r))),
                )
              : null,
          ),
        ),
      ),
    ),
  );
}
