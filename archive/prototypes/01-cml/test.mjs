import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compare, compareDiagnostics, loadCanonical, CANONICAL_DIR } from "../../core/src/fidelity.mjs";
import { check } from "../../core/src/model.mjs";
import { load as loadYaml } from "../00-yaml/adapter.mjs";
import { build, load, readFiles } from "./adapter.mjs";
import { KEYWORDS, identifierOf, nameOf, parse, tokenize } from "./cml.mjs";
import { generate } from "./generate.mjs";

const dir = fileURLToPath(new URL("./model/", import.meta.url));
const texts = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".cml")).map((f) => [f, readFileSync(dir + f, "utf8")]));
const lintOf = (files) => check(build(Object.entries(files).map(([file, text]) => parse(text, file)))).diagnostics;
const baseline = new Set(lintOf(texts).map((d) => d.code + d.message));

/** Change one file of the model in memory and return the findings that were not there before. */
function broken(file, from, to) {
  const before = texts[file];
  assert.ok(typeof from === "string" ? before.includes(from) : from.test(before), `the model still has the text this test changes: ${from}`);
  return lintOf({ ...texts, [file]: before.replace(from, to) }).filter((d) => !baseline.has(d.code + d.message));
}
const lineOf = (file, text) => texts[file].slice(0, texts[file].indexOf(text)).split("\n").length;

test("the model matches the canonical example field for field", async () => {
  const canonical = await loadCanonical();
  const { model, diagnostics } = check(await load(dir));
  const result = compare(canonical, model);
  assert.deepEqual(result.mismatches, []);
  assert.equal(model.terms.length, 86);
  assert.equal(model.terms.reduce((n, t) => n + t.relations.length, 0), 109);
  const findings = compareDiagnostics(check(await loadYaml(CANONICAL_DIR)).diagnostics, diagnostics);
  assert.deepEqual(findings, { missing: [], extra: [] });
});

test("lint reports the planted flaws and nothing else, each at the line of its term", async () => {
  const { diagnostics } = check(await load(dir));
  assert.equal(diagnostics.filter((d) => d.severity === "error").length, 0);
  const at = (code, identifier, file) => {
    const d = diagnostics.find((x) => x.code === code && x.file === file && new RegExp(`\\b${identifier}\\b`).test(texts[file].split("\n")[x.line - 1]));
    assert.ok(d, `${code} points at the line that declares or relates ${identifier} in ${file}`);
  };
  at("uses-deprecated", "Schedule", "voyages.cml");
  at("undefined-mention", "Capacity", "voyages.cml");
  at("unrelated-mention", "Unload", "billing.cml"); // the reference line itself
  at("deprecated-without-replacement", "Surcharge", "billing.cml");
  at("orphan-term", "DwellTime", "tracking.cml");
  assert.equal(diagnostics.filter((d) => d.severity === "warning").length, 5);
  assert.equal(diagnostics.filter((d) => d.code === "shared-name").length, 2);
  assert.equal(diagnostics.filter((d) => d.code === "proposed-term").length, 6);
  assert.equal(diagnostics.filter((d) => d.code.startsWith("cml-")).length, 0, "the adapter itself has nothing to report on the clean model");
});

test("model/ is exactly what generate.mjs writes from the canonical model", async () => {
  const { files } = generate(await loadCanonical());
  assert.deepEqual([...files.keys()].sort(), Object.keys(texts).sort());
  for (const [name, text] of files) assert.equal(texts[name], text, `${name} is up to date`);
});

test("names and identifiers", () => {
  assert.equal(identifierOf("Route Specification"), "RouteSpecification");
  assert.equal(nameOf("RouteSpecification"), "Route Specification");
  assert.equal(nameOf("TrackingID"), "Tracking ID");
  assert.equal(nameOf(identifierOf("Unloaded At Destination")), "Unloaded At Destination");
  // These two do not survive, which is why the model carries name=… for them.
  assert.equal(identifierOf("UN/LOCODE"), "UNLOCODE");
  assert.equal(nameOf(identifierOf("Estimated Time of Arrival")), "Estimated Time Of Arrival");
  assert.ok(KEYWORDS.has("Service") && KEYWORDS.has("Event") && KEYWORDS.has("state"));
});

test("strings: escapes, both quotes, several lines", () => {
  const { tokens, errors } = tokenize('"a \\"b\\" \\\\ c\n d" \'it\\\'s\'', "x.cml");
  assert.deepEqual(errors, []);
  assert.equal(tokens[0].value, 'a "b" \\ c\n d');
  assert.equal(tokens[1].value, "it's");
  assert.equal(tokens[1].line, 2);
});

