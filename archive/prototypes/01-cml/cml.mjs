// A small reader for the part of the Context Mapper Language (CML) that a Clarity Domain Model uses.
// It is written from the two Xtext grammars of Context Mapper 6.12 (ContextMappingDSL.xtext and
// TacticDDDLanguage.xtext) and is deliberately a subset: imports, the Context Map, Domain and
// Subdomain, Bounded Contexts, Aggregates, and the four domain objects that carry references.
// Everything else that is valid CML (attributes, operations, services, modules, user stories…)
// is skipped with a `cml-ignored` warning rather than treated as a mistake.
//
// It is a second parser, so it can drift from the real one. `node clarity.mjs cml-validate`
// runs the official parser over the same files and compares the two readings.

/** Words the real grammar reserves: a name spelt like one of these must be written `^Name`. */
export const KEYWORDS = new Set(
  (
    "ACL ACT APPLICATION AS_IS AUTONOMY AccessObject Aggregate Application ApplicationPart Bag BasicType BigDecimal BigInteger " +
    "Blob Boolean BoundedContext C CARE CF CHAR COMMODITY CONCRETE CONTROL CORE_DOMAIN CUSTOM_BUILT Clob Collection Command " +
    "CommandEvent Consumer ContextMap Coordination D DECISION_MAKER DELETE DataTransferObject Date DateTime Domain DomainEvent " +
    "Double Entity Event FAIRNESS FEATURE Float Flow GENERIC_SUBDOMAIN GENESIS GET HIGH HUGE INCLUSIVENESS INFLUENCER INNOVATION " +
    "INTEGER Integer JOINED Key LOW List Long MEDIUM META MONITOR MONOPOLIST Map Module NORMAL None O OFTEN OHS OPINION_LEADER " +
    "ORGANIZATIONAL P PERFECTION PL POST PRIVACY PRODUCT PUT PagedResult PagingParameter Partnership RARELY RESPECT Repository " +
    "Resource S SINGLE_TABLE SK STRING SUPPORTING_DOMAIN SUSTAINABILITY SYSTEM SYSTEM_LANDSCAPE Service Set Stakeholder " +
    "StakeholderGroup Stakeholders String Subdomain TEAM TINY TO_BE TRANSPARENCY TRUST TacticDDDApplication Timestamp Trait U " +
    "UNDEFINED UseCase UserStory VETO_RIGHT Value ValueCluster ValueEpic ValueNarrative ValueObject ValueRegister ValueWeigthing " +
    "X a abstract action actor aggregateLifecycle aggregateRoot an are assertFalse assertTrue association auditable " +
    "availabilityCriticality bad basePackage belongsTo benefit boolean build businessModel cache cascade changeable command " +
    "condition consequences consistencyCriticality construct contains contentVolatility core create creditCardNumber " +
    "databaseColumn databaseJoinColumn databaseJoinTable databaseTable databaseType decimalMax decimalMin def delete demonstrator " +
    "description digits discriminatorColumn discriminatorLength discriminatorType discriminatorValue domainVisionStatement double " +
    "downstreamRights email enum event eventBus evolution exposedAggregates extends external features fetch float for future gap " +
    "good groupBy harmed hint immutable impact implementationTechnology implements import in index influence inheritanceType " +
    "inject int interactions interest inverse is isCore key knowledgeLevel length level likelihoodForChange long map max min " +
    "neutral nogap not notBlank notEmpty nullable o of operation opposingValue opposite optimisticLocking orderBy orderColumn " +
    "orderby ordinal owner package past path pattern persistent priority private promoted protected public publish query " +
    "queueName range read realizes reduced reference refines relatedValue required responsibilities return scaffold scope " +
    "scriptAssert secondaryActors securityAccessGroup securityCriticality securityZone select size stakeholder state " +
    "storageSimilarity structuralVolatility subscribe supports the throws to topicName transient triggers type unique update url " +
    "useCases userRequirements userStories valid validate values void webservice with write x"
  ).split(" "),
);

