// The name of a control, shown the moment it is pointed at or reached by keyboard, drawn like
// the rest of the map. The browser's own tooltip waits a second and cannot be styled, so the
// map's controls carry their names in data-tip and have no title.
import { h } from "../dom.ts";

export function installTips(root) {
  const tip = h("div", { class: "atlas-tip", role: "tooltip", hidden: true });
  root.append(tip);
  let shown;
  let cursor = -1;
  function hide() {
    shown = undefined;
    cursor = -1;
    tip.hidden = true;
  }
  function show(target, point) {
    const text = target.dataset.tip;
    // A control that already spells its name out needs no second copy of it.
    if (!text || (!target.bundle && target.textContent.trim() === text)) return hide();
    shown = target;
    cursor = -1;
    tip.textContent = text;
    if (target.bundle) describe(target.bundle.ends);
    tip.classList.toggle("map-preview", target.matches(".edge,.highway,.edge-label,.context-name,.context-heading"));
    tip.hidden = false;
    const box =
      point && target.bundle
        ? { left: point.clientX, top: point.clientY, bottom: point.clientY, width: 0 }
        : target.getBoundingClientRect();
    const above = box.top - tip.offsetHeight - 8;
    tip.style.top =
      Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, above >= 6 ? above : box.bottom + 8)) + "px";
    tip.style.left =
      Math.max(6, Math.min(box.left + box.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 6)) + "px";
  }
  function describe(ends) {
    const start = Math.max(0, Math.min(cursor - 1, ends.length - 4));
    tip.replaceChildren(
      ...ends
        .slice(start, start + 4)
        .map((end, i) => h("div", { class: i + start === cursor ? "current" : null }, end.title)),
    );
    if (ends.length > 1)
      tip.append(
        h(
          "small",
          {},
          (cursor < 0 ? ends.length + " Relations" : cursor + 1 + " of " + ends.length) +
            " · Tab / Shift+Tab · Enter to select · Esc to exit",
        ),
      );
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
      describe(ends);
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
    if (!target) hide();
    else if (target !== shown) show(target, event);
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
    else if (!shown.bundle && shown.dataset.tip !== tip.textContent) show(shown);
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-tip"] });
}
