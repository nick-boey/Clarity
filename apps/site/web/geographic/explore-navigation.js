import { h } from "../dom.ts";
import { termHref } from "../graphs.ts";
import { icon, tool } from "./explore-icons.js";
const levels = ["Contexts", "Groups", "Terms"];
const key = (context, group) => JSON.stringify([context, group]);
export function navigationLevels(model, expanded, tree, selection, visit, draw, initial) {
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
  const depth = h("input", {
    type: "range",
    min: 0,
    max: 2,
    step: 1,
    "aria-label": "Navigation depth",
  });
  const labels = levels.map((text) => h("span", { "aria-hidden": "true" }, text));
  const control = h("div", { class: "nav-depth" }, labels, depth);
  function update() {
    const i = depth.valueAsNumber;
    depth.setAttribute("aria-valuetext", levels[i]);
    control.style.setProperty("--depth", String(i));
    labels.forEach((label, j) => label.classList.toggle("depth-selected", i === j));
  }
  const index = levels.findIndex((level) => level.toLowerCase() === (saved ?? initial));
  depth.value = String(index < 0 ? 1 : index);
  update();
  depth.addEventListener("input", () => {
    update();
    try {
      sessionStorage.setItem(storageKey, levels[depth.valueAsNumber].toLowerCase());
    } catch {}
    const selected = selection();
    if (depth.value === "2" && selected) {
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
      const heading = tree.querySelector(".tree-title")?.clientHeight ?? 0;
      const branch = row.closest(".tree-branch");
      const parent = row.matches(".nav-term") ? branch?.querySelector(".tree-row") : null;
      const header = heading + (parent?.clientHeight ?? 0);
      if (box.top < view.top + header || box.bottom > view.bottom) {
        // Include the context name when there is space for it above the selection.
        const start = branch?.getBoundingClientRect().top ?? box.top;
        tree.scrollTop +=
          box.bottom - start + heading < view.height - 12
            ? start - view.top - heading - 5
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
  function allTerms() {
    if (depth.value !== "2") return null;
    const all = model.contexts.every((c) => expanded.has(c.id) && c.groups.every((g) => opened.has(key(c.id, g))));
    const button = tool(all ? "foldList" : "unfoldList", all ? "Collapse term list" : "Expand all terms", () => {
      if (all) {
        expanded.clear();
        opened.clear();
      } else
        for (const c of model.contexts) {
          expanded.add(c.id);
          for (const group of c.groups) showGroup(c.id, group);
        }
      const focused = document.activeElement === button;
      draw();
      if (focused) tree.querySelector(".list-disclosure")?.focus({ preventScroll: true });
    });
    button.classList.add("list-disclosure");
    return button;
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
  function children(context, selected, current) {
    const showTerms = depth.value === "2";
    const list = h("div", { class: ["subgroups", showTerms && "with-terms"] });
    if (showTerms) list.append(...links(groups.get(key(context.id, "")) ?? [], selected));
    for (const name of context.groups) {
      const id = key(context.id, name);
      const terms = groups.get(id) ?? [];
      const fit = h(
        "button",
        {
          class: ["group-name", current === name && "selected"],
          "data-tip": "Fit " + name,
          onclick: () => visit(context.id, name),
        },
        name,
      );
      if (!showTerms || !terms.length) {
        list.append(fit);
        continue;
      }
      const termsList = h("div", {
        class: "nav-terms",
        hidden: !opened.has(id),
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
          "aria-expanded": String(opened.has(id)),
          "aria-label": (opened.has(id) ? "Hide" : "Show") + " terms in " + name,
        },
        icon("next"),
      );
      if (opened.has(id)) termsList.append(...links(terms, selected));
      list.append(h("div", { class: "group-row" }, toggle, fit, h("small", {}, terms.length)), termsList);
    }
    return list;
  }
  return {
    control,
    choices: () =>
      levels.map((label, position) => ({
        name: "Navigation depth — " + label,
        detail: position === depth.valueAsNumber ? "Setting · Current" : "Setting",
        run: () => {
          depth.valueAsNumber = position;
          depth.dispatchEvent(new Event("input"));
        },
      })),
    openContext,
    reveal,
    showGroup,
    allTerms,
    children,
    hasChildren: (c) =>
      depth.value !== "0" && (c.groups.length > 0 || (depth.value === "2" && groups.has(key(c.id, "")))),
    get showTerms() {
      return depth.value === "2";
    },
  };
}
