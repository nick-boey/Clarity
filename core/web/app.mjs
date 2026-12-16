// The local site. It draws only the Clarity Domain Model (docs/model.md) that /api/model hands over,
// so it is the same for every on-disk format. Routes live in the hash; a change on disk arrives
// as a server-sent event and the current view is redrawn in place.

import { index, verbs } from "/core/model.mjs";
import { diagram } from "./diagram.mjs";
import { append, h } from "./dom.mjs";
import { contextHref, termHref } from "./graphs.mjs";
import { anchorId, finding, plural, RULES } from "./ui.mjs";
import { contextView } from "./views/context.mjs";
import { overview } from "./views/overview.mjs";
import { reviewView } from "./views/review.mjs";
import { searchModel, searchView } from "./views/search.mjs";
import { termView } from "./views/term.mjs";
import { verbsView } from "./views/verbs.mjs";

const FIGURE_FRAME = 34; // a figure's padding and border, left and right
const main = document.getElementById("main");
const side = document.getElementById("side");
const searchBox = document.getElementById("search");

/** What the views read. Rebuilt by `adopt` each time the model is loaded. */
const app = {
  data: null,
  model: null,
  ix: null,
  findingsByTerm: new Map(),
  looseFindings: [],
  contextStats: new Map(),
  sharedNames: new Map(),
  route: null,
  openSources: new Set(),
  pending: [],
  connected: true,

  /** Have the view wait for this before it is shown, so the page does not shift as parts arrive. */
  wait(promise) {
    app.pending.push(promise);
    return promise;
  },

  /** The width a figure with a row to itself will get. */
  available() {
    return app.contentWidth() - FIGURE_FRAME;
  },

  /** The width of the column of text, as the stylesheet lays it out. */
  contentWidth() {
    const style = getComputedStyle(main);
    return Math.max(320, Math.min(main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), 1040));
  },

  /**
   * A figure that sits beside text when its graph fits there, and beneath it when it does not.
   * `share` is the part of the row the figure's column takes; `row` gets the class "stacked" when it moves beneath.
   */
  besideOrBelow(row, graph, { share, gap = 0, ...options }) {
    const narrow = window.innerWidth <= 960; // the stylesheet stacks these rows anyway
    return app.diagram(graph, {
      ...options,
      beside: narrow ? undefined : (app.contentWidth() - gap) * share - FIGURE_FRAME,
      onPlaced: (where) => row.classList.toggle("stacked", where === "below"),
    });
  },

  /** A figure for a graph. `mermaid` adds a button that copies the same graph as Mermaid text. */
  diagram(graph, { mermaid, caption, ...options } = {}) {
    const { element, ready } = diagram(graph, { available: app.available(), ...options, caption });
    app.wait(ready);
    if (mermaid && navigator.clipboard) {
      const button = h("button", { type: "button", class: "copy-mermaid", title: "Copy this diagram as Mermaid text, to paste into a document or pull request" }, "Copy as Mermaid");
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

  /** The current address with some query values changed (null removes one). */
  withQuery(changes) {
    const query = new URLSearchParams(app.route.query);
    for (const [name, value] of Object.entries(changes)) {
      if (value == null) query.delete(name);
      else query.set(name, value);
    }
    const text = query.toString();
    return `#${app.route.path}${text ? `?${text}` : ""}`;
  },

  /** The lines of a term on disk: from where it starts to just before the next thing the adapter located in that file. */
  extentOf(term) {
    const { file, line } = term.source ?? {};
    if (!line) return { file, from: 1, to: 40 };
    const next = (app.sourceLines.get(file) ?? []).find((entry) => entry.line > line && entry.owner !== term.id);
    return { file, from: line, to: Math.min(next ? next.line - 1 : line + 60, line + 80) };
  },
};

function adopt(data) {
  app.data = data;
  app.model = data.model;
  if (!data.model) return;
  const { model } = data;
  app.ix = index(model);

  app.findingsByTerm = new Map();
  app.looseFindings = [];
  for (const d of data.diagnostics) {
    if (d.term && app.ix.termsById.has(d.term)) app.findingsByTerm.set(d.term, [...(app.findingsByTerm.get(d.term) ?? []), d]);
    else app.looseFindings.push(d);
  }

  app.contextStats = new Map(model.contexts.map((c) => [c.id, { terms: 0, proposed: 0, deprecated: 0, errors: 0, warnings: 0 }]));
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

  const byName = new Map();
  for (const term of model.terms) byName.set(term.name.toLowerCase(), [...(byName.get(term.name.toLowerCase()) ?? []), term]);
  app.sharedNames = new Map([...byName].filter(([, terms]) => new Set(terms.map((t) => t.context)).size > 1));

  // Every line the adapter located something on, per file, so a term's extent on disk can be worked out.
  app.sourceLines = new Map();
  const locate = (source, owner) => {
    if (!source?.file || !source.line) return;
    if (!app.sourceLines.has(source.file)) app.sourceLines.set(source.file, []);
    app.sourceLines.get(source.file).push({ line: source.line, owner });
  };
  for (const term of model.terms) {
    locate(term.source, term.id);
    for (const relation of term.relations) locate(relation.source, term.id);
  }
  for (const item of [...model.contexts, ...model.externalSystems, ...model.contextRelationships]) locate(item.source, null);
  for (const lines of app.sourceLines.values()) lines.sort((a, b) => a.line - b.line);
}

// ---------------------------------------------------------------------------------------------
// Routing

function parseRoute(hash = location.hash) {
  const [rawPath, rawQuery = ""] = (hash.replace(/^#/, "") || "/").split("?");
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const parts = path.split("/").filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  return { path, parts, query: new URLSearchParams(rawQuery), hash: hash || "#/" };
}

function notFound(title, text) {
  return h(
    "div",
    { class: "view" },
    h("p", { class: "eyebrow" }, h("a", { href: "#/" }, app.model.name)),
    h("h1", {}, title),
    h("p", { class: "lede" }, text),
    h("p", {}, h("a", { href: "#/" }, "Back to the Context Map")),
  );
}

function viewFor(route) {
  const [kind, ...rest] = route.parts;
  if (!kind) return { view: overview(app), title: "Context Map" };
  if (kind === "context") {
    const context = app.ix.contextsById.get(rest[0]);
    return context
      ? { view: contextView(app, rest[0]), title: context.name }
      : { view: notFound("No such context", `The model has no context “${rest[0] ?? ""}”. It may have been renamed or removed.`), title: "Not found" };
  }
  if (kind === "term") {
    const id = rest.join("/");
    const term = app.ix.termsById.get(id);
    if (term) return { view: termView(app, id), title: term.name };
    const words = (rest.at(-1) ?? "").replace(/-/g, " ");
    return {
      view: h("div", {}, notFound("No such term", `The model has no term “${id}”. It may have been renamed, moved to another context or removed.`), words ? h("p", {}, h("a", { href: `#/search?q=${encodeURIComponent(words)}` }, `Search for “${words}”`)) : null),
      title: "Not found",
    };
  }
  if (kind === "review") return { view: reviewView(app), title: "Review" };
  if (kind === "verbs") return { view: verbsView(app), title: "Verbs" };
  if (kind === "search") return { view: searchView(app), title: "Search" };
  return { view: notFound("Nothing here", "This address does not match any view."), title: "Not found" };
}

/** Problems that mean the page may be showing less than is on disk: a load that threw, or files the adapter could not read. */
function alarms() {
  const { data } = app;
  const out = [];
  if (data.error) {
    out.push(
      h(
        "div",
        { class: "alarm", role: "alert", id: "load-error" },
        h("h2", {}, "The model could not be loaded"),
        h("pre", { class: "alarm-message" }, data.error.message),
        h("p", {}, data.model ? `Showing the last version that loaded, from ${clock(data.loadedAt)}. This page will update as soon as the files load again.` : "Nothing has loaded yet. This page will update as soon as the files load."),
        data.error.stack && data.error.stack !== data.error.message ? h("details", {}, h("summary", {}, "Details"), h("pre", {}, data.error.stack)) : null,
      ),
    );
  }
  const unreadable = data.diagnostics.filter((d) => d.severity === "error" && (d.code === "syntax" || !(d.code in RULES)));
  if (unreadable.length && app.model) {
    out.push(
      h(
        "div",
        { class: "alarm", role: "alert", id: "read-error" },
        h("h2", {}, unreadable.length === 1 ? "A file could not be read as written" : `${unreadable.length} problems reading the files`),
        h("p", {}, "Until this is fixed, terms may be missing from every view."),
        h("div", { class: "findings" }, unreadable.map((d) => finding(app, d))),
      ),
    );
  }
  return out;
}

let renderToken = 0;

/**
 * Draw the current route. `scroll` says where the page should end up: "top" for a fresh page,
 * "keep" when the same page is redrawn (a hot reload, a toggle), a number to restore a position.
 */
async function render({ scroll = "top" } = {}) {
  const token = ++renderToken;
  const route = parseRoute();
  app.route = route;
  app.pending = [];

  if (!app.model) {
    main.replaceChildren(...alarms(), h("p", { class: "loading" }, app.data?.error ? "" : "Loading the model…"));
    chrome();
    return;
  }

  let result;
  try {
    result = viewFor(route);
  } catch (error) {
    console.error(error);
    result = { view: h("div", { class: "alarm", role: "alert" }, h("h2", {}, "This view could not be drawn"), h("pre", {}, String(error.stack ?? error))), title: "Error" };
  }
  const waiting = [...app.pending];
  await Promise.race([Promise.allSettled(waiting), new Promise((done) => setTimeout(done, 2500))]);
  if (token !== renderToken) return;

  const y = window.scrollY;
  main.replaceChildren(...alarms(), result.view);
  document.title = `${result.title} · ${app.model.name} · Clarity`;
  chrome();

  const at = route.query.get("at");
  if (scroll === "keep") window.scrollTo(0, y);
  else if (typeof scroll === "number") window.scrollTo(0, scroll);
  else if (at && document.getElementById(at)) document.getElementById(at).scrollIntoView({ block: "start" });
  else window.scrollTo(0, scroll === "at" ? y : 0);
}

// Where each page was scrolled to, so Back returns to the same place.
const positions = new Map();
let pendingScroll = null;
let scrollTimer = null;
window.addEventListener(
  "scroll",
  () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => positions.set(location.hash || "#/", window.scrollY), 80);
  },
  { passive: true },
);

document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a[href^='#']");
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  positions.set(location.hash || "#/", window.scrollY);
  pendingScroll = link.dataset.keepScroll ? "at" : "top";
  if (link.getAttribute("href") === (location.hash || "#/")) {
    // The same address again: the browser fires nothing, so honour a jump link ourselves.
    const at = app.route?.query.get("at");
    if (at) document.getElementById(at)?.scrollIntoView({ block: "start" });
    pendingScroll = null;
  }
});

