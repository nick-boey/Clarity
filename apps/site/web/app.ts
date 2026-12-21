import { installEditing, deferRefresh, modeControls } from "./editing.ts";
import { findingsPanel } from "./views/findings.ts";
// The local site. It draws only the Clarity Domain Model (docs/model.md) that /api/model hands over,
// so it is the same for every on-disk format. Routes live in the hash; a change on disk arrives
// as a server-sent event and the current view is redrawn in place. The History comes from
// /api/history after the model, and the views that show it are redrawn when it arrives.

import { index, verbs } from "@clarity/model";
import type { Finding, Index, Model, Source, Term } from "@clarity/model";
import type { ErrorPayload, HelloEvent, HistoryPayload, ModelPayload } from "../payload.ts";
import { fetchPayload, published } from "./data.ts";
import { diagram } from "./diagram.ts";
import type { DiagramOptions } from "./diagram.ts";
import { append, h } from "./dom.ts";
import type { Child } from "./dom.ts";
import { contextHref, termHref } from "./graphs.ts";
import type { Graph } from "./graphs.ts";
import { readPast } from "./past.ts";
import type { Past } from "./past.ts";
import { anchorId, finding, plural, RULES } from "./ui.ts";
import { mapHref, navigation } from "./view-switch.ts";
import { icon } from "./geographic/explore-icons.js";
import { contextView } from "./views/context.ts";
import { historyView } from "./views/history.ts";
import { exploreView } from "./geographic/explore.js";
import { isTyping } from "./geographic/explore-shortcuts.ts";
import { stepFrom } from "./order.ts";
import { installTermPreview } from "./geographic/term-preview.js";
import { mountTerrain } from "./geographic/terrain.js";
import { overview } from "./views/overview.ts";
import { reviewQueue, reviewView } from "./views/review.ts";
import { searchModel, searchView } from "./views/search.ts";
import { termView } from "./views/term.ts";
import { verbsView } from "./views/verbs.ts";

/** An address in the hash, taken apart: "#/term/booking/cargo?at=x" has the parts "term", "booking" and "cargo". */
export interface Route {
  path: string;
  parts: string[];
  query: URLSearchParams;
  hash: string;
}

/** What one context holds, counted for the sidebar and the Context Map page. */
export interface ContextStats {
  terms: number;
  proposed: number;
  deprecated: number;
  errors: number;
  warnings: number;
}

/** A line of a model file that the adapter located something on, and the id of the term it belongs to, if any. */
interface LocatedLine {
  line: number;
  owner: string | null;
}

/** Some lines of a model file. */
export interface Extent {
  file: string | undefined;
  from: number;
  to: number;
}

export interface FigureOptions extends DiagramOptions {
  /** The same graph as Mermaid text, for a button that copies it. */
  mermaid?: () => string;
}

export interface BesideOptions extends FigureOptions {
  /** The part of the row the figure's column takes. */
  share: number;
  /** The space between the columns of the row, in CSS pixels. */
  gap?: number;
}

/** Where the page should end up once a route is drawn. See `render`. */
type Scroll = "top" | "keep" | "at" | number;

/** A view that has been drawn, and what the browser tab is to be called. */
interface Drawn {
  view: Node | null;
  title: string;
}

/** What the views read. */
export interface App {
  /** What /api/model last answered with. */
  data: ModelPayload;
  model: Model;
  ix: Index;
  /** The findings about each term, by term id. */
  findingsByTerm: Map<string, Finding[]>;
  /** The findings that are about no term. */
  looseFindings: Finding[];
  /** By context id. */
  contextStats: Map<string, ContextStats>;
  /** The terms of each name that more than one context defines, by the name in lower case. */
  sharedNames: Map<string, Term[]>;
  /** By file. */
  sourceLines: Map<string, LocatedLine[]>;
  /** The History, as /api/history last answered. Null until it arrives, which is after the model. */
  past: Past | null;
  /** The address being shown. Until the first one is drawn it is the empty address. */
  route: Route;
  /** The source references the reader has unfolded, so a redraw keeps them open. */
  openSources: Set<string>;
  /** Remember both opened folds and explicit closures of initially open folds. */
  unfolded: Map<string, boolean>;
  pending: Promise<unknown>[];
  connected: boolean;
  wait<T>(promise: Promise<T>): Promise<T>;
  available(): number;
  contentWidth(): number;
  besideOrBelow(row: Element, graph: Graph, options: BesideOptions): HTMLElement;
  diagram(graph: Graph, options?: FigureOptions): HTMLElement;
  withQuery(changes: Record<string, string | null>): string;
  replaceQuery(changes: Record<string, string | null>): void;
  extentOf(term: Term): Extent;
}

