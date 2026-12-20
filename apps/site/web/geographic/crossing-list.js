// Keep the names of open Crossings at reading size, even when the entire
// Bounded Context is fitted on a phone.
import { textWidth } from "../diagram.ts";
import { h, s } from "../dom.ts";
import { plural } from "../ui.ts";
import { icon } from "./explore-icons.js";

const mentionDistance = 29;

function row(label, buttons) {
  const list = h("div", { class: "crossing-items", role: "group", "aria-label": label }, buttons);
  const scroll = (by) => list.scrollBy({ left: by * list.clientWidth * 0.8 });
  const arrow = (by) =>
    h(
      "button",
      {
        type: "button",
        class: "crossing-scroll",
        "aria-label": (by < 0 ? "Previous " : "More ") + label,
        onclick: () => scroll(by),
      },
      icon(by < 0 ? "back" : "forward"),
    );
  const previous = arrow(-1),
    next = arrow(1);
  function update() {
    previous.disabled = list.scrollLeft < 1;
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  }
  list.addEventListener("scroll", update);
  const element = h("div", { class: "crossing-row" }, previous, list, next);
  const observer = new ResizeObserver(() => {
    if (!element.isConnected) return observer.disconnect();
    element.classList.toggle("overflow", list.scrollWidth > element.clientWidth + 1);
    update();
  });
  observer.observe(element);
  return element;
}

