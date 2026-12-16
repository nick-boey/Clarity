#!/usr/bin/env node
// Writes model/*.cml from the canonical model (prototypes/00-yaml), so that the transcription
// into CML is mechanical and complete. The mapping is described in README.md.
//
//   node generate.mjs            write ./model
//   node generate.mjs <dir>      write somewhere else
//   node generate.mjs <dir> --single   one file instead of one per context (an experiment for the
//                                      README: the adapter does not read this layout)

import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCanonical } from "../../core/src/fidelity.mjs";
import { KEYWORDS, identifierOf, nameOf } from "./cml.mjs";

const WIDTH = 100;
const TAB = 4;
const CONSTRUCT = { entity: "Entity", value: "ValueObject", event: "DomainEvent", action: "Command", state: "ValueObject", role: "ValueObject", policy: "ValueObject", concept: "ValueObject" };
const SUBDOMAIN_TYPE = { core: "CORE_DOMAIN", supporting: "SUPPORTING_DOMAIN", generic: "GENERIC_SUBDOMAIN" };
const ARROW = {
  "customer-supplier": "[S]->[C]",
  "open-host-service": "[U,OHS]->[D]",
  "published-language": "[U,PL]->[D]",
  conformist: "[U]->[D,CF]",
  "anticorruption-layer": "[U]->[D,ACL]",
  "shared-kernel": "[SK]<->[SK]",
  partnership: "[P]<->[P]",
};

const tabs = (n) => "\t".repeat(n);
const safe = (identifier) => (KEYWORDS.has(identifier) ? `^${identifier}` : identifier);
const quote = (text) => `"${String(text).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const camel = (name) => {
  const id = identifierOf(name);
  // "TrackingID" -> "trackingID", "UNLOCODE" -> "unlocode", "URLPath" -> "urlPath"
  return id.replace(/^[A-Z]+(?![a-z])|^[A-Z]/, (start) => start.toLowerCase());
};
const plural = (word) => (/(s|x|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? word.replace(/y$/, "ies") : `${word}s`);

/** Break prose into lines no wider than WIDTH, given what stands before the first line. */
function wrap(text, depth, lead, continuation) {
  // A term in bold ("**Route Specification**") is never broken over two lines: people search for it.
  const words = String(text)
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\*\*[^*]+\*\*/g, (bold) => bold.replace(/ /g, "\u0000"))
    .split(" ")
    .map((w) => w.replace(/\u0000/g, " "));
  const lines = [];
  let line = lead;
  let used = depth * TAB + lead.length;
  for (const word of words) {
    const fresh = line === lead || line === continuation;
    if (!fresh && used + 1 + word.length > WIDTH) {
      lines.push(line);
      line = continuation;
      used = depth * TAB + continuation.replace(/\t/g, " ".repeat(TAB)).length;
    }
    const piece = line === lead || line === continuation ? word : ` ${word}`;
    line += piece;
    used += piece.length;
  }
  lines.push(line);
  return lines.map((l) => tabs(depth) + l).join("\n");
}
/** A CML string that may run over several lines; the text of every line starts in one column. */
const string = (text, depth, lead = "") => wrap(quote(text).slice(1, -1), depth, `${lead}"`, lead ? "\t" : " ") + '"';

