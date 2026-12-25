// The Architecture Views: the Structure, Sequence and Deployment Diagrams of the Architecture
// Model. They stand beside the Module Matrix and share its Selection, so that a Bounded Context
// chosen in one is still chosen in the next: what it is built from, what happens and where it runs.

import type { Architecture, Diagram, DiagramItem, DiagramKind, DiagramLine, Element } from "@clarity/architecture";
import type { Module } from "@clarity/architecture/module-map";
import type { Context } from "@clarity/model";
import type { ArchitecturePayload, ErrorPayload } from "../../payload.ts";
import type { App } from "../app.ts";
import { drawBoxes, drawSequence } from "../architecture-drawing.ts";
import type { ItemLook } from "../architecture-drawing.ts";
import { append, h } from "../dom.ts";
import type { Child } from "../dom.ts";
import { contextHref } from "../graphs.ts";
import { finding, pageHeading, plural, segmented } from "../ui.ts";
import { ARCHITECTURE_PAGES, architectureHref } from "../view-switch.ts";
import type { ArchitecturePage } from "../view-switch.ts";
import { architectureDocuments } from "./documents.ts";
import { contextModules } from "./modules.ts";

const PAGES: Record<ArchitecturePage, { tab: string; title: string }> = {
  modules: { tab: "Modules", title: "Module Matrix" },
  structure: { tab: "Structure", title: "Structure" },
  sequence: { tab: "Sequence", title: "Sequence" },
  deployment: { tab: "Deployment", title: "Deployment" },
};
const DIAGRAM_KINDS: DiagramKind[] = ["structure", "sequence", "deployment"];
const UNLINKED =
  "No Element says which Module it is built from, so nothing here can be tied to a Bounded Context. Give an Element metadata with its module, as the path in the Module Map.";
const NONE: Record<DiagramKind, string> = {
  structure: "The Architecture Model has no Structure Diagram. In LikeC4, write a view.",
  sequence: "The Architecture Model has no Sequence Diagram. In LikeC4, write a dynamic view.",
  deployment: "The Architecture Model has no Deployment Diagram. In LikeC4, write a deployment view.",
};

/** The way from one page about the architecture to the next, with the Selection kept. */
export function architectureTabs(app: App, current: ArchitecturePage): HTMLElement {
  return h(
    "nav",
    { class: "architecture-tabs", "aria-label": "Architecture" },
    ARCHITECTURE_PAGES.map((page) =>
      h(
        "a",
        {
          href: page === current ? app.route.hash : architectureHref(app.route, app.ix, page),
          "aria-current": page === current ? "page" : null,
        },
        PAGES[page].tab,
      ),
    ),
  );
}

/** What /api/architecture last answered with, for one load of the model. */
let kept: { version: number; reading: Promise<ArchitecturePayload>; ready?: ArchitecturePayload } | null = null;
/** How large the reader last had the drawing, and where in it they were. */
let scale: number | null = null;
let left: { diagram: string; x: number; y: number } | null = null;

export function forgetArchitecture(): void {
  kept = null;
}

async function fetchArchitecture(): Promise<ArchitecturePayload> {
  const response = await fetch("/api/architecture");
  const payload: ArchitecturePayload | ErrorPayload = await response.json();
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}

/** The reading for the present load of the model. */
function reading(app: App): NonNullable<typeof kept> {
  if (kept?.version !== app.data.version) kept = { version: app.data.version, reading: fetchArchitecture() };
  return kept;
}

