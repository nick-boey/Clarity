import type { App } from "../app.ts";
import { h, frag } from "../dom.ts";
import { changeList } from "../changes.ts";
import { lineageOfTerm, uncommittedOf } from "../past.ts";
import {
  prose,
  sentence,
  termLink,
  relationshipSentence,
  sourceRef,
  termFindings,
  replacement,
  avoidLine,
} from "../ui.ts";
import type { Term } from "@clarity/model";
import type { Region } from "./model-map.ts";

export function details(app: App, selection: Term | Region, regions: Region[], select: (item: Term | Region) => void) {
  const { ix, model } = app;
  if ("terms" in selection) {
    const { context: c, group, terms } = selection;
    const groups = regions.filter((r) => r.context === c && r.group);
    const connections = model.contextRelationships.filter((r) => r.upstream === c.id || r.downstream === c.id);
    return frag(
      group
        ? h("button", { class: "parent-link", onclick: () => select(regions.find((r) => r.id === c.id)!) }, c.name)
        : null,
      h("h2", {}, group ?? c.name),
      h("small", {}, group ? "Group" : "Bounded context", " · ", terms.length, terms.length === 1 ? " term" : " terms"),
      !group && h("p", {}, c.summary),
      !group &&
        groups.map((g) =>
          h("button", { class: "map-row", onclick: () => select(g) }, g.group, h("small", {}, g.terms.length, " ›")),
        ),
      h("h3", {}, "Terms"),
      terms.map((t) =>
        h("div", { class: "map-row" }, termLink(app, t), h("small", {}, t.status === "accepted" ? "" : t.status)),
      ),
      !group && connections.length > 0 && h("h3", {}, "Connections"),
      !group &&
        connections.map((r) => {
          const { head, crossing } = relationshipSentence(app, r);
          return h("details", {}, h("summary", {}, head), h("p", {}, crossing));
        }),
      !group && sourceRef(app, c.source),
    );
  }
  const t = selection;
  const relations = [
    ...t.relations.map((r) => sentence(app, t, r)),
    ...(ix.incoming.get(t.id) ?? []).map(({ from, relation }) => sentence(app, from, relation)),
  ];
  const parent = regions.find((r) => r.id === t.context)!;
  const why = app.route.query.get("term") === t.id ? app.route.query.get("why") : null;
  const changes = app.past ? uncommittedOf(app.past, t.id) : [];
  return frag(
    h("button", { class: "parent-link", onclick: () => select(parent) }, parent.context.name),
    h("h2", {}, t.name),
    h("p", { class: "definition" }, prose(app, t)),
    why && h("p", { class: "why" }, why),
    replacement(app, t),
    avoidLine(t),
    changes.length > 0 &&
      h("div", {}, h("h3", {}, "Working copy"), changeList(app, changes, { committed: false, key: t.id, self: t.id })),
    termFindings(app, t),
    relations.length > 0 && h("h3", {}, "How it relates"),
    relations.map((line) => h("p", { class: "map-sentence" }, line)),
    sourceRef(app, t.source),
  );
}

export function timeline(app: App, term: Term, whole: boolean, switchScale: () => void) {
  const past = app.past;
  const events = past && lineageOfTerm(past, term.id)?.changes;
  if (!events?.length) return h("span", {}, !past ? "Reading history…" : "No committed changes for " + term.name);
  const dates = whole && past?.history ? past.history.revisions : events;
  const time = (v: { commit: { time: string } }) => Date.parse(v.commit.time);
  const times = dates.map(time);
  const min = Math.min(...times),
    max = Math.max(...times);
  const label = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const track = h("div", { class: "time-track" });
  const eventsByPosition = new Map<number, typeof events>();
  for (const event of events) {
    const x = max === min ? 50 : Math.round((25 * (time(event) - min)) / (max - min)) * 4;
    const bucket = eventsByPosition.get(x) ?? [];
    bucket.push(event);
    eventsByPosition.set(x, bucket);
  }
  for (const [x, bucket] of eventsByPosition) {
    const tip = h(
      "div",
      { class: "time-tip island", hidden: true },
      bucket.map(({ commit, change }, i) =>
        h(
          "div",
          {},
          h("strong", {}, label(Date.parse(commit.time)), " · ", commit.author),
          changeList(app, [change], { committed: true, self: term.id, key: "event" + i }),
        ),
      ),
    );
    const point = h("button", {
      class: "time-dot",
      style: "left:" + x + "%",
      title: label(time(bucket[0])),
      "aria-label": label(time(bucket[0])) + ", " + bucket.length + " changes",
    });
    const show = () => {
      for (const t of track.querySelectorAll<HTMLElement>(".time-tip")) t.hidden = true;
      tip.hidden = false;
    };
    point.addEventListener("mouseenter", show);
    point.addEventListener("focus", show);
    point.addEventListener("click", () => {
      show();
      if (!tip.querySelector("button"))
        tip.append(
          h(
            "button",
            {
              onclick: () => {
                tip.hidden = true;
              },
            },
            "Close",
          ),
        );
    });
    point.addEventListener("mouseleave", () => {
      if (document.activeElement !== point) tip.hidden = true;
    });
    point.addEventListener("blur", () => {
      if (!tip.matches(":hover")) tip.hidden = true;
    });
    track.append(point, tip);
  }
  return frag(
    h("button", { title: "Change timeline scale", onclick: switchScale }, whole ? "Model history" : "Term lifetime"),
    h("small", {}, label(min)),
    track,
    h("small", {}, label(max)),
  );
}
