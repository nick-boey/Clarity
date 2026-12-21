const middle = (b) => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});
function crosses(a, b, box, pad = 6) {
  return (
    Math.max(a.x, b.x) > box.x - pad &&
    Math.min(a.x, b.x) < box.x + box.width + pad &&
    Math.max(a.y, b.y) > box.y - pad &&
    Math.min(a.y, b.y) < box.y + box.height + pad
  );
}
function port(box, p) {
  const c = middle(box);
  return {
    x: c.x + (Math.sign(p.x - c.x) * box.width) / 2,
    y: c.y + (Math.sign(p.y - c.y) * box.height) / 2,
  };
}
export function streets(obstacles) {
  const occupied = [];
  const labelObstacles = [...obstacles];
  function connect(a, b) {
    const u = middle(a),
      v = middle(b);
    const left = Math.min(u.x, v.x) - 220,
      right = Math.max(u.x, v.x) + 220,
      top = Math.min(u.y, v.y) - 140,
      bottom = Math.max(u.y, v.y) + 140;
    const nearby = (box) => box.x < right && box.x + box.width > left && box.y < bottom && box.y + box.height > top;
    const blocks = obstacles.filter(nearby),
      lanes = occupied.filter(nearby);
    const xs = new Set([u.x, v.x, (u.x + v.x) / 2]);
    const ys = new Set([u.y, v.y, (u.y + v.y) / 2]);
    for (const box of blocks) {
      xs.add(box.x - 15);
      xs.add(box.x + box.width + 15);
      ys.add(box.y - 11);
      ys.add(box.y + box.height + 11);
    }
    let best = [];
    let min = Infinity;
    function tryPath(...turns) {
      const path = [u, ...turns, v].filter((p, i, points) => !i || p.x !== points[i - 1].x || p.y !== points[i - 1].y);
      if (path.length < 2) return;
      const first = port(a, path[1]),
        last = port(b, path[path.length - 2]);
      if (crosses(path[1], path[1], a) || crosses(path[path.length - 2], path[path.length - 2], b)) return;
      path[0] = first;
      path[path.length - 1] = last;
      let score = path.length * 32;
      for (let i = 1; i < path.length; i++) {
        const p = path[i - 1],
          q = path[i];
        score += Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
        if (score >= min) return;
        for (const box of blocks) {
          if ((box === a && i === 1) || (box === b && i === path.length - 1)) continue;
          if (crosses(p, q, box)) {
            score += 5e3;
            if (score >= min) return;
          }
        }
        for (const lane of lanes) {
          if (crosses(p, q, lane, 5)) {
            score += (lane.width === 0) === (p.x === q.x) ? 100 : 4;
            if (score >= min) return;
          }
        }
      }
      if (score < min) {
        min = score;
        best = path;
      }
    }
    for (const x of xs)
      tryPath(
        {
          x,
          y: u.y,
        },
        {
          x,
          y: v.y,
        },
      );
    for (const y of ys)
      tryPath(
        {
          x: u.x,
          y,
        },
        {
          x: v.x,
          y,
        },
      );
    if (min > 4e3) {
      for (const x of [a.x - 16, a.x + a.width + 16]) {
        for (const y of ys)
          tryPath(
            {
              x,
              y: u.y,
            },
            {
              x,
              y,
            },
            {
              x: v.x,
              y,
            },
          );
      }
      for (const y of [a.y - 12, a.y + a.height + 12]) {
        for (const x of xs)
          tryPath(
            {
              x: u.x,
              y,
            },
            {
              x,
              y,
            },
            {
              x,
              y: v.y,
            },
          );
      }
    }
    for (let i = 1; i < best.length; i++) {
      const p = best[i - 1],
        q = best[i];
      occupied.push({
        x: Math.min(p.x, q.x),
        y: Math.min(p.y, q.y),
        width: Math.abs(p.x - q.x),
        height: Math.abs(p.y - q.y),
      });
    }
    return best;
  }
  function labelBox(points, width, preferLong = false) {
    let best = null,
      cost = Infinity;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      for (const t of [0.5, 0.2, 0.8, 0.35, 0.65, 0.06, 0.94]) {
        const box = {
          x: a.x + (b.x - a.x) * t - width / 2,
          y: a.y + (b.y - a.y) * t - 9,
          width,
          height: 18,
        };
        let score = (a.x === b.x ? 30 : 0) + Math.abs(t - 0.5) * 20 + i;
        if (preferLong) score = 120 / (1 + Math.hypot(b.x - a.x, b.y - a.y) / 100) + Math.abs(t - 0.5) * 100;
        if (score >= cost) continue;
        const corner = { x: box.x + width, y: box.y + 18 };
        for (const el of labelObstacles) {
          if (crosses(box, corner, el, 3)) score += 200;
          if (score >= cost) break;
        }
        if (score < cost) {
          best = box;
          cost = score;
        }
      }
    }
    if (best) labelObstacles.push(best);
    return best;
  }
  return {
    connect,
    labelBox,
  };
}
const pairKey = (a, b) => JSON.stringify(a < b ? [a, b] : [b, a]);
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const outward = (g, pt) => (pt.x - g.x) * g.dx + (pt.y - g.y) * g.dy;

