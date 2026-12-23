// Model Changes as the views show them: one change as a sentence with the terms it names linked,
// a commit's day and hash, and the folds a reader opens.

import type { Commit, ModelChange } from "@clarity/history/changes";
import type { Term } from "@clarity/model";
import { changeSentence } from "@clarity/viewing";
import type { App } from "./app.ts";
import { append, h } from "./dom.ts";
import type { Child } from "./dom.ts";
import { termOfLineage } from "./past.ts";
import { prose, statusBadge, termLink } from "./ui.ts";

export const day = (commit: Commit): string => commit.time.slice(0, 10);
export const shortHash = (commit: Commit): string => commit.hash.slice(0, 7);
export const revisionAnchor = (commit: Commit): string => `rev-${shortHash(commit)}`;

/** The day a commit was made, with the full time for whoever asks. */
export function when(commit: Commit): HTMLTimeElement {
  return h(
    "time",
    { class: "when", datetime: commit.time, title: new Date(commit.time).toLocaleString() },
    day(commit),
  );
}

/** The short hash of a commit, as a link to its Revision on the History page. */
export function commitLink(commit: Commit): HTMLAnchorElement {
  return h(
    "a",
    { class: "commit", href: `#/history?at=${revisionAnchor(commit)}`, title: `${commit.subject}\nOpen this Revision` },
    shortHash(commit),
  );
}

/**
 * Something the reader unfolds. A redraw keeps it open: the page is drawn again each time a file
 * changes, and what was unfolded should not fold itself.
 */
export function fold(
  app: App,
  id: string,
  summary: Child,
  body: Child | (() => Child),
  cls?: string,
  open: boolean | "initial" = false,
): HTMLDetailsElement {
  const key = `${app.route.path}|${id}`;
  const details = h(
    "details",
    { class: ["fold", cls], open: open === true || (app.unfolded.get(key) ?? open === "initial") },
    h("summary", {}, summary),
  );
  const fill = () => append(details, [typeof body === "function" ? body() : body]);
  if (details.open || typeof body !== "function") fill();
  // Setting open during construction also fires toggle. Only remember a reader's change,
  // so filtering a list does not leave every previous first result open.
  let lastOpen = details.open;
  details.addEventListener("toggle", () => {
    if (lastOpen === details.open) return;
    lastOpen = details.open;
    if (details.open && details.childNodes.length === 1) fill();
    app.unfolded.set(key, details.open);
  });
  return details;
}

/** Draw a Glossary or Neighbourhood diagram only when the reader opens it. */
export function diagramFold(app: App, name: string, draw: () => HTMLElement) {
  return fold(
    app,
    "diagram-" + name,
    ["Diagram", h("span", { class: "visually-hidden" }, " for " + name)],
    draw,
    "diagram-fold",
  );
}

export interface ChangeOptions {
  /** True for a change a Revision holds, false for one the Working Copy makes. */
  committed: boolean;
  /** The id of the term whose page this is, which is not linked to itself. */
  self?: string;
  /** Tells this change from the others on the page, for what the reader unfolds. */
  key: string;
}

/**
 * One Model Change as a sentence. The terms it names are links where they are still in the model.
 * A new status is shown as the Site shows statuses, and a new definition unfolds beside the old.
 */
export function changeLine(app: App, change: ModelChange, { committed, self, key }: ChangeOptions): HTMLDivElement {
  const past = app.past;
  const contextName = (id: string): string => app.ix.homesById.get(id)?.name ?? id;
  const text = changeSentence(change, contextName);
  if (change.kind === "context-map-changed" || !past) {
    return h("div", { class: "change" }, h("span", { class: "sentence" }, text));
  }

  // A committed change says which Lineage it is of. One in the Working Copy names the term as it is now.
  const find = (lineage: string | undefined, id: string | null): Term | undefined =>
    committed ? termOfLineage(app, past, lineage) : id ? app.ix.termsById.get(id) : undefined;
  if ("mentions" in change) {
    // The question reads as it was written, with each Term it mentions linked to what it is now.
    const plain = change.question.replaceAll("**", "");
    const at = text.indexOf(plain);
    const mentions = change.mentions.flatMap((m) => {
      const term = find(m.lineage, m.term);
      return term && term.id !== self ? [{ text: m.text, target: term.id }] : [];
    });
    const question = prose(app, { definition: change.question, mentions, context: change.context });
    return h(
      "div",
      { class: "change" },
      h("span", { class: "sentence" }, text.slice(0, at), question, text.slice(at + plain.length)),
    );
  }
  const subject = find(change.lineage, change.term);
  const target = "relation" in change ? find(change.targetLineage, change.relation.target) : undefined;

  // The term's name opens the sentence, after a quotation mark when a relation is told.
  const cuts: { at: number; text: string; term: Term }[] = [];
  const subjectAt = text.indexOf(change.name);
  const subjectEnd = subjectAt >= 0 && subjectAt <= 1 ? subjectAt + change.name.length : 0;
  if (subject && subject.id !== self && subjectEnd) cuts.push({ at: subjectAt, text: change.name, term: subject });
  // The term a relation points at closes the relation as it reads now.
  if (target && target.id !== self && "relation" in change) {
    const at = text.lastIndexOf(change.relation.targetName);
    if (at >= subjectEnd) cuts.push({ at, text: change.relation.targetName, term: target });
  }
  const parts: Child[] = [];
  let cursor = 0;
  for (const cut of cuts) {
    parts.push(text.slice(cursor, cut.at), termLink(app, cut.term, { text: cut.text }));
    cursor = cut.at + cut.text.length;
  }
  parts.push(text.slice(cursor));

  const line = h("div", { class: "change" }, h("span", { class: "sentence" }, parts));
  if (change.kind === "status-changed") append(line, [" ", statusMark(change.to)]);
  if (change.kind === "term-redefined") {
    // The words a definition writes as terms are linked as the term links them now.
    const definition = (words: string): DocumentFragment =>
      prose(app, { definition: words, mentions: subject?.mentions ?? [], context: subject?.context ?? "" });
    line.append(
      fold(
        app,
        `${key}|redefined`,
        "The old and the new definition",
        h(
          "dl",
          { class: "was-now" },
          h("dt", {}, "Old"),
          h("dd", { class: "definition" }, definition(change.from)),
          h("dt", {}, "New"),
          h("dd", { class: "definition" }, definition(change.to)),
        ),
      ),
    );
  }
  return line;
}

/** A status as a badge. Every status has one here: a change to "accepted" must be as plain to see as any other. */
function statusMark(status: string): HTMLSpanElement {
  return (
    statusBadge(status) ??
    h("span", { class: `badge status ${status}`, title: "Accepted: a person has accepted this term." }, status)
  );
}

/** Model Changes as a list of sentences, as it sits inside a Revision. */
export function changeList(app: App, changes: ModelChange[], options: ChangeOptions): HTMLUListElement {
  return h(
    "ul",
    { class: "reading-list compact" },
    changes.map((change, i) => h("li", {}, changeLine(app, change, { ...options, key: `${options.key}|${i}` }))),
  );
}
