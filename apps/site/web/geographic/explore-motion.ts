type Point = { x: number; y: number };

// roundedPath emits absolute M, L and Q coordinates. Keep the commands identical
// between keyframes so the browser interpolates bends, including the white casing.
// A shared centre swallows the entire path. Otherwise taper the motion to zero at
// the other endpoint, so a neighbouring term stays connected throughout the fold.
function foldedPath(path: string, from?: Point, to?: Point) {
  const coords = /([-+.\deE]+),([-+.\deE]+)/g;
  const last = (path.match(coords)?.length ?? 0) - 1;
  if (last < 1) return path;
  let index = 0;
  return path.replace(coords, (_, x, y) => {
    const t = index++ / last;
    const a = from ? 1 - t : 0;
    const b = to ? t : 0;
    const mix = (v: number, start = 0, end = 0) => v * (1 - a - b) + start * a + end * b;
    return mix(+x, from?.x, to?.x) + "," + mix(+y, from?.y, to?.y);
  });
}

export function moveRegion(shell: HTMLElement, centres: Map<string, Point>, entering: boolean) {
  const effects: Animation[] = [];
  function move(el: Element, folded: Keyframe, expanded: Keyframe = {}, duration = 320) {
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
  for (const el of shell.querySelectorAll<SVGGElement>(".edge,.edge-label")) {
    const from = centres.get(el.dataset.from!);
    const to = centres.get(el.dataset.to!);
    if (!from && !to) continue;
    move(el, { opacity: 0 }, {}, el.matches(".edge-label") ? 110 : 320);
    for (const path of el.querySelectorAll("path")) {
      const d = path.getAttribute("d")!;
      move(path, { d: 'path("' + foldedPath(d, from, to) + '")' }, { d: 'path("' + d + '")' });
    }
    const arrow = el.querySelector("polygon");
    if (arrow && to) {
      const tip = arrow.points.getItem(0);
      move(arrow, { translate: to.x - tip.x + "px " + (to.y - tip.y) + "px" });
    }
  }
  return effects;
}