/** Find where a route approaching its Bounded Context meets the terrain's rendered outline. */
export function onBoundary(gate, plot) {
  const axis = gate.dx ? "x" : "y";
  const across = gate.dx ? "y" : "x";
  const direction = gate.dx || gate.dy;
  const line = gate[across];
  let outermost = -Infinity;
  let from = plot.outlinePoints.at(-1);
  // Use the same contour vertices as the border, including when WebGL draws the terrain.
  for (const to of plot.outlinePoints) {
    if (from[across] > line !== to[across] > line) {
      const fraction = (line - from[across]) / (to[across] - from[across]);
      const at = from[axis] + fraction * (to[axis] - from[axis]);
      outermost = Math.max(outermost, direction * at);
    }
    from = to;
  }
  return Number.isFinite(outermost) ? { ...gate, [axis]: direction * outermost } : gate;
}

function gates(p, count) {
  const options = [];
  const c = middle(p);
  // Keep at least one slot per neighbour along the bottom for the row fallback.
  const slots = Math.max(2, Math.floor(count / 2));
  for (let i = -slots; i <= slots; i++) {
    for (const sign of [-1, 1]) {
      const x = c.x + sign * (p.width / 2 + 58);
      const y = c.y + sign * (p.height / 2 + 58);
      options.push(
        {
          x,
          y: c.y + (0.4 * p.height * i) / slots,
          dx: sign,
          dy: 0,
          width: 0,
          height: 0,
        },
        {
          x: c.x + (0.4 * p.width * i) / slots,
          y,
          dx: 0,
          dy: sign,
          width: 0,
          height: 0,
        },
      );
    }
  }
  return options;
}
/**
 * One path for each pair of contexts that the Context Map relates or that anything crosses between.
 * Each path ends at a Crossing on the outline of either context.
 */
