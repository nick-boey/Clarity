import { h } from "../dom.ts";

const preference = "clarity:fold-animation";
const choices = { fade: "Fade in", zoom: "Zoom in", extend: "Extend edges" };
let selected = "extend";
try {
  const saved = localStorage.getItem(preference);
  if (saved && Object.hasOwn(choices, saved)) selected = saved;
} catch {
  // Standalone files can keep the choice in memory without storage.
}

export function foldAnimation() {
  const select = h(
    "select",
    {},
    Object.entries(choices).map(([value, label]) => h("option", { value }, label)),
  );
  select.value = selected;
  select.addEventListener("change", () => {
    selected = select.value;
    try {
      localStorage.setItem(preference, selected);
    } catch {
      // The selection still applies to this page.
    }
  });
  return select;
}

type Point = { x: number; y: number };

// The map moves and folds with animation unless the reader's system asks for less motion.
// A reader may choose otherwise in the map's preferences, and the choice is remembered.
const motionKey = "clarity:motion";
let motionOverride: boolean | undefined;
export function animated(): boolean {
  if (motionOverride !== undefined) return motionOverride;
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem(motionKey);
  } catch {}
  return chosen ? chosen === "on" : !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function setAnimated(on: boolean): void {
  motionOverride = on;
  try {
    localStorage.setItem(motionKey, on ? "on" : "off");
  } catch {}
}

/**
 * Draw a Relation's line along its path from the Term that states it to the Term it points at,
 * or take it back the same way. The arrowhead and the label arrive as the line does.
 */
export function traceEdge(edge: SVGGElement, entering: boolean, delay = 0, duration = 420): Animation[] {
  const timing: KeyframeAnimationOptions = {
    duration,
    delay,
    easing: entering ? "cubic-bezier(.3,.1,.25,1)" : "cubic-bezier(.5,0,.8,.6)",
    fill: entering ? "backwards" : "forwards",
  };
  const order = <T>(hidden: T, shown: T): T[] => (entering ? [hidden, shown] : [shown, hidden]);
  const effects: Animation[] = [];
  for (const path of edge.querySelectorAll<SVGPathElement>("path:not(.edge-reach, .edge-way, .edge-flow)")) {
    const length = path.getTotalLength();
    if (!length) continue;
    effects.push(
      path.animate(
        order(
          { strokeDasharray: length + " " + length, strokeDashoffset: length },
          { strokeDasharray: length + " " + length, strokeDashoffset: 0 },
        ),
        timing,
      ),
    );
  }
  for (const arrow of edge.querySelectorAll("polygon, .edge-way")) {
    const hidden = { opacity: 0 },
      shown = { opacity: 1 };
    effects.push(
      arrow.animate(
        entering ? [hidden, { ...hidden, offset: 0.8 }, shown] : [shown, { ...hidden, offset: 0.2 }, hidden],
        timing,
      ),
    );
  }
  return effects;
}

const flows = new Map<Element, Animation>();
let moving = false;
/** Whether the camera is moving. Nothing else is animated or lit while it is. */
export const isMoving = (): boolean => moving;
/**
 * Tell the map that the camera has started or stopped moving. Redrawing a path on every
 * frame costs far more while the whole map is moving, so Relations stand still until it stops.
 */
export function setMoving(on: boolean): void {
  moving = on;
  for (const flow of flows.values()) {
    if (on) flow.pause();
    else flow.play();
  }
}
/**
 * Show a Relation moving along its path, from the Term that states it towards the Term it
 * points at. It keeps moving while a person points at it (`lasting`), and moves for a few
 * seconds when it is selected. A path shared by Relations that run both ways (`way` 0) stays still.
 */
export function flowEdge(edge: SVGGElement, on: boolean, way: number, lasting = true): void {
  const flowing = edge.querySelector(".edge-flow");
  const stop = (): void => {
    flows.get(edge)?.cancel();
    flows.delete(edge);
    edge.querySelector(".edge-flow")?.remove();
  };
  if (!on || !way || !animated()) return stop();
  if (flowing) return;
  const line = edge.querySelector<SVGPathElement>("path:not(.path-casing, .edge-reach, .edge-way)");
  const flow = line?.cloneNode(false);
  if (!line || !(flow instanceof SVGPathElement)) return;
  flow.classList.add("edge-flow");
  line.after(flow);
  const period = 18; // the dash and gap the stylesheet gives .edge-flow
  const effect = flow.animate(
    [{ strokeDashoffset: way > 0 ? period : 0 }, { strokeDashoffset: way > 0 ? 0 : period }],
    { duration: 620, iterations: lasting ? Infinity : 6 },
  );
  flows.set(edge, effect);
  if (moving) effect.pause();
  effect.onfinish = stop;
}

