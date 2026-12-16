// The baseline: the model written as YAML in (nearly) the shape of the Clarity Domain Model itself.
// `domain.yaml` holds the Context Map; every other file holds the terms of one context.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { LineCounter, isMap, isSeq, parseDocument } from "../../core/src/yaml.mjs";

function read(dir, file, diagnostics) {
  const lineCounter = new LineCounter();
  const doc = parseDocument(readFileSync(join(dir, file), "utf8"), { lineCounter });
  for (const error of doc.errors) {
    diagnostics.push({ severity: "error", code: "syntax", message: error.message, file, line: error.linePos?.[0]?.line });
  }
  const lineOf = (node) => (node?.range ? lineCounter.linePos(node.range[0]).line : undefined);
  return { doc, lineOf };
}

export async function load(dir) {
  const diagnostics = [];
  const { doc: domainDoc } = read(dir, "domain.yaml", diagnostics);
  const domain = domainDoc.toJS() ?? {};
  const model = {
    name: domain.name,
    summary: domain.summary,
    contexts: domain.contexts ?? [],
    externalSystems: domain.externalSystems ?? [],
    contextRelationships: domain.contextRelationships ?? [],
    terms: [],
  };

  for (const file of readdirSync(dir).filter((f) => f.endsWith(".yaml") && f !== "domain.yaml").sort()) {
    const { doc, lineOf } = read(dir, file, diagnostics);
    const context = doc.get("context");
    const terms = doc.get("terms");
    if (!isSeq(terms)) continue;
    for (const node of terms.items) {
      if (!isMap(node)) continue;
      const term = node.toJS(doc);
      const relations = node.get("relations");
      model.terms.push({
        ...term,
        context,
        relations: (term.relations ?? []).map((r, i) => ({ ...r, source: { file, line: lineOf(relations?.items?.[i]) } })),
        source: { file, line: lineOf(node) },
      });
    }
  }
  // Terms are listed in the reading order of the context's groups, as every other format lists them.
  return { model, diagnostics };
}
