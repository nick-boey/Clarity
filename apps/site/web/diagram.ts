// Small diagrams: ELK lays the graph out, this file draws it as SVG.
// Drawing our own SVG keeps every node a real link, lets the stylesheet colour the picture
// (so it follows light and dark for free) and keeps the labels the same size as the text around them.

import type { ELK as Layouter, ElkNode } from "elkjs";
import { h, s } from "./dom.ts";
import type { Graph, GraphEdge, GraphNode } from "./graphs.ts";

const NODE_FONT = "600 13px";
const SUB_FONT = "400 11px";
const EDGE_FONT = "400 11.5px";
const PAD_X = 13;
const NODE_H = 32;
const NODE_H_SUB = 46;
const LABEL_H = 18;
const LABEL_PAD = 5;

type Direction = "RIGHT" | "DOWN";

export interface Point {
  x: number;
  y: number;
}

interface Box extends Point {
  width: number;
  height: number;
}

/** A node with the size its text needs. */
interface SizedNode extends GraphNode {
  width: number;
  height: number;
}

/** An edge with an id for ELK and the width its label needs. */
interface SizedEdge extends GraphEdge {
  id: string;
  labelWidth: number;
}

interface SizedGraph {
  nodes: SizedNode[];
  edges: SizedEdge[];
}

/** The line an edge follows and where its label sits, if it has one. */
interface EdgeGeometry {
  points: Point[];
  labelAt: Box | null;
}

/** Where ELK puts each node and edge of one graph, by id. */
interface Geometry {
  width: number;
  height: number;
  nodes: Map<string, Point>;
  edges: Map<string, EdgeGeometry>;
}

/** A graph with a place for every node and edge, ready to draw. */
interface LaidGraph {
  width: number;
  height: number;
  nodes: (SizedNode & Point)[];
  edges: (SizedEdge & EdgeGeometry)[];
}

/** Something that lights up with a node: an element, or another node, by id. */
type Lit = SVGGElement | { node: string };

/** Which of its two widths a figure was laid out for. */
export type Placement = "beside" | "below";

export interface DiagramOptions {
  /** The width the figure gets when it has a row to itself, in CSS pixels. */
  available?: number;
  /**
   * The width it gets when it sits beside text. When the graph fits there at close to full size
   * it is laid out for that; otherwise for `available`.
   */
  beside?: number;
  /** Told which of the two it was laid out for. */
  onPlaced?: (where: Placement) => void;
  /** What the picture shows, for screen readers. */
  label?: string;
  /** The id of the text that says what this diagram shows. */
  details?: string;
  caption?: Node | string;
}

/** A figure, and the promise that resolves when its graph has been drawn in it. */
export interface Figure {
  element: HTMLElement;
  ready: Promise<void>;
}

let elk: Layouter | null = null;
/** The layout engine, made when the first diagram is drawn. */
export const layouter = (): Layouter => (elk ??= new window.ELK());
let pen: CanvasRenderingContext2D | null = null;
let fontFamily: string;
const geometries = new Map<string, Geometry>();

export function textWidth(text: string, font: string): number {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) throw new Error("the browser gave no canvas to measure text with");
  // All views and themes share the same family. Reading computed style
  // between map insertions forces the browser to restyle a partial drawing.
  fontFamily ??= getComputedStyle(document.body).fontFamily;
  pen.font = `${font} ${fontFamily}`;
  return pen.measureText(text).width;
}

export function sized(graph: Graph): SizedGraph {
  return {
    nodes: graph.nodes.map((n) => ({
      ...n,
      width: Math.ceil(Math.max(textWidth(n.label, NODE_FONT), n.sub ? textWidth(n.sub, SUB_FONT) : 0)) + PAD_X * 2,
      height: n.sub ? NODE_H_SUB : NODE_H,
    })),
    edges: graph.edges.map((e, i) => ({
      ...e,
      id: `e${i}`,
      labelWidth: e.label ? Math.ceil(textWidth(e.label, EDGE_FONT)) + LABEL_PAD * 2 : 0,
    })),
  };
}

