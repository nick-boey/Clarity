// The name of a control, shown the moment it is pointed at or reached by keyboard, drawn like
// the rest of the map. The browser's own tooltip waits a second and cannot be styled, so the
// map's controls carry their names in data-tip and have no title.
import { h } from "../dom.ts";

export function installTips(root) {
  const tip = h("div", { class: "atlas-tip", role: "tooltip", hidden: true });
  root.append(tip);
  let shown;
  function hide() {
    shown = undefined;
    tip.hidden = true;
  }
  function show(target) {
    const text = target.dataset.tip;
    // A control that already spells its name out needs no second copy of it.
    if (!text || target.textContent.trim() === text) return hide();
    shown = target;
    tip.textContent = text;
    tip.hidden = false;
    const box = target.getBoundingClientRect();
    const above = box.top - tip.offsetHeight - 8;
    tip.style.top = (above >= 6 ? above : box.bottom + 8) + "px";
    tip.style.left =
      Math.max(6, Math.min(box.left + box.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 6)) + "px";
  }
  const named = (target) =>
    target instanceof Element && !target.closest(".context-tree") ? target.closest("[data-tip]") : null;
  root.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const target = named(event.target);
    if (!target) hide();
    else if (target !== shown) show(target);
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
    if (event.key === "Escape") hide();
  });
  // A control that is redrawn or renamed while it is pointed at.
  new MutationObserver(() => {
    if (!shown) return;
    if (!shown.isConnected) hide();
    else if (shown.dataset.tip !== tip.textContent) show(shown);
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-tip"] });
}
