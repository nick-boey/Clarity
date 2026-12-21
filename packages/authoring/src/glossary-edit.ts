export type GlossaryEdit =
  | { kind: "source"; file: string; from: number; to: number; original: string; text: string }
  | { kind: "renameContext"; context: string; name: string }
  | { kind: "renameGroup"; context: string; group: string; name: string }
  | { kind: "description"; context: string; group: string | null; description: string }
  | { kind: "promote"; context: string; group: string }
  | { kind: "extract"; context: string; folder: string }
  | { kind: "move"; term: string; context: string; group: string | null }
  | { kind: "accept"; term: string }
  | { kind: "context"; name: string; folder: string; summary: string }
  | { kind: "deleteContext"; context: string }
  | { kind: "group"; context: string; group: string }
  | { kind: "deleteGroup"; context: string; group: string }
  | { kind: "term"; context: string; group: string | null; name: string; definition: string; mentions?: string[] }
  | { kind: "rename"; term: string; name: string }
  | { kind: "definition"; term: string; definition: string; mentions?: string[] }
  | { kind: "deleteTerm"; term: string }
  | {
      kind: "relationship";
      term: string;
      index?: number;
      previousTerm?: string;
      target: string;
      verb: string;
      quantity: string;
    }
  | { kind: "deleteRelationship"; term: string; index: number }
  | { kind: "crossing"; downstream: string; upstream: string; description: string; mutual: boolean }
  | { kind: "deleteCrossing"; downstream: string; upstream: string };