export function planHighways(plots, headings, joined) {
  const byId = new Map(plots.map((p) => [p.id, p]));
  const pairs = new Map();
  const degree = new Map();
  for (const [from, to] of joined) {
    const a = byId.get(from);
    const b = byId.get(to);
    if (!a || !b || a === b) continue;
    const key = pairKey(a.id, b.id);
    if (pairs.has(key)) continue;
    pairs.set(key, {
      a,
      b,
      length: distance(middle(a), middle(b)),
    });
    for (const p of [a, b]) degree.set(p, (degree.get(p) ?? 0) + 1);
  }
  const paths = new Map();
  const lanes = [];
  const used = [];
  const free = new Map(
    plots.map((p) => [p, gates(p, degree.get(p) ?? 0).filter((g) => !headings.some((h) => crosses(g, g, h, 24)))]),
  );
  // Try straight links and elbows first, then parallel tracks in the gaps
  // between plots. Short neighbouring links get first choice of the direct path.
  for (const [key, { a, b }] of [...pairs].toSorted((x, y) => x[1].length - y[1].length)) {
    // Only a path reaching a descendant may use the gaps inside a plateau.
    // Keep its local Terms and every unrelated plateau out of bounds.
    const ancestors = new Set();
    for (const end of [a, b]) {
      for (let p = byId.get(end.parent); p; p = byId.get(p.parent)) ancestors.add(p);
    }
    const obstacles = ancestors.size
      ? plots.map((p) => (ancestors.has(p) ? { ...p, height: p.localHeight } : p))
      : plots;
    let best;
    let min = Infinity;
    const ac = middle(a),
      bc = middle(b);
    function consider(start, end, ...turns) {
      if (outward(start, turns[0] ?? end) < 10 || outward(end, turns.at(-1) ?? start) < 10) return;
      const points = [start, ...turns, end];
      let cost = turns.length * 100 + distance(ac, start) + distance(bc, end);
      for (let i = 1; i < points.length; i++) {
        const u = points[i - 1],
          v = points[i];
        cost += distance(u, v);
        if (cost >= min) return;
        if (obstacles.some((p) => crosses(u, v, p, 42)) || headings.some((h) => crosses(u, v, h, 17))) return;
        if (used.some((g) => crosses(u, v, g, 44))) cost += 2500;
        for (const lane of lanes) {
          if (!crosses(u, v, lane, 46)) continue;
          if (crosses(start, start, lane, 44) || crosses(end, end, lane, 44)) cost += 2500;
          if ((u.x === v.x) === (lane.width === 0)) {
            const gap = Math.abs(u.x === v.x ? u.x - lane.x : u.y - lane.y);
            cost += gap < 36 ? 1e4 + (36 - gap) * 300 : 400;
          } else cost += 240;
        }
      }
      if (cost < min) {
        best = {
          from: a.id,
          to: b.id,
          start,
          end,
          points,
        };
        min = cost;
      }
    }
    for (const u of free.get(a)) {
      for (const v of free.get(b)) {
        if (u.x === v.x || u.y === v.y) consider(u, v);
        else if (u.dx && v.dy)
          consider(u, v, {
            x: v.x,
            y: u.y,
          });
        else if (u.dy && v.dx)
          consider(u, v, {
            x: u.x,
            y: v.y,
          });
        else if (u.dx && v.dx) {
          for (const x of [(u.x + v.x) / 2, u.x + u.dx * 52, v.x + v.dx * 52, u.x + u.dx * 108, v.x + v.dx * 108])
            consider(
              u,
              v,
              {
                x,
                y: u.y,
              },
              {
                x,
                y: v.y,
              },
            );
        } else {
          for (const y of [
            (u.y + v.y) / 2,
            u.y + u.dy * 52,
            v.y + v.dy * 52,
            u.y + u.dy * 108,
            v.y + v.dy * 108,
            u.y + u.dy * 156,
            v.y + v.dy * 156,
          ])
            consider(
              u,
              v,
              {
                x: u.x,
                y,
              },
              {
                x: v.x,
                y,
              },
            );
        }
      }
    }
    // For distant rows there may be no clear route with two bends. Use
    // their horizontal gutters and a free column, including the outer margins.
    if (!best || min >= 1e4) {
      const below = (plot) =>
        Math.max(...plots.filter((p) => middle(p).y === middle(plot).y).map((p) => p.y + p.height)) + 110;
      const y1 = below(a),
        y2 = below(b);
      const columns = new Set(plots.flatMap((p) => [p.x - 104, p.x + p.width + 104]));
      for (const u of free.get(a)) {
        if (u.dy !== 1) continue;
        for (const v of free.get(b)) {
          if (v.dy !== 1) continue;
          if (y1 === y2)
            consider(
              u,
              v,
              {
                x: u.x,
                y: y1,
              },
              {
                x: v.x,
                y: y2,
              },
            );
          else
            for (const x of columns)
              consider(
                u,
                v,
                {
                  x: u.x,
                  y: y1,
                },
                {
                  x,
                  y: y1,
                },
                {
                  x,
                  y: y2,
                },
                {
                  x: v.x,
                  y: y2,
                },
              );
        }
      }
    }
    if (!best) continue;
    used.push(best.start, best.end);
    paths.set(key, best);
    free.set(
      a,
      free.get(a).filter((g) => g !== best.start),
    );
    free.set(
      b,
      free.get(b).filter((g) => g !== best.end),
    );
    for (let i = 1; i < best.points.length; i++) {
      const u = best.points[i - 1],
        v = best.points[i];
      lanes.push({
        x: Math.min(u.x, v.x),
        y: Math.min(u.y, v.y),
        width: Math.abs(u.x - v.x),
        height: Math.abs(u.y - v.y),
      });
    }
  }
  return paths;
}