/** The same from the moment the page opens: until a model has loaded there is nothing for a view to read. */
interface StartingApp extends Omit<App, "data" | "model" | "ix"> {
  data: ModelPayload | null;
  model: Model | null;
  ix: Index | null;
}

/** The element of index.html with this id. */
function byId<E extends HTMLElement>(id: string, type: new () => E): E {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`index.html has no ${type.name} with the id "${id}"`);
  return found;
}

const FIGURE_FRAME = 34; // a figure's padding and border, left and right
const main = byId("main", HTMLElement);
const side = byId("side", HTMLElement);
byId("skip", HTMLAnchorElement).addEventListener("click", (event) => {
  event.preventDefault();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
const menu = h(
  "button",
  {
    type: "button",
    class: "side-toggle atlas-tool",
    "aria-controls": "side",
    "aria-expanded": "false",
    "aria-label": "Show navigation",
  },
  icon("nav"),
);
const pageSwitch = navigation("page", menu);
const searchBox = pageSwitch.search;
const navigationBar = byId("navigation", HTMLElement);
navigationBar.append(...pageSwitch.controls);
const phone = matchMedia("(max-width: 760px)");
let lastScroll = 0;
function updatePhoneHeader() {
  if (!phone.matches) return;
  const y = Math.max(0, window.scrollY);
  // Ignore small changes in direction while the reader is scrolling.
  if (y > 64 && Math.abs(y - lastScroll) < 8) return;
  const collapse =
    y > 64 && y > lastScroll && !side.classList.contains("expanded") && !pageSwitch.title.matches(":focus");
  lastScroll = y;
  if (collapse === navigationBar.classList.contains("collapsed")) return;
  if (collapse) {
    // Leave the row's space in the document so the text under the reader's finger stays put.
    navigationBar.parentElement?.style.setProperty("--model-height", pageSwitch.brand.offsetHeight + "px");
  }
  navigationBar.classList.toggle("collapsed", collapse);
}
phone.addEventListener("change", () => {
  lastScroll = window.scrollY;
  navigationBar.classList.remove("collapsed");
});
function showPages(open: boolean) {
  if (open) navigationBar.classList.remove("collapsed");
  side.classList.toggle("expanded", open);
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? "Hide navigation" : "Show navigation");
}
menu.addEventListener("click", () => showPages(!side.classList.contains("expanded")));
side.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a") && side.classList.contains("expanded")) {
    showPages(false);
    main.focus({ preventScroll: true });
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && side.classList.contains("expanded")) {
    showPages(false);
    menu.focus();
  }
});
main.addEventListener("focusin", () => showPages(false));
main.addEventListener("pointerdown", () => showPages(false));
searchBox.addEventListener("input", () => showPages(false));
const modes = h("div", { class: "page-modes" });
pageSwitch.brand.insertBefore(modes, menu);

