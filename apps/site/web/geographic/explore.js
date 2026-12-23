import { contextNameField, crossingRemoval, editing, modeControls, pickTerm, termName } from "../editing.ts";
import { findingsPanel } from "../views/findings.ts";
import { visibilityRules } from "./visibility-rules.js";
import { slug } from "@clarity/model";
import { h, frag } from "../dom.ts";
import { navigationLevels } from "./explore-navigation.js";
import { areaDetails, crossingDetails, crossingTitle, termOutside } from "./explore-details.js";
import { contextTree, foldedCrossings } from "./nesting.js";
import { crossingBetween, crossingSummary, pairKey, places } from "./crossings.js";
import { mobileMap } from "./explore-mobile.js";
import { mapTimeline } from "./explore-timeline.js";
import { termOptions } from "./term-folds.js";
import { exploreMap, groupKey } from "./explore-layout.js";
import { changeKind, changesByTerm, impact } from "./explore-changes.js";
import { changeLine } from "../changes.ts";
import { termHref } from "../graphs.ts";
import { selectionHeading, termFacts, plural, sentence, prose, sourceRef, replacement } from "../ui.ts";
import { proposalBody, relationDetails, termDetails } from "../reading.ts";
import { reviewQueue } from "../views/review.ts";
import { historyView } from "../views/history.ts";
import { icon, tool } from "./explore-icons.js";
import { pageHref, navigation } from "../view-switch.ts";
import { mapGraphics } from "./explore-graphics.js";
import { mapFps } from "./explore-fps.ts";
import { mapCamera } from "./explore-camera.js";
import { picker } from "./explore-picker.js";
import { animated, setAnimated, traceEdge, flowEdge } from "./explore-motion.ts";
import { installTips } from "./explore-tips.js";
import { isTyping, mapDialogs } from "./explore-shortcuts.ts";
import { stepFrom } from "../order.ts";
const panes = {
  review: "Review",
  term: "Details",
  history: "History",
  findings: "Findings",
};
const pressed = (button, on) => button.setAttribute("aria-pressed", String(on));
function reviewLists(app) {
  const list = new Map();
  const { unreviewed, proposed, deprecated, errors, warnings, orphans, shared, notes, questions } = reviewQueue(app);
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
    proposed.map((term) => ({ term })),
  );
  list.set(
    "Unreviewed terms",
    unreviewed.map((term) => ({ term })),
  );
  // A question steps to the first Term it mentions, and is shown there with its Definition.
  list.set(
    "Open questions",
    questions.map((q) => ({
      term: app.ix.termsById.get(q.mentions.find((m) => m.target)?.target ?? ""),
      finding: { severity: "info", code: "open-question", message: q.text.replaceAll("**", ""), ...q.source },
    })),
  );
  list.set("Errors", errors.map(about));
  list.set(
    "Deprecated terms",
    deprecated.map((term) => ({ term })),
  );
  list.set("Warnings", warnings.map(about));
  list.set("Orphan terms", orphans.map(about));
  list.set(
    "Shared names",
    shared.flat().map((term) => ({ term })),
  );
  list.set("Notes", notes.map(about));
  return new Map([...list].filter(([, rows]) => rows.length));
}
/** @param {import("../app.ts").App} app */
export function exploreView(app, fromPage) {
  const { model, ix } = app;
  const query = app.route.query;
  const contextName = (id) => ix.homesById.get(id)?.name ?? id;
  // Whatever has Terms has a place on the map: each Bounded Context, and each External System that has Terms.
  const homes = places(model);
  const homesById = new Map(homes.map((home) => [home.id, home]));
  const { branches, ancestors } = contextTree(homes);
  const folded = new Set();
  const representative = (id) => ancestors.get(id)?.find((parent) => folded.has(parent)) ?? id;
  const original = crossingSummary(model).pairs;
  let pairs = original;
  function projectCrossings() {
    if (!folded.size) {
      pairs = original;
      return;
    }
    // A hidden descendant must not reappear in an ancestor's totals.
    const visible = new Map([...original].filter(([, p]) => !contextHidden(p.a) && !contextHidden(p.b)));
    pairs = foldedCrossings(visible, representative);
  }
  function reveal(id) {
    let changed = folded.delete(id);
    for (const parent of ancestors.get(id) ?? []) if (folded.delete(parent)) changed = true;
    if (changed) projectCrossings();
  }
  let lists = reviewLists(app);
  const fromLink = homesById.get(query.get("context") ?? "");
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
  const historyOnly = ["history", "findings"].includes(query.get("panel")) && !linked;
  let selected = whole || fromLink || historyOnly ? undefined : (linked ?? review?.term ?? model.terms[0]);
  let pane =
    whole || query.get("panel") === "term" || (linked && linked !== review?.term)
      ? "term"
      : lists.size
        ? "review"
        : "term";
  if (query.get("panel") === "history" || query.get("panel") === "findings") pane = query.get("panel");
  if (editing(app) && pane === "review") pane = "term";
  let focused = query.get("focus") !== "0";
  const mode = picker(
    "levels",
    "Zoom to",
    [
      { value: "domain", text: "Domain" },
      { value: "groups", text: "Groups" },
      { value: "terms", text: "Terms" },
    ],
    "custom",
  );
  mode.addEventListener("change", () => {
    const level = mode.value;
    mode.value = "custom";
    rememberView();
    if (level === "domain") camera.fit("domain");
    else camera.zoomTo(level === "groups" ? 0.28 : 1);
    if (mobile.compact()) mobile.close();
  });
  const outsideFocus = picker(null, "Outside Focus", [
    { value: "ghost", text: "Ghost both" },
    { value: "relations", text: "Hide Term Relationships" },
    { value: "terms", text: "Hide Terms" },
    { value: "hide", text: "Hide both" },
  ]);
  const outsideKey = "clarity:outside-focus:" + model.name;
  try {
    const saved = sessionStorage.getItem(outsideKey);
    if (saved === "relations" || saved === "hide") outsideFocus.value = saved;
  } catch {}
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

  let area;
  // The Term Relationships of the path a person selected, when the Selection is a Term Relationship.
  let related;
  // The two contexts whose path a person selected: `from` and `to` name its ends as it was chosen.
  let crossed;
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
          category,
          active: active ?? "",
          sideWidth: inspector.style.getPropertyValue("--manual-width"),

          focus: focused ? "1" : "0",
          changes: workspace.changes ? "1" : "0",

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

  const fpsSetting = mapFps(root);
  const graphics = mapGraphics(root, map);
  inspector.append(rail, info);
  info.hidden = whole;
  // Showing or hiding a panel leaves the map where the reader put it. On a small
  // screen a panel covers most of the map, so the Selection is brought back into view.
  const settle = () => (mobile.compact() ? camera.refit() : camera.stay());
  const timeline = mapTimeline(app, root, settle);
  bar.append(timeline.strip, controls);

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
    views.push(camera.position());
    previousView.hidden = false;
  }
  const previousView = tool("back", "Previous map view", () => {
    const view = views.pop();
    if (!view) return;
    previousView.hidden = !views.length;
    camera.restore(view);
    if (related || crossed || area || selected) root.dispatchEvent(new Event("deselect"));
    redrawFolds();
  });
  previousView.hidden = true;
  const optionsKey = "clarity:term-options:" + model.name;
  const options = new Set(["kinds", "identifiers", "parts", "preview"]);
  try {
    const saved = JSON.parse(sessionStorage.getItem(optionsKey) ?? "null");
    if (Array.isArray(saved)) {
      options.clear();
      for (const key of saved) if (Object.hasOwn(termOptions, key)) options.add(key);
    }
  } catch {}
  const workspace = {
    folded,
    representative,
    within: (id, parent) => id === parent || ancestors.get(id)?.includes(parent),
    get pairs() {
      return pairs;
    },
    toggleFold(id) {
      if (!folded.delete(id)) folded.add(id);
      projectCrossings();
      if (
        crossed ||
        related ||
        (active && (representative(active) !== active || (active === id && (selected || group))))
      ) {
        selected = related = crossed = group = undefined;
        active = id;
        area = { context: id };
      }
      drawInfo();
      redraw("keep");
    },
    refit: () => camera.fit(area ? areaBounds(area.context, area.group) : "selection"),
    expandedCrossings: new Set(),
    toggleCrossing(key) {
      if (!workspace.expandedCrossings.delete(key)) workspace.expandedCrossings.add(key);
      redraw("selection");
    },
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
      }
      redrawFolds(options.has("compact") ? row.key : undefined);
    },
    graphics,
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
    get visibility() {
      return visibility.current;
    },
    get ghosts() {
      return hiddenStyle.value === "ghosts";
    },
    get focused() {
      return focused && !related && (!!area || (!group && active === selected?.context));
    },
    labels: "auto",
    level: whole || historyOnly ? "domain" : "terms",
    changes: query.get("changes") === "1",
    get area() {
      return area;
    },
    get crossing() {
      return crossed;
    },
    inspect(id, name) {
      rememberView();
      visit(id, name);
    },
    relate,
    cross,
    place(world, placeNames) {
      decorate();
      return camera.place(world, placeNames);
    },
  };
  const renderMap = exploreMap(app, map, workspace);
  // Folds change only the map. Keep the navigation tree and its scroll position.
  function redrawFolds(anchor) {
    camera.aim("keep", anchor);
    renderMap(currentTerm());
  }
  // Magnification only changes the visual hierarchy. The graph stays mounted.
  function semantic(scale) {
    const detail = scale >= 1.55;
    if (detail !== (workspace.level === "detail")) {
      workspace.level = detail ? "detail" : "terms";
      decorate();
    }
  }
  const tree = h("div", { class: "context-tree", id: "explore-tree" });
  const termsShown = (term) => visibility.current.deprecatedTerms || term.status !== "deprecated";
  const levels = navigationLevels({
    model,
    homes,
    tree,
    ancestors,
    expanded: expandedNav,
    selection: currentTerm,
    groupLink: (context, name) => h("button", { onclick: () => visit(context, name) }, name),
    draw: drawNav,
    initial: query.get("nav"),
    termShown: termsShown,
  });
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
  const clearFilter = tool("close", "Clear filter", resetFilter);
  const restore = tool("eye", "Show all", showAll);
  const mapSwitch = navigation(collapseNav, {
    name: model.name,
    controls: [levels.control, levels.disclosure, restore],
    clearFilter,
  });
  const { search } = mapSwitch;
  clearFilter.hidden = true;
  search.setAttribute("aria-controls", tree.id);
  function resetFilter() {
    search.value = "";
    drawNav();
    search.focus({ preventScroll: true });
  }
  nav.append(...mapSwitch.controls, tree);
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
    for (const c of branches) {
      const shown = !contextHidden(c.id);
      const matchingChildren = matchingContexts.has(c.id) || (filter && c.groups.some((name) => matches(c.name, name)));
      if (filter && !matchingChildren && !matches(c.name)) continue;
      const eye = tool(shown ? "eye" : "hidden", (shown ? "Hide " : "Show ") + c.name + " on map", () => {
        soloSelection = undefined;
        if (shown) hidden.add(c.id);
        else hidden.delete(c.id);
        updateVisibility();
        redraw("keep");
        tree.querySelector('[data-layer="' + CSS.escape(c.id) + '"] .eye-toggle')?.focus({ preventScroll: true });
      });
      eye.classList.add("eye-toggle");
      const soloed = soloSelection ? soloSelection.key === c.id : shown && hidden.size === homes.length - 1;
      const solo = tool("solo", soloed ? "Exit solo" : "Solo " + c.name, () => {
        if (soloSelection?.key === c.id) {
          soloSelection = undefined;
          redraw("keep");
          return;
        }
        if (soloed) return showAll();
        soloSelection = undefined;
        hidden.clear();
        for (const other of homes) if (other !== c) hidden.add(other.id);
        updateVisibility();
        frame(c.id);
      });
      solo.classList.add("solo");
      pressed(solo, soloed);
      const outstanding =
        model.terms.some((t) => t.context === c.id && changeKind(t, changed.get(t.id))) ||
        app.past?.uncommitted.some((v) => v.kind === "term-removed" && v.context === c.id);
      tree.append(
        levels.branch(c, {
          active: active === c.id,
          current: active === c.id ? group : undefined,
          shown,
          filter,
          matchingChildren,
          name: h(
            "button",
            {
              disabled: !shown,
              "aria-description": outstanding ? "Contains proposals, deprecations or local edits" : null,
              onclick: () => visit(c.id),
            },
            h("span", { class: "tree-label" }, c.name),
            outstanding ? h("span", { class: "pending-dot", "aria-hidden": "true" }) : null,
          ),
          actions: [solo, eye],
        }),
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
    projectCrossings();
    if (crossed && (hidden.has(crossed.from) || hidden.has(crossed.to))) crossed = undefined;
    if (hidden.has(area?.context ?? selected?.context)) {
      selected = area = undefined;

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
    projectCrossings();
    drawInfo();
    redraw("keep");
  }
  function soloSelected() {
    const selection = visibilitySelection();
    if (!selection && !soloSelection) return;
    soloSelection = soloSelection?.key === selection?.key ? undefined : selection;
    projectCrossings();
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
    for (const { term, relation } of relations) {
      reveal(term.context);
      reveal(ix.termsById.get(relation.target)?.context);
    }
    selectionScales.length = 0;

    const same = (a, b) => a.term === b.term && a.relation === b.relation;
    if (record && !(related?.length === relations.length && related.every((r, i) => same(r, relations[i])))) {
      rememberView();
      trail.splice(++cursor, trail.length, {
        term: selected,
        area,
        related: ends.map(({ relation }) => ({ relation })),
        review: false,
        category,
      });
    }
    related = relations;
    crossed = undefined;
    pane = "term";
    if (editing(app)) info.hidden = false;
    drawInfo();
    focusRelation();
  }
  // Select the path between two contexts: the Context Relationship and everything that crosses.
  function cross(from, to, record = true) {
    if (hidden.has(from) || hidden.has(to) || !homesById.has(from) || !homesById.has(to)) return;
    selectionScales.length = 0;
    if (!pairs.has(pairKey(from, to))) {
      reveal(from);
      reveal(to);
    }
    const same = (crossed?.from === from && crossed?.to === to) || (crossed?.from === to && crossed?.to === from);
    if (record && !same) {
      rememberView();
      trail.splice(++cursor, trail.length, {
        term: selected,
        area,
        crossed: { from, to },
        review: false,
        category,
      });
    }
    related = undefined;
    crossed = { from, to };
    pane = "term";
    if (editing(app)) info.hidden = false;
    drawInfo();
    redraw("keep");
  }
  function inspect(next, fit, record = true) {
    if (hidden.has(next.context) || !homesById.has(next.context)) return;
    reveal(next.context);
    related = crossed = undefined;
    selectionScales.length = 0;
    if (soloSelection && soloSelection.key !== (next.group ? groupKey(next.context, next.group) : next.context))
      soloSelection = undefined;

    if (record && (next.context !== area?.context || next.group !== area?.group)) {
      trail.splice(++cursor, trail.length, {
        term: selected,
        area: next,
        review: false,
        category,
      });
    }
    area = next;
    levels.openContext(homesById.get(next.context));
    if (next.group) levels.showGroup(next.context, next.group);
    active = next.context;
    group = next.group;
    pane = "term";
    if (editing(app)) info.hidden = false;
    drawInfo();
    if (fit) frame(next.context, next.group);
    else redraw("keep");
    levels.reveal();
  }
  function frame(context, sub) {
    reveal(context);
    if (hidden.has(context)) return;

    levels.openContext(homesById.get(context));
    if (sub) levels.showGroup(context, sub);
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
    map.classList.toggle("focus-enabled", focused);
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
    camera.aim(destination);
    noLayers.hidden = !homes.every((context) => contextHidden(context.id));
    drawNav();
    renderMap(currentTerm());
  }
  function choose(term, reviewing = false, record = true) {
    if (pickTerm(term)) return;
    if (hidden.has(term.context)) return;
    reveal(term.context);
    related = crossed = undefined;
    selectionScales.length = 0;
    if (soloSelection && soloSelection.key !== term.id) soloSelection = undefined;

    if (
      record &&
      (area ||
        trail[cursor]?.term !== term ||
        reviewing !== trail[cursor]?.review ||
        trail[cursor]?.related ||
        trail[cursor]?.crossed ||
        (reviewing && trail[cursor]?.category !== category))
    ) {
      trail.splice(++cursor, trail.length, {
        term,
        review: reviewing,
        category,
      });
    }

    if (selected?.context !== term.context) {
      if (!levels.showTerms) expandedNav.clear();
    }
    area = undefined;

    active = term.context;
    group = undefined;
    selected = term;
    levels.openContext(homesById.get(active));

    pane = reviewing ? "review" : "term";
    if (editing(app) && !reviewing) info.hidden = false;

    drawInfo();
    redraw("selection");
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
    const sentences = [
      ...term.relations.map((r) => sentence(app, term, r)),
      ...(ix.incoming.get(term.id) ?? []).filter((i) => i.from !== term).map((i) => sentence(app, i.from, i.relation)),
    ];
    return frag(
      sentences.length
        ? h(
            "details",
            { class: "review-tools" },
            h("summary", {}, "Sentences (" + sentences.length + ")"),
            sentences.map((renderedSentence) => h("p", {}, renderedSentence)),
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
  function drawInfo(linkedHistory) {
    if (pane === "review") reviewingProposal = category === "Proposed terms" && !!review?.term;
    const href = pageHref(area, selected?.id, pane);
    mapSwitch.link.href = href;
    root.dataset.selection =
      area || selected ? selectionParams().toString() : pane === "findings" ? "panel=findings" : "";
    timeline.select(related || crossed ? undefined : currentTerm());
    root.classList.toggle("area-selected", !!area && !related && !crossed);
    root.classList.toggle("without-term", !!related || !!crossed || !currentTerm());
    if ((area || related || crossed) && root.classList.contains("show-time")) {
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
      selectionHeading(kind, parents, title, facts, titleClass, [
        link,
        h(
          "a",
          {
            class: "atlas-tool open-page",
            href,
            "data-tip": "Open " + (title.textContent ?? title) + " in Page View",
            "aria-label": "Open " + (title.textContent ?? title) + " in Page View",
          },
          icon("page"),
          "Page",
        ),
      ]);
    let content;
    if (pane === "review") content = drawReview();
    else if (pane === "history") content = historyView(app, linkedHistory);
    else if (pane === "findings") content = findingsPanel(app);
    else if (crossed) {
      const aggregate = pairs.get(pairKey(crossed.from, crossed.to));
      if (aggregate?.sources) {
        content = frag(
          heading(
            "Folded Crossings",
            [place(crossed.from), place(crossed.to)],
            "Connections",
            [plural(aggregate.sources.length, "Crossing")],
            "context-title",
          ),
          ...aggregate.sources.map(({ a, b }) =>
            frag(h("h2", {}, crossingTitle(app, a, b)), crossingDetails(app, a, b)),
          ),
        );
      } else {
        const found = crossingBetween(model, crossed.from, crossed.to);
        const total =
          found.out.relationships.length +
          found.back.relationships.length +
          found.out.mentions.length +
          found.back.mentions.length;
        content = frag(
          heading(
            found.relationship ? "Context Relationship" : "Crossing",
            [place(crossed.from), place(crossed.to)],
            frag(
              crossingTitle(app, crossed.from, crossed.to),
              found.relationship && crossingRemoval(app, found.relationship, true),
            ),
            [
              plural(found.out.relationships.length + found.back.relationships.length, "relationship"),
              plural(found.out.mentions.length + found.back.mentions.length, "mention"),
              !total && "nothing crosses",
            ],
            "context-title",
          ),
          crossingDetails(app, crossed.from, crossed.to),
        );
      }
    } else if (related) {
      const [{ term, relation }] = related;
      const target = app.ix.termsById.get(relation.target);
      const contexts = [
        ...new Set(related.flatMap((r) => [r.term.context, app.ix.termsById.get(r.relation.target)?.context])),
      ];
      content = frag(
        heading(
          "Term Relationship",
          contexts.filter(Boolean).map((id) => place(id)),
          related.length > 1
            ? related.length + " Term Relationships"
            : term.name + " → " + (target?.name ?? relation.targetText),
          [related.length > 1 && "share this path"],
        ),
        relationDetails(
          app,
          related,
          related.length > 1
            ? (sourceTerm, selectedRelation) => {
                focused = true;
                pressed(focusMode, true);
                relate([{ relation: { term: sourceTerm.id, index: sourceTerm.relations.indexOf(selectedRelation) } }]);
              }
            : undefined,
        ),
      );
    } else if (area) {
      const context = homesById.get(area.context);
      const members = app.model.terms.filter(
        (t) => t.context === context.id && (!area.group || t.group === area.group),
      );
      content = frag(
        area.group
          ? heading(
              "Group",
              [place(context.id)],
              contextNameField(app, context.id, area.group, true, true),
              [plural(members.length, "term")],
              "group-title",
            )
          : heading(
              context.external ? "External System" : context.parent ? "Nested Bounded Context" : "Bounded Context",
              ancestors.get(context.id).map((id) => place(id)),
              contextNameField(app, context.id, context.name, false, true),
              [
                context.role,
                plural(members.length, "term"),
                context.groups.length && plural(context.groups.length, "group"),
              ],
              "context-title",
            ),
        !area.group && homes.some((c) => c.parent === context.id)
          ? h(
              "section",
              { class: "area-details" },
              h("h2", {}, "Nested contexts"),
              ...homes
                .filter((c) => c.parent === context.id)
                .map((c) => h("button", { class: "area-row", onclick: () => visit(c.id) }, c.name)),
            )
          : null,
        areaDetails(app, area, visit, cross),
      );
    } else if (selected) {
      content = frag(
        heading(
          "Term",
          [place(selected.context), selected.group && place(selected.context, selected.group)].filter(Boolean),
          termName(app, selected, selected.name, true),
          termFacts(app, selected),
          selected.status === "deprecated" ? "deprecated" : null,
        ),
        termDetails(app, selected, { outside: termOutside(app, selected) }),
        impact(app, selected, selected === linked),
      );
    } else
      content = h(
        "p",
        {},
        "Select a Bounded Context, Group, Term or Term Relationship, or the path between two contexts, to see its details.",
      );
    const headed = pane === "term" && Boolean(related || crossed || area || selected);
    const other = (step) =>
      trail[cursor + step]?.area || trail[cursor + step]?.related || trail[cursor + step]?.crossed;
    rename(back, area || related || crossed || other(-1) ? "Previous selection" : "Previous term");
    rename(forward, area || related || crossed || other(1) ? "Next selection" : "Next term");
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
        anchor.setAttribute("aria-description", "Show " + contextName(id) + " on the map to select it");
      }
    }
    panelTitle.textContent = panes[pane];
    panelControls.replaceChildren(grow, close);
    if (infoBody) infoBody.replaceWith(body);
    else info.append(body);
    info.querySelector(".review-progress")?.remove();
    const progress = reviewControls();
    if (progress) body.before(progress);
    if (related?.length === 1 && pane === "term") {
      const remove = body.querySelector(".relation-sentence [data-removal]");
      if (remove) {
        remove.setAttribute("data-selected-removal", "");
        body.querySelector(".selection-heading h1").append(remove);
      }
    }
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
    if (item.crossed) {
      // Show the place the path was selected from, then the path itself.
      if (item.area) inspect(item.area, true, false);
      else if (item.term) choose(item.term, false, false);
      cross(item.crossed.from, item.crossed.to, false);
      return;
    }
    if (item.related) {
      // Show the place the Term Relationship was selected from, then the Term Relationship itself.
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
    if (related || crossed || !camera.ready() || root.classList.contains("maximized")) return;
    const term = currentTerm();
    const context = area?.context ?? term?.context;
    const selectedGroup = area?.group ?? term?.group;
    const frames = [
      term && { term: term.id, group: selectedGroup },
      visibility.current.groupBoundaries && selectedGroup && { group: selectedGroup },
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
    if (crossed) {
      camera.centre(map.querySelector(".highway.chosen .edge-reach, .rim-card.chosen"));
      return;
    }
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

    if (term) {
      camera.centre(map.querySelector(`.node[data-node="${CSS.escape(term.id)}"]`) ?? plot);
    } else {
      camera.centre(region?.querySelector(".group-content") ?? plot);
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
      ...["review", "term", "history", "findings"].map((id) => {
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
    const anchor = event.target.closest("a") ?? event.target.querySelector(":scope.node > a");
    const link = anchor?.getAttribute("href");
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
      const historyQuery = new URLSearchParams(link.split("?")[1]);
      const at = historyQuery.get("at");
      drawInfo(historyQuery);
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
    if (
      !editing(app) &&
      lists.has("Working copy") &&
      linked &&
      (!query.has("category") || query.get("category") === "Working copy")
    ) {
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
    // Reuse the current camera destination so an automatically opened Timeline leaves room for the Selection.
    if (app.past?.uncommitted.length) renderMap(currentTerm());
    else if (selected && !timeline.strip.hidden) camera.refit();
  });
  root.addEventListener("editmode", () => {
    editTools.replaceChildren(modeControls(app));
    if (editing(app) && (selected || area || related || crossed)) {
      pane = "term";
      info.hidden = false;
    }
    drawInfo();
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
    { value: "auto", text: "Auto" },
    { value: "focus", text: "Selected" },
    { value: "hover", text: "On hover" },
    { value: "all", text: "All" },
    { value: "none", text: "None" },
  ]);
  map.dataset.labels = labels.value;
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

    const previous = workspace.labels;
    workspace.labels = value;
    map.dataset.labels = labels.value;
    if (previous === "none" || value === "none") redraw("keep");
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
  let restoreFocus = false;
  root.addEventListener("beginpick", () => {
    root.querySelector('[aria-label="Close map options"]')?.click();
    restoreFocus = focused;
    if (focused) focusMode.click();
  });
  root.addEventListener("endpick", () => {
    if (restoreFocus && !focused) focusMode.click();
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
  // It starts as the reader's system asks. Ticking it animates the map all the same.
  const motionSetting = h("input", {
    type: "checkbox",
    checked: animated(),
    onchange: () => {
      setAnimated(motionSetting.checked);
      if (crossed) redraw("keep");
    },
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
        else redraw(selected ? "selection" : "all");
      },
    });
    return { label, input };
  });
  const filterButtons = h("div", { class: "map-filters", role: "group", "aria-label": "Map visibility" });
  function syncFilters() {
    for (const button of filterButtons.children) pressed(button, visibility.current[button.dataset.filter]);
  }
  const visibility = visibilityRules(root, model.name, outsideFocus, (layoutChanged) => {
    syncFilters();
    if (layoutChanged) selectionScales.length = 0;
    if (!layoutChanged) redraw("keep");
    else if (related) focusRelation();
    else if (area) redraw(areaBounds(area.context, area.group));
    else redraw(selected ? "selection" : "all");
  });
  for (const [key, name] of [
    ["G", "groupBoundaries"],
    ["O", "outsideRelationships"],
    ["M", "mentions"],
  ]) {
    const { label } = visibility.controls.find((control) => control.name === name);
    filterButtons.append(
      h(
        "button",
        {
          type: "button",
          class: "atlas-tool",
          dataset: { filter: name, tip: label + " (" + key + ")" },
          "aria-label": label + " (" + key + ")",
          "aria-keyshortcuts": key,
          title: label + " (" + key + ")",
          onclick: () => visibility.toggle(name),
        },
        icon(name),
      ),
    );
  }
  syncFilters();
  const openRules = () => {
    if (mobile.compact()) mobile.close();
    settings.hidden = true;
    visibility.open();
  };
  const settings = h(
    "div",
    {
      class: "island atlas-settings",
      hidden: true,
    },
    h("strong", { class: "settings-heading" }, "View settings"),
    h("button", { class: "open-rules", onclick: openRules }, "Advanced visibility rules", icon("next")),
    h("div", { class: "hidden-style" }, "Outside Focus", outsideFocus),
    h(
      "p",
      { class: "focus-hint" },
      "Applies to Terms and Term Relationships outside the selection. Ghosts stay visible but can’t be selected.",
    ),
    h("div", { class: "hidden-style" }, "Term Relationships", edges),
    ...visibility.controls.map(({ label, input }) => h("label", {}, label, input)),
    h("div", { class: "hidden-style" }, "Labels", labels),
    h(
      "p",
      { class: "focus-hint" },
      "Auto shows labels on hover and for the selection. With Focus off, it shows all labels from 100% zoom.",
    ),
    h("label", {}, "Show minimap when zoomed in", miniSetting),
    h("label", {}, "Show context borders", borderSetting),
    h("div", { class: "hidden-style" }, h("span", {}, "Hidden contexts"), hiddenStyle),
    h("label", {}, "Animate movement and folds", motionSetting),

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
      "Choose a heading to fit its contents. Double-click a heading, Term or Term Relationship to open Details. Use the eye to grey out a context and hide its connections. In Map preferences, choose Remove to hide it completely.",
    ),
    h(
      "p",
      {},
      "Blue outlines mark contexts. Ochre dashes divide groups. Select an arrow on a path to see connected terms beyond the screen. Choose the path between two contexts to see what crosses between them. Focus on a Term Relationship to see its label and both Terms.",
    ),
    h(
      "p",
      {},
      "Choose a heading or Term Relationship to fit it on screen. Use Zoom to for Domain, Groups or Terms. Groups appear around 10% and Terms around 50%. Previous map view takes you back.",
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
      "Click a timeline point to see what changed. Click empty map space or press Escape to clear the selection. Your panels stay as you left them.",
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
  const editTools = h("div", { class: "edit-tools", role: "group", "aria-label": "Editing" }, modeControls(app));
  if (editTools.childElementCount) controls.append(editTools, h("i"));
  controls.append(
    zoomControl,
    fit,
    h("i"),
    mode,
    h("i"),
    previousView,
    filterButtons,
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
  // A first click can redraw the target or move it away before the second
  // click. Use the original screen position to keep the same selection.
  let firstClick;
  let openedDetails = false;
  let secondPress = false;
  const samePosition = (event) =>
    firstClick && Math.hypot(event.clientX - firstClick.x, event.clientY - firstClick.y) <= 5;
  root.addEventListener(
    "pointerdown",
    (event) => {
      // A camera redraw can delay release, so measure the interval at press time.
      secondPress = event.button === 0 && samePosition(event) && event.timeStamp - firstClick.timeStamp < 500;
      if (secondPress && map.contains(event.target)) event.stopPropagation();
    },
    true,
  );
  root.addEventListener(
    "click",
    (event) => {
      openedDetails = false;
      if (!event.detail || event.defaultPrevented || event.ctrlKey || event.metaKey) return;
      if (
        secondPress &&
        (map.contains(event.target) || tree.contains(event.target)) &&
        samePosition(event) &&
        (selected || area || related || crossed)
      ) {
        event.preventDefault();
        event.stopPropagation();
        firstClick = undefined;
        openedDetails = true;
        if (info.hidden || pane !== "term") togglePanel("term");
        return;
      }
      firstClick = event.target.closest(
        ".tree-name,.nav-term,.context-name,.group-name,.nodes a,.folded-term[href],.edge.selectable,.edge-label.selectable,.highway.selectable,.rim-crossing.selectable,.highway-count",
      )
        ? { timeStamp: event.timeStamp, x: event.clientX, y: event.clientY }
        : undefined;
    },
    true,
  );
  map.addEventListener(
    "dblclick",
    (event) => {
      if (openedDetails) event.preventDefault();
    },
    true,
  );
  map.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Element) ||
      event.target.closest(
        "a,button,[role=button],.node:not(.ghost),.edge.selectable,.edge-label.selectable,.highway.selectable,.highway-count,.map-heading,.mini,.map-pointers",
      )
    )
      return;
    if (selected || related || crossed || area || soloSelection || !info.hidden)
      root.dispatchEvent(new Event("deselect"));
  });
  root.addEventListener("deselect", () => {
    settings.hidden = help.hidden = true;
    root.classList.remove("show-time");
    root.dispatchEvent(new Event("dismisspreview"));
    root.querySelector('[data-tip="Term timeline"]')?.setAttribute("aria-expanded", "false");
    reviewingProposal = false;
    selected = area = active = group = related = crossed = soloSelection = undefined;
    selectionScales.length = 0;
    trail.length = 0;
    cursor = -1;
    pane = "term";
    drawInfo();
    redraw("keep");
    if (!map.inert) map.focus({ preventScroll: true });
  });
  const mobile = mobileMap(
    root,
    timeline.toggle,
    camera.refit,
    () => {
      if (related || crossed || area || selected) centreSelection();
      else camera.fit("all");
    },
    zoomControl,
    () => {
      rename(collapseNav, "Collapse navigation");
      if (!selected && !area && !related && !crossed) redraw("all");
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
      ...[mode, edges, labels, outsideFocus, hiddenStyle].flatMap((control) => control.choices()),
      ...levels.control.choices(),
      ...timeline.choices(),
      setting("Show minimap when zoomed in", miniSetting),
      setting("Show context borders", borderSetting),
      ...termSettings.map(({ label, input }) => setting(label, input)),
      ...visibility.controls.map(({ label, input }) => setting(label, input)),
      setting("Animate movement and folds", motionSetting),

      ...selectChoices("Map graphics", graphics.setting.querySelector("select")),
      setting("Show FPS counter", fpsSetting.querySelector("input")),
      toggle(focusMode),
      toggle(changes),
      action("Zoom in", zoomIn),
      action("Zoom out", zoomOut),
      action("Reset zoom to 100%", () => percent.click()),
      action("Fit visible contexts", () => fit.click()),
      action("Centre selection", centreSelection),

      action("Show all", showAll),
      action("Show or hide selection", toggleSelectionVisibility),
      action("Solo selection or exit solo", soloSelected),
      action("Toggle navigation", toggleNavigation),
      action("Toggle Details", () => togglePanel("term")),
      action("Toggle History", () => togglePanel("history")),
      action("Toggle Findings", () => togglePanel("findings")),
      action("Toggle Review", () => togglePanel("review")),
      action("Timeline", () =>
        mobile.compact() ? root.querySelector('[data-tip="Term timeline"]').click() : timeline.toggle.click(),
      ),
      action("Page View", showPage),
      action("Context Map", () => contextMap.click()),
      action("Verbs", () => verbs.click()),
      action("Advanced visibility rules", openRules),
      action("Keyboard shortcuts", () => dialogs.showHelp()),
      ...homes.flatMap((context) => {
        const select = (name) => {
          hidden.delete(context.id);
          if (name) hiddenGroups.delete(groupKey(context.id, name));
          visit(context.id, name);
        };
        return [
          {
            name: context.name,
            detail: context.external ? "External System" : "Bounded Context",
            keywords: context.id,
            run: () => select(),
          },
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
  const canStep = () => selected && !area && !related && !crossed;
  function stepInOrder(by, order) {
    const next = canStep()
      ? stepFrom(app, selected, by, order, (term) => termsShown(term) && !hiddenTerms.has(term.id))
      : null;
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
    g: () => visibility.toggle("groupBoundaries"),
    f: () => focusMode.click(),
    p: showPage,
    j: () => stepInOrder(1),
    k: () => stepInOrder(-1),
    m: () => visibility.toggle("mentions"),
    o: () => visibility.toggle("outsideRelationships"),
    "?": () => dialogs.showHelp(),
  };
  root.addEventListener("mapshortcut", ({ detail: event }) => {
    if (root.querySelector(".visibility-editor[open]")) return;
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
      if (!shiftKey && canStep() && (key === "arrowleft" || key === "arrowright")) {
        action = () => stepInOrder(key === "arrowleft" ? -1 : 1, "narrative");
      } else if (distance) {
        action = () => camera.pan(...distance);
        repeats = true;
      } else if (shiftKey && key === "h") action = () => togglePanel("history");
      else if (shiftKey && key === "g") action = toggleHiddenStyle;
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
    if (!linked && !fromLink && savedTerm && !historyOnly) {
      cursor = 0;
      selected = savedTerm;
      const savedPane = saved.get("panel");
      if (Object.hasOwn(panes, savedPane)) pane = editing(app) && savedPane === "review" ? "term" : savedPane;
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
      info.hidden = saved.get("closed") === "1" && !historyOnly && !(editing(app) && (selected || fromLink));
      workspace.level = level;
      if (!linked && saved.get("context") && homesById.has(saved.get("context"))) {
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
      if (!query.has("focus")) {
        focused = saved.get("focus") !== "0";
        pressed(focusMode, focused);
      }
      if (!query.has("changes")) {
        highlight = workspace.changes = saved.get("changes") === "1";
        pressed(changes, highlight);
      }
      if (saved.get("sideWidth")) resize(parseFloat(saved.get("sideWidth")));

      for (const id of saved.get("hidden")?.split(",") ?? []) if (homesById.has(id)) hidden.add(id);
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
  redraw(selected ? "selection" : "all");
  levels.reveal();
  return root;
}
