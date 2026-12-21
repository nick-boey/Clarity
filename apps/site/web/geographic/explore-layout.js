import { nestPlots } from "./nesting.js";
import { crossingList } from "./crossing-list.js";
import { singleRelationTerms, reclaimSingleRelations } from "./single-relation-terms.js";
// Only compact Term cards change the layout as individual Terms fold.
import { animated, flowEdge, isMoving, moveTermFolds } from "./explore-motion.ts";
import { installPointers } from "./explore-pointers.js";
import { termFolds, cardRows, decorateCards, drawFoldedTerms } from "./term-folds.js";
import { focusRoutes } from "./focus-routes.js";
import { streets, planHighways, onBoundary } from "./explore-routes.js";
import { crossingCount, crossingSummary, layoutCrossings, outsideId, pairKey, places } from "./crossings.js";
import { plural } from "../ui.ts";
import { h, s } from "../dom.ts";

import { drawPlateaus } from "./terrain.js";
import { draw, roundedPath, layout, sized, textWidth } from "../diagram.ts";
import { termGraph, termHref } from "../graphs.ts";
const center = (b) => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});
const position = (el, b) => {
  Object.assign(el.style, {
    left: b.x + "px",
    top: b.y + "px",
    width: b.width + "px",
    height: b.height + "px",
  });
};
const shift = (p, d) => ({
  x: p.x + d.x,
  y: p.y + d.y,
});
const pair = (a, b) => JSON.stringify([a, b]);
// The arrowhead at the end of a path, as the points of a triangle.
function head(points) {
  const tip = points.at(-1);
  const from = points.findLast((p) => Math.hypot(tip.x - p.x, tip.y - p.y) > 0.5) ?? tip;
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const at = (dx, dy) =>
    `${tip.x + dx * Math.cos(angle) - dy * Math.sin(angle)},${tip.y + dx * Math.sin(angle) + dy * Math.cos(angle)}`;
  return `${at(0, 0)} ${at(-12, -5.4)} ${at(-9.5, 0)} ${at(-12, 5.4)}`;
}
// Small chevrons along the straight stretches of a path, pointing the way its Relations run,
// so the direction can be read where neither end is in sight.
function waymarks(points, way, label, placed, size = 4.2) {
  const [gap, margin] = [230, 34];
  let d = "";
  for (let i = 1; i < points.length; i++) {
    const [a, b] = way > 0 ? [points[i - 1], points[i]] : [points[i], points[i - 1]];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 2 * margin + 12) continue;
    const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
    const count = Math.max(1, Math.round((length - 2 * margin) / gap));
    for (let n = 0; n < count; n++) {
      const along = margin + ((length - 2 * margin) * (n + 0.5)) / count + size / 2;
      const [x, y] = [a.x + ux * along, a.y + uy * along];
      if (
        label &&
        x > label.x - 6 &&
        x < label.x + label.width + 6 &&
        y > label.y - 6 &&
        y < label.y + label.height + 6
      )
        continue;
      // Paths that run together would stack their chevrons, so the first to claim a spot keeps it.
      if (placed.some((p) => Math.abs(p.x - x) < 20 && Math.abs(p.y - y) < 20)) continue;
      placed.push({ x, y });
      const wing = (side) => `${x - ux * size - uy * size * side},${y - uy * size + ux * size * side}`;
      d += `M${wing(1)} L${x},${y} L${wing(-1)}`;
    }
  }
  return d;
}
export const groupKey = pair;
// The terrain and the dashed borders use exactly the same fixed divisions.
// Extend lines at the perimeter past the irregular rim before clipping the dashes.
function dividePlot(p) {
  const divisions = [];
  const cells = new Map();
  for (let i = 0; i < p.groups.length;) {
    const first = p.groups[i++];
    const second = p.groups[i]?.y === first.y ? p.groups[i++] : undefined;
    const next = p.groups[i];
    const top = first === p.groups[0] ? p.y : first.y - 14;
    const bottom = next ? next.y - 14 : p.y + p.height;
    const split = second ? (first.x + first.width + second.x) / 2 : p.x + p.width;
    if (next) divisions.push({ x: p.x - 60, y: bottom, dx: p.width + 120, dy: 0 });
    if (second) {
      const start = top === p.y ? top - 60 : top;
      divisions.push({ x: split, y: start, dx: 0, dy: (next ? bottom : bottom + 60) - start });
    }
    for (const group of second ? [first, second] : [first]) {
      const left = group === first ? p.x : split;
      const right = group === first ? split : p.x + p.width;
      cells.set(group.id, {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      });
    }
  }
  return { cells, divisions };
}

