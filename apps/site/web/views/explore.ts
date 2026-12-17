import type { App } from "../app.ts";
import type { Term } from "@clarity/model";
import { h, s } from "../dom.ts";
import { finding, termLink } from "../ui.ts";
import {
  bounds,
  centre,
  modelMap,
  destination,
  pathFor,
  terrain,
  translate,
  type Box,
  type Point,
  type Region,
} from "./model-map.ts";
import { icon, tool } from "./explore-icons.ts";
import { details, timeline } from "./explore-details.ts";
import { historyView } from "./history.ts";

type Selection = Region | Term;
type Panel = "Review" | "Details" | "History";
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max));
const keyOf = (item: Selection) => ("terms" in item ? item.context.id : item.context);

export function exploreView(app: App) {
  const { model, ix } = app,
    query = app.route.query;
  const { regions, places, routes } = modelMap(model, innerWidth < 620);
  const contexts = regions.filter((r) => !r.group);
  const folded = new Set(contexts.map((c) => c.id)),
    hidden = new Set<string>();
  const root = h("div", { class: "explore" });
  const map = h("div", {
    class: "explore-map",
    tabindex: 0,
    role: "region",
    "aria-label": "Model Map. Drag to pan, pinch or Ctrl and scroll to zoom.",
  });
  const world = h("div", { class: "map-world" });
  const frame = s(
    "svg",
    { class: "map-lines", width: 1, height: 1, "aria-hidden": "true" },
    s(
      "defs",
      {},
      s(
        "marker",
        { id: "route-end", markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: "auto" },
        s("path", { d: "M0 0L8 4 0 8 2 4Z", fill: "var(--path)" }),
      ),
    ),
  );
  const exits = h("div", { class: "map-exits" });
  const pop = h("div", { class: "map-pop island", hidden: true });
  const tip = h("div", { class: "map-tip island", role: "tooltip", hidden: true });
  const nav = h("nav", { class: "explore-nav island", "aria-label": "Explore model" });
  const info = h("aside", { class: "info-panel island", hidden: true, "aria-label": "Details" });
  const rail = h("nav", { class: "map-rail island", "aria-label": "Information panels" });
  const inspector = h("div", { class: "map-inspector" }, rail, info);
  const controls = h("div", { class: "map-controls island", role: "group", "aria-label": "Map settings" });
  const strip = h("div", { class: "map-time island", hidden: true });
  const settings = h("div", { class: "map-settings island", hidden: true });
  const search = h("input", {
    class: "explore-search",
    type: "search",
    "aria-label": "Find a term",
    placeholder: "Find a term",
  });
  const tree = h("div", { class: "map-tree" });
  const percent = h("button", { title: "Reset zoom", onclick: () => zoom(1 / scale) });
  const small = () => root.clientWidth <= 850;
  const drawer = tool("menu", "Browse model", () => root.classList.toggle("browsing"));
  root.append(map, exits, drawer, nav, inspector, controls, settings, strip, pop, tip);
  map.append(world);
  world.append(frame);
  let selection: Selection | undefined;
  let pane: Panel = "Details",
    category = "Proposed terms";
  let depth = 0,
    scale = 1,
    x = 0,
    y = 0,
    level = 0,
    manualScale = 0;
  let automatic = true,
    bundle = query.get("bundle") !== "0",
    edges = true,
    labels = "Selected",
    focus = query.get("focus") !== "0",
    changes = query.get("changes") === "1";
  let whole = false,
    timeOpen = false;
  const selectedTerm = () => (selection && !("terms" in selection) ? selection : undefined);
  const trail: Selection[] = [];
  let cursor = -1;
  const changed = new Set<string>();
  const levelNames = ["Contexts", "Groups", "Terms", "Detail"];
  const scaleName = h("span", { class: "scale-label" });
  const context = (id: string) => contexts.find((c) => c.id === id)!;
  const groups = (id: string) => regions.filter((g) => g.group && g.context.id === id);
  const lists = () => {
    const terms = model.terms;
    return new Map([
      ["Proposed terms", terms.filter((t) => t.status === "proposed")],
      ["Working copy", terms.filter((t) => changed.has(t.id))],
      ["Deprecated terms", terms.filter((t) => t.status === "deprecated")],
      ["Shared names", [...app.sharedNames.values()].flat()],
      ["Findings", terms.filter((t) => app.findingsByTerm.get(t.id)?.some((d) => d.severity !== "info"))],
    ] as [string, Term[]][]);
  };
  const toggle = (r: Region) => {
    if (folded.has(r.id)) folded.delete(r.id);
    else folded.add(r.id);
    manualScale = scale;
    draw();
  };
  const plots = regions.map((r) => {
    const group = !!r.group;
    const border = h("div", {
      class: group ? "group-border" : "context-border",
      style: `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`,
    });
    const label = h("button", { class: "map-heading", onclick: () => select(r, false) }, r.group ?? r.context.name);
    const fold = h("button", { class: "map-fold", onclick: () => toggle(r) });
    const heading = h("div", { class: ["region-heading", group && "group-name"] }, fold, label);
    const rings = group ? null : terrain(r);
    if (rings) frame.append(rings);
    world.append(border, heading);
    return { r, border, heading, fold, rings };
  });
  const lines = routes.map((route) => {
    const casing = s("path", { class: "route-case" });
    const path = s("path", { class: "map-path", "marker-end": "url(#route-end)" });
    const label = s("text", { class: "route-label", "text-anchor": "middle" }, route.label);
    const line = s("g", { class: "map-route" }, casing, path, label);
    frame.append(line);
    return { route, line, casing, path, label };
  });
  const nodes = [...places.values()].map((p) => {
    const node = h(
      "button",
      { class: "map-term", dataset: { term: p.term.id }, onclick: () => select(p.term) },
      p.term.name,
    );
    world.append(node);
    return { p, node };
  });
  function draw() {
    const term = selectedTerm(),
      matches = new Set(
        pane === "Review" && !info.hidden
          ? lists()
              .get(category)
              ?.map((t) => t.context)
          : [],
      );
    const nearby = new Set<string>();
    world.classList.toggle("focus-mode", !!term && focus);
    world.dataset.labels = labels;
    for (const { r, border, heading, fold, rings } of plots) {
      const c = r.context.id;
      const closed = folded.has(r.id);
      heading.hidden = hidden.has(c) || (!!r.group && folded.has(c));
      border.hidden = heading.hidden || (!!r.group && r.y === context(c).y);
      if (rings) rings.style.display = hidden.has(c) ? "none" : "";
      border.classList.toggle("attention", matches.has(c));
      border.classList.toggle("marked", !!selection && keyOf(selection) === c);
      heading.classList.toggle("region-closed", closed);
      heading.classList.toggle("chosen", r === selection);
      heading.style.transform =
        translate(closed ? centre(r) : { x: centre(r).x, y: r.y + (r.group ? 32 : -37) }) + " translate(-50%,-50%)";
      fold.setAttribute("aria-expanded", String(!closed));
      fold.title = (closed ? "Expand " : "Collapse ") + (r.group ?? r.context.name);
      fold.setAttribute("aria-label", fold.title);
      fold.textContent = closed ? "+" : "−";
    }
    for (const { route, line, path, casing, label } of lines) {
      const { from, to } = route;
      const { a, b, d, mid } = pathFor(route, folded, bundle);
      const direct = from.term === term || to.term === term;
      if (direct) nearby.add((from.term === term ? to : from).term.id);
      line.classList.toggle("direct", direct);
      if (direct) frame.append(line);
      const visible = edges && !hidden.has(from.parent.id) && !hidden.has(to.parent.id) && (a.x !== b.x || a.y !== b.y);
      line.style.opacity = visible ? "" : "0";
      line.style.pointerEvents = visible ? "" : "none";
      for (const el of [path, casing]) el.setAttribute("d", d);
      label.setAttribute("x", String(mid.x));
      label.setAttribute("y", String(mid.y));
      label.style.display = a === from && b === to ? "" : "none";
    }
    for (const { p, node } of nodes) {
      const at = destination(p, folded);
      node.hidden = hidden.has(p.parent.id);
      node.inert = at !== p;
      node.style.transform = translate(at) + " translate(-50%,-50%) scale(" + (at === p ? 1 : 0.15) + ")";
      node.classList.toggle("current", term === p.term);
      node.classList.toggle("neighbour", nearby.has(p.term.id));
      node.classList.toggle("changed", changes && (changed.has(p.term.id) || p.term.status !== "accepted"));
      node.classList.toggle("proposed", p.term.status === "proposed");
    }
    timeButton.disabled = !term;
    scaleName.textContent = levelNames[level];
    drawTree();
    pointers();
  }
  function area() {
    const left = !small() && !root.classList.contains("nav-closed") ? nav.offsetWidth + 40 : 24;
    const right = !small() && !info.hidden ? info.offsetWidth + 40 : 24;
    const bottom = (small() && !info.hidden ? root.clientHeight * 0.43 : 0) + (strip.hidden ? 85 : 146);
    const top = small() ? 68 : 50;
    return {
      x: left,
      y: top,
      w: Math.max(100, root.clientWidth - left - right),
      h: Math.max(100, root.clientHeight - bottom - top),
    };
  }
  function move() {
    world.style.transform = translate({ x, y }) + " scale(" + scale + ")";
    world.style.setProperty("--reverse", String(clamp(1 / scale, 0.65, 7)));
    percent.textContent = Math.round(scale * 100) + "%";
    pop.hidden = tip.hidden = true;
    pointers();
  }
  function fit(box?: Box) {
    const target = box ?? bounds(contexts.filter((c) => !hidden.has(c.id)));
    const available = area(),
      middle = centre(available),
      at = centre(target);
    scale = Math.min(1.35, available.w / (target.w + 100), available.h / (target.h + 145));
    x = middle.x - at.x * scale;
    y = middle.y - at.y * scale;
    manualScale = scale;
    move();
  }
  function setLevel(n: number) {
    level = n;
    folded.clear();
    for (const r of regions) if ((n === 0 && !r.group) || (n === 1 && r.group)) folded.add(r.id);
    draw();
  }
  function zoom(factor: number, anchor = centre(area())) {
    const next = clamp(scale * factor, 0.035, 3.4);
    const n = next < 0.38 ? 0 : next < 0.62 ? 1 : next < 1.35 ? 2 : 3;
    x = anchor.x + ((x - anchor.x) * next) / scale;
    y = anchor.y + ((y - anchor.y) * next) / scale;
    const up = next > scale;
    scale = next;
    if (automatic && (!manualScale || Math.abs(Math.log(scale / manualScale)) > 0.36)) {
      if (up && n > level) {
        for (const r of regions) if (!r.group || n >= 2) folded.delete(r.id);
        level = n;
        draw();
      } else if (!up && n < level) setLevel(n);
      manualScale = 0;
    }
    move();
  }
  function pointers() {
    exits.replaceChildren();
    const term = selectedTerm();
    if (!edges || !term || hidden.has(term.context)) return;
    const box = area(),
      at = destination(places.get(term.id)!, folded);
    const origin = { x: x + scale * at.x, y: y + scale * at.y };
    if (origin.x < box.x || origin.y < box.y || origin.x > box.x + box.w || origin.y > box.y + box.h) return;
    const points: { x: number; y: number; angle: number; terms: Set<Term> }[] = [];
    for (const route of routes) {
      const { from, to } = route;
      const other = from.term === term ? to : to.term === term ? from : null;
      if (!other || hidden.has(other.parent.id)) continue;
      // Follow the actual shared stretch to the viewport edge, including reverse travel.
      const { a, b, u, v } = pathFor(route, folded, bundle);
      const path = from.term === term ? [u, v, b] : [v, u, a];
      const screen = path.map((p) => ({ x: x + p.x * scale, y: y + p.y * scale }));
      const outside = (p: Point) => p.x < box.x || p.x > box.x + box.w || p.y < box.y || p.y > box.y + box.h;
      if (!outside(screen[2])) continue;
      const i = screen.findIndex(outside);
      const prev = screen[i - 1] ?? origin;
      const dx = screen[i].x - prev.x,
        dy = screen[i].y - prev.y;
      const k = Math.min(
        dx ? (box.x + (dx > 0 ? box.w : 0) - prev.x) / dx : Infinity,
        dy ? (box.y + (dy > 0 ? box.h : 0) - prev.y) / dy : Infinity,
      );
      const px = prev.x + dx * k,
        py = prev.y + dy * k;
      const close = points.find((p) => Math.hypot(px - p.x, py - p.y) < 48);
      if (close) close.terms.add(other.term);
      else points.push({ x: px, y: py, angle: Math.atan2(dy, dx), terms: new Set([other.term]) });
    }
    for (const p of points) {
      const button = tool("arrow", "Connected terms off screen", () => {
        pop.replaceChildren(
          h("strong", {}, "Connected terms"),
          ...[...p.terms].map((t) =>
            h("div", { class: "map-row" }, termLink(app, t), h("small", {}, context(t.context).context.name)),
          ),
        );
        popup(pop, p.x, p.y);
      });
      button.style.cssText = `left:${p.x}px;top:${p.y}px;transform:translate(-50%,-50%) rotate(${p.angle}rad)`;
      exits.append(button);
    }
  }
  function popup(el: HTMLElement, px: number, py: number) {
    el.hidden = false;
    el.style.left = clamp(px + 12, 10, root.clientWidth - el.offsetWidth - 10) + "px";
    el.style.top = clamp(py + 12, 10, root.clientHeight - el.offsetHeight - 10) + "px";
  }
  function termBox(item: Term) {
    const p = places.get(item.id)!;
    const w = small() ? 265 : Math.min(760, area().w * 0.94);
    // When a whole group fits, keep the neighbours in frame with the selected term.
    if (!small() && p.region.h <= 430 && area().w >= 600) return p.region;
    return { x: p.x - w / 2, y: p.y - 135, w, h: 270 };
  }
  function select(item: Selection, reveal = true, record = true, review = false) {
    selection = item;
    pane = review ? "Review" : "Details";
    if (record) trail.splice(++cursor, trail.length, item);
    info.hidden = false;
    root.classList.remove("browsing");
    const id = keyOf(item);
    hidden.delete(id);
    let box: Box = context(id);
    if (reveal) {
      folded.delete(id);
      level = 2;
      if ("terms" in item) {
        box = item;
        if (item.group) folded.delete(item.id);
        else for (const r of groups(id)) folded.delete(r.id);
      } else {
        const p = places.get(item.id)!;
        folded.delete(p.region.id);
        box = termBox(item);
      }
    }
    refreshPanel();
    draw();
    if (reveal) fit(box);
    else if ("terms" in item) fit(folded.has(id) ? undefined : item);
  }
  function showAll() {
    hidden.clear();
    setLevel(0);
    fit();
  }
  function drawTree() {
    const q = search.value.trim().toLowerCase();
    const row = (t: Term) =>
      h(
        "button",
        {
          class: ["map-row", selection === t && "current"],
          onclick: () => {
            search.value = "";
            select(t);
          },
        },
        t.name,
        q && h("small", {}, context(t.context).context.name),
      );
    if (q) {
      const hits = model.terms.filter((t) =>
        [t.name, t.group, context(t.context).context.name, t.status, ...t.avoid].join(" ").toLowerCase().includes(q),
      );
      tree.replaceChildren(...hits.map(row));
      if (!hits.length) tree.textContent = "No terms found";
      return;
    }
    tree.replaceChildren(
      ...model.contexts.map((c) => {
        const r = context(c.id),
          off = hidden.has(c.id);
        const eye = tool("eye", (off ? "Show " : "Hide ") + c.name, () => {
          if (off) hidden.delete(c.id);
          else hidden.add(c.id);
          draw();
          fit();
        });
        eye.setAttribute("aria-pressed", String(!off));
        return h(
          "div",
          { class: ["tree-context", off && "invisible"] },
          h(
            "div",
            { class: ["map-row", !!selection && keyOf(selection) === c.id && "current"] },
            h("button", { onclick: () => select(r) }, c.name),
            eye,
          ),
          depth > 0 &&
            groups(c.id).map((g) =>
              h(
                "div",
                { class: "tree-group" },
                h("button", { class: "map-row", onclick: () => select(g) }, g.group),
                depth === 2 && g.terms.map(row),
              ),
            ),
          depth === 2 && r.terms.filter((t) => !t.group).map(row),
        );
      }),
    );
  }
  const depthInput = h("input", {
    type: "range",
    min: 0,
    max: 2,
    value: 0,
    "aria-label": "Navigation depth",
    oninput: () => {
      depth = depthInput.valueAsNumber;
      drawTree();
    },
  });
  search.addEventListener("input", drawTree);
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && search.value) tree.querySelector("button")?.click();
  });
  nav.append(
    h(
      "div",
      { class: "map-brand" },
      icon("logo"),
      h("h1", {}, model.name),
      tool("close", "Collapse navigation", () => {
        root.classList.remove("browsing");
        if (!small()) root.classList.add("nav-closed");
        fit();
      }),
    ),
    search,
    h(
      "div",
      { class: "map-depth" },
      ["Contexts", "Groups", "Terms"].map((name, i) =>
        h(
          "button",
          {
            onclick: () => {
              depthInput.valueAsNumber = depth = i;
              drawTree();
            },
          },
          name,
        ),
      ),
    ),
    depthInput,
    tree,
    h("button", { class: "fit-all", onclick: showAll }, icon("fit"), "Fit entire model"),
  );
  drawer.addEventListener("click", () => {
    root.classList.remove("nav-closed");
    if (!small()) fit();
  });
  function updateTime() {
    const t = selectedTerm();
    strip.hidden = !t || !timeOpen;
    if (t && timeOpen)
      strip.replaceChildren(
        timeline(app, t, whole, () => {
          whole = !whole;
          updateTime();
        }),
      );
  }
  function reviewList() {
    const sections = lists();
    const list = sections.get(category) ?? [];
    const picker = h(
      "select",
      { "aria-label": "Review category" },
      [...sections].map(([name, terms]) =>
        h("option", { value: name, selected: name === category }, name, " (", terms.length, ")"),
      ),
    );
    picker.addEventListener("change", () => {
      category = picker.value;
      const first = sections.get(category)?.[0];
      if (first) select(first, true, true, true);
      else {
        refreshPanel();
        draw();
      }
    });
    return h(
      "div",
      { class: "map-review" },
      picker,
      h(
        "div",
        { class: "queue-list" },
        list.map((t) =>
          h(
            "button",
            { class: ["map-row", selection === t && "current"], onclick: () => select(t, true, true, true) },
            t.name,
            h("small", {}, context(t.context).context.name),
          ),
        ),
        category === "Findings" && app.looseFindings.map((d) => finding(app, d)),
        !list.length && category !== "Findings" && h("p", {}, "Nothing to review here."),
      ),
      selection && list.includes(selectedTerm()!) && details(app, selection, regions, select),
    );
  }
  function refreshPanel() {
    updateTime();
    const expanded = root.classList.contains("maximized");
    const close = () => {
      info.hidden = true;
      root.classList.remove("maximized");
      refreshPanel();
      draw();
      fit();
    };
    rail.replaceChildren(
      ...(["Review", "Details", "History"] as const).map((name) => {
        const active = !info.hidden && pane === name;
        const button = tool(name === "Review" ? "review" : name === "Details" ? "details" : "history", name, () => {
          if (active) return close();
          pane = name;
          info.hidden = false;
          root.classList.remove("browsing");
          if (name === "Review") {
            const sections = lists();
            if (!sections.get(category)?.length)
              category = [...sections].find(([, terms]) => terms.length)?.[0] ?? "Findings";
            const first = sections.get(category)?.[0];
            if (first) return select(first, true, true, true);
          }
          refreshPanel();
          draw();
          fitSelection();
        });
        if (active) button.append(name);
        button.setAttribute("aria-pressed", String(active));
        return button;
      }),
    );
    const params = new URLSearchParams();
    if (selection && !info.hidden) {
      if ("terms" in selection) {
        params.set("context", selection.context.id);
        if (selection.group) params.set("group", selection.group);
      } else params.set("term", selection.id);
    }
    if (!info.hidden) params.set("panel", pane === "Details" ? "term" : pane.toLowerCase());
    root.dataset.selection = params.toString();
    if (info.hidden) return;
    const back = tool("back", "Previous selection", () => select(trail[--cursor], true, false));
    const next = tool("next", "Next selection", () => select(trail[++cursor], true, false));
    back.disabled = cursor <= 0;
    next.disabled = cursor >= trail.length - 1;
    const copy = tool("link", "Copy link to selection", () => {
      if (!selection) return;
      params.set("bundle", bundle ? "1" : "0");
      params.set("focus", focus ? "1" : "0");
      const address = location.href.split("#")[0] + "#/explore?" + params;
      const fallback = () => {
        const input = h("input", { value: address, readonly: true, "aria-label": "Selection link" });
        info.prepend(input);
        input.select();
      };
      if (!navigator.clipboard) return fallback();
      void navigator.clipboard.writeText(address).then(() => {
        copy.textContent = "✓";
      }, fallback);
    });
    copy.disabled = !selection;
    const grow = tool("expand", expanded ? "Restore panel" : "Expand panel to full screen", () => {
      root.classList.toggle("maximized");
      refreshPanel();
    });
    info.replaceChildren(
      h("div", { class: "panel-actions" }, back, next, copy, grow, tool("close", "Hide panel", close)),
      h(
        "div",
        { class: "info-body" },
        pane === "History"
          ? historyView(app)
          : pane === "Review"
            ? reviewList()
            : selection
              ? details(app, selection, regions, select)
              : h("p", {}, "Choose a context, group or term on the map."),
      ),
    );
    const active = info.querySelector<HTMLElement>(".queue-list .current");
    if (active) active.parentElement!.scrollTop = active.offsetTop - active.parentElement!.offsetTop;
  }
  function fitSelection() {
    if (!selection) return fit();
    if ("terms" in selection) return fit(selection);
    fit(termBox(selection));
  }
  function option(label: string, checked: boolean, apply: (value: boolean) => void) {
    const input = h("input", { type: "checkbox", checked });
    input.addEventListener("change", () => {
      apply(input.checked);
      draw();
    });
    return h("label", {}, input, label);
  }
  const labelMode = h(
    "select",
    { "aria-label": "Route labels" },
    ["Selected", "All", "Hover"].map((l) => h("option", {}, l)),
  );
  labelMode.addEventListener("change", () => {
    labels = labelMode.value;
    draw();
  });
  settings.append(
    h("strong", {}, "View settings"),
    option("Automatic zoom levels", automatic, (v) => (automatic = v)),
    option("Show connections", edges, (v) => (edges = v)),
    option("Bundle routes between contexts", bundle, (v) => (bundle = v)),
    option("Focus on neighbours", focus, (v) => (focus = v)),
    option("Highlight changes", changes, (v) => (changes = v)),
    h("label", {}, "Route labels ", labelMode),
    h(
      "p",
      {},
      "Blue borders mark contexts. Ochre dashes divide groups. Drag to pan and pinch or Ctrl + scroll to zoom.",
    ),
    h("a", { href: "#/overview" }, "Context Map"),
    " · ",
    h("a", { href: "#/verbs" }, "Verbs"),
  );
  const timeButton = tool("history", "Term timeline", () => {
    timeOpen = !timeOpen;
    updateTime();
    fitSelection();
  });
  controls.append(
    tool("minus", "Zoom out", () => zoom(0.8)),
    percent,
    tool("plus", "Zoom in", () => zoom(1.25)),
    tool("fit", "Fit visible contexts", () => fit()),
    scaleName,
    tool("layers", "Expand all contexts", () => {
      setLevel(2);
      fit();
    }),
    tool("collapse", "Collapse all contexts", () => {
      setLevel(0);
      fit();
    }),
    timeButton,
    tool("settings", "View settings", () => (settings.hidden = !settings.hidden)),
  );
  const pointersDown = new Map<number, Point>();
  function fingers() {
    const [a, b] = pointersDown.values();
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, d: 0 };
  }
  let dragged = false;
  map.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (!pointersDown.size) dragged = false;
    pointersDown.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  map.addEventListener("pointermove", (e) => {
    const p = pointersDown.get(e.pointerId);
    if (!p || (!dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5)) return;
    dragged = true;
    map.setPointerCapture(e.pointerId);
    const before = fingers();
    pointersDown.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = fingers();
    x += after.x - before.x;
    y += after.y - before.y;
    if (before.d && after.d) zoom(after.d / before.d, after);
    else move();
  });
  map.addEventListener("pointercancel", (e) => pointersDown.delete(e.pointerId));
  map.addEventListener("pointerup", (e) => {
    pointersDown.delete(e.pointerId);
  });
  map.addEventListener(
    "click",
    (e) => {
      if (dragged && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  map.addEventListener("dblclick", (e) => {
    if (e.target instanceof Element && !e.target.closest("button")) zoom(1.5, { x: e.clientX, y: e.clientY });
  });
  map.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY });
      else {
        x -= e.deltaX;
        y -= e.deltaY;
        move();
      }
    },
    { passive: false },
  );
  map.addEventListener("keydown", (e) => {
    if (e.key === "+" || e.key === "=") zoom(1.25);
    else if (e.key === "-") zoom(0.8);
    else if (e.key === "0") fit();
    else if (e.key.startsWith("Arrow")) {
      x += e.key === "ArrowRight" ? -50 : e.key === "ArrowLeft" ? 50 : 0;
      y += e.key === "ArrowDown" ? -50 : e.key === "ArrowUp" ? 50 : 0;
      move();
    } else return;
    e.preventDefault();
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      settings.hidden = pop.hidden = tip.hidden = true;
      root.classList.remove("maximized", "browsing");
      refreshPanel();
    }
  });
  root.addEventListener("pointerdown", (e) => {
    if (!(e.target instanceof Node)) return;
    if (!pop.contains(e.target)) pop.hidden = true;
    if (!settings.contains(e.target) && !controls.contains(e.target)) settings.hidden = true;
    if (map.contains(e.target)) root.classList.remove("browsing");
  });
  function termFor(el: Element) {
    const target = el.closest<HTMLElement>("[data-term],a[href^='#/term/']");
    const id = target?.dataset.term ?? target?.getAttribute("href")?.slice(7);
    return id ? ix.termsById.get(decodeURIComponent(id)) : undefined;
  }
  root.addEventListener("mouseover", (e) => {
    if (!(e.target instanceof Element)) return;
    const t = termFor(e.target);
    if (!t || pointersDown.size) return;
    tip.replaceChildren(h("strong", {}, t.name), h("div", {}, t.definition.replaceAll("**", "")));
    popup(tip, e.clientX, e.clientY);
  });
  root.addEventListener("mouseout", () => (tip.hidden = true));
  root.addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey || !(e.target instanceof Element)) return;
    const link = e.target.closest("a")?.getAttribute("href");
    if (!link) return;
    const item =
      termFor(e.target) ??
      (link.startsWith("#/context/") ? context(decodeURIComponent(link.slice(10).split("?")[0])) : undefined);
    if (item) {
      e.preventDefault();
      select(item);
    }
  });
  function pastReady() {
    for (const change of app.past?.uncommitted ?? []) if ("term" in change) changed.add(change.term);
    refreshPanel();
    draw();
  }
  root.addEventListener("pastready", pastReady);
  const linked = ix.termsById.get(query.get("term") ?? "");
  const areaId = query.get("context");
  const initial =
    linked ?? regions.find((r) => r.context.id === areaId && (r.group ?? "") === (query.get("group") ?? ""));
  // Layout needs the actual viewport after the application mounts this page.
  requestAnimationFrame(() => {
    if (!root.isConnected) return;
    pastReady();
    if (initial) {
      const review = query.get("panel") === "review";
      if (linked && review) category = [...lists()].find(([, items]) => items.includes(linked))?.[0] ?? category;
      select(initial, true, true, review);
    } else fit();
    if (query.get("panel") === "history" || (!initial && query.get("panel") === "review")) {
      pane = query.get("panel") === "history" ? "History" : "Review";
      info.hidden = false;
      refreshPanel();
      fitSelection();
    }
    let w = root.clientWidth,
      height = root.clientHeight;
    const observer = new ResizeObserver(() => {
      if (!root.isConnected) return observer.disconnect();
      if (w !== root.clientWidth || height !== root.clientHeight) {
        w = root.clientWidth;
        height = root.clientHeight;
        fitSelection();
      }
    });
    observer.observe(root);
    requestAnimationFrame(() => root.classList.add("animated"));
  });
  return root;
}
