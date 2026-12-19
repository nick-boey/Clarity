// Each group is laid out once. A context owns a fixed plot, including when it is closed.
// Changing the selection, visibility, zoom or labels never reorders the plots.
import { animated, flowEdge, isMoving, moveRegion } from "./explore-motion.ts";
import { installPointers } from "./explore-pointers.js";
import { streets, highways, planHighways } from "./explore-routes.js";
import { h, s } from "../dom.ts";
import { icon } from "./explore-icons.js";
import { drawPlateaus } from "./terrain.js";
import { draw, roundedPath, layout, sized, textWidth } from "../diagram.ts";
import { termGraph } from "../graphs.ts";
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
function waymarks(points, way, label, placed) {
  const [gap, size, margin] = [230, 4.2, 34];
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
    dataset: { fold: p.id },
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
function heading(state, p, expanded, group) {
  const name = group?.name ?? p.name;
  const kind = group ? "group" : "context";
  const label = (expanded ? "Collapse " : "Expand ") + name + " " + kind;
  return h(
    "div",
    {
      class: ["map-heading", kind + "-heading", !expanded && "central", group && !expanded && "group-node"],
      dataset: { fold: group?.id ?? p.id },
    },
    h(
      "button",
      {
        class: [kind + "-toggle", "map-fold"],
        "data-tip": label,
        "aria-label": label,
        "aria-expanded": String(expanded),
        onclick: () => state.toggle(p.id, group?.name),
      },
      icon(expanded ? "minus" : "plus"),
    ),
    h(
      "button",
      {
        class: kind + "-name",
        "data-tip": "View " + name + " details",
        onclick: () => state.inspect(p.id, group?.name),
      },
      name,
    ),
  );
}
// The map scales in world coordinates. Give text a screen-size ceiling independent of
// the region, with just enough room for the fold button and a single line of type.
function sizeHeading(el, name, width) {
  const units = textWidth(name, "650 100px") / 100 + 2.25;
  el.style.setProperty("--heading-limit", Math.max(1, (width - 12) / units) + "px");
}
function centralLabel(el, area, parent, name, size, summary) {
  const width = Math.min(area.width - 10, (textWidth(name, "650 24px") + 76) * size);
  const height = Math.min(area.height - 8, 50 * size);
  const b = { x: center(area).x - width / 2, y: center(area).y - height / 2, width, height };
  sizeHeading(el, name, area.width);
  if (summary) {
    const nameRow = h("div", { class: "fold-title" }, ...el.childNodes);
    el.classList.add("introduced");
    el.style.setProperty("--region-height", area.height + "px");
    el.append(nameRow, h("div", { class: "fold-summary" }, summary));
    el.dataset.tip = el.querySelector(".context-name").dataset.tip;
  }
  position(el, { x: area.x - parent.x + 6, y: b.y - parent.y, width: area.width - 12, height });
  return b;
}
// Reserve the larger group-level heading even at other zoom levels, so that
// changing the level of detail does not move the routes.
function contextHeading(p) {
  return {
    x: p.x,
    y: p.y - 104,
    width: textWidth(p.name, "650 38px") + 84,
    height: 62,
  };
}
async function geography(app) {
  const graph = termGraph(app.model, app.ix, { sentences: true });
  const membership = app.ix.termsById;
  const plots = [];
  const owner = new Map(app.model.terms.map((t) => [t.id, t.context]));
  for (const e of graph.edges) if (!owner.has(e.to)) owner.set(e.to, owner.get(e.from));
  for (const c of app.model.contexts) {
    const rows = new Map();
    for (const n of graph.nodes) {
      if (owner.get(n.id) !== c.id) continue;
      const name = membership.get(n.id)?.group ?? "";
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
      name: c.name,
      x: 0,
      y: 0,
      width,
      height: Math.max(160, y + 4),
      groups,
    });
  }
  // Keep authored context order. Pack the last row symmetrically.
  const cols = Math.ceil(Math.sqrt(plots.length));
  const widths = Array.from({ length: cols }, (_, i) =>
    Math.max(...plots.filter((_item, j) => j % cols === i).map((p) => p.width)),
  );
  const gap = 265;
  const rowGap = 315;
  const width = widths.reduce((a, b) => a + b + gap, 0);
  let top = gap / 2;
  for (let i = 0; i < plots.length; i += cols) {
    const row = plots.slice(i, i + cols);
    const height = Math.max(...row.map((p) => p.height));
    let left = gap / 2 + (row.length === 1 ? (width - widths[0] - gap) / 2 : 0);
    for (const [j, p] of row.entries()) {
      p.x = left + (widths[j] - p.width) / 2;
      p.y = top + (height - p.height) / 2;
      left += widths[j] + gap;
      for (const g of p.groups) {
        g.x += p.x + p.width / 2;
        g.y += p.y;
      }
      Object.assign(p, dividePlot(p));
    }
    top += height + rowGap;
  }
  const plan = planHighways(plots, plots.map(contextHeading), owner, graph.edges);
  return {
    plots,
    graph,
    owner,
    plan,
    width: Math.max(width, 1),
    height: top - rowGap + gap / 2,
  };
}
// Only the contents of a folded region and the streets leading to them
// change. The terrain, perimeter, highways and neighbouring terms stay put.
function foldChanges(plots, before, after, centres) {
  const changed = new Map();
  for (const plot of plots) {
    const context = before.has(plot.id) !== after.has(plot.id);
    if (context) changed.set(plot.id, center(plot));
    for (const group of plot.groups) {
      if (context || before.has(group.id) !== after.has(group.id)) {
        const pivot = context ? center(plot) : (centres.get(group.id) ?? center(group));
        changed.set(group.id, pivot);
        for (const node of group.graph.nodes) changed.set(node.id, pivot);
      }
    }
  }
  return changed;
}
function bindBundle(el, ends, state) {
  el.dataset.tip = ends.map((end) => end.title).join("\n");
  el.bundle = { ends, select: (end) => state.relate([end]) };
  el.querySelector("title")?.remove();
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
  shell.append(terrain, borders, drawing);
  panel.append(h("div", { class: "model-viewport" }, h("div", { class: "model-frame" }, shell)), description);
  const pointers = installPointers(app, panel, shell);
  const introductions = new Map();
  const totals = new Map(app.model.contexts.map((context) => [context.id, { count: 0, proposals: 0 }]));
  for (const term of app.model.terms) {
    const total = totals.get(term.context);
    total.count++;
    if (term.status === "proposed") total.proposals++;
  }
  for (const context of app.model.contexts) {
    const { count, proposals } = totals.get(context.id);
    const facts = count + (count === 1 ? " term" : " terms") + (proposals ? " · " + proposals + " proposed" : "");
    introductions.set(context.id, [context.summary, facts].filter(Boolean).join("\n"));
  }
  const ready = geography(app);
  let terrainPlots = [],
    grid;
  let version = 0;
  const boxes = new Map();
  const centres = new Map();
  let visible = new Set();
  let leaving = [];
  async function paint(selected) {
    const token = ++version;
    const { plots, graph, owner, plan, width, height } = await ready;
    if (token !== version) return;
    const { level, contextHidden, groupHidden, termHidden, relationHidden, open, animation } = state;
    const groups = level === "groups";
    const changeLevel = panel.dataset.level !== level;
    const shown = state.ghosts ? plots : plots.filter((p) => !contextHidden(p.id));
    const terrainChanged = shown.length !== terrainPlots.length || shown.some((p, i) => p !== terrainPlots[i]);
    const owners = new Map();
    const next = new Set();
    for (const plot of shown) {
      if (!open.has(plot.id)) continue;
      next.add(plot.id);
      for (const g of plot.groups) if (!g.name || !state.collapsed.has(groupKey(plot.id, g.name))) next.add(g.id);
    }
    const changes =
      animated() && shell.isConnected && boxes.size && !terrainChanged
        ? foldChanges(plots, visible, next, centres)
        : new Map();
    for (const effect of leaving) effect.cancel();
    if (changes.size) {
      state.graphics.fold(true);
      leaving = moveRegion(shell, changes, false, changeLevel, animation);
      await Promise.allSettled(leaving.map((effect) => effect.finished));
      if (token !== version) return;
      leaving = [];
    }
    visible = next;
    const selection = state.relationFocus;
    const focus = selection ? undefined : selected?.id;
    panel.classList.toggle("relation-focus", !!selection);
    panel.classList.toggle("single-relation", selection?.relations.length === 1);
    const area = selection ? undefined : state.area;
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
    const nodeHidden = (id) => !relationEndpoints?.has(id) && termHidden(id);
    const focusOnNeighbourhood =
      state.focused &&
      !!selected &&
      open.has(selected.context) &&
      !state.collapsed.has(groupKey(selected.context, selected.group)) &&
      !contextHidden(selected.context) &&
      !groupHidden(selected.context, selected.group ?? "") &&
      !nodeHidden(focus);
    const directRelation = (edge) =>
      selection
        ? edge.relation && selection.relations.includes(edge.relation.term + ":" + edge.relation.index)
        : edge.from === focus || edge.to === focus;
    const ghostRelation = (edge) => focusOnNeighbourhood && (!directRelation(edge) || !app.ix.termsById.has(edge.to));
    const edgeVisible = (edge) =>
      (!selection || directRelation(edge)) &&
      !relationHidden(edge) &&
      [edge.from, edge.to].every((id) => {
        const context = owner.get(id);
        return (
          !contextHidden(context) && !groupHidden(context, app.ix.termsById.get(id)?.group ?? "") && !nodeHidden(id)
        );
      });
    const edges = graph.edges.filter(edgeVisible);
    const near = new Set();
    const indirect = new Set();
    for (const e of edges) {
      if (ghostRelation(e)) continue;
      if (e.from === focus) near.add(e.to);
      if (e.to === focus) near.add(e.from);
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
    const bounds = new Map();
    const obstacles = [];
    const projected = new Map();
    const routing = new Map();
    shell.style.width = width + "px";
    shell.style.height = height + "px";
    const removed = app.past?.uncommitted.filter((c) => c.kind === "term-removed") ?? [];
    const factor =
      level === "domain" ? Math.min(5, Math.max(2, width / (panel.closest(".compact") ? 700 : 1050))) : 1.45;
    if (terrainChanged) {
      grid = drawPlateaus(terrain, shown, width, height);
      terrainPlots = shown;
    }
    borders.replaceChildren();
    for (const [index, p] of plots.entries()) {
      const expanded = open.has(p.id);
      const button = heading(state, p, expanded);
      if (expanded) sizeHeading(button, p.name, p.width);
      const context = app.ix.contextsById.get(p.id);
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
      box.hidden = ghost && !state.ghosts;
      box.inert = ghost;
      box.classList.toggle("ghost", ghost);
      box.replaceChildren(button);
      box.classList.toggle("expanded", expanded);
      const cx = center(p);
      position(box, p);
      const region = expanded ? p : centralLabel(button, p, p, p.name, factor, context.summary);
      owners.set(p.id, p.id);
      Object.assign(box.dataset, {
        cx: String(cx.x),
        cy: String(cx.y),
        plotWidth: String(p.width),
        plotHeight: String(p.height),
      });
      if (box.hidden) continue;
      p.plateau.classList.toggle("ghost", ghost);
      const { outline } = p;
      const regionBorders = s("g", { class: ghost ? "ghost" : null });
      borders.append(regionBorders);
      if (expanded) drawDivisions(p, regionBorders, index);
      regionBorders.append(
        s("path", {
          class: ["context-border", selected?.context === p.id && "selected"],
          dataset: { border: p.id },
          d: outline,
        }),
      );
      bounds.set(p.id, region);
      if (!expanded) obstacles.push(region);
      else obstacles.push(contextHeading(p));
      for (const g of p.groups) {
        const groupGhost = groupHidden(p.id, g.name);
        if (groupGhost && !state.ghosts) continue;
        const folded = !!g.name && state.collapsed.has(groupKey(p.id, g.name));
        const target = expanded ? (folded ? g.id : "") : p.id;
        for (const n of g.graph.nodes) {
          projected.set(n.id, target || n.id);
          owners.set(target || n.id, p.id);
        }
        if (!expanded) continue;
        const cell = p.cells.get(g.id);
        centres.set(g.id, center(cell));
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
          const caption = heading(state, p, !folded, g);
          terrace.append(caption);
          if (folded) {
            const b = centralLabel(caption, cell, cell, g.name, groups ? 1.55 : 1.1);
            bounds.set(g.id, b);
            obstacles.push(b);
            continue;
          }
          sizeHeading(caption, g.name, cell.width);
          const label = {
            x: g.x + 8,
            y: g.y,
            width: textWidth(g.name, "600 16px") + 54,
            height: 40,
          };
          position(caption, {
            ...label,
            width: cell.width - (label.x - cell.x) - 4,
            x: label.x - cell.x,
            y: label.y - cell.y,
          });
          obstacles.push(label);
        }
        const start = {
          x: g.x + (g.width - g.graph.width) / 2,
          y: g.y + 42,
        };
        for (const n of g.graph.nodes) {
          const hidden = ghost || groupGhost || nodeHidden(n.id);
          if (hidden && !state.ghosts) continue;
          if (selection && !selection.terms.has(n.id)) continue;
          const nodeGhost = hidden || (focusOnNeighbourhood && n.id !== focus && !near.has(n.id));
          const pos = {
            ...n,
            ...shift(n, start),
          };
          bounds.set(n.id, pos);
          if (!hidden) obstacles.push(pos);
          scene.nodes.push({
            ...pos,
            href: nodeGhost ? undefined : n.href,
            title: nodeGhost || n.href ? undefined : n.title,
            classes: [
              ...(n.classes ?? []),
              nodeGhost && "ghost",
              n.id === focus ? "focus" : near.has(n.id) ? "adjacent" : indirect.has(n.id) ? "linked" : null,
            ],
          });
        }
        for (const e of g.graph.edges) {
          if (!edgeVisible(e)) continue;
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
      if (!ghost && (state.changes || level === "detail") && expanded) {
        const ghosts = removed.filter((c) => c.context === p.id);
        if (ghosts.length)
          box.append(
            h(
              "div",
              {
                class: ["removed-list", focusOnNeighbourhood && "ghost"],
                "aria-hidden": focusOnNeighbourhood ? "true" : null,
              },
              ghosts.map((c) => h("del", { title: "Removed term" }, c.name)),
            ),
          );
      }
    }
    const { connect, labelBox } = streets(obstacles);
    const network = state.bundle && !selection ? highways(plan, owners, connect) : null;
    const bundles = new Map();
    for (const [index, e] of edges.entries()) {
      const from = projected.get(e.from),
        to = projected.get(e.to);
      if (!from || !to) continue;
      const bundled = from !== e.from || to !== e.to;
      if (from === to && bundled) continue;
      const ghost = ghostRelation(e);
      const direct = directRelation(e);
      const relevant = members.has(e.from) || members.has(e.to);
      const withinGroup = area?.group && members.has(e.from) && members.has(e.to);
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
        if (direct) existing.classes?.push("direct");
        if (relevant) existing.classes?.push("area-route");
        if (link) existing.classes?.push("near");
        continue;
      }
      const a = bounds.get(from),
        b = bounds.get(to);
      const local = routing.get(pair(from, to))?.shift();
      const points = local?.points ?? network?.route(from, to, a, b, ghost) ?? connect(a, b);
      let label = e.label;
      if (bundled) {
        if (from !== e.from) label = (app.ix.termsById.get(e.from)?.name ?? "") + " " + label;
        if (to !== e.to) label += " " + (app.ix.termsById.get(e.to)?.name ?? "");
      }
      const labelWidth = textWidth(label, "500 12px") + 12;
      const show =
        selection ||
        (!groups &&
          !(from !== e.from && to !== e.to) &&
          state.labels !== "none" &&
          (state.labels !== "focus" || direct || link || withinGroup || level === "detail"));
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
        labelAt: show ? (local?.labelAt ?? labelBox(points, labelWidth, !!selection)) : null,
        classes: [
          ...(e.classes ?? []),
          ghost && "ghost",
          bundled ? "bundle" : null,
          relevant ? "area-route" : null,
          direct ? "direct" : link ? "near" : null,
          delta?.kind === "relation-added" ? "edge-added" : delta ? "edge-amended" : proposal ? "edge-proposed" : null,
        ],
      });
    }
    const routes = [...bundles.values()];
    for (const route of routes) {
      if (route.ghost || route.ends.length < 2 || selection || state.labels === "none") continue;
      route.label = String(route.ends.length);
      route.labelWidth = 24;
      route.labelAt = labelBox(route.points, route.labelWidth, true);
      route.classes.push("bundle-count");
    }
    scene.edges = routes;
    const svg = draw(scene);
    svg.setAttribute("aria-label", "Relations between terms");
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
      edge.setAttribute("aria-label", "Relation: " + route.title.replaceAll("\n", " "));
      edge.addEventListener("focus", () => light(true));
      edge.addEventListener("blur", () => light(false));
      edge.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        select();
      });
    }
    if (network) {
      const trunk = s("g", {
        class: "highways",
        "aria-hidden": "true",
      });
      const junctions = s("g", { "aria-hidden": "true" });
      for (const [{ from, to, points, start, end }, ghost] of network.trunks) {
        const d = roundedPath(points);
        const route = s(
          "g",
          {
            class: ["highway", ghost && "ghost"],
            dataset: {
              from,
              to,
            },
          },
          s("path", { d }),
          s("path", {
            d,
            class: "centre-line",
          }),
        );
        const ends = drawn
          .filter(
            (r) => !r.ghost && pair(...[owners.get(r.from), owners.get(r.to)].sort()) === pair(...[from, to].sort()),
          )
          .flatMap((r) => r.ends.filter((end) => end.relation));
        if (!ghost && ends.length) {
          route.append(s("path", { class: "edge-reach", d }));
          route.classList.add("selectable");
          bindBundle(route, ends, state);
          route.addEventListener("click", () => state.relate(ends));
        }
        for (const gate of [start, end])
          junctions.append(
            s("circle", {
              class: ["junction", ghost && "ghost"],
              cx: gate.x,
              cy: gate.y,
              r: 9,
            }),
          );
        trunk.append(route);
      }
      layer.append(trunk);
      layer.append(junctions);
    }
    drawing.replaceChildren(svg);
    for (const id of open) bounds.delete(id);
    pointers(svg, drawn, bounds, focus, edgeElements);
    panel.dataset.level = level;
    state.graphics.scene(shell, grid);
    state.place(shell);
    if (changes.size && animated()) {
      const entering = moveRegion(shell, changes, true, changeLevel, animation);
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