/** Where ELK puts each node and edge. Only the geometry is cached: the same shape may be drawn with other classes. */
async function geometry(graph: SizedGraph, direction: Direction): Promise<Geometry> {
  const key = JSON.stringify([
    direction,
    graph.nodes.map((n) => [n.id, n.width, n.height]),
    graph.edges.map((e) => [e.from, e.to, e.labelWidth]),
  ]);
  const known = geometries.get(key);
  if (known) return known;
  const root: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction,
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.padding": "[top=6,left=6,bottom=6,right=6]",
      "elk.spacing.nodeNode": "18",
      "elk.spacing.edgeNode": "14",
      "elk.spacing.edgeEdge": "10",
      "elk.spacing.edgeLabel": "3",
      "elk.spacing.labelLabel": "4",
      "elk.spacing.componentComponent": "22",
      "elk.layered.spacing.nodeNodeBetweenLayers": "30",
      "elk.layered.spacing.edgeNodeBetweenLayers": "14",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "10",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.layered.thoroughness": "30",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
    },
    children: graph.nodes.map((n) => ({ id: n.id, width: n.width, height: n.height })),
    edges: graph.edges.map((e) => ({
      id: e.id,
      sources: [e.from],
      targets: [e.to],
      // "inline" puts the label on the line itself, so there is no doubt which edge it belongs to.
      labels: e.label
        ? [
            {
              id: `${e.id}-label`,
              text: e.label,
              width: e.labelWidth,
              height: LABEL_H,
              layoutOptions: { "elk.edgeLabels.inline": "true" },
            },
          ]
        : [],
    })),
  };
  // ELK fills in every position and size it is asked for, so the zeros below are never used.
  const result: ElkNode = await layouter().layout(root);
  const found: Geometry = {
    width: Math.ceil(result.width ?? 0),
    height: Math.ceil(result.height ?? 0),
    nodes: new Map((result.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }])),
    edges: new Map(
      (result.edges ?? []).map((e) => {
        const label = e.labels?.[0];
        return [
          e.id,
          {
            points: (e.sections ?? []).flatMap((section) => [
              section.startPoint,
              ...(section.bendPoints ?? []),
              section.endPoint,
            ]),
            labelAt: label
              ? { x: label.x ?? 0, y: label.y ?? 0, width: label.width ?? 0, height: label.height ?? 0 }
              : null,
          },
        ];
      }),
    ),
  };
  geometries.set(key, found);
  return found;
}

export async function layout(graph: SizedGraph, direction: Direction): Promise<LaidGraph> {
  const found = await geometry(graph, direction);
  return {
    width: found.width,
    height: found.height,
    nodes: graph.nodes.map((n) => ({ ...n, ...(found.nodes.get(n.id) ?? { x: 0, y: 0 }) })),
    edges: graph.edges.map((e) => ({ ...e, ...(found.edges.get(e.id) ?? { points: [], labelAt: null }) })),
  };
}

/** A path through right-angled points with the corners rounded off. */
export function roundedPath(points: Point[], radius = 7): string {
  if (points.length < 2) return "";
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const before = Math.hypot(b.x - a.x, b.y - a.y);
    const after = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, before / 2, after / 2);
    if (r < 0.5) {
      d += ` L${b.x},${b.y}`;
      continue;
    }
    const p = { x: b.x - ((b.x - a.x) / before) * r, y: b.y - ((b.y - a.y) / before) * r };
    const q = { x: b.x + ((c.x - b.x) / after) * r, y: b.y + ((c.y - b.y) / after) * r };
    d += ` L${p.x},${p.y} Q${b.x},${b.y} ${q.x},${q.y}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last.x},${last.y}`;
}

export function arrowHead(points: Point[]): SVGPolygonElement {
  const tip = points[points.length - 1];
  let from = points[points.length - 2];
  for (let i = points.length - 2; i >= 0 && Math.hypot(tip.x - from.x, tip.y - from.y) < 0.5; i--) from = points[i];
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const [length, half] = [8, 3.6];
  const at = (dx: number, dy: number): string =>
    `${tip.x + dx * Math.cos(angle) - dy * Math.sin(angle)},${tip.y + dx * Math.sin(angle) + dy * Math.cos(angle)}`;
  return s("polygon", { class: "arrow", points: `${at(0, 0)} ${at(-length, -half)} ${at(-length, half)}` });
}

export function drawNode(n: SizedNode & Point) {
  return s(
    "g",
    { class: ["node", ...(n.classes ?? [])], dataset: { node: n.id }, transform: `translate(${n.x},${n.y})` },
    s("rect", { width: n.width, height: n.height, rx: n.classes?.includes("external") ? n.height / 2 : 7 }),
    s(
      "text",
      {
        class: "name",
        x: n.width / 2,
        y: n.sub ? 18 : n.height / 2,
        "text-anchor": "middle",
        "dominant-baseline": "central",
      },
      n.label + (n.sub ? " " : ""),
    ),
    n.sub
      ? s(
          "text",
          { class: "sub", x: n.width / 2, y: 33, "text-anchor": "middle", "dominant-baseline": "central" },
          n.sub,
        )
      : null,
    n.title ? s("title", {}, n.title) : null,
  );
}

