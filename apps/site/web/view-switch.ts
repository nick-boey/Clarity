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
    const context = ix.contextsById.get(id);
    if (context) {
      const group = context.groups.find((name) => anchorId(name) === route.query.get("at"));
      return "#/explore?" + new URLSearchParams({ context: id, ...(group ? { group } : {}) });
    }
  }
  return kind === "review" || kind === "history" ? "#/explore?panel=" + kind : "#/";
}

export function viewSwitch(current: "map" | "page") {
  const control = h("div", { class: "view-switch", role: "group", "aria-label": "Model view" });
  const link = h("a", {});
  for (const view of ["map", "page"] as const) {
    const name = view === "map" ? "Geographic Map View" : "Page View";
    const item = current === view ? h("span", { "aria-current": "true" }) : link;
    item.title = name;
    item.setAttribute("aria-label", name);
    item.append(icon(view), h("span", {}, view === "map" ? "Map" : "Page"));
    control.append(item);
  }
  return { control, link };
}

export function selectionHeading(name: string, style: string | null, href: string) {
  const label = "Open " + name + " in Page View";
  return h(
    "div",
    { class: "selection-heading" },
    h("h1", { class: style }, name),
    h("a", { class: "atlas-tool open-page", href, title: label, "aria-label": label }, icon("page")),
  );
}
