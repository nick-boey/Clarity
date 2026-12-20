// Keep control hints for keyboard users. Pointing at a bundle highlights
// one existing label on the map, with Tab moving along the shared path.
import { plural } from "../ui.ts";
import { h } from "../dom.ts";

export function installTips(root) {
  const tip = h("div", { class: "atlas-tip", role: "tooltip", hidden: true });
  root.append(tip);
  let shown;
  let cursor = -1;
  let current;
  function highlight(end) {
    current?.classList.remove("bundle-current", "from-highway");
    current = end?.caption;
    current?.classList.add("bundle-current");
    // A label revealed by a shared path must not steal its hover or keyboard cycle.
    if (shown?.matches(".highway")) current?.classList.add("from-highway");
  }
  function hide() {
    highlight();
    shown = undefined;
    cursor = -1;
    tip.hidden = true;
  }
  let width, height;
  function follow({ clientX, clientY }) {
    // Keep a steady offset until the card would leave the viewport.
    const x = Math.max(6, Math.min(clientX + 16, innerWidth - width - 6));
    const y = clientY + 18 + height <= innerHeight - 6 ? clientY + 18 : Math.max(6, clientY - height - 18);
    tip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }
  function show(target, pointer) {
    hide();
    shown = target;
    if (target.bundle) {
      highlight(target.bundle.ends[0]);
      return;
    }
    const text = target.dataset.tip;
    if (!text || target.textContent.trim() === text) return hide();
    tip.textContent = text;
    tip.classList.toggle("crossing-tip", !!target.metrics);
    if (target.metrics) {
      tip.replaceChildren(h("strong", {}, text.split("\n")[0]));
      if (!target.metrics.length) tip.append(h("div", {}, "No relationships or mentions"));
      for (const row of target.metrics) {
        tip.append(
          h("div", {}, row.from + " → " + row.to),
          h("span", {}, plural(row.relationships, "relationship") + " · " + plural(row.mentions, "mention")),
        );
      }
    }
    // A path between two contexts and an Outside Term say more than a name.
    tip.classList.toggle("wide", text.includes("\n"));
    tip.hidden = false;
    tip.style.transform = "";
    if (pointer) {
      tip.style.top = tip.style.left = "0";
      width = tip.offsetWidth;
      height = tip.offsetHeight;
      follow(pointer);
      return;
    }
    const box = target.getBoundingClientRect();
    const above = box.top - tip.offsetHeight - 8;
    tip.style.top =
      Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, above >= 6 ? above : box.bottom + 8)) + "px";
    tip.style.left =
      Math.max(6, Math.min(box.left + box.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 6)) + "px";
  }
  function cycle(event) {
    if (
      event.defaultPrevented ||
      !shown?.isConnected ||
      !shown.bundle ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.target.closest("input,textarea,select,dialog")
    )
      return;
    const { ends, select } = shown.bundle;
    if (event.key === "Tab" && ends.length > 1) {
      event.preventDefault();
      cursor =
        cursor < 0
          ? event.shiftKey
            ? ends.length - 1
            : 0
          : (cursor + (event.shiftKey ? -1 : 1) + ends.length) % ends.length;
      highlight(ends[cursor]);
    } else if (event.key === "Enter" && (cursor >= 0 || ends.length === 1)) {
      event.preventDefault();
      const end = ends[Math.max(0, cursor)];
      hide();
      select(end);
    }
  }
  // Keyboard focus may be on an SVG path or still on the page while hovering.
  root.addEventListener("keydown", cycle, true);
  root.addEventListener("mapshortcut", ({ detail }) => cycle(detail));
  const named = (target) =>
    target instanceof Element && !target.closest(".context-tree") ? target.closest("[data-tip]") : null;
  root.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const target = named(event.target);
    if (!target?.bundle && !target?.matches(".highway, .highway-count, .outside-tip")) hide();
    else if (target !== shown) show(target, event);
  });
  root.addEventListener("pointermove", (event) => {
    if (!tip.hidden && event.pointerType !== "touch" && !event.buttons && tip.style.transform) follow(event);
  });
  root.addEventListener("pointerleave", hide);
  root.addEventListener("focusin", (event) => {
    const target = named(event.target);
    if (target?.matches(":focus-visible")) show(target);
  });
  root.addEventListener("focusout", hide);
  // Pressing a control ends its tooltip, and so does anything that moves the map under it.
  root.addEventListener("pointerdown", hide, true);
  root.addEventListener("mapchange", hide);
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (cursor >= 0) event.preventDefault();
      hide();
    }
  });
  // A control that is redrawn or renamed while it is pointed at.
  new MutationObserver(() => {
    if (!shown) return;
    if (!shown.isConnected) hide();
    else if (!shown.bundle && !shown.metrics && shown.dataset.tip !== tip.textContent) show(shown);
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-tip"] });
}
