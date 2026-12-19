import { slug } from "@clarity/model";
import { h, frag } from "../dom.ts";
import { navigationLevels } from "./explore-navigation.js";
import { areaDetails } from "./explore-details.js";
import { mobileMap } from "./explore-mobile.js";
import { mapTimeline } from "./explore-timeline.js";
import { termOptions } from "./term-folds.js";
import { exploreMap, groupKey } from "./explore-layout.js";
import { changeKind, changesByTerm, impact } from "./explore-changes.js";
import { changeLine } from "../changes.ts";
import { termHref } from "../graphs.ts";
import { plural, sentence, prose, sourceRef, replacement } from "../ui.ts";
import { proposalBody, relationDetails, termView } from "./reading.js";
import { historyView } from "../views/history.ts";
import { icon, tool } from "./explore-icons.js";
import { pageHref, viewSwitch } from "../view-switch.ts";
import { mapGraphics } from "./explore-graphics.js";
import { mapFps } from "./explore-fps.ts";
import { mapCamera } from "./explore-camera.js";
import { picker } from "./explore-picker.js";
import { animated, setAnimated, foldAnimation, traceEdge, flowEdge } from "./explore-motion.ts";
import { installTips } from "./explore-tips.js";
import { isTyping, mapDialogs } from "./explore-shortcuts.ts";
import { stepFrom } from "../order.ts";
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
export function exploreView(app, fromPage) {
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
  let reviewingProposal = false;
  let review = lists.get(category)?.find((item) => item.term === linked && linked) ?? lists.get(category)?.[0];
  const historyOnly = query.get("panel") === "history" && !linked;
  let selected = whole || fromLink || historyOnly ? undefined : (linked ?? review?.term ?? model.terms[0]);
  let pane =
    whole || query.get("panel") === "term" || (linked && linked !== review?.term)
      ? "term"
      : lists.size
        ? "review"
        : "term";
  if (query.get("panel") === "history") pane = "history";
  let focused = query.get("focus") !== "0" && (pane === "review" || query.get("focus") === "1");
  const mode = picker("levels", "Level of detail", [
    { value: "auto", text: "Auto" },
    { value: "domain", text: "Domain" },
    { value: "groups", text: "Group" },
    { value: "terms", text: "Terms" },
  ]);
  const hiddenStyle = picker(null, "Hidden contexts", [
    { value: "ghosts", text: "Ghosts" },
    { value: "remove", text: "Remove" },
  ]);
  const hiddenStyleKey = "clarity:hidden-style:" + model.name;
  try {
    if (sessionStorage.getItem(hiddenStyleKey) === "remove") hiddenStyle.value = "remove";
  } catch {}
  hiddenStyle.addEventListener("change", () => {
    try {
      sessionStorage.setItem(hiddenStyleKey, hiddenStyle.value);
    } catch {}
    redraw("keep");
  });
  const automatic = () => mode.value === "auto";
  let manualScale;
  let area;
  // The Relations of the path a person selected, when the Selection is a Relation.
  let related;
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
    "aria-label": "Geographic Map View. Use WASD to pan, minus and equals to zoom, or question mark for shortcuts.",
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
      "data-tip": "Reset to 100%",
      "aria-label": "Reset zoom to 100%",
      onclick: () => camera.zoomTo(1),
    },
    "100%",
  );
  // Equal distances on the slider give equal proportional changes in scale.
  const slider = h("input", {
    type: "range",
    "aria-valuetext": "100%",
    min: -464,
    max: 200,
    step: 1,
    value: 0,
    "aria-label": "Map zoom",
  });
  const zoomControl = h("div", { class: "zoom-control" }, slider, percent);
  slider.addEventListener("input", () => camera.zoomTo(2 ** (slider.valueAsNumber / 100)));
  function setZoom(scale, targetScale) {
    const label = Math.round(scale * 100) + "%";
    if (percent.textContent !== label) {
      percent.firstChild.data = label;
      slider.setAttribute("aria-valuetext", label);
    }
    const value = Math.round(100 * Math.log2(targetScale));
    if (slider.valueAsNumber !== value) slider.valueAsNumber = value;
  }
  const storageKey = "clarity:explore:" + model.name + ":" + location.hash;
  const camera = mapCamera(root, map, setZoom, semantic, (pos) => {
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
          mode: mode.value,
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
  installTips(root);
  const animation = foldAnimation();
  const fpsSetting = mapFps(root);
  const graphics = mapGraphics(root, map);
  inspector.append(rail, info);
  info.hidden = whole;
  // Showing or hiding a panel leaves the map where the reader put it. On a small
  // screen a panel covers most of the map, so the Selection is brought back into view.
  const settle = () => (mobile.compact() ? camera.refit() : camera.stay());
  const timeline = mapTimeline(app, root, settle);
  bar.append(timeline.strip, controls);
  const open = new Set(active ? [active] : []);
  const hidden = new Set();
  const hiddenGroups = new Set();
  const hiddenTerms = new Set();
  const hiddenRelations = new Set();
  let soloSelection;
  const selectionScales = [];
  const relationKey = ({ term, index }) => `${term}:${index}`;
  function visibilitySelection() {
    if (related) {
      const relations = related.map(({ term, relation }) =>
        relationKey({ term: term.id, index: term.relations.indexOf(relation) }),
      );
      const terms = new Set(related.flatMap(({ term, relation }) => [term.id, relation.target]));
      const contexts = new Set(
        related.flatMap(({ term, relation }) => [term.context, ix.termsById.get(relation.target)?.context]),
      );
      return { key: JSON.stringify(relations.toSorted()), relations, terms, contexts };
    }
    if (area?.group) return { key: groupKey(area.context, area.group), group: area.group, context: area.context };
    if (area) return { key: area.context, context: area.context };
    if (selected) return { key: selected.id, term: selected.id, group: selected.group, context: selected.context };
    return undefined;
  }
  function contextHidden(context) {
    if (soloSelection)
      return soloSelection.contexts ? !soloSelection.contexts.has(context) : context !== soloSelection.context;
    return hidden.has(context);
  }
  function groupHidden(context, name) {
    if (!soloSelection) return hiddenGroups.has(groupKey(context, name));
    return (
      Boolean(soloSelection.term || soloSelection.group) &&
      (soloSelection.context !== context || (soloSelection.group ?? "") !== name)
    );
  }
  const views = [];
  function rememberView() {
    if (!camera.ready()) return;
    views.push({
      position: camera.position(),
      open: new Set(open),
      collapsed: new Set(workspace.collapsed),
      level: workspace.level,
    });
    previousView.hidden = false;
  }
  const previousView = tool("back", "Previous map view", () => {
    const view = views.pop();
    if (!view) return;
    previousView.hidden = !views.length;
    open.clear();
    for (const id of view.open) open.add(id);
    workspace.collapsed = view.collapsed;
    workspace.level = view.level;
    manualScale = view.position.scale;
    camera.restore(view.position);
    if (related || area || selected) root.dispatchEvent(new Event("deselect"));
    redrawFolds();
  });
  previousView.hidden = true;
  const optionsKey = "clarity:term-options:" + model.name;
  const options = new Set();
  try {
    for (const key of JSON.parse(sessionStorage.getItem(optionsKey) ?? "[]"))
      if (Object.hasOwn(termOptions, key)) options.add(key);
  } catch {}
  const workspace = {
    get relationSelection() {
      return related ? visibilitySelection() : undefined;
    },
    get relationFocus() {
      return focused ? this.relationSelection : undefined;
    },
    options,
    expandedTerms: new Set(),
    toggleTerms(row) {
      if (row.unfolded) {
        workspace.expandedTerms.delete(row.key);
        if (row.revealed || row.items.some((item) => item.child.id === currentTerm()?.id)) {
          choose(row.items[0].parent);
          return;
        }
      } else {
        workspace.expandedTerms.add(row.key);
        for (const { child } of row.items) {
          open.add(child.context);
          workspace.collapsed.delete(groupKey(child.context, child.group));
        }
      }
      redrawFolds(options.has("compact") ? row.key : undefined);
    },
    graphics,
    get animation() {
      return animation.value;
    },
    open,
    contextHidden,
    groupHidden,
    termHidden(id) {
      if (soloSelection?.terms) return !soloSelection.terms.has(id);
      if (soloSelection) return !!soloSelection.term && soloSelection.term !== id;
      return hiddenTerms.has(id);
    },
    get soloingRelations() {
      return !!soloSelection?.relations;
    },
    relationHidden: (edge) => {
      const key = edge.relation && relationKey(edge.relation);
      if (soloSelection?.relations) return !soloSelection.relations.includes(key);
      return !soloSelection && hiddenRelations.has(key);
    },
    get ghosts() {
      return hiddenStyle.value === "ghosts";
    },
    get focused() {
      return focused && !related && (!!area || (!group && active === selected?.context));
    },
    labels: "focus",
    level: whole || historyOnly ? "domain" : "terms",
    changes: query.get("changes") === "1",
    get area() {
      return area;
    },
    collapsed: new Set(),
    bundle: query.get("bundle") !== "0",
    inspect(id, name) {
      rememberView();
      visit(id, name);
    },
    relate,
    place(world) {
      decorate();
      return camera.place(world);
    },
    toggle(id, name) {
      if (hidden.has(id)) return;
      if (name) {
        const key = groupKey(id, name);
        if (workspace.collapsed.has(key)) workspace.collapsed.delete(key);
        else workspace.collapsed.add(key);
      } else if (open.has(id)) open.delete(id);
      else {
        open.add(id);
        const names = ix.contextsById.get(id).groups;
        if (automatic() && workspace.level === "domain" && names.length > 1)
          for (const n of names) workspace.collapsed.add(groupKey(id, n));
      }
      // Keep the surrounding labels at their current size during a local fold.
      manualScale = camera.scale();
      redrawFolds();
    },
  };
  function setGroupsCollapsed(collapsed) {
    workspace.collapsed.clear();
    if (collapsed)
      for (const c of model.contexts) for (const name of c.groups) workspace.collapsed.add(groupKey(c.id, name));
  }
  const renderMap = exploreMap(app, map, workspace);
  // Folds change only the map. Keep the navigation tree and its scroll position.
  function redrawFolds(anchor) {
    camera.aim("keep", anchor);
    renderMap(currentTerm());
  }
  const steps = ["domain", "groups", "terms", "detail"];
  function applyLevel() {
    workspace.expandedTerms.clear();
    const scale = camera.scale();
    const level = automatic() ? steps[[0.35, 0.7, 1.55].filter((t) => scale >= t).length] : mode.value;
    manualScale = undefined;
    workspace.level = level;
    open.clear();
    if (level !== "domain") {
      for (const c of model.contexts) if (level !== "groups" || c.groups.length) open.add(c.id);
    }
    setGroupsCollapsed(level === "groups");
    if (automatic() || workspace.relationFocus) keepSelection();
    redrawFolds();
  }
  // However far out the map is, the term or group a person selected stays unfolded.
  function keepSelection() {
    if (related) {
      for (const id of visibilitySelection().terms) {
        const t = ix.termsById.get(id);
        if (!t) continue;
        open.add(t.context);
        workspace.collapsed.delete(groupKey(t.context, t.group));
      }
      return;
    }
    const kept = area?.group ? area : !area && selected ? { context: selected.context, group: selected.group } : null;
    if (!kept || hidden.has(kept.context)) return;
    if (!open.has(kept.context))
      for (const name of ix.contextsById.get(kept.context).groups)
        workspace.collapsed.add(groupKey(kept.context, name));
    open.add(kept.context);
    if (kept.group) workspace.collapsed.delete(groupKey(kept.context, kept.group));
  }
  mode.addEventListener("change", applyLevel);
  const resetLevel = tool("reset", "Reset folds", applyLevel);
  function semantic(scale, previous) {
    if (!automatic()) return;
    const inward = scale > previous;
    // A manual fold survives one toolbar step in either direction, regardless
    // of how many wheel or pinch events make up the same change in scale.
    const manual = manualScale !== undefined;
    if (manualScale !== undefined && scale > manualScale / 1.32 && scale < manualScale * 1.32) return;
    // Separate entry and exit thresholds prevent flickering near a boundary.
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
          if (level === "groups" && !c.groups.length) continue;
          if (level === "groups" && !open.has(c.id))
            for (const name of c.groups) workspace.collapsed.add(groupKey(c.id, name));
          open.add(c.id);
        }
        if (level !== "groups") setGroupsCollapsed(false);
      }
    } else {
      // Zooming out folds everything except what the reader selected.
      if (level === "domain") open.clear();
      else for (const c of model.contexts) if (!c.groups.length) open.delete(c.id);
      setGroupsCollapsed(true);
      keepSelection();
    }
    workspace.level = level;
    redrawFolds();
  }
  const mapSwitch = viewSwitch("map");
  const search = h("input", {
    type: "text",
    placeholder: "Filter",
    class: "explore-search",
    "aria-label": "Filter navigation",
    autocomplete: "off",
  });
  const tree = h("div", { class: "context-tree", id: "explore-tree" });
  const levels = navigationLevels(model, expandedNav, tree, currentTerm, visit, drawNav, query.get("nav"));
  // Going back and forward through what has been selected belongs with the rest of the navigation.
  const back = tool("back", "Previous term", () => navigate(-1));
  const forward = tool("forward", "Next term", () => navigate(1));
  back.classList.add("history-step");
  forward.classList.add("history-step");
  back.disabled = forward.disabled = true;
  const panelTitle = h("h2");
  const panelControls = h("div", { class: "panel-controls" });
  const infoHeading = h("div", { class: "info-heading" }, panelTitle, back, forward, panelControls);
  let infoBody;
  info.append(infoHeading);
  const collapseNav = tool("nav", "Collapse navigation", () => {
    const closed = nav.classList.toggle("folded");
    rename(collapseNav, closed ? "Show navigation" : "Collapse navigation");
    settle();
  });
  const restore = tool("eye", "Show all", showAll);
  const clearFilter = tool("close", "Clear filter", resetFilter);
  clearFilter.hidden = true;
  search.setAttribute("aria-keyshortcuts", "/");
  search.setAttribute("aria-controls", tree.id);
  function resetFilter() {
    search.value = "";
    drawNav();
    search.focus({ preventScroll: true });
  }
  nav.append(
    h(
      "div",
      { class: "atlas-brand" },
      h(
        "h1",
        { class: "atlas-title" },
        h("span", {}, model.name),
        h("span", { "aria-hidden": "true" }, model.name),
        h("span", { "aria-hidden": "true" }, model.name),
      ),
      mapSwitch.control,
      collapseNav,
    ),
    h(
      "div",
      { class: "nav-tools", role: "group", "aria-label": "Tree controls" },
      levels.control,
      levels.disclosure,
      restore,
      h("div", { class: "find-box" }, icon("filter"), search, clearFilter),
    ),
    tree,
  );
  function rename(button, label) {
    button.dataset.tip = label;
    button.setAttribute("aria-label", label);
  }
  function drawNav() {
    const q = search.value.trim().toLocaleLowerCase();
    clearFilter.hidden = !search.value;
    restore.hidden = !hidden.size && !hiddenGroups.size && !hiddenTerms.size && !hiddenRelations.size && !soloSelection;
    levels.updateDisclosure();
    const words = q.split(/\s+/);
    const matches = (...fields) => {
      const text = fields.join(" ").toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    };
    const terms = q
      ? model.terms.filter(
          (term) =>
            !contextHidden(term.context) &&
            matches(
              term.name,
              contextName(term.context),
              term.group,
              term.status,
              term.kind,
              ...term.avoid,
              ...term.renamedFrom.map((former) => former.name),
            ),
        )
      : [];
    const filter = q ? { terms: new Set(terms.map((term) => term.id)), matches } : null;
    const matchingContexts = new Set(terms.map((term) => term.context));
    const scroll = tree.scrollTop;
    tree.replaceChildren();
    const changed = changesByTerm(app);
    for (const c of model.contexts) {
      const shown = !contextHidden(c.id);
      const matchingChildren = matchingContexts.has(c.id) || (filter && c.groups.some((name) => matches(c.name, name)));
      if (filter && !matchingChildren && !matches(c.name)) continue;
      const expanded = shown && (filter ? matchingChildren : levels.hasChildren(c) && expandedNav.has(c.id));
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
      toggle.hidden = !!filter || !levels.hasChildren(c);
      toggle.disabled = !shown;
      const eye = tool(shown ? "eye" : "hidden", (shown ? "Hide " : "Show ") + c.name + " on map", () => {
        soloSelection = undefined;
        if (shown) hidden.add(c.id);
        else hidden.delete(c.id);
        updateVisibility();
        redraw("keep");
        tree.querySelector('[data-layer="' + CSS.escape(c.id) + '"] .eye-toggle')?.focus({ preventScroll: true });
      });
      eye.classList.add("eye-toggle");
      const soloed = soloSelection ? soloSelection.key === c.id : shown && hidden.size === model.contexts.length - 1;
      const solo = tool("solo", soloed ? "Exit solo" : "Solo " + c.name, () => {
        if (soloSelection?.key === c.id) {
          soloSelection = undefined;
          redraw("keep");
          return;
        }
        if (soloed) return showAll();
        soloSelection = undefined;
        hidden.clear();
        for (const other of model.contexts) if (other !== c) hidden.add(other.id);
        updateVisibility();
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
                disabled: !shown,
                "aria-description": outstanding ? "Contains proposals, deprecations or local edits" : null,
                onclick: () => visit(c.id),
              },
              h("span", { class: "tree-label" }, c.name),
              outstanding
                ? h("span", {
                    class: "pending-dot",
                    "aria-hidden": "true",
                  })
                : null,
            ),
            solo,
            eye,
          ),
          expanded ? levels.children(c, currentTerm(), active === c.id ? group : undefined, filter) : null,
        ),
      );
    }
    if (filter && !tree.childElementCount) tree.append(h("p", { class: "filter-empty", role: "status" }, "No matches"));
    tree.scrollTop = scroll;
  }
  function updateVisibility() {
    root.dispatchEvent(new Event("dismisspreview"));
    if (hidden.has(active)) active = group = undefined;
    if (hidden.has(review?.term?.context)) review = undefined;
    if (related?.some((r) => hidden.has(r.term.context) || hidden.has(r.relation.target?.split("/")[0])))
      related = undefined;
    if (hidden.has(area?.context ?? selected?.context)) {
      selected = area = undefined;
      if (pane === "term") info.hidden = true;
      root.classList.remove("show-time");
      root.querySelector('[data-tip="Term timeline"]')?.setAttribute("aria-expanded", "false");
    }
    drawInfo();
  }
  function clearVisibility() {
    hidden.clear();
    hiddenGroups.clear();
    hiddenTerms.clear();
    hiddenRelations.clear();
    soloSelection = undefined;
  }
  function showAll() {
    clearVisibility();
    updateVisibility();
    redraw("all");
  }
  function toggleSelectionVisibility() {
    const selection = visibilitySelection();
    if (!selection) return;
    const keys = selection.relations ?? [selection.key];
    const set = selection.relations
      ? hiddenRelations
      : selection.term
        ? hiddenTerms
        : selection.group
          ? hiddenGroups
          : hidden;
    const show = keys.every((key) => set.has(key));
    soloSelection = undefined;
    for (const key of keys)
      if (show) set.delete(key);
      else set.add(key);
    root.dispatchEvent(new Event("dismisspreview"));
    drawInfo();
    redraw("keep");
  }
  function soloSelected() {
    const selection = visibilitySelection();
    if (!selection && !soloSelection) return;
    soloSelection = soloSelection?.key === selection?.key ? undefined : selection;
    root.dispatchEvent(new Event("dismisspreview"));
    redraw("keep");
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
  function focusRelation() {
    const selection = visibilitySelection();
    if (!selection) return;
    keepSelection();
    redraw({ terms: selection.terms, relation: true });
  }

  function relate(ends, record = true) {
    const relations = ends
      .map(({ relation }) => {
        const term = ix.termsById.get(relation.term);
        return term?.relations[relation.index] && { term, relation: term.relations[relation.index] };
      })
      .filter(Boolean);
    if (!relations.length) return;
    selectionScales.length = 0;
    mobile.close();
    if (mobile.compact() && root.classList.contains("maximized")) mobile.restore();
    const same = (a, b) => a.term === b.term && a.relation === b.relation;
    if (record && !(related?.length === relations.length && related.every((r, i) => same(r, relations[i])))) {
      rememberView();
      trail.splice(++cursor, trail.length, {
        term: selected,
        area,
        related: ends,
        review: false,
        category,
      });
    }
    related = relations;
    pane = "term";
    info.hidden = false;
    drawInfo();
    focusRelation();
  }
  function inspect(next, fit, record = true) {
    if (hidden.has(next.context) || !ix.contextsById.has(next.context)) return;
    related = undefined;
    selectionScales.length = 0;
    if (soloSelection && soloSelection.key !== (next.group ? groupKey(next.context, next.group) : next.context))
      soloSelection = undefined;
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
    if (hidden.has(context)) return;
    if (mobile.compact() && root.classList.contains("maximized")) mobile.restore();
    if (automatic()) workspace.level = "terms";
    open.add(context);
    levels.openContext(ix.contextsById.get(context));
    if (sub) {
      levels.showGroup(context, sub);
      workspace.collapsed.delete(groupKey(context, sub));
    } else if (automatic() && mobile.compact() && area?.context === context) {
      // A whole context on a phone seldom leaves room to read individual terms.
      const names = ix.contextsById.get(context).groups;
      if (names.length) workspace.level = "groups";
      for (const name of names) workspace.collapsed.add(groupKey(context, name));
    }
    active = context;
    group = sub;
    redraw(areaBounds(context, sub));
  }
  function areaBounds(context, sub) {
    return {
      context,
      terms: sub
        ? new Set(model.terms.filter((t) => t.context === context && t.group === sub).map((t) => t.id))
        : undefined,
    };
  }
  search.addEventListener("input", () => {
    tree.scrollTop = 0;
    drawNav();
  });
  search.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    const match = tree.querySelector(".nav-term") ?? tree.querySelector(".group-name, .tree-name:not(:disabled)");
    if (search.value.trim() && e.key === "Enter") match?.click();
    if (e.key === "ArrowDown" && match) {
      e.preventDefault();
      match.focus();
    }
  });
  nav.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.defaultPrevented && search.value) {
      e.preventDefault();
      resetFilter();
    }
  });
  let highlight = workspace.changes;
  const status = h("div", {
    class: "map-notice",
    role: "status",
    hidden: true,
  });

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
    root.dataset.level = workspace.level;
    for (const box of map.querySelectorAll(".model-context")) {
      const id = box.dataset.context;
      const match = !hidden.has(id) && pane === "review" && affected.has(id);
      box.classList.toggle("has-items", match);
      box.classList.toggle("changed", diff && !hidden.has(id) && changedContexts.has(id));
      box.classList.toggle("active-plot", active === id);
      const button = box.querySelector(".context-name");
      button.setAttribute(
        "aria-description",
        button.dataset.tip + (match ? " · Contains " + category.toLowerCase() : ""),
      );
    }
    for (const node of map.querySelectorAll(".node")) {
      const id = node.dataset.node;
      const term = ix.termsById.get(id);
      const kind = term && !hidden.has(term.context) ? changeKind(term, changed.get(id)) : "";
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
    for (const edge of map.querySelectorAll(".edge.selectable")) {
      const chosen =
        !!related &&
        edge.relations.some((end) =>
          related.some((r) => r.term.id === end.relation.term && r.term.relations[end.relation.index] === r.relation),
        );
      edge.classList.toggle("chosen", chosen);
      edge.caption?.classList.toggle("chosen", chosen);
      flowEdge(edge, chosen || edge.classList.contains("hot"), edge.way ?? 0, edge.classList.contains("hot"));
      edge.setAttribute("aria-pressed", String(chosen));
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
    detailText.hidden = !detail || !selected || !map.querySelector(".node.focus:not(.ghost)");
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
  function redraw(destination) {
    if (destination !== "keep") manualScale = undefined;
    camera.aim(destination);
    noLayers.hidden = !model.contexts.every((context) => contextHidden(context.id));
    drawNav();
    renderMap(currentTerm());
  }
  function choose(term, reviewing = false, record = true) {
    if (hidden.has(term.context)) return;
    related = undefined;
    selectionScales.length = 0;
    if (soloSelection && soloSelection.key !== term.id) soloSelection = undefined;
    mobile.close();
    if (mobile.compact() && root.classList.contains("maximized")) mobile.restore();
    if (
      record &&
      (area ||
        trail[cursor]?.term !== term ||
        reviewing !== trail[cursor]?.review ||
        trail[cursor]?.related ||
        (reviewing && trail[cursor]?.category !== category))
    ) {
      trail.splice(++cursor, trail.length, {
        term,
        review: reviewing,
        category,
      });
    }
    if (automatic()) workspace.level = "terms";
    if (selected?.context !== term.context) {
      if (automatic() && selected && open.size === 1 && reviewing) open.delete(selected.context);
      if (!levels.showTerms) expandedNav.clear();
    }
    area = undefined;
    if (automatic() && term.group) workspace.collapsed.delete(groupKey(term.context, term.group));
    active = term.context;
    group = undefined;
    selected = term;
    levels.openContext(ix.contextsById.get(active));
    if (automatic()) open.add(active);
    pane = reviewing ? "review" : "term";
    info.hidden = false;
    drawInfo();
    redraw(
      open.has(active) && !workspace.collapsed.has(groupKey(active, term.group)) ? "selection" : { context: active },
    );
    levels.reveal();
  }
  function reviewControls() {
    if (!reviewingProposal || !review?.term || category !== "Proposed terms") return null;
    const proposals = lists.get(category).filter((item) => !hidden.has(item.term.context));
    const index = proposals.indexOf(review);
    if (index < 0) return null;
    function go(item) {
      offsets.delete(category);
      review = item;
      choose(item.term, true);
    }
    function skip() {
      // Defer this proposal within the current review without changing its status.
      const queue = lists.get(category);
      queue.splice(queue.indexOf(review), 1);
      queue.push(review);
      go(next);
    }
    const progress = index + 1 + " of " + proposals.length + " · " + review.term.name;
    const previous = proposals[index - 1];
    const next = proposals[index + 1];
    return h(
      "div",
      { class: "review-progress" },
      h("strong", { "aria-live": "polite" }, progress),
      pane !== "review"
        ? h("button", { onclick: () => go(review) }, "Return to proposal")
        : frag(
            h("button", { disabled: !previous, onclick: () => go(previous) }, "Previous"),
            h("button", { disabled: !next, onclick: skip, "data-tip": "Move to the end of this review" }, "Skip"),
            h("button", { disabled: !next, onclick: () => go(next) }, "Next proposal"),
          ),
    );
  }
  const feedback = new Map();
  function proposalTools(term) {
    const field = h(
      "textarea",
      {
        "aria-label": "Feedback for " + term.name,
        placeholder: "What should change, and why?",
        rows: 3,
        oninput: () => feedback.set(term.id, field.value),
      },
      feedback.get(term.id) ?? "",
    );
    const message = h("span", { role: "status" });
    const copy = h(
      "button",
      {
        onclick: async () => {
          const text = [
            "Proposed term: " + term.name,
            "Bounded Context: " + contextName(term.context),
            "Definition: " + term.definition,
            "Feedback: " + field.value.trim(),
          ].join("\n");
          try {
            await navigator.clipboard.writeText(text);
            message.textContent = "Copied";
          } catch {
            const fallback = h("textarea", { readonly: true, "aria-label": "Copy proposal feedback" }, text);
            message.replaceChildren(fallback);
            fallback.select();
          }
        },
      },
      "Copy feedback",
    );
    const statements = [
      ...term.relations.map((r) => sentence(app, term, r)),
      ...(ix.incoming.get(term.id) ?? []).filter((i) => i.from !== term).map((i) => sentence(app, i.from, i.relation)),
    ];
    return frag(
      statements.length
        ? h(
            "details",
            { class: "review-tools" },
            h("summary", {}, "Sentences (" + statements.length + ")"),
            statements.map((statement) => h("p", {}, statement)),
          )
        : null,
      h("details", { class: "review-tools" }, h("summary", {}, "Feedback for an agent"), field, copy, message),
    );
  }
  function drawReview() {
    if (!lists.size) return h("p", {}, "Nothing is waiting for review.");
    const categories = picker(
      null,
      "Review category",
      [...lists].map(([key, items]) => ({ value: key, text: key + " (" + items.length + ")" })),
      category,
    );
    categories.classList.add("category-picker");
    categories.addEventListener("change", () => {
      category = categories.value;
      if (category === "Working copy") {
        highlight = workspace.changes = true;
        pressed(changes, true);
        redraw("keep");
      }
      offsets.delete(category);
      review = lists.get(category).find((item) => !hidden.has(item.term?.context));
      if (!review) return drawInfo();
      if (review.term) choose(review.term, true);
      else {
        const delta = review.changes?.[0];
        drawInfo();
        if (delta?.kind === "term-removed" && ix.contextsById.has(delta.context)) frame(delta.context);
      }
    });
    return frag(
      categories,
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
              disabled: hidden.has(term?.context ?? delta?.context),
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
                ? frag(
                    proposalBody(app, term, true),
                    impact(app, term, term === linked, item.changes),
                    proposalTools(term),
                  )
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
    if (pane === "review") reviewingProposal = category === "Proposed terms" && !!review?.term;
    const href = pageHref(area, selected?.id, pane);
    mapSwitch.link.href = href;
    root.dataset.selection = area || selected ? selectionParams().toString() : "";
    timeline.select(related ? undefined : currentTerm());
    root.classList.toggle("area-selected", !!area);
    root.classList.toggle("without-term", !!related || !currentTerm());
    if ((area || related) && root.classList.contains("show-time")) {
      root.classList.remove("show-time");
      root.querySelector('[data-tip="Term timeline"]')?.setAttribute("aria-expanded", "false");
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
      if (!full) settle();
    });
    const close = tool("close", "Hide panel", () => {
      if (root.classList.contains("maximized")) grow.click();
      info.hidden = true;
      drawRail();
      settle();
    });
    inspector.dataset.pane = pane;
    const link = tool("link", "Copy link to selection", () => void copySelection());
    link.disabled = !selected && !area;
    // Whatever is selected, the panel opens the same way: what kind of thing it is and where it
    // sits, then its name, then its figures, with the link to it always in the same corner.
    const place = (context, within) =>
      h(
        "button",
        { class: ["locate-selected", within ? "in-group" : "in-context"], onclick: () => visit(context, within) },
        within ? null : icon("target"),
        within ?? contextName(context),
      );
    const heading = (kind, parents, title, facts, titleClass) =>
      h(
        "header",
        { class: "selection-heading" },
        h(
          "div",
          { class: "selection-top" },
          h(
            "p",
            { class: "selection-kind" },
            h("span", {}, kind),
            parents.map((parent, index) => [h("i", { "aria-hidden": "true" }, index ? "›" : "·"), parent]),
          ),
          link,
          h(
            "a",
            {
              class: "atlas-tool open-page",
              href,
              "data-tip": "Open " + title + " in Page View",
              "aria-label": "Open " + title + " in Page View",
            },
            icon("page"),
          ),
        ),
        h("h1", { class: titleClass }, title),
        facts.filter(Boolean).length ? h("p", { class: "selection-facts" }, facts.filter(Boolean).join(" · ")) : null,
      );
    let content;
    if (pane === "review") content = drawReview();
    else if (pane === "history") content = historyView(app);
    else if (related) {
      const [{ term, relation }] = related;
      const target = app.ix.termsById.get(relation.target);
      const contexts = [
        ...new Set(related.flatMap((r) => [r.term.context, app.ix.termsById.get(r.relation.target)?.context])),
      ];
      content = frag(
        heading(
          "Relation",
          contexts.filter(Boolean).map((id) => place(id)),
          related.length > 1
            ? related.length + " Relations"
            : term.name + " → " + (target?.name ?? relation.targetText),
          [related.length > 1 && "share this path"],
        ),
        relationDetails(
          app,
          related,
          related.length > 1
            ? (sourceTerm, claim) => {
                focused = true;
                pressed(focusMode, true);
                relate([{ relation: { term: sourceTerm.id, index: sourceTerm.relations.indexOf(claim) } }]);
              }
            : undefined,
        ),
      );
    } else if (area) {
      const context = app.ix.contextsById.get(area.context);
      const members = app.model.terms.filter(
        (t) => t.context === context.id && (!area.group || t.group === area.group),
      );
      content = frag(
        area.group
          ? heading("Group", [place(context.id)], area.group, [plural(members.length, "term")], "group-title")
          : heading(
              "Bounded context",
              [],
              context.name,
              [
                context.role,
                plural(members.length, "term"),
                context.groups.length && plural(context.groups.length, "group"),
              ],
              "context-title",
            ),
        areaDetails(app, area, visit),
      );
    } else if (selected) {
      const relations =
        selected.relations.length + (app.ix.incoming.get(selected.id) ?? []).filter((i) => i.from !== selected).length;
      content = frag(
        heading(
          "Term",
          [place(selected.context), selected.group && place(selected.context, selected.group)].filter(Boolean),
          selected.name,
          [selected.kind, selected.status !== "accepted" && selected.status, plural(relations, "relation")],
          selected.status === "deprecated" ? "deprecated" : null,
        ),
        relations
          ? h(
              "button",
              {
                class: "explore-neighbours",
                onclick: () => {
                  focused = true;
                  pressed(focusMode, true);
                  open.add(selected.context);
                  workspace.collapsed.delete(groupKey(selected.context, selected.group));
                  choose(selected);
                },
              },
              "Explore neighbours",
            )
          : null,
        termView(app, selected.id),
        impact(app, selected, selected === linked),
      );
    } else content = h("p", {}, "Select a term on the map.");
    const headed = pane === "term" && Boolean(related || area || selected);
    const other = (step) => trail[cursor + step]?.area || trail[cursor + step]?.related;
    rename(back, area || related || other(-1) ? "Previous selection" : "Previous term");
    rename(forward, area || related || other(1) ? "Next selection" : "Next term");
    back.disabled = !trail[nextIndex(-1)];
    forward.disabled = !trail[nextIndex(1)];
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
      headed ? null : h("div", { class: "inspect-actions" }, queue, h("span", {}, selected?.name ?? ""), link),
      content,
    );
    if (pane === "review") {
      const key = category;
      body.addEventListener("scroll", () => {
        if (body.isConnected) offsets.set(key, body.scrollTop);
      });
    }
    if (hidden.size) {
      for (const anchor of body.querySelectorAll('a[href^="#/term/"],a[href^="#/context/"]')) {
        const id = decodeURIComponent(anchor.getAttribute("href").split("/")[2].split("?")[0]);
        if (!hidden.has(id)) continue;
        anchor.removeAttribute("href");
        anchor.setAttribute("aria-disabled", "true");
        anchor.title = "Show " + contextName(id) + " on the map to select it";
      }
    }
    panelTitle.textContent = panes[pane];
    panelControls.replaceChildren(grow, close);
    if (infoBody) infoBody.replaceWith(body);
    else info.append(body);
    info.querySelector(".review-progress")?.remove();
    const progress = reviewControls();
    if (progress) body.before(progress);
    infoBody = body;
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
  function nextIndex(step) {
    let index = cursor + step;
    while (trail[index] && hidden.has(trail[index].area?.context ?? trail[index].term?.context)) index += step;
    return index;
  }
  function navigate(step) {
    const next = nextIndex(step);
    const item = trail[next];
    if (!item) return;
    cursor = next;
    if (item.related) {
      // Show the place the Relation was selected from, then the Relation itself.
      if (item.area) inspect(item.area, true, false);
      else if (item.term) choose(item.term, false, false);
      relate(item.related, false);
      return;
    }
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
  function frameSelection(step) {
    if (related || !camera.ready() || root.classList.contains("maximized")) return;
    const term = currentTerm();
    const context = area?.context ?? term?.context;
    const selectedGroup = area?.group ?? term?.group;
    const frames = [
      term && { term: term.id, group: selectedGroup },
      selectedGroup && { group: selectedGroup },
      { context },
    ].filter(Boolean);
    const next = selectionScales.length + step;
    if (next < 0 || next >= frames.length) return;
    const scale = camera.scale();
    const returnScale = step < 0 ? selectionScales.pop() : undefined;
    if (step > 0) selectionScales.push(scale);
    camera.fit({ context, ...frames[next], selection: true, maxScale: scale / 1.32, scale: returnScale });
  }
  function centreSelection() {
    if (related) {
      camera.centre(map.querySelector(".edge.chosen .edge-reach"));
      return;
    }
    const term = currentTerm();
    const context = area?.context ?? term?.context;
    if (!context) return;
    const plot = map.querySelector(`.model-context[data-context="${CSS.escape(context)}"]:not([hidden])`);
    const name = area?.group ?? term?.group;
    const region = name ? plot?.querySelector(`.terrace[data-group="${CSS.escape(name)}"]`) : undefined;
    const folded = region?.querySelector(".group-heading.central") ?? plot?.querySelector(".context-heading.central");
    if (term) {
      camera.centre(map.querySelector(`.node[data-node="${CSS.escape(term.id)}"]`) ?? folded);
    } else {
      camera.centre(folded ?? region?.querySelector(".group-content") ?? plot);
    }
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
      info.querySelector(".inspect-actions, .selection-heading")?.after(field);
      field.select();
    }
  }
  function togglePanel(id) {
    if (pane === id && !info.hidden) {
      info.querySelector('[data-tip="Hide panel"]')?.click();
      return;
    }
    const closed = info.hidden;
    info.hidden = false;
    pane = id;
    if (id === "review" && review?.term && !hidden.has(review.term.context)) choose(review.term, true);
    else {
      drawInfo();
      if (closed) settle();
    }
  }
  function drawRail() {
    rail.replaceChildren(
      ...["review", "term", "history"].map((id) => {
        const button = tool(id, panes[id], () => togglePanel(id));
        if (pane === id) button.classList.add("last-pane");
        if (pane === id && !info.hidden) button.append(h("span", { class: "pane-label" }, panes[id]));
        pressed(button, pane === id && !info.hidden);
        return button;
      }),
    );
  }
  root.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || !(event.target instanceof Element)) return;
    if (event.target.closest(".view-switch, .open-page")) return;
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
  root.addEventListener("pastready", () => {
    lists = reviewLists(app);
    if (!lists.has(category)) category = [...lists.keys()][0];
    review =
      lists.get(category)?.find((i) => i.term === review?.term && i.finding === review?.finding) ??
      lists.get(category)?.[0];
    if (hidden.has(review?.term?.context)) review = undefined;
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
    if (root.classList.contains("maximized")) info.querySelector('[data-tip="Restore panel"]')?.click();
    if (nav.classList.contains("folded") && !mobile.compact()) collapseNav.click();
    mobile.openNavigation();
    search.focus({ preventScroll: true });
    search.select();
  });
  const fit = tool("fit", "Fit visible contexts", () => {
    group = undefined;
    drawNav();
    decorate();
    camera.fit("all");
  });
  const labels = picker("labels", "Edge labels", [
    { value: "focus", text: "Selected" },
    { value: "hover", text: "On hover" },
    { value: "all", text: "All" },
    { value: "none", text: "None" },
  ]);
  // Which Relations are drawn: all of them, those of the Selection, or none.
  const edges = picker("edges", "Edges", [
    { value: "all", text: "All" },
    { value: "selected", text: "Selected" },
    { value: "none", text: "None" },
  ]);
  let edgesShown = "all";
  edges.addEventListener("change", () => {
    // Relations that come into view are drawn along their paths.
    const fresh =
      edges.value === "none"
        ? null
        : edgesShown === "none"
          ? edges.value === "all"
            ? ".edge"
            : ".edge:is(.direct, .area-route)"
          : edges.value === "all"
            ? ".edge:not(.direct, .area-route)"
            : null;
    edgesShown = edges.value;
    map.classList.toggle("edges-off", edges.value === "none");
    map.classList.toggle("edges-selected", edges.value === "selected");
    labels.disabled = edges.value === "none";
    if (fresh && animated()) {
      const effects = Array.from(map.querySelectorAll(fresh)).flatMap((edge) => traceEdge(edge, true));
      void graphics.trace(effects);
    }
  });
  labels.addEventListener("change", () => {
    const value = labels.value;
    if (value !== "focus" && value !== "all" && value !== "hover" && value !== "none") return;
    const previous = workspace.labels;
    workspace.labels = value;
    map.dataset.labels = labels.value;
    if ((previous === "hover" || previous === "all") && (value === "hover" || value === "all")) return;
    redraw("keep");
  });
  const changes = tool("changes", "Changes", () => {
    highlight = workspace.changes = !highlight;
    pressed(changes, highlight);
    decorate();
    redraw("keep");
  });
  pressed(changes, highlight);
  const focusMode = tool("focus", "Focus", () => {
    focused = !focused;
    pressed(focusMode, focused);
    if (workspace.relationFocus) focusRelation();
    else redrawFolds();
  });
  pressed(focusMode, focused);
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
  // It starts as the reader's system asks. Ticking it animates the map all the same.
  const motionSetting = h("input", {
    type: "checkbox",
    checked: animated(),
    onchange: () => setAnimated(motionSetting.checked),
  });
  const contextMap = h("a", { href: "#/overview" }, "Context Map");
  const verbs = h("a", { href: "#/verbs" }, "Verbs");
  const termSettings = Object.entries(termOptions).map(([key, label]) => {
    const input = h("input", {
      type: "checkbox",
      checked: options.has(key),
      onchange: () => {
        if (input.checked) options.add(key);
        else options.delete(key);
        try {
          sessionStorage.setItem(optionsKey, JSON.stringify([...options]));
        } catch {}
        if (area) redraw(areaBounds(area.context, area.group));
        else redraw(selected && open.has(selected.context) ? "selection" : "all");
      },
    });
    return { label, input };
  });
  const settings = h(
    "div",
    {
      class: "island atlas-settings",
      hidden: true,
    },
    h("strong", { class: "settings-heading" }, "View settings"),
    h("div", { class: "hidden-style" }, "Relations", edges),
    h("div", { class: "hidden-style" }, "Labels", labels),
    h("label", {}, "Show minimap when zoomed in", miniSetting),
    h("label", {}, "Show context borders", borderSetting),
    h("label", {}, "Bundled Relations", bundleSetting),
    h("div", { class: "hidden-style" }, h("span", {}, "Hidden contexts"), hiddenStyle),
    h("label", {}, "Animate movement and folds", motionSetting),
    h("label", {}, "Fold animation", animation),
    h(
      "details",
      { class: "term-settings" },
      h("summary", {}, "Term cards", icon("down")),
      ...termSettings.map(({ label, input }) => h("label", {}, label, input)),
      h(
        "p",
        {},
        "Reclaiming space rearranges the map and removes empty groups. Leave it off to keep faint outlines in place.",
      ),
      h(
        "p",
        {},
        "Component Values use “is composed of” or “is part of”. Preview also groups single Values described by “has”, without declaring ownership.",
      ),
    ),
    h("details", {}, h("summary", {}, "Graphics settings", icon("down")), graphics.setting, fpsSetting),
    h("div", { class: "settings-links" }, contextMap, verbs),
  );
  root.append(settings);
  const help = h(
    "div",
    {
      class: "island atlas-help",
      hidden: true,
    },
    h("strong", {}, "Moving around"),
    h("p", {}, "Drag to pan. Scroll, pinch or use the slider to zoom. Select the percentage to return to 100%."),
    h(
      "p",
      {},
      "Choose a heading for details. Use + or − beside it to expand or collapse its contents. Use the eye to grey out a context and hide its connections. In Map preferences, choose Remove to hide it completely.",
    ),
    h(
      "p",
      {},
      "Blue outlines mark contexts. Ochre dashes divide groups. Select an arrow on a path to see connected terms beyond the screen. Choose a numbered path to see its Relations. Focus on one to see its label and both Terms.",
    ),
    h(
      "p",
      {},
      "Choose a heading or Relation to fit it on screen. Fold buttons keep the current zoom. Previous map view takes you back. Domain, Group and Terms hold a level. Reset folds reapplies the chosen level without moving the map.",
    ),
    h("p", {}, "Select the square beside a context to show only that context. Drag on the minimap to travel."),
    h(
      "p",
      {},
      "Changes compares the working copy with Git. Dotted outlines mark proposals. A blue dot in the list marks a context with items to check.",
    ),
    h(
      "p",
      {},
      "Hover over a timeline point to see what changed. Click to keep it open. Click empty map space or press Escape to clear the selection and close the panel.",
    ),
    h("button", { type: "button", onclick: () => dialogs.showHelp() }, "Keyboard shortcuts"),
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
    zoomControl,
    fit,
    h("i"),
    mode,
    resetLevel,
    h("i"),
    previousView,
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
  map.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Element) ||
      event.target.closest(
        "a,button,[role=button],.node:not(.ghost),.edge.selectable,.edge-label.selectable,.highway.selectable,.map-heading,.mini,.map-pointers",
      )
    )
      return;
    if (selected || related || area || soloSelection || !info.hidden) root.dispatchEvent(new Event("deselect"));
  });
  root.addEventListener("deselect", () => {
    mobile.close();
    settings.hidden = help.hidden = true;
    root.classList.remove("maximized", "show-time");
    nav.inert = map.inert = bar.inert = false;
    root.dispatchEvent(new Event("dismisspreview"));
    root.querySelector('[data-tip="Term timeline"]')?.setAttribute("aria-expanded", "false");
    reviewingProposal = false;
    selected = area = active = group = related = soloSelection = undefined;
    selectionScales.length = 0;
    trail.length = 0;
    cursor = -1;
    pane = "term";
    info.hidden = true;
    drawInfo();
    redraw("keep");
    map.focus({ preventScroll: true });
  });
  const mobile = mobileMap(
    root,
    timeline.toggle,
    camera.refit,
    () => {
      if (related || area || selected) centreSelection();
      else camera.fit("all");
    },
    zoomControl,
    () => {
      rename(collapseNav, "Collapse navigation");
      if (workspace.level === "domain") redraw("all");
    },
    levels.reveal,
  );
  const toggleNavigation = () => (mobile.compact() ? mobile.toggleNavigation() : collapseNav.click());
  const toggleHiddenStyle = () => hiddenStyle.choose(hiddenStyle.value === "ghosts" ? "remove" : "ghosts");
  const zoomIn = () => camera.zoomBy(1.06);
  const zoomOut = () => camera.zoomBy(1 / 1.06);
  const showPage = () => mapSwitch.link.click();
  const dialogs = mapDialogs(root, () => {
    const setting = (name, input) => ({
      name,
      detail: "Setting · " + (input.checked ? "On" : "Off"),
      run: () => input.click(),
    });
    const selectChoices = (label, select) =>
      Array.from(select.options, (option) => ({
        name: label + " — " + option.text,
        detail: option.selected ? "Setting · Current" : "Setting",
        run: () => {
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        },
      }));
    const action = (name, run) => ({ name, detail: "Map control", run });
    const toggle = (button) => ({
      name: button.dataset.tip,
      detail: "Setting · " + (button.getAttribute("aria-pressed") === "true" ? "On" : "Off"),
      run: () => button.click(),
    });
    return [
      ...[mode, edges, labels, hiddenStyle].flatMap((control) => control.choices()),
      ...levels.control.choices(),
      ...timeline.choices(),
      setting("Show minimap when zoomed in", miniSetting),
      setting("Show context borders", borderSetting),
      setting("Bundled Relations", bundleSetting),
      ...termSettings.map(({ label, input }) => setting(label, input)),
      setting("Animate movement and folds", motionSetting),
      ...selectChoices("Fold animation", animation),
      ...selectChoices("Map graphics", graphics.setting.querySelector("select")),
      setting("Show FPS counter", fpsSetting.querySelector("input")),
      toggle(focusMode),
      toggle(changes),
      action("Zoom in", zoomIn),
      action("Zoom out", zoomOut),
      action("Reset zoom to 100%", () => percent.click()),
      action("Fit visible contexts", () => fit.click()),
      action("Centre selection", centreSelection),
      action("Reset folds", () => resetLevel.click()),
      action("Show all", showAll),
      action("Show or hide selection", toggleSelectionVisibility),
      action("Solo selection or exit solo", soloSelected),
      action("Toggle navigation", toggleNavigation),
      action("Toggle Details", () => togglePanel("term")),
      action("Toggle History", () => togglePanel("history")),
      action("Toggle Review", () => togglePanel("review")),
      action("Timeline", () =>
        mobile.compact() ? root.querySelector('[data-tip="Term timeline"]').click() : timeline.toggle.click(),
      ),
      action("Page View", showPage),
      action("Context Map", () => contextMap.click()),
      action("Verbs", () => verbs.click()),
      action("Keyboard shortcuts", () => dialogs.showHelp()),
      ...model.contexts.flatMap((context) => {
        const select = (name) => {
          hidden.delete(context.id);
          if (name) hiddenGroups.delete(groupKey(context.id, name));
          visit(context.id, name);
        };
        return [
          { name: context.name, detail: "Bounded context", keywords: context.id, run: () => select() },
          ...context.groups.map((name) => ({ name, detail: "Group · " + context.name, run: () => select(name) })),
        ];
      }),
      ...model.terms.map((term) => ({
        name: term.name,
        detail: ["Term", contextName(term.context), term.group].filter(Boolean).join(" · "),
        keywords: [term.kind, term.status, ...term.avoid, ...term.renamedFrom.map(({ name }) => name)].join(" "),
        run: () => {
          hidden.delete(term.context);
          hiddenTerms.delete(term.id);
          if (term.group) hiddenGroups.delete(groupKey(term.context, term.group));
          choose(term);
        },
      })),
    ];
  });
  function stepInOrder(by) {
    const next = selected && !area && !related ? stepFrom(app, selected, by) : null;
    if (next && !hidden.has(next.context)) choose(next);
  }
  const pan = { w: [0, 32], a: [32, 0], s: [0, -32], d: [-32, 0] };
  const arrows = { ArrowUp: pan.w, ArrowLeft: pan.a, ArrowDown: pan.s, ArrowRight: pan.d };
  const commands = {
    "[": () => frameSelection(1),
    "]": () => frameSelection(-1),
    "=": zoomIn,
    "+": zoomIn,
    "-": zoomOut,
    d: () => togglePanel("term"),
    s: soloSelected,
    h: toggleSelectionVisibility,
    n: toggleNavigation,
    g: toggleHiddenStyle,
    f: () => focusMode.click(),
    p: showPage,
    j: () => stepInOrder(1),
    k: () => stepInOrder(-1),
    "?": () => dialogs.showHelp(),
  };
  root.addEventListener("mapshortcut", ({ detail: event }) => {
    const { target, shiftKey, metaKey, ctrlKey, altKey, repeat } = event;
    if (altKey || (metaKey && ctrlKey)) return;
    const key = event.key.toLowerCase();
    let action;
    let repeats = false;
    if (metaKey || ctrlKey) {
      if (shiftKey) return;
      if (key === "k") action = () => dialogs.showSwitcher();
      else if (!isTyping(target) && (key === "[" || key === "]")) action = () => navigate(key === "[" ? -1 : 1);
    } else if (!isTyping(target)) {
      const canvas = target === map;
      const distance =
        !shiftKey && (key === "w" || key === "a" || canvas) ? (pan[key] ?? (canvas && arrows[event.key])) : null;
      if (distance) {
        action = () => camera.pan(...distance);
        repeats = true;
      } else if (shiftKey && key === "h") action = () => togglePanel("history");
      else if (shiftKey && key === "f") action = centreSelection;
      else if (canvas && key === "0" && !shiftKey) action = () => camera.fit("all");
      else if (!shiftKey || ["?", "+", "d", "s"].includes(key)) {
        action = Object.hasOwn(commands, key) ? commands[key] : undefined;
        repeats = ["-", "=", "+"].includes(key);
      }
    }
    if (!action) return;
    event.preventDefault();
    if (!repeat || repeats) action();
  });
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
  grip.addEventListener("lostpointercapture", () => settle());
  grip.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      resize(info.clientWidth + (e.key === "ArrowLeft" ? 24 : -24));
      settle();
    }
  });
  try {
    const saved = new URLSearchParams(fromPage ? "" : (sessionStorage.getItem(storageKey) ?? ""));
    const level = saved.get("level");
    const savedTerm = ix.termsById.get(saved.get("term") ?? "");
    const sameWindow = Number(saved.get("width")) === innerWidth && Number(saved.get("height")) === innerHeight;
    if (sameWindow && saved.get("term") === "" && saved.get("hidden") && !fromLink) {
      selected = active = undefined;
      trail.length = 0;
      cursor = -1;
    }
    if (!linked && !fromLink && savedTerm) {
      cursor = 0;
      selected = savedTerm;
      const savedPane = saved.get("panel");
      if (savedPane === "term" || savedPane === "review" || savedPane === "history") pane = savedPane;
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
      sameWindow &&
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
      const savedMode = saved.get("mode");
      if (["domain", "groups", "terms"].includes(savedMode)) mode.value = savedMode;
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
      if (hidden.has(review?.term?.context)) review = undefined;
      camera.restore({
        x: Number(saved.get("x")),
        y: Number(saved.get("y")),
        scale: Number(saved.get("scale")),
      });
    }
  } catch {}
  if (fromLink && !hidden.has(fromLink.id)) {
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
