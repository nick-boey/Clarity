// Keep a fixed address for each term, even when a reader folds or hides its context.
import type { Context, Model, Term } from "@clarity/model";
import { s } from "../dom.ts";

export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Region = Box & { id: string; context: Context; group?: string; terms: Term[] };
export type Place = Point & { term: Term; region: Region; parent: Region };
export type Route = { from: Place; to: Place; label: string };
export const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const translate = (p: Point) => `translate(${p.x}px,${p.y}px)`;
export function bounds(boxes: Box[]): Box {
  if (!boxes.length) return { x: 0, y: 0, w: 1, h: 1 };
  const x = Math.min(...boxes.map((b) => b.x)),
    y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

export function modelMap(model: Model, portrait: boolean) {
  const regions: Region[] = [],
    places = new Map<string, Place>(),
    routes: Route[] = [];
  const columns = Math.max(1, Math.ceil(Math.sqrt(model.contexts.length * (portrait ? 0.5 : 1))));
  const rows = Array<number>(columns).fill(0);
  const width = 730,
    gap = 175;
  const plots = model.contexts.map((context) => {
    const terms = model.terms.filter((t) => t.context === context.id);
    const groups = [...context.groups];
    if (!groups.length || terms.some((t) => !t.group)) groups.push("");
    const pieces = groups.map((group) => {
      const members = terms.filter((t) => (t.group ?? "") === group);
      return { group, members, height: 78 + 100 * Math.max(1, Math.ceil(members.length / 3)) };
    });
    return { context, terms, pieces, height: pieces.reduce((sum, p) => sum + p.height, 0) };
  });
  // Fill the shortest column first. Long glossaries form the spine of the map.
  for (const { context, terms, pieces, height } of plots.toSorted((a, b) => b.height - a.height)) {
    const col = rows.reduce((best, v, i) => (v < rows[best] ? i : best), Math.floor(columns / 2));
    const x = col * (width + gap),
      y = rows[col];
    rows[col] += height + gap;
    const parent = { context, terms, x, y, w: width, h: height, id: context.id };
    regions.push(parent);
    let top = y;
    for (const { group, members, height: h } of pieces) {
      const region = {
        context,
        terms: members,
        x,
        y: top,
        w: width,
        h,
        group,
        id: JSON.stringify([context.id, group]),
      };
      if (group) regions.push(region);
      members.forEach((term, i) => {
        const count = Math.min(3, members.length - Math.floor(i / 3) * 3);
        places.set(term.id, {
          term,
          parent,
          region: group ? region : parent,
          x: x + width * (((i % 3) + 0.5) / count),
          y: top + 105 + Math.floor(i / 3) * 100,
        });
      });
      top += h;
    }
  }
  for (const from of places.values())
    for (const relation of from.term.relations) {
      const to = places.get(relation.target ?? "");
      if (to) routes.push({ from, to, label: relation.label ?? (relation.type === "is-a" ? "is a" : "state of") });
    }
  return { regions, places, routes };
}

// Rounded contour rings follow each plateau, sharing the map's camera and clipping to its neighbours.
export function terrain(b: Region) {
  const { x, y } = centre(b);
  const lines = s("g", { class: "plateau" });
  for (let n = 0; n < 22; n++) {
    const pad = n * 10 - 56;
    const points = [];
    for (let i = 0; i < 160; i++) {
      const a = (i * Math.PI) / 80;
      const ripple = (Math.sin(5 * a + x) + Math.sin(a * 7 + y) + 0.5 * Math.cos(11 * a + n / 9)) * (2 + n * 0.28);
      const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.58;
      points.push(
        [
          (x + (b.w / 2 + pad + ripple) * round(Math.cos(a))).toFixed(1),
          (y + (b.h / 2 + pad + ripple) * round(Math.sin(a))).toFixed(1),
        ].join(","),
      );
    }
    lines.append(s("polygon", { points: points.join(" "), opacity: n % 4 === 0 ? ".34" : ".19" }));
  }
  return lines;
}

export function destination(p: Place, folded: Set<string>) {
  return folded.has(p.parent.id) ? centre(p.parent) : folded.has(p.region.id) ? centre(p.region) : p;
}

function towards(a: Point, b: Point, k: number) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
function port(a: Box, b: Box) {
  const p = centre(a),
    q = centre(b);
  return towards(p, q, 1 / Math.max(Math.abs(q.x - p.x) / (a.w / 2 + 36), Math.abs(q.y - p.y) / (a.h / 2 + 36)));
}
const xy = (p: Point) => p.x + "," + p.y;

// All paths use the same commands so their endpoints can move with a fold.
export function pathFor(route: Route, folded: Set<string>, bundled: boolean) {
  const { from, to } = route,
    a = destination(from, folded),
    b = destination(to, folded);
  const cross = bundled && from.parent !== to.parent;
  const u = cross ? port(from.parent, to.parent) : towards(a, b, 0.32);
  const v = cross ? port(to.parent, from.parent) : towards(a, b, 0.68);
  if (!cross) {
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const bend = Math.min(43, d * 0.145);
    for (const p of [u, v]) {
      p.x += ((b.y - a.y) * bend) / d;
      p.y -= ((b.x - a.x) * bend) / d;
    }
  }
  const foldedEnd = b !== to;
  const k = Math.max(Math.abs(b.x - v.x) / (foldedEnd ? 120 : 99), Math.abs(b.y - v.y) / (foldedEnd ? 30 : 25));
  const end = towards(b, v, Math.min(0.95, 1 / k));
  const start = towards(a, u, 0.65),
    finish = towards(end, v, 0.65);
  const d = `M${xy(a)} Q${xy(start)} ${xy(u)} L${xy(v)} Q${xy(finish)} ${xy(end)}`;
  return { a, b, u, v, d, mid: towards(u, v, 0.5) };
}