window.addEventListener("hashchange", () => {
  const mode = pendingScroll;
  pendingScroll = null;
  if (mode === "top") return render({ scroll: "top" });
  if (mode === "at") return render({ scroll: parseRoute().query.get("at") ? "at" : "keep" });
  // Back, Forward or a typed address: return to where that page was left.
  return render({ scroll: positions.get(location.hash || "#/") ?? "top" });
});

/** Go to an address without a click (search as you type, Enter on a result). */
function go(hash, { replace = false, scroll = "top" } = {}) {
  if (hash === (location.hash || "#/")) return;
  positions.set(location.hash || "#/", window.scrollY);
  if (replace) history.replaceState(null, "", hash);
  else history.pushState(null, "", hash);
  render({ scroll });
}

// ---------------------------------------------------------------------------------------------
// Header and sidebar

const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour12: false }) : "");

function chrome() {
  const { data, model, route } = app;
  const brand = document.getElementById("brand");
  brand.replaceChildren(h("span", { class: "brand-mark" }, "Clarity"), model ? h("span", { class: "brand-domain" }, model.name) : null);
  document.getElementById("format").textContent = data?.format ?? "";

  const errors = data?.diagnostics.filter((d) => d.severity === "error").length ?? 0;
  const warnings = data?.diagnostics.filter((d) => d.severity === "warning").length ?? 0;
  document.getElementById("counts").replaceChildren(
    h("span", { class: ["count", errors ? "error" : "zero"] }, plural(errors, "error")),
    h("span", { class: ["count", warnings ? "warning" : "zero"] }, plural(warnings, "warning")),
  );
  reloadNote();

  if (!model) return side.replaceChildren();
  const [kind, ...rest] = route.parts;
  const activeContext = kind === "context" ? rest[0] : kind === "term" ? app.ix.termsById.get(rest.join("/"))?.context : null;
  const proposed = model.terms.filter((t) => t.status === "proposed").length;
  const queue = errors + warnings + proposed;
  const item = (href, label, { active, extra, cls } = {}) => h("a", { class: ["side-item", cls, active ? "active" : null], href, "aria-current": active ? "page" : null }, h("span", { class: "side-label" }, label), extra);

  side.replaceChildren();
  append(side, [
    item("#/", "Context Map", { active: !kind }),
    item("#/review", "Review", { active: kind === "review", extra: queue ? h("span", { class: ["side-n", errors ? "error" : "warning"], title: `${plural(errors, "error")}, ${plural(warnings, "warning")}, ${proposed} proposed` }, queue) : null }),
    item("#/verbs", "Verbs", { active: kind === "verbs", extra: h("span", { class: "side-meta" }, h("span", { class: "side-count" }, verbs(model).length)) }),
    h("p", { class: "side-heading" }, "Bounded Contexts"),
    model.contexts.map((c) => {
      const stats = app.contextStats.get(c.id);
      const active = c.id === activeContext;
      const flags = [stats.errors ? h("span", { class: "dot error", title: plural(stats.errors, "error") }) : null, !stats.errors && stats.warnings ? h("span", { class: "dot warning", title: plural(stats.warnings, "warning") }) : null];
      return [
        item(contextHref(c.id), c.name, { active: active && kind === "context", cls: active ? "open" : null, extra: h("span", { class: "side-meta" }, flags, h("span", { class: "side-count" }, stats.terms)) }),
        active
          ? h(
              "div",
              { class: "side-groups" },
              c.groups
                .filter((g) => model.terms.some((t) => t.context === c.id && t.group === g))
                .map((g) => {
                  const view = kind === "context" ? route.query.get("view") : null;
                  const query = new URLSearchParams({ ...(view ? { view } : {}), at: anchorId(g) });
                  return h("a", { class: "side-group", href: `${contextHref(c.id)}?${query}`, dataset: kind === "context" ? { keepScroll: "1" } : {} }, g);
                }),
            )
          : null,
      ];
    }),
    model.externalSystems.length ? [h("p", { class: "side-heading" }, "External systems"), model.externalSystems.map((x) => h("span", { class: "side-item static", title: x.summary }, h("span", { class: "side-label" }, x.name)))] : null,
  ]);

  if (kind === "search" && document.activeElement !== searchBox) searchBox.value = route.query.get("q") ?? "";
  if (kind !== "search" && document.activeElement !== searchBox) searchBox.value = "";
}