function drawDivisions(p, borders, index) {
  const id = "plot-clip-" + index;
  const layer = s("g", {
    "clip-path": "url(#" + id + ")",
    dataset: { divisions: p.id },
  });
  borders.append(s("clipPath", { id }, s("path", { d: p.outline })), layer);
  for (const { x, y, dx, dy } of p.divisions) {
    layer.append(s("path", { class: "division", d: "M" + x + "," + y + "l" + dx + "," + dy }));
  }
  for (const group of p.groups) {
    if (!group.name) continue;
    const cell = p.cells.get(group.id);
    const x = cell.x === p.x ? cell.x - 60 : cell.x;
    const y = cell.y === p.y ? cell.y - 60 : cell.y;
    const right = cell.x + cell.width,
      bottom = cell.y + cell.height;
    const r = right === p.x + p.width ? right + 60 : right;
    const b = bottom === p.y + p.height ? bottom + 60 : bottom;
    layer.append(
      s("path", {
        class: "group-border",
        dataset: { parent: p.id, group: group.name },
        d: "M" + x + "," + y + "H" + r + "V" + b + "H" + x + "Z",
      }),
    );
  }
}
function heading(state, p, group) {
  const name = group?.name ?? p.name;
  const kind = group ? "group" : "context";
  return h(
    "div",
    { class: ["map-heading", kind + "-heading"] },
    h(
      "button",
      {
        class: kind + "-name",
        "data-tip": "Fit " + name + " to view",
        onclick: () => state.inspect(p.id, group?.name),
      },
      name,
    ),
  );
}
function sizeHeading(el, name, width) {
  const units = textWidth(name, "650 100px") / 100 + 0.65;
  el.style.setProperty("--heading-limit", Math.max(1, (width - 12) / units) + "px");
}
// Reserve the larger group-level heading even at other zoom levels, so that
// changing the level of detail does not move the routes.
function contextHeading(p) {
  return {
    x: p.x,
    y: p.y - (p.parent ? 194 : 104),
    width: textWidth(p.name, "650 38px") + 84,
    headingWidth: textWidth(p.name, "650 18px") + 12,
    height: 62,
  };
}
async function geography(app, graph, owner, folds, omitted, groupBoundaries) {
  const membership = app.ix.termsById;
  const plots = [];
  for (const c of places(app.model)) {
    const rows = new Map();
    for (const n of graph.nodes) {
      if (owner.get(n.id) !== c.id || omitted.has(n.id)) continue;
      // One layout per context lets relationships across Groups influence both
      // term placement and routing when the internal boundaries are off.
      const name = groupBoundaries ? (membership.get(n.id)?.group ?? "") : "";
      if (!rows.has(name)) rows.set(name, new Set());
      rows.get(name).add(n.id);
    }
    const groups = [];
    let width = Math.max(430, textWidth(c.name, "650 38px") + 84);
    for (const [name, ids] of rows) {
      const measured = sized({
        nodes: graph.nodes.filter((n) => ids.has(n.id)),
        edges: graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to)),
      });
      for (const n of measured.nodes) {
        n.width += 14;
        n.height += 6;
        folds.measure(n);
      }
      for (const e of measured.edges) if (e.label) e.labelWidth += 12;
      let g = await layout(measured, "RIGHT");
      if (g.width > 850 && g.width > 2 * g.height) {
        const vertical = await layout(measured, "DOWN");
        if (Math.max(vertical.width, vertical.height) < g.width) g = vertical;
      }
      const box = {
        id: "$" + c.id + "/" + groups.length,
        name,
        graph: g,
        x: 0,
        y: 0,
        width: Math.max(g.width + 48, textWidth(name, "600 15px") + 66, 300),
        height: g.height + 68,
      };
      groups.push(box);
      width = Math.max(width, box.width + 60);
    }
    // Pack neighbouring terraces into short rows to avoid long, narrow contexts.
    let y = 20;
    for (let i = 0; i < groups.length;) {
      const a = groups[i++],
        b = groups[i];
      if (b && a.width + b.width + 40 <= Math.max(1030, width - 60)) {
        const rowWidth = a.width + b.width + 40;
        width = Math.max(width, rowWidth + 60);
        a.x = -rowWidth / 2;
        b.x = a.x + a.width + 40;
        a.y = b.y = y;
        y += Math.max(a.height, b.height) + 28;
        i++;
      } else {
        a.x = -a.width / 2;
        a.y = y;
        y += a.height + 28;
      }
    }
    plots.push({
      id: c.id,
      parent: c.parent,
      name: c.name,
      external: c.external,
      x: 0,
      y: 0,
      width,
      height: Math.max(160, y + 4),
      groups,
    });
  }
  // Keep authored context order. Pack the last row symmetrically. The External Systems that
  // have Terms follow in rows of their own, set apart from the Bounded Contexts.
  const { roots, ordered } = nestPlots(plots);
  const inside = roots.filter((p) => !p.external);
  const cols = Math.max(1, Math.ceil(Math.sqrt(inside.length || roots.length)));
  const rows = [];
  for (const list of [inside, plots.filter((p) => p.external)])
    for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols));
  const widths = Array.from({ length: cols }, (_, i) => Math.max(0, ...rows.map((row) => row[i]?.width ?? 0)));
  const gap = 265;
  const rowGap = 315;
  const width = widths.reduce((a, b) => a + b + gap, 0);
  let top = gap / 2;
  for (const [index, row] of rows.entries()) {
    if (row[0].external && !rows[index - 1]?.[0].external && index) top += 150;
    const height = Math.max(...row.map((p) => p.height));
    let left = gap / 2 + (row.length === 1 ? (width - widths[0] - gap) / 2 : 0);
    for (const [j, p] of row.entries()) {
      p.x = left + (widths[j] - p.width) / 2;
      p.y = top + (height - p.height) / 2;
      left += widths[j] + gap;
    }
    top += height + rowGap;
  }
  for (const p of ordered) {
    for (const child of p.children) {
      child.x += p.x;
      child.y += p.y;
    }
    for (const g of p.groups) {
      g.x += p.x + p.width / 2;
      g.y += p.y;
    }
    Object.assign(p, dividePlot({ ...p, height: p.localHeight }));
  }
  const byId = new Map(ordered.map((p) => [p.id, p]));
  let previous, planned;
  function routes(pairs, state) {
    if (previous !== pairs) {
      const obstacles = ordered.filter((p) => state.representative(p.id) === p.id);
      // Only separate regions need a route. Direct relatives meet once,
      // on the child's rim. Use the visible ends after folding.
      const shared = new Map();
      const separate = [];
      for (const [key, { a, b }] of pairs) {
        if (byId.get(a)?.parent === b) shared.set(key, byId.get(a));
        else if (byId.get(b)?.parent === a) shared.set(key, byId.get(b));
        else separate.push([a, b]);
      }
      planned = { shared, paths: planHighways(obstacles, obstacles.map(contextHeading), separate) };
      previous = pairs;
    }
    return planned;
  }
  return {
    plots: ordered,
    routes,
    width: Math.max(width, 1),
    height: top - rowGap + gap / 2,
  };
}
function bindBundle(el, ends, state) {
  el.dataset.tip = ends.map((end) => end.title).join("\n");
  el.bundle = { ends, select: (end) => state.relate([end]) };
}
// The point half way along a path.
/** The point a given part of the way along a path, and the angle in degrees at which the path runs there. */
function pointAlong(points, part) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let left = lengths.reduce((a, b) => a + b, 0) * part;
  for (const [i, length] of lengths.entries()) {
    if (left <= length && length) {
      const t = left / length;
      const dx = points[i + 1].x - points[i].x;
      const dy = points[i + 1].y - points[i].y;
      return {
        x: points[i].x + dx * t,
        y: points[i].y + dy * t,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      };
    }
    left -= length;
  }
  return { ...points[0], angle: 0 };
}
const METRIC_ARROW = 14;
const METRIC_ROW = 16;
const METRIC_PAD = 6;
const METRIC_GAP = 7;
/** How large the metrics are drawn on the map, against the size they are measured at. The stylesheet draws them so. */
const METRIC_SCALE = 1.4;
/** The narrowest and the widest a path between two contexts is drawn, in the units a path is measured in. */
const PATH_WIDTHS = [3, 11];
/** As many Crossing Relationships as take a path to its full width, where no pair of contexts has more. */
const PATH_FULL = 8;
/** The parts of the way along a path at which its Context Relationship Metrics may stand, the middle first. */
const METRIC_PLACES = Array.from({ length: 21 }, (_, i) => 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.04);
/**
 * The Context Relationship Metrics of one path: a row for each direction that anything crosses in,
 * with an arrow and a count for the Crossing Relationships and a dashed arrow and a count for the
 * Crossing Mentions. `drawAt` puts it at a point, with each arrow pointing the way the path runs there.
 */
function metrics(rows, ends, kinds, scoped) {
  const cells = rows.map((row) => kinds.map((kind) => String(row[kind])));
  const widths = kinds.map((kind, i) =>
    Math.ceil(Math.max(0, ...cells.map((cell) => textWidth(cell[i], kind === "mentions" ? "500 12px" : "650 12px")))),
  );
  const countsWidth =
    METRIC_PAD * 2 +
    widths.reduce((sum, width) => sum + width + METRIC_ARROW + 2, 0) +
    Math.max(0, kinds.length - 1) * METRIC_GAP;
  const names = ends.map((end) => ({ ...end, width: METRIC_ARROW + 3 + Math.ceil(textWidth(end.name, "650 11px")) }));
  const width = Math.max(countsWidth, ...names.map((name) => name.width + 2 * METRIC_PAD));
  const height = (names.length + (kinds.length ? Math.max(1, rows.length) : 0)) * METRIC_ROW + 2;
  // The moving card can use the screen space around the pointer. Keep the
  // resting counts compact so they still fit between nearby boundaries.
  const nameOf = (id) => ends.find((end) => end.context === id).name;
  const lines = rows.flatMap((row) => [
    (scoped ? "All of " : "") + nameOf(row.from) + " → " + nameOf(row.to),
    kinds.map((kind) => plural(row[kind], kind.slice(0, -1))).join(" · "),
  ]);
  const following = lines.length
    ? {
        width: Math.ceil(Math.max(...lines.map((line) => textWidth(line, "650 12px")))) + 24,
        height: lines.length * 18 + 12,
      }
    : { width, height };
  function drawAt(at) {
    const left = at.x - width / 2;
    const top = at.y - height / 2;
    const badge = s(
      "g",
      { class: "highway-count" },
      s("rect", { x: left, y: top, width, height, rx: Math.min(9, height / 2) }),
    );
    if (kinds.length && !rows.length)
      badge.append(
        s("text", { class: "none", x: at.x, y: at.y, "text-anchor": "middle", "dominant-baseline": "central" }, "0"),
      );
    for (const [r, row] of rows.entries()) {
      const y = top + 1 + METRIC_ROW * (r + 1.5);
      const line = s("g", { class: "metric-way", dataset: { from: row.from, to: row.to } });
      let x = at.x - countsWidth / 2 + METRIC_PAD;
      for (const [i, kind] of kinds.entries()) {
        const centre = x + METRIC_ARROW / 2;
        line.append(
          s(
            "g",
            { class: ["metric", "metric-" + kind, !row[kind] && "none"], dataset: { count: String(row[kind]) } },
            s(
              "g",
              { class: "metric-arrow", transform: `rotate(${at.angle + row.turn} ${centre} ${y})` },
              s("line", { x1: centre - 5.5, y1: y, x2: centre + 4.5, y2: y }),
              s("polyline", { points: `${centre + 2},${y - 3.2} ${centre + 5.5},${y} ${centre + 2},${y + 3.2}` }),
            ),
            s(
              "text",
              { x: x + METRIC_ARROW + 2 + widths[i], y, "text-anchor": "end", "dominant-baseline": "central" },
              cells[r][i],
            ),
          ),
        );
        x += METRIC_ARROW + 2 + widths[i] + METRIC_GAP;
      }
      badge.append(line);
    }
    badge.style.transformOrigin = `${at.x}px ${at.y}px`;
    for (const [i, end] of names.entries()) {
      const edge = i === 0 ? top + METRIC_ROW + 1 : top + height - METRIC_ROW - 1;
      const cy = edge + ((i === 0 ? -1 : 1) * METRIC_ROW) / 2;
      const arrow = at.x - end.width / 2 + METRIC_ARROW / 2;
      badge.append(
        s(
          "g",
          { class: "metric-name", dataset: { context: end.context } },
          (i === 0 || kinds.length > 0) &&
            s("line", { class: "metric-divider", x1: left + 6, y1: edge, x2: left + width - 6, y2: edge }),
          s(
            "g",
            { class: "metric-arrow", transform: `rotate(${at.angle + end.turn} ${arrow} ${cy})` },
            s("line", { x1: arrow - 5.5, y1: cy, x2: arrow + 4.5, y2: cy }),
            s("polyline", { points: `${arrow + 2},${cy - 3.2} ${arrow + 5.5},${cy} ${arrow + 2},${cy + 3.2}` }),
          ),
          s("text", { x: arrow + METRIC_ARROW / 2 + 3, y: cy, "dominant-baseline": "central" }, end.name),
        ),
      );
    }
    if (lines.length) {
      badge.classList.add("has-description");
      const rect = badge.querySelector("rect");
      rect.style.setProperty("--card-x", at.x - following.width / 2 + "px");
      rect.style.setProperty("--card-y", at.y - following.height / 2 + "px");
      rect.style.setProperty("--card-width", following.width + "px");
      rect.style.setProperty("--card-height", following.height + "px");
      badge.append(
        s(
          "g",
          { class: "metric-description" },
          lines.map((line, i) =>
            s(
              "text",
              {
                x: at.x - following.width / 2 + 12,
                y: at.y - following.height / 2 + 15 + i * 18,
                "dominant-baseline": "central",
              },
              line,
            ),
          ),
        ),
      );
    }
    return badge;
  }
  return { width, height, drawAt, following };
}