/** What the views read. Rebuilt by `adopt` each time the model is loaded. */
const app: StartingApp = {
  data: null,
  model: null,
  ix: null,
  findingsByTerm: new Map(),
  looseFindings: [],
  contextStats: new Map(),
  sharedNames: new Map(),
  sourceLines: new Map(),
  past: null,
  route: { path: "/", parts: [], query: new URLSearchParams(), hash: "#/" },
  openSources: new Set(),
  unfolded: new Map(),
  pending: [],
  connected: true,

  /** Have the view wait for this before it is shown, so the page does not shift as parts arrive. */
  wait<T>(promise: Promise<T>): Promise<T> {
    app.pending.push(promise);
    return promise;
  },

  /** The width a figure with a row to itself will get. */
  available(): number {
    return app.contentWidth() - FIGURE_FRAME;
  },

  /** The width of the column of text, as the stylesheet lays it out. */
  contentWidth(): number {
    const style = getComputedStyle(main);
    return Math.max(
      320,
      Math.min(main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), 1040),
    );
  },

  /**
   * A figure that sits beside text when its graph fits there, and beneath it when it does not.
   * `share` is the part of the row the figure's column takes; `row` gets the class "stacked" when it moves beneath.
   */
  besideOrBelow(row: Element, graph: Graph, { share, gap = 0, ...options }: BesideOptions): HTMLElement {
    const narrow = window.innerWidth <= 960; // the stylesheet stacks these rows anyway
    return app.diagram(graph, {
      ...options,
      beside: narrow ? undefined : (app.contentWidth() - gap) * share - FIGURE_FRAME,
      onPlaced: (where) => row.classList.toggle("stacked", where === "below"),
    });
  },

  /** A figure for a graph. `mermaid` adds a button that copies the same graph as Mermaid text. */
  diagram(graph: Graph, { mermaid, caption, ...options }: FigureOptions = {}): HTMLElement {
    const { element, ready } = diagram(graph, { available: app.available(), ...options, caption });
    void app.wait(ready);
    if (mermaid && navigator.clipboard) {
      const button = h(
        "button",
        {
          type: "button",
          class: "copy-mermaid",
          title: "Copy this diagram as Mermaid text, to paste into a document or pull request",
        },
        "Copy as Mermaid",
      );
      button.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(mermaid());
          button.textContent = "Copied";
        } catch {
          button.textContent = "Could not copy";
        }
        setTimeout(() => (button.textContent = "Copy as Mermaid"), 1500);
      });
      element.append(button);
    }
    return element;
  },

  /** Record a filter applied in place without making every keystroke a Back step. */
  replaceQuery(changes: Record<string, string | null>): void {
    const hash = app.withQuery(changes);
    history.replaceState(null, "", hash);
    app.route = parseRoute(hash);
  },

  /** The current address with some query values changed (null removes one). */
  withQuery(changes: Record<string, string | null>): string {
    const query = new URLSearchParams(app.route.query);
    for (const [name, value] of Object.entries(changes)) {
      if (value == null) query.delete(name);
      else query.set(name, value);
    }
    const text = query.toString();
    return `#${app.route.path}${text ? `?${text}` : ""}`;
  },

  /** The lines of a term on disk: from where it starts to just before the next thing the adapter located in that file. */
  extentOf(term: Term): Extent {
    const { source } = term;
    if (!source?.line) return { file: source?.file, from: 1, to: 40 };
    const { file, line } = source;
    const next = (app.sourceLines.get(file) ?? []).find((entry) => entry.line > line && entry.owner !== term.id);
    return { file, from: line, to: Math.min(next ? next.line - 1 : line + 60, line + 80) };
  },
};

/** Whether a model has loaded, which is when there is something for a view to read. */
const isLoaded = (a: StartingApp): a is App => a.data !== null && a.model !== null && a.ix !== null;

function adopt(data: ModelPayload): void {
  app.data = data;
  app.model = data.model;
  if (!data.model) return;
  const { model } = data;
  app.ix = index(model);

  app.findingsByTerm = new Map();
  app.looseFindings = [];
  for (const d of data.diagnostics) {
    if (d.term && app.ix.termsById.has(d.term))
      app.findingsByTerm.set(d.term, [...(app.findingsByTerm.get(d.term) ?? []), d]);
    else app.looseFindings.push(d);
  }

  app.contextStats = new Map(
    [...model.contexts, ...model.externalSystems].map((c) => [
      c.id,
      { terms: 0, proposed: 0, deprecated: 0, errors: 0, warnings: 0 },
    ]),
  );
  for (const term of model.terms) {
    const stats = app.contextStats.get(term.context);
    if (!stats) continue;
    stats.terms += 1;
    if (term.status === "proposed") stats.proposed += 1;
    if (term.status === "deprecated") stats.deprecated += 1;
    for (const d of app.findingsByTerm.get(term.id) ?? []) {
      if (d.severity === "error") stats.errors += 1;
      if (d.severity === "warning") stats.warnings += 1;
    }
  }

  const byName = new Map<string, Term[]>();
  for (const term of model.terms)
    byName.set(term.name.toLowerCase(), [...(byName.get(term.name.toLowerCase()) ?? []), term]);
  app.sharedNames = new Map([...byName].filter(([, terms]) => new Set(terms.map((t) => t.context)).size > 1));

  // Every line the adapter located something on, per file, so a term's extent on disk can be worked out.
  app.sourceLines = new Map();
  const locate = (source: Source | undefined, owner: string | null): void => {
    if (!source?.file || !source.line) return;
    if (!app.sourceLines.has(source.file)) app.sourceLines.set(source.file, []);
    app.sourceLines.get(source.file)?.push({ line: source.line, owner });
  };
  for (const term of model.terms) {
    locate(term.source, term.id);
    for (const relation of term.relations) locate(relation.source, term.id);
  }
  for (const item of [...model.contexts, ...model.externalSystems, ...model.contextRelationships])
    locate(item.source, null);
  for (const lines of app.sourceLines.values()) lines.sort((a, b) => a.line - b.line);
}

