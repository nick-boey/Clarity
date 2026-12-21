// Keep the Page View paths inside each Group. Route the remaining Relations
// shortest first, so a long path can go around a short path and its label.
export function focusRoutes(routes, bounds, obstacles, labels, selected) {
  const blocks = [...obstacles];
  const lanes = [];
  const tips = [];
  function reserve(route) {
    if (route.points.length) tips.push(route.points[0], route.points.at(-1));
    if (route.labelAt) blocks.push(route.labelAt);
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1],
        b = route.points[i];
      lanes.push({
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(a.x - b.x),
        height: Math.abs(a.y - b.y),
      });
    }
  }

  const pending = [];
  for (const route of routes) {
    if (route.ghost) continue;
    if (route.local) reserve(route);
    else {
      const a = bounds.get(route.from),
        b = bounds.get(route.to);
      pending.push({ route, a, b, length: Math.abs(a.x - b.x) + Math.abs(a.y - b.y) });
    }
  }
  for (const { route, a, b } of pending.toSorted((first, second) => first.length - second.length)) {
    const bias = Number(selected.has(route.ends[0].to)) - Number(selected.has(route.ends[0].from));
    const width = labels ? route.labelWidth : 0;
    // A row of labels can close a narrow gap at one grid alignment. Try
    // a finer grid before falling back to the shared streets.
    const path =
      search(a, b, blocks, lanes, tips, width, bias, 10) ?? search(a, b, blocks, lanes, tips, width, bias, 5);
    if (path) Object.assign(route, path);
    reserve(route);
  }
}

