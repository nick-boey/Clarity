import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { load } from "@clarity/authoring";
import type { Finding } from "@clarity/model";
import { CHECK_ADAPTERS, check, runChecks, surveyModules } from "../src/check.ts";
import type { ModuleSurvey } from "@clarity/architecture/module-map";

const MAP = `---
glossary-format: 3
checks: module-map
---

# Shipping

Moving cargo.

## Contexts

- [Routing](glossaries/routing/GLOSSARY.md) \`routing\` (core)
  - [Ports](glossaries/routing/ports/GLOSSARY.md) \`ports\`
- [Billing](glossaries/billing/GLOSSARY.md) \`billing\`

## Relationships

- **Billing -> Routing**: Itineraries.
`;
const glossary = (name: string, groups: Record<string, string[]>): string =>
  `# ${name}\n\nAbout it.\n\n## Language\n\n${Object.entries(groups)
    .map(([group, terms]) => `### ${group}\n\n${terms.map((t) => `**${t}**: A thing.\n`).join("\n")}`)
    .join("\n")}`;

const FILES = {
  "GLOSSARY-MAP.md": MAP,
  "glossaries/routing/GLOSSARY.md": glossary("Routing", {
    "Plans, legs and stops": ["Itinerary", "Route Plan", "Sea Leg", "Stop"],
    Changes: ["Port Call"],
  }),
  "glossaries/routing/ports/GLOSSARY.md": glossary("Ports", { Quays: ["Quay Slot"] }),
  "glossaries/billing/GLOSSARY.md": glossary("Billing", {
    Money: ["Freight Charge", "Credit Note", "Due Date", "Stop"],
  }),
};

async function survey(files: Record<string, string>): Promise<ModuleSurvey> {
  const dir = mkdtempSync(join(tmpdir(), "clarity-modules-"));
  for (const [path, text] of Object.entries({ ...FILES, ...files })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const translated = await load(dir);
  const { model } = check(translated);
  const { ran, findings } = await runChecks({
    model,
    dir,
    asked: translated.checks ?? [],
    scopes: translated.scopes ?? [],
    adapters: [...CHECK_ADAPTERS],
  });
  assert.deepEqual(ran, ["module-map"]);
  const surveyed = surveyModules({ model, dir, leftOut: [], options: {} });
  assert.equal(surveyed.findings.length, findings.length);
  return surveyed;
}
const codes = (findings: Finding[]): string[] => findings.filter((f) => f.severity !== "info").map((f) => f.code);
const termsOf = (s: ModuleSurvey, path: string): string[] =>
  s.modules!.find((m) => m.path === path)!.terms.map((t) => t.term);

test("a Module is read with its role, contexts and Groups, even where a Group's name has a comma", async () => {
  const s = await survey({
    "MODULE-MAP.md": `# Modules

## Booking

- [Plans](./src/plans/) for **Routing** (Changes, Plans, legs and stops), **Billing**: What to do: and when.
- [Storage](src/storage) \`adapter\` for **routing**
- [Host](src/host) \`host\`: Runs it.

\`\`\`
- [Example](src/none) for **Nobody**
\`\`\`
`,
    "src/plans/a.ts": "",
    "src/storage/a.ts": "",
    "src/host/a.ts": "",
  });
  assert.deepEqual(
    s.modules!.map(({ name, path, heading, role, builtFor, note }) => ({ name, path, heading, role, builtFor, note })),
    [
      {
        name: "Plans",
        path: "src/plans",
        heading: "Booking",
        role: "domain",
        builtFor: [
          { context: "routing", groups: ["Changes", "Plans, legs and stops"] },
          { context: "billing", groups: [] },
        ],
        note: "What to do: and when.",
      },
      {
        name: "Storage",
        path: "src/storage",
        heading: "Booking",
        role: "adapter",
        builtFor: [{ context: "routing", groups: [] }],
        note: "",
      },
      { name: "Host", path: "src/host", heading: "Booking", role: "host", builtFor: [], note: "Runs it." },
    ],
  );
});

test("a Module Map that names what is not there gives Errors, and claims nothing it did not say", async () => {
  const s = await survey({
    "MODULE-MAP.md": `- [A](src/a) \`service\` for **Nowhere**
- [B](src/b) for **Routing** (Nothing)
- [C](src/c) for **Routing**
- [C again](src/c/) for **Routing**
- [D](src/d) builds Routing
`,
    "src/a/a.ts": "",
    "src/c/a.ts": "",
    "src/d/a.ts": "",
  });
  assert.deepEqual(codes(s.findings), [
    "unknown-module-role",
    "unknown-module-context",
    "unknown-module-group",
    "duplicate-module",
    "module-syntax",
    "missing-module-path",
  ]);
  assert.equal(s.findings[0].line, 1);
});

test("with no Module Map the Check says so, and the Site has nothing to draw", async () => {
  const s = await survey({});
  assert.equal(s.modules, null);
  assert.deepEqual(codes(s.findings), ["module-map-missing"]);
});

