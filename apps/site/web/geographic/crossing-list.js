// Keep the names of open Crossings at reading size, even when the entire
// Bounded Context is fitted on a phone. The numbers match its boundary.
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
  return (entries, svg, nodes, gateOf, nameOf, scope) => {
    tray.replaceChildren();
    close = undefined;
    tray.hidden = !entries.length;
    if (!entries.length) {
      expanded = pinned = undefined;
      return;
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
          : nameOf(entry.out) + " · " + plural(items.length, "outside term");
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
    for (const [i, entry] of entries.entries()) {
      const number = i + 1;
      const { x, y } = gateOf(entry.home, entry.out);
      const marker = s(
        "g",
        { class: "crossing-marker" },
        s("circle", { r: 11 }),
        s("text", { "text-anchor": "middle", "dominant-baseline": "central" }, String(number)),
      );
      markers.append(s("g", { transform: `translate(${x},${y})` }, marker));
      const toggle = () => {
        pinned = undefined;
        show(selected === entry ? undefined : entry);
        button.scrollIntoView({ inline: "nearest", block: "nearest" });
        refit();
      };
      const name = nameOf(entry.out);
      const button = h(
        "button",
        {
          class: "crossing-summary",
          type: "button",
          dataset: { out: entry.out },
          "aria-label": name + ", " + plural(entry.items.size, "outside term"),
          onclick: toggle,
        },
        h("b", {}, number),
        h("span", {}, name),
        h("small", {}, plural(entry.items.size, "term")),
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
  };
}