export function generate(model) {
  const contextIdentifier = new Map();
  for (const c of [...model.contexts, ...model.externalSystems]) {
    const id = identifierOf(c.name);
    if (nameOf(id) !== c.name) throw new Error(`CML cannot hold the context name "${c.name}": an identifier has no spaces, and "${id}" reads back as "${nameOf(id)}".`);
    contextIdentifier.set(c.id, safe(id));
  }

  // Identifiers of terms, and which of them CML cannot tell apart across contexts.
  const termsById = new Map(model.terms.map((t) => [t.id, t]));
  const identifier = new Map();
  const declaredIn = new Map(); // identifier -> context ids
  for (const t of model.terms) {
    const id = identifierOf(t.name);
    identifier.set(t.id, id);
    if (!declaredIn.has(id)) declaredIn.set(id, []);
    if (declaredIn.get(id).includes(t.context)) throw new Error(`Two terms of ${t.context} become the identifier ${id}.`);
    declaredIn.get(id).push(t.context);
  }
  /** Does `target`, written by its bare identifier inside `fromContext`, need the context spelt out? */
  const needsContext = (fromContext, target) => {
    if (target.context === fromContext) return false;
    const where = declaredIn.get(identifier.get(target.id));
    return where.includes(fromContext) || where.length > 1;
  };

  // Aggregate names must be unique across the whole model.
  const aggregateIdentifier = new Map();
  const taken = new Set();
  for (const c of model.contexts) {
    for (const g of c.groups) {
      let id = identifierOf(g);
      if (taken.has(id)) id = identifierOf(c.name) + id;
      if (taken.has(id)) throw new Error(`Cannot find a unique Aggregate name for "${g}" in ${c.name}.`);
      taken.add(id);
      aggregateIdentifier.set(`${c.id}|${g}`, id);
    }
  }

  const term = (t, depth) => {
    const id = identifier.get(t.id);
    const construct = CONSTRUCT[t.kind];
    const lines = [string(t.definition, depth)];

    const isA = t.relations.filter((r) => r.type === "is-a");
    if (isA.length > 1) throw new Error(`${t.id} is-a ${isA.length} terms; CML has single inheritance only.`);
    let header = `${construct} ${safe(id)}`;
    if (isA.length) {
      const parent = termsById.get(isA[0].target);
      if (isA[0].label || isA[0].cardinality) throw new Error(`${t.id}: "extends" cannot carry a label or a cardinality.`);
      if (needsContext(t.context, parent)) throw new Error(`${t.id} is-a ${parent.id}: "extends" cannot name the context, and the name is ambiguous.`);
      // "@" asks the tooling to link the parent, which it only does within one construct.
      header += ` extends ${CONSTRUCT[parent.kind] === construct ? "@" : ""}${safe(identifier.get(parent.id))}`;
    }

    const hint = [];
    if (nameOf(id) !== t.name) hint.push(`name=${t.name}`);
    if (!["entity", "value", "event", "action"].includes(t.kind)) hint.push(`kind=${t.kind}`);
    if (t.status !== "accepted") hint.push(`status=${t.status}`);
    if (t.replacedBy) {
      const target = termsById.get(t.replacedBy);
      hint.push(`replacedBy=${needsContext(t.context, target) ? `${contextIdentifier.get(target.context)}.` : ""}${identifier.get(target.id)}`);
    }
    if (t.avoid.length) hint.push(`avoid=${t.avoid.join("|")}`);
    for (const value of [t.name, ...t.avoid]) if (/[,|"\\]/.test(value)) throw new Error(`${t.id}: "${value}" holds a character the hint cannot carry (, | " \\).`);

    const body = [];
    if (hint.length) body.push(`hint = ${quote(hint.join(", "))}`);
    const names = new Set();
    for (const r of t.relations.filter((x) => x.type !== "is-a")) {
      const target = termsById.get(r.target);
      const many = r.cardinality === "0..*" || r.cardinality === "1..*";
      const type = safe(identifier.get(target.id));
      let name = many ? plural(camel(target.name)) : camel(target.name);
      // Two references to the same term (a Leg loads at and unloads at a Location) are named after their labels.
      if (r.label && t.relations.filter((x) => x.target === r.target && x.type !== "is-a").length > 1) name = camel(r.label);
      for (let n = 2; names.has(name); n += 1) name = `${name.replace(/\d+$/, "")}${n}`;
      names.add(name);
      const parts = [`- ${many ? `List<${type}>` : type} ${safe(name)}`];
      if (r.cardinality === "1") parts.push("required");
      if (r.cardinality === "0..1") parts.push("nullable");
      if (r.cardinality === "1..*") parts.push('size="min=1"');
      const refHint = [];
      if (r.type !== "references") refHint.push(r.type);
      if (needsContext(t.context, target)) refHint.push(`${refHint.length ? "" : "references, "}context=${contextIdentifier.get(target.context)}`);
      if (refHint.length) parts.push(`hint="${refHint.join(", ")}"`);
      if (r.label) parts.push(`-- ${quote(r.label)}`);
      body.push(parts.join(" "));
    }

    if (body.length) {
      lines.push(`${tabs(depth)}${header} {`);
      for (const b of body) lines.push(tabs(depth + 1) + b);
      lines.push(`${tabs(depth)}}`);
    } else lines.push(tabs(depth) + header);
    return lines.join("\n");
  };

  const context = (c) => {
    const terms = model.terms.filter((t) => t.context === c.id);
    const out = [];
    out.push(`BoundedContext ${contextIdentifier.get(c.id)} implements ${contextIdentifier.get(c.id)} {`);
    out.push(string(c.summary, 1, "domainVisionStatement = "));
    for (const g of [...c.groups, null]) {
      const inGroup = terms.filter((t) => (t.group ?? null) === g);
      if (!inGroup.length) continue;
      if (g === null) throw new Error(`${c.id} has terms outside any group; in CML a domain object must be inside an Aggregate.`);
      const id = aggregateIdentifier.get(`${c.id}|${g}`);
      out.push("");
      if (nameOf(id) !== g) out.push(`${tabs(1)}${quote(g)}`);
      out.push(`${tabs(1)}Aggregate ${safe(id)} {`);
      out.push(inGroup.map((t) => term(t, 2)).join("\n\n"));
      out.push(`${tabs(1)}}`);
    }
    out.push("}");
    return out.join("\n");
  };

  /** The other context files a context's references reach into: CML imports are not transitive. */
  const importsOf = (c) => {
    const reached = new Set();
    for (const t of model.terms.filter((x) => x.context === c.id)) {
      for (const r of t.relations) reached.add(termsById.get(r.target).context);
      if (t.replacedBy) reached.add(termsById.get(t.replacedBy).context);
    }
    reached.delete(c.id);
    return model.contexts.filter((x) => reached.has(x.id)).map((x) => x.id);
  };

  const domainName = identifierOf(model.name);
  const domain = () => {
    const out = [`Domain ${safe(domainName)} {`, string(model.summary, 1, "domainVisionStatement = "), ""];
    for (const c of model.contexts) out.push(`${tabs(1)}Subdomain ${contextIdentifier.get(c.id)} { type = ${SUBDOMAIN_TYPE[c.role]} }`);
    out.push("}");
    return out.join("\n");
  };
  const map = () => {
    const out = [`ContextMap ${safe(`${domainName}Map`)} {`];
    out.push(`${tabs(1)}contains ${model.contexts.map((c) => contextIdentifier.get(c.id)).join(", ")}`);
    if (model.externalSystems.length) out.push(`${tabs(1)}contains ${model.externalSystems.map((c) => contextIdentifier.get(c.id)).join(", ")}`);
    for (const r of model.contextRelationships) {
      out.push("");
      if (r.description) out.push(wrap(r.description, 1, "// ", "// "));
      out.push(`${tabs(1)}${contextIdentifier.get(r.upstream)} ${ARROW[r.pattern]} ${contextIdentifier.get(r.downstream)}`);
    }
    out.push("}");
    return out.join("\n");
  };
  const externals = () =>
    model.externalSystems
      .map((s) => [`BoundedContext ${contextIdentifier.get(s.id)} {`, `${tabs(1)}type = SYSTEM`, string(s.summary, 1, "domainVisionStatement = "), "}"].join("\n"))
      .join("\n\n");

  const header = [
    `// ${model.name}, written in the Context Mapper Language (https://contextmapper.org).`,
    "//",
    "// This file holds the Domain (one Subdomain per Bounded Context, giving its role), the Context Map",
    "// and the external systems. Each Bounded Context is in the file named after its id.",
    "// A string before a domain object is its definition; **bold** marks another term.",
    '// hint = "..." carries what CML has no construct for: kind, status, replacedBy, avoid, name.',
    "// The // lines above a relationship say what crosses that boundary.",
  ].join("\n");

  const files = new Map();
  files.set(
    "domain.cml",
    [header, model.contexts.map((c) => `import "./${c.id}.cml"`).join("\n"), domain(), map(), externals()].join("\n\n") + "\n",
  );
  for (const c of model.contexts) {
    const imports = ['import "./domain.cml"', ...importsOf(c).map((id) => `import "./${id}.cml"`)].join("\n");
    files.set(`${c.id}.cml`, `${imports}\n\n${context(c)}\n`);
  }
  const single = [header.split("\n")[0], domain(), map(), externals(), ...model.contexts.map(context)].join("\n\n") + "\n";
  return { files, single };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--")) ?? fileURLToPath(new URL("./model/", import.meta.url));
  const model = await loadCanonical();
  const { files, single } = generate(model);
  mkdirSync(dir, { recursive: true });
  for (const old of readdirSync(dir)) if (old.endsWith(".cml")) rmSync(join(dir, old));
  if (args.includes("--single")) {
    writeFileSync(join(dir, "cargo-shipping.cml"), single);
    console.log(`wrote ${join(dir, "cargo-shipping.cml")}`);
  } else {
    for (const [name, text] of files) writeFileSync(join(dir, name), text);
    console.log(`wrote ${files.size} files to ${dir}: ${model.terms.length} terms, ${model.terms.reduce((n, t) => n + t.relations.length, 0)} relations`);
  }
}
