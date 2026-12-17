import { h } from "../dom.ts";
import { termHref } from "../graphs.ts";
import { icon } from "./explore-icons.js";
const inside = (p, r) => p.x >= r.x && p.y >= r.y && p.x <= r.x + r.width && p.y <= r.y + r.height;
const overlaps = (a, b, pad = 5) =>
  a.x < b.x + b.width + pad && a.x + a.width + pad > b.x && a.y < b.y + b.height + pad && a.y + a.height + pad > b.y;
const middle = (b) => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});
// Follow the actual orthogonal line, including its bends. An island covering the
// far endpoint acts like a viewport boundary, even on a wide monitor.
function firstExit(points, screen, islands) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const vx = b.x - a.x,
      vy = b.y - a.y;
    let hit;
    let first = Infinity;
    function intersect(t, dx, dy, r) {
      if (t < 0 || t > 1 || t >= first) return;
      const x = a.x + vx * t,
        y = a.y + vy * t;
      if (dx && (y < r.y || y > r.y + r.height)) return;
      if (dy && (x < r.x || x > r.x + r.width)) return;
      hit = {
        x,
        y,
        dx,
        dy,
        points: points.slice(0, i),
      };
      first = t;
    }
    for (const r of [screen, ...islands]) {
      // For the screen we cross the far side, for a panel we enter the near side.
      const direction = r === screen ? 1 : -1;
      const x = vx * direction > 0 ? r.x + r.width : r.x;
      const y = vy * direction > 0 ? r.y + r.height : r.y;
      if (vx) intersect((x - a.x) / vx, Math.sign(vx), 0, r);
      if (vy) intersect((y - a.y) / vy, 0, Math.sign(vy), r);
    }
    if (hit) return hit;
  }
  return undefined;
}

