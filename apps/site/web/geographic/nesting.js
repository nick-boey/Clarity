// Both views list children immediately after their parent, in the order of the Glossary Map.
export function contextTree(homes) {
  const branches = [];
  const ancestors = new Map();
  function visit(parent, parents) {
    for (const home of homes) {
      if (home.parent !== parent) continue;
      branches.push(home);
      ancestors.set(home.id, parents);
      visit(home.id, [...parents, home.id]);
    }
  }
  visit(undefined, []);
  return { branches, ancestors };
}

// Keep each context's own Terms in the upper part of its plateau. Reserve
// the rest for complete child plateaus, even when they are folded.
export function nestPlots(plots) {
  const children = new Map();
  for (const plot of plots) {
    if (!children.has(plot.parent)) children.set(plot.parent, []);
    children.get(plot.parent).push(plot);
  }
  const ordered = [];
  function size(plot, depth) {
    ordered.push(plot);
    plot.depth = depth;
    plot.localHeight = plot.height;
    plot.children = children.get(plot.id) ?? [];
    if (!plot.children.length) return;
    for (const child of plot.children) size(child, depth + 1);
    const columns = Math.ceil(Math.sqrt(plot.children.length));
    const rows = [];
    for (let i = 0; i < plot.children.length; i += columns) {
      const row = plot.children.slice(i, i + columns);
      const width = row.reduce((sum, child) => sum + child.width + 260, -260);
      rows.push({ row, width });
      plot.width = Math.max(plot.width, width + 240);
    }
    for (const { row, width } of rows) {
      let x = (plot.width - width) / 2;
      plot.height += 320;
      for (const child of row) {
        child.x = x;
        child.y = plot.height;
        x += child.width + 260;
      }
      plot.height += Math.max(...row.map((child) => child.height));
    }
    plot.height += 120;
  }
  const roots = children.get(undefined) ?? [];
  for (const plot of roots) size(plot, 0);
  return { roots, ordered };
}

// A Fold projects endpoints for display only. The caller still has the
// original pairs for the details of every constituent Crossing.
export function foldedCrossings(pairs, representative) {
  const result = new Map();
  for (const original of pairs.values()) {
    const x = representative(original.a),
      y = representative(original.b);
    if (x === y) continue;
    const [a, b] = x < y ? [x, y] : [y, x];
    const key = JSON.stringify([a, b]);
    if (!result.has(key)) result.set(key, { a, b, sources: [], directions: new Set() });
    const entry = result.get(key);
    entry.sources.push(original);
    for (const [from, to, way] of [
      [x, y, original.forth],
      [y, x, original.back],
    ]) {
      const rel = original.relationship;
      if (rel?.mutual || (rel && representative(rel.downstream) === from)) entry.directions.add(from);
      if (!way) continue;
      const side = from === a ? "forth" : "back";
      const sum = (entry[side] ??= { from, to, relationships: [], mentions: [] });
      sum.relationships.push(...way.relationships);
      sum.mentions.push(...way.mentions);
    }
  }
  for (const [key, entry] of result) {
    const [first] = entry.sources;
    if (entry.sources.length === 1 && entry.a === first.a && entry.b === first.b) result.set(key, first);
    else if (entry.directions.size) {
      const [downstream] = entry.directions;
      entry.relationship = {
        downstream,
        upstream: downstream === entry.a ? entry.b : entry.a,
        mutual: entry.directions.size === 2,
      };
    }
  }
  return result;
}