/** Fill a place from the Architecture Model: at once where it has been read, and otherwise when it has. */
function withArchitecture(app: App, draw: (payload: ArchitecturePayload) => Child[]): HTMLDivElement {
  const place = h("div", {});
  const now = reading(app);
  if (now.ready) return append(place, draw(now.ready));
  place.append(h("p", { class: "loading", role: "status" }, "Reading the Architecture Model…"));
  void app.wait(
    now.reading.then(
      (payload) => {
        now.ready = payload;
        place.replaceChildren();
        append(place, draw(payload));
      },
      (error: unknown) => {
        if (kept === now) kept = null;
        place.replaceChildren(
          h(
            "p",
            { class: "alarm", role: "alert" },
            `The Architecture Model could not be read. ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      },
    ),
  );
  return place;
}

export function architectureView(app: App, kind: DiagramKind): HTMLDivElement {
  return h(
    "div",
    { class: "view architecture" },
    pageHeading(app, PAGES[kind].title),
    architectureTabs(app, kind),
    withArchitecture(app, (payload) => contents(app, kind, payload)),
  );
}

/** What is built for one Bounded Context: its Modules, and the Diagrams that show them. */
export function contextArchitecture(app: App, id: string): HTMLElement {
  const context = app.ix.contextsById.get(id)!;
  return h(
    "div",
    { class: "architecture" },
    architectureDocuments(app, id),
    contextModules(app, id),
    withArchitecture(app, (payload) => contextDiagrams(app, context, payload)),
  );
}

function contextDiagrams(app: App, context: Context, payload: ArchitecturePayload): Child[] {
  const { architecture, modules, findings } = payload;
  const heading = h("h2", {}, "Diagrams");
  if (!architecture) return [heading, ...missing(app, findings)];
  const { contexts } = know(architecture, modules);
  const showing = architecture.diagrams.filter((d) =>
    d.items.some((i) => i.element && contexts.get(i.element)?.has(context.id)),
  );
  const kinds = DIAGRAM_KINDS.filter((kind) => showing.some((d) => d.kind === kind));
  const all = h("a", { href: `#/structure?${new URLSearchParams({ context: context.id })}` }, "See every Diagram");
  if (!kinds.length)
    return [
      heading,
      h(
        "p",
        { class: "empty" },
        architecture.elements.some((e) => e.modules.length)
          ? "No Diagram shows anything built for this context. "
          : UNLINKED + " ",
        all,
        ".",
      ),
    ];
  const kind = kinds.find((k) => k === app.route.query.get("diagrams")) ?? kinds[0];
  return [
    heading,
    h(
      "div",
      { class: "diagram-kinds" },
      segmented(
        app,
        "diagrams",
        kinds.map((k) => [k, `${PAGES[k].tab} ${showing.filter((d) => d.kind === k).length}`]),
        kind,
        "Diagrams",
      ),
      all,
    ),
    contents(app, kind, { ...payload, architecture: { ...architecture, diagrams: showing } }, context),
  ];
}

/** Where each Diagram is shown, by the id the team gave it. */
export async function diagramHrefs(app: App): Promise<Map<string, string>> {
  try {
    const { architecture } = await reading(app).reading;
    return new Map(architecture?.diagrams.map((d) => [d.id, `#/${d.kind}?${new URLSearchParams({ diagram: d.id })}`]));
  } catch {
    return new Map();
  }
}

/** What the views ask of the Architecture Model again and again, worked out once. */
interface Known {
  elements: Map<string, Element>;
  modules: Map<string, Module>;
  /** The ids of the Bounded Contexts an Element is for: through its own Modules, and those of what it holds. */
  contexts: Map<string, Set<string>>;
}

function know({ elements }: Architecture, modules: Module[]): Known {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const byPath = new Map(modules.map((m) => [m.path, m]));
  const contexts = new Map<string, Set<string>>(elements.map((e) => [e.id, new Set()]));
  for (const e of elements)
    for (const path of e.modules)
      for (const { context } of byPath.get(path)?.builtFor ?? [])
        for (let at: Element | undefined = e; at; at = at.parent ? byId.get(at.parent) : undefined)
          contexts.get(at.id)!.add(context);
  return { elements: byId, modules: byPath, contexts };
}

/** What a reader has chosen, as it shows in one Diagram. */
interface Focus {
  /** The items it is, each the innermost drawn. */
  on: Set<string>;
  /** What those are connected to. */
  near: Set<string>;
  /** Whatever holds one of either. */
  around: Set<string>;
  touches: (line: DiagramLine) => boolean;
}

function focusIn(diagram: Diagram, chosen: (item: DiagramItem) => boolean): Focus {
  const byId = new Map(diagram.items.map((i) => [i.id, i]));
  const holders = (id: string): string[] => {
    const found: string[] = [];
    for (let at = byId.get(id)?.parent; at; at = byId.get(at)?.parent) found.push(at);
    return found;
  };
  const all = diagram.items.filter(chosen);
  const holding = new Set(all.flatMap((i) => holders(i.id)));
  const on = new Set(all.filter((i) => !holding.has(i.id)).map((i) => i.id));
  const touches = (line: DiagramLine): boolean => on.has(line.from) || on.has(line.to);
  const near = new Set(
    diagram.lines
      .filter(touches)
      .flatMap((l) => [l.from, l.to])
      .filter((id) => !on.has(id)),
  );
  return { on, near, around: new Set([...on, ...near].flatMap(holders)), touches };
}

/** The Diagrams of one kind. On the page of a context, `within` is that context and only its own are handed over. */
function contents(
  app: App,
  kind: DiagramKind,
  { architecture, modules, findings }: ArchitecturePayload,
  within?: Context,
): Child[] {
  if (!architecture) return missing(app, findings);
  const known = know(architecture, modules);
  const { query } = app.route;
  const context = within ?? app.ix.contextsById.get(query.get("context") ?? "");
  const module = query.get("module");
  const element =
    known.elements.get(query.get("element") ?? "") ??
    (module ? architecture.elements.find((e) => e.modules.includes(module)) : undefined);
  const chosen = (item: DiagramItem): boolean => {
    if (element) return item.element === element.id;
    return Boolean(context && item.element && known.contexts.get(item.element)?.has(context.id));
  };
  const anyChosen = Boolean(element || context);

  const diagrams = architecture.diagrams.filter((d) => d.kind === kind && d.items.length);
  const showing = anyChosen ? diagrams.filter((d) => d.items.some(chosen)) : [];
  const asked = diagrams.find((d) => d.id === query.get("diagram"));
  // Without one asked for: the one with most that is built for the context itself, not only holding
  // something that is, and of those the smallest.
  const direct = (d: Diagram): number =>
    d.items.filter((i) => chosen(i) && known.elements.get(i.element ?? "")?.modules.length).length;
  const diagram =
    asked ??
    showing.toSorted((a, b) => direct(b) - direct(a) || a.items.length - b.items.length)[0] ??
    diagrams.find((d) => d.id === "index") ??
    diagrams[0];
  if (!diagram) return [h("p", { class: "empty" }, NONE[kind]), problems(app, findings)];

  const focus = focusIn(diagram, chosen);
  const only = query.get("only") === "1" && focus.on.size > 0;
  return [
    toolbar(app, {
      architecture,
      known,
      diagrams,
      showing,
      diagram,
      context,
      element,
      canNarrow: focus.on.size > 0,
      within,
    }),
    diagram.description ? h("p", { class: "hint diagram-says" }, diagram.description) : null,
    anyChosen && !focus.on.size ? elsewhere(architecture, showing, (element ?? context)!.name, chosen) : null,
    drawing(app, diagram, known, focus, { anyChosen: focus.on.size > 0, only, element }),
    element ? detail(app, architecture, known, element, within) : null,
    // What is wrong with the whole belongs on the page about the whole, unless a part may be missing here.
    problems(app, within ? findings.filter((f) => f.severity === "error") : findings),
  ];
}

function missing(app: App, findings: ArchitecturePayload["findings"]): Child[] {
  if (!findings.some((f) => f.code === "architecture-missing"))
    return [
      h(
        "div",
        { class: "findings" },
        findings.map((f) => finding(app, f)),
      ),
    ];
  return [
    h(
      "p",
      { class: "lede" },
      "There is no Architecture Model yet. Clarity reads one written in LikeC4, whose files end in .c4, and draws it here. Put a likec4.config.json beside GLOSSARY-MAP.md, install the package likec4, and say which Module each Element is built from:",
    ),
    h(
      "pre",
      {},
      ['routing = component "Routing" {', "  metadata {", '    module "src/routing"', "  }", "}"].join("\n"),
    ),
  ];
}

/** What is chosen is not in this Diagram, and where it is. */
function elsewhere(
  architecture: Architecture,
  showing: Diagram[],
  name: string,
  chosen: (item: DiagramItem) => boolean,
): HTMLElement {
  const others = architecture.diagrams.filter((d) => d.items.some(chosen));
  const linked = architecture.elements.some((e) => e.modules.length);
  return h(
    "p",
    { class: "hint", role: "status" },
    !linked
      ? UNLINKED
      : showing.length
        ? `${name} is not in this Diagram. It is in ${plural(showing.length, "other")} of the list above.`
        : others.length
          ? `${name} is in no Diagram on this page.`
          : `${name} is in no Diagram.`,
  );
}

function toolbar(
  app: App,
  {
    architecture,
    known,
    diagrams,
    showing,
    diagram,
    context,
    element,
    canNarrow,
    within,
  }: {
    architecture: Architecture;
    known: Known;
    diagrams: Diagram[];
    showing: Diagram[];
    diagram: Diagram;
    context: Context | undefined;
    element: Element | undefined;
    canNarrow: boolean;
    within: Context | undefined;
  },
): HTMLElement {
  const go = (changes: Record<string, string | null>): void => {
    location.hash = app.withQuery(changes);
  };
  const option = (d: Diagram): HTMLOptionElement => h("option", { value: d.id, selected: d === diagram }, d.title);
  const group = (label: string, list: Diagram[]): Child =>
    list.length ? h("optgroup", { label }, list.map(option)) : null;
  const which = h(
    "select",
    { "aria-label": "Diagram" },
    showing.length
      ? [
          group(`Shows ${(element ?? context)?.name}`, showing),
          group(
            "Others",
            diagrams.filter((d) => !showing.includes(d)),
          ),
        ]
      : diagrams.map(option),
  );
  which.addEventListener("change", () => go({ diagram: which.value }));

  const built = new Set(architecture.elements.flatMap((e) => [...known.contexts.get(e.id)!]));
  const contexts = app.model.contexts.filter((c) => built.has(c.id) || c === context);
  const about = h(
    "select",
    { "aria-label": "Bounded Context", disabled: !contexts.length },
    h("option", { value: "" }, "All"),
    contexts.map((c) => h("option", { value: c.id, selected: c === context }, c.name)),
  );
  about.addEventListener("change", () => go({ context: about.value || null, element: null, module: null }));

  const narrow = h("input", {
    type: "checkbox",
    checked: canNarrow && app.route.query.get("only") === "1",
    disabled: !canNarrow,
  });
  narrow.addEventListener("change", () => go({ only: narrow.checked ? "1" : null }));
  return h(
    "div",
    { class: "architecture-tools" },
    h("label", {}, "Diagram", which),
    within ? null : h("label", {}, "Bounded Context", about),
    h(
      "label",
      { title: "Leave out all but what is chosen and what it is connected to" },
      narrow,
      "Only its connections",
    ),
  );
}

function drawing(
  app: App,
  diagram: Diagram,
  known: Known,
  focus: Focus,
  { anyChosen, only, element }: { anyChosen: boolean; only: boolean; element: Element | undefined },
): HTMLElement {
  const stays = (id: string): boolean => focus.on.has(id) || focus.near.has(id) || focus.around.has(id);
  const shown: Diagram = only
    ? { ...diagram, items: diagram.items.filter((i) => stays(i.id)), lines: diagram.lines.filter(focus.touches) }
    : diagram;
  const contextNames = (item: DiagramItem): string[] =>
    [...(known.contexts.get(item.element ?? "") ?? [])].flatMap((id) => app.ix.contextsById.get(id)?.name ?? []);
  const look = (item: DiagramItem): ItemLook => {
    const names = contextNames(item);
    const selected = element !== undefined && item.element === element.id;
    return {
      href: item.element
        ? app.withQuery({ element: selected ? null : item.element, module: null, diagram: diagram.id })
        : null,
      tag: names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", "),
      classes: [focus.on.has(item.id) ? "on" : null, anyChosen && !stays(item.id) ? "dim" : null],
      selected,
    };
  };
  const lineClasses = (line: DiagramLine): (string | null)[] => [
    anyChosen ? (focus.touches(line) ? "on" : "dim") : null,
  ];

  const frame = h("div", {
    class: "architecture-frame",
    tabindex: "0",
    role: "region",
    "aria-label": `${diagram.title}, drawn`,
  });
  const share = h("output", {}, "");
  let svg: SVGSVGElement | null = null;
  const natural = (): number => svg?.viewBox.baseVal.width ?? 1;
  const fitting = (): number => Math.min(1, (frame.clientWidth - 24 || app.available()) / natural());
  const resize = (): void => {
    if (!svg) return;
    // As large as fits, but not so small that nobody can read it: past that, scroll.
    const to = scale ?? Math.max(0.6, fitting());
    svg.setAttribute("width", String(Math.round(natural() * to)));
    svg.setAttribute("height", String(Math.round(svg.viewBox.baseVal.height * to)));
    share.textContent = `${Math.round(to * 100)}%`;
  };
  const zoom = (to: (now: number) => number | null): void => {
    const next = to(scale ?? Math.max(0.6, fitting()));
    scale = next === null ? null : Math.min(2, Math.max(0.2, next));
    resize();
  };
  const button = (label: string, text: string, act: () => void): HTMLButtonElement =>
    h("button", { type: "button", "aria-label": label, title: label, onclick: act }, text);
  const figure = h(
    "figure",
    { class: "architecture-figure" },
    h(
      "div",
      { class: "zoom", role: "group", "aria-label": "Size of the drawing" },
      button("Smaller", "−", () => zoom((now) => now / 1.25)),
      share,
      button("Larger", "+", () => zoom((now) => now * 1.25)),
      button("Fit the whole Diagram", "Fit", () => zoom(fitting)),
    ),
    frame,
  );
  void app.wait(
    (async () => {
      try {
        svg =
          diagram.kind === "sequence"
            ? drawSequence(diagram, { look, lineClasses, only: only ? focus.touches : undefined })
            : await drawBoxes(shown, { look, lineClasses });
        frame.replaceChildren(svg);
        resize();
        // The frame has a width only once the page is shown.
        requestAnimationFrame(() => {
          resize();
          if (left?.diagram === diagram.id) return frame.scrollTo(left.x, left.y);
          // A drawing larger than the page opens at what was chosen.
          const at = frame.querySelector(".item.on")?.getBoundingClientRect();
          if (!at) return undefined;
          const from = frame.getBoundingClientRect();
          return frame.scrollTo(
            at.x + at.width / 2 - from.x - from.width / 2,
            at.y + at.height / 2 - from.y - from.height / 2,
          );
        });
        frame.addEventListener("scroll", () => {
          left = { diagram: diagram.id, x: frame.scrollLeft, y: frame.scrollTop };
        });
      } catch (error) {
        frame.replaceChildren(
          h(
            "p",
            { class: "diagram-error" },
            `This Diagram could not be drawn: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      }
    })(),
  );
  return figure;
}

/** A Module's place in the Module Matrix: its row, in the column of the first context it is built for. */
function moduleLink({ path, name, builtFor }: Module): HTMLAnchorElement {
  const query = new URLSearchParams({ module: path, ...(builtFor[0] ? { context: builtFor[0].context } : {}) });
  return h("a", { href: `#/modules?${query}` }, name);
}

/** Everything about one Element: its Modules, its contexts, its Connections and the Diagrams it is in. */
function detail(
  app: App,
  architecture: Architecture,
  known: Known,
  element: Element,
  inside: Context | undefined,
): HTMLElement {
  const link = (e: Element): HTMLAnchorElement =>
    h(
      "a",
      { href: app.withQuery({ element: e.id, module: null, diagram: null }), dataset: { keepScroll: "1" } },
      e.name,
    );
  const within = (id: string): boolean => id === element.id || id.startsWith(`${element.id}.`);
  const uses = architecture.connections.filter((c) => within(c.from) && !within(c.to));
  const usedBy = architecture.connections.filter((c) => within(c.to) && !within(c.from));
  const list = (title: string, connections: typeof uses, end: "from" | "to"): Child =>
    connections.length
      ? h(
          "details",
          { class: "fold", open: connections.length <= 8 },
          h("summary", {}, title, " ", h("span", { class: "tally" }, connections.length)),
          h(
            "ul",
            {},
            connections.map((c) => {
              const other = known.elements.get(c[end]);
              return h(
                "li",
                {},
                other ? link(other) : c[end],
                c.label ? h("span", { class: "muted" }, ` ${c.label}`) : null,
              );
            }),
          ),
        )
      : null;
  const holders: Element[] = [];
  for (let at = element.parent; at; at = known.elements.get(at)?.parent ?? null) {
    const holder = known.elements.get(at);
    if (holder) holders.unshift(holder);
  }
  const contexts = app.model.contexts.filter((c) => known.contexts.get(element.id)?.has(c.id));
  const row = (label: string, ...value: Child[]): Child => [h("dt", {}, label), h("dd", {}, ...value)];
  const listed = <T>(items: T[], draw: (item: T) => Child): Child =>
    items.map((item, i) => [i ? ", " : null, draw(item)]);
  return h(
    "section",
    { class: "element-detail" },
    h("h2", {}, element.name),
    element.description ? h("p", {}, element.description) : null,
    h(
      "dl",
      {},
      row("What it is", [element.level ?? element.kind, element.technology].filter(Boolean).join(", ")),
      holders.length ? row("Lies in", listed(holders, link)) : null,
      element.modules.length
        ? row(
            element.modules.length > 1 ? "Modules" : "Module",
            listed(element.modules, (path) => (known.modules.has(path) ? moduleLink(known.modules.get(path)!) : path)),
          )
        : null,
      contexts.length
        ? row(
            contexts.length > 1 ? "Bounded Contexts" : "Bounded Context",
            listed(contexts, (c) => h("a", { href: contextHref(c.id) }, c.name)),
          )
        : null,
      DIAGRAM_KINDS.map((page) => {
        const drawn = architecture.diagrams.filter(
          (d) => d.kind === page && d.items.some((i) => i.element === element.id),
        );
        return drawn.length
          ? row(
              `In ${PAGES[page].tab}`,
              listed(drawn, (d) =>
                h(
                  "a",
                  {
                    href: inside
                      ? app.withQuery({ diagrams: page, diagram: d.id, element: element.id })
                      : `#/${page}?${new URLSearchParams({ diagram: d.id, element: element.id })}`,
                    dataset: { keepScroll: "1" },
                  },
                  d.title,
                ),
              ),
            )
          : null;
      }),
    ),
    list("Uses", uses, "to"),
    list("Used by", usedBy, "from"),
  );
}

function problems(app: App, findings: ArchitecturePayload["findings"]): Child {
  const worst = findings.filter((f) => f.severity !== "info");
  const notes = findings.filter((f) => f.severity === "info");
  if (!findings.length) return null;
  const list = (some: typeof findings): HTMLElement =>
    h(
      "div",
      { class: "findings" },
      some.map((f) => finding(app, f)),
    );
  return h(
    "section",
    {},
    h("h2", {}, "Findings ", h("span", { class: "tally" }, worst.length)),
    worst.length ? list(worst) : null,
    notes.length ? h("details", { class: "fold" }, h("summary", {}, plural(notes.length, "note")), list(notes)) : null,
  );
}