/** The domain objects the adapter reads, and the Clarity kind each one stands for. */
export const CONSTRUCT_KINDS = {
  Entity: "entity",
  ValueObject: "value",
  DomainEvent: "event",
  Event: "event",
  Command: "action",
  CommandEvent: "action",
};
/** `extends @X` is only linked by the real tooling when both sides are the same metaclass. */
export const METACLASS = { Entity: "Entity", ValueObject: "ValueObject", DomainEvent: "DomainEvent", Event: "DomainEvent", Command: "CommandEvent", CommandEvent: "CommandEvent" };

const PUNCTUATION = ["<->", "->", "<-", "--", "=>", "{", "}", "[", "]", "(", ")", ",", ";", ":", "=", "<", ">", "@", ".", "*", "-", "+", "/", "!"];
const ESCAPES = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", '"': '"', "'": "'", "\\": "\\" };

/**
 * Split CML text into tokens. Comments are not tokens (the real parser hides them too), but each
 * token remembers the comments that stood just before it, because a Context Map relationship has
 * no field for a description and Clarity keeps it in the comment above the relationship.
 */
export function tokenize(text, file) {
  const tokens = [];
  const errors = [];
  let i = 0;
  let line = 1;
  let pending = [];
  const error = (message, at = line) => errors.push({ severity: "error", code: "cml-syntax", message, file, line: at });
  /** A comment after code on the same line belongs to that line, not to what follows. */
  const trailing = (commentLine) => tokens.length > 0 && (tokens[tokens.length - 1].endLine ?? tokens[tokens.length - 1].line) === commentLine;
  const push = (kind, value, startLine, extra = {}) => {
    tokens.push({ kind, value, line: startLine, comments: pending, ...extra });
    pending = [];
  };

  while (i < text.length) {
    const c = text[i];
    if (c === "\n") {
      line += 1;
      i += 1;
    } else if (c === " " || c === "\t" || c === "\r") {
      i += 1;
    } else if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      const startLine = line;
      const body = text.slice(i + 2, end < 0 ? text.length : end);
      if (end < 0) error("This /* comment is never closed.", startLine);
      line += body.split("\n").length - 1;
      pending.push({ block: true, line: startLine, endLine: line, text: body, trailing: trailing(startLine) });
      i = end < 0 ? text.length : end + 2;
    } else if (text.startsWith("//", i)) {
      let end = text.indexOf("\n", i);
      if (end < 0) end = text.length;
      pending.push({ block: false, line, endLine: line, text: text.slice(i + 2, end), trailing: trailing(line) });
      i = end;
    } else if (c === '"' || c === "'") {
      const startLine = line;
      let value = "";
      let j = i + 1;
      let closed = false;
      while (j < text.length) {
        const d = text[j];
        if (d === c) {
          closed = true;
          break;
        }
        if (d === "\\") {
          const e = text[j + 1];
          if (e === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(j + 2, j + 6))) {
            value += String.fromCharCode(parseInt(text.slice(j + 2, j + 6), 16));
            j += 6;
            continue;
          }
          if (!(e in ESCAPES)) error(`"\\${e}" is not an escape CML knows. Write \\\\ for a backslash and \\" for a quote.`, line);
          value += ESCAPES[e] ?? e;
          j += 2;
          continue;
        }
        if (d === "\n") line += 1;
        value += d;
        j += 1;
      }
      if (!closed) error(`This string, opened with ${c}, is never closed.`, startLine);
      push("string", value, startLine, { endLine: line });
      i = j + 1;
    } else if (/[A-Za-z_^]/.test(c)) {
      const match = /^\^?[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
      if (!match) {
        error('A "^" must be followed by a name.');
        i += 1;
        continue;
      }
      const escaped = match[0].startsWith("^");
      push("id", escaped ? match[0].slice(1) : match[0], line, { escaped });
      i += match[0].length;
    } else if (/[0-9]/.test(c)) {
      const match = /^[0-9]+/.exec(text.slice(i));
      push("int", match[0], line);
      i += match[0].length;
    } else {
      const p = PUNCTUATION.find((x) => text.startsWith(x, i));
      if (p) {
        push("punct", p, line);
        i += p.length;
      } else {
        error(`Unexpected character "${c}".`);
        i += 1;
      }
    }
  }
  tokens.push({ kind: "eof", value: "<end of file>", line, comments: pending });
  return { tokens, errors };
}

