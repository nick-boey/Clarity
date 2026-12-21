import type { App } from "./app.ts";
import { h } from "./dom.ts";
import { editing } from "./editing.ts";
import { contextTree } from "./geographic/nesting.js";
import { navigationLevels } from "./geographic/explore-navigation.js";
import { contextHref } from "./graphs.ts";
import { anchorId, plural } from "./ui.ts";

/** Page links retain their addresses and tab selection inside the same tree used by the map. */
export function pageTree(app: App, side: HTMLElement, tools: HTMLElement) {
  const { model, ix } = app;
  const { branches, ancestors } = contextTree(model.contexts);
  const homes = [...model.contexts, ...model.externalSystems.filter((x) => x.groups.length)];
  const tree = h("div");
  const selected = () =>
    app.route.parts[0] === "term" ? ix.termsById.get(app.route.parts.slice(1).join("/")) : undefined;
  function groupLink(context: string, group: string) {
    const here = app.route.parts[0] === "context" && app.route.parts[1] === context;
    const view = here ? app.route.query.get("view") : null;
    const query = new URLSearchParams({ ...(view ? { view } : {}), at: anchorId(group) });
    return h(
      "a",
      {
        class: "side-group",
        href: contextHref(context) + "?" + query,
        dataset: here ? { keepScroll: "1" } : {},
      },
      group,
    );
  }
  const levels = navigationLevels({
    model,
    homes,
    ancestors,
    tree: side,
    selection: selected,
    groupLink,
    draw,
    includeEmpty: () => editing(app),
  });
  tools.prepend(levels.control, levels.disclosure);
  let previous: string | undefined;

  function draw() {
    const { parts, query } = app.route;
    const term = selected();
    const active = parts[0] === "context" ? parts[1] : term?.context;
    const home = homes.find((c) => c.id === active);
    const current = term?.group ?? home?.groups.find((g) => anchorId(g) === query.get("at"));
    const changed = previous !== app.route.hash;
    previous = app.route.hash;
    if (changed && home) {
      levels.showGroup(home.id, current);
      levels.openContext(home);
      levels.reveal();
    }
    levels.updateDisclosure();
    function branch(c: (typeof homes)[number]) {
      const stats = app.contextStats.get(c.id)!;
      const flag = stats.errors
        ? h("span", { class: "dot error", title: plural(stats.errors, "error") })
        : stats.warnings
          ? h("span", { class: "dot warning", title: plural(stats.warnings, "warning") })
          : null;
      return levels.branch(c, {
        active: active === c.id,
        current: active === c.id ? current : undefined,
        name: h(
          "a",
          {
            class: "side-item",
            href: contextHref(c.id),
            title: c.name,
            "aria-current": active === c.id && parts[0] === "context" ? "page" : null,
          },
          h("span", { class: "tree-label" }, c.name),
          flag,
        ),
        actions: h("span", { class: "side-count", title: plural(stats.terms, "Term") }, stats.terms),
      });
    }
    tree.replaceChildren(...branches.map(branch));
    if (model.externalSystems.length) {
      tree.append(
        h("p", { class: "side-heading" }, "External systems"),
        ...model.externalSystems.map((x) =>
          x.groups.length ? branch(x) : h("span", { class: "side-item static", title: x.summary }, x.name),
        ),
      );
    }
  }
  return {
    model,
    tree,
    draw,
    disconnect() {
      levels.disconnect();
      levels.control.remove();
      levels.disclosure.remove();
    },
  };
}
