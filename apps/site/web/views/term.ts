import { definition, termName, termActions } from "../editing.ts";
// Everything the model says about one term, and the lines on disk that say it.

import type { Relation, Source, Term } from "@clarity/model";
import type { App } from "../app.ts";
import { changeLine, commitLink, when } from "../changes.ts";
import { append, h, frag } from "../dom.ts";
import { contextHref, termGraph } from "../graphs.ts";
import { orderSteps } from "../order.ts";
import { lineageOfTerm, uncommittedOf } from "../past.ts";
import {
  avoidLine,
  contextLink,
  finding,
  kindBadge,
  plural,
  prose,
  replacement,
  sentence,
  sourceFileButton,
  sourceLines,
  sourceRef,
  statusBadge,
  termLink,
  KIND_HELP,
} from "../ui.ts";
import { termGraphMermaid } from "@clarity/viewing";

export function termView(app: App, id: string): HTMLDivElement | null {
  const { model, ix } = app;
  const term = ix.termsById.get(id);
  if (!term) return null;
  const context = ix.homesById.get(term.context);
  const inbound = ix.incoming.get(id) ?? [];
  const mentioners = (ix.mentionedBy.get(id) ?? []).filter((t) => !inbound.some((i) => i.from === t));
  const findings = app.findingsByTerm.get(id) ?? [];
  const namesakes = (app.sharedNames.get(term.name.toLowerCase()) ?? []).filter((t) => t !== term);
  const graph = termGraph(model, ix, { around: id });
  // The picture sits beside the sentences when it fits there, and at full width beneath them when it does not.
  const grid = h("div", { class: "term-grid" });

  return h(
    "div",
    { class: "view term" },
    h(
      "p",
      { class: "eyebrow" },
      h("a", { href: "#/" }, model.name),
      " / ",
      context
        ? h("a", { href: contextHref(context.id) }, context.name)
        : h("span", { class: "missing" }, term.context || "no context"),
      term.group ? ` / ${term.group}` : null,
    ),
    context ? orderSteps(app, term) : null,
    h(
      "h1",
      { class: term.status !== "accepted" ? term.status : null },
      termName(app, term),
      " ",
      kindBadge(term.kind),
      statusBadge(term.status),
      termActions(app, term),
    ),
    statusNotice(app, term),
    h("p", { class: "definition lede" }, definition(app, term, prose(app, term))),
    avoidLine(term),
    h(
      "p",
      { class: "facts" },
      h("span", { class: "muted" }, `${term.kind}: ${KIND_HELP[term.kind] ?? "not an allowed kind"}`),
    ),
    findings.length
      ? h(
          "div",
          { class: "findings" },
          findings.map((d) => finding(app, d)),
        )
      : null,

    append(grid, [
      h(
        "div",
        { class: "term-sentences" },
        h(
          "section",
          {},
          h("h2", {}, `What ${term.name} says `, h("span", { class: "tally" }, term.relations.length)),
          term.relations.length
            ? h(
                "ol",
                { class: "reading-list" },
                term.relations.map((r) => sentenceRow(app, term, r, { qualify: true })),
              )
            : h("p", { class: "empty" }, "This term states no term relationship."),
        ),
        h(
          "section",
          {},
          h("h2", {}, `What is said about ${term.name} `, h("span", { class: "tally" }, inbound.length)),
          inbound.length
            ? h(
                "ol",
                { class: "reading-list" },
                inbound.map(({ from, relation }) =>
                  sentenceRow(app, from, relation, {
                    qualify: false,
                    from: from.context !== term.context ? from.context : null,
                  }),
                ),
              )
            : h("p", { class: "empty" }, "No other term states a term relationship to this one."),
        ),
        mentioners.length
          ? h(
              "section",
              {},
              h("h2", {}, "Also mentioned by ", h("span", { class: "tally" }, mentioners.length)),
              h("p", { class: "hint" }, "Definitions that name this term without stating a term relationship to it."),
              mentionedBy(app, term, mentioners),
            )
          : null,
      ),
      h(
        "section",
        { class: "term-picture" },
        h("h2", {}, "Neighbourhood"),
        graph.edges.length
          ? app.besideOrBelow(grid, graph, {
              share: 9 / 20,
              gap: 28,
              label: `${term.name} and the terms it is directly related to`,
              caption: "Only this term and its direct term relationships. Dashed boxes belong to another context.",
              mermaid: () => termGraphMermaid(model, { around: id }),
            })
          : h("p", { class: "empty" }, "Nothing to draw: this term has no term relationship in or out."),
      ),
    ]),

    namesakes.length ? polysemy(app, term, namesakes) : null,
    timeline(app, term),
    sourcePanel(app, term),
  );
}