/** Find the nearest spot on the drawn path, including its rounded corners. */
function projectOnPath(path) {
  const length = path.getTotalLength();
  const steps = Math.max(1, Math.ceil(length / 8));
  const step = length / steps;
  const samples = Array.from({ length: steps + 1 }, (_, i) => path.getPointAtLength(i * step));
  return (pointer) => {
    let best = Infinity;
    let along = 0;
    let horizontal = true;
    for (let i = 0; i < steps; i++) {
      const start = samples[i];
      const dx = samples[i + 1].x - start.x;
      const dy = samples[i + 1].y - start.y;
      const span = dx * dx + dy * dy;
      if (!span) continue;
      const ratio = Math.max(0, Math.min(1, ((pointer.x - start.x) * dx + (pointer.y - start.y) * dy) / span));
      const distance = Math.hypot(pointer.x - start.x - ratio * dx, pointer.y - start.y - ratio * dy);
      if (distance >= best) continue;
      best = distance;
      along = (i + ratio) * step;
      horizontal = Math.abs(dx) >= Math.abs(dy);
    }
    return { point: path.getPointAtLength(along), horizontal };
  };
}

function followPointer(count, at, badge, panel, overlay, project, event) {
  const matrix = overlay.getScreenCTM();
  if (!matrix?.a) return;
  const box = panel.getBoundingClientRect();
  const margin = 6;
  const size = Math.min(1.15, (box.width - 2 * margin) / badge.width, (box.height - 2 * margin) / badge.height);
  if (size <= 0) return;
  const width = badge.width * size;
  const height = badge.height * size;
  const inverse = matrix.inverse();
  const { point: crossing, horizontal } = project(new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse));
  const { x, y } = crossing.matrixTransform(matrix);
  const right = x + width <= box.right - margin;
  const below = y + height <= box.bottom - margin;
  const beside = horizontal ? x - width / 2 : x - (right ? 0 : width);
  const across = horizontal ? y - (below ? 0 : height) : y - height / 2;
  const left = Math.max(box.left + margin, Math.min(box.right - margin - width, beside));
  const top = Math.max(box.top + margin, Math.min(box.bottom - margin - height, across));
  const point = new DOMPoint(left + width / 2, top + height / 2).matrixTransform(inverse);
  count.style.translate = `${point.x - at.x}px ${point.y - at.y}px`;
  count.style.setProperty("--metric-scale", String(size / matrix.a));
  count.classList.add("following");
  if (count.parentElement !== overlay) overlay.append(count);
}

/** Let each chevron follow the same path as the Context Relationship. */
function movingChevrons(points, directions, scale) {
  const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
  const screenLength = length * scale;
  const duration = Math.max(0.65, screenLength / 65);
  const count = Math.max(1, Math.min(24, Math.round(screenLength / (36 * directions.length))));
  return s(
    "g",
    { class: "crossing-flow", "aria-hidden": "true" },
    directions.flatMap((direction, lane) => {
      const path = roundedPath(direction > 0 ? points : points.toReversed());
      return Array.from({ length: count }, (_, i) =>
        s(
          "g",
          {},
          s("path", { class: "crossing-chevron", d: "M-7,-7 L0,0 L-7,7" }),
          s("animateMotion", {
            path,
            dur: `${duration}s`,
            begin: `${(-duration * (i + lane / directions.length)) / count}s`,
            rotate: "auto",
            repeatCount: "indefinite",
          }),
        ),
      );
    }),
  );
}

