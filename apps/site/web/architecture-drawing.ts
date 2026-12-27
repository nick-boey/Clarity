// Draws a Diagram of an Architecture Model as SVG. ELK lays out the boxes, which may hold others;
// a Sequence Diagram needs no layout engine, since its order is its layout. Every Element is a
// real link, and the stylesheet colours the picture, as for the diagrams of diagram.ts.

import type { ElkNode } from "elkjs";
import type { Diagram, DiagramItem, DiagramLine } from "@clarity/architecture";
import { arrowHead, layouter, roundedPath, textWidth } from "./diagram.ts";
import type { Point } from "./diagram.ts";
import { s } from "./dom.ts";

const NAME_FONT = "600 13px";
const SMALL_FONT = "400 11px";
const LABEL_FONT = "400 11.5px";
const NAME_LINE = 17;
const SMALL_LINE = 14;
const LABEL_LINE = 14;
const PAD = 13;

/** How one box is to look. */
export interface ItemLook {
  href: string | null;
  /** A line below the name, such as the contexts an Element is built for. */
  tag: string;
  classes: (string | null)[];
  selected: boolean;
}

export interface DrawingOptions {
  look: (item: DiagramItem) => ItemLook;
  lineClasses: (line: DiagramLine) => (string | null)[];
}

/** Text broken into lines no wider than `width`. What does not fit in `most` lines is cut short. */
function wrap(text: string, font: string, width: number, most: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && textWidth(longer, font) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  if (lines.length > most) {
    lines.length = most;
    lines[most - 1] += " …";
  }
  return lines;
}
const widest = (lines: string[], font: string): number => Math.max(0, ...lines.map((l) => textWidth(l, font)));

/** What a line says. One that stands for several Connections says how many, and names them when pointed at. */
const said = (line: DiagramLine): string =>
  line.labels.length > 1 ? `${line.labels.length} connections` : (line.labels[0] ?? "");

const textLines = (lines: string[], x: number, y: number, step: number, attrs: Record<string, string>) =>
  lines.map((line, i) => s("text", { ...attrs, x, y: y + i * step }, line));

interface Box {
  item: DiagramItem;
  look: ItemLook;
  name: string[];
  small: string[];
  holds: boolean;
}

function boxOf(item: DiagramItem, look: ItemLook, holds: boolean, most = 180): Box {
  return {
    item,
    look,
    holds,
    name: holds ? [item.name] : wrap(item.name, NAME_FONT, most - 10, 3),
    small: [item.kind, holds ? "" : look.tag].filter(Boolean).flatMap((text) => wrap(text, SMALL_FONT, most, 2)),
  };
}
const boxWidth = (b: Box): number =>
  Math.ceil(Math.max(96, widest(b.name, NAME_FONT), widest(b.small, SMALL_FONT))) + PAD * 2;
const boxHeight = (b: Box): number => b.name.length * NAME_LINE + b.small.length * SMALL_LINE + 18;

/** The words in a box: in the middle, or at the top left of one that holds others. */
function wording(b: Box, width: number): SVGElement[] {
  const x = b.holds ? PAD : width / 2;
  const at = { "text-anchor": b.holds ? "start" : "middle" };
  return [
    ...textLines(b.name, x, 22, NAME_LINE, { ...at, class: "name" }),
    ...textLines(b.small, x, 22 + b.name.length * NAME_LINE - 1, SMALL_LINE, { ...at, class: "small" }),
  ];
}

function drawBox(b: Box, x: number, y: number, width: number, height: number): SVGElement {
  const { item, look, holds } = b;
  const body = s(
    "g",
    {
      class: ["item", holds ? "holds" : null, item.element ? null : "place", ...look.classes],
      dataset: { item: item.id },
      transform: `translate(${x},${y})`,
    },
    s("rect", { width, height, rx: holds ? 10 : 7 }),
    holds ? null : wording(b, width),
    s("title", {}, [item.name, item.kind, look.tag, item.description].filter(Boolean).join("\n")),
  );
  if (!look.href) return body;
  return s(
    "a",
    {
      href: look.href,
      "aria-label": [item.name, item.kind, look.tag].filter(Boolean).join(", "),
      "aria-current": look.selected ? "true" : null,
      dataset: { keepScroll: "1" },
    },
    body,
  );
}

function canvas(width: number, height: number, label: string): SVGSVGElement {
  return s("svg", {
    class: "architecture-drawing",
    viewBox: `0 0 ${Math.ceil(width)} ${Math.ceil(height)}`,
    width: Math.ceil(width),
    height: Math.ceil(height),
    role: "group",
    "aria-label": label,
  });
}

