// Count authored Relations once, before any filters, folding or bundling.
// A self-reference has two ends on the same Term. An unresolved reference
// contributes to the count but never makes its source eligible on its own.
export function singleRelationTerms(graph, terms) {
  const counts = new Map();
  for (const { from, to } of graph.edges) {
    for (const id of [from, to]) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const singles = new Map();
  for (const { from, to } of graph.edges) {
    if (!terms.has(from) || !terms.has(to)) continue;
    if (counts.get(from) === 1) singles.set(from, to);
    if (counts.get(to) === 1) singles.set(to, from);
  }
  return singles;
}

// A direct selection from navigation or Details must still have a destination.
// Include its neighbour too, even when the two form an isolated pair.
export function reclaimSingleRelations(graph, singles, focus, relation) {
  const reveal = new Set(relation?.terms);
  if (focus && singles.has(focus)) {
    reveal.add(focus);
    reveal.add(singles.get(focus));
  }
  const keep = (id) => !singles.has(id) || reveal.has(id);
  return {
    nodes: graph.nodes.filter((node) => keep(node.id)),
    edges: graph.edges.filter((edge) => keep(edge.from) && keep(edge.to)),
  };
}
