import type { Index } from "@clarity/model";
import type { Route } from "./app.ts";
import { h } from "./dom.ts";
import { icon } from "./geographic/explore-icons.js";
import { contextHref, termHref } from "./graphs.ts";
import { anchorId } from "./ui.ts";

export function pageHref(
  area: { context: string; group?: string } | undefined,
  term: string | undefined,
  panel: string,
): string {
  if (panel === "findings") return "#/findings";
  if (area)
    return contextHref(area.context) + (area.group ? "?" + new URLSearchParams({ at: anchorId(area.group) }) : "");
  if (term) return termHref(term);
  return panel === "review" || panel === "history" ? "#/" + panel : "#/overview";
}

export function mapHref(route: Route, ix: Index): string {
  const [kind, ...parts] = route.parts;
  const id = parts.join("/");
  if (kind === "term" && ix.termsById.has(id)) {
    return "#/explore?" + new URLSearchParams({ term: id, panel: "term" });
  }
  if (kind === "context") {
    const context = ix.homesById.get(id);
    if (context) {
      const group = context.groups.find((name) => anchorId(name) === route.query.get("at"));
      return "#/explore?" + new URLSearchParams({ context: id, ...(group ? { group } : {}) });
    }
  }
  if (kind === "modules") {
    const context = route.query.get("context");
    if (context && ix.contextsById.has(context)) return "#/explore?" + new URLSearchParams({ context });
  }
  return kind === "findings" || kind === "review" || kind === "history" ? "#/explore?panel=" + kind : "#/";
}

/** The Module Matrix, with the Bounded Context of the present page still selected. */
export function modulesHref(route: Route, ix: Index): string {
  const [kind, ...parts] = route.parts;
  if (kind === "modules") return "#" + route.path + (route.query.size ? "?" + route.query : "");
  const context = kind === "context" ? parts[0] : kind === "term" ? ix.termsById.get(parts.join("/"))?.context : null;
  return "#/modules" + (context && ix.contextsById.has(context) ? "?" + new URLSearchParams({ context }) : "");
}

export function viewSwitch(current: "map" | "page") {
  const control = h("div", { class: "view-switch", role: "group", "aria-label": "Model view" });
  const link = h("a", {});
  for (const view of ["map", "page"] as const) {
    const name = view === "map" ? "Geographic Map View" : "Page View";
    const item = current === view ? h("span", { "aria-current": "true" }) : link;
    item.title = name;
    if (item === link) item.setAttribute("aria-label", name);
    else item.append(h("span", { class: "visually-hidden" }, name));
    item.append(icon(view), h("span", { "aria-hidden": "true" }, view === "map" ? "Map" : "Page"));
    control.append(item);
  }
  return { control, link };
}

/** A single compact panel header. The map filters its tree, while Page View searches the model. */
export function navigation(
  toggle: HTMLButtonElement,
  tree?: { name: string; controls: HTMLElement[]; clearFilter: HTMLButtonElement },
) {
  const map = Boolean(tree);
  const { control, link } = viewSwitch(map ? "map" : "page");
  const title = tree ? h("h1") : h("a", { id: "brand", href: "#/overview" });
  title.className = "atlas-title";
  function setTitle(name: string) {
    title.title = name;
    title.replaceChildren(
      h("span", {}, name),
      h("span", { "aria-hidden": "true" }, name),
      h("span", { "aria-hidden": "true" }, name),
    );
  }
  if (tree) setTitle(tree.name);
  const search = h("input", {
    type: map ? "text" : "search",
    id: map ? null : "search",
    class: map ? "explore-search" : null,
    placeholder: map ? "Filter" : "Search",
    "aria-keyshortcuts": "/",
    "aria-label": map ? "Filter navigation" : "Search terms",
    autocomplete: "off",
    spellcheck: "false",
    title: map
      ? "Filter by term, context, group, status or former name"
      : "Search terms, former names, words to avoid and definitions",
  });
  const brand = h("div", { class: "atlas-brand" }, title, control, toggle);
  const find = h(
    "div",
    { class: "find-box" },
    icon(map ? "filter" : "search"),
    search,
    tree?.clearFilter ?? h("kbd", { "aria-hidden": "true" }, "/"),
  );
  const tools = h("div", { class: "nav-tools", role: "group", "aria-label": "Tree controls" }, tree?.controls, find);
  return { controls: [brand, tools], link, title, search, tools, setTitle };
}
