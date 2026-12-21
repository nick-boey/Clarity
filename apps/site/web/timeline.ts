// Both views keep points separately reachable until their hit targets would overlap.
import { h } from "./dom.ts";

export function timePoint(label: string, count: number, fallback = "") {
  return h(
    "button",
    {
      class: ["time-point", count > 1 && "cluster"],
      type: "button",
      "aria-label": label,
    },
    h("span", {}, count > 1 ? count : fallback),
  );
}

export function timelinePoints<T>(
  axis: HTMLElement,
  width: number,
  items: T[],
  fraction: (item: T) => number,
  point: (moments: T[]) => HTMLButtonElement,
) {
  const groups: { at: number; moments: T[] }[] = [];
  for (const item of items) {
    const at = fraction(item);
    const prev = groups.at(-1);
    if (prev && (at - prev.at) * width < 34) prev.moments.push(item);
    else groups.push({ at, moments: [item] });
  }
  for (const group of groups) {
    const button = point(group.moments);
    button.style.left = group.at * 100 + "%";
    axis.append(button);
  }
}
