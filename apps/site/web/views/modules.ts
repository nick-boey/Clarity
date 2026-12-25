// The Module Matrix: every Module of the Module Map against every Bounded Context, so that a
// context spread over several Modules, or a Module that holds several contexts, shows at a glance.

import type { DeclaredTerm, SurveyedModule } from "@clarity/architecture/module-map";
import type { ErrorPayload, ModulesPayload } from "../../payload.ts";
import type { App } from "../app.ts";
import { moduleDocuments } from "./documents.ts";
import { fold } from "../changes.ts";
import { append, h } from "../dom.ts";
import type { Child } from "../dom.ts";
import { contextHref } from "../graphs.ts";
import { architectureTabs } from "./architecture.ts";
import { finding, pageHeading, plural, sourceRef, termLink } from "../ui.ts";

/** What /api/modules last answered with, for one load of the model. Reading the code can take a second or two. */
let kept: { version: number; survey: Promise<ModulesPayload>; ready?: ModulesPayload } | null = null;

/** Have the code read again the next time the Module Matrix is drawn. */
export function forgetModules(): void {
  kept = null;
}

async function fetchModules(): Promise<ModulesPayload> {
  const response = await fetch("/api/modules");
  const payload: ModulesPayload | ErrorPayload = await response.json();
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}