export function crossingList(root, refit, cross) {
  const tray = h("section", { class: "island crossing-list", "aria-label": "Outside Terms", hidden: true });
  root.append(tray);
  let expanded, pinned, close;
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented && close && !root.dataset.drawer) {
      event.preventDefault();
      close();
    }
  });
  return (entries, svg, nodes, gateOf, nameOf, scope, obstacles, bounds, focus) => {
    tray.replaceChildren();
    close = undefined;
    tray.hidden = true;
    if (!entries.length) {
      expanded = pinned = undefined;
      return undefined;
    }
    const markers = s("g", { class: "crossing-markers" });
    svg.append(markers);
    const controls = new Map();
    const arcs = s("g", { class: "crossing-arcs", "aria-hidden": "true" });
    svg.querySelector(".nodes").before(arcs);
    const key = (entry) => JSON.stringify([scope, entry.out, entry.kind]);
    let badgeScale = 1;
    const updates = [];
    function highlight(entry, item) {
      for (const el of svg.querySelectorAll(".crossing-match")) el.classList.remove("crossing-match");
      svg.classList.toggle("preview-crossing", !!entry);
      arcs.replaceChildren();
      updates.length = 0;
      if (entry) controls.get(entry).marker.classList.add("crossing-match");
      // In the term view all its crossings are shown until one is isolated.
      for (const target of entry ? [entry] : focus ? entries : []) {
        const { gate } = controls.get(target);
        const ids = item ? item.local : new Set([...target.items.values()].flatMap((value) => [...value.local]));
        for (const id of ids) {
          const box = bounds.get(id);
          if (!box) continue;
          if (entry) nodes.get(id)?.classList.add("crossing-match");
          const { element, position } = arc(gate, box, target.kind, id, target.out, obstacles);
          position(badgeScale);
          if (target.kind === "mention") updates.push(position);
          arcs.append(element);
        }
      }
    }
    let selected, active;
    const restore = () => highlight(selected, active);
    function preview(el, entry, item) {
      el.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "touch") highlight(entry, item);
      });
      el.addEventListener("pointerleave", restore);
      el.addEventListener("focus", () => {
        if (el.matches(":focus-visible")) highlight(entry, item);
      });
      el.addEventListener("blur", restore);
    }
    function show(entry) {
      selected = entry;
      active = undefined;
      expanded = entry && key(entry);
      tray.replaceChildren();
      tray.hidden = !entry;
      for (const [target, { marker }] of controls) {
        marker.setAttribute("aria-expanded", String(target === entry));
        marker.classList.toggle("expanded", target === entry);
      }
      close = entry
        ? () => {
            const { marker } = controls.get(entry);
            pinned = undefined;
            show();
            refit();
            marker.focus({ preventScroll: true });
            restore();
          }
        : undefined;
      if (!entry) return restore();
      const status = h("span", { "aria-live": "polite" });
      const items = [...entry.items.values()].toSorted((a, b) => a.term.name.localeCompare(b.term.name));
      const buttons = items.map((item) => {
        const button = h(
          "button",
          {
            type: "button",
            "aria-pressed": "false",
            class: ["crossing-item", item.mention && "mention-only"],
            onclick: () => choose(active === item ? undefined : item),
          },
          item.term.name,
        );
        preview(button, entry, item);
        return button;
      });
      function choose(item) {
        active = item;
        pinned = item?.term.id;
        buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(items[i] === item)));
        status.textContent = item
          ? plural(item.local.size, "local term") + " · " + item.sentences.join(" ")
          : controls.get(entry).description;
        restore();
      }
      tray.append(
        h(
          "div",
          { class: "crossing-caption" },
          status,
          h("button", { type: "button", onclick: () => cross(entry.home, entry.out) }, "Full details", icon("next")),
          h("button", { type: "button", "aria-label": "Close Outside Terms", onclick: close }, icon("close")),
        ),
        row("outside terms", buttons),
      );
      choose(items.find((item) => item.term.id === pinned));
    }
    const labels = [];
    const named = new Set();
    for (const entry of entries) {
      const name = nameOf(entry.out);
      const mention = entry.kind === "mention";
      const count = String(entry.count);
      const description = [name, plural(entry.count, entry.kind), plural(entry.items.size, "outside term")].join(", ");
      const radius = Math.max(11, Math.ceil(textWidth(count, "700 12px") / 2) + 4);
      const width = Math.ceil(textWidth(name, "650 12px")) + 12;
      const label =
        focus || named.has(entry.out)
          ? null
          : s(
              "g",
              { class: "crossing-name" },
              s("rect", { width, height: 20, y: -10, rx: 6 }),
              s("text", { x: 6, "dominant-baseline": "central" }, name),
            );
      named.add(entry.out);
      const gate = gateOf(entry.home, entry.out);
      const { x, y, dx, dy } = gate;
      const side = dx ? (dx < 0 ? "left" : "right") : dy < 0 ? "top" : "bottom";
      const offset = mention ? mentionDistance : 0;
      const marker = s(
        "g",
        {
          class: ["crossing-marker", entry.kind],
          role: "button",
          tabindex: 0,
          "aria-label": description,
          dataset: { out: entry.out, side },
          transform: `translate(${dx * offset},${dy * offset})`,
        },
        s("title", {}, description),
        label,
        s("circle", { r: radius }),
        s("text", { "text-anchor": "middle", "dominant-baseline": "central" }, count),
      );
      labels.push({ label, x, y, dx, width, radius, ox: dx * offset, oy: dy * offset });
      markers.append(s("g", { transform: `translate(${x},${y})` }, s("g", { class: "crossing-badge" }, marker)));
      const toggle = () => {
        pinned = undefined;
        show(selected === entry ? undefined : entry);
        refit();
      };
      marker.addEventListener("click", (event) => {
        event.preventDefault();
        toggle();
      });
      marker.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        toggle();
        if (selected) tray.querySelector(".crossing-caption button").focus({ preventScroll: true });
      });
      controls.set(entry, { marker, description, gate });
      preview(marker, entry);
    }
    show(entries.find((entry) => key(entry) === expanded));
    return (x, y, scale, space) => {
      const next = Math.max(0.5, 1 / scale);
      if (next !== badgeScale) {
        badgeScale = next;
        for (const update of updates) update(badgeScale);
      }
      if (!focus) positionNames(labels, obstacles, x, y, scale, space);
    };
  };
}