/** The terms whose definitions mention this one, listed by context, this term's own context first. */
function mentionedBy(app: App, term: Term, mentioners: Term[]): HTMLDListElement {
  const contexts = [...new Set([term.context, ...mentioners.map((t) => t.context)])].filter((id) =>
    mentioners.some((t) => t.context === id),
  );
  return h(
    "dl",
    { class: "mentioners" },
    contexts.map((id) => [
      h("dt", {}, contextLink(app, id)),
      h(
        "dd",
        {},
        mentioners.filter((t) => t.context === id).map((t, i) => [i ? ", " : null, termLink(app, t)]),
      ),
    ]),
  );
}

function statusNotice(app: App, term: Term): HTMLParagraphElement | null {
  if (term.status === "unreviewed") {
    return h(
      "p",
      { class: "notice proposed" },
      h("strong", {}, "Unreviewed."),
      " Brought in from an older glossary as it was written. Nobody who owns the domain has considered it yet.",
    );
  }
  if (term.status === "proposed") {
    return h(
      "p",
      { class: "notice proposed" },
      h("strong", {}, "Proposed."),
      " Nobody has accepted this term yet. Is it a word the business really uses, and is this what it means?",
    );
  }
  const note = replacement(app, term);
  if (!note) return null;
  note.classList.add("notice", term.status === "deprecated" ? "deprecated" : "plain");
  return note;
}

function sentenceRow(
  app: App,
  term: Term,
  relation: Relation,
  { qualify, from }: { qualify: boolean; from?: string | null },
): HTMLLIElement {
  return h(
    "li",
    {},
    h(
      "div",
      { class: "reading-row" },
      sentence(app, term, relation, { qualify }),
      h(
        "span",
        { class: "reading-meta" },
        from ? h("span", { class: "sentence-from" }, "from ", contextLink(app, from)) : null,
        relation.type === "verb" ? null : h("span", { class: "relation-type" }, relation.type),
        sourceRef(app, relation.source ?? term.source),
      ),
    ),
  );
}

/** The same name in another context is normal in DDD. Put the meanings next to each other so a person can check each is deliberate. */
function polysemy(app: App, term: Term, namesakes: Term[]): HTMLElement {
  const card = (t: Term, here: boolean): HTMLElement =>
    h(
      "article",
      { class: ["meaning", here ? "here" : null] },
      h(
        "p",
        { class: "meaning-context" },
        here
          ? frag(contextLink(app, t.context), h("span", { class: "muted" }, " · this page"))
          : contextLink(app, t.context),
      ),
      h("h3", {}, here ? t.name : termLink(app, t), " ", kindBadge(t.kind), statusBadge(t.status)),
      h("p", { class: "definition" }, prose(app, t)),
      avoidLine(t),
    );
  return h(
    "section",
    {},
    h("h2", {}, `“${term.name}” means something else elsewhere`),
    h(
      "p",
      { class: "hint" },
      "The same name is defined in ",
      String(namesakes.length + 1),
      " contexts. Are these deliberately different, or has one drifted?",
    ),
    h(
      "div",
      { class: "meanings" },
      card(term, true),
      namesakes.map((t) => card(t, false)),
    ),
  );
}

/**
 * The Timeline of the term: the Model Changes of its Lineage, newest first, under whatever name it
 * went by, with what the Working Copy changes and is not yet committed at the top.
 * Until the History arrives the section says it is being read; a model with no History has no Timeline.
 */