/** Whether a box, given by its middle and its size, touches a straight stretch from one point to another. */
function touches(box, a, b, margin = 0) {
  return (
    Math.max(a.x, b.x) > box.x - box.width / 2 - margin &&
    Math.min(a.x, b.x) < box.x + box.width / 2 + margin &&
    Math.max(a.y, b.y) > box.y - box.height / 2 - margin &&
    Math.min(a.y, b.y) < box.y + box.height / 2 + margin
  );
}
export function exploreMap(app, panel, state) {
  const shell = h("div", { class: "model-world" });
  const drawing = h("div", { class: "model-drawing" });
  const description = h("div", {
    id: "atlas-relations",
    hidden: true,
  });
  const borders = s("svg", {
    class: "context-borders",
    "aria-hidden": "true",
    width: "100%",
    height: "100%",
  });
  const terrain = s("svg", { class: "map-terrain", width: "100%", height: "100%", "aria-hidden": "true" });
  const overlay = s("svg", { class: "crossing-summary-layer", width: "100%", height: "100%", "aria-hidden": "true" });
  shell.append(terrain, borders, drawing, overlay);
  panel.append(h("div", { class: "model-viewport" }, h("div", { class: "model-frame" }, shell)), description);
  const summaries = crossingList(panel.parentElement, state.refit, state.cross);
  const pointers = installPointers(app, panel, shell);
  const introductions = new Map();
  const homes = places(app.model);
  const totals = new Map(homes.map((context) => [context.id, { count: 0, proposals: 0 }]));
  for (const term of app.model.terms) {
    const total = totals.get(term.context);
    if (!total) continue;
    total.count++;
    if (term.status === "proposed") total.proposals++;
  }
  for (const context of homes) {
    const { count, proposals } = totals.get(context.id);
    const facts = count + (count === 1 ? " term" : " terms") + (proposals ? " · " + proposals + " proposed" : "");
    introductions.set(
      context.id,
      [context.external && "External System", context.summary, facts].filter(Boolean).join("\n"),
    );
  }
  const complete = termGraph(app.model, app.ix, { sentences: true });
  const deprecated = new Set(app.model.terms.filter((term) => term.status === "deprecated").map((term) => term.id));
  const singles = singleRelationTerms(complete, app.ix.termsById);
  for (const node of complete.nodes) if (singles.has(node.id)) node.classes.push("single-relation-term");
  const owner = new Map(app.model.terms.map((t) => [t.id, t.context]));
  for (const e of complete.edges) if (!owner.has(e.to)) owner.set(e.to, owner.get(e.from));
  const graphNodes = new Map(complete.nodes.map((n) => [n.id, n]));
  const summary = crossingSummary(app.model);
  const homeName = (id) => app.ix.homesById.get(id)?.name ?? id;
  // A Term Relationship between two contexts is a Crossing Relationship: it is shown at a Crossing, not drawn across.
  const crossesBoundary = (edge) => owner.get(edge.from) !== owner.get(edge.to);
  let ready, layoutKey, folds, optionsKey;
  let terrainPlots = [],
    grid;
  let version = 0;
  const boxes = new Map();
  let previousFold;
  async function paint(selected) {
    const token = ++version;
    const { level, contextHidden, groupHidden, termHidden, relationHidden } = state;
    const relation = state.relationSelection;
    const selection = state.relationFocus;
    const focus = relation ? undefined : selected?.id;
    const area = relation ? undefined : state.area;
    // Remove both endpoints' references to hidden Terms before sizing even the
    // inline rows, empty Groups and paths between Bounded Contexts.
    const {
      reclaimSingles: reclaim,
      deprecatedTerms,
      mentions,
      outsideRelationships,
      groupBoundaries,
    } = state.visibility;
    const revealed = [focus, ...(relation?.terms ?? [])].filter((id) => deprecated.has(id));
    const statusHidden = (id) => !deprecatedTerms && deprecated.has(id) && !revealed.includes(id);
    const available = reclaim ? reclaimSingleRelations(complete, singles, focus, relation) : complete;
    const graph =
      deprecatedTerms || !deprecated.size
        ? available
        : {
            nodes: available.nodes.filter((node) => !statusHidden(node.id)),
            edges: available.edges.filter((edge) => !statusHidden(edge.from) && !statusHidden(edge.to)),
          };
    panel.classList.toggle("relation-focus", !!selection);
    panel.classList.toggle("single-relation", selection?.relations.length === 1);
    const chosen = (edge) =>
      !!edge.relation && relation?.relations.includes(edge.relation.term + ":" + edge.relation.index);
    // Keep nested terrain legible when inspecting its parent. Only the
    // selected context's own Terms contribute to the open Crossing cards.
    const within = (id) => area && !area.group && state.within(id, area.context);
    const members = new Set(
      area
        ? app.model.terms
            .filter((t) => t.context === area.context && (!area.group || t.group === area.group))
            .map((t) => t.id)
        : [],
    );
    // Only visible endpoints participate in highlighting, bundling and exit arrows.
    const relationEndpoints = state.soloingRelations
      ? new Set(graph.edges.filter((edge) => !relationHidden(edge)).flatMap((edge) => [edge.from, edge.to]))
      : null;
    const nodeHidden = (id) => statusHidden(id) || (!relationEndpoints?.has(id) && termHidden(id));
    // A Fold changes where a path ends, but the Selection still determines
    // which Relations to emphasise, even when its Term is inside a Fold.
    const subject = area ?? selected;
    const focusing =
      !!selection ||
      (state.focused &&
        !!subject &&
        !contextHidden(subject.context) &&
        !groupHidden(subject.context, subject.group ?? "") &&
        (!selected || !nodeHidden(focus)));
    panel.classList.toggle("focused", focusing);
    panel.classList.toggle("term-selection", !!focus && !area);
    panel.classList.toggle("region-selection", !!area);
    panel.classList.toggle("relation-selection", !!relation);
    const edgeVisible = (edge) =>
      !relationHidden(edge) &&
      [edge.from, edge.to].every((id) => {
        const context = owner.get(id);
        return (
          !contextHidden(context) && !groupHidden(context, app.ix.termsById.get(id)?.group ?? "") && !nodeHidden(id)
        );
      });
    const visibleEdges = graph.edges.filter(edgeVisible);
    const options = state.options;
    const settings = JSON.stringify([
      [...options],
      reclaim,
      deprecatedTerms || revealed,
      reclaim && graph.nodes.filter((n) => singles.has(n.id)).map((n) => n.id),
    ]);
    if (settings !== optionsKey) {
      optionsKey = settings;
      // A reclaimed leaf temporarily restored by a selection needs a full card.
      const foldGraph = reclaim
        ? { edges: graph.edges.filter((e) => !singles.has(e.from) && !singles.has(e.to)) }
        : graph;
      folds = termFolds(foldGraph, app.ix.termsById, new Set(options));
    }
    const {
      cards,
      inline,
      internal,
      projected: foldedTerm,
    } = folds.visible(
      // Keep both endpoints as full Terms without disturbing unrelated cards.
      relation ? visibleEdges.filter((e) => !relation.terms.has(e.from) && !relation.terms.has(e.to)) : visibleEdges,
      state.expandedTerms,
      focus,
      members,
    );
    // Exclude folded children before sizing Groups. Retain the original graph
    // so external paths still know their true endpoints and direction.
    const omitted = new Set();
    if (options.has("compact")) {
      for (const { id } of graph.nodes) if (foldedTerm(id) !== id || inline.has(id)) omitted.add(id);
    }
    const keyForLayout = JSON.stringify([settings, groupBoundaries, [...omitted]]);
    if (keyForLayout !== layoutKey) {
      layoutKey = keyForLayout;
      ready = geography(app, graph, owner, folds, omitted, groupBoundaries);
    }
    const { plots, routes: planRoutes, width, height } = await ready;
    if (token !== version) return;
    const pairs = state.pairs;
    const { shared, paths: planned } = planRoutes(pairs, state);
    const shown = plots.filter((p) => state.representative(p.id) === p.id && (state.ghosts || !contextHidden(p.id)));
    const terrainChanged = shown.length !== terrainPlots.length || shown.some((p, i) => p !== terrainPlots[i]);
    const owners = new Map(owner);
    const shownEdges = visibleEdges.filter((edge) => !internal.has(edge));
    const edges = shownEdges.filter(
      (edge) => !crossesBoundary(edge) && !state.folded.has(state.representative(owner.get(edge.from))),
    );
    const touchesArea = (edge) => members.has(edge.from) || members.has(edge.to) || within(owner.get(edge.from));
    const atFocus = (id) => !!focus && (foldedTerm(id) === focus || inline.get(id) === focus);
    const directRelation = (edge) => chosen(edge) || atFocus(edge.from) || atFocus(edge.to);
    const ghostRelation = (edge) =>
      focusing && (!(area ? touchesArea(edge) : directRelation(edge)) || !app.ix.termsById.has(edge.to));
    const near = new Set();
    const indirect = new Set();
    for (const e of edges) {
      if (ghostRelation(e)) continue;
      if (area && focusing) {
        if (!members.has(e.from)) near.add(e.from);
        if (!members.has(e.to)) near.add(e.to);
      }
      if (atFocus(e.from)) near.add(e.to);
      if (atFocus(e.to)) near.add(e.from);
    }
    for (const id of near) near.add(foldedTerm(id));
    for (const [id, parent] of inline) {
      if (parent === focus || members.has(parent)) near.add(id);
      if (id === focus || near.has(id) || members.has(id)) near.add(parent);
    }
    for (const e of edges) {
      if (near.has(e.from)) indirect.add(e.to);
      if (near.has(e.to)) indirect.add(e.from);
    }
    const scene = {
      width,
      height,
      nodes: [],
      edges: [],
    };
    const placeholders = [];
    const bounds = new Map();
    const obstacles = [];
    const projected = new Map();
    for (const id of omitted) projected.set(id, foldedTerm(id));
    const routing = new Map();
    shell.style.width = width + "px";
    shell.style.height = height + "px";
    const removed = app.past?.uncommitted.filter((c) => c.kind === "term-removed") ?? [];
    if (terrainChanged) {
      grid = drawPlateaus(terrain, shown, width, height);
      terrainPlots = shown;
    }
    const plotsById = new Map(plots.map((p) => [p.id, p]));
    // Put the card below the heading on the north rim. Use the
    // same contour intersection for the card and the Outside Term controls.
    const rims = new Map();
    for (const [key, child] of shared) {
      if (contextHidden(child.id) || contextHidden(child.parent)) continue;
      const gate = onBoundary({ x: child.x + child.width / 2, y: child.y, dx: 0, dy: -1 }, child);
      rims.set(key, { from: child.parent, to: child.id, gate });
    }
    const plan = new Map();
    for (const [key, route] of planned) {
      if (contextHidden(route.from) || contextHidden(route.to)) continue;
      const start = onBoundary(route.start, plotsById.get(route.from));
      const end = onBoundary(route.end, plotsById.get(route.to));
      plan.set(key, { ...route, start, end, points: [start, ...route.points.slice(1, -1), end] });
    }
    borders.replaceChildren();
    for (const [index, p] of plots.entries()) {
      const button = heading(state, p);
      // A long name over a narrow plot may run a little past it, and is not shrunk until it cannot be read.
      sizeHeading(button, p.name, Math.max(p.width, 700));
      const context = app.ix.homesById.get(p.id);
      button.querySelector(".context-name").dataset.tip = introductions.get(p.id);
      let box = boxes.get(p.id);
      if (!box) {
        box = h("div", {
          class: "model-context",
          dataset: { context: p.id },
        });
        shell.insertBefore(box, drawing);
        boxes.set(p.id, box);
      }
      const ghost = contextHidden(p.id);
      box.hidden = !shown.includes(p);
      const folded = state.folded.has(p.id);
      box.classList.toggle("context-folded", folded);
      box.dataset.depth = p.depth;
      button.style.setProperty("--local-centre", 100 - (50 * p.localHeight) / p.height + "%");
      if (p.children.length || p.parent) {
        const label = (folded ? "Unfold " : "Fold ") + p.name;
        button.prepend(
          h(
            "button",
            {
              class: "context-fold",
              "aria-expanded": String(!folded),
              "aria-label": label,
              "data-tip": label,
              onclick: () => state.toggleFold(p.id),
            },
            folded ? "+" : "−",
          ),
        );
      }
      if (folded) {
        const inside = homes.filter((c) => state.within(c.id, p.id));
        const count = inside.reduce((sum, c) => sum + totals.get(c.id).count, 0);
        button.append(
          h(
            "span",
            { class: "fold-summary" },
            [inside.length > 1 && plural(inside.length - 1, "nested context"), plural(count, "term")]
              .filter(Boolean)
              .join(" · "),
          ),
        );
      }
      box.inert = ghost;
      box.classList.toggle("in-focus", !!within(p.id));
      box.classList.toggle("ghost", ghost);
      box.classList.toggle("external-system", p.external);
      box.replaceChildren(button);

      const cx = center(p);
      position(box, p);
      if (context.summary) {
        button.style.setProperty("--region-height", String(folded ? p.height : p.localHeight));
        button.append(h("div", { class: "context-summary", "data-tip": introductions.get(p.id) }, context.summary));
      }
      owners.set(p.id, p.id);
      Object.assign(box.dataset, {
        cx: String(cx.x),
        cy: String(cx.y),
        plotWidth: String(p.width),
        plotHeight: String(p.height),
      });
      if (box.hidden) continue;
      p.plateau.classList.toggle("ghost", ghost);
      p.plateau.classList.toggle("external-system", p.external);
      const { outline } = p;
      const regionBorders = s("g", { class: [ghost && "ghost", p.external && "external-system"] });
      borders.append(regionBorders);
      if (!folded) drawDivisions(p, regionBorders, index);
      regionBorders.append(
        s("path", {
          class: ["context-border", within(p.id) && "in-focus", selected?.context === p.id && "selected"],
          dataset: { border: p.id },
          d: outline,
        }),
      );

      obstacles.push(contextHeading(p));
      if (folded) continue;
      for (const g of p.groups) {
        const groupGhost = groupBoundaries && groupHidden(p.id, g.name);
        if (groupGhost && !state.ghosts) continue;
        for (const n of g.graph.nodes) projected.set(n.id, foldedTerm(n.id));
        const cell = p.cells.get(g.id);
        const terrace = h("div", {
          class: ["terrace", groupGhost && "ghost"],
          dataset: { group: g.name },
          inert: !!groupGhost,
        });
        position(terrace, {
          x: cell.x - p.x,
          y: cell.y - p.y,
          width: cell.width,
          height: cell.height,
        });
        box.append(terrace);
        if (g.name) {
          // Use the content bounds for framing. The territory can extend far past the terms.
          const content = h("div", {
            class: "group-content",
            "aria-hidden": "true",
          });
          position(content, {
            x: g.x + 10 - cell.x,
            y: g.y - cell.y,
            width: g.width - 20,
            height: g.height,
          });
          terrace.append(content);
        }
        if (g.name) {
          const caption = heading(state, p, g);
          terrace.append(caption);
          const label = {
            x: g.x + 8,
            y: g.y,
            width: textWidth(g.name, "600 16px") + 54,
            height: 40,
          };
          sizeHeading(caption, g.name, cell.width - (label.x - cell.x));
          caption.style.setProperty("--label-x", label.x - cell.x + "px");
          caption.style.setProperty("--label-y", label.y - cell.y + "px");
          // The title can grow to fill the cell as the map zooms out. Keep Focus
          // labels out of that strip even before the camera has reached its destination.
          obstacles.push(label);
          if (focusing) obstacles.push({ ...label, width: cell.x + cell.width - label.x, labelsOnly: true });
        }
        const start = {
          x: g.x + (g.width - g.graph.width) / 2,
          y: g.y + 42,
        };
        function placeNode(pos, hidden) {
          const { id } = pos;
          const outside =
            focusing && !within(p.id) && !selection?.terms.has(id) && !members.has(id) && id !== focus && !near.has(id);
          // Even a hidden Term can anchor a ghosted Relation.
          bounds.set(id, pos);
          const outsideRule =
            !reclaim && singles.has(id) && state.visibility.singles[7] !== "Inherit"
              ? state.visibility.singles[7]
              : state.visibility.terms[7];
          if (outside && outsideRule === "Hide") return;
          if (focusing && !outside && !hidden) {
            box.classList.add("in-focus");
            terrace.classList.add("in-focus");
            regionBorders.classList.add("in-focus");
            regionBorders.querySelector(".context-border").classList.add("in-focus");
          }
          const nodeGhost = hidden || outside;
          if (!hidden && !pos.inline) obstacles.push(pos);
          scene.nodes.push({
            ...pos,
            href: nodeGhost ? undefined : pos.href,
            title: nodeGhost || pos.href ? undefined : pos.title,
            classes: [
              ...(pos.classes ?? []),
              nodeGhost && "ghost",
              outside && "outside",
              near.has(id) && p.id === selected?.context && !nodeGhost && "local-neighbour",
              relation?.terms.has(id) && "endpoint",
              (members.has(id) || within(p.id)) && "member",
              id === focus ? "focus" : near.has(id) ? "adjacent" : indirect.has(id) ? "linked" : null,
            ],
          });
        }
        for (const n of g.graph.nodes) {
          const hidden =
            ghost ||
            groupGhost ||
            nodeHidden(n.id) ||
            (!groupBoundaries && groupHidden(p.id, app.ix.termsById.get(n.id)?.group ?? ""));
          if ((hidden && !state.ghosts) || inline.has(n.id)) continue;
          const pos = { ...n, ...shift(n, start) };
          const parent = foldedTerm(n.id);
          if (parent !== n.id) {
            if (!hidden)
              placeholders.push({ ...pos, parent, localNeighbour: near.has(n.id) && p.id === selected?.context });
            continue;
          }
          placeNode(pos, hidden);
          for (const row of cardRows(pos, cards.get(n.id) ?? []))
            placeNode({ ...graphNodes.get(row.id), ...row }, hidden);
        }
        for (const e of g.graph.edges) {
          if (!edgeVisible(e) || inline.has(e.from) || inline.has(e.to)) continue;
          const key = pair(e.from, e.to);
          if (!routing.has(key)) routing.set(key, []);
          routing.get(key).push({
            ...e,
            points: e.points.map((pt) => shift(pt, start)),
            labelAt: e.labelAt
              ? {
                  ...e.labelAt,
                  ...shift(e.labelAt, start),
                }
              : null,
          });
        }
      }
      if (!ghost && (state.changes || level === "detail")) {
        const ghosts = removed.filter((c) => c.context === p.id);
        if (ghosts.length)
          box.append(
            h(
              "div",
              {
                class: ["removed-list", focusing && "ghost"],
                "aria-hidden": focusing ? "true" : null,
              },
              ghosts.map((c) => h("del", { "aria-description": "Removed term" }, c.name)),
            ),
          );
      }
    }
    // Open each Crossing the Selection uses: the Outside Terms that the selected Term, Group or
    // Bounded Context relates to or mentions, and the Terms of other contexts that relate to it.
    const openings = new Map();
    const uses = [];
    const opening = (home, out) => {
      const key = pair(home, out);
      if (!openings.has(key))
        openings.set(key, {
          home,
          out,
          items: new Map(),
          groups: new Map(),
          expanded: state.expandedCrossings.has(pair(focus, out)),
        });
      return openings.get(key);
    };
    function addOutside(entry, term, local, mention, sentence) {
      // A term can be related to one local term and mentioned by another.
      // Keep the two sets independent, with a single card in the term view.
      const kind = mention ? "mention" : "relationship";
      if (!entry.groups.has(kind))
        entry.groups.set(kind, {
          home: entry.home,
          out: entry.out,
          kind,
          items: new Map(),
          count: 0,
        });
      const group = entry.groups.get(kind);
      group.count++;
      if (!group.items.has(term.id)) group.items.set(term.id, { term, mention, local: new Set(), sentences: [] });
      const item = group.items.get(term.id);
      item.local.add(projected.get(local));
      item.sentences.push(sentence);
      if (!entry.items.has(term.id)) entry.items.set(term.id, item);
    }
    const shownEnd = (id) => {
      const context = owner.get(id);
      return !contextHidden(context) && !groupHidden(context, app.ix.termsById.get(id)?.group ?? "") && !nodeHidden(id);
    };
    for (const e of shownEdges) {
      if (!outsideRelationships || !crossesBoundary(e)) continue;
      const side =
        chosen(e) || atFocus(e.from) || members.has(e.from) ? "from" : atFocus(e.to) || members.has(e.to) ? "to" : null;
      if (!side) continue;
      const [here, there] = side === "from" ? [e.from, e.to] : [e.to, e.from];
      const term = app.ix.termsById.get(there);
      if (!term || !projected.get(here)) continue;
      const entry = opening(owner.get(here), owner.get(there));
      addOutside(entry, term, here, false, e.title);
      if (!area) uses.push({ edge: e, side, home: entry.home });
    }
    for (const id of !mentions || relation ? [] : focus ? [focus] : members) {
      if (!projected.get(id) || !shownEnd(id)) continue;
      for (const target of summary.mentionsOf.get(id) ?? []) {
        if (!shownEnd(target.id)) continue;
        const entry = opening(owner.get(id), target.context);
        const name = app.ix.termsById.get(id)?.name ?? id;
        addOutside(entry, target, id, true, name + " mentions " + target.name + ".");
        if (!focus) continue;
        uses.push({
          edge: {
            from: id,
            to: target.id,
            label: "mentions",
            title: name + " mentions " + target.name + ".",
            classes: [],
          },
          side: "from",
          home: entry.home,
        });
      }
    }
    const gateOf = (home, out) => {
      const key = pairKey(home, state.representative(out));
      if (rims.has(key)) return rims.get(key).gate;
      const path = plan.get(key);
      if (path) return path.from === home ? path.start : path.end;
      const p = plotsById.get(home);
      return onBoundary({ x: p.x + p.width + 58, y: p.y + p.height / 2, dx: 1, dy: 0 }, p);
    };
    const panels = area ? [] : layoutCrossings(openings.values(), gateOf, plotsById, contextHeading, homeName);
    const picks = new Map();
    for (const crossing of panels) {
      const open = () => state.cross(crossing.home, crossing.out);
      obstacles.push(crossing.heading);
      owners.set(crossing.heading.id, crossing.home);
      picks.set(crossing.heading.id, open);
      scene.nodes.push({
        ...crossing.heading,
        classes: ["crossing-heading", "local-neighbour"],
      });
      for (const card of crossing.cards) {
        const { term } = card;
        const at = { id: card.id, x: card.x, y: card.y, width: card.width, height: card.height };
        bounds.set(card.id, at);
        obstacles.push(at);
        owners.set(card.id, crossing.home);
        const declared = app.model.outsideTerms.find((o) => o.context === crossing.home && o.target === term.id);
        scene.nodes.push({
          ...at,
          label: term.name,
          href: termHref(term.id),
          outside: {
            tip: [
              term.name + " · " + homeName(term.context),
              term.definition.replace(/\*\*/g, ""),
              declared?.note && "In " + homeName(crossing.home) + ": " + declared.note,
            ]
              .filter(Boolean)
              .join("\n"),
          },
          classes: [
            "term",
            "outside-term",
            term.status !== "accepted" && term.status,
            card.mention && "mention-only",
            "adjacent",
            focus && "local-neighbour",
          ],
        });
      }
      if (crossing.more) {
        obstacles.push(crossing.more);
        picks.set(crossing.more.id, () => state.toggleCrossing(pair(focus, crossing.out)));
        scene.nodes.push({ ...crossing.more, classes: ["crossing-more", "local-neighbour"] });
      }
    }
    const { connect, labelBox } = streets(obstacles);
    const bundles = new Map();
    for (const [index, e] of edges.entries()) {
      const from = projected.get(e.from),
        to = projected.get(e.to);
      if (!from || !to) continue;
      const bundled = from !== e.from || to !== e.to;
      if (from === to && bundled) continue;
      const ghost = ghostRelation(e);
      if (ghost && state.visibility.relations[7] === "Hide") continue;
      const direct = directRelation(e);
      const relevant = touchesArea(e);

      const link = near.has(e.from) || near.has(e.to);
      const key = bundled ? (ghost ? "ghost:" : "") + (from < to ? pair(from, to) : pair(to, from)) : String(index);
      const existing = bundles.get(key);
      const reversed = existing && existing.from !== from;
      const ends = {
        from: reversed ? e.to : e.from,
        to: reversed ? e.from : e.to,
        priority: direct ? 0 : link ? 1 : 2,
        title: e.title,
        relation: e.relation,
        // Whether this Relation points the other way from the path it shares.
        back: Boolean(reversed),
      };
      if (existing) {
        existing.ends.push(ends);
        existing.title += "\n" + e.title;
        existing.labelAt = null;
        if (focusing && !ghost) {
          existing.label = existing.ends.length + " relationships";
          existing.labelWidth = textWidth(existing.label, "600 12px") + 12;
          if (state.labels !== "none") existing.labelAt = labelBox(existing.points, existing.labelWidth);
        }
        if (direct) existing.classes?.push("direct");
        if (relevant) existing.classes?.push("area-route");
        if (link) existing.classes?.push("near");
        continue;
      }
      const a = bounds.get(from),
        b = bounds.get(to);
      const local = bundled ? undefined : routing.get(pair(from, to))?.shift();
      const points = local?.points ?? connect(a, b);
      let label = e.label;
      if (bundled) {
        if (from !== e.from) label = (app.ix.termsById.get(e.from)?.name ?? "") + " " + label;
        if (to !== e.to) label += " " + (app.ix.termsById.get(e.to)?.name ?? "");
      }
      const labelWidth = textWidth(label, focusing ? "600 12px" : "500 12px") + 12;
      const show = (!ghost || state.visibility.labels[7] === "Ghost") && state.labels !== "none";
      const delta = app.past?.uncommitted.find(
        (c) => "relation" in c && c.term === e.from && c.relation.target === e.to && c.kind !== "relation-removed",
      );
      const proposal = [e.from, e.to].some((id) => app.ix.termsById.get(id)?.status === "proposed");
      bundles.set(key, {
        ...e,
        ghost,
        id: "e" + index,
        ends: [ends],
        from,
        to,
        label,
        arrow: !bundled,
        labelWidth,
        points,
        local: !!local,
        labelAt: show ? (local?.labelAt ?? labelBox(points, labelWidth, !!selection)) : null,
        classes: [
          ...(e.classes ?? []),
          ghost && "ghost",
          ghost && "outside",
          bundled ? "bundle" : null,
          relevant ? "area-route" : null,
          direct ? "direct" : link ? "near" : null,
          delta?.kind === "relation-added" ? "edge-added" : delta ? "edge-amended" : proposal ? "edge-proposed" : null,
        ],
      });
    }
    // A path runs from the Term inside the context to the card at the Crossing, never across to the other context.
    const repeatedMentions = new Set();
    for (const crossing of panels) {
      const mentionCards = crossing.cards.filter((card) => card.mention);
      if (mentionCards.length > 1) for (const card of mentionCards) repeatedMentions.add(card.id);
    }
    for (const [index, { edge: e, side, home }] of uses.entries()) {
      const [here, there] = side === "from" ? [e.from, e.to] : [e.to, e.from];
      const inside = projected.get(here);
      const card = outsideId(home, there);
      const [from, to] = side === "from" ? [inside, card] : [card, inside];
      const a = bounds.get(from),
        b = bounds.get(to);
      if (!a || !b) continue;
      let label = e.label;
      if (inside !== here) {
        const name = app.ix.termsById.get(here)?.name ?? "";
        label = side === "from" ? name + " " + label : label + " " + name;
      }
      const points = connect(a, b);
      const labelWidth = textWidth(label, focusing ? "600 12px" : "500 12px") + 12;
      const delta =
        e.relation &&
        app.past?.uncommitted.find(
          (c) => "relation" in c && c.term === e.from && c.relation.target === e.to && c.kind !== "relation-removed",
        );
      const proposal = [e.from, e.to].some((id) => app.ix.termsById.get(id)?.status === "proposed");
      bundles.set("crossing:" + index, {
        ...e,
        ghost: false,
        id: "x" + index,
        ends: [{ from: e.from, to: e.to, priority: 0, title: e.title, relation: e.relation, back: false }],
        from,
        to,
        label,
        arrow: true,
        labelWidth,
        points,
        local: false,
        labelAt: state.labels !== "none" ? labelBox(points, labelWidth, !!selection) : null,
        classes: [
          ...(e.classes ?? []),
          "crossing-path",
          e.relation ? null : "mention",
          repeatedMentions.has(card) ? "repeated-mention" : null,
          area ? "area-route" : "direct",
          delta?.kind === "relation-added" ? "edge-added" : delta ? "edge-amended" : proposal ? "edge-proposed" : null,
        ],
      });
    }
    const routes = [...bundles.values()];
    if (focusing) {
      focusRoutes(
        routes,
        bounds,
        obstacles,
        state.labels !== "none",
        selection?.terms ?? (area ? members : new Set([focus])),
      );
    } else {
      for (const route of routes) {
        if (route.ghost || route.ends.length < 2 || selection || state.labels === "none") continue;
        route.label = String(route.ends.length);
        route.labelWidth = 24;
        route.labelAt = labelBox(route.points, route.labelWidth, true);
        route.classes.push("bundle-count");
      }
    }
    scene.edges = routes;
    const svg = draw(scene);
    svg.setAttribute("aria-label", "Relationships between terms");
    svg.setAttribute("aria-describedby", description.id);
    description.textContent = routes
      .filter((route) => !route.ghost)
      .map((route) => route.title)
      .join(" ");
    for (const ghost of svg.querySelectorAll(".ghost")) ghost.setAttribute("aria-hidden", "true");
    for (const path of svg.querySelectorAll(".edge path")) {
      const casing = path.cloneNode(false);
      if (casing instanceof SVGPathElement) {
        casing.classList.add("path-casing");
        path.before(casing);
      }
    }
    const layer = svg.querySelector(".edges");
    const edgeElements = Array.from(layer.querySelectorAll(".edge"));
    // A line a pixel or two wide is hard to point at. Each Relation is pointed at and
    // selected through an unseen, wider line along the same path, and through its label.
    const drawn = routes.filter((e) => e.points.length > 1);
    const captions = Array.from(svg.querySelectorAll(".edge-label"));
    const nodes = new Map(Array.from(svg.querySelectorAll(".node"), (el) => [el.dataset.node, el]));
    // An Outside Term keeps its Definition in reach at the Crossing, with what the context says of it.
    for (const node of scene.nodes) {
      const el = nodes.get(node.id);
      if (!el) continue;
      if (node.outside) {
        const link = el.parentNode instanceof SVGAElement ? el.parentNode : el;
        link.dataset.tip = node.outside.tip;
        link.classList.add("outside-tip");
      }
      const pick = picks.get(node.id);
      if (!pick) continue;
      if (node.expanded !== undefined) el.setAttribute("aria-expanded", String(node.expanded));
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.addEventListener("click", pick);
      el.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        pick();
      });
    }
    if (options.size) decorateCards(nodes, bounds, app.ix.termsById, cards, options, state.toggleTerms);
    if (placeholders.length) drawFoldedTerms(svg, placeholders, nodes, app.ix.termsById, options);
    // Keep accessible names on the links and buttons, without native hover bubbles.
    for (const title of svg.querySelectorAll("title")) title.remove();
    const placed = [];
    const rank = (route) => Math.min(...route.ends.map((end) => end.priority));
    const marks = new Map(
      drawn
        .toSorted((a, b) => rank(a) - rank(b))
        .map((route) => {
          const forward = route.ends.some((end) => !end.back),
            backward = route.ends.some((end) => end.back);
          const way = forward === backward ? 0 : forward ? 1 : -1;
          return [route, { forward, backward, way, d: way ? waymarks(route.points, way, route.labelAt, placed) : "" }];
        }),
    );
    for (const [index, route] of drawn.entries()) {
      const edge = edgeElements[index];
      const caption = route.labelAt ? captions.shift() : undefined;
      const stated = route.ends.filter((end) => end.relation);
      edge.relations = stated;
      edge.caption = caption;
      for (const end of stated) end.caption = caption;
      // A Relation runs from the Term that states it to the Term it points at. Paths that
      // carry Relations one way only say which way; a path shared both ways has a head at each end.
      const { forward, backward, way, d } = marks.get(route);
      edge.querySelector(".arrow")?.remove();
      if (forward) edge.append(s("polygon", { class: "arrow", points: head(route.points) }));
      if (backward) edge.append(s("polygon", { class: "arrow", points: head(route.points.toReversed()) }));
      edge.way = way;
      if (d) edge.append(s("path", { class: "edge-way", d }));
      if (route.ghost || !stated.length) continue;
      const reach = edge.querySelector("path:not(.path-casing, .edge-way)").cloneNode(false);
      reach.classList.add("edge-reach");
      edge.append(reach);
      const lit = [edge, caption, nodes.get(route.from), nodes.get(route.to)].filter(Boolean);
      const light = (on) => {
        svg.classList.toggle("has-hot", on);
        for (const el of lit) el.classList.toggle("hot", on);
        flowEdge(edge, on || edge.classList.contains("chosen"), edge.way);
      };
      // Lighting a Relation dims the rest of the map, which is costly to draw. A pointer that
      // only crosses a path on its way elsewhere, or a map moving under a still pointer, lights nothing.
      let resting;
      const rest = (event) => {
        clearTimeout(resting);
        if (event.buttons) return;
        resting = setTimeout(function settle() {
          if (isMoving()) resting = setTimeout(settle, 160);
          else if (edge.isConnected) light(true);
        }, 70);
      };
      const leave = () => {
        clearTimeout(resting);
        if (edge.classList.contains("hot")) light(false);
      };
      const select = () => state.relate(stated);
      for (const el of [edge, caption]) {
        if (!el) continue;
        el.classList.add("selectable");
        el.addEventListener("pointerenter", rest);
        el.addEventListener("pointerleave", leave);
        el.addEventListener("pointerdown", leave);
        el.addEventListener("click", select);
      }
      if (stated.length > 1 || owners.get(route.from) !== owners.get(route.to)) {
        for (const el of [edge, caption]) if (el) bindBundle(el, stated, state);
      }
      edge.setAttribute("tabindex", "0");
      edge.setAttribute("role", "button");
      edge.setAttribute("aria-label", "Term Relationship: " + route.title.replaceAll("\n", " "));
      edge.addEventListener("focus", () => light(true));
      edge.addEventListener("blur", () => light(false));
      edge.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.defaultPrevented) return;
        event.preventDefault();
        select();
      });
    }
    // Each pair has a single selectable card, either on a shared rim or on a path.
    const paths = s("g", { class: "highways" });
    const junctions = s("g", { "aria-hidden": "true" });
    const picked = state.crossing;
    // Every path that is drawn, so that the metrics of one path need not cover another.
    const tracks = [...plan].map(([key, { points }]) => [key, points]);
    const standing = [];
    const names = [...shown.filter((p) => !contextHidden(p.id)).map(contextHeading), ...panels.map((p) => p.box)];
    const counts = s("g", { class: "highway-counts", "aria-hidden": "true" });
    let chosenCount;
    // The metrics are part of the map and grow and shrink with it. This is how large they are drawn on it.
    const reading = METRIC_SCALE;
    const widest = Math.max(
      PATH_FULL,
      ...[...pairs.values()].map(
        (entry) => (entry.forth?.relationships.length ?? 0) + (entry.back?.relationships.length ?? 0),
      ),
    );
    const metricKinds = [outsideRelationships && "relationships", mentions && "mentions"].filter(Boolean);
    const way = (a, b, found) =>
      homeName(a) + " to " + homeName(b) + ": " + crossingCount(found ?? { relationships: [], mentions: [] });
    function metricsCard(from, to, forth, back, relationship) {
      const rows = [
        { from, to, found: forth, turn: 0 },
        { from: to, to: from, found: back, turn: 180 },
      ]
        .map(({ found, ...row }) => ({
          ...row,
          relationships: found?.relationships.length ?? 0,
          mentions: found?.mentions.length ?? 0,
        }))
        .filter((row) => metricKinds.some((kind) => row[kind]));
      // The context that needs the other comes first, as it does where the path is told in words.
      if (relationship && !relationship.mutual && relationship.downstream !== from) rows.reverse();
      return metrics(
        rows,
        [
          { context: from, name: homeName(from), turn: 180 },
          { context: to, name: homeName(to), turn: 0 },
        ],
        metricKinds,
        !!(area || focus),
      );
    }
    function emphasis(key, from, to, entry) {
      const open =
        openings.has(pair(from, to)) ||
        openings.has(pair(to, from)) ||
        entry.sources?.some(({ a, b }) => openings.has(pair(a, b)) || openings.has(pair(b, a)));
      const chosenPath = !!picked && pairKey(picked.from, picked.to) === key;
      const beside =
        !!area && !area.group && (from === area.context || to === area.context || (within(from) && within(to)));
      const ghost = focusing && !open && !chosenPath && !beside;
      return { open, chosenPath, ghost };
    }
    // The target remains available at every zoom, even when the metrics are hidden.
    function bindCrossing(target, count, entry, forth, back, follow, animate) {
      const { from, to } = target.dataset;
      const chosenPath = target.classList.contains("chosen");
      const relationship = entry.relationship;
      const note = entry.sources
        ? "Folded Crossings between " + homeName(from) + " and " + homeName(to)
        : relationship
          ? relationship.mutual
            ? homeName(from) + " and " + homeName(to) + " need each other"
            : homeName(relationship.downstream) + " needs " + homeName(relationship.upstream)
          : "No Context Relationship between " + homeName(from) + " and " + homeName(to);
      target.classList.add("selectable");
      target.setAttribute("tabindex", "0");
      target.setAttribute("role", "button");
      target.setAttribute("aria-pressed", String(chosenPath));
      target.setAttribute(
        "aria-label",
        "Context Relationship: " + note + ". " + way(from, to, forth) + ". " + way(to, from, back) + ".",
      );
      Object.assign(count.dataset, { from, to });
      count.classList.toggle("open", target.classList.contains("open"));
      count.classList.toggle("aggregate", !!entry.sources);
      count.classList.toggle("chosen", chosenPath);
      if (chosenPath) chosenCount = count;
      else counts.append(count);
      const select = () => state.cross(from, to);
      for (const el of [target, count]) {
        el.addEventListener("click", select);
        el.addEventListener("pointerenter", (event) => {
          if (event.pointerType === "touch") return;
          if (!chosenPath && counts.lastElementChild !== count) counts.append(count);
          for (const part of [target, count]) part.classList.add("pointed");
          if (el === target) follow?.(event);
          animate?.(true);
        });
        el.addEventListener("pointerleave", (event) => {
          if (event.relatedTarget instanceof Node && (el === target ? count : target).contains(event.relatedTarget))
            return;
          for (const part of [target, count]) part.classList.remove("pointed");
          count.classList.remove("following");
          count.style.removeProperty("translate");
          count.style.removeProperty("--metric-scale");
          if (!chosenPath && count.parentElement === overlay && target.isConnected) counts.append(count);
          animate?.(false);
        });
      }
      if (follow) target.addEventListener("pointermove", follow);
      target.addEventListener("focus", () => count.classList.toggle("focused", target.matches(":focus-visible")));
      target.addEventListener("blur", () => count.classList.remove("focused"));
      target.addEventListener("keydown", (event) => {
        if (event.defaultPrevented || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        select();
      });
    }
    for (const [key, { from, to, gate }] of rims) {
      const entry = pairs.get(key);
      const { open, chosenPath, ghost } = emphasis(key, from, to, entry);
      // A narrower Selection has its own counts and Outside Terms at this spot.
      if (open && (focus || area?.group || relation) && !picked) continue;
      const marker = s("rect", {
        class: ["rim-crossing", ghost && "ghost", open && "open", chosenPath && "chosen"],
        dataset: { from, to },
        x: gate.x,
        y: gate.y,
        rx: "50%",
      });
      paths.append(marker);
      if (ghost) continue;
      const [down, up] = entry.a === from ? [entry.forth, entry.back] : [entry.back, entry.forth];
      const badge = metricsCard(from, to, down, up, entry.relationship);
      const count = badge.drawAt({ ...gate, angle: 90 });
      count.classList.add("rim-card");
      bindCrossing(marker, count, entry, down, up);
      standing.push({ ...gate, width: badge.width * reading, height: badge.height * reading });
    }
    for (const [key, { from, to, points, start, end }] of plan) {
      const entry = pairs.get(key);
      const { open, chosenPath, ghost } = emphasis(key, from, to, entry);
      const d = roundedPath(points);
      const relationship = entry?.relationship;
      const route = s(
        "g",
        {
          class: [
            "highway",
            ghost && "ghost",
            open && "open",
            chosenPath && "chosen",
            !relationship && "unstated",
            relationship?.mutual && "mutual",
          ],
          dataset: { from, to, sources: entry.sources?.length ?? 1 },
        },
        s("path", { d }),
      );
      // A Context Relationship points from the context that needs at the one that is needed.
      const direction = !relationship || relationship.mutual ? 0 : relationship.downstream === from ? 1 : -1;
      if (direction) {
        const chevrons = waymarks(points, direction, null, placed, 7);
        if (chevrons) route.append(s("path", { class: "edge-way", d: chevrons }));
      }
      const [forth, back] = entry?.a === from ? [entry.forth, entry.back] : [entry?.back, entry?.forth];
      const directions = direction
        ? [direction]
        : [1, -1].filter((sign) => relationship?.mutual || (sign > 0 ? forth : back));
      // The path is drawn wider the more Crossing Relationships it stands for, both ways together.
      const crossing = (forth?.relationships.length ?? 0) + (back?.relationships.length ?? 0);
      route.style.setProperty(
        "--crossing-width",
        String(Math.round((PATH_WIDTHS[0] + ((PATH_WIDTHS[1] - PATH_WIDTHS[0]) * crossing) / widest) * 100) / 100),
      );
      route.dataset.crossing = String(crossing);

      if (!ghost) {
        const badge = metricsCard(from, to, forth, back, relationship);
        // The metrics stand where they cover no other path's metrics, and as few other paths as may be.
        let at;
        let least = Infinity;
        for (const [order, part] of METRIC_PLACES.entries()) {
          const spot = pointAlong(points, part);
          const box = { x: spot.x, y: spot.y, width: badge.width * reading, height: badge.height * reading };
          let cost = order;
          // Leave room for the enlarged card above a path along the bottom margin.
          if (chosenPath && box.y + box.height > height)
            for (const p of shown)
              if (touches(box, p, { x: p.x + p.width, y: p.y + p.height }, box.height * 1.5)) cost += 200;
          for (const other of standing)
            if (
              Math.abs(other.x - box.x) < (other.width + box.width) / 2 + 4 * reading &&
              Math.abs(other.y - box.y) < (other.height + box.height) / 2 + 4 * reading
            )
              cost += 1000;
          for (const [otherKey, track] of tracks) {
            if (otherKey === key) continue;
            for (let i = 1; i < track.length; i++) if (touches(box, track[i - 1], track[i])) cost += 40;
          }
          for (const name of names)
            if (touches(box, name, { x: name.x + name.width, y: name.y + name.height })) cost += 200;
          if (cost < least) [least, at] = [cost, { ...spot, ...box }];
        }
        standing.push(at);
        const reach = s("path", { class: "edge-reach", d });
        route.append(reach);
        const count = badge.drawAt(at);
        if (chosenPath) {
          const horizontal = Math.abs(Math.cos((at.angle * Math.PI) / 180)) >= Math.SQRT1_2;
          // Along the bottom margin, dock above the path to clear the map controls.
          const side = at.y + at.height > height ? -1 : 1;
          count.style.setProperty("--metric-dock-x", horizontal ? "0px" : `${badge.width / 2}px`);
          count.style.setProperty("--metric-dock-y", horizontal ? `${(side * badge.height) / 2}px` : "0px");
        }
        let flow;
        const animate = (pointed) => {
          if (directions.length && (pointed || chosenPath) && animated()) {
            if (!flow) route.append((flow = movingChevrons(points, directions, overlay.getScreenCTM()?.a || 1)));
          } else if (flow) {
            flow.remove();
            flow = undefined;
          }
        };
        animate(false);
        let project;
        const follow = (event) => {
          if (event.pointerType === "touch" || event.buttons) return;
          project ??= projectOnPath(reach);
          followPointer(count, at, badge.following, panel, overlay, project, event);
        };
        bindCrossing(route, count, entry, forth, back, follow, animate);
      }
      for (const [gate, home, out] of [
        [start, from, to],
        [end, to, from],
      ])
        junctions.append(
          s("circle", {
            class: ["junction", ghost && "ghost", openings.has(pair(home, out)) && "open"],
            dataset: { context: home, to: out },
            cx: gate.x,
            cy: gate.y,
            r: 9,
          }),
        );
      paths.append(route);
    }
    for (const { lead, home, out } of panels)
      if (lead && !rims.has(pairKey(home, state.representative(out))))
        paths.append(s("path", { class: "crossing-lead", d: roundedPath(lead) }));
    layer.append(paths);
    layer.append(junctions);
    layer.append(counts);
    const activeFold = drawing.contains(document.activeElement) && document.activeElement?.dataset.foldKey;
    const activeCrossing = document.activeElement?.matches(".crossing-more") && document.activeElement.dataset.node;
    const before = drawing.firstElementChild;
    overlay.replaceChildren(...(chosenCount ? [chosenCount] : []));
    drawing.replaceChildren(svg);
    if (activeCrossing) nodes.get(activeCrossing)?.focus({ preventScroll: true });
    if (activeFold) svg.querySelector(`[data-fold-key="${CSS.escape(activeFold)}"]`)?.focus({ preventScroll: true });

    const placeNames = summaries(
      (area || focus) && !picked
        ? [...openings.values()]
            .filter(({ home, out }) => focus || area?.group || !rims.has(pairKey(home, state.representative(out))))
            .flatMap((entry) => [...entry.groups.values()])
        : [],
      svg,
      nodes,
      gateOf,
      homeName,
      area ?? focus,
      obstacles,
      bounds,
      focus,
    );
    pointers(svg, drawn, bounds, focus, edgeElements);
    panel.dataset.level = level;
    state.graphics.scene(shell, grid);
    state.place(shell, placeNames);
    const previous = previousFold;
    previousFold = foldedTerm;
    if (animated() && before && previous && cards.size) {
      const entering = moveTermFolds(before, svg, previous, foldedTerm, state.options.has("compact"));
      if (entering.length) state.graphics.fold(true);
      await Promise.allSettled(entering.map((effect) => effect.finished));
      if (token !== version) return;
    }
    state.graphics.fold(false);
  }
  return (term) => {
    const task = paint(term);
    if (!panel.isConnected) void app.wait(task);
    else void task;
  };
}