export function draw(laid: LaidGraph): SVGSVGElement {
  const svg = s("svg", {
    class: "graph",
    viewBox: `0 0 ${laid.width} ${laid.height}`,
    width: laid.width,
    height: laid.height,
    role: "group",
  });
  const edgeLayer = s("g", { class: "edges" });
  const labelLayer = s("g", { class: "edge-labels" });
  const nodeLayer = s("g", { class: "nodes" });
  const parts = new Map<string, Lit[]>(laid.nodes.map((n) => [n.id, []])); // node id -> elements to light up with it

  for (const e of laid.edges) {
    if (e.points.length < 2) continue;
    const group = s(
      "g",
      { class: ["edge", ...(e.classes ?? [])], dataset: { from: e.from, to: e.to } },
      s("path", { d: roundedPath(e.points) }),
      e.arrow ? arrowHead(e.points) : null,
      e.title ? s("title", {}, e.title) : null,
    );
    edgeLayer.append(group);
    const lit = [group];
    if (e.labelAt) {
      const { x, y, width, height } = e.labelAt;
      const label = s(
        "g",
        { class: ["edge-label", ...(e.classes ?? [])], dataset: { from: e.from, to: e.to } },
        s("rect", { x, y, width, height, rx: 4 }),
        s(
          "text",
          { x: x + width / 2, y: y + height / 2, "text-anchor": "middle", "dominant-baseline": "central" },
          e.label,
        ),
        e.title ? s("title", {}, e.title) : null,
      );
      labelLayer.append(label);
      group.addEventListener("pointerenter", () => label.classList.add("hot"));
      group.addEventListener("pointerleave", () => label.classList.remove("hot"));
      lit.push(label);
    }
    if (!e.classes?.includes("ghost")) {
      for (const end of [e.from, e.to]) {
        parts.get(end)?.push(...lit);
        const other = end === e.from ? e.to : e.from;
        parts.get(end)?.push({ node: other });
      }
    }
  }

  const nodeElements = new Map<string, SVGGElement>();
  for (const n of laid.nodes) {
    const body = drawNode(n);
    const element = n.href
      ? s("a", { href: n.href, "aria-label": [n.label, n.sub].filter(Boolean).join(" ") }, body)
      : body;
    nodeElements.set(n.id, body);
    nodeLayer.append(element);
  }

  // Pointing at a node lights up its relations and dims the rest, so a busy picture can be read one term at a time.
  for (const [id, lit] of parts) {
    const body = nodeElements.get(id);
    if (!body || body.classList.contains("ghost")) continue;
    const targets = [body, ...lit.map((x) => (x instanceof SVGGElement ? x : nodeElements.get(x.node)))].filter(
      (x) => x !== undefined,
    );
    const set = (on: boolean): void => {
      svg.classList.toggle("has-hot", on);
      for (const target of targets) target.classList.toggle("hot", on);
    };
    const hit = body.parentNode instanceof SVGAElement ? body.parentNode : body;
    hit.addEventListener("pointerenter", () => set(true));
    hit.addEventListener("pointerleave", () => set(false));
    hit.addEventListener("focus", () => set(true));
    hit.addEventListener("blur", () => set(false));
  }

  svg.append(edgeLayer, labelLayer, nodeLayer);
  return svg;
}

/**
 * A figure holding the drawn graph. `ready` resolves when it has been laid out and drawn; the caller
 * waits for it before swapping a view in, so the page does not jump as diagrams arrive.
 */
export function diagram(
  graph: Graph,
  { available = 900, beside, onPlaced, label, caption, details }: DiagramOptions = {},
): Figure {
  const canvas = h("div", { class: "diagram-canvas" });
  const figure = h(
    "figure",
    { class: "diagram", "aria-details": details },
    canvas,
    caption ? h("figcaption", {}, caption) : null,
  );
  if (!graph.nodes.length) return { element: figure, ready: Promise.resolve() };

  const ready = (async () => {
    try {
      const graphSized = sized(graph);
      const right = await layout(graphSized, "RIGHT");
      let laid = right;
      const fits = (candidate: LaidGraph, width: number): boolean => candidate.width * 0.85 <= width;
      if (beside && fits(right, beside)) {
        onPlaced?.("beside");
      } else {
        // Wider than the space: try top to bottom, and keep whichever stays larger on the page.
        const down = right.width > (beside ?? available) ? await layout(graphSized, "DOWN") : right;
        if (beside && fits(down, beside)) {
          laid = down;
          onPlaced?.("beside");
        } else {
          if (Math.min(1, available / down.width) > Math.min(1, available / right.width) + 0.04) laid = down;
          onPlaced?.("below");
        }
      }
      const svg = draw(laid);
      if (label) svg.setAttribute("aria-label", label);
      // Shrink to fit, but never so far that labels become unreadable: past that, scroll sideways.
      svg.style.minWidth = `${Math.round(laid.width * 0.8)}px`;
      canvas.replaceChildren(svg);
    } catch (error) {
      canvas.replaceChildren(
        h(
          "p",
          { class: "diagram-error" },
          `This diagram could not be drawn: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    }
  })();
  return { element: figure, ready };
}