/** The text of the comment standing directly above a token: one block, or a run of // lines. */
export function commentAbove(token) {
  const comments = (token.comments ?? []).filter((c) => !c.trailing);
  if (!comments.length) return null;
  const last = comments[comments.length - 1];
  if (last.endLine < token.line - 1) return null; // a blank line separates them
  let parts = [last];
  if (!last.block) {
    for (let k = comments.length - 2; k >= 0 && !comments[k].block && comments[k].endLine === parts[0].line - 1; k -= 1) parts.unshift(comments[k]);
  }
  const text = parts
    .map((p) => p.text)
    .join("\n")
    .split("\n")
    .map((l) => l.replace(/^\s*\*?\s?/, "").trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text ? { text, line: parts[0].line } : null;
}

const MAX_SYNTAX_ERRORS = 3;

class SyntaxProblem extends Error {
  constructor(message, line) {
    super(message);
    this.line = line;
  }
}

const UPSTREAM_ROLES = { U: null, S: "supplier", OHS: "open-host-service", PL: "published-language" };
const DOWNSTREAM_ROLES = { D: null, C: "customer", ACL: "anticorruption-layer", CF: "conformist" };
const REFERENCE_FLAGS = new Set(["key", "changeable", "required", "nullable", "cache", "inverse", "notEmpty", "valid", "transient", "orderColumn"]);
const REFERENCE_SETTINGS = new Set(["hint", "cascade", "fetch", "databaseColumn", "databaseJoinTable", "databaseJoinColumn", "size", "validate", "orderby"]);
const AGGREGATE_SETTINGS = new Set([
  "responsibilities", "useCases", "userStories", "features", "userRequirements", "owner", "knowledgeLevel", "likelihoodForChange", "structuralVolatility",
  "contentVolatility", "availabilityCriticality", "consistencyCriticality", "storageSimilarity", "securityCriticality", "securityZone", "securityAccessGroup",
]);
const COLLECTIONS = new Set(["List", "Set", "Bag", "Collection"]);
const SKIPPED_BLOCKS = new Set([
  "Module", "Application", "Service", "Resource", "Consumer", "UseCase", "UserStory", "Stakeholders", "ValueRegister", "enum", "Trait", "BasicType", "DataTransferObject", "Repository",
]);

/**
 * Parse one CML file.
 * @returns {{ file: string, imports: object[], maps: object[], domains: object[], contexts: object[], diagnostics: object[] }}
 */
export function parse(text, file) {
  const { tokens, errors } = tokenize(text, file);
  const diagnostics = [...errors];
  const out = { file, imports: [], maps: [], domains: [], contexts: [], diagnostics };
  let p = 0;

  const peek = (n = 0) => tokens[Math.min(p + n, tokens.length - 1)];
  const next = () => tokens[p < tokens.length - 1 ? p++ : p];
  const is = (value, n = 0) => peek(n).kind !== "string" && peek(n).value === value && !peek(n).escaped;
  const isId = (n = 0) => peek(n).kind === "id";
  const show = (t) => (t.kind === "string" ? "a string" : `"${t.value}"`);
  const fail = (message, at = peek()) => {
    throw new SyntaxProblem(message, at.line);
  };
  const expect = (value, what) => {
    if (!is(value)) fail(`Expected ${what ?? `"${value}"`} but found ${show(peek())}.`);
    return next();
  };
  const accept = (value) => (is(value) ? next() : null);
  const report = (severity, code, message, line) => diagnostics.push({ severity, code, message, file, line });

  /** A name being declared or referred to. Reserved words must be escaped as ^Word. */
  const name = (what) => {
    const t = peek();
    if (t.kind !== "id") fail(`Expected ${what} but found ${show(t)}.`);
    if (KEYWORDS.has(t.value) && !t.escaped) {
      report("error", "cml-keyword", `"${t.value}" is a reserved word in CML. As a name it must be written ^${t.value}.`, t.line);
    }
    return next();
  };
  const string = (what) => {
    if (peek().kind !== "string") fail(`Expected ${what} in quotes but found ${show(peek())}.`);
    return next();
  };

  /** Skip a `{ … }` block, or to the end of the line when there is none. */
  const skipBalanced = () => {
    let depth = 0;
    do {
      const t = next();
      if (t.kind === "eof") return;
      if (t.kind === "punct" && t.value === "{") depth += 1;
      if (t.kind === "punct" && t.value === "}") depth -= 1;
    } while (depth > 0);
  };
  const skipStatement = () => {
    const line = peek().line;
    while (peek().kind !== "eof" && peek().line === line && !is("}")) {
      if (is("{")) skipBalanced();
      else next();
    }
  };
  /** After a syntax problem: drop what is left of the line the parser stopped on. */
  const skipRestOfLine = () => {
    const line = tokens[Math.max(p - 1, 0)].line;
    while (peek().kind !== "eof" && peek().line === line && !is("}")) {
      if (is("{")) skipBalanced();
      else next();
    }
  };
  const skipConstruct = (line) => {
    // keyword, name and anything else up to the block; then the block if there is one
    while (peek().kind !== "eof" && peek().line === line && !is("{") && !is("}")) next();
    if (is("{")) skipBalanced();
  };

  /** Run `body` until the closing brace; on a syntax problem report it and resynchronise. */
  const block = (body) => {
    expect("{");
    while (!is("}") && peek().kind !== "eof") {
      const before = p;
      try {
        body();
      } catch (problem) {
        if (!(problem instanceof SyntaxProblem)) throw problem;
        report("error", "cml-syntax", problem.message, problem.line);
        if (p === before) next();
        skipRestOfLine();
      }
      if (p === before) next(); // never loop without consuming
    }
    if (peek().kind === "eof") report("error", "cml-syntax", 'A "{" is never closed.', peek().line);
    else next();
  };

  const setting = () => {
    // keyword ('=')? value (',' value)*   where a value is a string or a name
    const key = next();
    accept("=");
    const values = [];
    do {
      const t = peek();
      if (t.kind !== "string" && t.kind !== "id") fail(`Expected a value for ${key.value} but found ${show(t)}.`);
      values.push(next());
    } while (accept(","));
    return { key: key.value, values, line: key.line };
  };

  // ---- Context Map ------------------------------------------------------------------------

  const roles = () => {
    if (!is("[")) return null;
    next();
    const list = [];
    while (!is("]")) {
      const t = next();
      if (t.kind !== "id") fail(`Expected a role such as U, D, S, C, OHS, PL, ACL, CF, SK or P but found ${show(t)}.`, t);
      list.push(t.value);
      if (!accept(",") && !is("]")) fail(`Expected "," or "]" but found ${show(peek())}.`);
    }
    next();
    return list;
  };

  const relationship = () => {
    const first = peek();
    const description = commentAbove(first);
    const leading = roles(); // the "[SK] A <-> [SK] B" spelling
    const left = name("the name of a Bounded Context");
    const leftRoles = roles() ?? leading ?? [];
    let arrow;
    if (is("->") || is("<-") || is("<->")) arrow = next().value;
    else if (isId() && is("-", 1) && isId(2)) {
      // the spelt-out forms: Shared-Kernel, Customer-Supplier, Supplier-Customer, Upstream-Downstream, Downstream-Upstream
      arrow = `${next().value}-${(next(), next().value)}`;
    } else if (is("Partnership")) arrow = next().value;
    else fail(`Expected "->", "<-" or "<->" after ${left.value} but found ${show(peek())}.`);
    let rightRoles = roles();
    const right = name("the name of a Bounded Context");
    rightRoles = rightRoles ?? roles() ?? [];
    const rel = { line: first.line, description: description?.text ?? null, left: left.value, right: right.value, leftRoles, rightRoles, arrow, name: null, exposedAggregates: [] };
    if (accept(":")) rel.name = name("a name for the relationship").value;
    if (is("{")) {
      block(() => {
        const s = setting();
        if (s.key === "exposedAggregates") rel.exposedAggregates = s.values.map((v) => v.value);
      });
    }
    return rel;
  };

  const contextMap = () => {
    const start = next();
    const map = { line: start.line, name: null, type: null, state: null, contains: [], relationships: [] };
    if (isId() && !is("{")) map.name = name("a name for the Context Map").value;
    block(() => {
      if (is("type") || is("state")) {
        const s = setting();
        map[s.key] = s.values[0].value;
      } else if (is("contains")) {
        next();
        do map.contains.push({ name: name("the name of a Bounded Context").value, line: peek(-1).line });
        while (accept(","));
      } else {
        map.relationships.push(relationship());
      }
    });
    out.maps.push(map);
  };

  // ---- Domain and Subdomains ---------------------------------------------------------------

  const domain = () => {
    const start = next();
    const d = { line: start.line, name: name("a name for the Domain").value, vision: null, subdomains: [] };
    if (is("{")) {
      block(() => {
        if (is("domainVisionStatement")) d.vision = setting().values[0].value;
        else if (is("Subdomain")) {
          const s = { line: next().line, name: name("a name for the Subdomain").value, type: null, vision: null };
          if (is("supports")) skipStatement();
          if (is("{")) {
            block(() => {
              if (is("type")) s.type = setting().values[0].value;
              else if (is("domainVisionStatement")) s.vision = setting().values[0].value;
              else ignored();
            });
          }
          d.subdomains.push(s);
        } else fail(`Expected domainVisionStatement or Subdomain but found ${show(peek())}.`);
      });
    }
    out.domains.push(d);
  };

  // ---- Bounded Contexts, Aggregates and domain objects --------------------------------------

  /** Something that is CML but has no place in the Clarity Domain Model. */
  const ignored = () => {
    const t = peek();
    report("warning", "cml-ignored", `${show(t)} is not read: the Clarity Domain Model has no place for it.`, t.line);
    if (SKIPPED_BLOCKS.has(t.value)) skipConstruct(t.line);
    else skipStatement();
  };

  const reference = (doc) => {
    const start = next(); // "-" or "reference"
    for (const v of ["public", "protected", "private", "package"]) if (accept(v)) break;
    const ref = { line: start.line, doc, collection: null, type: null, name: null, flags: [], settings: {}, label: null };
    if (isId() && COLLECTIONS.has(peek().value) && is("<", 1)) {
      ref.collection = next().value;
      next();
      accept("@");
      ref.type = name("the name of a domain object").value;
      expect(">");
    } else {
      accept("@");
      ref.type = name("the name of a domain object").value;
    }
    if (!isId() || peek().line !== start.line || ((REFERENCE_FLAGS.has(peek().value) || REFERENCE_SETTINGS.has(peek().value)) && !peek().escaped)) fail(`A reference needs a name after its type: "- ${ref.type} ${ref.type[0].toLowerCase()}${ref.type.slice(1)}".`, start);
    ref.name = name("a name for the reference").value;
    for (;;) {
      if (is("not") || is("!")) {
        next();
        ref.flags.push(`not ${next().value}`);
      } else if (isId() && REFERENCE_FLAGS.has(peek().value) && !peek().escaped) {
        ref.flags.push(next().value);
        if (accept("=")) string("a message");
      } else if (isId() && REFERENCE_SETTINGS.has(peek().value) && !peek().escaped) {
        const key = next();
        expect("=", `"=" after ${key.value}`);
        ref.settings[key.value] = string(`a value for ${key.value}`).value;
      } else if (is("<->") || is("opposite")) {
        next();
        name("the opposite reference");
      } else break;
    }
    if (is("--") || is("association")) {
      next();
      ref.label = string("the label of the association").value;
    }
    accept(";");
    if (peek().line === start.line && !is("}")) fail(`Did not expect ${show(peek())} here. A reference is: - Type name [required|nullable|size="min=1"] [hint="…"] [-- "label"].`);
    return ref;
  };

  const domainObject = (doc, aggregate) => {
    const abstract = accept("abstract");
    const keyword = next();
    const object = {
      line: keyword.line,
      docLine: doc?.line ?? null,
      construct: keyword.value,
      abstract: Boolean(abstract),
      name: name(`a name for the ${keyword.value}`).value,
      doc: doc?.value ?? null,
      extends: null,
      hint: null,
      references: [],
      aggregate: aggregate.name,
    };
    if (accept("extends")) {
      const at = accept("@");
      const target = name("the name of the domain object it extends");
      object.extends = { name: target.value, linked: Boolean(at), line: target.line };
      while (accept(".")) object.extends.name += `.${next().value}`;
    }
    while (is("with")) {
      report("warning", "cml-ignored", '"with" (a Trait) is not read: the Clarity Domain Model has no place for it.', next().line);
      accept("@");
      next();
    }
    if (is("{")) {
      block(() => {
        const memberDoc = peek().kind === "string" ? next() : null;
        if (is("-") || is("reference")) object.references.push(reference(memberDoc?.value ?? null));
        else if (memberDoc) fail('Did not expect a string here. Only a reference ("- Type name") can follow one inside a domain object.', memberDoc);
        else if (is("hint")) {
          const key = next();
          expect("=", '"=" after hint');
          const value = string("the hint");
          if (object.hint) report("error", "cml-syntax", "A domain object can have one hint only.", key.line);
          if (object.references.length) report("error", "cml-syntax", "In CML the hint must come before the references.", key.line);
          object.hint = { value: value.value, line: key.line };
        } else if (is("aggregateRoot") || is("immutable") || is("auditable") || is("cache") || is("gap") || is("nogap") || is("scaffold") || is("persistent")) next();
        else if (is("not") || is("!")) {
          next();
          next();
        } else if (is("package") || is("databaseTable") || is("validate") || is("belongsTo") || is("discriminatorValue") || is("inheritanceType")) skipStatement();
        else if (is("def") || is("*") || is("--") || is("association") || is("Repository") || (isId() && (isId(1) || is("<", 1)) && peek(1).line === peek().line)) ignored();
        else fail(`Did not expect ${show(peek())} inside ${object.name}. A domain object holds an optional hint = "…" and references ("- Type name").`);
      });
    }
    return object;
  };

  const aggregate = (doc) => {
    const start = next();
    const a = { line: start.line, name: name("a name for the Aggregate").value, doc: doc?.value ?? null, objects: [] };
    if (is("{")) {
      block(() => {
        const memberDoc = peek().kind === "string" ? next() : null;
        const k = is("abstract") ? 1 : 0;
        if (isId(k) && peek(k).value in CONSTRUCT_KINDS && !peek(k).escaped) a.objects.push(domainObject(memberDoc, a));
        else if (isId() && SKIPPED_BLOCKS.has(peek().value)) ignored();
        else if (memberDoc) fail("Did not expect a string here. A string is the definition of the domain object that follows it.", memberDoc);
        else if (isId() && AGGREGATE_SETTINGS.has(peek().value)) setting();
        else fail(`Did not expect ${show(peek())} inside Aggregate ${a.name}. Expected Entity, ValueObject, DomainEvent or Command.`);
      });
    }
    return a;
  };

  const boundedContext = () => {
    const start = next();
    const c = { line: start.line, name: name("a name for the Bounded Context").value, implements: [], type: null, vision: null, aggregates: [] };
    while (is("implements") || is("realizes") || is("refines")) {
      const keyword = next().value;
      do {
        const n = name("a name");
        if (keyword === "implements") c.implements.push({ name: n.value, line: n.line });
      } while (accept(","));
    }
    if (is("{")) {
      block(() => {
        const doc = peek().kind === "string" ? next() : null;
        if (is("Aggregate")) c.aggregates.push(aggregate(doc));
        else if (doc) fail("Did not expect a string here. Inside a Bounded Context a string may only stand before an Aggregate.", doc);
        else if (is("domainVisionStatement")) c.vision = setting().values[0].value;
        else if (is("type")) c.type = setting().values[0].value;
        else if (is("responsibilities") || is("implementationTechnology") || is("knowledgeLevel") || is("businessModel") || is("evolution")) setting();
        else if (isId() && SKIPPED_BLOCKS.has(peek().value)) ignored();
        else fail(`Did not expect ${show(peek())} inside Bounded Context ${c.name}. Expected domainVisionStatement, type or Aggregate.`);
      });
    }
    out.contexts.push(c);
  };

  // ---- the file ---------------------------------------------------------------------------

  while (peek().kind !== "eof") {
    const before = p;
    try {
      if (is("import")) {
        const start = next();
        out.imports.push({ uri: string("the path of a .cml file").value, line: start.line });
      } else if (is("ContextMap")) contextMap();
      else if (is("Domain")) domain();
      else if (is("BoundedContext")) boundedContext();
      else if (isId() && SKIPPED_BLOCKS.has(peek().value)) ignored();
      else fail(`Did not expect ${show(peek())} at the top of a file. Expected import, ContextMap, Domain or BoundedContext.`);
    } catch (problem) {
      if (!(problem instanceof SyntaxProblem)) throw problem;
      report("error", "cml-syntax", problem.message, problem.line);
      if (p === before) next();
      // resynchronise on the next top-level keyword
      while (peek().kind !== "eof" && !(["import", "ContextMap", "Domain", "BoundedContext"].includes(peek().value) && peek().kind === "id")) next();
    }
  }
  // One slip (a quote or a brace left open) derails everything after it. Show the first few only.
  const syntax = diagnostics.filter((d) => d.code === "cml-syntax").sort((a, b) => a.line - b.line);
  if (syntax.length > MAX_SYNTAX_ERRORS) {
    const dropped = new Set(syntax.slice(MAX_SYNTAX_ERRORS));
    out.diagnostics = diagnostics.filter((d) => !dropped.has(d));
    out.diagnostics.push({ severity: "error", code: "cml-syntax", message: `${dropped.size} more syntax errors in this file are not shown; they usually follow from the first.`, file, line: syntax[MAX_SYNTAX_ERRORS - 1].line });
  }
  return out;
}

/** Turn a relationship as written into upstream, downstream and the patterns it names. */
export function readRelationship(rel) {
  const arrow = rel.arrow;
  const symmetric = { "<->": true, "Shared-Kernel": true, Partnership: true }[arrow];
  if (symmetric) {
    const all = [...rel.leftRoles, ...rel.rightRoles];
    const partnership = arrow === "Partnership" || all.includes("P");
    const bad = all.filter((r) => r !== (partnership ? "P" : "SK"));
    return { upstream: rel.left, downstream: rel.right, patterns: [partnership ? "partnership" : "shared-kernel"], bad };
  }
  const leftIsUpstream = ["->", "Supplier-Customer", "Upstream-Downstream"].includes(arrow);
  const known = ["->", "<-", "Supplier-Customer", "Customer-Supplier", "Upstream-Downstream", "Downstream-Upstream"].includes(arrow);
  const upstreamRoles = leftIsUpstream ? rel.leftRoles : rel.rightRoles;
  const downstreamRoles = leftIsUpstream ? rel.rightRoles : rel.leftRoles;
  const bad = [...upstreamRoles.filter((r) => !(r in UPSTREAM_ROLES)), ...downstreamRoles.filter((r) => !(r in DOWNSTREAM_ROLES))];
  if (!known) bad.push(arrow);
  const patterns = [];
  const customerSupplier = arrow === "Supplier-Customer" || arrow === "Customer-Supplier" || upstreamRoles.includes("S") || downstreamRoles.includes("C");
  if (customerSupplier) patterns.push("customer-supplier");
  if ((upstreamRoles.includes("S") || downstreamRoles.includes("C")) && !(upstreamRoles.includes("S") && downstreamRoles.includes("C"))) bad.push("S without C");
  for (const r of upstreamRoles) if (UPSTREAM_ROLES[r] && r !== "S") patterns.push(UPSTREAM_ROLES[r]);
  for (const r of downstreamRoles) if (DOWNSTREAM_ROLES[r] && r !== "C") patterns.push(DOWNSTREAM_ROLES[r]);
  return { upstream: leftIsUpstream ? rel.left : rel.right, downstream: leftIsUpstream ? rel.right : rel.left, patterns, bad };
}

/** "RouteSpecification" -> "Route Specification"; "TrackingID" -> "Tracking ID". */
export function nameOf(identifier) {
  return identifier.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
}

/** "Route Specification" -> "RouteSpecification"; "UN/LOCODE" -> "UNLOCODE". */
export function identifierOf(name) {
  const id = String(name)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
  return /^[0-9]/.test(id) ? `_${id}` : id;
}

/**
 * A hint is CML's free-text slot ("key=value, key=value"). Clarity keeps in it what CML has no
 * construct for. Values in a list are separated by "|".
 */
export function parseHint(text) {
  const entries = [];
  for (const part of text.split(",")) {
    const item = part.trim();
    if (!item) {
      entries.push({ empty: true });
      continue;
    }
    const eq = item.indexOf("=");
    if (eq < 0) entries.push({ key: null, value: item });
    else entries.push({ key: item.slice(0, eq).trim(), value: item.slice(eq + 1).trim() });
  }
  return entries;
}
