import { h, s } from "../dom.ts";
const icons = {
  source: "M14 2H5v20h14V7l-5-5Zm0 0v6h5M10 12l-2 2 2 2m4-4 2 2-2 2",
  findings: "M12 3 2 21h20L12 3Z M12 10v4 M12 17v.1",
  edit: "M4 16 17 3l4 4-13 13-5 1Z M14 6l4 4",
  trash: "M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  folder: "M2 5h8l2 3h10v12H2Z",
  groupBoundaries:
    "M3 8V5Q3 3 5 3H8 M16 3H19Q21 3 21 5V8 M21 16V19Q21 21 19 21H16 M8 21H5Q3 21 3 19V16 M7 9h4v6H7z M14 9h3v6h-3z",
  outsideRelationships: "M14 6V4H3v16h11v-2 M8 12h13 M17 8l4 4-4 4",
  mentions: "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 8v6a2.5 2.5 0 0 0 5 0v-2a9 9 0 1 0-4 7.5",
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16",
  page: "M5 3a1 1 0 0 1 1-1h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z M14 2v6h5 M9 12h6 M9 16h6",
  focus: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  solo: "M8 8h8v8H8z M3 7V3h4 M17 3h4v4 M21 17v4h-4 M7 21H3v-4",
  back: "M19 12H5 M12 5l-7 7 7 7",
  forward: "M5 12h14 M12 5l7 7-7 7",
  link: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  settings: "M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4v4m9 2v4M6 16v4",
  nav: "M4 3h16q1 0 1 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 1-2z M9 3v18",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 16l6 6",
  filter: "M4 5h16l-6 7v6l-4 2v-8z",
  eye: "M2 12Q12 -3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hidden: "M3 3l18 18 M9 5q7-2 13 7l-3 4 M5 8l-3 4q6 9 13 7 M10 10a3 3 0 0 0 4 4",
  unfoldList: "M6 9l6-6 6 6M6 15l6 6 6-6",
  foldList: "M6 4l6 6 6-6M6 20l6-6 6 6",
  next: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  close: "M5 5l14 14M5 19L19 5",
  reset: "M4 11a8 8 0 1 1 2 6 M4 5v6h6",
  fit: "M3 9V3h6 M15 3h6v6 M3 15v6h6 M15 21h6v-6 M8 8h8v8H8z",
  plus: "M5 12h14 M12 5v14",
  minus: "M5 12h14",
  edges: "M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M8 6h2q2 0 2 2v8q0 2 2 2h2",
  labels: "M3 3h9l10 10-9 9L3 12z M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  changes:
    "M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M6 8v8 M18 9q0 6-10 8",
  review: "M3 6l2 2 4-5 M12 6h9 M3 13l2 2 4-5 M12 13h9 M3 20h6 M12 20h9",
  term: "M12 6Q8 3 2 5v15q6-2 10 0 4-2 10 0V5q-6-2-10 1v14",
  history: "M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v6l4 2",
  maximize: "M4 10V4h6 M14 4h6v6 M20 14v6h-6 M10 20H4v-6",
  restore: "M4 10h6V4 M14 4v6h6 M20 14h-6v6 M10 20v-6H4",
  target: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v6 M12 17v6 M1 12h6 M17 12h6",
  levels: "M3 6h18 M6 12h12 M9 18h6",
  check: "M5 12l5 5 9-10",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2q-2 1-2 3 M12 17h.01",
};
export function icon(name) {
  return s(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: 18,
      height: 18,
      fill: "none",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": 1.8,
      "aria-hidden": "true",
      class: "atlas-icon",
    },
    s("path", { d: icons[name] }),
  );
}
export function tool(name, label, click, text) {
  return h(
    "button",
    {
      type: "button",
      class: "atlas-tool",
      "data-tip": label,
      "aria-label": label,
      onclick: click,
    },
    icon(name),
    text,
  );
}
