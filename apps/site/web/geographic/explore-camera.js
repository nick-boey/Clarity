import { h, s } from "../dom.ts";
export function mapCamera(root, panel, readout, onZoom, save) {
  let world;
  let scale = 1,
    x = 0,
    y = 0,
    initialized = false;
  let destination = "all";
  let flight;
  let destinationTransform = "";
  let restore;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const mini = h("div", {
    class: "island mini",
    hidden: true,
  });
  const overview = s("svg", {
    role: "img",
    "aria-label": "Model overview",
  });
  const windowBox = s("rect", { class: "view-window" });
  const coordinates = h("div", { class: "mini-title" }, "Overview");
  mini.append(coordinates, overview);
  root.append(mini);
  let width = 1,
    height = 1;
  function area() {
    const nav = root.querySelector(".explore-nav").getBoundingClientRect();
    const inspector = root.querySelector(".inspector").getBoundingClientRect();
    const bar = root.querySelector(".map-tools").getBoundingClientRect();
    if (root.classList.contains("compact")) {
      const header = root.querySelector(".phone-head").getBoundingClientRect();
      const top = (root.classList.contains("show-time") && !root.dataset.drawer ? bar.bottom : header.bottom) + 10;
      const right = inspector.left > 0 ? inspector.left : root.clientWidth;
      const bottom = inspector.left > 0 ? root.clientHeight : inspector.top;
      return {
        left: 10,
        top,
        width: right - 20,
        height: Math.max(90, bottom - top - 52),
      };
    }
    const left = nav.right + 18,
      right = root.querySelector(".info-panel[hidden]") ? root.clientWidth - 18 : inspector.left - 18;
    if (right - left < 260)
      return {
        left: 12,
        top: 70,
        width: root.clientWidth - 24,
        height: Math.max(190, bar.top - 86),
      };
    return {
      left,
      top: 20,
      width: right - left,
      height: Math.max(200, bar.top - 40),
    };
  }
  function plots() {
    if (!world) return;
    width = world.offsetWidth;
    height = world.offsetHeight;
    overview.setAttribute("viewBox", "0 0 " + width + " " + height);
    overview.replaceChildren();
    for (const box of world.querySelectorAll(".model-context:not([hidden])")) {
      const d = box.dataset;
      const w = Number(d.plotWidth),
        plotHeight = Number(d.plotHeight);
      overview.append(
        s(
          "rect",
          {
            x: Number(d.cx) - w / 2,
            y: Number(d.cy) - plotHeight / 2,
            width: w,
            height: plotHeight,
            rx: 42,
            class: box.classList.contains("active-plot") ? "mini-active" : "mini-plot",
          },
          s("title", {}, box.querySelector(".context-name").textContent),
        ),
      );
    }
    overview.append(windowBox);
  }
  function locate(event) {
    const matrix = overview.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const a = area();
    x = a.left + a.width / 2 - p.x * scale;
    y = a.top + a.height / 2 - p.y * scale;
    move();
  }
  overview.addEventListener("pointerdown", (e) => {
    overview.setPointerCapture(e.pointerId);
    locate(e);
  });
  overview.addEventListener("pointermove", (e) => {
    if (overview.hasPointerCapture(e.pointerId)) locate(e);
  });
  function move(layout = false, duration = 0) {
    if (!world || !world.isConnected || !world.offsetWidth) return;
    const transform = "translate(" + x + "px," + y + "px) scale(" + scale + ")";
    // A redraw midway through a zoom should not jump to the end of the flight.
    // Repeated button presses start from the current frame.
    const changed = destinationTransform !== transform;
    const previous =
      changed && flight?.playState === "running" ? getComputedStyle(world).transform : world.style.transform;
    if (changed) {
      flight?.cancel();
      destinationTransform = transform;
      world.style.transform = transform;
    }
    // The HTML camera also scales SVG non-scaling strokes. Keep roads readable in the overview.
    world.style.setProperty("--path-unit", Math.min(5, 1 / scale) + "px");
    if (duration && changed && initialized && !reduced.matches && previous) {
      flight = world.animate([{ transform: previous }, { transform }], {
        duration,
        easing: "cubic-bezier(.22,.77,.25,1)",
      });
      flight.onfinish = () =>
        root.dispatchEvent(
          new CustomEvent("mapchange", {
            bubbles: true,
            detail: { layout: true },
          }),
        );
    }
    if (layout) plots();
    const a = area();
    if (!root.classList.contains("maximized")) {
      mini.hidden =
        (width * scale < a.width * 1.15 && height * scale < a.height * 1.15) ||
        root.clientHeight < 580 ||
        !overview.querySelector(".mini-plot,.mini-active");
      const frame = {
        x: (a.left - x) / scale,
        y: (a.top - y) / scale,
        width: a.width / scale,
        height: a.height / scale,
      };
      for (const [key, value] of Object.entries(frame)) windowBox.setAttribute(key, String(value));
    }
    readout.textContent = Math.round(scale * 100) + "%";
    root.dispatchEvent(
      new CustomEvent("mapchange", {
        bubbles: true,
        detail: { layout },
      }),
    );
    initialized = true;
    save({
      x,
      y,
      scale,
    });
  }
  function zoom(factor, cx, cy, smooth = cx === undefined) {
    const space = area();
    if (cx === undefined && panel.classList.contains("focused")) {
      const node = panel.querySelector(".node.focus")?.getBoundingClientRect();
      if (
        node &&
        node.x >= space.left &&
        node.right < space.left + space.width &&
        node.top > 0 &&
        node.bottom < space.top + space.height
      ) {
        cx = node.x + node.width / 2;
        cy = node.y + node.height / 2;
      }
    }
    cx ??= space.left + space.width / 2;
    cy ??= space.top + space.height / 2;
    const next = Math.min(4, Math.max(Math.min(scale, 0.04), scale * factor));
    const previous = scale;
    x = cx + ((x - cx) * next) / scale;
    y = cy + ((y - cy) * next) / scale;
    scale = next;
    if (scale !== previous) onZoom(scale, previous);
    move(false, smooth ? 190 : 0);
  }
  function fit(where) {
    destination = where;
    if (!world?.isConnected || !root.clientWidth || !world.offsetWidth || root.classList.contains("maximized")) return;
    if (restore) {
      ({ scale, x, y } = restore);
      restore = undefined;
      destination = "keep";
      move(true);
      return;
    }
    if (where === "keep") {
      move(true);
      return;
    }
    flight?.cancel();
    const space = area();
    const frame = world.getBoundingClientRect(),
      k = frame.width / world.offsetWidth;
    function extent(items, pad) {
      if (!items.length)
        return {
          left: 0,
          top: 0,
          width: world.offsetWidth,
          height: world.offsetHeight,
        };
      const boxes = items.map((el) => el.getBoundingClientRect());
      const left = Math.min(...boxes.map((b) => b.left)),
        top = Math.min(...boxes.map((b) => b.top));
      return {
        left: (left - frame.left) / k - pad,
        top: (top - frame.top) / k - pad,
        width: (Math.max(...boxes.map((b) => b.right)) - left) / k + 2 * pad,
        height: (Math.max(...boxes.map((b) => b.bottom)) - top) / k + 2 * pad,
      };
    }
    const contexts = Array.from(world.querySelectorAll(".model-context:not([hidden])"));
    // A closed context still occupies its plot. Fit the outer borders, including those surrounding small labels.
    const borders = Array.from(world.querySelectorAll(".context-border"));
    const headings = Array.from(world.querySelectorAll(".model-context:not([hidden]) .context-heading:not(.central)"));
    let bounds = extent([...borders, ...headings, ...world.querySelectorAll(".highway")], 24);
    let max = 1.3;
    if (typeof where === "object") {
      const nodes = Array.from(world.querySelectorAll(".node")).filter((n) => where.terms?.has(n.dataset.node));
      const group = nodes.length && world.querySelector(".terrace.selected .group-content");
      bounds = group
        ? extent([group], 12)
        : extent(
            nodes.length
              ? nodes
              : contexts
                  .filter((b) => b.dataset.context === where.context)
                  .flatMap((b) => [b, ...b.querySelectorAll(".context-heading:not(.central)")]),
            nodes.length ? 70 : 46,
          );
      max = nodes.length ? 1.55 : 1.3;
    } else if (where === "selection") {
      const focus = world.querySelector(".node.focus");
      const plot = contexts.find((b) => b.classList.contains("active-plot") && b.classList.contains("expanded"));
      if (focus && plot) {
        const margin = 38;
        const box = extent([plot, ...plot.querySelectorAll(".context-heading")], margin);
        const target = extent([focus], 0);
        const neighbours = Array.from(world.querySelectorAll(".node.focus, .node.adjacent"));
        const compact = root.classList.contains("compact");
        const near = extent(neighbours, compact ? 6 : 65);
        const minimum = compact ? Math.max(0.7, Math.min(0.84, space.width / 420)) : 1;
        const fitNear = Math.min(space.width / near.width, space.height / near.height);
        max = compact
          ? Math.max(minimum, Math.min(fitNear, 1.25))
          : Math.max(0.85, Math.min(fitNear, space.width / box.width, space.height / box.height, 1.23));
        // Keep the whole immediate relationship in view, with room for neighbouring terraces.
        const crop = (lo, size, screen, aim) => {
          const span = screen / max;
          // Trim spare padding evenly before letting an island cover the heading.
          return size - 2 * margin <= span
            ? lo + (size - span) / 2
            : Math.max(lo - 50, Math.min(aim - span / 2, lo + size - span + 50));
        };
        let aim = fitNear >= minimum ? near : target;
        // Include the group heading and outline if the terms will still be legible.
        const group = compact && world.querySelector(".terrace.selected .group-content");
        if (group) {
          const framed = extent([group, ...neighbours], 2);
          const fitGroup = Math.min(space.width / framed.width, space.height / framed.height);
          if (fitGroup >= Math.max(0.74, max * 0.85)) {
            max = Math.min(max, fitGroup);
            aim = framed;
          }
        }
        bounds = compact
          ? {
              left: aim.left + aim.width / 2 - space.width / (2 * max),
              top: aim.top + aim.height / 2 - space.height / (2 * max),
              width: space.width / max,
              height: space.height / max,
            }
          : {
              left: crop(box.left, box.width, space.width, aim.left + aim.width / 2),
              top: crop(box.top, box.height, space.height, aim.top + aim.height / 2),
              width: space.width / max,
              height: space.height / max,
            };
      }
    }
    scale = Math.min(max, space.width / bounds.width, space.height / bounds.height);
    x = space.left + space.width / 2 - (bounds.left + bounds.width / 2) * scale;
    y = space.top + space.height / 2 - (bounds.top + bounds.height / 2) * scale;
    move(true, 390);
  }
  function place(el) {
    world = el;
    fit(destination);
    return scale;
  }
  const refit = () => fit(destination);
  new ResizeObserver(refit).observe(root);
  panel.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.009), e.clientX, e.clientY);
      else {
        x -= e.shiftKey ? e.deltaY : e.deltaX;
        y -= e.shiftKey ? 0 : e.deltaY;
        move();
      }
    },
    { passive: false },
  );
  // Respect taps on terms until a finger actually moves. Pinch about the midpoint
  // and keep the remaining finger anchored when the second one lifts.
  const fingers = new Map();
  let moved = false;
  const gesture = () => {
    const [a, b = a] = fingers.values();
    return {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  };
  panel.addEventListener(
    "click",
    (e) => {
      if (moved && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  let drag;
  panel.addEventListener("pointerdown", (e) => {
    if (!fingers.size) moved = false;
    if (e.pointerType === "touch") {
      fingers.set(e.pointerId, e);
      if (fingers.size > 1) {
        moved = true;
        for (const id of fingers.keys()) panel.setPointerCapture(id);
      }
      return;
    }
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest("a,button"))) return;
    drag = {
      x: e.clientX - x,
      y: e.clientY - y,
      id: e.pointerId,
    };
    panel.setPointerCapture(e.pointerId);
    panel.classList.add("panning");
  });
  panel.addEventListener("pointermove", (e) => {
    const finger = fingers.get(e.pointerId);
    if (finger) {
      if (!moved && Math.hypot(finger.clientX - e.clientX, finger.clientY - e.clientY) < 5) return;
      moved = true;
      panel.setPointerCapture(e.pointerId);
      const previous = gesture();
      fingers.set(e.pointerId, e);
      const current = gesture();
      x += current.x - previous.x;
      y += current.y - previous.y;
      if (previous.span > 1 && current.span > 1) zoom(current.span / previous.span, current.x, current.y);
      else move();
      return;
    }
    if (drag?.id !== e.pointerId) return;
    x = e.clientX - drag.x;
    y = e.clientY - drag.y;
    move();
  });
  for (const type of ["pointerup", "pointercancel"]) panel.addEventListener(type, (e) => fingers.delete(e.pointerId));
  panel.addEventListener("lostpointercapture", () => {
    drag = undefined;
    panel.classList.remove("panning");
  });
  panel.addEventListener("dblclick", (e) => {
    if (e.target instanceof Element && !e.target.closest("a,button")) zoom(1.4, e.clientX, e.clientY, true);
  });
  panel.addEventListener("keydown", (e) => {
    if (e.target !== panel) return;
    switch (e.key) {
      case "ArrowUp":
        y += 60;
        break;
      case "ArrowDown":
        y -= 60;
        break;
      case "ArrowLeft":
        x += 60;
        break;
      case "ArrowRight":
        x -= 60;
        break;
      case "+":
      case "=":
        zoom(1.2);
        break;
      case "-":
        zoom(1 / 1.2);
        break;
      case "0":
        fit("all");
        break;
      default:
        return;
    }
    e.preventDefault();
    move();
  });
  return {
    place,
    ready: () => initialized,
    scale: () => scale,
    restore: (p) => {
      restore = p;
    },
    reset: () => zoom(1 / scale),
    fit,
    refit,
    zoom,
    aim: (to) => {
      destination = to;
    },
  };
}