/** Fill a place from the survey of the code: at once where it has been read, and otherwise when it has. */
export function withModules(app: App, draw: (survey: ModulesPayload) => Child[]): HTMLDivElement {
  const place = h("div", {});
  if (kept?.version !== app.data.version) kept = { version: app.data.version, survey: fetchModules() };
  const reading = kept;
  if (reading.ready) return append(place, draw(reading.ready));
  place.append(h("p", { class: "loading", role: "status" }, "Reading the code…"));
  void app.wait(
    reading.survey.then(
      (survey) => {
        reading.ready = survey;
        place.replaceChildren();
        append(place, draw(survey));
      },
      (error: unknown) => {
        if (kept === reading) kept = null;
        place.replaceChildren(
          h(
            "p",
            { class: "alarm", role: "alert" },
            `The code could not be read. ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      },
    ),
  );
  return place;
}

export function modulesView(app: App): HTMLDivElement {
  return h(
    "div",
    { class: "view modules" },
    pageHeading(app, "Module Matrix"),
    architectureTabs(app, "modules"),
    withModules(app, (survey) => matrix(app, survey)),
  );
}

/** The Modules built for one context, or that hold types named for its terms, with what is wrong there. */
export function contextModules(app: App, id: string): HTMLElement {
  return withModules(app, ({ modules, findings }) => {
    if (!modules) return [h("h2", {}, "Modules"), ...noMap()];
    const problems = findings.filter((f) => f.context === id && f.severity !== "info");
    return [
      detail(app, modules, id, undefined, "Modules"),
      problems.length
        ? h(
            "div",
            { class: "findings" },
            problems.map((f) => finding(app, f)),
          )
        : null,
    ];
  });
}

const noMap = (): Child[] => [
  h(
    "p",
    { class: "lede" },
    "There is no Module Map yet. Write a file named MODULE-MAP.md beside GLOSSARY-MAP.md, with a line for each Module that says where its code lies and which Bounded Contexts it is built for:",
  ),
  h("pre", {}, "- [Routing](src/routing) `domain` for **Routing**: Finds a way for the cargo."),
];

function matrix(app: App, { modules, findings }: ModulesPayload): Child[] {
  if (!modules) return noMap();

  const { query } = app.route;
  const context = app.ix.contextsById.get(query.get("context") ?? "");
  const module = modules.find((m) => m.path === query.get("module"));
  const decidingOnly = query.get("role") === "domain";
  const columns = app.model.contexts.filter((c) => modules.some((m) => m.builtFor.some((b) => b.context === c.id)));
  if (context && !columns.includes(context)) columns.push(context);
  const rows = decidingOnly ? modules.filter((m) => m.role === "domain") : modules;
  const headings = [...new Set(rows.map((m) => m.heading))];
  const flagged = new Set(
    findings.filter((f) => f.code === "unmapped-context").map((f) => `${moduleAt(modules, f.file)?.path}|${f.context}`),
  );
  const problems = findings.filter((f) => f.severity !== "info");
  const notes = findings.filter((f) => f.severity === "info");

  const deciding = h("input", { type: "checkbox", checked: decidingOnly });
  deciding.addEventListener("change", () => {
    location.hash = app.withQuery({ role: deciding.checked ? "domain" : null });
  });
  const keep = { keepScroll: "1" };

  const cell = (m: SurveyedModule, id: string): HTMLTableCellElement => {
    const built = m.builtFor.find((b) => b.context === id);
    const terms = m.terms.filter((t) => t.context === id);
    const unmapped = flagged.has(`${m.path}|${id}`);
    const name = app.ix.contextsById.get(id)?.name;
    const said = `${m.name}, ${name}: ${built ? "built for it" + (built.groups.length ? ` (${built.groups.join(", ")})` : "") : "not built for it"}, ${plural(terms.length, "term")} named by its types`;
    const here = module === m && context?.id === id;
    return h(
      "td",
      { class: context?.id === id ? "selected-column" : null },
      built || terms.length
        ? h(
            "a",
            {
              class: [
                "cell",
                built ? "built" : unmapped ? "unmapped" : "stray",
                m.role === "domain" ? "decides" : null,
              ],
              href: app.withQuery(here ? { module: null } : { module: m.path, context: id }),
              title: said,
              "aria-label": said,
              "aria-current": here ? "true" : null,
              dataset: keep,
            },
            terms.length || "–",
          )
        : null,
    );
  };

  return [
    h(
      "p",
      { class: "lede" },
      `${plural(modules.length, "Module")} and ${plural(columns.length, "Bounded Context")}. A number counts the Terms that the Module's types are named for. Read down a column to see where a context lies, and along a row to see what a Module holds.`,
    ),
    h(
      "div",
      { class: "matrix-key" },
      h("span", {}, h("i", { class: "cell built decides" }), "Built for it, and decides"),
      h("span", {}, h("i", { class: "cell built" }), "Built for it, in another role"),
      h("span", {}, h("i", { class: "cell unmapped" }), "Not said to be built for it"),
      h("label", {}, deciding, "Only Modules that decide"),
    ),
    h(
      "div",
      { class: "matrix-frame", tabindex: "0", role: "region", "aria-label": "Modules by Bounded Context" },
      h(
        "table",
        { class: "matrix" },
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            h("th", { scope: "col" }, "Module"),
            columns.map((c) =>
              h(
                "th",
                { scope: "col", class: c === context ? "selected-column" : null },
                h(
                  "a",
                  {
                    href: app.withQuery({ context: c === context ? null : c.id, module: null }),
                    "aria-current": c === context ? "true" : null,
                    dataset: keep,
                  },
                  c.name,
                ),
              ),
            ),
            h(
              "th",
              { scope: "col", class: "elsewhere", title: "Terms of contexts that no Module is built for" },
              "Others",
            ),
          ),
        ),
        headings.map((heading) =>
          h(
            "tbody",
            {},
            heading
              ? h(
                  "tr",
                  { class: "matrix-heading" },
                  h("th", { scope: "rowgroup", colspan: columns.length + 2 }, heading),
                )
              : null,
            rows
              .filter((m) => m.heading === heading)
              .map((m) => {
                const others = m.terms.filter((t) => !columns.some((c) => c.id === t.context));
                return h(
                  "tr",
                  {},
                  h(
                    "th",
                    { scope: "row", title: [m.path, m.note].filter(Boolean).join("\n") },
                    m.name,
                    m.role === "domain" ? null : h("span", { class: "module-role" }, m.role),
                  ),
                  columns.map((c) => cell(m, c.id)),
                  h(
                    "td",
                    {
                      class: "elsewhere",
                      title: [...new Set(others.map((t) => app.ix.contextsById.get(t.context)?.name))].join(", "),
                    },
                    others.length || null,
                  ),
                );
              }),
          ),
        ),
      ),
    ),
    context ? detail(app, modules, context.id, module) : null,
    h(
      "section",
      {},
      h("h2", {}, "Findings ", h("span", { class: "tally" }, problems.length)),
      problems.length
        ? h(
            "div",
            { class: "findings" },
            problems.map((f) => finding(app, f)),
          )
        : h("p", { class: "empty" }, "The code is split as the Module Map says."),
      notes.length
        ? h(
            "details",
            { class: "fold" },
            h("summary", {}, plural(notes.length, "note")),
            h(
              "div",
              { class: "findings" },
              notes.map((f) => finding(app, f)),
            ),
          )
        : null,
    ),
  ];
}

/** The innermost Module a file lies in. */
function moduleAt(modules: SurveyedModule[], file = ""): SurveyedModule | undefined {
  return modules.filter((m) => file.startsWith(m.path + "/")).toSorted((a, b) => b.path.length - a.path.length)[0];
}

/** Which types are named for the terms of one context, in one Module or in each. */
function detail(
  app: App,
  modules: SurveyedModule[],
  id: string,
  only: SurveyedModule | undefined,
  title?: string,
): HTMLElement {
  const context = app.ix.contextsById.get(id)!;
  const holding = (only ? [only] : modules).flatMap((m) => {
    const terms = m.terms.filter((t) => t.context === id);
    const built = m.builtFor.find((b) => b.context === id);
    return terms.length || built ? [{ module: m, terms, built }] : [];
  });
  // First what decides, then what else is built for it, then what only names some of its terms.
  const rank = ({ module: m, built }: (typeof holding)[number]): number => (built ? (m.role === "domain" ? 0 : 1) : 2);
  holding.sort((a, b) => rank(a) - rank(b));
  const line = (t: DeclaredTerm): HTMLLIElement => {
    const term = app.ix.termsById.get(t.term);
    // The type named for the term and nothing more says the most, so it is the one shown.
    const type = t.types.find((x) => x.whole) ?? t.types[0];
    return h(
      "li",
      {},
      term ? termLink(app, term, { from: id }) : t.term,
      " in ",
      h("code", {}, type.name),
      sourceRef(app, { file: type.file, line: type.line }),
      t.types.length > 1 ? h("span", { class: "muted" }, ` and ${plural(t.types.length - 1, "other type")}`) : null,
    );
  };
  return h(
    "section",
    { class: "matrix-detail" },
    h("h2", {}, title ?? h("a", { href: contextHref(id) }, context.name), only ? ` in ${only.name}` : null),
    holding.length ? null : h("p", { class: "empty" }, "No Module is built for this context."),
    holding.map(({ module: m, terms, built }) => {
      const groups = built?.groups ?? [];
      const body = (): Child[] => [
        h(
          "p",
          { class: "hint" },
          m.note ? `${m.note} ` : null,
          groups.length ? `Built for ${groups.length > 1 ? "the Groups" : "the Group"} ${groups.join("; ")}.` : null,
        ),
        terms.length
          ? h("ul", {}, terms.toSorted((x, y) => x.term.localeCompare(y.term)).map(line))
          : h("p", { class: "empty" }, "None of its types is named for a term of this context."),
        moduleDocuments(app, m.path),
      ];
      if (only) return body();
      return fold(
        app,
        `${id}|${m.path}`,
        [
          h("span", {}, m.name),
          h(
            "span",
            { class: "row-meta" },
            `${m.role}, ${built ? "built for it" : "not built for it"}, ${plural(terms.length, "term")}`,
          ),
        ],
        body,
        "fold-row",
      );
    }),
  );
}
