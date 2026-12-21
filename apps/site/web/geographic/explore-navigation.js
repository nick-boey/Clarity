import { h } from "../dom.ts";
import { termHref } from "../graphs.ts";
import { icon, tool } from "./explore-icons.js";
import { picker } from "./explore-picker.js";
const levels = ["Contexts", "Groups", "Terms"].map((text) => ({ value: text.toLowerCase(), text }));
const key = (context, group) => JSON.stringify([context, group]);
export function navigationLevels({
  model,
  homes,
  ancestors,
  tree,
  selection,
  groupLink,
  draw,
  expanded = new Set(),
  initial = "groups",
  termShown = () => true,
  includeEmpty = () => true,
}) {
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
  control.title = "Navigation depth";
  const showTerms = () => control.value === "terms";
  const hasChildren = (context) =>
    control.value !== "contexts" &&
    (context.groups.some((name) => includeEmpty() || groups.has(key(context.id, name))) ||
      (showTerms() && groups.has(key(context.id, ""))));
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
      const parentBranch = row.closest(".tree-branch");
      const parent = row.matches(".nav-term") ? parentBranch?.querySelector(".tree-row") : null;
      const header = parent?.clientHeight ?? 0;
      if (box.top < view.top + header || box.bottom > view.bottom) {
        // Include the context name when there is space for it above the selection.
        const start = parentBranch?.getBoundingClientRect().top ?? box.top;
        tree.scrollTop +=
          box.bottom - start < view.height - 12
            ? start - view.top - 5
            : box.top - view.top - header - Math.max(0, (view.height - header - box.height) / 2);
      }
    });
  }
  // When the minimap appears, the current row may have moved below the fold.
  let height = 0;
  const observer = new ResizeObserver(() => {
    const next = tree.clientHeight;
    if (next && (!height || next < height)) reveal();
    height = next;
  });
  observer.observe(tree);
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
  disclosure.classList.add("list-disclosure");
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
    disclosure.title = label;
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
      return terms.filter((term) => (filter ? filter.terms.has(term.id) : term === selected || termShown(term)));
    };
    if (includeTerms) list.append(...links(termsIn(key(context.id, "")), selected));
    for (const name of context.groups) {
      const id = key(context.id, name);
      if (!groups.has(id) && !includeEmpty()) continue;
      const terms = termsIn(id);
      if (filter && !terms.length && !filter.matches(context.name, name)) continue;
      const fit = groupLink(context.id, name);
      fit.classList.add("group-name");
      fit.classList.toggle("selected", current === name);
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
  function branch(c, { active, name, actions, current, filter = null, matchingChildren = false, shown = true }) {
    const open = shown && (filter ? matchingChildren : hasChildren(c) && expanded.has(c.id));
    const toggle = tool(
      "next",
      (open ? "Hide" : "Show") + (showTerms() ? " terms in " : " groups in ") + c.name,
      () => {
        if (open) expanded.delete(c.id);
        else openContext(c);
        draw();
        tree.querySelector('[data-layer="' + CSS.escape(c.id) + '"] .tree-toggle')?.focus({ preventScroll: true });
      },
    );
    toggle.classList.add("tree-toggle");
    toggle.setAttribute("aria-expanded", String(open));
    toggle.hidden = !!filter || !hasChildren(c);
    toggle.disabled = !shown;

    name.classList.add("tree-name");
    return h(
      "div",
      {
        class: ["tree-branch", !shown && "muted-layer", c.external && "external-system"],
        dataset: { layer: c.id, parent: c.parent ?? "" },
        style: c.parent ? "margin-inline-start:" + Math.min(ancestors.get(c.id).length, 6) * 14 + "px" : null,
      },
      h("div", { class: ["tree-row", active && "selected"] }, toggle, name, actions),
      open ? children(c, selection(), current, filter) : null,
    );
  }
  return {
    branch,
    disconnect: () => observer.disconnect(),
    control,
    disclosure,
    updateDisclosure,
    openContext,
    reveal,
    showGroup,
    get showTerms() {
      return showTerms();
    },
  };
}
