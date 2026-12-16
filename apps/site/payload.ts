// What the Site's server answers with and the front end reads. Both import these types from here,
// so the two cannot drift apart. Types only: nothing in this file runs.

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
  /** When the model last loaded, as an ISO date. */
  loadedAt: string | null;
  loadMs: number | null;
  model: Model | null;
  diagnostics: Finding[];
  error: LoadError | null;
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