// A local orthogonal grid gives each side of a Term several possible
// attachment points. A crossing is cheaper than following an occupied lane.
function search(a, b, blocks, lanes, tips, width, bias, step) {
  const horizontal = 1,
    vertical = 2,
    obstacle = 4;
  const clearance = 6;
  // Leave enough room to go around a whole row of Page View labels.
  const margin = 500;
  const left = Math.floor((Math.min(a.x, b.x) - margin) / step) * step;
  const top = Math.floor((Math.min(a.y, b.y) - margin) / step) * step;
  const cols = Math.ceil((Math.max(a.x + a.width, b.x + b.width) + margin - left) / step);
  const rows = Math.ceil((Math.max(a.y + a.height, b.y + b.height) + margin - top) / step);
  const size = rows * cols;
  // Bound scratch space on very large maps. The original route is the fallback.
  if (size > 500000) return null;
  const x = (i) => left + (i % cols) * step;
  const y = (i) => top + Math.floor(i / cols) * step;
  const blocked = new Uint8Array(size);
  const crowded = new Uint8Array(size);
  function mark(box, padX, padY, grid, value) {
    const start = Math.max(0, Math.ceil((box.x - left - padX) / step));
    const end = Math.min(cols - 1, Math.floor((box.x + box.width - left + padX) / step));
    if (start > end) return;
    const last = Math.min(rows - 1, Math.floor((box.y + box.height - top + padY) / step));
    for (let row = Math.max(0, Math.ceil((box.y - top - padY) / step)); row <= last; row++)
      for (let i = row * cols + start; i <= row * cols + end; i++) grid[i] |= value;
  }
  for (const box of blocks) {
    if (!box.labelsOnly) mark(box, clearance, clearance, blocked, obstacle);
    if (width) mark(box, width / 2 + 9, 18, crowded, 1);
  }
  for (const lane of lanes) {
    mark(lane, 7, 7, blocked, lane.width ? horizontal : vertical);
    if (width) mark(lane, width / 2 + 9, 18, crowded, 1);
  }

  // Start and finish just outside the box, with a straight run for the arrow.
  function ports(box) {
    const result = new Map();
    const cx = box.x + box.width / 2,
      cy = box.y + box.height / 2;
    for (const sign of [-1, 1]) {
      // First grid line strictly outside the clearance around the box.
      const outside = (value) => (sign === 1 ? Math.floor(value) + 1 : Math.ceil(value) - 1);
      const side = cx + (sign * box.width) / 2,
        edge = cy + (sign * box.height) / 2;
      const col = outside((side - left + sign * clearance) / step);
      const row = outside((edge - top + sign * clearance) / step);
      for (let j = Math.ceil((box.y + 6 - top) / step); j * step + top <= box.y + box.height - 6; j++) {
        const i = j * cols + col;
        result.set(i, { x: side, y: y(i), axis: horizontal, cost: Math.round(Math.abs(y(i) - cy) / 4) });
      }
      for (let j = Math.ceil((box.x + 6 - left) / step); j * step + left <= box.x + box.width - 6; j++) {
        const i = row * cols + j;
        result.set(i, { x: x(i), y: edge, axis: vertical, cost: Math.round(Math.abs(x(i) - cx) / 4) });
      }
    }
    // A short shared lane is sometimes cheaper than going around a label.
    // Price the arrowhead separately, including tips on Page View paths.
    for (const port of result.values()) {
      if (tips.some((tip) => Math.abs(tip.x - port.x) < 8 && Math.abs(tip.y - port.y) < 8)) port.cost += 5000;
    }
    return result;
  }
  const starts = ports(a),
    goals = ports(b);
  // A* with integer costs. Track arrival direction for turns, and whether
  // the path has passed a clear space wide enough for its label.
  // Two planes per direction, one before finding room and one after.
  const bend = 34,
    crossing = 14,
    shared = 500,
    missingLabel = 600;
  const costs = new Int32Array(4 * size);
  const previous = new Int32Array(4 * size);
  const queue = [];
  let priority = Infinity,
    best = Infinity,
    finish = -1;
  function add(i, axis, cost, parent) {
    const cell = blocked[i];
    if (cell & obstacle) return;
    cost += cell & axis ? shared : cell ? crossing : 0;
    const room = !width || parent >= 2 * size || !crowded[i];
    const key = i + (axis - 1) * size + (room ? 2 * size : 0);
    if (costs[key] && costs[key] <= cost) return;
    const dx = Math.max(b.x - x(i), x(i) - b.x - b.width, 0);
    const dy = Math.max(b.y - y(i), y(i) - b.y - b.height, 0);
    // Weight distance to the destination to limit exploration on long paths.
    const rank = cost + Math.floor(1.35 * (dx + dy));
    if (rank >= best) return;
    costs[key] = cost;
    previous[key] = parent;
    (queue[rank] ??= []).push(key);
    priority = Math.min(priority, rank);
  }
  const steps = [-1, 1, -cols, cols];
  for (const [i, p] of starts) add(i, p.axis, step + p.cost, -1);
  while (priority < queue.length && priority < best) {
    const key = queue[priority]?.pop();
    if (key === undefined) {
      priority++;
      continue;
    }
    const i = key % size,
      axis = (Math.floor(key / size) % 2) + 1;
    const goal = goals.get(i);
    if (goal) {
      const score =
        costs[key] +
        step +
        goal.cost +
        (blocked[i] & goal.axis ? shared : 0) +
        (goal.axis === axis ? 0 : bend) +
        (key < 2 * size ? missingLabel : 0);
      if (score < best) {
        best = score;
        finish = key;
      }
    }
    for (const delta of steps) {
      const j = i + delta;
      if (
        j < 0 ||
        j >= size ||
        !(j % cols) ||
        j % cols === cols - 1 ||
        (previous[key] >= 0 && j === previous[key] % size)
      )
        continue;
      const direction = Math.abs(delta) === 1 ? horizontal : vertical;
      add(j, direction, costs[key] + step + (axis === direction ? 0 : blocked[i] ? 300 : bend), key);
    }
  }
  if (finish < 0) return null;
  const cells = [];
  for (let k = finish; k >= 0; k = previous[k]) cells.push(k % size);
  cells.reverse();
  // Prefer a straight stretch near the Selection, even on a path that
  // continues beyond the viewport. Centre labels on short paths.
  const middle = (cells.length - 1) / 2;
  const preferred = middle + bias * Math.max(0, middle - 16);
  const first = starts.get(cells[0]);
  const points = [{ x: first.x, y: first.y }];
  const last = goals.get(cells.at(-1));
  let labelAt = null,
    min = Infinity;
  for (const [index, i] of cells.entries()) {
    const p = points.at(-1);
    const next = cells[index + 1];
    const q = next === undefined ? last : { x: x(next), y: y(next) };
    const turn = p.x !== q.x && p.y !== q.y;
    if (turn) points.push({ x: x(i), y: y(i) });
    if (!width) continue;
    const score = crowded[i] * 10000 + (turn ? 200 : 0) + (p.x === x(i) ? 15 : 0) + Math.abs(index - preferred);
    if (score < min) {
      labelAt = { x: x(i) - width / 2, y: y(i) - 9, width, height: 18 };
      min = score;
    }
  }
  points.push({ x: last.x, y: last.y });
  return { points, labelAt };
}
