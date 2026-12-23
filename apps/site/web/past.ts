// The History as the views read it: which Lineage a term is in, how often it has changed, and
// what the Working Copy changes about it.

import type { Lineage, ModelChange } from "@clarity/history/changes";
import type { Term } from "@clarity/model";
import type { HistoryPayload } from "../payload.ts";
import type { App } from "./app.ts";

/** What /api/history answered with, laid out for looking things up. */
export interface Past {
  /** The History, or null when the past could not be read at all; `error` then says why. */
  history: NonNullable<HistoryPayload["history"]> | null;
  error: string | null;
  /** By Lineage id. */
  lineages: Map<string, Lineage>;
  /** The id of the Lineage of each term the newest commit holds, by the term's id. */
  lineageOf: Map<string, string>;
  /** Each Lineage that was joined to another, and the Lineage it is part of now. */
  joined: Map<string, string>;
  /** What the Working Copy changes and is not yet committed. Empty when that could not be worked out. */
  uncommitted: ModelChange[];
  uncommittedError: string | null;
  /** The id a term has in the Working Copy, by the id it has in the newest commit, where the two differ. */
  idNow: Map<string, string>;
  /** The other way round: the id a term has in the newest commit, by its id in the Working Copy. */
  idBefore: Map<string, string>;
}

export function readPast(payload: HistoryPayload): Past {
  const { history } = payload;
  const uncommitted = payload.uncommitted ?? [];
  const idNow = new Map<string, string>();
  const idBefore = new Map<string, string>();
  for (const change of uncommitted) {
    if (change.kind !== "term-renamed" && change.kind !== "term-moved") continue;
    idNow.set(change.was, change.term);
    idBefore.set(change.term, change.was);
  }
  return {
    history,
    error: payload.error ?? null,
    lineages: new Map((history?.lineages ?? []).map((lineage) => [lineage.id, lineage])),
    lineageOf: new Map(Object.entries(history?.lineageOf ?? {})),
    joined: new Map(Object.entries(history?.joined ?? {})),
    uncommitted,
    uncommittedError: payload.uncommittedError ?? null,
    idNow,
    idBefore,
  };
}

/** The Lineage of a term of the model shown, or nothing when no commit holds the term yet. */
export function lineageOfTerm(past: Past, termId: string): Lineage | undefined {
  const id = past.lineageOf.get(past.idBefore.get(termId) ?? termId);
  return id === undefined ? undefined : past.lineages.get(id);
}

/** How many Model Changes the History holds for a term of the model shown. */
export function changeCount(past: Past, termId: string): number {
  return lineageOfTerm(past, termId)?.changes.length ?? 0;
}

/** The Terms a Model Change is told of: every one an Open Question mentions, or the one it is about. */
export function termsOfChange(change: ModelChange): { term: string; lineage?: string }[] {
  if (change.kind === "context-map-changed") return [];
  return "mentions" in change ? change.mentions : [{ term: change.term, lineage: change.lineage }];
}

/** What the Working Copy changes about one term and is not yet committed. */
export function uncommittedOf(past: Past, termId: string): ModelChange[] {
  return past.uncommitted.filter((change) => termsOfChange(change).some((t) => t.term === termId));
}

/** The term a Lineage is now, when that term is still in the model shown. */
export function termOfLineage(app: App, past: Past, lineageId: string | undefined): Term | undefined {
  if (lineageId === undefined) return undefined;
  const id = past.lineages.get(past.joined.get(lineageId) ?? lineageId)?.term;
  return id ? app.ix.termsById.get(past.idNow.get(id) ?? id) : undefined;
}