// Leave the boundary together, then fan out to the facing edges of the
// cards. Draw above ordinary paths but below the term names and controls.
function arc({ x, y, dx, dy }, box, kind, id, out, obstacles) {
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  const length = Math.hypot(cx - x, cy - y);
  const bend = Math.min(length * 0.38, 290);
  // Try the two facing sides and several bends. Sampling keeps the choice
  // independent of the DOM, even for a large fan of connections.
  const horizontal = [Math.sign(x - cx) || dx, 0],
    vertical = [0, Math.sign(y - cy) || dy];
  const sides = Math.abs(cx - x) > Math.abs(cy - y) ? [horizontal, vertical] : [vertical, horizontal];
  const near = obstacles.filter(
    (b) =>
      b !== box &&
      b.x < Math.max(x, cx) + bend &&
      b.x + b.width > Math.min(x, cx) - bend &&
      b.y < Math.max(y, cy) + bend &&
      b.y + b.height > Math.min(y, cy) - bend,
  );
  let best = Infinity;
  let endX, endY, tail;
  for (const [sx, sy] of sides) {
    if (!sx && !sy) continue;
    const ex = cx + (sx * box.width) / 2,
      ey = cy + (sy * box.height) / 2;
    for (const turn of [0.35, -0.35, 0.85, -0.85]) {
      const lift = bend * turn * (kind === "mention" ? 1 : -1);
      const bx = ex + sx * bend + sy * lift,
        by = ey + sy * bend + sx * lift;
      let hits = 0;
      for (let i = 1; i < 24 && hits < best; i++) {
        const t = i / 24,
          u = 1 - t;
        const px = u * u * u * x + 3 * u * u * t * (x - dx * bend) + 3 * u * t * t * bx + t * t * t * ex;
        const py = u * u * u * y + 3 * u * u * t * (y - dy * bend) + 3 * u * t * t * by + t * t * t * ey;
        if (near.some((b) => px > b.x - 6 && px < b.x + b.width + 6 && py > b.y - 6 && py < b.y + b.height + 6)) hits++;
      }
      if (hits < best) {
        best = hits;
        endX = ex;
        endY = ey;
        tail = `${bx} ${by} ${ex} ${ey}`;
      }
      if (!best) break;
    }
    if (!best) break;
  }
  const halo = s("path", { class: "arc-halo" }),
    line = s("path", { class: "arc-line" });
  const element = s(
    "g",
    { class: ["crossing-arc", kind], dataset: { local: id, out } },
    halo,
    line,
    s("circle", { cx: endX, cy: endY }),
  );
  function position(scale) {
    const distance = kind === "mention" ? mentionDistance * scale : 0;
    const side = Math.sign(dy * (cx - x) + dx * (cy - y)) || 1;
    const lift = side * distance * 1.25;
    const d = `M${x + dx * distance} ${y + dy * distance} C${x - dx * bend + dy * lift} ${y - dy * bend + dx * lift} ${tail}`;
    line.setAttribute("d", d);
    halo.setAttribute("d", d);
  }
  return { element, position };
}

// Try both sides of each bubble in screen pixels. Prefer a clear spot beside
// the crossing, then above or below it when cards or other crossings intervene.
function positionNames(labels, obstacles, x, y, scale, space) {
  labels = labels.map((item) => ({ ...item, x: item.x + item.ox / scale, y: item.y + item.oy / scale }));
  const occupied = obstacles.map((box) => ({
    x: box.x * scale,
    y: box.headingWidth ? (box.y + box.height) * scale - 26 : box.y * scale,
    width: box.headingWidth ?? box.width * scale,
    height: box.headingWidth ? 26 : box.height * scale,
  }));
  for (const { x: cx, y: cy, radius: r } of labels)
    occupied.push({ x: cx * scale - r, y: cy * scale - r, width: 2 * r, height: 2 * r });
  for (const { label, x: cx, y: cy, dx: side, width, radius } of labels) {
    if (!label) continue;
    const gap = radius + 2;
    // On vertical boundaries keep the space on the inside clear for arcs.
    const aboveBelow = [
      [-width / 2, -gap - 10],
      [-width / 2, gap + 10],
    ];
    const beside = [
      [gap, 0],
      [-width - gap, 0],
      [gap + mentionDistance, 0],
      [-width - gap - mentionDistance, 0],
    ];
    const candidates = [
      ...(side ? aboveBelow : beside),
      ...(side ? beside : aboveBelow),
      [gap, -20],
      [-width - gap, -20],
      [gap, 20],
      [-width - gap, 20],
    ];
    let best = Infinity;
    let at, transform;
    for (const [dx, dy] of candidates) {
      const left = cx * scale + dx,
        top = cy * scale + dy - 10;
      const right = left + width,
        bottom = top + 20;
      let score =
        100 *
        (Math.max(0, space.left - x - left) +
          Math.max(0, x + right - space.left - space.width) +
          Math.max(0, space.top - y - top) +
          Math.max(0, y + bottom - space.top - space.height));
      for (const box of occupied)
        score +=
          Math.max(0, Math.min(right, box.x + box.width + 1) - Math.max(left, box.x - 1)) *
          Math.max(0, Math.min(bottom, box.y + box.height + 1) - Math.max(top, box.y - 1));
      if (score < best) {
        best = score;
        at = { x: left, y: top, width, height: 20 };
        transform = "translate(" + dx + "," + dy + ")";
        if (!score) break;
      }
    }
    if (label.getAttribute("transform") !== transform) label.setAttribute("transform", transform);
    occupied.push(at);
  }
}
