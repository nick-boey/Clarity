import { h, s } from "../dom.ts";
import { animated, setMoving } from "./explore-motion.ts";
export function mapCamera(root, panel, setZoom, onZoom, save) {
  let world, placeNames;
  let scale = 1,
    x = 0,
    y = 0,
    initialized = false;
  let destination = "all";
  let strokeScale;
  let flight, flightFrames;
  let destinationTransform = "";
  let restore;
  const mini = h("div", {
    class: "island mini",
    hidden: true,
  });
  const overview = s("svg", {
    role: "img",
    "aria-label": "Model overview",
  });
  const windowBox = s("rect", { class: "view-window", width: 1, height: 1 });
  const coordinates = h("div", { class: "mini-title" }, "Overview");
  mini.append(coordinates, overview);
  root.append(mini);
  let width = 1,
    height = 1;
  // While a gesture moves the map, the browser slides one drawing of it
  // rather than drawing it again for each frame, and the room among the
  // islands is measured once. Letting go draws the map sharp at its new scale.
  let room, drawnScale, redrawing;
  function hold() {
    if (room || !world) return;
    // Once the reader pans or zooms, a late History response must respect that framing.
    destination = "keep";
    world.style.willChange = "transform";
    drawnScale = scale;
    room = measureArea();
    setMoving(true);
  }
  function release() {
    room = undefined;
    setMoving(false);
    cancelAnimationFrame(redrawing);
    if (world) world.style.willChange = "";
  }
  // The one drawing blurs when stretched, and grows costly when shrunk until
  // the whole map is in view. Draw it again once the scale has moved far from it.
  function redraw() {
    if (!room || world.style.willChange !== "transform" || (scale > drawnScale * 0.62 && scale < drawnScale * 1.7))
      return;
    drawnScale = scale;
    world.style.willChange = "";
    redrawing = requestAnimationFrame(() => {
      if (room) world.style.willChange = "transform";
    });
  }
  function area() {
    const space = available();
    const tray = root.querySelector(".crossing-list:not([hidden])");
    if (tray) {
      Object.assign(tray.style, { left: space.left + "px", width: space.width + "px", top: space.top + "px" });
      const inset = tray.offsetHeight + 10;
      space.top += inset;
      space.height = Math.max(80, space.height - inset);
    }
    return space;
  }
  function available() {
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
        s("rect", {
          x: Number(d.cx) - w / 2,
          y: Number(d.cy) - plotHeight / 2,
          width: w,
          height: plotHeight,
          rx: 42,
          class: [box.classList.contains("active-plot") ? "mini-active" : "mini-plot", box.inert && "ghost"],
        }),
      );
    }
    overview.append(windowBox);
  }
  // The camera moves independently of the controls. Measure them once per
  // gesture and refresh on layout, resize or release.
  function measureArea() {
    return { ...area(), short: root.clientHeight < 580 };
  }
  function locate(event) {
    const matrix = overview.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    hold();
    const a = room;
    x = a.left + a.width / 2 - p.x * scale;
    y = a.top + a.height / 2 - p.y * scale;
    follow();
  }
  overview.addEventListener("pointerdown", (e) => {
    interrupt();
    overview.setPointerCapture(e.pointerId);
    locate(e);
  });
  overview.addEventListener("pointermove", (e) => {
    if (overview.hasPointerCapture(e.pointerId)) locate(e);
  });
  overview.addEventListener("lostpointercapture", rest);
  function move(layout = false, duration = 0, moving = false) {
    if (!world?.isConnected) return;
    const a = room ?? measureArea();
    if (layout) plots();
    if (layout || scale !== strokeScale || !moving) placeNames?.(x, y, scale, a);
    const hideMini =
      (width * scale < a.width * 1.15 && height * scale < a.height * 1.15) ||
      a.short ||
      overview.childElementCount <= 1;
    // Keep the world composited between gestures without pinning the
    // foreground to a low raster resolution after a zoom.
    const transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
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
    if (scale !== strokeScale) {
      strokeScale = scale;
      world.style.setProperty("--map-scale", String(scale));
      // Every layer switches together at a scale boundary. The graph stays mounted.
      world.classList.toggle("overview-scale", scale <= 0.1);
      world.classList.toggle("term-scale", scale >= 0.5);
      world.classList.toggle("full-scale", scale >= 1);
      world.style.setProperty("--screen-unit", 1 / scale + "px");
      // Only the boundaries and the relations use the unit. The terrain has far more lines and none of them do.
      for (const layer of world.querySelectorAll(
        ":scope > :is(.context-borders, .model-drawing, .crossing-summary-layer)",
      )) {
        layer.style.setProperty("--path-unit", 1 / scale + "px");
        layer.style.setProperty("--badge-scale", String(Math.max(0.5, 1 / scale)));
        layer.style.setProperty("--reading-scale", String(Math.max(1, 0.9 / scale)));
        layer.style.setProperty("--label-lift", scale < 0.7 ? -32 / scale + "px" : "0px");
      }
    }
    if (duration && changed && initialized && animated() && previous) {
      const frames = [{ transform: previous }, { transform }];
      let easing = "cubic-bezier(.22,.77,.25,1)";
      if (duration > 300) {
        // A journey takes longer the further it goes, and starts and ends gently.
        // A long one rises first, so that the reader sees where they are being taken.
        const start = new DOMMatrix(previous);
        const space = a;
        const cx = space.left + space.width / 2,
          cy = space.top + space.height / 2;
        const from = { x: (cx - start.e) / start.a, y: (cy - start.f) / start.a };
        const to = { x: (cx - x) / scale, y: (cy - y) / scale };
        const low = Math.min(start.a, scale);
        const distance = Math.hypot(to.x - from.x, to.y - from.y) * low;
        const span = Math.max(space.width, space.height);
        duration = Math.min(950, 300 + distance * 0.2 + 240 * Math.abs(Math.log(scale / start.a)));
        easing = "cubic-bezier(.45,.05,.25,1)";
        if (distance > span * 0.9) {
          const high = low * Math.max(0.4, span / (distance + span * 0.1));
          frames.splice(1, 0, {
            offset: 0.5,
            transform:
              "translate(" +
              (cx - ((from.x + to.x) / 2) * high) +
              "px," +
              (cy - ((from.y + to.y) / 2) * high) +
              "px) scale(" +
              high +
              ")",
          });
        }
      }
      flightFrames = frames;
      flight = world.animate(frames, { duration, easing });
      flight.onfinish = () =>
        root.dispatchEvent(
          new CustomEvent("mapchange", {
            bubbles: true,
            detail: { layout: true },
          }),
        );
    }
    redraw();
    if (!root.classList.contains("maximized")) {
      if (mini.hidden !== hideMini) mini.hidden = hideMini;
      if (!hideMini) {
        windowBox.setAttribute(
          "transform",
          `translate(${(a.left - x) / scale} ${(a.top - y) / scale}) scale(${a.width / scale} ${a.height / scale})`,
        );
      }
    }
    setZoom(scale, target?.scale ?? scale);
    root.dispatchEvent(
      new CustomEvent("mapchange", {
        bubbles: true,
        detail: {
          layout,
          view: { x, y, scale },
          moving,
          flightFrames: flight?.playState === "running" ? flightFrames : undefined,
        },
      }),
    );
    initialized = true;
    if (!moving)
      save({
        x,
        y,
        scale,
      });
  }
  // Wheel events and slider input accumulate on one target. Interpolate the
  // camera in screen space, preserving the point under the cursor.
  let target, frameId, lastFrame, startScale;
  // Pointer events can outnumber display frames. Accumulate all movement
  // in map coordinates, but draw at most once per frame and persist on release.
  let following = false;
  function follow() {
    if (!world) return;
    if (target) interrupt();
    hold();
    following = true;
    if (!frameId) frameId = requestAnimationFrame(tick);
  }
  function rest() {
    if (!following) return;
    following = false;
    cancelAnimationFrame(frameId);
    frameId = undefined;
    release();
    move();
    finishZoom();
  }
  function interrupt() {
    cancelAnimationFrame(frameId);
    const interrupted = target || following;
    following = false;
    frameId = target = startScale = undefined;
    if (!world) return;
    release();
    if (flight?.playState === "running") {
      const matrix = new DOMMatrix(getComputedStyle(world).transform);
      x = matrix.e;
      y = matrix.f;
      scale = matrix.a;
      flight.cancel();
      move();
    } else if (interrupted) move();
  }
  function finishZoom() {
    const previous = startScale;
    startScale = undefined;
    if (previous !== undefined && previous !== scale) onZoom(scale, previous);
  }
  function tick(now) {
    frameId = undefined;
    if (following) return move(false, 0, true);
    if (!target || !world?.isConnected) return;
    const dt = Math.max(1, now - lastFrame);
    lastFrame = now;
    const done = now - target.time > 205 || !animated();
    // Time-based easing gives precision wheels the same response at 60 and 120 Hz.
    const k = done ? 1 : 1 - Math.exp(-dt / 32);
    x += (target.x - x) * k;
    y += (target.y - y) * k;
    scale = done ? target.scale : scale + (target.scale - scale) * k;
    if (done) {
      target = undefined;
      release();
    }
    move(false, 0, !done);
    if (done) finishZoom();
    else frameId = requestAnimationFrame(tick);
  }
  function prepare() {
    if (target) return;
    interrupt();
    startScale = scale;
    lastFrame = performance.now() - 12;
    hold();
    target = { x, y, scale };
  }
  function schedule() {
    target.time = performance.now();
    if (!frameId) frameId = requestAnimationFrame(tick);
  }
  function zoom(factor, cx, cy, immediate = false) {
    zoomAt(factor, true, cx, cy, immediate);
  }
  function zoomAt(value, relative, cx, cy, immediate = false) {
    if (!initialized) return;
    if (!immediate) prepare();
    const space = cx === undefined ? (room ?? measureArea()) : null;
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
    const pos = immediate ? { x, y, scale } : target;
    const requested = relative ? pos.scale * value : value;
    const next = Math.min(4, Math.max(Math.min(pos.scale, 0.04), requested));
    pos.x = cx + ((pos.x - cx) * next) / pos.scale;
    pos.y = cy + ((pos.y - cy) * next) / pos.scale;
    pos.scale = next;
    if (!immediate) return schedule();
    // Touch events already provide continuous positions.
    startScale ??= scale;
    ({ x, y, scale } = pos);
    follow();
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
    interrupt();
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

    const borders = Array.from(world.querySelectorAll(".context-borders > g:not(.ghost) .context-border"));
    const headings = Array.from(world.querySelectorAll(".model-context:not([hidden], .ghost) .context-heading"));
    let bounds = extent([...borders, ...headings, ...world.querySelectorAll(".highway")], 24);
    // Leave room above the northernmost border for context names at the destination scale.
    if (where === "all") {
      bounds.top -= 150;
      bounds.height += 150;
    }
    let max = where === "domain" ? 0.095 : 1.3;
    if (typeof where === "object" && where.selection) {
      const plot = contexts.find((b) => b.dataset.context === where.context);
      const group = plot?.querySelector(`.terrace[data-group="${CSS.escape(where.group ?? "")}"] .group-content`);
      const term = where.term && world.querySelector(`.node[data-node="${CSS.escape(where.term)}"]`);
      bounds = extent(term ? [term] : group ? [group] : plot ? [plot] : [], 36);
      max = where.maxScale;
    } else if (typeof where === "object") {
      const nodes = Array.from(world.querySelectorAll(".node")).filter((n) => where.terms?.has(n.dataset.node));
      const group = !where.relation && nodes.length && world.querySelector(".terrace.selected .group-content");
      // Measure the underlying geometry before applying the minimum readable font size.
      if (where.relation) {
        world.classList.add("measuring");
        nodes.push(...world.querySelectorAll(".edge.chosen, .edge-label.chosen"));
      }
      bounds = group
        ? extent([group], 12)
        : extent(
            nodes.length
              ? nodes
              : contexts
                  .filter((b) => b.dataset.context === where.context)
                  .flatMap((b) => [b, ...b.querySelectorAll(".context-heading")]),
            nodes.length ? 70 : 46,
          );
      world.classList.remove("measuring");
      max = nodes.length ? 1.55 : 1.3;
    } else if (where === "selection") {
      const focus = world.querySelector(".node.focus");
      if (focus) {
        // Cross-context paths stay lit, but only local neighbours set the frame.
        const neighbours = world.querySelectorAll(".local-neighbour");
        bounds = extent([focus, ...neighbours], root.classList.contains("compact") ? 12 : 36);
        max = 1.23;
      }
    }
    // Outside bubbles stay at reading size at every zoom. Reserve space
    // only along the sides where a second bubble extends past the boundary.
    if (typeof where === "object" && !where.relation && !where.selection) {
      const sides = new Set(Array.from(world.querySelectorAll(".crossing-marker.mention"), (el) => el.dataset.side));
      const inset = (side) => (sides.has(side) ? (side === "top" ? 20 : 33) : 0);
      space.left += inset("left");
      space.top += inset("top");
      space.width = Math.max(80, space.width - inset("left") - inset("right"));
      space.height = Math.max(80, space.height - inset("top") - inset("bottom"));
    }
    scale = where?.scale ?? Math.min(max, space.width / bounds.width, space.height / bounds.height);
    if (where?.relation && scale < 0.9)
      scale = Math.min(
        scale,
        Math.max(120, space.width - 180) / bounds.width,
        Math.max(100, space.height - 65) / bounds.height,
      );
    x = space.left + space.width / 2 - (bounds.left + bounds.width / 2) * scale;
    y = space.top + space.height / 2 - (bounds.top + bounds.height / 2) * scale;
    move(true, 390);
  }
  function centre(element) {
    if (!element || !initialized || root.classList.contains("maximized") || !element.getClientRects().length) return;
    interrupt();
    const bounds = element.getBoundingClientRect();
    let point = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    if (element instanceof SVGPathElement) {
      const matrix = element.getScreenCTM();
      if (matrix) point = element.getPointAtLength(element.getTotalLength() / 2).matrixTransform(matrix);
    }
    const space = area();
    const viewport = panel.getBoundingClientRect();
    x += viewport.left + space.left + space.width / 2 - point.x;
    y += viewport.top + space.top + space.height / 2 - point.y;
    destination = "keep";
    move(false, 280);
  }
  // Keep the disclosure under the pointer when compacting moves its plot.
  let anchor;
  function place(el, names) {
    placeNames = names;
    world = el;
    if (anchor) {
      const next = world.querySelector(anchor.selector)?.getBoundingClientRect();
      if (next && destination === "keep") {
        x += anchor.left - next.left;
        y += anchor.top - next.top;
      }
      anchor = undefined;
    }
    fit(destination);
    return scale;
  }
  const refit = () => fit(destination);
  new ResizeObserver(refit).observe(root);
  panel.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (!initialized) return;
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 120 : 1;
      // A trackpad often reports a small horizontal component during vertical scroll.
      const dy = e.deltaY * unit;
      if (!dy) return;
      const sensitivity = e.ctrlKey ? 0.0008 + 0.005 / (1 + Math.abs(dy) / 6) : 0.0008;
      zoom(Math.exp(Math.max(-0.12, Math.min(0.12, -dy * sensitivity))), e.clientX, e.clientY);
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
    if (!fingers.size) {
      interrupt();
      moved = false;
    }
    if (e.pointerType === "touch") {
      fingers.set(e.pointerId, e);
      if (fingers.size > 1) {
        moved = true;
        for (const id of fingers.keys()) panel.setPointerCapture(id);
      }
      return;
    }
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest("a,button,.term-fold"))) return;
    drag = {
      x: e.clientX - x,
      y: e.clientY - y,
      id: e.pointerId,
    };
  });
  panel.addEventListener("pointermove", (e) => {
    const finger = fingers.get(e.pointerId);
    if (finger) {
      if (!moved && Math.hypot(finger.clientX - e.clientX, finger.clientY - e.clientY) < 5) return;
      moved = true;
      panel.setPointerCapture(e.pointerId);
      hold();
      const previous = gesture();
      fingers.set(e.pointerId, e);
      const current = gesture();
      x += current.x - previous.x;
      y += current.y - previous.y;
      if (previous.span > 1 && current.span > 1) zoom(current.span / previous.span, current.x, current.y, true);
      else follow();
      return;
    }
    if (drag?.id !== e.pointerId) return;
    if (!(e.buttons & 1)) {
      panel.classList.remove("panning");
      rest();
      drag = undefined;
      return;
    }
    // A press that slides the map is not a click on whatever lies under it when it ends.
    // Until it slides, the press still belongs to the Relation or the label under it.
    if (!moved) {
      if (Math.hypot(e.clientX - drag.x - x, e.clientY - drag.y - y) < 4) return;
      moved = true;
      panel.setPointerCapture(e.pointerId);
      panel.classList.add("panning");
    }
    hold();
    x = e.clientX - drag.x;
    y = e.clientY - drag.y;
    follow();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    panel.addEventListener(type, (e) => {
      // A touch initially captured by a child can transfer to the panel.
      if (type === "lostpointercapture" && e.target !== panel) return;
      if (drag?.id === e.pointerId) {
        drag = undefined;
        panel.classList.remove("panning");
        rest();
      } else if (fingers.delete(e.pointerId) && !fingers.size) rest();
    });
  }
  panel.addEventListener("dblclick", (e) => {
    if (!e.defaultPrevented && e.target instanceof Element && !e.target.closest("a,button,.term-fold"))
      zoom(1.15, e.clientX, e.clientY);
  });
  return {
    place,
    ready: () => initialized,
    position: () => ({ x, y, scale }),
    scale: () => scale,
    restore: (p) => {
      restore = p;
    },
    zoomTo: (value) => zoomAt(value, false),
    zoomBy: zoom,
    pan(dx, dy) {
      if (!initialized) return;
      prepare();
      target.x += dx;
      target.y += dy;
      schedule();
    },
    fit,
    centre,
    refit,
    // The islands around the map changed. Keep the map where the reader put it.
    stay: () => move(true),
    aim: (to, foldKey) => {
      anchor = undefined;
      if (foldKey) {
        interrupt();
        const selector = `[data-fold-key="${CSS.escape(foldKey)}"]`;
        const rect = world?.querySelector(selector)?.getBoundingClientRect();
        if (rect) anchor = { selector, left: rect.left, top: rect.top };
      }
      destination = to;
    },
  };
}
