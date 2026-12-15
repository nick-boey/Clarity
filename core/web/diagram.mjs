// Small diagrams: ELK lays the graph out, this file draws it as SVG.
// Drawing our own SVG keeps every node a real link, lets the stylesheet colour the picture
// (so it follows light and dark for free) and keeps the labels the same size as the text around them.

import { h, s } from "./dom.mjs";

const NODE_FONT = "600 13px";
const SUB_FONT = "400 11px";
const EDGE_FONT = "400 11.5px";
const PAD_X = 13;
const NODE_H = 32;
const NODE_H_SUB = 46;
const LABEL_H = 18;
const LABEL_PAD = 5;

let elk = null;
let pen = null;
const geometries = new Map();

function textWidth(text, font) {
  pen ??= document.createElement("canvas").getContext("2d");
  pen.font = `${font} ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width;
}

function sized(graph) {
  return {
    nodes: graph.nodes.map((n) => ({
      ...n,
      width: Math.ceil(Math.max(textWidth(n.label, NODE_FONT), n.sub ? textWidth(n.sub, SUB_FONT) : 0)) + PAD_X * 2,
      height: n.sub ? NODE_H_SUB : NODE_H,
    })),
    edges: graph.edges.map((e, i) => ({ ...e, id: `e${i}`, labelWidth: e.label ? Math.ceil(textWidth(e.label, EDGE_FONT)) + LABEL_PAD * 2 : 0 })),
  };
}

/** Where ELK puts each node and edge. Only the geometry is cached: the same shape may be drawn with other classes. */
async function geometry(graph, direction) {
  const key = JSON.stringify([direction, graph.nodes.map((n) => [n.id, n.width, n.height]), graph.edges.map((e) => [e.from, e.to, e.labelWidth])]);
  if (geometries.has(key)) return geometries.get(key);
  elk ??= new window.ELK();
  const result = await elk.layout({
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
      labels: e.label ? [{ id: `${e.id}-label`, text: e.label, width: e.labelWidth, height: LABEL_H, layoutOptions: { "elk.edgeLabels.inline": "true" } }] : [],
    })),
  });
  const found = {
    width: Math.ceil(result.width),
    height: Math.ceil(result.height),
    nodes: new Map(result.children.map((c) => [c.id, { x: c.x, y: c.y }])),
    edges: new Map(
      (result.edges ?? []).map((e) => [
        e.id,
        {
          points: (e.sections ?? []).flatMap((section) => [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]),
          labelAt: e.labels?.[0] ? { x: e.labels[0].x, y: e.labels[0].y, width: e.labels[0].width, height: e.labels[0].height } : null,
        },
      ]),
    ),
  };
  geometries.set(key, found);
  return found;
}

async function layout(graph, direction) {
  const found = await geometry(graph, direction);
  return {
    width: found.width,
    height: found.height,
    nodes: graph.nodes.map((n) => ({ ...n, ...found.nodes.get(n.id) })),
    edges: graph.edges.map((e) => ({ ...e, ...(found.edges.get(e.id) ?? { points: [], labelAt: null }) })),
  };
}

/** A path through right-angled points with the corners rounded off. */
function roundedPath(points, radius = 7) {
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
  const last = points.at(-1);
  return `${d} L${last.x},${last.y}`;
}

function arrowHead(points) {
  const tip = points.at(-1);
  let from = points.at(-2);
  for (let i = points.length - 2; i >= 0 && Math.hypot(tip.x - from.x, tip.y - from.y) < 0.5; i--) from = points[i];
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const [length, half] = [8, 3.6];
  const at = (dx, dy) => `${tip.x + dx * Math.cos(angle) - dy * Math.sin(angle)},${tip.y + dx * Math.sin(angle) + dy * Math.cos(angle)}`;
  return s("polygon", { class: "arrow", points: `${at(0, 0)} ${at(-length, -half)} ${at(-length, half)}` });
}

function draw(laid) {
  const svg = s("svg", {
    class: "graph",
    viewBox: `0 0 ${laid.width} ${laid.height}`,
    width: laid.width,
    height: laid.height,
    role: "img",
  });
  const edgeLayer = s("g", { class: "edges" });
  const labelLayer = s("g", { class: "edge-labels" });
  const nodeLayer = s("g", { class: "nodes" });
  const parts = new Map(laid.nodes.map((n) => [n.id, []])); // node id -> elements to light up with it

  for (const e of laid.edges) {
    if (e.points.length < 2) continue;
    const group = s("g", { class: ["edge", ...(e.classes ?? [])] }, s("path", { d: roundedPath(e.points) }), e.arrow ? arrowHead(e.points) : null, e.title ? s("title", {}, e.title) : null);
    edgeLayer.append(group);
    const lit = [group];
    if (e.labelAt) {
      const { x, y, width, height } = e.labelAt;
      const label = s(
        "g",
        { class: ["edge-label", ...(e.classes ?? [])] },
        s("rect", { x, y, width, height, rx: 4 }),
        s("text", { x: x + width / 2, y: y + height / 2, "text-anchor": "middle", "dominant-baseline": "central" }, e.label),
        e.title ? s("title", {}, e.title) : null,
      );
      labelLayer.append(label);
      lit.push(label);
    }
    for (const end of [e.from, e.to]) {
      parts.get(end)?.push(...lit);
      const other = end === e.from ? e.to : e.from;
      parts.get(end)?.push({ node: other });
    }
  }

  const nodeElements = new Map();
  for (const n of laid.nodes) {
    const body = s(
      "g",
      { class: ["node", ...(n.classes ?? [])], transform: `translate(${n.x},${n.y})` },
      s("rect", { width: n.width, height: n.height, rx: n.classes?.includes("external") ? n.height / 2 : 7 }),
      s("text", { class: "name", x: n.width / 2, y: n.sub ? 18 : n.height / 2, "text-anchor": "middle", "dominant-baseline": "central" }, n.label),
      n.sub ? s("text", { class: "sub", x: n.width / 2, y: 33, "text-anchor": "middle", "dominant-baseline": "central" }, n.sub) : null,
      n.title ? s("title", {}, n.title) : null,
    );
    const element = n.href ? s("a", { href: n.href, "aria-label": n.label }, body) : body;
    nodeElements.set(n.id, body);
    nodeLayer.append(element);
  }

  // Pointing at a node lights up its relations and dims the rest, so a busy picture can be read one term at a time.
  for (const [id, lit] of parts) {
    const body = nodeElements.get(id);
    const targets = [body, ...lit.map((x) => (x.node ? nodeElements.get(x.node) : x))].filter(Boolean);
    const set = (on) => {
      svg.classList.toggle("has-hot", on);
      for (const target of targets) target.classList.toggle("hot", on);
    };
    const hit = body.parentNode?.tagName === "a" ? body.parentNode : body;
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
 *
 * @param {{nodes: object[], edges: object[]}} graph
 * @param {object} [options]
 * @param {number} [options.available]   The width the figure gets when it has a row to itself, in CSS pixels.
 * @param {number} [options.beside]      The width it gets when it sits beside text. When the graph fits there at
 *                                       close to full size it is laid out for that; otherwise for `available`.
 * @param {(where: "beside" | "below") => void} [options.onPlaced]   Told which of the two it was laid out for.
 * @param {string} [options.label]       What the picture shows, for screen readers.
 * @param {Node|string} [options.caption]
 */
export function diagram(graph, { available = 900, beside, onPlaced, label, caption } = {}) {
  const canvas = h("div", { class: "diagram-canvas" });
  const figure = h("figure", { class: "diagram" }, canvas, caption ? h("figcaption", {}, caption) : null);
  if (!graph.nodes.length) return { element: figure, ready: Promise.resolve() };

  const ready = (async () => {
    try {
      const graphSized = sized(graph);
      const right = await layout(graphSized, "RIGHT");
      let laid = right;
      const fits = (candidate, width) => candidate.width * 0.85 <= width;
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
      canvas.replaceChildren(h("p", { class: "diagram-error" }, `This diagram could not be drawn: ${error.message ?? error}`));
    }
  })();
  return { element: figure, ready };
}
