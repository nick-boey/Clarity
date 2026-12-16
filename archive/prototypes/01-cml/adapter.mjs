// CML -> Clarity Domain Model. See README.md for the mapping and for what CML has no construct for.
//
//   domain.cml   imports, the Domain with one Subdomain per context (its role), the ContextMap
//                and one `BoundedContext … { type = SYSTEM }` per external system
//   <id>.cml     one BoundedContext; each Aggregate is a group, each domain object a term
//
// The reader in cml.mjs is plain JavaScript, so loading needs no JVM. What only the real Context
// Mapper tooling would notice (an import that is missing, `extends @X` across constructs, an
// Aggregate name used twice, a reserved word used as a name) is checked here as well, so that a
// file the adapter accepts is also a file Context Mapper accepts.

import { readFileSync, readdirSync } from "node:fs";
import { basename, join, posix } from "node:path";
import { slug } from "../../core/src/model.mjs";
import { CONSTRUCT_KINDS, METACLASS, nameOf, parse, parseHint, readRelationship } from "./cml.mjs";

const ROLE_OF_SUBDOMAIN = { CORE_DOMAIN: "core", SUPPORTING_DOMAIN: "supporting", GENERIC_SUBDOMAIN: "generic" };
const KINDS_WITHOUT_CONSTRUCT = ["state", "role", "policy", "concept"];
const CONSTRUCT_OF_KIND = { entity: "Entity", value: "ValueObject", event: "DomainEvent", action: "Command" };
const TERM_HINT_KEYS = ["kind", "status", "avoid", "replacedBy", "name"];
const article = (word) => `${/^[AEIOU]/.test(word) ? "an" : "a"} ${word}`;
const prose = (text) => (text == null ? undefined : text.replace(/\s+/g, " ").trim());

/** Parse every .cml file in a directory. */
export function readFiles(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".cml"))
    .sort()
    .map((file) => parse(readFileSync(join(dir, file), "utf8"), file));
}

/** @returns {Promise<{ model: object, diagnostics: object[] }>} */
export async function load(dir) {
  return build(readFiles(dir));
}