// ---------------------------------------------------------------------------------------------
// Routing

function parseRoute(hash = location.hash): Route {
  const [rawPath, rawQuery = ""] = (hash.replace(/^#/, "") || "/").split("?");
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const parts = path
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
  return { path, parts, query: new URLSearchParams(rawQuery), hash: hash || "#/" };
}

function notFound(loaded: App, title: string, text: string): HTMLDivElement {
  return h(
    "div",
    { class: "view" },
    h("p", { class: "eyebrow" }, h("a", { href: "#/" }, loaded.model.name)),
    h("h1", {}, title),
    h("p", { class: "lede" }, text),
    h("p", {}, h("a", { href: "#/" }, "Back to the Model Map")),
  );
}

function viewFor(loaded: App, route: Route, fromPage: boolean): Drawn {
  const [kind, ...rest] = route.parts;
  if (!kind || kind === "explore") return { view: exploreView(loaded, fromPage), title: "" };
  if (kind === "overview") return { view: overview(loaded), title: "Context Map" };
  if (kind === "context") {
    // An External System that has Terms has a page as a context has.
    const home = loaded.ix.homesById.get(rest[0] ?? "");
    const context = home && (loaded.ix.contextsById.has(home.id) || home.groups.length) ? home : undefined;
    return context
      ? { view: contextView(loaded, context.id), title: context.name }
      : {
          view: notFound(
            loaded,
            "No such context",
            `The model has no context “${rest[0] ?? ""}”. It may have been renamed or removed.`,
          ),
          title: "Not found",
        };
  }
  if (kind === "term") {
    const id = rest.join("/");
    const term = loaded.ix.termsById.get(id);
    if (term) return { view: termView(loaded, id), title: term.name };
    const words = (rest.at(-1) ?? "").replace(/-/g, " ");
    return {
      view: h(
        "div",
        {},
        notFound(
          loaded,
          "No such term",
          `The model has no term “${id}”. It may have been renamed, moved to another context or removed.`,
        ),
        words ? h("p", {}, h("a", { href: `#/search?q=${encodeURIComponent(words)}` }, `Search for “${words}”`)) : null,
      ),
      title: "Not found",
    };
  }
  if (kind === "review") return { view: reviewView(loaded), title: "Review" };
  if (kind === "verbs") return { view: verbsView(loaded), title: "Verbs" };
  if (kind === "findings") return { view: findingsPanel(loaded), title: "Findings" };
  if (kind === "history") return { view: historyView(loaded), title: "History" };
  if (kind === "search") return { view: searchView(loaded), title: "Search" };
  return { view: notFound(loaded, "Nothing here", "This address does not match any view."), title: "Not found" };
}

/** Problems that mean the page may be showing less than is on disk: a load that threw, or files the adapter could not read. */
function alarms(): HTMLElement[] {
  const { data } = app;
  const out: HTMLElement[] = [];
  if (!data) return out;
  if (data.error) {
    out.push(
      h(
        "div",
        { class: "alarm", role: "alert", id: "load-error" },
        h("h2", {}, "The model could not be loaded"),
        h("pre", { class: "alarm-message" }, data.error.message),
        h(
          "p",
          {},
          data.model
            ? `Showing the last version that loaded, from ${clock(data.loadedAt)}. This page will update as soon as the files load again.`
            : "Nothing has loaded yet. This page will update as soon as the files load.",
        ),
        data.error.stack && data.error.stack !== data.error.message
          ? h("details", {}, h("summary", {}, "Details"), h("pre", {}, data.error.stack))
          : null,
      ),
    );
  }
  const unreadable = data.diagnostics.filter(
    (d) => d.severity === "error" && (d.code === "syntax" || !(d.code in RULES)),
  );
  if (unreadable.length && isLoaded(app)) {
    out.push(
      h(
        "div",
        { class: "alarm", role: "alert", id: "read-error" },
        h(
          "h2",
          {},
          unreadable.length === 1
            ? "A file could not be read as written"
            : `${unreadable.length} problems reading the files`,
        ),
        h("p", {}, "Until this is fixed, terms may be missing from every view."),
        h(
          "div",
          { class: "findings" },
          unreadable.map((d) => finding(app, d)),
        ),
      ),
    );
  }
  return out;
}

let renderToken = 0;
/** Where a drawing that has not finished yet is to end up. A redraw that overtakes it ends up there too. */
let owed: Scroll | null = null;

/**
 * Draw the current route. `scroll` says where the page should end up: "top" for a fresh page,
 * "keep" when the same page is redrawn (a hot reload, a toggle), a number to restore a position.
 */
async function render({ scroll = "top" }: { scroll?: Scroll } = {}): Promise<void> {
  const token = ++renderToken;
  if (scroll === "keep" && owed !== null) scroll = owed;
  owed = scroll;
  const route = parseRoute();
  // A live edit can arrive after the reader has followed the original proposal to another term.
  const selection = main.querySelector<HTMLElement>(".explore")?.dataset.selection;
  if (scroll === "keep" && selection && app.route.hash === route.hash) {
    const current = new URLSearchParams(selection);
    if (current.get("term") !== route.query.get("term")) {
      route.query.delete("why");
      route.query.delete("decision");
    }
    for (const key of ["context", "group", "term", "panel", "category"]) route.query.delete(key);
    for (const [key, value] of current) route.query.set(key, value);
  }
  // A fresh switch must honour the page's selection even if this map address has saved camera state.
  const fromPage = scroll === "top" && app.route.parts.length > 0 && app.route.parts[0] !== "explore";
  app.route = route;
  app.pending = [];

  if (!isLoaded(app)) {
    owed = null;
    main.replaceChildren(...alarms(), h("p", { class: "loading" }, app.data?.error ? "" : "Loading the model…"));
    chrome();
    return;
  }

  const pastAtStart = app.past;
  let result: Drawn;
  try {
    result = viewFor(app, route, fromPage);
  } catch (error) {
    console.error(error);
    result = {
      view: h(
        "div",
        { class: "alarm", role: "alert" },
        h("h2", {}, "This view could not be drawn"),
        h("pre", {}, String((error instanceof Error ? error.stack : null) ?? error)),
      ),
      title: "Error",
    };
  }
  const waiting = [...app.pending];
  await Promise.race([Promise.allSettled(waiting), new Promise((done) => setTimeout(done, 2500))]);
  if (token !== renderToken) return;
  // A save or the History may have started a redraw before the next field received focus.
  if (scroll === "keep" && main.querySelector(".inline-field:focus") && deferRefresh()) return;
  owed = null;

  const y = window.scrollY;
  const pageControl =
    scroll === "keep" && document.activeElement?.closest(".section-bar")
      ? document.activeElement.getAttribute("role") === "tab"
        ? '[role="tab"][aria-selected="true"]'
        : ".segmented .on"
      : null;
  if (scroll === "top") showPages(false);
  dismissPreview();
  main.replaceChildren(...alarms(), result.view ?? "");
  // History can arrive while the view is waiting to be mounted.
  if (app.past !== pastAtStart) main.querySelector(".explore, .verbs")?.dispatchEvent(new Event("pastready"));
  // The map is the model itself, so its page is named for the model alone.
  document.title = [result.title, app.model.name, "Clarity"].filter(Boolean).join(" · ");
  chrome();

  const at = route.query.get("at");
  const target = at ? document.getElementById(at) : null;
  if (scroll === "keep") {
    window.scrollTo(0, y);
    if (pageControl) main.querySelector<HTMLElement>(".section-bar " + pageControl)?.focus({ preventScroll: true });
  } else if (typeof scroll === "number") window.scrollTo(0, scroll);
  else if (target) {
    target.scrollIntoView({ block: "start" });
    if (document.activeElement !== searchBox) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  } else window.scrollTo(0, scroll === "at" ? y : 0);
}

// Where each page was scrolled to, so Back returns to the same place.
const positions = new Map<string, number>();
let pendingScroll: "top" | "at" | null = null;
let scrollTimer: number | undefined;
window.addEventListener(
  "scroll",
  () => {
    updatePhoneHeader();
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => positions.set(location.hash || "#/", window.scrollY), 80);
  },
  { passive: true },
);

document.addEventListener("click", (event) => {
  const link =
    event.target instanceof Element ? event.target.closest<HTMLAnchorElement | SVGAElement>("a[href^='#']") : null;
  if (
    !link ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  // Update the page controls together so a quick second switch reads the new address.
  if (link instanceof HTMLAnchorElement && link.closest(".section-bar")) {
    event.preventDefault();
    go(link.hash, { scroll: "keep" });
    return;
  }
  positions.set(location.hash || "#/", window.scrollY);
  pendingScroll = link.dataset.keepScroll ? "at" : "top";
  if (link.getAttribute("href") === (location.hash || "#/")) {
    // The same address again: the browser fires nothing, so honour a jump link ourselves.
    const at = app.route.query.get("at");
    if (at) document.getElementById(at)?.scrollIntoView({ block: "start" });
    pendingScroll = null;
  }
});

window.addEventListener("hashchange", () => {
  // A commit changes the History without changing a file, so nothing announces it. Ask on the way in.
  if (parseRoute().parts[0] === "history") void refreshHistory();
  const mode = pendingScroll;
  pendingScroll = null;
  if (mode === "top") return render({ scroll: "top" });
  if (mode === "at") return render({ scroll: parseRoute().query.get("at") ? "at" : "keep" });
  // Back, Forward or a typed address: return to where that page was left.
  return render({ scroll: positions.get(location.hash || "#/") ?? "top" });
});

/** Go to an address without a click (search as you type, Enter on a result). */
function go(hash: string, { replace = false, scroll = "top" }: { replace?: boolean; scroll?: Scroll } = {}): void {
  if (hash === (location.hash || "#/")) return;
  positions.set(location.hash || "#/", window.scrollY);
  if (replace) history.replaceState(null, "", hash);
  else history.pushState(null, "", hash);
  void render({ scroll });
}

// ---------------------------------------------------------------------------------------------
// Header and sidebar

const clock = (iso: string | null): string => (iso ? new Date(iso).toLocaleTimeString([], { hour12: false }) : "");

function chrome(): void {
  const { data, model, ix, route } = app;
  pageSwitch.title.textContent = model?.name ?? "Clarity";
  byId("format", HTMLElement).textContent = data?.format ?? "";

  const errors = data?.diagnostics.filter((d) => d.severity === "error").length ?? 0;
  const warnings = data?.diagnostics.filter((d) => d.severity === "warning").length ?? 0;
  byId("counts", HTMLElement).replaceChildren(
    h("span", { class: ["count", errors ? "error" : "zero"] }, plural(errors, "error")),
    h("span", { class: ["count", warnings ? "warning" : "zero"] }, plural(warnings, "warning")),
  );
  reloadNote();

  if (!model || !ix || !isLoaded(app)) return side.replaceChildren();
  modes.replaceChildren(modeControls(app));
  pageSwitch.link.href = mapHref(route, ix);
  const [kind, ...rest] = route.parts;
  const activeContext =
    kind === "context" ? rest[0] : kind === "term" ? ix.termsById.get(rest.join("/"))?.context : null;
  const queue = Object.values(reviewQueue(app)).reduce((n, items) => n + items.length, 0);
  const item = (
    href: string,
    label: string,
    { active, extra, cls }: { active?: boolean; extra?: Child; cls?: string | null } = {},
  ): HTMLAnchorElement =>
    h(
      "a",
      { class: ["side-item", cls, active ? "active" : null], href, "aria-current": active ? "page" : null },
      h("span", { class: "side-label" }, label),
      extra,
    );

  side.replaceChildren();
  append(side, [
    item("#/overview", "Context Map", { active: kind === "overview" }),
    item("#/review", "Review", {
      active: kind === "review",
      extra: queue
        ? h(
            "span",
            {
              class: ["side-n", errors ? "error" : "warning"],
              title: plural(queue, "item") + " for review",
            },
            queue,
          )
        : null,
    }),
    item("#/verbs", "Verbs", {
      active: kind === "verbs",
      extra: h("span", { class: "side-meta" }, h("span", { class: "side-count" }, verbs(model).length)),
    }),
    item("#/history", "History", {
      active: kind === "history",
      extra: app.past?.history
        ? h(
            "span",
            { class: "side-meta", title: plural(app.past.history.revisions.length, "Revision") },
            h("span", { class: "side-count" }, app.past.history.revisions.length),
          )
        : null,
    }),
    item("#/findings", "Findings", {
      active: kind === "findings",
      extra: h("span", { class: "side-count" }, data?.diagnostics.length),
    }),
    h("p", { class: "side-heading" }, "Bounded Contexts"),
    model.contexts.map((c) => {
      const stats = app.contextStats.get(c.id)!;
      const active = c.id === activeContext;
      const flags = [
        stats.errors ? h("span", { class: "dot error", title: plural(stats.errors, "error") }) : null,
        !stats.errors && stats.warnings
          ? h("span", { class: "dot warning", title: plural(stats.warnings, "warning") })
          : null,
      ];
      return [
        item(contextHref(c.id), c.name, {
          active: active && kind === "context",
          cls: active ? "open" : null,
          extra: h("span", { class: "side-meta" }, flags, h("span", { class: "side-count" }, stats.terms)),
        }),
        active
          ? h(
              "div",
              { class: "side-groups" },
              c.groups
                .filter((g) => model.terms.some((t) => t.context === c.id && t.group === g))
                .map((g) => {
                  const view = kind === "context" ? route.query.get("view") : null;
                  const query = new URLSearchParams({ ...(view ? { view } : {}), at: anchorId(g) });
                  return h(
                    "a",
                    {
                      class: "side-group",
                      href: `${contextHref(c.id)}?${query}`,
                      dataset: kind === "context" ? { keepScroll: "1" } : {},
                    },
                    g,
                  );
                }),
            )
          : null,
      ];
    }),
    model.externalSystems.length
      ? [
          h("p", { class: "side-heading" }, "External systems"),
          model.externalSystems.map((x) =>
            x.groups.length
              ? item(contextHref(x.id), x.name, {
                  active: x.id === activeContext && kind === "context",
                  extra: h(
                    "span",
                    { class: "side-meta" },
                    h("span", { class: "side-count" }, app.contextStats.get(x.id)?.terms ?? 0),
                  ),
                })
              : h("span", { class: "side-item static", title: x.summary }, h("span", { class: "side-label" }, x.name)),
          ),
        ]
      : null,
  ]);

  // A new address can arrive while the search box still has focus. Preserve the caret while typing.
  const searchText = kind === "search" ? (route.query.get("q") ?? "") : "";
  if (searchBox.value !== searchText) searchBox.value = searchText;
}

function reloadNote({ flash = false }: { flash?: boolean } = {}): void {
  if (published) return;
  const note = byId("reload", HTMLElement);
  const { data } = app;
  if (!data) return;
  note.className = "reload";
  if (!app.connected) {
    note.textContent = "server not reachable, retrying";
    note.classList.add("lost");
  } else if (data.error) {
    note.textContent = `load failed ${clock(data.error.at)}`;
    note.classList.add("failed");
  } else {
    note.textContent = `${data.version > 1 ? "reloaded" : "loaded"} ${clock(data.loadedAt)} (${Math.round(data.loadMs ?? 0)} ms)`;
  }
  note.title = `${data.modelDir}\n${data.format}`;
  if (flash) {
    note.getBoundingClientRect(); // lays the note out again, which restarts the animation
    note.classList.add("flash");
  }
}

// ---------------------------------------------------------------------------------------------
// Search box

let beforeSearch: string | null = null;

searchBox.addEventListener("input", () => {
  const q = searchBox.value;
  const searching = app.route.parts[0] === "search";
  if (!q.trim()) {
    if (searching)
      go(beforeSearch ?? "#/overview", { replace: true, scroll: positions.get(beforeSearch ?? "#/overview") ?? "top" });
    return;
  }
  if (!searching) beforeSearch = location.hash || "#/";
  go(`#/search?q=${encodeURIComponent(q)}`, { replace: searching });
});

searchBox.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && app.model && searchBox.value.trim()) {
    const [first] = searchModel(app.model, searchBox.value);
    if (first) {
      event.preventDefault();
      searchBox.blur();
      go(termHref(first.term.id));
    }
  } else if (event.key === "Escape") {
    searchBox.value = "";
    searchBox.blur();
    if (app.route.parts[0] === "search")
      go(beforeSearch ?? "#/overview", { replace: true, scroll: positions.get(beforeSearch ?? "#/overview") ?? "top" });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || document.querySelector("dialog[open]")) return;
  const explore = main.querySelector(".explore");
  if (explore) {
    if (event.key === "Escape") {
      if (!event.repeat) explore.dispatchEvent(new Event("deselect"));
    } else explore.dispatchEvent(new CustomEvent("mapshortcut", { detail: event }));
    if (event.defaultPrevented) return;
  } else if (
    event.key.toLowerCase() === "p" &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey &&
    !isTyping(event.target) &&
    pageSwitch.link.hasAttribute("href")
  ) {
    event.preventDefault();
    if (!event.repeat) pageSwitch.link.click();
    return;
  }
  if (
    !explore &&
    (event.key === "ArrowLeft" || event.key === "ArrowRight") &&
    !event.shiftKey &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !isTyping(event.target) &&
    isLoaded(app) &&
    app.route.parts[0] === "term"
  ) {
    const term = app.ix.termsById.get(app.route.parts.slice(1).join("/"));
    const next = term && stepFrom(app, term, event.key === "ArrowLeft" ? -1 : 1, "narrative");
    event.preventDefault();
    if (next && !event.repeat) go(termHref(next.id));
    return;
  }
  // J and K step through the terms in the chosen Order, on a page that shows one term.
  const by = { j: "next", k: "prev" }[event.key.toLowerCase()];
  if (by && !explore && !event.metaKey && !event.ctrlKey && !event.altKey && !isTyping(event.target)) {
    const link = main.querySelector<HTMLAnchorElement>(`.order-steps a[rel="${by}"]`);
    if (link) {
      event.preventDefault();
      if (!event.repeat) link.click();
      return;
    }
  }
  if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
  if (isTyping(event.target)) return;
  event.preventDefault();
  if (explore) explore.dispatchEvent(new Event("findterm"));
  else {
    searchBox.focus();
    searchBox.select();
  }
});

