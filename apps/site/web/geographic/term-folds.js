import { s } from "../dom.ts";
import { drawNode, textWidth } from "../diagram.ts";

export const termOptions = {
  kinds: "Show Term Kinds",
  identifiers: "Show identifiers on Entities",
  specialisations: "Fold types",
  states: "Fold states",
  compact: "Reclaim space for folded Terms",
  parts: "Show component Values",
  preview: "Preview single Values with “has”",
};
const summaries = { specialisations: "Types", states: "States" };
const rowHeight = 28;

// The authored Relation stays intact. Only the map interprets these verbs.
// In particular, a Value's name alone never makes it an identifier.
function foldFor(term, relation, target) {
  // A Term folds only under a Term of its own context: what it takes from another is shown at a Crossing.
  if (term.context !== target.context) return undefined;
  if (relation.type === "is-a") return [target, term, "specialisations"];
  if (relation.type === "state-of") return [target, term, "states"];
  if (relation.type !== "verb") return undefined;
  const verb = relation.verb.toLowerCase();
  if (verb === "is part of" && term.kind === "value" && target.kind === "entity") return [target, term, "parts"];
  if (term.kind !== "entity" || target.kind !== "value") return undefined;
  if (verb === "is identified by") return [term, target, "identifiers"];
  if (verb === "is composed of") return [term, target, "parts"];
  if (verb === "has" && ["1", "0..1"].includes(relation.cardinality)) return [term, target, "preview"];
  return undefined;
}

export function termFolds(graph, terms, options) {
  const candidates = new Map();
  for (const edge of graph.edges) {
    const term = terms.get(edge.from),
      target = terms.get(edge.to);
    if (!term || !target || term === target) continue;
    const fold = foldFor(term, term.relations[edge.relation.index], target);
    if (!fold) continue;
    const [parent, child, type] = fold;
    if (!options.has(type)) continue;
    // Two possible parents would make the location of the child ambiguous.
    candidates.set(child.id, candidates.has(child.id) ? null : { parent, child, type, edge });
  }
  // A Value with its own disclosure control needs a full card.
  const parents = new Set([...candidates.values()].filter(Boolean).map((item) => item.parent.id));
  const rows = new Map();
  for (const candidate of candidates.values()) {
    if (!candidate) continue;
    const { parent, child, type } = candidate;
    if (!summaries[type] && parents.has(child.id)) continue;
    const seen = new Set([child.id]);
    let ancestor = parent;
    while (ancestor && !seen.has(ancestor.id)) {
      seen.add(ancestor.id);
      ancestor = candidates.get(ancestor.id)?.parent;
    }
    if (ancestor) continue;
    if (!rows.has(parent.id)) rows.set(parent.id, []);
    const list = rows.get(parent.id);
    const existing = summaries[type] && list.find((row) => row.type === type);
    if (existing) existing.items.push(candidate);
    else list.push({ type, items: [candidate], key: JSON.stringify([parent.id, type]) });
  }

  function measure(node) {
    const term = terms.get(node.id);
    if (!term) return;
    if (options.has("kinds")) {
      node.width = Math.max(node.width, textWidth(term.kind.toUpperCase(), "600 11px") + 48);
      node.height += 16;
    }
    for (const row of rows.get(node.id) ?? []) {
      const label = summaries[row.type] ? summaries[row.type] + " · " + row.items.length : row.items[0].child.name;
      node.width = Math.max(node.width, Math.ceil(textWidth(label, "600 13px")) + 48);
      node.height += rowHeight;
    }
  }

  // Fold only visible Relations. A selection reached from the tree or a
  // deep link opens the whole chain leading to it.
  function visible(edges, expanded, focus, members) {
    const available = new Set(edges);
    const cards = new Map(),
      parentOf = new Map(),
      inline = new Map(),
      internal = new Set();
    for (const [id, list] of rows) {
      const active = [];
      for (const row of list) {
        // Keep Values in their own Group when that Group is being inspected.
        const items = row.items.filter(
          ({ edge, child }) => available.has(edge) && (!members.has(child.id) || members.has(id)),
        );
        if (!items.length) continue;
        const summary = summaries[row.type];
        const unfolded = summary && expanded.has(row.key);
        active.push({ ...row, items, summary, unfolded });
        for (const { child, edge } of items) {
          if (summary) {
            if (!unfolded) parentOf.set(child.id, id);
          } else {
            inline.set(child.id, id);
            internal.add(edge);
          }
        }
      }
      if (active.length) cards.set(id, active);
    }
    for (let id = inline.get(focus) ?? focus; parentOf.has(id);) {
      const parent = parentOf.get(id);
      const row = cards.get(parent).find((r) => r.items.some((item) => item.child.id === id));
      row.unfolded = true;
      row.revealed = true;
      for (const item of row.items) parentOf.delete(item.child.id);
      id = parent;
    }
    // When a parent itself folds, its rows travel with it.
    for (const [child, parent] of inline) if (parentOf.has(parent)) parentOf.set(child, parent);
    function projected(id) {
      while (parentOf.has(id)) id = parentOf.get(id);
      return id;
    }
    return { cards, inline, internal, projected };
  }
  return { measure, visible };
}