function timeline(app: App, term: Term): HTMLElement | null {
  const { past } = app;
  const heading = (n?: number): HTMLHeadingElement =>
    h("h2", { id: "timeline" }, "Timeline ", n === undefined ? null : h("span", { class: "tally" }, n));
  if (!past) return h("section", {}, heading(), h("p", { class: "loading" }, "Reading the History…"));
  if (!past.history) return null;

  const lineage = lineageOfTerm(past, term.id);
  const committed = lineage?.changes.toReversed() ?? [];
  const uncommitted = uncommittedOf(past, term.id).toReversed();
  const commits = new Set(committed.map((c) => c.commit.hash)).size;
  const others = lineage?.names.filter((name) => name !== term.name) ?? [];
  const waiting = uncommitted.length ? `${uncommitted.length} not yet committed` : null;

  return h(
    "section",
    {},
    heading(committed.length + uncommitted.length),
    h(
      "p",
      { class: "hint" },
      committed.length
        ? `${plural(committed.length, "change")} in ${plural(commits, "commit")}${waiting ? `, and ${waiting}` : ""}.`
        : waiting
          ? `No commit on ${past.history.branch} holds this term yet. ${plural(uncommitted.length, "change")} not yet committed.`
          : `No commit on ${past.history.branch} holds this term yet.`,
      others.length ? ` Also went by: ${others.join(", ")}.` : null,
    ),
    committed.length || uncommitted.length
      ? h(
          "ol",
          { class: "reading-list timeline" },
          uncommitted.map((change, i) =>
            h(
              "li",
              {},
              h(
                "div",
                { class: "reading-row" },
                h("span", { class: "when" }, "Working Copy"),
                changeLine(app, change, { committed: false, self: term.id, key: `uncommitted|${i}` }),
                h("span", { class: "reading-meta" }, h("span", { class: "badge uncommitted" }, "not yet committed")),
              ),
            ),
          ),
          committed.map(({ commit, change }, i) =>
            h(
              "li",
              {},
              h(
                "div",
                { class: "reading-row" },
                when(commit),
                changeLine(app, change, {
                  committed: true,
                  self: term.id,
                  key: `${commit.hash}|${committed.length - i}`,
                }),
                h("span", { class: "reading-meta" }, commit.author, commitLink(commit)),
              ),
            ),
          ),
        )
      : null,
  );
}

/** The term as it is written on disk, so the reader sees what this storage format looks like. */
function sourcePanel(app: App, term: Term): HTMLElement {
  if (!term.source?.file) {
    return h(
      "section",
      {},
      h("h2", {}, "Source"),
      h("p", { class: "empty" }, "The adapter for this format did not say where this term was read from."),
    );
  }
  const extent = app.extentOf(term);
  // Relations a format keeps in another file (a diagram beside a glossary, say) are shown beneath.
  const elsewhere = new Map<string, Source>();
  for (const relation of term.relations) {
    const at = relation.source;
    if (!at?.file || !at.line) continue;
    if (at.file === term.source.file && at.line >= extent.from && at.line <= extent.to) continue;
    const key = `${at.file}:${at.line}`;
    if (!elsewhere.has(key)) elsewhere.set(key, at);
  }
  return h(
    "section",
    { class: "source-section" },
    h("h2", {}, "Source ", h("span", { class: "format-note" }, app.data.format)),
    h("p", { class: "hint" }, "The lines on disk this page is drawn from, exactly as stored."),
    h(
      "div",
      { class: "source-block" },
      h(
        "div",
        { class: "source-file" },
        `${term.source.file}${term.source.line ? `:${term.source.line}` : ""}`,
        sourceFileButton(app, term.source),
      ),
      sourceLines(app, { file: term.source.file, line: term.source.line, from: extent.from, to: extent.to }),
    ),
    [...elsewhere.values()].map((at) =>
      h(
        "div",
        { class: "source-block" },
        h("div", { class: "source-file" }, `${at.file}:${at.line}`, sourceFileButton(app, at)),
        sourceLines(app, { file: at.file, line: at.line, context: 1 }),
      ),
    ),
  );
}

export { sourceRef };
