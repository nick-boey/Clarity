import type { StoredRevision } from "@clarity/history/changes";
import { changeSentence, moveSentence } from "@clarity/viewing";
import { day, revisionAnchor } from "./changes.ts";
import { h } from "./dom.ts";
import { icon } from "./geographic/explore-icons.js";
import { timelinePoints, timePoint } from "./timeline.ts";
import { plural } from "./ui.ts";

// Use the same calendar days as the Revision headings, including both endpoints.
const DAY = 86400000;
const numberOfDay = (value: string) => Date.parse(value) / DAY;
const iso = (value: number) => new Date(value * DAY).toISOString().slice(0, 10);
const label = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const full = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function historyRange(
  revisions: StoredRevision[],
  query: URLSearchParams,
  changed: () => void,
  contextName: (id: string) => string,
) {
  const dated = (list: StoredRevision[]) =>
    list.map((r) => ({ r, date: numberOfDay(day(r.commit)) })).toSorted((a, b) => a.date - b.date);
  const points = dated(revisions);
  const first = points[0].date;
  const last = points[points.length - 1].date;
  const days = last - first + 1;
  const bound = (n: number) => Math.min(last, Math.max(first, n));
  const read = (key: string, otherwise: number) => {
    const value = query.get(key) ?? "";
    const n = numberOfDay(value);
    return Number.isInteger(n) && iso(n) === value ? bound(n) : otherwise;
  };
  const target = points.find((p) => revisionAnchor(p.r.commit) === query.get("at"));
  let end = target?.date ?? read("to", last);
  // A Term may last have changed years ago. Include its whole lifetime without drawing every Revision.
  let start = Math.min(end, read("from", query.has("all") || query.get("range") === "all" ? first : bound(end - 29)));
  let visible = points;
  const field = (name: string) => h("input", { type: "date", "aria-label": name, min: iso(first), max: iso(last) });
  const from = field("From");
  const to = field("To");
  const axis = h("div", { class: "time-axis" });
  const rail = h("div", {}, axis);
  const track = h(
    "div",
    { class: "time-track", role: "group", "aria-label": "Scroll through History", tabindex: 0 },
    rail,
  );
  const previous = h(
    "button",
    { type: "button", "aria-label": "Earlier dates", title: "Earlier dates", onclick: () => shift(start - size()) },
    icon("back"),
  );
  const next = h(
    "button",
    { type: "button", "aria-label": "Later dates", title: "Later dates", onclick: () => shift(start + size()) },
    icon("forward"),
  );
  const latest = h("button", { type: "button", onclick: () => set(bound(last - 29), last) }, "Latest 30 days");
  const all = h("button", { type: "button", onclick: () => set(first, last) }, "All dates");
  const size = () => end - start + 1;
  const element = h(
    "div",
    { class: "history-range" },
    days === 1
      ? null
      : h(
          "div",
          { class: "range-controls" },
          h("label", {}, "From", from),
          h("label", {}, "To", to),
          h("div", { class: "range-presets" }, days > 30 ? latest : null, all),
        ),
    h("div", { class: "history-track" }, days === 1 ? null : previous, track, days === 1 ? null : next),
    days > 1
      ? h("p", { class: "range-hint" }, "Scroll to move through time. Select a point to narrow the dates.")
      : null,
  );
  function sync() {
    from.value = iso(start);
    to.value = iso(end);
    previous.disabled = start === first;
    next.disabled = end === last;
    latest.setAttribute("aria-pressed", String(start === bound(last - 29) && end === last));
    all.setAttribute("aria-pressed", String(size() === days));
  }
  function set(a: number, b: number) {
    start = a;
    end = b;
    sync();
    layout();
    changed();
  }
  function shift(a: number) {
    const left = Math.min(last - size() + 1, bound(a));
    if (left !== start) set(left, left + size() - 1);
  }
  from.addEventListener("change", () => {
    const d = bound(numberOfDay(from.value));
    if (Number.isFinite(d)) set(d, Math.max(end, d));
    else sync();
  });
  to.addEventListener("change", () => {
    const d = bound(numberOfDay(to.value));
    if (Number.isFinite(d)) set(Math.min(start, d), d);
    else sync();
  });

  // The width of the visible track represents exactly the selected number of days.
  // Keep off-screen points out of the tab order and count only visible Revisions in a cluster.
  function layout() {
    if (!track.clientWidth) return;
    const width = Math.min(1000000, Math.round((track.clientWidth * days) / size()));
    rail.style.width = width + "px";
    track.scrollLeft = ((start - first) * width) / days;
    draw();
  }
  function draw() {
    const width = track.clientWidth;
    const step = width / size();
    axis.style.width = width + "px";
    axis.replaceChildren();
    const x = (d: number) => Math.min(width - 18, Math.max(18, (d - start + 0.5) * step));
    const interval = Math.max(1, Math.ceil(85 / step));
    for (let d = start; d <= end; d += interval) {
      const mark = h("span", { class: "time-tick" }, (size() === 1 ? full : label).format(d * DAY));
      mark.style.left = Math.max(32, Math.min(width - 32, x(d))) + "px";
      axis.append(mark);
    }
    timelinePoints(
      axis,
      width,
      visible.filter((p) => p.date >= start && p.date <= end),
      (item) => x(item.date) / width,
      (items) => {
        const a = items[0],
          b = items[items.length - 1];
        const range = full.format(a.date * DAY) + (b.date !== a.date ? " – " + full.format(b.date * DAY) : "");
        const { changes, unreadable, moved } = a.r;
        const description =
          items.length > 1
            ? plural(items.length, "Revisions")
            : unreadable
              ? "Unreadable Revision"
              : changes.length
                ? changeSentence(changes[0], contextName) +
                  (changes.length > 1 ? " + " + plural(changes.length - 1, "change") : "")
                : moved
                  ? moveSentence(moved)
                  : "No Model Changes";
        const text = range + " · " + description;
        const point = timePoint(text, items.length);
        point.title = text;
        point.addEventListener("click", () => {
          if (start === a.date && end === b.date) {
            document.getElementById(revisionAnchor(b.r.commit))?.scrollIntoView({ block: "nearest" });
          } else {
            set(a.date, b.date);
            track.focus({ preventScroll: true });
          }
        });
        return point;
      },
    );
  }
  track.addEventListener("scroll", () => {
    if (!track.isConnected || !track.clientWidth) return;
    const left = first + Math.round((track.scrollLeft * days) / track.scrollWidth);
    if (left === start) return;
    const n = size();
    start = Math.min(last - n + 1, bound(left));
    end = start + n - 1;
    sync();
    draw();
    changed();
  });
  track.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY || days === size()) return;
      const left = track.scrollLeft;
      track.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      if (left !== track.scrollLeft) e.preventDefault();
    },
    { passive: false },
  );
  track.addEventListener("keydown", (e) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1, PageUp: -size(), PageDown: size(), Home: -days, End: days }[e.key];
    if (offset === undefined) return;
    e.preventDefault();
    track.focus({ preventScroll: true });
    shift(start + offset);
  });
  sync();
  new ResizeObserver(layout).observe(track);
  return {
    element,
    get from() {
      return iso(start);
    },
    get to() {
      return iso(end);
    },
    scope(matches: StoredRevision[]) {
      visible = dated(matches);
      layout();
    },
  };
}
