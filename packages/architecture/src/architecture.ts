// The Architecture Model: what a team's software is made of, how its parts use each other, where
// they run, and the Diagrams the team chose to draw of it. It is one plain form, whatever the team
// writes its architecture in, so that a View and a Check need to know only this one.
//
// Nothing here reads a file, so the browser can import it.

/** How closely an Element is looked at, from the outside in. */
export const LEVELS = ["person", "system", "container", "component"] as const;
export type Level = (typeof LEVELS)[number];

export interface Element {
  id: string;
  name: string;
  /** The Element that holds it. */
  parent: string | null;
  /** Null where what the team wrote does not say. */
  level: Level | null;
  /** What the team calls this sort of Element, such as "database". */
  kind: string;
  technology: string;
  description: string;
  /** Where the code of its Modules lies, as the Module Map has it. */
  modules: string[];
}

export interface Connection {
  from: string;
  to: string;
  label: string;
}

export type DiagramKind = "structure" | "sequence" | "deployment";

/** One box of a Diagram. */
export interface DiagramItem {
  id: string;
  name: string;
  /** The box it is drawn in. */
  parent: string | null;
  /** The Element it stands for. Null for a Deployment Node that is no Element. */
  element: string | null;
  /** What sort of thing it is, in a few words. */
  kind: string;
  description: string;
}

/** One line of a Diagram. In a Sequence Diagram each is a Step, and they are in order. */
export interface DiagramLine {
  /** The ids of two items. */
  from: string;
  to: string;
  /** What each Connection it stands for says. One line often stands for several. */
  labels: string[];
  /** The Step answers an earlier one. */
  reply?: boolean;
}

export interface Diagram {
  id: string;
  title: string;
  description: string;
  kind: DiagramKind;
  items: DiagramItem[];
  lines: DiagramLine[];
}

export interface Architecture {
  elements: Element[];
  connections: Connection[];
  diagrams: Diagram[];
}

/** An Element and everything that holds it, from the inside out. */
export function lineage(byId: ReadonlyMap<string, Element>, id: string): Element[] {
  const found: Element[] = [];
  for (let at = byId.get(id); at && !found.includes(at); at = at.parent ? byId.get(at.parent) : undefined)
    found.push(at);
  return found;
}