export function moveRegion(
  shell: HTMLElement,
  centres: Map<string, Point>,
  entering: boolean,
  changeLevel: boolean,
  animation: keyof typeof choices,
) {
  const effects: Animation[] = [];
  function move(el: Element, folded: Keyframe, expanded: Keyframe = {}, ms = duration) {
    effects.push(
      el.animate(entering ? [folded, expanded] : [expanded, folded], {
        duration: ms,
        easing: entering ? "cubic-bezier(.18,.75,.25,1)" : "cubic-bezier(.5,0,.8,.6)",
        fill: entering ? "none" : "forwards",
      }),
    );
  }
  const zoom = animation === "zoom";
  const extend = animation === "extend";
  const duration = extend ? (entering ? 320 : 220) : 200;
  for (const el of shell.querySelectorAll<HTMLElement | SVGGElement>("[data-fold]")) {
    if (!centres.has(el.dataset.fold!)) continue;
    if (zoom && el.classList.contains("map-heading")) {
      // Central labels already scale from the upper left. Offset the
      // additional scale so the visible centre stays at the fold point.
      const shift = "calc(18% * var(--label-size, 1))";
      const translate = el.classList.contains("central") ? shift + " " + shift : "none";
      move(el, { opacity: 0, scale: 0.64, translate }, {}, duration);
    } else move(el, { opacity: 0 }, {}, extend ? 110 : duration);
  }
  // On a large fade, animate the drawing once instead of every path.
  const batch = changeLevel && centres.size > 40;
  if (batch && animation === "fade") {
    move(shell.querySelector(".model-drawing > svg")!, { opacity: 0 }, {}, duration);
    return effects;
  }
  for (const el of shell.querySelectorAll<SVGGElement>(".node")) {
    const centre = centres.get(el.dataset.node!);
    if (!centre) continue;
    if (animation === "fade") {
      move(el, { opacity: 0 }, {}, duration);
      continue;
    }
    const pos = el.transform.baseVal.getItem(0).matrix;
    // draw() puts the node's rectangle at its local origin. Reading the
    // attributes avoids forcing layout between successive animations.
    const box = el.querySelector("rect")!;
    const halfWidth = Number(box.getAttribute("width")) / 2;
    const halfHeight = Number(box.getAttribute("height")) / 2;
    if (zoom) {
      // Preserve draw()'s SVG translation while scaling about the term centre.
      const transform = (k: number) =>
        `translate(${pos.e + (1 - k) * halfWidth}px, ${pos.f + (1 - k) * halfHeight}px) scale(${k})`;
      move(el, { transform: transform(0.64), opacity: 0 }, { transform: transform(1) }, duration);
      continue;
    }
    const x = centre.x - pos.e - halfWidth;
    const y = centre.y - pos.f - halfHeight;
    move(el, { translate: x + "px " + y + "px", opacity: 0 });
  }
  if (zoom && batch) {
    for (const layer of shell.querySelectorAll(".edges,.edge-labels")) move(layer, { opacity: 0 }, {}, duration);
    return effects;
  }
  // The terms settle first. Then each line is drawn out to them, and its label follows.
  for (const el of shell.querySelectorAll<SVGGElement>(".edge,.edge-label")) {
    if (!centres.has(el.dataset.from!) && !centres.has(el.dataset.to!)) continue;
    if (!extend) move(el, { opacity: 0 }, {}, duration);
    else if (el.matches(".edge"))
      effects.push(...traceEdge(el, entering, entering ? duration : 0, entering ? 420 : 220));
    else
      effects.push(
        el.animate(entering ? [{ opacity: 0 }, {}] : [{}, { opacity: 0 }], {
          duration: entering ? 180 : 110,
          delay: entering ? duration + 320 : 0,
          fill: entering ? "backwards" : "forwards",
        }),
      );
  }
  return effects;
}

