import { h } from "../dom.ts";
import { termHref } from "../graphs.ts";
import { icon, tool } from "./explore-icons.js";
import { picker } from "./explore-picker.js";
const levels = ["Contexts", "Groups", "Terms"].map((text) => ({ value: text.toLowerCase(), text }));
const key = (context, group) => JSON.stringify([context, group]);
export function navigationLevels(model, homes, expanded, tree, selection, visit, draw, initial, shown) {
  const groups = new Map();
  for (const term of model.terms) {
    const id = key(term.context, term.group ?? "");
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(term);
  }
  const opened = new Set();
  const storageKey = "clarity:nav-depth:" + model.name;
  let saved = null;
  try {
    saved = sessionStorage.getItem(storageKey);
  } catch {}
  const control = picker(
    "levels",
    "Navigation depth",
    levels,
    levels.find((level) => level.value === (saved ?? initial))?.value ?? "groups",
  );
  control.classList.add("nav-depth");
  const showTerms = () => control.value === "terms";
  const hasChildren = (context) =>
    control.value !== "contexts" && (context.groups.length > 0 || (showTerms() && groups.has(key(context.id, ""))));
  control.addEventListener("change", () => {
    try {
      sessionStorage.setItem(storageKey, control.value);
    } catch {}
    const selected = selection();
    if (showTerms() && selected) {
      expanded.add(selected.context);
      showGroup(selected.context, selected.group);
    }
    draw();
    reveal();
  });
  // Scrolling the index must never pan the map or change the selection.
  function reveal() {
    requestAnimationFrame(() => {
      const row = tree.querySelector('.nav-term[aria-current="true"]') ?? tree.querySelector(".tree-row.selected");
      if (!tree.isConnected || !row) return;
      const box = row.getBoundingClientRect(),
        view = tree.getBoundingClientRect();
      const branch = row.closest(".tree-branch");
      const parent = row.matches(".nav-term") ? branch?.querySelector(".tree-row") : null;
      const header = parent?.clientHeight ?? 0;
      if (box.top < view.top + header || box.bottom > view.bottom) {
        // Include the context name when there is space for it above the selection.
        const start = branch?.getBoundingClientRect().top ?? box.top;
        tree.scrollTop +=
          box.bottom - start < view.height - 12
            ? start - view.top - 5
            : box.top - view.top - header - Math.max(0, (view.height - header - box.height) / 2);
      }
    });
  }
  // When the minimap appears, the current row may have moved below the fold.
  let height = 0;
  new ResizeObserver(() => {
    const next = tree.clientHeight;
    if (next && (!height || next < height)) reveal();
    height = next;
  }).observe(tree);
  function showGroup(context, group) {
    if (group) opened.add(key(context, group));
  }
  function openContext(context) {
    expanded.add(context.id);
    const selected = selection();
    if (selected?.context === context.id) showGroup(context.id, selected.group);
    else if (!context.groups.some((g) => opened.has(key(context.id, g)))) {
      const first = context.groups.find((g) => groups.has(key(context.id, g)));
      if (first) showGroup(context.id, first);
    }
  }
  const allExpanded = () =>
    homes
      .filter(hasChildren)
      .every(
        (c) =>
          expanded.has(c.id) &&
          (!showTerms() || c.groups.every((g) => !groups.has(key(c.id, g)) || opened.has(key(c.id, g)))),
      );
  const disclosure = tool("unfoldList", "Expand all groups", () => {
    if (allExpanded()) {
      expanded.clear();
      if (showTerms()) opened.clear();
    } else {
      for (const context of homes.filter(hasChildren)) {
        expanded.add(context.id);
        if (showTerms()) for (const group of context.groups) showGroup(context.id, group);
      }
    }
    draw();
  });
  function updateDisclosure() {
    const available = homes.some(hasChildren);
    const all = available && allExpanded();
    const label = all
      ? showTerms()
        ? "Collapse term list"
        : "Collapse all groups"
      : showTerms()
        ? "Expand all terms"
        : "Expand all groups";
    disclosure.disabled = !available;
    disclosure.setAttribute("aria-label", label);
    disclosure.dataset.tip = label;
    disclosure.replaceChildren(icon(all ? "foldList" : "unfoldList"));
  }
  function links(terms, selected) {
    return terms.map((term) =>
      h(
        "a",
        {
          class: "nav-term",
          href: termHref(term.id),
          "aria-current": term === selected ? "true" : null,
        },
        term.name,
      ),
    );
  }
  function children(context, selected, current, filter) {
    const includeTerms = showTerms() || !!filter;
    const list = h("div", { class: ["subgroups", includeTerms && "with-terms"] });
    const termsIn = (id) => {
      const terms = groups.get(id) ?? [];
      return terms.filter((term) => (filter ? filter.terms.has(term.id) : term === selected || shown(term)));
    };
    if (includeTerms) list.append(...links(termsIn(key(context.id, "")), selected));
    for (const name of context.groups) {
      const id = key(context.id, name);
      const terms = termsIn(id);
      if (filter && !terms.length && !filter.matches(context.name, name)) continue;
      const fit = h(
        "button",
        {
          class: ["group-name", current === name && "selected"],
          onclick: () => visit(context.id, name),
        },
        name,
      );
      if (!includeTerms || !terms.length) {
        list.append(fit);
        continue;
      }
      const termsList = h("div", {
        class: "nav-terms",
        hidden: !filter && !opened.has(id),
      });
      const toggle = h(
        "button",
        {
          class: "group-toggle",
          onclick: () => {
            if (opened.has(id)) opened.delete(id);
            else opened.add(id);
            draw();
            tree.querySelector('[data-group="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true });
          },
          dataset: { group: id },
          "aria-expanded": String(!!filter || opened.has(id)),
          "aria-label": (opened.has(id) ? "Hide" : "Show") + " terms in " + name,
          hidden: !!filter,
        },
        icon("next"),
      );
      if (filter || opened.has(id)) termsList.append(...links(terms, selected));
      list.append(h("div", { class: "group-row" }, toggle, fit, h("small", {}, terms.length)), termsList);
    }
    return list;
  }
  return {
    control,
    disclosure,
    updateDisclosure,
    openContext,
    reveal,
    showGroup,
    children,
    hasChildren,
    get showTerms() {
      return showTerms();
    },
  };
}
