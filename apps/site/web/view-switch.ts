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
  return kind === "findings" || kind === "review" || kind === "history" ? "#/explore?panel=" + kind : "#/";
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

/** Both views share the switch and search field. The map fits them beside the tree controls. */
export function navigation(
  toggle: HTMLButtonElement,
  tree?: { name: string; controls: HTMLElement[]; clearFilter: HTMLButtonElement },
) {
  const map = Boolean(tree);
  const { control, link } = viewSwitch(map ? "map" : "page");
  const title = tree
    ? h(
        "h1",
        { class: "atlas-title", title: tree.name },
        h("span", {}, tree.name),
        h("span", { "aria-hidden": "true" }, tree.name),
        h("span", { "aria-hidden": "true" }, tree.name),
      )
    : h("a", { class: "model-name", id: "brand", href: "#/overview" });
  const search = h("input", {
    type: map ? "text" : "search",
    id: map ? null : "search",
    class: map ? "explore-search" : null,
    placeholder: map ? "Filter" : "Find a term",
    "aria-label": map ? "Filter navigation" : "Search terms",
    autocomplete: "off",
    spellcheck: "false",
    title: map
      ? "Filter by term, context, group, status or former name"
      : "Search terms, former names, words to avoid and definitions",
  });
  const brand = tree
    ? h("div", { class: "atlas-brand" }, title, control, toggle)
    : h("div", { class: "atlas-brand" }, h("span", { class: "atlas-logo" }, icon("logo")), title, toggle);
  const find = h(
    "div",
    { class: "find-box" },
    icon(map ? "filter" : "search"),
    search,
    tree?.clearFilter ?? h("kbd", { "aria-hidden": "true" }, "/"),
  );
  const controls = tree
    ? [brand, h("div", { class: "nav-tools", role: "group", "aria-label": "Tree controls" }, tree.controls, find)]
    : [brand, control, h("div", { class: "nav-steps" }, find)];
  return { controls, link, title, search, brand };
}
