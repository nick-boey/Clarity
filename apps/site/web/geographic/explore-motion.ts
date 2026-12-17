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
