// The page adds room for a diagram beside the same details as the Geographic Map View.
import { termName } from "../editing.ts";
import type { App } from "../app.ts";
import { termGraphMermaid } from "@clarity/viewing";
import { diagramFold } from "../changes.ts";
import { h } from "../dom.ts";
import { contextHref, termGraph } from "../graphs.ts";
import { termDetails } from "../reading.ts";
import { anchorId, contextLink, selectionHeading, termFacts } from "../ui.ts";

export function termView(app: App, id: string): HTMLDivElement | null {
  const term = app.ix.termsById.get(id);
  if (!term) return null;
  const parents = [contextLink(app, term.context)];
  if (term.group)
    parents.push(
      h("a", { class: "in-group", href: contextHref(term.context) + "?at=" + anchorId(term.group) }, term.group),
    );
  const heading = selectionHeading(
    "Term",
    parents,
    termName(app, term),
    termFacts(app, term),
    term.status === "deprecated" ? "deprecated" : null,
  );
  const graph = termGraph(app.model, app.ix, { around: id });
  const diagram = graph.edges.length
    ? diagramFold(app, term.name, () =>
        app.diagram(graph, {
          details: "relation-list",
          label: term.name + " and the terms it is directly related to",
          caption: "Dashed boxes belong to another context.",
          mermaid: () => termGraphMermaid(app.model, { around: id }),
        }),
      )
    : null;
  return termDetails(app, term, { heading, diagram });
}