test("the Context Map: every spelling of a relationship that the grammar allows", () => {
  const context = (n) => `BoundedContext ${n}`;
  const text = `ContextMap { contains A, B
    A [S]->[C] B
    B [D,C]<-[U,S] A
    A [U,OHS,PL]->[D,ACL] B : Named { implementationTechnology = "REST" exposedAggregates = X }
    A [SK]<->[SK] B
    [SK] A <-> [SK] B
    A Shared-Kernel B
    A <-> B
    A [P]<->[P] B
    A Partnership B
    B Customer-Supplier A
    A [OHS] Upstream-Downstream [CF] B
    // B conforms.
    B [CF]<-[U] A   // a remark on this line is not the description of the next
    A [P]<->[P] B
  }
  ${context("A")} ${context("B")}`;
  const { model, diagnostics } = build([parse(text, "domain.cml")]);
  assert.deepEqual(diagnostics.filter((d) => d.severity === "error" && d.code !== "cml-domain"), []);
  assert.deepEqual(
    model.contextRelationships.map((r) => `${r.upstream}>${r.downstream} ${r.pattern}`),
    ["a>b customer-supplier", "a>b customer-supplier", "a>b open-host-service", "a>b shared-kernel", "a>b shared-kernel", "a>b shared-kernel", "a>b shared-kernel", "a>b partnership", "a>b partnership", "a>b customer-supplier", "a>b open-host-service", "a>b conformist", "a>b partnership"],
  );
  assert.equal(model.contextRelationships.at(-2).description, "B conforms.");
  assert.equal(model.contextRelationships.at(-1).description, "");
  assert.equal(diagnostics.filter((d) => d.code === "cml-pattern" && d.severity === "warning").length, 2, "CML can combine patterns; Clarity keeps one and says so");
});

// ---- the format's own lint rules: each mistake CML invites is reported with its file and line ----

const cases = [
  // [what, file, from, to, expected code, text whose line the finding must point at (in the changed file)]
  ["a reserved word used as a name", "voyages.cml", "Entity Vessel", "Entity Service", "cml-keyword", "Entity Vessel"],
  ['"hint:" instead of "hint ="', "routing.cml", 'hint = "avoid=Segment|Hop|Stage"', 'hint: "avoid=Segment|Hop|Stage"', "cml-syntax", 'hint = "avoid=Segment|Hop|Stage"'],
  ["a reference without a name", "routing.cml", "- Voyage voyage required", "- Voyage required", "cml-syntax", "- Voyage voyage required"],
  ["a hint after the references", "routing.cml", '\t\t\thint = "avoid=Segment|Hop|Stage"\n\t\t\t- Voyage voyage required -- "is sailed on"', '\t\t\t- Voyage voyage required -- "is sailed on"\n\t\t\thint = "avoid=Segment|Hop|Stage"', "cml-syntax", "- Voyage voyage required"],
  ["an escape CML does not know", "routing.cml", "A Leg may span", "A Leg \\q may span", "cml-syntax", "A Leg may span"],
  ["a misspelt construct", "routing.cml", "ValueObject Leg {", "ValueObjet Leg {", "cml-syntax", null],
  ["an unknown hint key", "routing.cml", 'hint = "kind=policy, status=proposed"', 'hint = "kind=policy, state=proposed"', "cml-hint", 'hint = "kind=policy, status=proposed"'],
  ["a stray comma in a hint", "routing.cml", 'hint = "kind=policy, status=proposed"', 'hint = "kind=policy,, status=proposed"', "cml-hint", 'hint = "kind=policy, status=proposed"'],
  ["avoid words separated by commas", "routing.cml", "avoid=Segment|Hop|Stage", "avoid=Segment, Hop, Stage", "cml-hint", "avoid=Segment|Hop|Stage"],
  ["a kind that has its own construct", "routing.cml", 'hint = "kind=policy, status=proposed"', 'hint = "kind=entity, status=proposed"', "cml-hint", 'hint = "kind=policy, status=proposed"'],
  ["a kind on the wrong construct", "booking.cml", "ValueObject Customer {", "Entity Customer {", "cml-hint", null],
  ["replacedBy without status=deprecated", "voyages.cml", "status=deprecated, replacedBy=PortCall", "replacedBy=PortCall", "cml-hint", "replacedBy=PortCall"],
  ["replacedBy naming nothing", "voyages.cml", "replacedBy=PortCall", "replacedBy=PortVisit", "cml-unresolved", "replacedBy=PortCall"],
  ["a status that does not exist (left to the core)", "routing.cml", "status=proposed", "status=draft", "invalid-value", "ValueObject MinimumConnectionTime"],
  ["a relation type that does not exist (left to the core)", "routing.cml", 'size="min=1" hint="has"', 'size="min=1" hint="contains"', "invalid-value", "- List<Leg> legs"],
  ["required and nullable together", "routing.cml", "- Voyage voyage required", "- Voyage voyage required nullable", "cml-cardinality", "- Voyage voyage required"],
  ["notEmpty for one-or-more", "routing.cml", '- List<Leg> legs size="min=1"', "- List<Leg> legs notEmpty", "cml-cardinality", "- List<Leg> legs"],
  ["size on a single reference", "routing.cml", "- Voyage voyage required", '- Voyage voyage size="min=1"', "cml-cardinality", "- Voyage voyage required"],
  ["a type no context declares", "routing.cml", "- Voyage voyage required", "- Sailing voyage required", "cml-unresolved", "- Voyage voyage required"],
  ["a type two other contexts declare", "tracking.cml", '- Cargo cargo required -- "describes"', '- Customer customer required -- "describes"', "cml-ambiguous", '- Cargo cargo required -- "describes"'],
  ["context= naming no context", "billing.cml", "context=Booking", "context=Bookings", "cml-unresolved", "context=Booking"],
  ["extends @ across constructs", "routing.cml", "extends @Itinerary", "extends @Route", "cml-extends", "extends @Itinerary"],
  ["a missing import", "routing.cml", 'import "./locations.cml"\n', "", "cml-import", null],
  ["a missing import of the Subdomains", "routing.cml", 'import "./domain.cml"\n', "", "cml-import", null],
  ["an import of a file that is not there", "routing.cml", 'import "./locations.cml"', 'import "./places.cml"', "cml-import", 'import "./locations.cml"'],
  ["two Aggregates with one name", "billing.cml", "Aggregate BillingCustomers", "Aggregate Customers", "cml-duplicate", "Aggregate BillingCustomers"],
  ["two references with one name", "routing.cml", "- Location unloadsAt", "- Location loadsAt", "cml-duplicate", "- Location unloadsAt"],
  ["the same term twice (left to the core)", "routing.cml", "ValueObject Routed {", "ValueObject Unrouted {", "duplicate-term", "ValueObject Routed {"],
  ["a context that is not on the map", "domain.cml", "contains Booking, Routing, ", "contains Routing, ", "cml-map", "Booking [S]->[C] Routing"],
  ["a role that does not exist", "domain.cml", "Booking [S]->[C] Routing", "Booking [S]->[X] Routing", "cml-map", "Booking [S]->[C] Routing"],
  ["a relationship with no pattern", "domain.cml", "Booking [S]->[C] Routing", "Booking [U]->[D] Routing", "cml-pattern", "Booking [S]->[C] Routing"],
  ["a context the map does not know", "domain.cml", "Booking [S]->[C] Routing", "Bookings [S]->[C] Routing", "cml-unresolved", "Booking [S]->[C] Routing"],
  ["a Subdomain that does not exist", "routing.cml", "implements Routing", "implements Routeing", "cml-unresolved", "implements Routing"],
  ["an attribute, which is CML but not Clarity", "routing.cml", "- Voyage voyage required", "String name\n\t\t\t- Voyage voyage required", "cml-ignored", "- Voyage voyage required"],
];

