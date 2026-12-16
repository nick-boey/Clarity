// The History Store port, and two Store Adapters: one that keeps the store in a file and one that
// keeps it in memory. A store holds nothing that cannot be rebuilt from the commits.

import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ModelChange } from "./changes.ts";
import type { Commit } from "./git.ts";

/** One Revision as the store keeps it: its Commit and the Model Changes that led to it. */
export interface StoredRevision {
  commit: Commit;
  /** True when the Translator could not read the files of this Commit in full. It has no changes. */
  unreadable?: true;
  /** The first thing the Translator could not read, in its own words. */
  reason?: string;
  changes: ModelChange[];
}

/** What a store was built from. A store built from anything else is of no use and is rebuilt. */
export interface StoreHeader {
  /** Goes up whenever Clarity would read the same commits differently. */
  reader: number;
  /** The name of the Authored Format. */
  format: string;
  /** The branch whose Mainline is followed. */
  branch: string;
  /** The model's directory inside the repository. */
  prefix: string;
}

export interface Stored {
  header: StoreHeader;
  /** Oldest first. */
  revisions: StoredRevision[];
  /** The hash of the Commit up to which the store holds the History. */
  checkpoint: string | null;
}

/** The port. An adapter keeps the Revisions in order, and gives back exactly what it was given. */
export interface HistoryStore {
  /** Everything kept, or null when nothing is kept or what is kept cannot be read. */
  read(): Promise<Stored | null>;
  /** Add Revisions to the end and move the Checkpoint. The header is kept when the store is empty. */
  append(header: StoreHeader, revisions: StoredRevision[], checkpoint: string): Promise<void>;
  /** Empty the store. */
  clear(): Promise<void>;
}

/** A store that lasts as long as the program does. */
export function memoryStore(): HistoryStore {
  let stored: Stored | null = null;
  return {
    read: async () => (stored ? structuredClone(stored) : null),
    append: async (header, revisions, checkpoint) => {
      stored ??= { header, revisions: [], checkpoint: null };
      stored.revisions.push(...structuredClone(revisions));
      stored.checkpoint = checkpoint;
    },
    clear: async () => {
      stored = null;
    },
  };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isHeader = (value: unknown): value is StoreHeader =>
  isObject(value) &&
  typeof value.reader === "number" &&
  typeof value.format === "string" &&
  typeof value.branch === "string" &&
  typeof value.prefix === "string";
// The changes themselves are taken as written: the header's `reader` says which Clarity wrote them.
const isRevision = (value: unknown): value is StoredRevision =>
  isObject(value) && isObject(value.commit) && typeof value.commit.hash === "string" && Array.isArray(value.changes);

/**
 * A store kept in one file, a line of JSON to each entry: the header first, then every Revision
 * in order, with a line for the Checkpoint each time it moves. Lines are only ever added.
 */
export function fileStore(path: string): HistoryStore {
  return {
    read: async () => {
      let lines: string[];
      try {
        lines = (await readFile(path, "utf8")).split("\n").filter(Boolean);
      } catch {
        return null;
      }
      try {
        const [first, ...rest] = lines.map((line): unknown => JSON.parse(line));
        if (!isObject(first) || !isHeader(first.header)) return null;
        const stored: Stored = { header: first.header, revisions: [], checkpoint: null };
        for (const entry of rest) {
          if (isRevision(entry)) stored.revisions.push(entry);
          else if (isObject(entry) && typeof entry.checkpoint === "string") stored.checkpoint = entry.checkpoint;
          else return null;
        }
        return stored;
      } catch {
        // A file cut short or written by something else. It is rebuilt.
        return null;
      }
    },
    append: async (header, revisions, checkpoint) => {
      await mkdir(dirname(path), { recursive: true });
      const lines = [...revisions, { checkpoint }].map((entry) => `${JSON.stringify(entry)}\n`).join("");
      try {
        await readFile(path);
        await appendFile(path, lines);
      } catch {
        await writeFile(path, `${JSON.stringify({ header })}\n${lines}`);
      }
    },
    clear: async () => {
      await rm(path, { force: true });
    },
  };
}
