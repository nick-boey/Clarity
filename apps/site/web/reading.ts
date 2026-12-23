import type { ModelChange, Commit } from "@clarity/history/changes";
import { mentionsTerm } from "@clarity/model";
import type { Term, Relation, Source } from "@clarity/model";
import { definition as editDefinition, editableTerm, termActions } from "./editing.ts";
import { orderSteps } from "./order.ts";
import type { App } from "./app.ts";
import type { Child } from "./dom.ts";
import type { Past } from "./past.ts";
import { changeLine, commitLink, fold, when } from "./changes.ts";
import { h, frag } from "./dom.ts";
import { icon } from "./geographic/explore-icons.js";
import { termHref } from "./graphs.ts";
import { lineageOfTerm, uncommittedOf } from "./past.ts";
import {
  avoidLine,
  contextLink,
  finding,
  termFindings,
  kindBadge,
  plural,
  prose,
  replacement,
  sentence,
  sourceFileButton,
  sourceLines,
  questionList,
  sourceRef,
  statusBadge,
  termLink,
} from "./ui.ts";

const TIMELINE_LIMIT = 5;

/** Both views use the same definition, Relations, Timeline and Source. The map already has its own heading and diagram. */
export function termDetails(
  app: App,
  term: Term,
  { heading, diagram, outside }: { outside?: Child; heading?: HTMLElement; diagram?: HTMLElement | null } = {},
) {
  const { ix } = app;
  const { id } = term;
  const inbound = (ix.incoming.get(id) ?? []).filter((i) => i.from !== term);
  const mentioners = (ix.mentionedBy.get(id) ?? []).filter((t) => !inbound.some((i) => i.from === t));
  const findings = (app.findingsByTerm.get(id) ?? []).filter((d) => d.code !== "proposed-term");
  const questions = app.model.openQuestions.filter((q) => mentionsTerm(q, id));
  const count = term.relations.length + inbound.length;
  const pending: ModelChange[] = app.past ? uncommittedOf(app.past, id) : [];
  const committed = app.past ? lineageOfTerm(app.past, id)?.changes : [];
  const previous =
    pending.find((c) => c.kind === "term-redefined") ??
    committed?.findLast((c) => c.change.kind === "term-redefined")?.change;
  const namesakes = (app.sharedNames.get(term.name.toLowerCase()) ?? []).filter((t) => t !== term);
  const { meaning, note } = proposalParts(term);
  const definition = h(
    "p",
    { class: "definition lede" },
    editDefinition(app, term, prose(app, { ...term, definition: meaning })),
  );
  const before =
    previous?.kind === "term-redefined" && previous.to === term.definition
      ? proposalParts(term, previous.from).meaning
      : undefined;
  const comparison =
    !editableTerm(app, term) && previous && before !== undefined && before !== meaning
      ? compareDefinitions(app, term, definition, before, pending.includes(previous))
      : null;
  return h(
    "div",
    { class: "view term" },
    heading,
    termActions(app, term),
    ix.contextsById.has(term.context) ? orderSteps(app, term) : null,
    comparison ?? definition,
    !editableTerm(app, term) && proposalNote(app, term, note),
    term.status === "unreviewed"
      ? h(
          "p",
          { class: "notice proposed" },
          h("strong", {}, "Unreviewed. "),
          "Brought in from an older glossary as it was written. Nobody who owns the domain has considered it yet.",
        )
      : null,
    heading && app.past?.history && ((committed?.length ?? 0) + pending.length > TIMELINE_LIMIT || comparison)
      ? h(
          "nav",
          { class: "facts", "aria-label": "Term details" },
          h("a", { href: app.withQuery({ at: "timeline" }) }, "Timeline"),
          h("a", { href: app.withQuery({ at: "source" }) }, "Source"),
        )
      : null,
    replacementNotice(app, term),
    avoidLine(term),
    questions.length
      ? h(
          "section",
          { class: "term-questions", "aria-label": "Open questions" },
          h("p", { class: "term-questions-title" }, questions.length === 1 ? "Open question" : "Open questions"),
          questionList(app, questions, { readIn: term.context, self: id }),
        )
      : null,
    findings.length
      ? h(
          "div",
          { class: "findings" },
          findings.map((d) => finding(app, d)),
        )
      : null,
    heading
      ? h(
          "section",
          { class: "neighbourhood term-sentences", "aria-labelledby": "neighbours" },
          h("h2", { id: "neighbours" }, "Neighbourhood"),
          count
            ? claims()
            : h(
                "p",
                { class: "empty" },
                "No Term Relationships yet. Add a Term Relationship under a Term in the glossary to show how the two fit together.",
              ),
          diagram,
        )
      : null,
    outside,
    namesakes.length ? polysemy(app, term, namesakes) : null,
    h(
      "div",
      { class: "reference" },
      !heading && count ? reference(app, "relations", "Term Relationship details", claims) : null,
      mentioners.length ? reference(app, "mentions", "Mentioned by", () => mentionedBy(app, term, mentioners)) : null,
      timeline(app, term, Boolean(heading)),
      reference(app, "source", "Source", () => sourcePanel(app, term), Boolean(heading && editableTerm(app, term))),
    ),
  );

  function claims() {
    const foldHistory = Boolean(heading);
    return h(
      "ol",
      { class: "reading-list", id: "relation-list" },
      term.relations.map((r) => claim(app, term, r, { foldHistory })),
      inbound.map(({ from, relation }) =>
        claim(app, from, relation, {
          foldHistory,
          qualify: false,
          from: from.context !== term.context ? from.context : null,
        }),
      ),
    );
  }
}
/** Compare rendered words so emphasis and links stay intact, even across a rename. */
function compareDefinitions(app: App, term: Term, current: HTMLElement, before: string, pending: boolean) {
  const previous = h(
    "p",
    { class: "definition previous" },
    prose(app, {
      ...term,
      definition: before,
    }),
  );
  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  const words = (p: HTMLElement) => Array.from(segmenter.segment(p.textContent ?? ""));
  const left = words(previous);
  const right = words(current);
  let first = 0,
    endLeft = left.length,
    endRight = right.length;
  while (first < Math.min(endLeft, endRight) && left[first].segment === right[first].segment) first++;
  while (endLeft > first && endRight > first && left[endLeft - 1].segment === right[endRight - 1].segment) {
    endLeft--;
    endRight--;
  }
  // Highlight the changed passage without replacing any of the linked terms within it.
  function highlight(p: HTMLElement, parts: ReturnType<typeof words>, end: number, tag: "ins" | "del") {
    if (end === first || (first === 0 && end === parts.length)) return;
    const start = parts[first].index;
    const stop = parts[end]?.index ?? p.textContent.length;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) if (walker.currentNode instanceof Text) nodes.push(walker.currentNode);
    let offset = 0;
    for (const node of nodes) {
      const lo = Math.max(0, start - offset),
        hi = Math.min(node.length, stop - offset);
      offset += node.length;
      if (hi <= lo || !node.data.slice(lo, hi).trim()) continue;
      const change = node.splitText(lo);
      change.splitText(hi - lo);
      change.replaceWith(h(tag, {}, change.data));
    }
  }
  highlight(previous, left, endLeft, "del");
  highlight(current, right, endRight, "ins");
  const label = term.status === "proposed" ? "Proposed" : pending ? "Draft" : "Current";
  return h(
    "dl",
    { class: "comparison" },
    h("dt", {}, label),
    h("dd", {}, current),
    h("dt", {}, "Previous"),
    h("dd", {}, previous),
  );
}
function mentionedBy(app: App, term: Term, mentioners: Term[]) {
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
function replacementNotice(app: App, term: Term) {
  const note = replacement(app, term);
  if (!note) return null;
  note.classList.add("notice", term.status === "deprecated" ? "deprecated" : "plain");
  return note;
}
const credit = (label: string, { commit }: { commit: Commit }) =>
  h("span", { class: "origin" }, label, when(commit), " · ", commit.author, " ", commitLink(commit));
const quantities: Record<string, string> = {
  1: "exactly one",
  "0..1": "at most one",
  "0..*": "any number of",
  "1..*": "one or more",
};
/** The Relations selected on the map: each read back as a Sentence, with what it states and where it is written. */
export function relationDetails(
  app: App,
  relations: { term: Term; relation: Relation }[],
  focus?: (term: Term, relation: Relation) => void,
) {
  const fact = (name: string, value: Child) => (value ? frag(h("dt", {}, name), h("dd", {}, value)) : null);
  const end = (term: Term) =>
    frag(termLink(app, term), h("span", { class: "muted" }, " · "), contextLink(app, term.context));
  return h(
    "section",
    { class: "area-details relation-details" },
    relations.map(({ term, relation }) => {
      const origin = app.past ? relationOrigin(app.past, term, relation) : undefined;
      const target = relation.target ? app.ix.termsById.get(relation.target) : null;
      return h(
        "article",
        { class: "relation-card" },
        focus
          ? h(
              "button",
              { class: "explore-neighbours", onclick: () => focus(term, relation) },
              "Focus on this Term Relationship",
            )
          : null,
        h("p", { class: "relation-sentence" }, sentence(app, term, relation)),
        h(
          "dl",
          { class: "relation-facts" },
          fact("From", end(term)),
          fact("To", target ? end(target) : h("span", { class: "missing" }, relation.targetText + " (not a term)")),
          fact(
            "Says",
            relation.type === "is-a" ? "is a kind of" : relation.type === "state-of" ? "is a state of" : null,
          ),
          fact("Verb", relation.label),
          fact("Quantity", quantities[relation.cardinality ?? ""] ?? relation.cardinality),
          fact("Since", origin?.added ? credit("", origin.added) : null),
          fact("Changed", origin?.changed ? credit("", origin.changed) : null),
        ),
        h(
          "p",
          { class: "area-source" },
          origin?.pending ? h("span", { class: "badge uncommitted" }, "not yet committed") : null,
          sourceRef(app, relation.source ?? term.source, { label: "Source" }),
        ),
      );
    }),
  );
}
export function claim(
  app: App,
  term: Term,
  relation: Relation,
  {
    qualify = true,
    from,
    foldHistory = false,
  }: { qualify?: boolean; from?: string | null; foldHistory?: boolean } = {},
) {
  const words = sentence(app, term, relation, { qualify });
  const source = relation.source ?? term.source;
  const provenance = () => {
    const origin = app.past ? relationOrigin(app.past, term, relation) : undefined;
    return frag(
      origin?.added ? credit("Since ", origin.added) : null,
      origin?.changed ? credit("Changed ", origin.changed) : null,
      origin?.pending ? h("span", { class: "badge uncommitted" }, "not yet committed") : null,
      sourceRef(app, source),
    );
  };
  const history =
    foldHistory && (app.past?.history || source?.file)
      ? fold(
          app,
          `relation-${term.id}-${term.relations.indexOf(relation)}`,
          [
            icon("history"),
            app.past && !app.past.history ? "Source" : "History",
            h("span", { class: "visually-hidden" }, " for " + words.textContent),
          ],
          () => h("div", { class: "reading-meta" }, provenance()),
          "sentence-history",
        )
      : null;
  return h(
    "li",
    { class: history ? "with-history" : null },
    h(
      "div",
      { class: "reading-row" },
      words,
      h(
        "span",
        { class: "reading-meta" },
        from ? h("span", { class: "sentence-from" }, "from ", contextLink(app, from)) : null,
        relation.type === "verb" ? null : h("span", { class: "relation-type" }, relation.type),
        history ? null : provenance(),
      ),
    ),
    history,
  );
}
/** The same name in another context is normal in DDD. Put the meanings next to each other so a person can check each is deliberate. */
function polysemy(app: App, term: Term, namesakes: Term[]) {
  const card = (t: Term, here: boolean) =>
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
/** A direct link to a folded section opens it before scrolling. */
function reference(app: App, id: string, title: string, body: () => Child, initiallyOpen = false) {
  const details = fold(
    app,
    id,
    title,
    body,
    undefined,
    app.route.query.get("at") === id || (initiallyOpen ? "initial" : false),
  );
  details.id = id;
  return details;
}
/**
 * The Timeline of the term: the Model Changes of its Lineage, newest first, under whatever name it
 * went by, with what the Working Copy changes and is not yet committed at the top.
 * Until the History arrives the section says it is being read; a model with no History has no Timeline.
 */
function timeline(app: App, term: Term, page: boolean) {
  const { past } = app;
  if (!past) return h("p", { class: "loading" }, "Reading the History…");
  if (!past.history) return null;
  const { branch } = past.history;
  const lineage = lineageOfTerm(past, term.id);
  const committed = lineage?.changes ?? [];
  const uncommitted = uncommittedOf(past, term.id).toReversed();
  // Working Copy changes are the newest and share the same five places.
  const remaining = Math.max(0, TIMELINE_LIMIT - uncommitted.length);
  const recent = remaining ? committed.slice(-remaining).toReversed() : [];
  const total = committed.length + uncommitted.length;
  const commits = new Set(committed.map((c) => c.commit.hash)).size;
  const others = lineage?.names.filter((name) => name !== term.name) ?? [];
  const waiting = uncommitted.length ? `${uncommitted.length} not yet committed` : null;
  const body = () =>
    h(
      "div",
      {},
      h(
        "p",
        { class: "hint" },
        total > TIMELINE_LIMIT
          ? `Showing the latest ${TIMELINE_LIMIT} of ${total} changes${waiting ? ` (${waiting})` : ` in ${plural(commits, "commit")}`}.`
          : committed.length
            ? `${plural(committed.length, "change")} in ${plural(commits, "commit")}${waiting ? `, and ${waiting}` : ""}.`
            : waiting
              ? `No commit on ${branch} holds this term yet. ${plural(uncommitted.length, "change")} not yet committed.`
              : `No commit on ${branch} holds this term yet.`,
        others.length ? ` Also went by: ${others.join(", ")}.` : null,
      ),
      committed.length || uncommitted.length
        ? h(
            "ol",
            { class: "reading-list timeline" },
            uncommitted.slice(0, TIMELINE_LIMIT).map((change, i) =>
              h(
                "li",
                {},
                h(
                  "div",
                  { class: "reading-row" },
                  h("span", { class: "when" }, "Working Copy"),
                  changeLine(app, change, {
                    committed: false,
                    self: term.id,
                    key: `uncommitted|${i}`,
                  }),
                  h("span", { class: "reading-meta" }, h("span", { class: "badge uncommitted" }, "not yet committed")),
                ),
              ),
            ),
            recent.map(({ commit, change }, i) =>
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
      h(
        "p",
        { class: "more" },
        h(
          "a",
          { href: "#/history?" + new URLSearchParams({ term: term.id, range: "all" }) },
          "View History for " + term.name,
        ),
      ),
    );
  if (page) return h("section", {}, h("h2", { id: "timeline" }, "Timeline"), body());
  return reference(app, "timeline", waiting ? "Timeline · " + waiting : "Timeline", body);
}
/** The term as it is written on disk, so the reader sees what this storage format looks like. */
function sourcePanel(app: App, term: Term) {
  if (!term.source?.file) {
    return h(
      "section",
      {},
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
    h(
      "div",
      { class: "source-block" },
      h(
        "div",
        { class: "source-file" },
        `${term.source.file}${term.source.line ? `:${term.source.line}` : ""}`,
        sourceFileButton(app, term.source),
      ),
      sourceLines(app, {
        file: term.source.file,
        line: term.source.line,
        from: extent.from,
        to: extent.to,
      }),
    ),
    [...elsewhere.values()].map((at) =>
      h(
        "div",
        { class: "source-block" },
        h("div", { class: "source-file" }, `${at.file}:${at.line}`, sourceFileButton(app, at)),
        sourceLines(app, {
          file: at.file,
          line: at.line,
          context: 1,
        }),
      ),
    ),
  );
}
/** Walk back through amendments, following both ends through renames. A rewording
 * identifies the old verb to follow on the next iteration. Stop at a removal or re-addition. */
export function relationOrigin(past: Past, from: Term, relation: Relation) {
  const target = relation.target && lineageOfTerm(past, relation.target)?.id;
  let verb = relation.verb;
  const matches = (change: ModelChange) => {
    if (!("relation" in change) || change.relation.type !== relation.type) return false;
    if (relation.type === "verb" && change.relation.label?.toLowerCase() !== verb) return false;
    if (change.targetLineage) return (past.joined.get(change.targetLineage) ?? change.targetLineage) === target;
    return relation.target
      ? change.relation.target === relation.target
      : change.relation.targetName === relation.targetText;
  };
  const pending = uncommittedOf(past, from.id).find(matches);
  let added;
  let changed;
  if (pending?.kind === "relation-added")
    return {
      added,
      changed,
      pending,
    };
  if (pending?.kind === "relation-reworded") verb = pending.from.toLowerCase();
  const changes = lineageOfTerm(past, from.id)?.changes ?? [];
  for (let i = changes.length - 1; i >= 0; i--) {
    const dated = changes[i];
    const { change } = dated;
    if (!matches(change)) continue;
    if (change.kind === "relation-removed") break;
    if (change.kind === "relation-added") {
      added = dated;
      break;
    }
    changed ??= dated;
    if (change.kind === "relation-reworded") verb = change.from.toLowerCase();
  }
  return {
    added,
    changed,
    pending,
  };
}

/** Only separate a note explicitly marked by the glossary author on a proposed Term. */
function proposalParts(term: Term, definition = term.definition) {
  const parts = term.status === "proposed" ? /^(.+?)\s+Proposed:\s+(.+)$/s.exec(definition) : null;
  return { meaning: parts?.[1] ?? definition, note: parts?.[2] };
}

function proposalNote(app: App, term: Term, note: string | undefined) {
  if (!note) return null;
  return h(
    "p",
    { class: "definition proposal-note" },
    h("strong", {}, "Proposed — decision required"),
    " ",
    prose(app, { ...term, definition: note.replace(/^[a-z]/, (c) => c.toUpperCase()) }),
  );
}

export function proposalBody(app: App, term: Term, onMap = false) {
  const { meaning, note } = proposalParts(term);
  return h(
    "div",
    { class: "proposal-body" },
    replacement(app, term),
    h(
      "p",
      { class: "definition" },
      prose(app, {
        ...term,
        definition: meaning,
      }),
    ),
    avoidLine(term),
    proposalNote(app, term, note),
    !onMap
      ? h(
          "ul",
          { class: "reading-list compact" },
          term.relations.map((r) => h("li", {}, sentence(app, term, r))),
          (app.ix.incoming.get(term.id) ?? [])
            .filter((i) => i.from !== term)
            .map((i) => h("li", {}, sentence(app, i.from, i.relation))),
        )
      : null,
    termFindings(app, term),
    h(
      "div",
      { class: "proposal-actions" },
      termActions(app, term),
      h(
        "a",
        {
          href: termHref(term.id),
          "aria-label": "Open term " + term.name,
        },
        "Open term →",
      ),
      !onMap && contextLink(app, term.context),
      sourceRef(app, term.source, {
        context: 8,
        label: "Source",
      }),
    ),
  );
}
