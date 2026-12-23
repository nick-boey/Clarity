// The queue of things that need a person: what is proposed, what is deprecated, what the lint rules
// found, and the names that mean different things in different contexts.

import type { Finding, OpenQuestion, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { fold } from "../changes.ts";
import { proposalBody } from "../reading.ts";
import { h, frag } from "../dom.ts";
import type { Child } from "../dom.ts";
import {
  pageHeading,
  pageTabs,
  anchorId,
  avoidLine,
  contextLink,
  finding,
  joinList,
  kindBadge,
  plural,
  prose,
  questionList,
  ruleHelp,
  sentence,
  sourceRef,
  statusBadge,
  termEntry,
  termLink,
} from "../ui.ts";

/** One part of the Review page: its title, how many things it holds, the tone it is shown in and what draws it. */
type Section = [title: string, n: number, tone: string, body: () => Child];

/** Both views group the same Findings. The map can step through individual shared Terms. */
export function reviewQueue(app: App) {
  const { model, data } = app;
  const terms = model.terms.toSorted((a, b) => a.name.localeCompare(b.name));
  const proposed = terms.filter((t) => t.status === "proposed");
  const deprecated = terms.filter((t) => t.status === "deprecated");
  const unreviewed = terms.filter((t) => t.status === "unreviewed");
  const errors = data.diagnostics.filter((d) => d.severity === "error");
  const warnings = data.diagnostics.filter((d) => d.severity === "warning" && d.code !== "orphan-term");
  const orphans = data.diagnostics.filter((d) => d.code === "orphan-term");
  const shared = [...app.sharedNames.values()];
  const notes = data.diagnostics.filter(
    (d) => d.severity === "info" && !["proposed-term", "shared-name", "open-question"].includes(d.code),
  );

  return { unreviewed, proposed, deprecated, errors, warnings, orphans, shared, notes, questions: model.openQuestions };
}
export function reviewView(app: App): HTMLDivElement {
  const { unreviewed, proposed, deprecated, errors, warnings, orphans, shared, notes, questions } = reviewQueue(app);
  const at = app.route.query.get("at");
  const linkedProposal = [...unreviewed, ...proposed].find((t) => anchorId(t.id) === at);
  const linkedOrphan = orphans.some((d) => d.term && anchorId(d.term) === at);
  const all: Section[] = [
    ["Errors", errors.length, "error", () => byRule(app, errors)],
    ["Unreviewed terms", unreviewed.length, "unreviewed", () => proposedSection(app, unreviewed, linkedProposal)],
    ["Proposed terms", proposed.length, "proposed", () => proposedSection(app, proposed, linkedProposal)],
    ["Open questions", questions.length, "info", () => questionsSection(app, questions)],
    ["Deprecated terms", deprecated.length, "deprecated", () => deprecatedSection(app, deprecated)],
    ["Warnings", warnings.length, "warning", () => byRule(app, warnings)],
    [
      "Orphan terms",
      orphans.length,
      "warning",
      () =>
        orphans.length > 1
          ? fold(
              app,
              "orphans",
              "Show " + plural(orphans.length, "finding"),
              () => orphanSection(app, orphans),
              undefined,
              linkedOrphan,
            )
          : orphanSection(app, orphans),
    ],
    ["Shared names", shared.length, "info", () => sharedSection(app, shared)],
    ["Notes", notes.length, "info", () => byRule(app, notes)],
  ];
  const sections = all.filter(([, n]) => n > 0);
  // Existing links to a section, a proposal or a rule should reveal its tab.
  const linked =
    sections.find(([title]) => anchorId(title) === at)?.[0] ??
    (linkedProposal
      ? linkedProposal.status === "unreviewed"
        ? "Unreviewed terms"
        : "Proposed terms"
      : linkedOrphan
        ? "Orphan terms"
        : undefined) ??
    (at?.startsWith("at-rule-")
      ? sections.find(([title]) => {
          const findings =
            title === "Errors" ? errors : title === "Warnings" ? warnings : title === "Notes" ? notes : [];
          return findings.some((d) => anchorId("rule-" + d.code) === at);
        })?.[0]
      : undefined);
  const selected = sections.find(([title]) => title === (linked ?? app.route.query.get("category"))) ?? sections[0];

  const intro: Record<string, string> = {
    Errors:
      "The model contradicts itself or points at something that is not there. Fix these first: other views may be incomplete until they are.",
    "Unreviewed terms":
      "Terms brought in by Migrate in the words of an older glossary. Nobody has considered them yet: a Review takes each through with a person who owns the domain.",
    "Proposed terms":
      "Does the business use each word this way? Check the definition and its Term Relationships before deciding.",
    "Open questions":
      "What is not settled about the language. Each is for a Domain Owner of the context it is listed under. Once it is answered, take it out of the glossary: the History keeps when it was asked and when it was settled.",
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
    pageHeading(app, "Review"),
    h(
      "p",
      { class: "lede" },
      sections.length
        ? "What the model needs a person to decide."
        : "Nothing is waiting for a decision: no proposed or deprecated terms, and the lint rules found nothing.",
    ),
    selected
      ? h(
          "div",
          { class: "section-bar", id: anchorId(selected[0]) },
          pageTabs(
            "Review category",
            sections.map(([title, n, tone]) => ({
              id: anchorId(title),
              label: [title, " ", h("span", { class: ["category-count", tone] }, n)],
              href: app.withQuery({ category: title, at: null }),
            })),
            anchorId(selected[0]),
          ),
        )
      : null,
    sections.map(([title, , tone, body]) =>
      h(
        "section",
        {
          class: `review-section ${tone}`,
          role: "tabpanel",
          id: anchorId(title) + "-panel",
          "aria-labelledby": anchorId(title) + "-tab",
          hidden: title !== selected[0],
          tabindex: 0,
        },
        title === selected[0] && [
          h("h2", { class: "visually-hidden" }, title),
          h("p", { class: "hint" }, intro[title]),
          body(),
        ],
      ),
    ),
  );
}

function proposedSection(app: App, terms: Term[], linked?: Term): HTMLDivElement {
  return h(
    "div",
    { class: "entries" },
    terms.map((t, index) => {
      const proposal = fold(
        app,
        t.id,
        [
          h("span", { class: "proposal-name" }, t.name),
          kindBadge(t.kind),
          h("span", { class: "row-meta" }, app.ix.homesById.get(t.context)?.name ?? t.context),
        ],
        () => proposalBody(app, t),
        "fold-row proposal",
        linked ? linked === t : index === 0 ? "initial" : false,
      );
      proposal.id = anchorId(t.id);
      return proposal;
    }),
  );
}

/** The Open Questions, under the context whose Domain Owner can answer each. */
function questionsSection(app: App, questions: OpenQuestion[]): HTMLElement[] {
  return [...new Set(questions.map((q) => q.askedOf))].map((context) =>
    h(
      "section",
      { class: "group" },
      h("h3", { class: "group-title" }, contextLink(app, context)),
      questionList(
        app,
        questions.filter((q) => q.askedOf === context),
        { readIn: context },
      ),
    ),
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
            "h3",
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
