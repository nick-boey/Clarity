// What Clarity knows of a Document or a Decision Record. Nothing here reads a file, so the browser
// can import it: documents.ts finds them, and markdown.ts takes one apart.

import type { Finding } from "@clarity/model";

/** A Document as a list of them shows it. */
export interface DocumentSummary {
  /** From the root, with "/" between its parts. */
  path: string;
  title: string;
  /** The ids of the contexts it is about. None for one about the whole repository. */
  contexts: string[];
}

export interface DecisionRecord extends DocumentSummary {
  /** As it is written, such as "accepted". Empty when it says nothing. */
  status: string;
  /** The paths of the Modules it names. */
  modules: string[];
}

export interface DocumentSurvey {
  documents: DocumentSummary[];
  decisions: DecisionRecord[];
  /** The context of each glossary that has one, by the glossary's path. */
  glossaries: Record<string, string>;
  findings: Finding[];
}

/** What one Markdown file says. */
export interface DocumentContent {
  path: string;
  title: string;
  /** Without the heading that gave it its title. */
  blocks: Block[];
}

/** Where a link leads. */
export type Target =
  /** Another Markdown file of the repository, or a heading in it. */
  | { document: string; at?: string }
  /** A heading of the same file. */
  | { at: string }
  /** A file of the repository that is not Markdown. */
  | { file: string }
  | { url: string };

export type Inline =
  | string
  | { type: "strong" | "em" | "del"; content: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; to: Target; content: Inline[] }
  | { type: "image"; from: Target; alt: string }
  | { type: "break" };

export type Block =
  | { type: "heading"; depth: number; id: string; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | { type: "code"; language: string; text: string }
  | { type: "quote"; content: Block[] }
  | { type: "list"; start: number | null; items: { done: boolean | null; content: Block[] }[] }
  | { type: "table"; align: (string | null)[]; head: Inline[][]; rows: Inline[][][] }
  | { type: "rule" };
