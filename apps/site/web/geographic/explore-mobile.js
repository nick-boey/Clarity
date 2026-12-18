// Compact map controls reuse the desktop navigation, inspector and timeline.
import { h } from "../dom.ts";
import { icon, tool } from "./explore-icons.js";
export function mobileMap(root, timeline, refit, locate, zoomControl, onLayout, reveal) {
  const map = root.querySelector(".explore-map");
  const nav = root.querySelector(".explore-nav");
  const info = root.querySelector(".info-panel");
  const inspector = info.parentElement;
  const controls = root.querySelector(".map-tools");
  const settings = root.querySelector(".atlas-settings");
  const input = nav.querySelector("input");
  const name = h("span");
  const browse = tool("logo", "Browse model", () => open("browse"));
  browse.append(name, icon("down"));
  const search = tool("search", "Search terms", () => {
    open("browse");
    input.focus();
  });
  const clock = tool("history", "Term timeline", () => {
    if (timeline.getAttribute("aria-expanded") === "false") timeline.click();
    const visible = root.classList.toggle("show-time");
    clock.setAttribute("aria-expanded", String(visible));
    root.dispatchEvent(new Event("dismisspreview"));
    refit();
  });
  clock.setAttribute("aria-expanded", "false");
  clock.setAttribute("aria-controls", "map-time");
  const options = tool("settings", "Map options", () => open("options"));
  const header = h("div", { class: "phone-head island" }, browse, search, clock, options);
  const zoomTools = h("div", { class: "phone-zoom island" }, tool("target", "Centre selection", locate));
  const shade = h("div", {
    class: "phone-shade",
    "aria-hidden": "true",
    onclick: () => close(),
  });
  const dismissNav = tool("close", "Close navigation", () => close());
  nav.querySelector(".atlas-brand").append(dismissNav);
  dismissNav.classList.add("phone-only");
  const optionsHeading = h(
    "div",
    { class: "phone-options-title" },
    h("strong", {}, "Map options"),
    tool("close", "Close map options", () => close()),
  );
  controls.prepend(optionsHeading);
  root.append(shade, header, zoomTools);
  let opener = null;
  const compact = () => root.classList.contains("compact");
  function open(panel) {
    if (!compact()) return;
    root.dispatchEvent(new Event("dismisspreview"));
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.dataset.drawer = panel;
    if (panel === "browse") reveal();
    settings.hidden = panel !== "options";
    nav.classList.remove("folded");
    nav.inert = panel !== "browse";
    controls.inert = panel !== "options";
    map.inert = inspector.inert = header.inert = zoomTools.inert = true;
    (panel === "browse" ? dismissNav : optionsHeading.querySelector("button"))?.focus({ preventScroll: true });
  }
  function close() {
    if (!root.dataset.drawer) return;
    delete root.dataset.drawer;
    settings.hidden = true;
    nav.inert = controls.inert = map.inert = inspector.inert = header.inert = zoomTools.inert = false;
    opener?.focus({ preventScroll: true });
    opener = null;
  }
  root.addEventListener("keydown", (e) => {
    if (!e.defaultPrevented && e.key === "Escape" && root.dataset.drawer && !root.querySelector("dialog[open]")) {
      e.preventDefault();
      close();
    }
  });
  root.addEventListener("findterm", () => open("browse"));
  nav.addEventListener("click", (e) => {
    if (
      e.target instanceof Element &&
      e.target.closest(".tree-name,.group-name,.nav-term,.search-hits button,.solo,[data-tip='Fit entire model']")
    )
      close();
  });
  controls.addEventListener("click", (e) => {
    if (e.target instanceof Element && e.target.closest("[data-tip='Fit visible contexts'],[data-tip='Reset folds']"))
      close();
  });
  // Swiping the handle and using the panel buttons go through the same state changes.
  const handle = tool("down", "Resize details", () => {
    if (info.hidden || root.classList.contains("maximized")) restore();
    else expand();
  });
  handle.classList.add("sheet-handle");
  handle.replaceChildren(h("span"));
  inspector.prepend(handle);
  function restore() {
    if (info.hidden) inspector.querySelector(".panel-rail .last-pane")?.click();
    else info.querySelector('[data-tip="Restore panel"]')?.click();
  }
  function expand() {
    info.querySelector('[data-tip="Expand panel to full screen"]')?.click();
  }
  let start;
  let swiped = false;
  handle.addEventListener("pointerdown", (e) => {
    start = e.clientY;
    swiped = false;
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener("pointercancel", () => {
    start = undefined;
  });
  handle.addEventListener("pointerup", (e) => {
    if (start === undefined) return;
    const delta = e.clientY - start;
    start = undefined;
    if (Math.abs(delta) < 20) return;
    swiped = true;
    if (delta < 0) {
      if (info.hidden) restore();
      else expand();
    } else if (root.classList.contains("maximized")) restore();
    else info.querySelector('[data-tip="Hide panel"]')?.click();
  });
  handle.addEventListener(
    "click",
    (e) => {
      if (swiped && e.detail) {
        swiped = false;
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  function layout() {
    const small = window.matchMedia("(max-width: 1040px), (max-height: 540px), (pointer: coarse)").matches;
    if (small === compact()) return;
    close();
    root.classList.toggle("compact", small);
    if (small) {
      zoomTools.prepend(zoomControl);
      nav.classList.remove("folded");
      settings.hidden = true;
      controls.append(settings);
      if (timeline.getAttribute("aria-expanded") === "false") {
        root.classList.remove("show-time");
        clock.setAttribute("aria-expanded", "false");
      }
    } else {
      settings.hidden = true;
      controls.querySelector(".map-actions").prepend(zoomControl);
      root.append(settings);
    }
    if (root.isConnected) onLayout();
    refit();
  }
  layout();
  new ResizeObserver(layout).observe(root);
  return {
    compact,
    close,
    toggleNavigation: () => (root.dataset.drawer === "browse" ? close() : open("browse")),
    expand,
    restore,
    context: (text) => {
      name.textContent = text;
    },
  };
}
