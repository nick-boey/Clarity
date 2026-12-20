// Crossings: where a Context Relationship meets the outline of a Bounded Context. One path joins
// the Crossings of two contexts and stands for everything that crosses between them. A Crossing
// opens to show the Outside Terms the Selection uses, so no Term Relationship is drawn across.
import { crossings } from "@clarity/model";
import { textWidth } from "../diagram.ts";

export const pairKey = (a, b) => JSON.stringify(a < b ? [a, b] : [b, a]);
/** The card that stands for a Term of another context at an open Crossing. */
export const outsideId = (home, term) => "outside:" + home + ":" + term;
export const crossingHeadingId = (home, out) => "crossing:" + home + ":" + out;

/** Whatever has Terms and so a place on the map: each Bounded Context, then each External System that has Terms. */
export function places(model) {
  const used = new Set(model.terms.map((t) => t.context));
  return [
    ...model.contexts.map((place) => ({ ...place, external: false })),
    ...model.externalSystems.filter((system) => used.has(system.id)).map((place) => ({ ...place, external: true })),
  ];
}

const summaries = new WeakMap();
/**
 * What joins each pair of places: the Context Relationship, where the Context Map states one, and
 * the Crossing Relationships and Crossing Mentions each way. `forth` runs from `a` to `b`.
 */
export function crossingSummary(model) {
  let summary = summaries.get(model);
  if (summary) return summary;
  const onMap = new Set(places(model).map((place) => place.id));
  const pairs = new Map();
  const mentionsOf = new Map();
  const pair = (a, b) => {
    const key = pairKey(a, b);
    if (!pairs.has(key)) {
      const [first, second] = a < b ? [a, b] : [b, a];
      pairs.set(key, { a: first, b: second, relationship: undefined, forth: undefined, back: undefined });
    }
    return pairs.get(key);
  };
  for (const relationship of model.contextRelationships) {
    if (!onMap.has(relationship.upstream) || !onMap.has(relationship.downstream)) continue;
    pair(relationship.upstream, relationship.downstream).relationship = relationship;
  }
  for (const crossing of crossings(model)) {
    if (!onMap.has(crossing.from) || !onMap.has(crossing.to)) continue;
    const entry = pair(crossing.from, crossing.to);
    if (entry.a === crossing.from) entry.forth = crossing;
    else entry.back = crossing;
    for (const { from, target } of crossing.mentions) {
      if (!mentionsOf.has(from.id)) mentionsOf.set(from.id, []);
      mentionsOf.get(from.id).push(target);
    }
  }
  summary = { pairs, mentionsOf };
  summaries.set(model, summary);
  return summary;
}

/** What joins two places, told from the first: `out` is what the first states of the second. */
export function crossingBetween(model, from, to) {
  const entry = crossingSummary(model).pairs.get(pairKey(from, to));
  const empty = (a, b) => ({ from: a, to: b, relationships: [], mentions: [] });
  const [out, back] = entry?.a === from ? [entry.forth, entry.back] : [entry?.back, entry?.forth];
  return { relationship: entry?.relationship, out: out ?? empty(from, to), back: back ?? empty(to, from) };
}

const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");
export const crossingCount = (crossing) =>
  count(crossing.relationships.length, "relationship") + ", " + count(crossing.mentions.length, "mention");

const CROSSING_LIMIT = 3;
const HEADING = 30;
const CARD = 34;
const GAP = 6;
/**
 * Where each open Crossing is drawn: a heading that names the other context, then a card for each
 * Outside Term. It starts where the path meets the outline and grows away from the context, so it
 * covers none of the context's own Terms. Crossings on the same side of a context are moved apart
 * so that none covers another.
 */