export function build(files) {
  const diagnostics = files.flatMap((f) => f.diagnostics);
  const report = (severity, code, message, file, line) => diagnostics.push({ severity, code, message, file, line });

  // ---- what is declared where -----------------------------------------------------------------

  const root = files.find((f) => f.maps.length) ?? files.find((f) => f.domains.length) ?? files[0];
  const imported = new Map(files.map((f) => [f.file, new Set(f.imports.map((i) => posix.normalize(i.uri)))]));
  for (const f of files) {
    for (const i of f.imports) {
      if (!files.some((x) => x.file === posix.normalize(i.uri))) report("error", "cml-import", `import "${i.uri}": there is no such file in the model.`, f.file, i.line);
    }
  }
  /** The real tooling only sees what a file imports directly; imports are not passed on. */
  const needsImport = (fromFile, toFile, what, line) => {
    if (fromFile === toFile || imported.get(fromFile)?.has(toFile)) return;
    report("error", "cml-import", `${what} is declared in ${toFile}, which ${fromFile} does not import. Add: import "./${toFile}"`, fromFile, line);
    imported.get(fromFile)?.add(toFile); // say it once per file
  };

  const domainFile = files.find((f) => f.domains.length);
  const domain = domainFile?.domains[0];
  const subdomains = new Map();
  for (const f of files) {
    for (const d of f.domains) {
      for (const s of d.subdomains) {
        if (subdomains.has(s.name)) report("error", "cml-duplicate", `Subdomain ${s.name} is declared twice.`, f.file, s.line);
        else subdomains.set(s.name, { ...s, file: f.file });
      }
    }
  }
  if (files.length && !domain) report("error", "cml-domain", "No file declares a Domain, so the model has no name and no context has a role.", root?.file, 1);
  if (files.flatMap((f) => f.domains).length > 1) report("warning", "cml-domain", "More than one Domain is declared; the first gives the model its name.", domainFile.file, domain.line);

  const declared = new Map(); // Bounded Context identifier -> { id, external, file, node }
  const contexts = [];
  const externalSystems = [];
  for (const f of files) {
    const own = f.contexts.filter((c) => c.type !== "SYSTEM");
    for (const c of f.contexts) {
      if (declared.has(c.name)) {
        report("error", "cml-duplicate", `Bounded Context ${c.name} is declared twice (also in ${declared.get(c.name).file}).`, f.file, c.line);
        continue;
      }
      const external = c.type === "SYSTEM";
      // A context that has a file to itself takes its id from the file name ("voyages.cml" -> voyages).
      const alone = !external && own.length === 1 && f.contexts.length === 1 && !f.maps.length;
      const id = alone ? basename(f.file, ".cml") : slug(nameOf(c.name));
      declared.set(c.name, { id, external, file: f.file, node: c });
      if (external) {
        externalSystems.push({ id, name: nameOf(c.name), summary: prose(c.vision) ?? "", source: { file: f.file, line: c.line } });
        if (c.aggregates.length) report("warning", "cml-ignored", `${c.name} has type = SYSTEM, so it is an external system; its Aggregates are not read.`, f.file, c.aggregates[0].line);
        continue;
      }
      let role = null;
      for (const impl of c.implements) {
        const s = subdomains.get(impl.name);
        if (!s) report("error", "cml-unresolved", `${c.name} implements ${impl.name}, but no Subdomain has that name.`, f.file, impl.line);
        else {
          needsImport(f.file, s.file, `Subdomain ${impl.name}`, impl.line);
          role = ROLE_OF_SUBDOMAIN[s.type] ?? role;
        }
      }
      contexts.push({ id, name: nameOf(c.name), summary: prose(c.vision) ?? "", role, groups: [], source: { file: f.file, line: c.line }, node: c, file: f.file });
    }
  }
  // Reading order: the order in which the root file imports the contexts.
  const order = new Map((root?.imports ?? []).map((i, n) => [posix.normalize(i.uri), n]));
  contexts.sort((a, b) => (order.get(a.file) ?? 1e6) - (order.get(b.file) ?? 1e6));

  // ---- domain objects by identifier ---------------------------------------------------------------

  const aggregateNames = new Map();
  const objectsIn = new Map(); // context identifier -> Map(identifier -> entry)
  const everywhere = new Map(); // identifier -> entries
  for (const context of contexts) {
    const mine = new Map();
    objectsIn.set(context.node.name, mine);
    for (const aggregate of context.node.aggregates) {
      const first = aggregateNames.get(aggregate.name);
      if (first) {
        report("error", "cml-duplicate", `Aggregate ${aggregate.name} is also declared in ${first}. CML wants Aggregate names to be unique across all contexts; rename one and give the heading as a string before it: "${nameOf(aggregate.name)}" Aggregate ${context.node.name}${aggregate.name}`, context.file, aggregate.line);
      } else aggregateNames.set(aggregate.name, context.file);
      const group = prose(aggregate.doc) || nameOf(aggregate.name);
      if (!context.groups.includes(group)) context.groups.push(group);
      for (const object of aggregate.objects) {
        const entry = { object, context, group, hint: {}, name: nameOf(object.name) };
        if (object.hint) {
          for (const e of parseHint(object.hint.value)) {
            if (e.empty) report("error", "cml-hint", `The hint of ${object.name} has an empty entry (a stray comma?).`, context.file, object.hint.line);
            else if (!e.key) report("error", "cml-hint", `The hint of ${object.name} has "${e.value}" without a key. Write key=value with one of: ${TERM_HINT_KEYS.join(", ")}.`, context.file, object.hint.line);
            else if (!TERM_HINT_KEYS.includes(e.key)) report("error", "cml-hint", `The hint of ${object.name} has the key "${e.key}". The keys are: ${TERM_HINT_KEYS.join(", ")}.`, context.file, object.hint.line);
            else if (e.key in entry.hint) report("error", "cml-hint", `The hint of ${object.name} gives "${e.key}" twice.`, context.file, object.hint.line);
            else if (!e.value) report("error", "cml-hint", `The hint of ${object.name} gives "${e.key}" no value.`, context.file, object.hint.line);
            else entry.hint[e.key] = e.value;
          }
        }
        if (entry.hint.name) entry.name = entry.hint.name;
        if (!mine.has(object.name)) mine.set(object.name, entry); // a second one is still a term; the core reports duplicate-term
        if (!everywhere.has(object.name)) everywhere.set(object.name, []);
        everywhere.get(object.name).push(entry);
      }
    }
  }

  /** Find the domain object an identifier stands for, as seen from one context. */
  const resolve = (identifier, from, inContext, line, what) => {
    let found;
    if (inContext) {
      if (!objectsIn.has(inContext)) {
        report("error", "cml-unresolved", `${what}: there is no Bounded Context ${inContext}.`, from.file, line);
        return null;
      }
      found = objectsIn.get(inContext).get(identifier);
      if (!found) report("error", "cml-unresolved", `${what}: ${inContext} has no domain object ${identifier}.`, from.file, line);
    } else {
      found = objectsIn.get(from.node.name).get(identifier);
      if (!found) {
        const others = (everywhere.get(identifier) ?? []).filter((e) => e.context !== from);
        if (others.length === 1) found = others[0];
        else if (others.length > 1) {
          report("error", "cml-ambiguous", `${what}: ${others.map((e) => e.context.node.name).join(" and ")} both declare ${identifier}, and CML cannot say which is meant. Add context=<BoundedContext> to the hint.`, from.file, line);
        } else report("error", "cml-unresolved", `${what}: no domain object is called ${identifier}.`, from.file, line);
      }
    }
    if (found) needsImport(from.file, found.context.file, `${identifier}`, line);
    return found ?? null;
  };
  const targetOf = (entry) => `${entry.context.id}/${entry.name}`;

  // ---- terms --------------------------------------------------------------------------------

  // Terms are listed file by file in alphabetical order, as the YAML baseline lists them: the core
  // attaches `shared-name` to whichever term comes first, and `fidelity` compares that.
  const terms = [];
  for (const context of [...contexts].sort((a, b) => a.file.localeCompare(b.file))) {
    for (const aggregate of context.node.aggregates) {
      for (const object of aggregate.objects) {
        const entry = everywhere.get(object.name).find((e) => e.object === object);
        const { hint } = entry;
        const file = context.file;
        const hintLine = object.hint?.line;
        const native = CONSTRUCT_KINDS[object.construct];
        if (hint.kind && hint.kind in CONSTRUCT_OF_KIND) {
          report("error", "cml-hint", `${object.name}: kind=${hint.kind} has a construct of its own. Write it as ${CONSTRUCT_OF_KIND[hint.kind]} ${object.name} and drop the kind.`, file, hintLine);
        } else if (hint.kind && KINDS_WITHOUT_CONSTRUCT.includes(hint.kind) && METACLASS[object.construct] !== "ValueObject") {
          report("error", "cml-hint", `${object.name}: kind=${hint.kind} has no construct in CML and is written as a ValueObject, not as ${object.construct}.`, file, hintLine);
        }
        if (hint.replacedBy && hint.status !== "deprecated") report("error", "cml-hint", `${object.name} names replacedBy but is not status=deprecated.`, file, hintLine);
        const avoid = hint.avoid ? hint.avoid.split("|").map((a) => a.trim()) : [];
        if (avoid.some((a) => !a)) report("error", "cml-hint", `${object.name}: avoid has an empty entry. Separate the words with "|".`, file, hintLine);

        let replacedBy;
        if (hint.replacedBy) {
          const parts = hint.replacedBy.split(".");
          const target = parts.length === 2 ? resolve(parts[1], context, parts[0], hintLine, `${object.name} replacedBy=${hint.replacedBy}`) : resolve(parts[0], context, null, hintLine, `${object.name} replacedBy=${hint.replacedBy}`);
          if (target) replacedBy = targetOf(target);
        }

        const relations = [];
        if (object.extends) {
          const what = `${object.name} extends ${object.extends.name}`;
          const target = resolve(object.extends.name, context, null, object.extends.line, what);
          if (target) {
            if (object.extends.linked && METACLASS[target.object.construct] !== METACLASS[object.construct]) {
              report("error", "cml-extends", `${what}: "@" only links within one construct, and ${target.object.name} is ${article(target.object.construct)} while ${object.name} is ${article(object.construct)}. Write "extends ${object.extends.name}" without the @.`, file, object.extends.line);
            }
            relations.push({ type: "is-a", target: targetOf(target), source: { file, line: object.extends.line } });
          }
        }
        const names = new Set();
        for (const ref of object.references) {
          const what = `${object.name} -> ${ref.type}`;
          if (names.has(ref.name)) report("warning", "cml-duplicate", `${object.name} has two references called ${ref.name}. Name the second after its label.`, file, ref.line);
          names.add(ref.name);

          let type = "references";
          let inContext = null;
          let typed = false;
          for (const e of ref.settings.hint == null ? [] : parseHint(ref.settings.hint)) {
            if (e.empty) report("error", "cml-hint", `${what}: the hint has an empty entry.`, file, ref.line);
            else if (e.key === "context" && e.value) inContext = e.value;
            else if (!e.key && !typed) {
              type = e.value; // has | state-of | produces | references; the core rejects anything else
              typed = true;
            } else report("error", "cml-hint", `${what}: the hint "${ref.settings.hint}" is not understood. Write hint="has", "state-of" or "produces", optionally followed by ", context=<BoundedContext>".`, file, ref.line);
          }

          const many = Boolean(ref.collection);
          const flag = (f) => ref.flags.includes(f);
          let cardinality;
          const bad = (message) => report("error", "cml-cardinality", `${what}: ${message}`, file, ref.line);
          if (flag("notEmpty")) bad('notEmpty is not read. For "one or more" write size="min=1", which Context Mapper\'s own diagrams understand.');
          if (ref.settings.size != null && ref.settings.size !== "min=1") bad(`size="${ref.settings.size}" is not read. Only size="min=1" (one or more) is.`);
          if (many) {
            cardinality = ref.settings.size === "min=1" ? "1..*" : "0..*";
            if (flag("required") || flag("nullable")) bad(`a ${ref.collection}<…> is "any number of" (or "one or more" with size="min=1"); required and nullable do not apply.`);
          } else {
            if (flag("required") && flag("nullable")) bad("required (exactly one) and nullable (at most one) contradict each other.");
            else if (flag("required")) cardinality = "1";
            else if (flag("nullable")) cardinality = "0..1";
            if (ref.settings.size != null) bad(`size applies to List<${ref.type}>, not to a single reference.`);
          }

          const target = resolve(ref.type, context, inContext, ref.line, what);
          if (!target) continue;
          relations.push({
            type,
            target: targetOf(target),
            ...(ref.label != null && prose(ref.label) ? { label: prose(ref.label) } : {}),
            ...(cardinality ? { cardinality } : {}),
            source: { file, line: ref.line },
          });
        }

        terms.push({
          context: context.id,
          name: entry.name,
          group: entry.group,
          kind: hint.kind ?? native,
          ...(hint.status ? { status: hint.status } : {}),
          definition: prose(object.doc) ?? "",
          avoid: avoid.filter(Boolean),
          ...(replacedBy ? { replacedBy } : {}),
          relations,
          source: { file, line: object.line },
        });
      }
    }
  }

  // ---- the Context Map ----------------------------------------------------------------------

  const contextRelationships = [];
  const maps = files.flatMap((f) => f.maps.map((m) => ({ ...m, file: f.file })));
  if (files.length && !maps.length) report("error", "cml-map", "No file declares a ContextMap.", root?.file, 1);
  if (maps.length > 1) report("warning", "cml-map", "More than one ContextMap is declared; their relationships are read together.", maps[1].file, maps[1].line);
  for (const map of maps) {
    const onMap = new Set(map.contains.map((c) => c.name));
    for (const c of map.contains) {
      const d = declared.get(c.name);
      if (!d) report("error", "cml-unresolved", `The Context Map contains ${c.name}, but no Bounded Context has that name.`, map.file, c.line);
      else needsImport(map.file, d.file, `Bounded Context ${c.name}`, c.line);
    }
    for (const rel of map.relationships) {
      const { upstream, downstream, patterns, bad } = readRelationship(rel);
      const text = `${rel.left} ${rel.arrow} ${rel.right}`;
      if (bad.length) report("error", "cml-map", `${text}: ${bad.join(", ")} cannot stand there. Upstream roles are U, S, OHS, PL; downstream roles are D, C, ACL, CF; S and C come together.`, map.file, rel.line);
      let unknown = false;
      for (const end of [rel.left, rel.right]) {
        const d = declared.get(end);
        if (!d) {
          unknown = true;
          report("error", "cml-unresolved", `${text}: no Bounded Context is called ${end}.`, map.file, rel.line);
        } else {
          needsImport(map.file, d.file, `Bounded Context ${end}`, rel.line);
          if (onMap.size && !onMap.has(end)) report("error", "cml-map", `${text}: ${end} is not listed under "contains", and Context Mapper rejects a relationship with a context that is not on the map.`, map.file, rel.line);
        }
      }
      if (rel.left === rel.right) report("error", "cml-map", `${text}: a relationship needs two different contexts.`, map.file, rel.line);
      if (unknown) continue;
      if (!patterns.length) report("error", "cml-pattern", `${text}: a plain upstream/downstream relationship names no pattern. Clarity wants one of [S]->[C], [U,OHS]->[D], [U,PL]->[D], [U]->[D,CF], [U]->[D,ACL], [SK]<->[SK], [P]<->[P].`, map.file, rel.line);
      if (patterns.length > 1) report("warning", "cml-pattern", `${text} names ${patterns.join(" and ")}. CML can combine patterns but the Clarity Domain Model holds one per relationship; ${patterns[0]} is kept.`, map.file, rel.line);
      contextRelationships.push({
        upstream: declared.get(upstream).id,
        downstream: declared.get(downstream).id,
        pattern: patterns[0] ?? null,
        description: rel.description ?? "",
        source: { file: map.file, line: rel.line },
      });
    }
  }

  const model = {
    name: domain ? nameOf(domain.name) : undefined,
    summary: prose(domain?.vision) ?? "",
    contexts: contexts.map(({ node, file, ...c }) => c),
    externalSystems,
    contextRelationships,
    terms,
  };
  return { model, diagnostics };
}