const symbols = {
  entity: "M2 2h12v12H2z M2 6h12",
  value: "M8 1l7 7-7 7-7-7z",
  event: "M9 1L3 9h4l-1 6 7-9H9z",
  action: "M2 8h12 M9 3l5 5-5 5",
  state: "M5 3h6a5 5 0 0 1 0 10H5a5 5 0 0 1 0-10z M5 8h1",
  role: "M5 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M2 15a6 5 0 0 1 12 0",
  policy: "M8 1l6 2v5q0 4-6 7-6-3-6-7V3z M5 8l2 2 4-4",
  concept: "M2 8a6 6 0 1 0 12 0 6 6 0 1 0-12 0",
  identifiers: "M1 6a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M8 9l6 6m-3-3 2-2",
};
function symbol(type, x, y) {
  return s("path", {
    class: "term-symbol",
    d: symbols[type],
    transform: `translate(${x},${y})`,
    "aria-hidden": "true",
  });
}

// Each inline Value is a separate SVG node with its own link, hover and
// path endpoint. Only the parent supplies the outside of the card.
export function decorateCards(nodes, bounds, terms, cards, options, toggle) {
  for (const [id, node] of nodes) {
    const term = terms.get(id);
    if (!term) continue;
    const { width, height, inline } = bounds.get(id);
    const name = node.querySelector(".name");
    if (inline) {
      if (options.has("kinds")) node.dataset.kind = term.kind;
      node.classList.add("inline-value");
      name.setAttribute("x", String(width / 2 + 9));
      node.append(symbol(inline === "identifiers" ? "identifiers" : "value", 9, 6));
      const title = inline === "identifiers" ? "Identifier" : inline === "preview" ? "Has" : "Component";

      node.closest("a")?.setAttribute("aria-label", term.name + " · " + title);
      continue;
    }
    const rows = cards.get(id) ?? [];
    const head = height - rows.length * rowHeight;
    if (options.has("kinds")) {
      node.dataset.kind = term.kind;
      const label = term.kind.toUpperCase();
      const left = (width - textWidth(label, "600 11px") - 20) / 2;
      node.append(
        symbol(term.kind, left, head / 2 - 18),
        s("text", { class: "term-kind", x: left + 20, y: head / 2 - 6 }, label),
      );
      node.closest("a")?.setAttribute("aria-label", term.name + " · " + term.kind);
      if (term.kind === "state" && !rows.length) node.querySelector("rect").setAttribute("rx", String(head / 2));
    }
    name.setAttribute("y", String(head / 2 + (options.has("kinds") ? 9 : 0)));
    // Keep the link and its fold buttons as siblings inside the same visual
    // card so the map can fade, hide and move them together.
    const link = node.closest("a");
    if (link && rows.some((row) => row.summary)) {
      link.replaceWith(node);
      link.replaceChildren(...node.childNodes);
      node.append(link);
    }
    for (const [index, row] of rows.entries()) {
      if (!row.summary) continue;
      const ghost = node.classList.contains("ghost");
      const label = row.summary + " · " + row.items.length;
      const control = s(
        "g",
        {
          class: ["term-fold", ghost && "ghost"],
          role: ghost ? null : "button",
          tabindex: ghost ? null : 0,
          "aria-hidden": ghost ? "true" : null,
          "aria-expanded": String(!!row.unfolded),
          "aria-description": row.items.map((i) => i.child.name).join(", "),
          "aria-label": row.summary + " of " + term.name,
          dataset: { foldKey: row.key, card: id },
          transform: `translate(3,${head + index * rowHeight})`,
        },

        s("rect", { width: width - 6, height: rowHeight - 3, rx: 5 }),
        s("path", { class: "term-symbol", d: row.unfolded ? "M8 10l5 5 5-5" : "M11 7l5 5-5 5" }),
        s("text", { x: 25, y: 17 }, label),
      );
      node.append(control);
      if (ghost) continue;
      control.addEventListener("click", () => toggle(row));
      control.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          toggle(row);
        }
      });
    }
  }
}
export function cardRows(box, rows) {
  return rows.flatMap((row, i) =>
    row.summary
      ? []
      : [
          {
            id: row.items[0].child.id,
            inline: row.type,
            x: box.x + 3,
            y: box.y + box.height - (rows.length - i) * rowHeight,
            width: box.width - 6,
            height: rowHeight - 3,
          },
        ],
  );
}

// Keep the original positions behind the paths, outside the routing obstacles,
// camera bounds and selectable edges. A path crossing a placeholder wins the hit.
export function drawFoldedTerms(svg, placeholders, nodes, terms, options) {
  const layer = s("g", { class: "folded-terms" });
  svg.prepend(layer);
  for (const pos of placeholders) {
    const { id, parent, label, href } = pos;
    const card = nodes.get(parent);
    if (!card) continue;
    const description = label + " · Folded into " + terms.get(parent).name;
    const interactive = !card.classList.contains("ghost");
    const placeholder = s(interactive ? "a" : "g", {
      class: ["folded-term", pos.localNeighbour && "local-neighbour"],
      transform: `translate(${pos.x},${pos.y})`,
      dataset: { term: id, parent },
      href: interactive ? href : null,
      "aria-label": interactive ? description : null,
      "aria-hidden": interactive ? null : "true",
    });
    const body = drawNode(pos);
    body.removeAttribute("data-node");
    body.removeAttribute("transform");
    body.classList.toggle("adjacent", !!pos.localNeighbour);
    decorateCards(new Map([[id, body]]), new Map([[id, pos]]), terms, new Map(), options);
    placeholder.append(body);
    layer.append(placeholder);
    if (!interactive) continue;
    const highlight = () =>
      card.classList.toggle(
        "fold-parent",
        !!layer.querySelector(`[data-parent="${CSS.escape(parent)}"]:is(:hover,:focus)`),
      );
    for (const event of ["pointerenter", "pointerleave", "focus", "blur"])
      placeholder.addEventListener(event, highlight);
  }
}