// Compare the two drawings so revealing a selected child and opening its row
// take the same path. Work in SVG coordinates, independent of camera zoom.
export function moveTermFolds(
  before: SVGSVGElement,
  after: SVGSVGElement,
  previous: (id: string) => string,
  current: (id: string) => string,
  compact: boolean,
  animation: keyof typeof choices,
): Animation[] {
  const rows = (svg: SVGSVGElement) =>
    new Map(
      Array.from(svg.querySelectorAll<SVGGElement>(".term-fold[data-fold-key]"), (el) => [el.dataset.foldKey!, el]),
    );
  const oldRows = rows(before);
  const pivots = new Map<string, Point>();
  const shift = { x: 0, y: 0 };
  for (const [key, row] of rows(after)) {
    const old = oldRows.get(key);
    if (!old || old.getAttribute("aria-expanded") === row.getAttribute("aria-expanded")) continue;
    const pos = row.transform.baseVal.getItem(0).matrix;
    const start = old.transform.baseVal.getItem(0).matrix;
    const rect = row.querySelector("rect")!;
    pivots.set(row.dataset.card!, {
      x: pos.e + rect.width.baseVal.value / 2,
      y: pos.f + rect.height.baseVal.value / 2,
    });
    shift.x = pos.e - start.e;
    shift.y = pos.f - start.f;
  }
  if (!pivots.size) return [];

  const effects: Animation[] = [];
  const duration = animation === "fade" ? 200 : 420;
  const timing = { id: "term-fold", duration, easing: "cubic-bezier(.35,0,.2,1)" };
  const parts = (svg: SVGSVGElement) =>
    new Map(
      Array.from(svg.querySelectorAll<SVGGElement>(".node[data-node],.term-fold[data-fold-key]"), (el) => [
        el.dataset.foldKey ?? el.dataset.node!,
        el,
      ]),
    );
  const oldParts = parts(before);
  const newParts = parts(after);
  const moved = new Set<string>();
  const copies: SVGElement[] = [];
  const transfer = (el: SVGElement, behind: boolean) => {
    // Keep the old artwork only for the flight. It must never be a second
    // link, focus target or endpoint in the live drawing.
    const copy = document.importNode(el, true);
    for (const attr of ["data-node", "data-term", "data-fold-key", "href", "role", "tabindex"])
      copy.removeAttribute(attr);
    copy.setAttribute("aria-hidden", "true");
    copy.style.pointerEvents = "none";
    if (behind) after.prepend(copy);
    else after.append(copy);
    copies.push(copy);
    return copy;
  };
  function fly(el: SVGGElement, pivot: Point, entering: boolean) {
    const pos = el.transform.baseVal.getItem(0).matrix;
    const rect = el.querySelector("rect")!;
    const scale = animation === "fade" ? 1 : 0.23;
    const x = pos.e + (entering ? 0 : shift.x);
    const y = pos.f + (entering ? 0 : shift.y);
    const start =
      animation === "extend" ? pivot : { x: x + rect.width.baseVal.value / 2, y: y + rect.height.baseVal.value / 2 };
    const folded = {
      transform: `translate(${start.x - (scale * rect.width.baseVal.value) / 2}px,${start.y - (scale * rect.height.baseVal.value) / 2}px) scale(${scale})`,
      opacity: 0,
    };
    const full = { transform: `translate(${x}px,${y}px) scale(1)` };
    const target = entering ? el : transfer(el, false);
    effects.push(
      target.animate(entering ? [folded, full] : [full, folded], { ...timing, fill: entering ? "none" : "forwards" }),
    );
  }
  for (const [key, el] of oldParts) {
    if (newParts.has(key)) continue;
    const pivot = pivots.get(current(el.dataset.card ?? el.dataset.node!));
    if (pivot) fly(el, pivot, false);
  }
  for (const [key, el] of newParts) {
    const old = oldParts.get(key);
    if (!old) {
      moved.add(key);
      const pivot = pivots.get(previous(el.dataset.card ?? el.dataset.node!));
      if (pivot) fly(el, pivot, true);
    } else if (compact && animation !== "fade") {
      // The camera holds the row still, so measure movement relative to it.
      const from = old.transform.baseVal.getItem(0).matrix;
      const to = el.transform.baseVal.getItem(0).matrix;
      const dx = from.e + shift.x - to.e,
        dy = from.f + shift.y - to.f;
      if (dx || dy) {
        moved.add(key);
        effects.push(el.animate([{ translate: `${dx}px ${dy}px` }, {}], timing));
      }
    }
  }
  for (const ghost of before.querySelectorAll<SVGElement>(".folded-term[data-term]")) {
    if (newParts.has(ghost.dataset.term!))
      effects.push(
        transfer(ghost, true).animate([{}, { offset: 0.7, opacity: 0.21 }, { opacity: 0 }], {
          ...timing,
          fill: "forwards",
        }),
      );
  }
  for (const layer of after.querySelectorAll<SVGGElement>(".edge,.edge-label")) {
    if (!moved.has(layer.dataset.from!) && !moved.has(layer.dataset.to!)) continue;
    effects.push(
      layer.animate([{ opacity: 0 }, {}], {
        id: "term-fold",
        delay: duration * 0.75,
        duration: 160,
        fill: "backwards",
      }),
    );
  }
  if (copies.length)
    void Promise.allSettled(effects.map((effect) => effect.finished)).then(() => {
      for (const copy of copies) copy.remove();
    });
  return effects;
}
