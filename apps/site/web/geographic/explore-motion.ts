type Point = { x: number; y: number };

// The map moves and folds with animation unless the reader's system asks for less motion.
// A reader may choose otherwise in the map's preferences, and the choice is remembered.
const motionKey = "clarity:motion";
export function animated(): boolean {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem(motionKey);
  } catch {}
  return chosen ? chosen === "on" : !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function setAnimated(on: boolean): void {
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
  for (const path of edge.querySelectorAll<SVGPathElement>("path:not(.edge-reach)")) {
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
  const arrow = edge.querySelector("polygon");
  if (arrow) {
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

export function moveRegion(shell: HTMLElement, centres: Map<string, Point>, entering: boolean) {
  const effects: Animation[] = [];
  function move(el: Element, folded: Keyframe, expanded: Keyframe = {}, duration = entering ? 320 : 220) {
    effects.push(
      el.animate(entering ? [folded, expanded] : [expanded, folded], {
        duration,
        easing: entering ? "cubic-bezier(.18,.75,.25,1)" : "cubic-bezier(.5,0,.8,.6)",
        fill: entering ? "none" : "forwards",
      }),
    );
  }
  for (const el of shell.querySelectorAll<HTMLElement>("[data-fold]")) {
    if (centres.has(el.dataset.fold!)) move(el, { opacity: 0 }, {}, 110);
  }
  for (const el of shell.querySelectorAll<SVGGElement>(".node")) {
    const centre = centres.get(el.dataset.node!);
    if (!centre) continue;
    const pos = el.transform.baseVal.getItem(0).matrix;
    const box = el.getBBox();
    const x = centre.x - pos.e - box.x - box.width / 2;
    const y = centre.y - pos.f - box.y - box.height / 2;
    move(el, { translate: x + "px " + y + "px", opacity: 0 });
  }
  // The terms settle first. Then each line is drawn out to them, and its label follows.
  for (const el of shell.querySelectorAll<SVGGElement>(".edge,.edge-label")) {
    if (!centres.has(el.dataset.from!) && !centres.has(el.dataset.to!)) continue;
    if (el.matches(".edge")) effects.push(...traceEdge(el, entering, entering ? 140 : 0, entering ? 420 : 220));
    else
      effects.push(
        el.animate(entering ? [{ opacity: 0 }, {}] : [{}, { opacity: 0 }], {
          duration: entering ? 180 : 110,
          delay: entering ? 420 : 0,
          fill: entering ? "backwards" : "forwards",
        }),
      );
  }
  return effects;
}