// Walk back along the route until the arrow clears the edge of the screen
// or inspector. Never offset it sideways and draw a leader back to the path.
function marker(exit, screen, occupied) {
  const size = 32;
  let end = exit;
  for (const start of exit.points.toReversed()) {
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const dx = Math.sign(end.x - start.x),
      dy = Math.sign(end.y - start.y);
    for (let distance = end === exit ? 23 : 0; distance <= length; distance += 4) {
      const x = end.x - dx * distance,
        y = end.y - dy * distance;
      const box = { x: x - size / 2, y: y - size / 2, width: size, height: size };
      if (
        inside(box, screen) &&
        inside({ x: x + size / 2, y: y + size / 2 }, screen) &&
        !occupied.some((r) => overlaps(box, r, 2))
      )
        return { x, y, dx, dy };
    }
    end = start;
  }
  return undefined;
}
export function installPointers(app, panel, world) {
  const root = panel.parentElement;
  const layer = h("div", { class: "map-pointers" });

  panel.append(layer);
  const links = new Map();
  const menu = h("nav", { class: "exit-menu", "aria-label": "Connected terms", hidden: true });
  root.append(menu);
  let active;
  function dismiss() {
    active?.setAttribute("aria-expanded", "false");
    active = undefined;
    menu.hidden = true;
    menu.replaceChildren();
  }
  function toggle(button, destinations) {
    const open = button === active;
    dismiss();
    if (open) return;
    active = button;
    button.setAttribute("aria-expanded", "true");
    for (const { term, context, name, title } of destinations.values()) {
      menu.append(
        h("a", { href: termHref(term), title, dataset: { term } }, h("small", {}, context), h("strong", {}, name)),
      );
    }
    menu.hidden = false;
    const r = button.getBoundingClientRect();
    const bounds = root.getBoundingClientRect();
    const x = r.left - bounds.left,
      y = r.top - bounds.top;
    const left = x + r.width + 8 + menu.offsetWidth <= bounds.width - 8 ? x + r.width + 8 : x - menu.offsetWidth - 8;
    menu.style.left = Math.max(8, left) + "px";
    menu.style.top =
      Math.max(8, Math.min(y + (r.height - menu.offsetHeight) / 2, bounds.height - menu.offsetHeight - 8)) + "px";
    menu.firstElementChild.focus({ preventScroll: true });
  }
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (active && !active.contains(e.target) && !menu.contains(e.target)) dismiss();
    },
    true,
  );
  root.addEventListener("focusin", (e) => {
    if (active && !active.contains(e.target) && !menu.contains(e.target)) dismiss();
  });
  root.addEventListener("deselect", dismiss);
  menu.addEventListener("click", dismiss);
  let routes = [];
  let selected;
  let locations = new Map();
  let groups = [];
  let frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  // Measure the panels and headings on layout changes. A gesture only
  // changes the camera, so project those same boxes in the current frame.
  let screen, islands, headings;
  function enabled() {
    return selected && !panel.classList.contains("edges-off") && !root.classList.contains("maximized");
  }
  function update() {
    frame = 0;
    if (!panel.isConnected || !enabled()) {
      if (links.size) {
        dismiss();
        layer.replaceChildren();
        links.clear();
      }
      return;
    }
    screen = panel.getBoundingClientRect();
    const viewport = world.getBoundingClientRect();
    const k = viewport.width / world.offsetWidth;
    if (!k || !screen.width) return;
    islands = Array.from(root.querySelectorAll(".island,.map-notice"), (el) => el.getBoundingClientRect()).filter(
      (r) => r.width && r.height,
    );
    headings = [];
    for (const el of world.querySelectorAll(".map-heading, .removed-list")) {
      const rect = el.getBoundingClientRect();
      if (rect.width)
        headings.push({
          x: (rect.x - viewport.x) / k,
          y: (rect.y - viewport.y) / k,
          width: rect.width / k,
          height: rect.height / k,
        });
    }
    project(viewport.x, viewport.y, k);
    if (world.getAnimations().some((a) => a.playState === "running")) schedule();
  }
  function project(left, top, k) {
    const transform = (p) => ({
      x: left + p.x * k,
      y: top + p.y * k,
    });
    const visible = (p) => inside(p, screen) && !islands.some((r) => inside(p, r));
    const occupied = [...islands];
    function reserve(box) {
      const rect = {
        ...transform(box),
        width: box.width * k,
        height: box.height * k,
      };
      if (overlaps(screen, rect)) occupied.push(rect);
    }
    for (const box of headings) reserve(box);
    const shown = new Map();
    for (const [id, box] of locations) {
      shown.set(id, visible(transform(middle(box))));
      reserve(box);
    }
    const signs = [];
    const compact = root.classList.contains("compact");
    const focused = panel.classList.contains("focused");
    for (const [index, route] of routes.entries()) {
      const label = route.labelAt;
      if (label && panel.dataset.labels !== "hover") reserve(label);
      const start = shown.get(route.from),
        end = shown.get(route.to);
      if (start === end) continue;
      const edge = groups[index];
      if (panel.classList.contains("edges-selected") && !edge.matches(".direct, .area-route")) continue;
      // A collapsed route can bundle several relationships in either direction.
      // On mobile only follow paths from the selected term to a hidden endpoint.
      const ends = compact
        ? route.ends.filter((pair) => (start ? pair.from : pair.to) === selected)
        : focused && !edge.classList.contains("hot")
          ? route.ends.filter((pair) => pair.priority !== 2)
          : route.ends;
      if (!ends.length) continue;
      const local = locations.get(start ? route.from : route.to);
      const remote = locations.get(start ? route.to : route.from);
      const points = start ? route.points : route.points.toReversed();
      const exit = firstExit([middle(local), ...points, middle(remote)].map(transform), screen, islands);
      if (!exit) continue;
      for (const pair of ends) {
        const id = start ? pair.to : pair.from;
        const term = app.ix.termsById.get(id);
        if (!term) continue;
        const context = app.ix.contextsById.get(term.context)?.name ?? term.context;
        signs.push({
          edge,
          exit,
          term: id,
          context,
          name: term.name,
          priority: pair.priority,
          title: pair.title ?? "",
        });
      }
    }

    const markers = [];
    for (const sign of signs.toSorted((a, b) => a.priority - b.priority)) {
      const { exit, term, edge, priority } = sign;
      const point = marker(exit, screen, occupied);
      if (!point) continue;
      let item = markers.find((m) => Math.hypot(point.x - m.x, point.y - m.y) < 36);
      if (!item) {
        item = { ...point, priority, edges: new Set(), destinations: new Map() };
        markers.push(item);
      }
      item.destinations.set(term, sign);
      item.edges.add(edge);
    }
    const used = new Set();
    for (const item of markers) {
      const { x, y, priority, dx, dy, destinations } = item;
      const key = JSON.stringify([dx, dy, ...destinations.keys()]);
      if (used.has(key)) continue;
      used.add(key);
      let button = links.get(key);
      if (!button) {
        const names = [...destinations.values()].map((d) => d.name + " in " + d.context);
        button = h(
          "button",
          {
            class: "path-exit",
            "aria-expanded": "false",
            "aria-label": "Show connections to " + names.join(", "),
          },
          icon("forward"),
        );
        const anchor = button;
        anchor.style.setProperty("--direction", Math.atan2(dy, dx) + "rad");
        anchor.addEventListener("click", () => toggle(anchor, destinations));
        for (const event of ["pointerenter", "focus", "pointerleave", "blur"]) {
          anchor.addEventListener(event, () => {
            for (const edge of item.edges) edge.classList.toggle("pointed", anchor.matches(":hover,:focus"));
          });
        }
        links.set(key, button);
        layer.append(button);
      }
      button.classList.toggle("primary", priority === 0);
      button.style.translate = `${x - screen.x}px ${y - screen.y}px`;
    }
    for (const [key, link] of links)
      if (!used.has(key)) {
        if (active === link) dismiss();
        link.remove();
        links.delete(key);
      }
  }
  root.addEventListener("mapchange", ({ detail }) => {
    if (active) dismiss();
    const camera = detail.moving && detail.view;
    if (!camera) schedule();
    else if (enabled() && !frame && headings) project(screen.x + camera.x, screen.y + camera.y, camera.scale);
  });
  const observer = new ResizeObserver(schedule);
  // The header, body and toolbar can change size without moving the camera.
  observer.observe(root);
  for (const el of root.querySelectorAll(".island,.inspector,.map-notice")) observer.observe(el);
  new MutationObserver(schedule).observe(panel, {
    attributes: true,
    attributeFilter: ["class", "data-labels"],
  });
  return (svg, edges, boxes, focus, elements) => {
    dismiss();
    layer.replaceChildren();
    links.clear();
    selected = focus;
    routes = edges.filter((e) => e.points.length > 1);
    groups = elements;
    locations = boxes;
    new MutationObserver(schedule).observe(svg, {
      attributes: true,
      attributeFilter: ["class"],
    });
    schedule();
  };
}
