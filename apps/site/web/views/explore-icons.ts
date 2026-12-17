import { h, s } from "../dom.ts";
const paths = {
  logo: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M19 5L5 19",
  review: "M9 5h12M9 12h12M9 19h12M2 5l1 1 2-2M2 12l1 1 2-2M2 19l1 1 2-2",
  details: "M4 3h16v18H4zM8 8h8M8 12h8M8 16h5",
  history: "M4 5v5h5M4 10a8.5 8.5 0 1 1 1 7M12 7v6l4 2",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  fit: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  expand: "M3 10V3h7M14 3h7v7M21 14v7h-7M10 21H3v-7M3 3l6 6M21 21l-6-6",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
  collapse: "M3 3l9 5 9-5M3 21l9-5 9 5M3 12h18",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  settings: "M2 6h7m4 0h9M2 18h12m4 0h4M2 12h3m4 0h13M9 4h4v4H9zM5 10h4v4H5zM14 16h4v4h-4z",
  link: "M9 15l6-6M7 11l-2 2a4 4 0 0 0 6 6l2-2M11 7l2-2a4 4 0 0 1 6 6l-2 2",
  back: "M14 5l-7 7 7 7",
  next: "M10 5l7 7-7 7",
  arrow: "M3 12h17M14 6l6 6-6 6",
};
export function icon(name: keyof typeof paths) {
  return s(
    "svg",
    {
      width: 18,
      height: 18,
      viewBox: "0 0 24 24",
      stroke: "currentColor",
      "stroke-width": 1.8,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      fill: "none",
      "aria-hidden": "true",
    },
    s("path", { d: paths[name] }),
  );
}
export function tool(name: keyof typeof paths, label: string, onclick: () => void) {
  return h("button", { class: "map-tool", title: label, "aria-label": label, onclick }, icon(name));
}