const laidOut = new Map<string, Promise<ElkNode>>();

/** The boxes of a Structure or Deployment Diagram, each in the one that holds it, with their lines. */
export async function drawBoxes(diagram: Diagram, { look, lineClasses }: DrawingOptions): Promise<SVGSVGElement> {
  const held = new Map<string | null, DiagramItem[]>();
  for (const item of diagram.items) held.set(item.parent, [...(held.get(item.parent) ?? []), item]);
  const boxes = new Map(diagram.items.map((i) => [i.id, boxOf(i, look(i), held.has(i.id))]));

  // Where things run is mostly a matter of what holds what, and long lines read best along the page.
  const down = diagram.kind !== "deployment";
  const node = (item: DiagramItem): ElkNode => {
    const b = boxes.get(item.id)!;
    const [width, height] = [boxWidth(b), boxHeight(b)];
    if (!b.holds) return { id: item.id, width, height };
    return {
      id: item.id,
      children: held.get(item.id)!.map(node),
      layoutOptions: {
        "elk.padding": `[top=${height + 6},left=16,bottom=16,right=16]`,
        "elk.nodeSize.constraints": "MINIMUM_SIZE",
        // Laid out downwards, ELK takes the two the other way round for a box that holds others.
        "elk.nodeSize.minimum": down ? `(${height + 20}, ${width})` : `(${width}, ${height + 20})`,
      },
    };
  };
  const parents = new Map(diagram.items.map((i) => [i.id, i.parent]));
  const inside = (id: string, holder: string): boolean => {
    for (let at: string | null | undefined = id; at; at = parents.get(at)) if (at === holder) return true;
    return false;
  };
  const lines = diagram.lines
    .filter((l) => boxes.has(l.from) && boxes.has(l.to) && !inside(l.from, l.to) && !inside(l.to, l.from))
    .map((line, i) => ({ id: `line-${i}`, line, label: wrap(said(line), LABEL_FONT, 150, 3) }));
  const root: ElkNode = {
    id: "root",
    children: (held.get(null) ?? []).map(node),
    edges: lines.map(({ id, line, label }) => ({
      id,
      sources: [line.from],
      targets: [line.to],
      labels: label.length
        ? [
            {
              id: `${id}-label`,
              text: label.join(" "),
              width: widest(label, LABEL_FONT) + 8,
              height: label.length * LABEL_LINE + 4,
              layoutOptions: { "elk.edgeLabels.inline": "true" },
            },
          ]
        : [],
    })),
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": down ? "DOWN" : "RIGHT",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.padding": "[top=6,left=6,bottom=6,right=6]",
      "elk.json.shapeCoords": "ROOT",
      "elk.json.edgeCoords": "ROOT",
      "elk.aspectRatio": "1.6",
      "elk.spacing.nodeNode": "22",
      "elk.spacing.edgeNode": "14",
      "elk.spacing.edgeEdge": "10",
      "elk.layered.spacing.nodeNodeBetweenLayers": "34",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
    },
  };
  // Choosing an Element draws the same picture in other colours, so where everything goes is kept.
  const key = JSON.stringify(root);
  const laying = laidOut.get(key) ?? layouter().layout(root);
  laidOut.set(key, laying);
  let laid: ElkNode;
  try {
    laid = await laying;
  } catch (error) {
    laidOut.delete(key);
    throw error;
  }

  const svg = canvas(laid.width ?? 0, laid.height ?? 0, diagram.title);
  // A line may have to cross the heading of a box to reach what lies in it, so headings go on top.
  const headings = s("g", {});
  const drawn = (laid.edges ?? []).map((edge) =>
    (edge.sections ?? []).flatMap((x): Point[] => [x.startPoint, ...(x.bendPoints ?? []), x.endPoint]),
  );
  /** How far along a box its heading goes: to the first place that no line runs through, if there is one. */
  const clear = (b: Box, x: number, y: number, width: number): number => {
    const wide = Math.max(widest(b.name, NAME_FONT), widest(b.small, SMALL_FONT));
    const [top, bottom] = [y + 6, y + boxHeight(b)];
    const free = (left: number): boolean =>
      !drawn.some((points) =>
        points.some((to, i) => {
          const from = points[i - 1];
          if (!from) return false;
          return (
            Math.max(from.x, to.x) > left - 5 &&
            Math.min(from.x, to.x) < left + wide + 5 &&
            Math.max(from.y, to.y) > top &&
            Math.min(from.y, to.y) < bottom
          );
        }),
      );
    for (let along = 0; along + wide + PAD * 2 <= width; along += 6) if (free(x + PAD + along)) return along;
    return 0;
  };
  const place = (n: ElkNode): void => {
    const [b, x, y] = [boxes.get(n.id)!, n.x ?? 0, n.y ?? 0];
    svg.append(drawBox(b, x, y, n.width ?? 0, n.height ?? 0));
    if (b.holds)
      headings.append(
        s(
          "g",
          { class: ["heading", ...b.look.classes], transform: `translate(${x + clear(b, x, y, n.width ?? 0)},${y})` },
          wording(b, n.width ?? 0),
        ),
      );
    n.children?.forEach(place);
  };
  laid.children?.forEach(place);
  const labels = s("g", {});
  for (const [i, edge] of (laid.edges ?? []).entries()) {
    const { line, label } = lines.find((l) => l.id === edge.id)!;
    const classes = lineClasses(line);
    const points = drawn[i];
    if (points.length < 2) continue;
    const title = (): SVGTitleElement => s("title", {}, line.labels.join("\n"));
    svg.append(
      s("g", { class: ["line", ...classes] }, s("path", { d: roundedPath(points) }), arrowHead(points), title()),
    );
    const at = edge.labels?.[0];
    if (at)
      labels.append(
        s(
          "g",
          { class: ["line-label", ...classes] },
          s("rect", { x: at.x ?? 0, y: at.y ?? 0, width: at.width ?? 0, height: at.height ?? 0, rx: 4 }),
          textLines(label, (at.x ?? 0) + (at.width ?? 0) / 2, (at.y ?? 0) + 12.5, LABEL_LINE, {
            "text-anchor": "middle",
          }),
          title(),
        ),
      );
  }
  svg.append(headings, labels);
  return svg;
}