// ---------------------------------------------------------------------------------------------
// Loading and hot reload

async function refresh({ hot = false }: { hot?: boolean } = {}): Promise<void> {
  if (hot && deferRefresh()) return;
  let data: ModelPayload;
  try {
    const response = await fetchPayload("model");
    data = await response.json();
  } catch {
    app.connected = false;
    if (!app.data) {
      main.replaceChildren(
        h("p", { class: "alarm", role: "alert" }, "The model could not be loaded. Reload to try again."),
      );
    }
    reloadNote();
    return;
  }
  app.connected = true;
  if (hot && app.data && data.version === app.data.version) return reloadNote();
  if (hot && deferRefresh()) return;
  adopt(data);
  // The Working Copy changed, so what is not yet committed may have too.
  void refreshHistory();
  await render({ scroll: hot ? "keep" : (positions.get(location.hash || "#/") ?? "top") });
  if (hot) reloadNote({ flash: true });
}

/** What /api/history last answered with, as it was sent, to tell whether anything has changed. */
let historyText: string | null = null;
let historyAsked = 0;

/**
 * Fetch the History in the background and redraw what shows it. Nothing waits for this: a page is
 * drawn without the History and filled in when it arrives. When it cannot be fetched, the History
 * page says so and every other page stays as it was.
 */