test("declared types are counted for the terms they are named for", async () => {
  const s = await survey({
    "MODULE-MAP.md": "- [Plans](src/plans) for **Routing**\n- [Inner](src/plans/inner) for **Billing**\n",
    "src/plans/a.cs": `// class CreditNote
public interface IRoutePlanStore {}
public sealed record Itinerary(string RoutePlan);
class ItineraryPrinter {} class Stop {}
`,
    // An import is not a declaration, and neither is a test.
    "src/plans/b.ts":
      'import type { DueDate } from "x";\nimport type FreightCharge from "x";\nimport { a, type PaymentTerms, type CreditNote as C } from "x";\n',
    "src/plans/test/c.ts": "class PortCall {}",
    "src/plans/inner/d.ts": "export type CreditNotes = string[];",
  });
  // "Itinerary" is one word, so it counts as a whole name only; two contexts have a "Stop".
  assert.deepEqual(termsOf(s, "src/plans"), ["routing/route-plan", "routing/itinerary"]);
  const plans = s.modules![0].terms;
  assert.deepEqual(plans[0].types, [{ name: "IRoutePlanStore", file: "src/plans/a.cs", line: 2, whole: false }]);
  assert.equal(plans[1].types.length, 1);
  assert.deepEqual(termsOf(s, "src/plans/inner"), ["billing/credit-note"]);
  assert.equal(s.modules![1].terms[0].types[0].whole, false);
});

test("a Module that holds two contexts is reported, whether the map says so or only the code", async () => {
  const code = "class FreightCharge {} class CreditNote {} class DueDate {}";
  const s = await survey({
    "MODULE-MAP.md": `- [Both](src/both) for **Routing** (Changes), **Billing**
- [Quiet](src/quiet) for **Routing** (Plans, legs and stops)
- [Store](src/store) \`adapter\` for **Routing**
`,
    "src/both/a.ts": "",
    "src/quiet/a.ts": code,
    "src/store/a.ts": code,
  });
  assert.deepEqual(codes(s.findings), ["mixed-module", "unmapped-context"]);
  assert.equal(s.findings[1].file, "src/quiet/a.ts");
  assert.equal(s.findings[1].context, "billing");
});

test("a context and one nested in it are one place in the domain", async () => {
  const s = await survey({
    "MODULE-MAP.md": "- [Plans](src/plans) for **Routing**, **Ports**\n",
    "src/plans/a.ts": "",
  });
  assert.deepEqual(codes(s.findings), []);
});

test("a context decided in several Modules is split, unless each has its own Groups or another role", async () => {
  const files = { "src/a/a.ts": "class SeaLeg {}", "src/b/b.ts": "class SeaLeg {}" };
  const split = await survey({
    ...files,
    "MODULE-MAP.md": "- [A](src/a) for **Routing**\n- [B](src/b) for **Routing** (Changes)\n",
  });
  assert.deepEqual(codes(split.findings), ["split-context", "term-in-several-modules"]);
  assert.equal(split.findings.find((f) => f.code === "term-in-several-modules")?.term, "routing/sea-leg");
  const roles = await survey({
    ...files,
    "MODULE-MAP.md": "- [A](src/a) for **Routing**\n- [B](src/b) `adapter` for **Routing**\n",
  });
  assert.deepEqual(codes(roles.findings), []);
  const shared = await survey({
    "MODULE-MAP.md": "- [A](src/a) for **Routing** (Changes)\n- [B](src/b) for **Routing** (Changes)\n",
    "src/a/a.ts": "",
    "src/b/a.ts": "",
  });
  assert.deepEqual(codes(shared.findings), []);
  assert.ok(shared.findings.some((f) => f.code === "shared-group"));
});

test("a reference is held to the Context Map, for .NET projects and for packages", async () => {
  const s = await survey({
    "MODULE-MAP.md": `- [Routing](src/routing) for **Routing**
- [Billing](src/billing) for **Billing**
- [Host](src/host) \`host\` for **Routing**
`,
    "src/routing/R.csproj": `<Project>
  <!-- <ProjectReference Include="..\\host\\H.csproj" /> -->
  <ProjectReference PrivateAssets="all" Include="..\\billing\\B.csproj" />
</Project>`,
    "src/routing/package.json":
      '{\n  "name": "@x/routing",\n  "dependencies": { "@x/billing": "*", "left-pad": "1" }\n}',
    "src/billing/B.csproj": '<Project><ProjectReference Include="../routing/R.csproj" /></Project>',
    "src/billing/package.json": '{ "name": "@x/billing" }',
    "src/host/H.csproj": '<Project><ProjectReference Include="../billing/B.csproj" /></Project>',
    "src/other/O.csproj": "<Project />",
  });
  const found = s.findings.filter((f) => f.code === "undeclared-dependency");
  assert.equal(found.length, 1);
  assert.match(found[0].message, /"Routing" depends on "Billing".*it says the opposite.*2 references/);
  assert.equal(`${found[0].file}:${found[0].line}`, "src/routing/R.csproj:3");
  assert.match(
    s.findings.find((f) => f.code === "code-outside-modules")!.message,
    /1 project lies in no Module: src\/other/,
  );
});