const COLUMN = 188;

/** A Sequence Diagram: who takes part across the top, and each Step below the one before it. */
export function drawSequence(
  diagram: Diagram,
  { look, lineClasses, only }: DrawingOptions & { only?: (line: DiagramLine) => boolean },
): SVGSVGElement {
  const byId = new Map(diagram.items.map((i) => [i.id, i]));
  const steps = diagram.lines.map((line, i) => ({ line, n: i + 1 })).filter(({ line }) => !only || only(line));
  const taking = [...new Set(steps.flatMap(({ line }) => [line.from, line.to]))].flatMap((id) => byId.get(id) ?? []);
  const boxes = taking.map((item) => boxOf(item, look(item), false, COLUMN - 14 - PAD * 2));
  const top = Math.max(0, ...boxes.map(boxHeight)) + 6;
  const widths = boxes.map(boxWidth);
  const x = new Map(taking.map((item, i) => [item.id, 100 + i * COLUMN]));

  const body = s("g", {});
  let y = top + 18;
  for (const { line, n } of steps) {
    const [from, to] = [x.get(line.from), x.get(line.to)];
    if (from === undefined || to === undefined) continue;
    const self = from === to;
    const text = wrap(`${n}. ${line.labels.join("; ")}`, LABEL_FONT, self ? 150 : Math.abs(from - to) - 20, 5);
    y += text.length * LABEL_LINE + 14;
    const points: Point[] = self
      ? [
          { x: from, y },
          { x: from + 28, y },
          { x: from + 28, y: y + 14 },
          { x: from + 1, y: y + 14 },
        ]
      : [
          { x: from, y },
          { x: to, y },
        ];
    body.append(
      s(
        "g",
        { class: ["line", "step", line.reply ? "reply" : null, ...lineClasses(line)] },
        s("path", { d: roundedPath(points, 4) }),
        arrowHead(points),
        textLines(text, self ? from + 8 : (from + to) / 2, y - 7 - (text.length - 1) * LABEL_LINE, LABEL_LINE, {
          "text-anchor": self ? "start" : "middle",
        }),
        s("title", {}, line.labels.join("\n")),
      ),
    );
    if (self) y += 14;
  }
  const height = y + 26;
  const svg = canvas(100 + Math.max(0, taking.length - 1) * COLUMN + 180, height, diagram.title);
  taking.forEach((item, i) => {
    const centre = x.get(item.id)!;
    svg.append(
      s("line", { class: "lifeline", x1: centre, y1: top, x2: centre, y2: height - 8 }),
      drawBox(boxes[i], centre - widths[i] / 2, 3, widths[i], top - 6),
    );
  });
  svg.append(body);
  return svg;
}