async function refreshHistory(): Promise<void> {
  const asked = ++historyAsked;
  let text: string;
  let payload: HistoryPayload;
  try {
    const response = await fetchPayload("history");
    text = await response.text();
    const body: HistoryPayload | ErrorPayload = JSON.parse(text);
    payload = "history" in body ? body : { history: null, uncommitted: null, error: body.error };
  } catch {
    if (app.past) return; // keep what was read last
    text = "";
    payload = { history: null, uncommitted: null, error: "The History could not be fetched from the server." };
  }
  if (asked !== historyAsked) return; // a later asking is on its way
  if (app.past && text === historyText) return;
  historyText = text;
  app.past = readPast(payload);
  if (deferRefresh()) return;
  main.querySelector(".explore, .verbs")?.dispatchEvent(new Event("pastready"));
  if (isLoaded(app) && ["context", "term", "history"].includes(app.route.parts[0])) {
    const at = app.route.query.get("at");
    await render({ scroll: at && !document.getElementById(at) ? "top" : "keep" });
  } else chrome();
}

/** The version of the model the server holds, as its "hello" event says. */
function helloVersion(event: MessageEvent): number {
  const hello: HelloEvent = JSON.parse(event.data);
  return hello.version;
}

function listen(): void {
  const events = new EventSource("/api/events");
  events.addEventListener("reload", () => refresh({ hot: true }));
  events.addEventListener("hello", (event) => {
    const wasLost = !app.connected;
    app.connected = true;
    // After a reconnect (the server was restarted, the laptop slept) the model may have moved on.
    if (app.data && (wasLost || helloVersion(event) !== app.data.version)) void refresh({ hot: true });
    else reloadNote();
  });
  events.addEventListener("error", () => {
    app.connected = false;
    reloadNote();
  });
}

installEditing(
  () => (isLoaded(app) ? app : null),
  () => void render({ scroll: "keep" }),
  () => refresh({ hot: true }),
);
history.scrollRestoration = "manual";
const dismissPreview = installTermPreview(main, () => (isLoaded(app) ? app : null));
await refresh();
mountTerrain(main);
if (!published) listen();
