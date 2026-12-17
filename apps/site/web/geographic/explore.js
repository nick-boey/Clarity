import { slug } from "@clarity/model";
import { h, frag } from "../dom.ts";
import { navigationLevels } from "./explore-navigation.js";
import { areaDetails } from "./explore-details.js";
import { mobileMap } from "./explore-mobile.js";
import { mapTimeline } from "./explore-timeline.js";
import { exploreMap, groupKey } from "./explore-layout.js";
import { changeKind, changesByTerm, impact } from "./explore-changes.js";
import { changeLine } from "../changes.ts";
import { termHref } from "../graphs.ts";
import { prose, sourceRef, replacement } from "../ui.ts";
import { proposalBody, termView } from "./reading.js";
import { historyView } from "../views/history.ts";
import { icon, tool } from "./explore-icons.js";
import { mapCamera } from "./explore-camera.js";
const panes = {
  review: "Review",
  term: "Details",
  history: "History",
};
const pressed = (button, on) => button.setAttribute("aria-pressed", String(on));
function reviewLists(app) {
  const list = new Map();
  const terms = app.model.terms.toSorted((a, b) => a.name.localeCompare(b.name));
  const findings = app.data.diagnostics;
  const about = (d) => ({
    term: app.ix.termsById.get(d.term ?? ""),
    finding: d,
  });
  const uncommitted = changesByTerm(app);
  list.set(
    "Working copy",
    [...uncommitted].map(([id, changes]) => ({
      term: app.ix.termsById.get(id),
      changes,
    })),
  );
  list.set(
    "Proposed terms",
    terms.filter((t) => t.status === "proposed").map((term) => ({ term })),
  );
  list.set("Errors", findings.filter((d) => d.severity === "error").map(about));
  list.set(
    "Deprecated terms",
    terms.filter((t) => t.status === "deprecated").map((term) => ({ term })),
  );
  list.set("Warnings", findings.filter((d) => d.severity === "warning" && d.code !== "orphan-term").map(about));
  list.set("Orphan terms", findings.filter((d) => d.code === "orphan-term").map(about));
  list.set(
    "Shared names",
    [...app.sharedNames.values()].flat().map((term) => ({ term })),
  );
  list.set(
    "Notes",
    findings.filter((d) => d.severity === "info" && !["proposed-term", "shared-name"].includes(d.code)).map(about),
  );
  return new Map([...list].filter(([, rows]) => rows.length));
}
/** @param {import("../app.ts").App} app */
export function exploreView(app) {
  const { model, ix } = app;
  const query = app.route.query;
  const contextName = (id) => ix.contextsById.get(id)?.name ?? id;
  let lists = reviewLists(app);
  const fromLink = ix.contextsById.get(query.get("context") ?? "");
  const requested = query.get("term") ?? "";
  const linked =
    ix.termsById.get(requested) ??
    model.terms.find((t) =>
      t.renamedFrom.some((r) => requested === (r.context ? slug(r.context) : t.context) + "/" + slug(r.name)),
    );
  const whole = !app.route.parts.length && !linked && !query.has("panel") && !query.has("context");
  let category =
    (lists.has(query.get("category") ?? "") ? query.get("category") : null) ??
    [...lists.keys()].find((key) => lists.get(key)?.some((item) => item.term === linked && linked)) ??
    [...lists.keys()][0];
  let review = lists.get(category)?.find((item) => item.term === linked && linked) ?? lists.get(category)?.[0];
  let selected = whole || fromLink ? undefined : (linked ?? review?.term ?? model.terms[0]);
  let pane =
    whole || query.get("panel") === "term" || (linked && linked !== review?.term)
      ? "term"
      : lists.size
        ? "review"
        : "term";
  let focused = query.get("focus") !== "0" && (pane === "review" || query.get("focus") === "1");
  let automatic = true;
  let manualScale;
  let protectAfterFit = false;
  let area;
  const currentTerm = () => (area ? undefined : selected);
  const trail = selected
    ? [
        {
          term: selected,
          review: pane === "review",
          category,
        },
      ]
    : [];
  let cursor = trail.length - 1;
  const offsets = new Map();
  let active = selected?.context;
  let group;
  const expandedNav = new Set(active ? [active] : []);
  const root = h("div", { class: "view explore" });
  const map = h("div", {
    class: "model-map explore-map",
    id: "explore-map",
    tabindex: 0,
    role: "region",
    "aria-label": "Geographic Map View. Drag or scroll to pan. Pinch or Ctrl and scroll to zoom.",
  });
  const nav = h("nav", {
    class: "island explore-nav",
    "aria-label": "Explore model",
  });
  const inspector = h("div", { class: "inspector" });
  const info = h("aside", {
    class: "island info-panel",
    "aria-label": "Details",
  });
  const rail = h("nav", {
    class: "island panel-rail",
    "aria-label": "Information panels",
  });
  const bar = h("div", {
    class: "island map-tools",
    role: "group",
    "aria-label": "Map settings",
  });
  const controls = h("div", { class: "map-actions" });
  const percent = h(
    "button",
    {
      type: "button",
      class: "atlas-tool percent",
      title: "Reset to 100%",
      "aria-label": "Reset zoom to 100%",
      onclick: () => camera.reset(),
    },
    "100%",
  );
  const storageKey = "clarity:explore:" + model.name + ":" + location.hash;
  const camera = mapCamera(root, map, percent, semantic, (pos) => {
    try {
      sessionStorage.setItem(
        storageKey,
        new URLSearchParams({
          x: String(pos.x),
          y: String(pos.y),
          scale: String(pos.scale),
          level: workspace.level,
          term: selected?.id ?? "",
          panel: pane,
          closed: info.hidden ? "1" : "0",
          context: area?.context ?? "",
          group: area?.group ?? "",
          collapsed: JSON.stringify([...workspace.collapsed]),
          bundle: workspace.bundle ? "1" : "0",
          category,
          active: active ?? "",
          sideWidth: inspector.style.getPropertyValue("--manual-width"),
          auto: automatic ? "1" : "0",
          focus: focused ? "1" : "0",
          changes: workspace.changes ? "1" : "0",
          open: [...open].join(","),
          hidden: [...hidden].join(","),
          width: String(innerWidth),
          height: String(innerHeight),
        }).toString(),
      );
    } catch {}
  });
  const noLayers = h(
    "div",
    {
      class: "island no-layers",
      hidden: true,
    },
    "All contexts are hidden. ",
    h("button", { onclick: () => showAll() }, "Show all"),
  );
  root.append(map, nav, inspector, bar, noLayers);
  inspector.append(rail, info);
  info.hidden = whole;
  const timeline = mapTimeline(app, root, camera.refit);
  bar.append(timeline.strip, controls);
  const open = new Set(active ? [active] : []);
  const hidden = new Set();
  const workspace = {
    open,
    hidden,
    labels: "focus",
    level: whole ? "domain" : "terms",
    changes: query.get("changes") === "1",
    get area() {
      return area;
    },
    collapsed: new Set(),
    bundle: query.get("bundle") !== "0",
    inspect: (id, name) =>
      inspect(
        {
          context: id,
          group: name,
        },
        false,
      ),
    place(world) {
      decorate();
      const scale = camera.place(world);
      if (protectAfterFit) {
        manualScale = scale;
        protectAfterFit = false;
      }
      return scale;
    },
    toggle(id, name) {
      if (name) {
        const key = groupKey(id, name);
        if (workspace.collapsed.has(key)) workspace.collapsed.delete(key);
        else workspace.collapsed.add(key);
      } else if (open.has(id)) open.delete(id);
      else open.add(id);
      // Keep the surrounding labels at their current size during a local fold.
      manualScale = camera.scale();
      redraw("keep");
    },
  };
  function setGroupsCollapsed(collapsed) {
    workspace.collapsed.clear();
    if (collapsed)
      for (const c of model.contexts) for (const name of c.groups) workspace.collapsed.add(groupKey(c.id, name));
  }
  const renderMap = exploreMap(app, map, workspace);
  function semantic(scale, previous) {
    if (!automatic) return;
    const inward = scale > previous;
    // A manual fold survives one toolbar step in either direction, regardless
    // of how many wheel or pinch events make up the same change in scale.
    const manual = manualScale !== undefined;
    if (manualScale !== undefined && scale > manualScale / 1.32 && scale < manualScale * 1.32) return;
    // Separate entry and exit thresholds prevent flickering near a boundary.
    const steps = ["domain", "groups", "terms", "detail"];
    const thresholds = inward ? [0.38, 0.76, 1.68] : [0.32, 0.64, 1.42];
    const next = thresholds.filter((t) => scale >= t).length;
    const current = steps.indexOf(workspace.level);
    if (inward ? next < current : next > current) return;
    if (next === current && (!manual || inward || current >= 2)) return;
    manualScale = undefined;
    const level = steps[next];
    if (inward) {
      // Entering Groups may introduce new contexts, but must never hide
      // terms in an already expanded one.
      if (level !== "domain" && current < 2) {
        for (const c of model.contexts) {
          if (hidden.has(c.id)) continue;
          if (level === "groups" && !open.has(c.id))
            for (const name of c.groups) workspace.collapsed.add(groupKey(c.id, name));
          open.add(c.id);
        }
        if (level !== "groups") setGroupsCollapsed(false);
      }
    } else if (level === "domain") open.clear();
    else if (level === "groups") setGroupsCollapsed(true);
    workspace.level = level;
    redraw("keep");
  }
  const search = h("input", {
    type: "search",
    placeholder: "Find a term",
    class: "explore-search",
    "aria-label": "Find a term",
    autocomplete: "off",
    title: "Filter by term, context, group, status or former name",
  });
  const tree = h("div", { class: "context-tree" });
  const levels = navigationLevels(model, expandedNav, tree, currentTerm, visit, drawNav, query.get("nav"));
  const collapseNav = tool("nav", "Collapse navigation", () => {
    const closed = nav.classList.toggle("folded");
    rename(collapseNav, closed ? "Show navigation" : "Collapse navigation");
    camera.fit("all");
  });
  nav.append(
    h(
      "div",
      { class: "atlas-brand" },
      h("span", { class: "atlas-logo" }, icon("logo")),
      h("h1", {}, model.name),
      collapseNav,
    ),
    h("label", { class: "find-box" }, icon("search"), search, h("kbd", {}, "/")),
    levels.control,
    tree,
  );
  function rename(button, label) {
    button.title = label;
    button.setAttribute("aria-label", label);
  }
  function drawNav() {
    const q = search.value.trim().toLocaleLowerCase();
    levels.control.hidden = !!q;
    if (q) {
      const words = q.split(/\s+/);
      const matches = model.terms
        .filter((t) => {
          const haystack = [
            t.name,
            contextName(t.context),
            t.group,
            t.status,
            t.kind,
            ...t.avoid,
            ...t.renamedFrom.map((n) => n.name),
          ]
            .join(" ")
            .toLocaleLowerCase();
          return words.every((word) => haystack.includes(word));
        })
        .toSorted(
          (a, b) =>
            Number(!a.name.toLocaleLowerCase().startsWith(q)) - Number(!b.name.toLocaleLowerCase().startsWith(q)) ||
            a.name.localeCompare(b.name),
        );
      tree.replaceChildren(
        h(
          "div",
          {
            class: "filter-count",
            role: "status",
          },
          matches.length
            ? matches.length + (matches.length === 1 ? " matching term" : " matching terms")
            : "No matching terms",
        ),
        h(
          "div",
          { class: "search-hits" },
          matches.map((t) =>
            h(
              "button",
              {
                onclick: () => {
                  search.value = "";
                  choose(t);
                },
              },
              h("strong", {}, t.name),
              h(
                "small",
                {},
                [contextName(t.context), t.group, t.status !== "accepted" && t.status].filter(Boolean).join(" · "),
              ),
            ),
          ),
        ),
      );
      tree.scrollTop = 0;
      return;
    }
    const restore = h(
      "button",
      {
        class: "restore-contexts",
        onclick: showAll,
        hidden: !hidden.size,
      },
      "Show all",
    );
    const fitModel = tool("fit", "Fit entire model", () => {
      hidden.clear();
      open.clear();
      group = undefined;
      workspace.level = "domain";
      redraw("all");
    });
    const scroll = tree.scrollTop;
    tree.replaceChildren(
      h(
        "div",
        { class: "tree-title" },
        h("h2", {}, hidden.size && levels.showTerms ? "Contexts" : "Bounded contexts"),
        restore,
        levels.allTerms(),
        fitModel,
      ),
    );
    const changed = changesByTerm(app);
    for (const c of model.contexts) {
      const shown = !hidden.has(c.id),
        expanded = levels.hasChildren(c) && expandedNav.has(c.id);
      const toggle = tool(
        "next",
        (expanded ? "Hide" : "Show") + (levels.showTerms ? " terms in " : " groups in ") + c.name,
        () => {
          if (expanded) expandedNav.delete(c.id);
          else levels.openContext(c);
          drawNav();
          tree.querySelector('[data-layer="' + CSS.escape(c.id) + '"] .tree-toggle')?.focus({ preventScroll: true });
        },
      );
      toggle.classList.add("tree-toggle");
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.hidden = !levels.hasChildren(c);
      const eye = tool(shown ? "eye" : "hidden", (shown ? "Hide " : "Show ") + c.name + " on map", () => {
        if (shown) {
          hidden.add(c.id);
          open.delete(c.id);
        } else hidden.delete(c.id);
        if (active === c.id) {
          active = undefined;
          group = undefined;
        }
        redraw("all");
        tree.querySelector('[data-layer="' + CSS.escape(c.id) + '"] .eye-toggle')?.focus({ preventScroll: true });
      });
      eye.classList.add("eye-toggle");
      const soloed = shown && hidden.size === model.contexts.length - 1;
      const solo = tool("solo", soloed ? "Exit solo" : "Solo " + c.name, () => {
        if (soloed) return showAll();
        hidden.clear();
        for (const other of model.contexts) if (other !== c) hidden.add(other.id);
        frame(c.id);
      });
      solo.classList.add("solo");
      pressed(solo, soloed);
      const outstanding =
        model.terms.some((t) => t.context === c.id && changeKind(t, changed.get(t.id))) ||
        app.past?.uncommitted.some((v) => v.kind === "term-removed" && v.context === c.id);
      tree.append(
        h(
          "div",
          {
            class: ["tree-branch", !shown && "muted-layer"],
            dataset: { layer: c.id },
          },
          h(
            "div",
            { class: ["tree-row", active === c.id && "selected"] },
            toggle,
            h(
              "button",
              {
                class: "tree-name",
                title: "Fit " + c.name,
                onclick: () => visit(c.id),
              },
              c.name,
              outstanding
                ? h("span", {
                    class: "pending-dot",
                    title: "Contains proposals, deprecations or local edits",
                  })
                : null,
            ),
            solo,
            eye,
          ),
          expanded ? levels.children(c, currentTerm(), active === c.id ? group : undefined) : null,
        ),
      );
    }
    tree.scrollTop = scroll;
  }
  function showAll() {
    hidden.clear();
    redraw("all");
  }
  function visit(context, sub) {
    inspect(
      {
        context,
        group: sub,
      },
      true,
    );
  }
  function inspect(next, fit, record = true) {
    if (!ix.contextsById.has(next.context)) return;
    mobile.close();
    if (mobile.compact() && root.classList.contains("maximized")) mobile.restore();
    if (record && (next.context !== area?.context || next.group !== area?.group)) {
      trail.splice(++cursor, trail.length, {
        term: selected,
        area: next,
        review: false,
        category,
      });
    }
    area = next;
    levels.openContext(ix.contextsById.get(next.context));
    if (next.group) levels.showGroup(next.context, next.group);
    active = next.context;
    group = next.group;
    pane = "term";
    info.hidden = false;
    drawInfo();
    if (fit) frame(next.context, next.group);
    else redraw("keep");
    levels.reveal();
  }
  function frame(context, sub) {
    if (mobile.compact() && root.classList.contains("maximized")) mobile.restore();
    workspace.level = "terms";
    hidden.delete(context);
    open.add(context);
    levels.openContext(ix.contextsById.get(context));
    if (sub) {
      levels.showGroup(context, sub);
      workspace.collapsed.delete(groupKey(context, sub));
    } else if (automatic && mobile.compact() && area?.context === context) {
      // A whole context on a phone seldom leaves room to read individual terms.
      const names = ix.contextsById.get(context).groups;
      if (names.length) workspace.level = "groups";
      for (const name of names) workspace.collapsed.add(groupKey(context, name));
    }
    active = context;
    group = sub;
    redraw({
      context,
      terms: sub
        ? new Set(model.terms.filter((t) => t.context === context && t.group === sub).map((t) => t.id))
        : undefined,
    });
  }
  search.addEventListener("input", drawNav);
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      search.value = "";
      drawNav();
      search.blur();
    }
    if (search.value.trim() && e.key === "Enter") tree.querySelector("button")?.click();
    if (e.key === "ArrowDown") tree.querySelector("button")?.focus();
  });
  let highlight = workspace.changes;
  const status = h("div", {
    class: "map-notice",
    role: "status",
    hidden: true,
  });
  const scaleName = h("span", { class: "scale-name" });
  const detailText = h("div", {
    class: "island zoom-definition",
    hidden: true,
  });
  root.append(status, detailText);
  function decorate() {
    mobile.context(active ? contextName(active) : model.name);
    const affected = new Set(lists.get(category)?.map((i) => i.term?.context));
    const changed = changesByTerm(app);
    const changedContexts = new Set(model.terms.filter((t) => changeKind(t, changed.get(t.id))).map((t) => t.context));
    for (const delta of app.past?.uncommitted ?? [])
      if (delta.kind === "term-removed") changedContexts.add(delta.context);
    const detail = workspace.level === "detail" && !area;
    const diff = highlight || detail;
    map.classList.toggle("show-changes", diff);
    map.classList.toggle(
      "focused",
      focused && !group && active === selected?.context && !!map.querySelector(".node.focus"),
    );
    root.dataset.level = workspace.level;
    scaleName.textContent = {
      domain: "Domain",
      groups: "Groups",
      terms: "Terms",
      detail: "Detail",
    }[workspace.level];
    for (const box of map.querySelectorAll(".model-context")) {
      const id = box.dataset.context;
      const match = pane === "review" && affected.has(id);
      box.classList.toggle("has-items", match);
      box.classList.toggle("changed", diff && changedContexts.has(id));
      box.classList.toggle("active-plot", active === id);
      const button = box.querySelector(".context-name");
      if (match) button.setAttribute("aria-description", "Contains " + category.toLowerCase());
      else button.removeAttribute("aria-description");
    }
    for (const node of map.querySelectorAll(".node")) {
      const id = node.dataset.node;
      const term = ix.termsById.get(id);
      const kind = term ? changeKind(term, changed.get(id)) : "";
      node.classList.toggle("changed", diff && !!kind);
      node.dataset.change = diff ? kind : "";
      node.classList.toggle("in-group", !!group && term?.context === active && term?.group === group);
    }
    map.classList.toggle("group-mode", !!group);
    const groupContext = area?.context ?? selected?.context;
    for (const border of map.querySelectorAll(".context-border"))
      border.classList.toggle("selected", border.dataset.border === groupContext);
    for (const plot of map.querySelectorAll(".model-context")) {
      for (const region of plot.querySelectorAll(".terrace")) {
        region.classList.toggle(
          "selected",
          plot.dataset.context === groupContext && region.dataset.group === (area ? area.group : selected?.group),
        );
      }
    }
    for (const border of map.querySelectorAll(".group-border")) {
      border.classList.toggle(
        "selected",
        border.dataset.parent === groupContext && border.dataset.group === (area ? area.group : selected?.group),
      );
    }
    status.hidden = !diff;
    status.replaceChildren(
      h("span", { class: "key-added" }, "+ Added"),
      h("span", { class: "key-amended" }, "~ Changed"),
      h("span", { class: "key-removed" }, "− Removed"),
      h("span", { class: "key-proposed" }, "Proposed"),
      h("span", {}, "Deprecated"),
    );
    detailText.hidden = !detail || !selected || !open.has(selected.context) || hidden.has(selected.context);
    if (!detailText.hidden)
      detailText.replaceChildren(
        h("strong", {}, selected.name),
        h(
          "p",
          {},
          prose(app, {
            ...selected,
            definition: selected.definition.split(" Proposed:")[0],
          }),
        ),
      );
  }
  function redraw(destination, protect = false) {
    if (destination !== "keep") {
      manualScale = undefined;
      protectAfterFit = protect;
    }
    camera.aim(destination);
    noLayers.hidden = hidden.size !== model.contexts.length;
    drawNav();
    renderMap(currentTerm());
  }
  function choose(term, reviewing = false, record = true) {
    mobile.close();
    if (mobile.compact() && root.classList.contains("maximized")) mobile.restore();
    if (
      record &&
      (area ||
        trail[cursor]?.term !== term ||
        reviewing !== trail[cursor]?.review ||
        (reviewing && trail[cursor]?.category !== category))
    ) {
      trail.splice(++cursor, trail.length, {
        term,
        review: reviewing,
        category,
      });
    }
    workspace.level = "terms";
    if (selected?.context !== term.context) {
      if (selected && open.size === 1 && reviewing) open.delete(selected.context);
      if (!levels.showTerms) expandedNav.clear();
    }
    area = undefined;
    if (term.group) workspace.collapsed.delete(groupKey(term.context, term.group));
    active = term.context;
    group = undefined;
    selected = term;
    levels.openContext(ix.contextsById.get(active));
    hidden.delete(active);
    open.add(active);
    pane = reviewing ? "review" : "term";
    info.hidden = false;
    drawInfo();
    redraw("selection");
    levels.reveal();
  }
  function drawReview() {
    if (!lists.size) return h("p", {}, "Nothing is waiting for review.");
    const picker = h(
      "select",
      { "aria-label": "Review category" },
      [...lists].map(([key, items]) =>
        h(
          "option",
          {
            value: key,
            selected: category === key,
          },
          key + " (" + items.length + ")",
        ),
      ),
    );
    picker.addEventListener("change", () => {
      category = picker.value;
      if (category === "Working copy") {
        highlight = workspace.changes = true;
        pressed(changes, true);
        redraw("keep");
      }
      offsets.delete(category);
      review = lists.get(category)[0];
      if (review.term) choose(review.term, true);
      else {
        const delta = review.changes?.[0];
        drawInfo();
        if (delta?.kind === "term-removed" && ix.contextsById.has(delta.context)) frame(delta.context);
      }
    });
    return frag(
      h("label", { class: "category-picker" }, picker, icon("down")),
      h(
        "div",
        { class: "review-queue" },
        lists.get(category).map((item) => {
          const { term, finding } = item;
          const delta = item.changes?.[0];
          const name =
            term?.name ?? finding?.code ?? (delta && "name" in delta ? delta.name + " (removed)" : "Finding");
          const current = review === item;
          const select = h(
            "button",
            {
              class: "queue-select",
              "aria-expanded": String(current),
              onclick: () => {
                if (review === item) {
                  if (mobile.compact() && !root.classList.contains("maximized")) {
                    mobile.expand();
                    return;
                  }
                  review = undefined;
                  drawInfo();
                  return;
                }
                offsets.delete(category);
                review = item;
                if (term) choose(term, true);
                else {
                  drawInfo();
                  if (delta?.kind === "term-removed" && ix.contextsById.has(delta.context)) {
                    highlight = workspace.changes = true;
                    pressed(changes, true);
                    frame(delta.context);
                  }
                }
              },
            },
            icon(current ? "down" : "next"),
            h("strong", {}, name),
            term ? h("small", {}, contextName(term.context)) : null,
          );
          return h(
            "article",
            { class: ["queue-row", current && "current"] },
            select,
            current
              ? term?.status === "proposed" && (category === "Proposed terms" || category === "Working copy")
                ? frag(proposalBody(app, term, true), impact(app, term, term === linked, item.changes))
                : h(
                    "div",
                    { class: "proposal-body" },
                    finding ? h("p", {}, finding.message) : null,
                    !term
                      ? item.changes?.map((c, i) =>
                          changeLine(app, c, {
                            committed: false,
                            key: "removed-" + i,
                          }),
                        )
                      : null,
                    term ? frag(replacement(app, term), h("p", { class: "definition" }, prose(app, term))) : null,
                    term ? impact(app, term, term === linked, item.changes) : null,
                    h(
                      "div",
                      { class: "proposal-actions" },
                      term ? h("a", { href: termHref(term.id) }, "Open term →") : null,
                      sourceRef(
                        app,
                        term?.source ??
                          (finding?.file
                            ? {
                                file: finding.file,
                                line: finding.line,
                              }
                            : null),
                        { label: "Source" },
                      ),
                    ),
                  )
              : null,
          );
        }),
      ),
    );
  }
  function drawInfo() {
    root.dataset.selection = area || selected ? selectionParams().toString() : "";
    timeline.select(currentTerm());
    root.classList.toggle("area-selected", !!area);
    root.classList.toggle("without-term", !currentTerm());
    if (area && root.classList.contains("show-time")) {
      root.classList.remove("show-time");
      root.querySelector('[title="Term timeline"]')?.setAttribute("aria-expanded", "false");
    }
    const max = root.classList.contains("maximized");
    const grow = tool(max ? "restore" : "maximize", max ? "Restore panel" : "Expand panel to full screen", () => {
      root.classList.toggle("maximized");
      const full = root.classList.contains("maximized");
      grow.replaceChildren(icon(full ? "restore" : "maximize"));
      rename(grow, full ? "Restore panel" : "Expand panel to full screen");
      nav.inert = map.inert = bar.inert = full;
      root.dispatchEvent(new Event("dismisspreview"));
      if (mobile.compact()) info.querySelector(".info-body")?.scrollTo(0, 0);
      if (!full) camera.refit();
    });
    const close = tool("close", "Hide panel", () => {
      if (root.classList.contains("maximized")) grow.click();
      info.hidden = true;
      drawRail();
      if (mobile.compact()) camera.refit();
      else camera.fit("all");
    });
    inspector.dataset.pane = pane;
    const parentId = area?.context ?? selected?.context;
    const locateContext = () =>
      h(
        "button",
        {
          class: "locate-selected",
          onclick: () => visit(parentId),
        },
        icon("target"),
        contextName(parentId),
      );
    const phoneLocate = pane === "term" && (area ? area.group : selected) ? locateContext() : null;
    phoneLocate?.classList.add("phone-only", "phone-locate");
    let content;
    if (pane === "review") content = drawReview();
    else if (pane === "history") content = historyView(app);
    else if (area) content = frag(area.group ? locateContext() : null, areaDetails(app, area, visit));
    else
      content = selected
        ? frag(locateContext(), termView(app, selected.id), impact(app, selected, selected === linked))
        : h("p", {}, "Select a term on the map.");
    const back = tool("back", area || trail[cursor - 1]?.area ? "Previous selection" : "Previous term", () =>
      navigate(-1),
    );
    const forward = tool("forward", area || trail[cursor + 1]?.area ? "Next selection" : "Next term", () =>
      navigate(1),
    );
    back.disabled = cursor <= 0;
    forward.disabled = cursor >= trail.length - 1;
    const link = tool("link", "Copy link to selection", () => void copySelection());
    link.disabled = !selected && !area;
    const list = lists.get(category) ?? [];
    const queue =
      pane === "review" && review
        ? h(
            "button",
            {
              class: "phone-queue",
              onclick: mobile.expand,
            },
            category + " · " + (list.indexOf(review) + 1) + " of " + list.length,
            icon("next"),
          )
        : null;
    const body = h(
      "div",
      { class: "info-body" },
      h(
        "div",
        { class: "inspect-actions" },
        back,
        forward,
        queue,
        phoneLocate,
        h("span", {}, area ? "" : (selected?.name ?? "")),
        link,
      ),
      content,
    );
    if (pane === "review") {
      const key = category;
      body.addEventListener("scroll", () => {
        if (body.isConnected) offsets.set(key, body.scrollTop);
      });
    }
    info.replaceChildren(h("div", { class: "info-heading" }, h("h2", {}, panes[pane]), grow, close), body);
    drawRail();
    decorate();
    const row = body.querySelector(".queue-row.current");
    if (row)
      requestAnimationFrame(() => {
        if (body.isConnected && !mobile.compact())
          body.scrollTop =
            offsets.get(category) ??
            Math.max(0, Math.min(row.offsetTop - 45, row.offsetTop + row.offsetHeight - body.clientHeight));
      });
  }
  function navigate(step) {
    const item = trail[cursor + step];
    if (!item) return;
    cursor += step;
    if (item.area) {
      inspect(item.area, true, false);
      return;
    }
    if (item.review) {
      const match = [...lists].find(
        ([key, items]) => key === item.category && items.some((entry) => entry.term === item.term),
      );
      if (match) {
        category = match[0];
        review = match[1].find((entry) => entry.term === item.term);
      }
    }
    choose(item.term, item.review, false);
  }
  function selectionParams() {
    const params = new URLSearchParams({
      ...(area
        ? {
            context: area.context,
            group: area.group ?? "",
          }
        : { term: selected.id }),
      bundle: workspace.bundle ? "1" : "0",
      panel: pane,
      focus: focused ? "1" : "0",
      changes: highlight ? "1" : "0",
    });
    if (pane === "review") params.set("category", category);
    return params;
  }
  async function copySelection() {
    if (!selected && !area) return;
    const params = selectionParams();
    if (!area && linked === selected) {
      for (const key of ["why", "decision"]) if (query.get(key)) params.set(key, query.get(key));
    }
    const hash = "#/explore?" + params;
    const address = location.protocol === "file:" ? hash : location.href.split("#")[0] + hash;
    try {
      await navigator.clipboard.writeText(address);
      const msg = h(
        "div",
        {
          class: "island copy-feedback",
          role: "status",
        },
        location.protocol === "file:" ? "Copied route for this model" : "Link copied",
      );
      inspector.append(msg);
      setTimeout(() => msg.remove(), 1900);
    } catch {
      info.querySelector(".copy-field")?.remove();
      const field = h("input", {
        class: "copy-field",
        value: address,
        readonly: true,
        "aria-label": "Copy this link",
      });
      info.querySelector(".inspect-actions")?.after(field);
      field.select();
    }
  }
  function drawRail() {
    rail.replaceChildren(
      ...["review", "term", "history"].map((id) => {
        const button = tool(id, panes[id], () => {
          if (pane === id && !info.hidden) {
            info.querySelector('[title="Hide panel"]')?.click();
            return;
          }
          const closed = info.hidden;
          info.hidden = false;
          pane = id;
          if (id === "review" && review?.term) choose(review.term, true);
          else {
            drawInfo();
            if (closed) camera.refit();
          }
        });
        if (pane === id) button.classList.add("last-pane");
        if (pane === id && !info.hidden) button.append(panes[id]);
        pressed(button, pane === id && !info.hidden);
        return button;
      }),
    );
  }
  root.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || !(event.target instanceof Element)) return;
    const link = event.target.closest("a")?.getAttribute("href");
    if (!link?.startsWith("#/")) return;
    const [kind, ...parts] = link.slice(2).split("?")[0].split("/").map(decodeURIComponent);
    if (kind === "term") {
      const term = ix.termsById.get(parts.join("/"));
      if (term) {
        event.preventDefault();
        choose(term);
      }
    } else if (kind === "context") {
      event.preventDefault();
      visit(parts[0], new URLSearchParams(link.split("?")[1]).get("group") || undefined);
    } else if (kind === "history") {
      event.preventDefault();
      pane = "history";
      drawInfo();
      const at = new URLSearchParams(link.split("?")[1]).get("at");
      if (at) info.querySelector("#" + CSS.escape(at))?.scrollIntoView({ block: "nearest" });
    }
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("maximized"))
      info.querySelector('[title="Restore panel"]')?.click();
  });
  root.addEventListener("pastready", () => {
    lists = reviewLists(app);
    if (!lists.has(category)) category = [...lists.keys()][0];
    review =
      lists.get(category)?.find((i) => i.term === review?.term && i.finding === review?.finding) ??
      lists.get(category)?.[0];
    if (lists.has("Working copy") && linked && (!query.has("category") || query.get("category") === "Working copy")) {
      const item = lists.get("Working copy")?.find((i) => i.term === linked);
      if (item && !area && selected === linked) {
        category = "Working copy";
        review = item;
        if (!query.has("panel") || query.get("panel") === "review") {
          pane = "review";
          if (cursor === 0)
            trail[0] = {
              term: selected,
              review: true,
              category,
            };
          if (!query.has("focus")) {
            focused = true;
            pressed(focusMode, true);
          }
        }
      }
    }
    drawInfo();
    drawNav();
    if (app.past?.uncommitted.length)
      redraw(camera.ready() ? "keep" : workspace.level === "domain" ? "all" : "selection");
  });
  root.addEventListener("findterm", () => {
    if (root.classList.contains("maximized")) info.querySelector('[title="Restore panel"]')?.click();
    if (nav.classList.contains("folded") && !mobile.compact()) collapseNav.click();
  });
  const fit = tool("fit", "Fit visible contexts", () => {
    group = undefined;
    drawNav();
    decorate();
    camera.fit("all");
  });
  const edges = tool(
    "edges",
    "Edges",
    () => {
      const off = map.classList.toggle("edges-off");
      pressed(edges, !off);
      labels.disabled = off;
    },
    "Edges",
  );
  pressed(edges, true);
  const labels = h(
    "select",
    { "aria-label": "Relationship labels" },
    h("option", { value: "focus" }, "Selected"),
    h("option", { value: "hover" }, "On hover"),
    h("option", { value: "all" }, "All"),
    h("option", { value: "none" }, "None"),
  );
  labels.addEventListener("change", () => {
    const value = labels.value;
    if (value !== "focus" && value !== "all" && value !== "hover" && value !== "none") return;
    const previous = workspace.labels;
    workspace.labels = value;
    map.dataset.labels = labels.value;
    if ((previous === "hover" || previous === "all") && (value === "hover" || value === "all")) return;
    redraw("keep");
  });
  const changes = tool(
    "changes",
    "Changes",
    () => {
      highlight = workspace.changes = !highlight;
      pressed(changes, highlight);
      decorate();
      redraw("keep");
    },
    "Changes",
  );
  pressed(changes, highlight);
  const focusMode = tool(
    "focus",
    "Focus",
    () => {
      focused = !focused;
      pressed(focusMode, focused);
      decorate();
    },
    "Focus",
  );
  pressed(focusMode, focused);
  const zoomSetting = h("input", {
    type: "checkbox",
    checked: true,
    onchange: () => {
      automatic = zoomSetting.checked;
    },
  });
  const miniSetting = h("input", {
    type: "checkbox",
    checked: true,
    onchange: () => root.classList.toggle("no-mini", !miniSetting.checked),
  });
  const borderSetting = h("input", {
    type: "checkbox",
    checked: true,
    onchange: () => map.classList.toggle("no-borders", !borderSetting.checked),
  });
  const bundleSetting = h("input", {
    type: "checkbox",
    checked: workspace.bundle,
    onchange: () => {
      workspace.bundle = bundleSetting.checked;
      redraw("keep");
    },
  });
  const settings = h(
    "div",
    {
      class: "island atlas-settings",
      hidden: true,
    },
    h("label", {}, zoomSetting, "Automatic zoom levels"),
    h("p", {}, "Zoom in to reveal more detail. Small zoom changes preserve manual folds."),
    h("label", {}, miniSetting, "Show minimap when zoomed in"),
    h("label", {}, borderSetting, "Show context borders"),
    h("label", {}, bundleSetting, "Bundled Relations"),
    h("p", {}, h("a", { href: "#/overview" }, "Context Map"), " · ", h("a", { href: "#/verbs" }, "Verbs")),
  );
  root.append(settings);
  const help = h(
    "div",
    {
      class: "island atlas-help",
      hidden: true,
    },
    h("strong", {}, "Moving around"),
    h("p", {}, "Drag or scroll to pan. Pinch or hold Ctrl while scrolling to zoom. Double-click to zoom in."),
    h(
      "p",
      {},
      "Choose a heading for details. Use + or − beside it to expand or collapse its contents. The eye hides a context.",
    ),
    h(
      "p",
      {},
      "Blue outlines mark contexts. Ochre dashes divide groups. Select an arrow on a path to see connected terms beyond the screen. Turn off Bundled Relations in Map preferences to follow individual relations.",
    ),
    h("p", {}, "Select the square beside a context to show only that context. Drag on the minimap to travel."),
    h(
      "p",
      {},
      "Changes compares the working copy with Git. Dotted outlines mark proposals. A blue dot in the list marks a context with items to check.",
    ),
    h("p", {}, "Hover over a timeline point to see what changed. Click to keep it open. Escape closes it."),
    h("p", {}, "Use / to find a term. With the map focused, use the arrow keys, +, − or 0 to fit."),
  );
  root.append(help);
  root.addEventListener("pointerdown", (event) => {
    if (
      !mobile.compact() &&
      event.target instanceof Element &&
      !event.target.closest(".atlas-help,.atlas-settings,.map-tools")
    )
      help.hidden = settings.hidden = true;
  });
  controls.append(
    tool("minus", "Zoom out", () => camera.zoom(1 / 1.25)),
    percent,
    tool("plus", "Zoom in", () => camera.zoom(1.25)),
    fit,
    scaleName,
    h("i"),
    tool("expand", "Expand all visible contexts", () => {
      workspace.level = "terms";
      for (const c of model.contexts) if (!hidden.has(c.id)) open.add(c.id);
      setGroupsCollapsed(false);
      group = area?.group;
      redraw("all", true);
    }),
    tool("collapse", "Collapse all contexts", () => {
      workspace.level = "domain";
      open.clear();
      group = undefined;
      redraw("all", true);
    }),
    h("i"),
    edges,
    h("label", { class: "label-picker" }, icon("labels"), "Labels", labels, icon("down")),
    h("i"),
    focusMode,
    changes,
    timeline.toggle,
    h("i"),
    tool("settings", "Map preferences", () => {
      help.hidden = true;
      settings.hidden = !settings.hidden;
    }),
    tool("help", "Map controls", () => {
      settings.hidden = true;
      help.hidden = !help.hidden;
    }),
  );
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") settings.hidden = help.hidden = true;
  });
  const mobile = mobileMap(
    root,
    timeline.toggle,
    camera.refit,
    () => {
      if (area) frame(area.context, area.group);
      else if (selected) choose(selected, pane === "review", false);
      else camera.fit("all");
    },
    camera.zoom,
    () => {
      rename(collapseNav, "Collapse navigation");
      if (workspace.level === "domain") redraw("all");
    },
    levels.reveal,
  );
  const grip = h("div", {
    class: "resize-grip",
    role: "separator",
    tabindex: 0,
    "aria-orientation": "vertical",
    "aria-label": "Resize information panel",
  });
  inspector.append(grip);
  function resize(w) {
    const pixels = Math.max(342, Math.min(w, innerWidth * 0.46, 720));
    inspector.style.setProperty("--manual-width", pixels + "px");
    grip.setAttribute("aria-valuenow", String(Math.round(pixels)));
  }
  grip.addEventListener("pointerdown", (e) => grip.setPointerCapture(e.pointerId));
  grip.addEventListener("pointermove", (e) => {
    if (grip.hasPointerCapture(e.pointerId)) resize(inspector.getBoundingClientRect().right - e.clientX);
  });
  grip.addEventListener("lostpointercapture", camera.refit);
  grip.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      resize(info.clientWidth + (e.key === "ArrowLeft" ? 24 : -24));
      camera.refit();
    }
  });
  if (query.get("panel") === "history") pane = "history";
  try {
    const saved = new URLSearchParams(sessionStorage.getItem(storageKey) ?? "");
    const level = saved.get("level");
    const savedTerm = ix.termsById.get(saved.get("term") ?? "");
    if (!linked && !fromLink && savedTerm) {
      cursor = 0;
      selected = savedTerm;
      const mode = saved.get("panel");
      if (mode === "term" || mode === "review" || mode === "history") pane = mode;
      const key = saved.get("category");
      if (key && lists.has(key)) category = key;
      review = lists.get(category)?.find((i) => i.term === selected) ?? lists.get(category)?.[0];
      trail[0] = {
        term: selected,
        review: pane === "review",
        category,
      };
    }
    if (
      saved.get("term") === (selected?.id ?? "") &&
      Number(saved.get("width")) === innerWidth &&
      Number(saved.get("height")) === innerHeight &&
      (level === "domain" || level === "groups" || level === "terms" || level === "detail")
    ) {
      info.hidden = saved.get("closed") === "1";
      workspace.level = level;
      if (!query.has("bundle")) bundleSetting.checked = workspace.bundle = saved.get("bundle") !== "0";
      const folds = JSON.parse(saved.get("collapsed") ?? "[]");
      if (Array.isArray(folds)) {
        for (const key of folds) if (typeof key === "string") workspace.collapsed.add(key);
      }
      if (!linked && saved.get("context") && ix.contextsById.has(saved.get("context"))) {
        area = {
          context: saved.get("context"),
          group: saved.get("group") || undefined,
        };
        group = area.group;
        trail[0] = {
          area,
          term: selected,
          review: false,
          category,
        };
      }
      active = saved.get("active") || selected?.context;
      expandedNav.clear();
      if (active) expandedNav.add(active);
      zoomSetting.checked = automatic = saved.get("auto") !== "0";
      if (!query.has("focus")) {
        focused = saved.get("focus") === "1";
        pressed(focusMode, focused);
      }
      if (!query.has("changes")) {
        highlight = workspace.changes = saved.get("changes") === "1";
        pressed(changes, highlight);
      }
      if (saved.get("sideWidth")) resize(parseFloat(saved.get("sideWidth")));
      open.clear();
      for (const id of saved.get("open")?.split(",") ?? []) if (ix.contextsById.has(id)) open.add(id);
      for (const id of saved.get("hidden")?.split(",") ?? []) if (ix.contextsById.has(id)) hidden.add(id);
      camera.restore({
        x: Number(saved.get("x")),
        y: Number(saved.get("y")),
        scale: Number(saved.get("scale")),
      });
    }
  } catch {}
  if (fromLink) {
    cursor = 0;
    const sub = query.get("group") ?? "";
    inspect(
      {
        context: fromLink.id,
        group: fromLink.groups.includes(sub) ? sub : undefined,
      },
      true,
      false,
    );
    trail[0] = {
      term: selected,
      area,
      review: false,
      category,
    };
    return root;
  }
  if (selected) levels.showGroup(selected.context, selected.group);
  drawInfo();
  redraw(workspace.level === "domain" ? "all" : "selection");
  levels.reveal();
  return root;
}