for (const [what, file, from, to, code, anchor] of cases) {
  test(`lint: ${what} -> ${code}`, () => {
    const found = broken(file, from, to);
    const hit = found.find((d) => d.code === code && d.file === file && (anchor == null || d.line === lineOf(file, anchor)));
    assert.ok(hit, `expected ${code} in ${file}${anchor ? `:${lineOf(file, anchor)}` : ""}; got ${found.map((d) => `${d.code} ${d.file}:${d.line}`).join(", ") || "nothing"}`);
    assert.ok(hit.line > 0 && hit.message.length > 10);
  });
}

test("lint: an open brace or quote derails the file, and only the first few errors are shown", () => {
  const brace = broken("routing.cml", /(\t\t\t- Leg leg -- "joins two"\n)\t\t\}/, "$1");
  assert.ok(brace.filter((d) => d.code === "cml-syntax").length <= 4);
  const quote = broken("routing.cml", 'offered at all."', "offered at all.");
  const syntax = quote.filter((d) => d.code === "cml-syntax");
  assert.ok(syntax.length <= 4 && syntax.some((d) => /more syntax errors/.test(d.message)));
  assert.equal(syntax[0].line, lineOf("routing.cml", '"An **Itinerary** put forward'), "the first error points at the string that was left open");
});

// ---- the real tooling, when it is installed (node tools/install.mjs) -----------------------------

test("the official Context Mapper parser reads the files exactly as the adapter does", async (t) => {
  const { installed, runOfficial, crossCheck, linkedElsewhere } = await import("./official.mjs");
  if (!installed()) return t.skip("Context Mapper is not installed under .tools/ (node tools/install.mjs)");
  const official = runOfficial(dir);
  assert.deepEqual(official.issues.filter((i) => i.severity === "error"), []);
  assert.deepEqual(crossCheck(readFiles(dir), official), []);
  // The one relation CML itself cannot state: Billing's Customer pays on behalf of Booking's Customer.
  const { model } = check(await load(dir));
  assert.equal(linkedElsewhere(model, official).length, 1);
});