function reloadNote({ flash = false } = {}) {
  const note = document.getElementById("reload");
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
    note.textContent = `${data.version > 1 ? "reloaded" : "loaded"} ${clock(data.loadedAt)} (${Math.round(data.loadMs)} ms)`;
  }
  note.title = `${data.modelDir}\n${data.format}`;
  if (flash) {
    void note.offsetWidth; // restart the animation
    note.classList.add("flash");
  }
}

// ---------------------------------------------------------------------------------------------
// Search box

let beforeSearch = null;

searchBox.addEventListener("input", () => {
  const q = searchBox.value;
  const searching = app.route?.parts[0] === "search";
  if (!q.trim()) {
    if (searching) go(beforeSearch ?? "#/", { replace: true, scroll: positions.get(beforeSearch ?? "#/") ?? "top" });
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
    if (app.route?.parts[0] === "search") go(beforeSearch ?? "#/", { replace: true, scroll: positions.get(beforeSearch ?? "#/") ?? "top" });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
  event.preventDefault();
  searchBox.focus();
  searchBox.select();
});

// ---------------------------------------------------------------------------------------------
// Loading and hot reload

async function refresh({ hot = false } = {}) {
  let data;
  try {
    const response = await fetch("/api/model");
    data = await response.json();
  } catch {
    app.connected = false;
    reloadNote();
    return;
  }
  app.connected = true;
  if (hot && app.data && data.version === app.data.version) return reloadNote();
  adopt(data);
  await render({ scroll: hot ? "keep" : (positions.get(location.hash || "#/") ?? "top") });
  if (hot) reloadNote({ flash: true });
}

function listen() {
  const events = new EventSource("/api/events");
  events.addEventListener("reload", () => refresh({ hot: true }));
  events.addEventListener("hello", (event) => {
    const wasLost = !app.connected;
    app.connected = true;
    // After a reconnect (the server was restarted, the laptop slept) the model may have moved on.
    if (app.data && (wasLost || JSON.parse(event.data).version !== app.data.version)) refresh({ hot: true });
    else reloadNote();
  });
  events.addEventListener("error", () => {
    app.connected = false;
    reloadNote();
  });
}

history.scrollRestoration = "manual";
await refresh();
listen();
