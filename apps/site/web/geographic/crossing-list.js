// Keep the names of open Crossings at reading size, even when the entire
// Bounded Context is fitted on a phone.
import { textWidth } from "../diagram.ts";
import { h, s } from "../dom.ts";
import { plural } from "../ui.ts";
import { icon } from "./explore-icons.js";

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
  return (entries, svg, nodes, gateOf, nameOf, scope, obstacles) => {
    tray.replaceChildren();
    close = undefined;
    tray.hidden = !entries.length;
    if (!entries.length) {
      expanded = pinned = undefined;
      return undefined;
    }
    const markers = s("g", { class: "crossing-markers", "aria-hidden": "true" });
    svg.append(markers);
    const detail = h("div", { class: "crossing-terms", hidden: true });
    const summaries = [];
    const controls = new Map();
    function highlight(entry, item) {
      for (const el of svg.querySelectorAll(".crossing-match")) el.classList.remove("crossing-match");
      svg.classList.toggle("preview-crossing", !!entry);
      if (!entry) return;
      controls.get(entry).marker.classList.add("crossing-match");
      for (const target of item ? [item] : entry.items.values())
        for (const id of target.local) nodes.get(id)?.classList.add("crossing-match");
    }
    let selected, active;
    const restore = () => highlight(selected, active);
    function preview(el, entry, item) {
      el.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "touch") highlight(entry, item);
      });
      el.addEventListener("pointerleave", restore);
      el.addEventListener("focus", () => highlight(entry, item));
      el.addEventListener("blur", restore);
    }
    function show(entry) {
      selected = entry;
      active = undefined;
      expanded = entry && JSON.stringify([scope, entry.out]);
      detail.replaceChildren();
      detail.hidden = !entry;
      for (const [target, { button, marker }] of controls) {
        button.setAttribute("aria-expanded", String(target === entry));
        marker.classList.toggle("expanded", target === entry);
      }
      close = entry
        ? () => {
            const button = controls.get(entry).button;
            pinned = undefined;
            show();
            refit();
            button.focus({ preventScroll: true });
          }
        : undefined;
      if (!entry) return restore();
      const status = h("span", { "aria-live": "polite" });
      const items = [...entry.items.values()].toSorted(
        (a, b) => Number(a.mention) - Number(b.mention) || a.term.name.localeCompare(b.term.name),
      );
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
          : controls.get(entry).button.title;
        restore();
      }
      detail.append(
        h(
          "div",
          { class: "crossing-caption" },
          status,
          h("button", { type: "button", onclick: () => cross(entry.home, entry.out) }, "Full details", icon("next")),
        ),
        row("outside terms", buttons),
      );
      choose(items.find((item) => item.term.id === pinned));
    }
    const labels = [];
    for (const entry of entries) {
      const name = nameOf(entry.out);
      const count = String(entry.relationships);
      const description = [
        name,
        plural(entry.relationships, "relationship"),
        plural(entry.mentions, "mention"),
        plural(entry.items.size, "outside term"),
      ].join(", ");
      const radius = Math.max(11, Math.ceil(textWidth(count, "700 12px") / 2) + 4);
      const width = Math.ceil(textWidth(name, "650 12px")) + 12;
      const label = s(
        "g",
        { class: "crossing-name" },
        s("rect", { width, height: 20, y: -10, rx: 6 }),
        s("text", { x: 6, "dominant-baseline": "central" }, name),
      );
      const { x, y } = gateOf(entry.home, entry.out);
      const marker = s(
        "g",
        { class: "crossing-marker" },
        s("title", {}, description),
        label,
        s("circle", { r: radius }),
        s("text", { "text-anchor": "middle", "dominant-baseline": "central" }, count),
      );
      labels.push({ label, x, y, width, radius });
      markers.append(s("g", { transform: `translate(${x},${y})` }, marker));
      const toggle = () => {
        pinned = undefined;
        show(selected === entry ? undefined : entry);
        button.scrollIntoView({ inline: "nearest", block: "nearest" });
        refit();
      };
      const button = h(
        "button",
        {
          class: "crossing-summary",
          type: "button",
          dataset: { out: entry.out },
          "aria-label": description,
          title: description,
          onclick: toggle,
        },
        h("b", {}, count),
        h("span", {}, name),
        icon("down"),
      );
      marker.addEventListener("click", (event) => {
        event.preventDefault();
        toggle();
      });
      controls.set(entry, { marker, button });
      preview(marker, entry);
      preview(button, entry);
      summaries.push(button);
    }
    tray.append(row("connected contexts", summaries), detail);
    show(entries.find((entry) => JSON.stringify([scope, entry.out]) === expanded));
    return (x, y, scale, space) => positionNames(labels, obstacles, x, y, scale, space);
  };
}

// Try both sides of each bubble in screen pixels. Prefer a clear spot beside
// the crossing, then above or below it when cards or other crossings intervene.
function positionNames(labels, obstacles, x, y, scale, space) {
  const occupied = obstacles.map((box) => ({
    x: box.x * scale,
    y: box.y * scale,
    width: box.width * scale,
    height: box.height * scale,
  }));
  for (const { x: cx, y: cy, radius: r } of labels)
    occupied.push({ x: cx * scale - r, y: cy * scale - r, width: 2 * r, height: 2 * r });
  for (const { label, x: cx, y: cy, width, radius } of labels) {
    const gap = radius + 2;
    const candidates = [
      [gap, 0],
      [-width - gap, 0],
      [-width / 2, -gap - 10],
      [-width / 2, gap + 10],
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
