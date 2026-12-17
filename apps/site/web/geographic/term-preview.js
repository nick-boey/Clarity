import { h } from "../dom.ts";
import { prose } from "../ui.ts";
export function installTermPreview(main, getApp) {
  const tip = h("div", {
    id: "term-preview",
    role: "tooltip",
    hidden: true,
  });
  let active = null;
  let anchor;
  let timer;
  let firstTap = null;
  const linkAt = (target) =>
    target instanceof Element
      ? target.closest(
          ':is(.view.term, .view.review, .view.overview, .view.explore) a[href^="#/term/"]:not(.proposal-actions a,.exit-menu a,.view-switch a,.open-page)',
        )
      : null;
  function dismiss() {
    leaving = false;
    clearTimeout(timer);
    active?.removeAttribute("aria-describedby");
    active = null;
    tip.hidden = true;
  }
  function show(link) {
    stay();
    if (active === link || !link.isConnected) return;
    const app = getApp();
    const id = link
      .getAttribute("href")
      .slice("#/term/".length)
      .split("?")[0]
      .split("/")
      .map(decodeURIComponent)
      .join("/");
    const term = app?.ix.termsById.get(id);
    if (!app || !term) return;
    dismiss();
    active = link;
    const context = app.ix.contextsById.get(term.context)?.name ?? term.context;
    const title = h("strong", {}, term.name);
    tip.replaceChildren(
      title,
      h("span", { class: "muted" }, " · " + context),
      h("p", {}, prose(app, term).textContent),
    );
    link.removeAttribute("title");
    link.setAttribute("aria-describedby", tip.id);
    if (!tip.isConnected) main.append(tip);
    // On the map a preview often covers the next term. Let the pointer pass through it there.
    tip.classList.toggle("passing", !!link.closest(".explore-map"));
    tip.hidden = false;
    const rect = link.getBoundingClientRect();
    anchor = rect;
    const nav = link.closest(".explore-nav")?.getBoundingClientRect();
    if (nav && nav.right + 20 + tip.offsetWidth <= innerWidth) {
      tip.style.maxHeight = innerHeight - 20 + "px";
      tip.style.left = nav.right + 8 + "px";
      tip.style.top = Math.max(10, Math.min(rect.top - 14, innerHeight - tip.offsetHeight - 10)) + "px";
      return;
    }
    const below = innerHeight - rect.bottom - 18;
    const above = rect.top - 18;
    tip.style.maxHeight = Math.max(above, below) + "px";
    const top = below >= tip.offsetHeight || below >= above ? rect.bottom + 8 : rect.top - 8 - tip.offsetHeight;
    const left = rect.left + (rect.width - tip.offsetWidth) / 2;
    tip.style.left = Math.max(10, Math.min(left, innerWidth - tip.offsetWidth - 10)) + "px";
    tip.style.top = top + "px";
  }
  let leaving = false;
  function leave() {
    if (leaving) return;
    leaving = true;
    clearTimeout(timer);
    timer = window.setTimeout(dismiss, 70);
  }
  const stay = () => {
    leaving = false;
    clearTimeout(timer);
  };
  main.addEventListener("pointerover", (event) => {
    const link = linkAt(event.target);
    if (link && event.pointerType !== "touch" && linkAt(event.relatedTarget) !== link) show(link);
  });
  main.addEventListener("pointerout", (event) => {
    if (
      event.pointerType !== "touch" &&
      active &&
      active === linkAt(event.target) &&
      active !== linkAt(event.relatedTarget)
    )
      leave();
  });
  tip.addEventListener("pointerenter", stay);
  tip.addEventListener("pointerleave", leave);
  // A link that is redrawn or scrolled from under the pointer never reports that the pointer left it.
  document.addEventListener(
    "pointermove",
    (event) => {
      if (!active || event.pointerType === "touch" || active.matches(":focus-visible")) return;
      const target = event.target;
      const over = target instanceof Node && (tip.contains(target) || (active.isConnected && active.contains(target)));
      if (!over) leave();
    },
    { passive: true },
  );
  main.addEventListener("focusin", (event) => {
    const link = linkAt(event.target);
    if (link && (!link.closest(".explore.compact") || link.matches(":focus-visible"))) show(link);
  });
  main.addEventListener("focusout", (event) => {
    if (event.target === active) dismiss();
  });
  // A first tap previews. A second tap follows the same link as a mouse click or Enter.
  document.addEventListener("pointerdown", (event) => {
    const link = linkAt(event.target);
    // On the compact map the sheet itself previews the selection on the first tap.
    firstTap = event.pointerType === "touch" && !link?.closest(".explore.compact") && link !== active ? link : null;
    if (link !== active && event.target instanceof Node && !tip.contains(event.target)) dismiss();
  });
  main.addEventListener("click", (event) => {
    if (firstTap && firstTap === linkAt(event.target) && event.detail) {
      event.preventDefault();
      show(firstTap);
    } else if (active && event.detail && active === linkAt(event.target)) {
      // Following the link shows the whole term. The preview has done its work.
      dismiss();
    }
    firstTap = null;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") dismiss();
  });
  document.addEventListener(
    "scroll",
    (event) => {
      // A map can finish scrolling the link into view just before its hover event.
      // Ignore that queued scroll when the preview is already in the right place.
      if (!active || event.target === tip) return;
      const now = active.getBoundingClientRect();
      if (now.x !== anchor.x || now.y !== anchor.y) dismiss();
    },
    true,
  );
  main.addEventListener("mapchange", dismiss);
  window.addEventListener("resize", dismiss);
  return dismiss;
}
