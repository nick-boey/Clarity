import { changeSentence } from "@clarity/viewing";
import { h } from "../dom.ts";
import { lineageOfTerm } from "../past.ts";
import { plural } from "../ui.ts";
import { icon, tool } from "./explore-icons.js";
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const month = new Intl.DateTimeFormat("en-GB", { month: "short" });
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
// Include relations pointing at the selected term, even when they belong to another glossary.
function events(past, id, revisions) {
  const lineage = lineageOfTerm(past, id)?.id;
  const matches = (key) => !!key && (past.joined.get(key) ?? key) === lineage;
  const recorded = revisions
    .flatMap(({ commit, changes }) => {
      const relevant = changes.filter(
        (c) => "term" in c && (matches(c.lineage) || ("relation" in c && matches(c.targetLineage))),
      );
      return relevant.length
        ? [
            {
              commit,
              changes: relevant,
              time: Date.parse(commit.time),
            },
          ]
        : [];
    })
    .toSorted((a, b) => a.time - b.time);
  const pending = past.uncommitted.filter(
    (c) => "term" in c && (c.term === id || ("relation" in c && c.relation.target === id)),
  );
  return {
    recorded,
    pending,
  };
}
export function mapTimeline(app, root, refit) {
  const title = h("strong");
  const count = h("small");
  const track = h("div", { class: "time-track" });
  const draft = h("div", {
    class: "time-draft",
    hidden: true,
  });
  const range = h(
    "select",
    { "aria-label": "Timeline range" },
    h("option", { value: "term" }, "Term lifetime"),
    h("option", { value: "model" }, "Model history"),
  );
  const scale = h(
    "label",
    {
      class: "time-scale",
      hidden: true,
    },
    range,
    icon("down"),
  );
  const strip = h(
    "section",
    {
      class: "map-time",
      "aria-label": "Selected term timeline",
    },
    h("div", { class: "time-term" }, title, count),
    track,
    draft,
    scale,
  );
  const popup = h("div", {
    class: "time-card island",
    id: "time-card",
    hidden: true,
    role: "region",
    "aria-label": "Changes at this point",
    tabindex: 0,
  });
  root.append(popup);
  let selected;
  let source = null;
  let active;
  let pinned = false;
  let timer;

  let render = () => {};
  function dismiss() {
    window.clearTimeout(timer);
    active?.setAttribute("aria-expanded", "false");
    active = undefined;
    pinned = false;
    popup.hidden = true;
  }
  function leave() {
    window.clearTimeout(timer);
    if (!pinned) timer = window.setTimeout(dismiss, 180);
  }
  popup.addEventListener("pointerenter", () => window.clearTimeout(timer));
  popup.addEventListener("pointerleave", () => {
    if (!popup.matches(":focus")) leave();
  });
  popup.addEventListener("focusin", () => window.clearTimeout(timer));
  popup.addEventListener("focusout", leave);
  root.addEventListener("dismisspreview", () => {
    if (active) {
      if (popup.contains(document.activeElement)) active.focus();
      dismiss();
    }
  });
  root.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Element && !event.target.closest(".time-card,.time-point")) dismiss();
  });
  const contextName = (id) => app.ix.contextsById.get(id)?.name ?? id;
  function overview(moment) {
    const added = moment.changes.find((c) => c.kind === "term-added");
    if (added) return (moment.commit ? "First recorded in " : "New in ") + contextName(added.context);
    return changeSentence(moment.changes[0], contextName);
  }
  function fact(change) {
    if (change.kind === "term-redefined") {
      const words = (s) => s.replaceAll("**", "");
      return h(
        "dl",
        { class: "time-diff" },
        h("dt", {}, "Before"),
        h("dd", {}, words(change.from)),
        h("dt", {}, "After"),
        h("dd", {}, words(change.to)),
      );
    }
    return h("p", {}, changeSentence(change, contextName));
  }
  function point(moments) {
    const first = moments[0].commit;
    const summary = first ? date.format(Date.parse(first.time)) : "Working copy";
    const grouped = moments.length > 1;
    const button = h(
      "button",
      {
        class: ["time-point", grouped && "cluster"],
        type: "button",
        "aria-label":
          summary + " · " + (grouped ? plural(moments.length, "revision") : (first?.subject ?? "Uncommitted changes")),
        "aria-controls": popup.id,
        "aria-expanded": "false",
      },
      h("span", {}, grouped ? moments.length : !first ? "Working copy" : ""),
    );
    function show() {
      window.clearTimeout(timer);
      if (active === button) return;
      dismiss();
      active = button;
      button.setAttribute("aria-expanded", "true");
      popup.replaceChildren(
        ...moments.map(({ commit, changes }) => {
          const time = commit && Date.parse(commit.time);
          return h(
            "article",
            {},
            h("small", {}, time !== undefined ? date.format(time) + " · " + clock.format(time) : "Working copy"),
            commit?.subject.startsWith("Merge ") ? null : h("strong", {}, commit?.subject ?? "Uncommitted changes"),
            changes.map(fact),
          );
        }),
      );
      popup.hidden = false;
      popup.scrollTop = 0;
      const rect = button.getBoundingClientRect();
      popup.style.left =
        Math.max(12, Math.min(innerWidth - popup.offsetWidth - 12, rect.x + rect.width / 2 - popup.offsetWidth / 2)) +
        "px";
      const compact = root.classList.contains("compact");
      const bounds = strip.getBoundingClientRect();
      popup.style.bottom = compact ? "auto" : innerHeight - bounds.top + 10 + "px";
      popup.style.top = compact ? bounds.bottom + 12 + "px" : "auto";
      popup.style.maxHeight = compact ? Math.max(90, innerHeight - bounds.bottom - 30) + "px" : "";
    }
    button.addEventListener("pointerenter", () => {
      if (!pinned) show();
    });
    button.addEventListener("focus", show);
    button.addEventListener("pointerleave", () => {
      if (!button.matches(":focus-visible")) leave();
    });
    button.addEventListener("blur", () => {
      pinned = false;
      leave();
    });
    button.addEventListener("click", () => {
      if (active === button && pinned) dismiss();
      else {
        show();
        pinned = true;
      }
    });
    button.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        show();
        popup.focus();
      }
    });
    return button;
  }
  function draw(past, { recorded, pending }) {
    const history = past.history;
    const times = history.revisions.map((r) => Date.parse(r.commit.time)).filter(Number.isFinite);
    const span = times.length ? { start: Math.min(...times), end: Math.max(...times) } : null;
    scale.hidden = !span || span.start === span.end || !recorded.length;
    const first = recorded[0]?.time;
    const last = span?.end ?? recorded.at(-1)?.time;
    const partial = history.shallow || history.revisions.some((r) => r.unreadable);
    count.textContent = partial
      ? "Partial history"
      : recorded.length
        ? plural(recorded.length, "revision")
        : pending.length
          ? "Awaiting first commit"
          : "No revisions yet";
    draft.hidden = !pending.length;
    if (pending.length) draft.replaceChildren(point([{ changes: pending }]));
    render = () => {
      dismiss();
      track.replaceChildren();
      const start = range.value === "model" ? span?.start : first;
      if (start === undefined || last === undefined || !recorded.length) {
        track.textContent = pending.length ? overview({ changes: pending }) : "No recorded changes";
        return;
      }
      const duration = last - start;
      const sameDay = date.format(start) === date.format(last);
      const label = (time) => (sameDay ? clock.format(time) : date.format(time));
      const axis = h("div", { class: "time-axis" });
      track.append(axis);
      if (!duration) {
        axis.classList.add("instant");
        axis.append(
          point(recorded),
          h(
            "span",
            {},
            date.format(first) +
              " · " +
              (recorded.length === 1 ? overview(recorded[0]) : plural(recorded.length, "revision")),
          ),
        );
        return;
      }
      const fraction = (time) => (time - start) / duration;
      axis.style.setProperty("--birth", fraction(first) * 100 + "%");
      axis.append(h("small", {}, label(start)), h("small", {}, label(last)));
      const width = track.clientWidth - 32;
      // Label month boundaries only when there is room between the end dates.
      if (duration > 40 * 864e5 && duration < 370 * 864e5) {
        const tick = new Date(start);
        tick.setDate(1);
        tick.setHours(0, 0, 0, 0);
        let previous = 0;
        while (tick.setMonth(tick.getMonth() + 1) < last) {
          const x = fraction(tick.getTime()) * width;
          if (x < 86 || width - x < 86 || x - previous < 65) continue;
          const mark = h("span", { class: "time-tick" }, month.format(tick));
          mark.style.left = x + "px";
          axis.append(mark);
          previous = x;
        }
      }
      const groups = [];
      // Keep neighbouring points separately reachable, grouping only when hit targets overlap.
      for (const item of recorded) {
        const at = fraction(item.time);
        const prev = groups.at(-1);
        if (prev && (at - prev.at) * width < 34) prev.moments.push(item);
        else
          groups.push({
            at,
            moments: [item],
          });
      }
      for (const group of groups) {
        const button = point(group.moments);
        button.style.left = group.at * 100 + "%";
        axis.append(button);
      }
    };
    render();
  }
  let explicit;
  function load(term) {
    dismiss();

    render = () => {};
    const past = app.past;
    source = past;
    selected = term;
    title.textContent = term?.name ?? "Timeline";
    title.title = title.textContent;
    count.textContent = "";
    draft.hidden = true;
    scale.hidden = true;
    track.textContent = term ? "Reading history…" : "Select a term";
    const changes = term && past?.history ? events(past, term.id, past.history.revisions) : undefined;
    strip.hidden = !(explicit ?? (changes && (changes.recorded.length > 1 || changes.pending.length > 0)));
    toggle.setAttribute("aria-expanded", String(!strip.hidden));
    if (!term || !past || strip.hidden) return;
    const history = past.history;
    if (!history) {
      track.textContent = "No Git history available";
      return;
    }
    draw(past, changes);
  }
  const toggle = tool("history", "Timeline", () => {
    explicit = strip.hidden;
    load(selected);
    refit();
  });
  toggle.setAttribute("aria-expanded", "true");
  strip.id = "map-time";
  toggle.setAttribute("aria-controls", strip.id);
  range.addEventListener("change", () => render());
  new ResizeObserver(() => render()).observe(track);
  return {
    strip,
    toggle,
    choices: () =>
      Array.from(range.options, (option) => ({
        name: "Timeline range — " + option.text,
        detail: option.selected ? "Setting · Current" : "Setting",
        run: () => {
          range.value = option.value;
          render();
        },
      })),
    select(term) {
      if (selected !== term || source !== app.past) load(term);
    },
  };
}