export function layoutCrossings(openings, gateOf, plotsById, headingOf, nameOf) {
  const panels = [];
  for (const { home, out, items, summary, expanded } of openings) {
    const plot = plotsById.get(home);
    if (!plot || !items.size) continue;
    const gate = gateOf(home, out);
    const shown = [...items.values()].toSorted((a, b) => Number(a.mention) - Number(b.mention));
    // Keep direct relationships visible ahead of mentions. A context or group
    // has one entry per destination, with the individual paths left to term selection.
    const compact = !summary && shown.length > CROSSING_LIMIT;
    const listed = summary
      ? []
      : compact && !expanded
        ? shown.filter((item) => !item.mention).slice(0, CROSSING_LIMIT)
        : shown;
    const hidden = shown.slice(listed.length);
    const preview = summary ? shown : hidden;
    const names = preview.slice(0, 8).map((item) => item.term.name);
    if (preview.length > names.length) names.push("+" + (preview.length - names.length) + " more");
    const more = !compact
      ? null
      : expanded
        ? "Show fewer"
        : "+ " + count(hidden.length, hidden.every((item) => item.mention) ? "mention" : "term");
    const sub = summary ? count(shown.length, "outside term") : null;
    const title = nameOf(out);
    const cells = listed.length + (more ? 1 : 0);
    // Above and below a context there is more room across than down.
    const columns = gate.dx || cells <= 3 ? 1 : 2;
    const column = Math.min(
      250,
      Math.max(
        summary ? 186 : 144,
        (textWidth(summary ? title : title.toUpperCase(), summary ? "650 18px" : "650 14px") + 32) / columns,
        ...listed.map((item) => Math.ceil(textWidth(item.term.name, "600 14px")) + 28),
      ),
    );
    const width = column * columns + GAP * (columns - 1);
    const height = summary ? 50 : HEADING + Math.ceil(cells / columns) * (CARD + GAP) - GAP;
    const box = { x: gate.x - width / 2, y: gate.y - height / 2, width, height };
    if (gate.dx) {
      // Stay clear of the next context along.
      const inset = Math.max(14, width - 195);
      box.x = gate.dx > 0 ? gate.x - inset : gate.x + inset - width;
    } else box.y = gate.dy > 0 ? gate.y - 14 : gate.y + 14 - height;
    // The name of a context is written above it, so a Crossing on the northern side keeps clear of it.
    const name = headingOf(plot);
    if (gate.dy < 0 && box.x < name.x + name.width + 14 && box.x + box.width > name.x - 14)
      box.x = name.x + name.width + 14;
    panels.push({
      home,
      out,
      gate,
      box,
      title,
      listed,
      preview: names.join(", "),
      sub,
      more,
      column,
      columns,
      side: home + "|" + gate.dx + "|" + gate.dy,
    });
  }
  const sides = new Map();
  for (const panel of panels) {
    if (!sides.has(panel.side)) sides.set(panel.side, []);
    sides.get(panel.side).push(panel);
  }
  for (const group of sides.values()) {
    const [at, size] = group[0].gate.dx ? ["y", "height"] : ["x", "width"];
    group.sort((a, b) => a.box[at] - b.box[at]);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 1; i < group.length; i++) {
        const [before, after] = [group[i - 1].box, group[i].box];
        const overlap = before[at] + before[size] + 16 - after[at];
        if (overlap <= 0) continue;
        before[at] -= overlap / 2;
        after[at] += overlap / 2;
      }
    }
  }
  return panels.map(({ home, out, gate, box, title, listed, preview, sub, more, column, columns }) => {
    const cell = (index) => ({
      x: box.x + (index % columns) * (column + GAP),
      y: box.y + HEADING + Math.floor(index / columns) * (CARD + GAP),
      width: column,
      height: CARD,
    });
    const nearest = {
      x: Math.min(box.x + box.width, Math.max(box.x, gate.x)),
      y: Math.min(box.y + box.height, Math.max(box.y, gate.y)),
    };
    const moved = Math.hypot(nearest.x - gate.x, nearest.y - gate.y) > 4;
    return {
      home,
      out,
      gate,
      box,
      heading: {
        id: crossingHeadingId(home, out),
        label: title,
        sub,
        outside: sub ? { tip: title + " · " + sub + "\n" + preview } : undefined,
        x: box.x,
        y: box.y,
        width: box.width,
        height: sub ? box.height : HEADING - GAP,
      },
      cards: listed.map((item, index) => ({ ...item, id: outsideId(home, item.term.id), ...cell(index) })),
      more: more
        ? {
            id: crossingHeadingId(home, out) + ":more",
            label: more,
            expanded: !preview,
            outside: preview ? { tip: title + "\n" + preview } : undefined,
            ...cell(listed.length),
          }
        : null,
      // A Crossing that had to move keeps a line back to where its path meets the outline.
      lead: moved ? [gate, nearest] : null,
    };
  });
}
