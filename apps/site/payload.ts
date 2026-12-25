// What the Site's server answers with and the front end reads. Both import these types from here,
// so the two cannot drift apart. Types only: nothing in this file runs.

import type { Architecture } from "@clarity/architecture";
import type { DocumentContent, DocumentSurvey } from "@clarity/architecture/document";
import type { Module, ModuleSurvey } from "@clarity/architecture/module-map";
import type { Lineage, ModelChange, StoredRevision } from "@clarity/history/changes";
import type { Finding, Model } from "@clarity/model";

/** Why the last load of the model failed. */
export interface LoadError {
  message: string;
  stack: string;
  /** When it failed, as an ISO date. */
  at: string;
}

/** What /api/model answers with. `model` is always the last one that loaded. */
export interface ModelPayload {
  /** The name of the on-disk format, shown in the header. */
  format: string;
  modelDir: string;
  /** Counts the loads, so the front end can tell whether it has the latest. */
  version: number;
  /** Only present on a writable local Site. */
  revision?: string;
  /** When the model last loaded, as an ISO date. */
  loadedAt: string | null;
  loadMs: number | null;
  model: Model | null;
  diagnostics: Finding[];
  error: LoadError | null;
}

/** What /api/history answers with: the History of the model, and what the Working Copy changes. */
export interface HistoryPayload {
  /** Null when the past could not be read at all; `error` then says why. */
  history: {
    /** The branch whose Mainline is followed. */
    branch: string;
    /** The hash of the newest Commit of that branch. */
    tip: string;
    /** True when only the newest commits were fetched, so the History starts later than it began. */
    shallow: boolean;
    /** Oldest first. */
    revisions: StoredRevision[];
    lineages: Lineage[];
    /** The id of the Lineage of each term the newest Commit holds, by the term's id. */
    lineageOf: Record<string, string>;
    /** Each Lineage that was joined to another, by its id, and the id of the Lineage it is part of now. */
    joined: Record<string, string>;
  } | null;
  /** What is changed in the Working Copy and not yet committed. Null when it could not be worked out; `uncommittedError` then says why. */
  uncommitted: ModelChange[] | null;
  uncommittedError?: string;
  error?: string;
}

/** What /api/modules answers with: the Module Map set beside the code. */
export type ModulesPayload = ModuleSurvey;

/** What /api/documents answers with: the Documents and Decision Records, and the contexts each is about. */
export type DocumentsPayload = DocumentSurvey;

/** What /api/document answers with: what one of them says. */
export type DocumentPayload = DocumentContent;

/** What /api/architecture answers with: the Architecture Model and the Modules its Elements are built from. */
export interface ArchitecturePayload {
  /** Null when there is none, or it could not be read. The findings say which. */
  architecture: Architecture | null;
  modules: Module[];
  findings: Finding[];
}

/** One line of a model file and its number, counted from 1. */
export interface SourceLine {
  n: number;
  text: string;
}

/** What /api/source answers with: the raw lines of a model file around a location. */
export interface SourcePayload {
  file: string;
  line: number | null;
  from: number;
  to: number;
  /** How many lines the file has. */
  total: number;
  lines: SourceLine[];
}

/** What any /api/ address answers with when it cannot do what was asked. */
export interface ErrorPayload {
  error: string;
}

/** The data of the "hello" event that opens /api/events. */
export interface HelloEvent {
  version: number;
}

/** The data of a "reload" event on /api/events. `ok` is false when the load failed. */
export interface ReloadEvent {
  version: number;
  ok: boolean;
}
