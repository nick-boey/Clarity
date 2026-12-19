import assert from "node:assert/strict";
import { test } from "node:test";
import { reclaimSingleRelations, singleRelationTerms } from "../web/geographic/single-relation-terms.js";

const model = (pairs: string[][]) => {
  const ids = new Set(pairs.flat());
  const graph = { nodes: [...ids].map((id) => ({ id })), edges: pairs.map(([from, to]) => ({ from, to })) };
  ids.delete("missing");
  return { graph, singles: singleRelationTerms(graph, ids) };
};

test("A single Relation can be incoming or outgoing and is counted before filtering", () => {
  const { graph, singles } = model([
    ["invoice", "number"],
    ["issued", "invoice"],
    ["invoice", "customer"],
    ["other-context/order", "customer"],
    ["other-context/order", "total"],
  ]);
  assert.deepEqual(
    [...singles.keys()].toSorted((a, b) => a.localeCompare(b)),
    ["issued", "number", "total"],
  );
  const compact = reclaimSingleRelations(graph, singles, undefined, undefined);
  assert.deepEqual(
    compact.nodes.map((n) => n.id),
    ["invoice", "customer", "other-context/order"],
  );
  assert.deepEqual(compact.edges, graph.edges.slice(2, 4));
  assert.equal(graph.edges.length, 5);
  const selected = reclaimSingleRelations(graph, singles, "issued", undefined);
  assert.deepEqual(selected.edges, graph.edges.slice(1, 4));
  const picked = reclaimSingleRelations(graph, singles, undefined, { terms: new Set(["invoice", "number"]) });
  assert.deepEqual(picked.edges, [graph.edges[0], ...graph.edges.slice(2, 4)]);
});
test("Repeated Relations, loops and unresolved targets do not count as a single Relation to another Term", () => {
  const { singles } = model([
    ["a", "b"],
    ["a", "b"],
    ["c", "d"],
    ["d", "c"],
    ["self", "self"],
    ["broken", "missing"],
  ]);
  assert.equal(singles.size, 0);
});
test("Selecting either end of an isolated pair reveals both Terms", () => {
  const { graph, singles } = model([["a", "b"]]);
  assert.deepEqual(reclaimSingleRelations(graph, singles, "a", undefined), graph);
  assert.deepEqual(reclaimSingleRelations(graph, singles, "b", undefined), graph);
});
