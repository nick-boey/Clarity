// All coordinates are in the same map units as the SVG viewBox. The canvas
// samples a rectangle of that world, including some room around the viewport.
const terrainVertex = `#version 300 es
uniform vec4 bounds;
uniform vec2 grid;
out vec2 sampleAt;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  sampleAt = (bounds.xy + corner * bounds.zw + grid.x) / grid.y + .5;
  gl_Position = vec4(corner * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

const terrainFragment = `#version 300 es
precision highp float;
uniform highp sampler2D heights, bands;
uniform int first;
uniform vec3 ghost;
in vec2 sampleAt;
out vec4 pixel;
void main() {
  vec2 field = texture(heights, sampleAt / vec2(textureSize(heights, 0))).rg;
  float z = field.r;
  float slope = max(.0001, length(vec2(dFdx(z), dFdy(z))));
  float zoom = 1. / max(.0001, fwidth(sampleAt.x));
  int i = clamp(int(round(z)) - first, 0, textureSize(bands, 0).x - 1);
  vec4 low = texelFetch(bands, ivec2(i,0), 0);
  vec4 high = texelFetch(bands, ivec2(i,1), 0);
  vec4 stroke = texelFetch(bands, ivec2(i,2), 0);
  float d = (z - low.a) / slope;
  vec4 fill = mix(high, low, smoothstep(-.5, .5, d));
  fill.rgb = mix(fill.rgb, ghost, field.g * (1. - smoothstep(-.5, .5, z / slope)));
  float radius = high.a * zoom * .5;
  float ink = clamp(radius + .5 - abs(d), 0., min(1., 2. * radius));
  pixel = vec4(mix(fill.rgb, stroke.rgb, ink * stroke.a), 1.);
}`;

// One instance per straight segment. A disc is a zero length segment.
// Arrowheads taper from their base to the tip in the same coordinate system.
const lineVertex = `#version 300 es
layout(location=0) in vec4 ends;
layout(location=1) in vec4 colour;
layout(location=2) in vec4 pen;
uniform vec4 bounds;
uniform float unit, pixelSize, visibility;
out vec4 ink;
out vec2 local;
flat out vec4 shape;
flat out float offset;
void main() {
  vec2 delta = ends.zw - ends.xy;
  float len = length(delta);
  vec2 axis = len > 0. ? delta / len : vec2(1., 0.);
  float radius = pen.x < 0. ? pen.x : pen.x * unit;
  float pad = abs(radius) + pixelSize;
  int k = gl_VertexID;
  local = vec2(k == 1 || k == 2 || k == 4 ? len + pad : -pad,
               k == 2 || k == 4 || k == 5 ? pad : -pad);
  vec2 p = ends.xy + mat2(axis, vec2(-axis.y, axis.x)) * local;
  gl_Position = vec4((p - bounds.xy) / bounds.zw * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  shape = vec4(len, radius, pen.zw);
  offset = pen.y;
  ink = colour;
  ink.a *= visibility;
}`;

const lineFragment = `#version 300 es
precision highp float;
in vec4 ink;
in vec2 local;
flat in vec4 shape;
flat in float offset;
uniform float pixelSize;
out vec4 pixel;
void main() {
  float x = clamp(local.x, 0., shape.x);
  if (shape.z > 0. && mod(offset + x, shape.z + shape.w) > shape.z) discard;
  float d = length(vec2(local.x - x, local.y)) - shape.y;
  if (shape.y < 0.)
    d = max(offset * (1. + abs(local.y) / shape.y) - local.x, abs(local.y) + shape.y * (1. - local.x / shape.x));
  pixel = vec4(ink.rgb, ink.a * clamp(.5 - d / pixelSize, 0., 1.));
}`;

function program(gl, vertex, fragment) {
  const handle = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(handle));
  const locations = new Map();
  return (bounds) => {
    gl.useProgram(handle);
    function uniform(name) {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(handle, name));
      return locations.get(name);
    }
    gl.uniform4fv(uniform("bounds"), bounds);
    return uniform;
  };
}

// Resolve light-dark(), colour mixes and theme variables through the browser.
// A one-pixel canvas converts each distinct CSS colour just once.
function palette() {
  const brush = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const colours = new Map();
  return (css) => {
    if (!colours.has(css)) {
      brush.clearRect(0, 0, 1, 1);
      brush.fillStyle = css;
      brush.fillRect(0, 0, 1, 1);
      colours.set(
        css,
        Array.from(brush.getImageData(0, 0, 1, 1).data, (v) => v / 255),
      );
    }
    return colours.get(css);
  };
}

// Flatten only roundedPath's short quadratic corners, once per scene.
function segments(d) {
  const parts = d.match(/[MLQ]|[-+.\deE]+,[-+.\deE]+/g) ?? [];
  const points = [];
  const point = () => parts[i++].split(",").map(Number);
  let i = 0;
  while (i < parts.length) {
    const op = parts[i++];
    const b = point();
    if (op !== "Q") points.push(b);
    else {
      const a = points.at(-1),
        c = point();
      for (let j = 1; j <= 4; j++) {
        const t = j / 4,
          u = 1 - t;
        points.push(a.map((v, k) => u * u * v + 2 * t * u * b[k] + t * t * c[k]));
      }
    }
  }
  return points;
}

function connections(shell, rgba, paths) {
  const unit = parseFloat(shell.querySelector(".model-drawing").style.getPropertyValue("--path-unit")) || 1;
  const vertices = [];
  const selectedOnly = shell.closest(".explore-map").classList.contains("edges-selected");
  const shapes = selectedOnly ? ".edges .edge:is(.direct,.area-route)" : ".edges";
  for (const el of shell.querySelectorAll(shapes + " :is(path:not(.edge-reach,.edge-way,.edge-flow),polygon,circle)")) {
    const style = getComputedStyle(el);
    if (style.visibility === "hidden") continue;
    const group = el.closest(".edge,.highway");
    const layer = group ? getComputedStyle(group) : style;
    const opacity = Number(style.opacity) * (group ? Number(layer.opacity) : 1);
    // The canvas sits outside the SVG filter applied to highlighted paths.
    const brightness = layer.filter === "none" ? 1 : 1.12;
    function add(a, b, colour, radius, offset = 0, dash = 0, gap = 0) {
      const [r, g, blue, alpha] = rgba(colour);
      vertices.push(
        ...a,
        ...b,
        r * brightness,
        g * brightness,
        blue * brightness,
        alpha * opacity,
        radius,
        offset,
        dash,
        gap,
      );
    }
    const half = parseFloat(style.strokeWidth) / (2 * unit);
    if (el instanceof SVGPolygonElement) {
      const [tip, a, notch, b] = el.points;
      const base = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      add(
        base,
        [tip.x, tip.y],
        style.fill,
        -Math.hypot(a.x - b.x, a.y - b.y) / 2,
        Math.hypot(notch.x - base[0], notch.y - base[1]),
      );
    } else if (el instanceof SVGCircleElement) {
      const p = [el.cx.baseVal.value, el.cy.baseVal.value];
      const radius = parseFloat(style.r) / unit;
      add(p, p, style.stroke, radius + half);
      add(p, p, style.fill, radius - half);
    } else {
      const d = el.getAttribute("d");
      if (!paths.has(d)) paths.set(d, segments(d));
      const points = paths.get(d);
      const [dash, gap] = style.strokeDasharray === "none" ? [] : style.strokeDasharray.split(",").map(parseFloat);
      let offset = 0;
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1],
          b = points[j];
        add(a, b, style.stroke, half, offset, dash, gap);
        offset += Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    }
  }
  return new Float32Array(vertices);
}

export function webglMap(gl, shell) {
  const { canvas } = gl;
  const terrain = program(gl, terrainVertex, terrainFragment);
  const lines = program(gl, lineVertex, lineFragment);
  const rgba = palette();
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const paths = new Map();
  let graph, scheme;
  let instances = 0,
    uploaded,
    mask;
  function landscape(grid, uniform) {
    const { cols, rows, step, margin, field, plots, levels } = grid;
    const ghosts = plots.filter((p) => p.plateau.classList.contains("ghost"));
    const key = JSON.stringify(ghosts.map((p) => p.id));
    const colours = getComputedStyle(shell).colorScheme;
    const background = getComputedStyle(shell.closest(".explore")).backgroundColor;
    const theme = colours + background;
    if (uploaded !== grid || mask !== key) {
      if (Math.max(cols, rows) > limit) throw Error("Map exceeds WebGL texture size");
      // The second channel marks hidden plots. The mask extends beyond
      // the rim, with the shader clipping it at the zero contour.
      const data = new Float32Array(field.length * 2);
      for (let i = 0; i < field.length; i++) data[2 * i] = field[i];
      for (const { x, y, width, height } of ghosts) {
        for (let j = Math.floor((y + margin - 60) / step); j * step <= y + margin + height + 60; j++)
          for (let i = Math.floor((x + margin - 60) / step); i * step <= x + margin + width + 60; i++)
            data[2 * (j * cols + i) + 1] = 1;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, cols, rows, 0, gl.RG, gl.FLOAT, data);
      uploaded = grid;
      mask = key;
    } else if (scheme === theme) return;
    scheme = theme;
    const fills = [...rgba(background)];
    const strokes = [],
      widths = [];
    const plateau = (plots.find((p) => !ghosts.includes(p)) ?? plots[0]).plateau;
    for (const path of shell.querySelectorAll(".map-terrain path:not(.contour)")) {
      if (path.classList.contains("plateau-edge") && path !== plateau) continue;
      const style = getComputedStyle(path);
      const [r, g, b, a] = rgba(style.fill);
      const previous = fills.slice(-4);
      fills.push(...[r, g, b].map((v, i) => v * a + previous[i] * (1 - a)), 1);
      const line = path === plateau ? style : getComputedStyle(path.nextElementSibling);
      strokes.push(...rgba(line.stroke));
      widths.push(parseFloat(line.strokeWidth) / step);
    }
    gl.uniform3fv(uniform("ghost"), rgba(getComputedStyle(ghosts[0]?.plateau ?? plateau).fill).slice(0, 3));
    gl.uniform2f(uniform("grid"), margin, step);
    // Index the closest contour by integer height. Keep the unrounded
    // height for subpixel antialiasing. Three rows hold the colours on
    // either side, the level and width, and the line colour.
    const first = levels.at(-1);
    const size = levels[0] - first + 1;
    const bands = new Float32Array(size * 12);
    let index = levels.length - 1;
    for (let i = 0; i < size; i++) {
      if (index && 2 * (i + first) > levels[index] + levels[index - 1]) index--;
      const start = index * 4;
      bands.set(fills.slice(start, start + 3), 4 * i);
      bands[4 * i + 3] = levels[index];
      bands.set(fills.slice(start + 4, start + 7), 4 * (i + size));
      bands[4 * (i + size) + 3] = widths[index];
      bands.set(strokes.slice(start, start + 4), 4 * (i + size * 2));
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, size, 3, 0, gl.RGBA, gl.FLOAT, bands);
    gl.uniform1i(uniform("bands"), 1);
    gl.uniform1i(uniform("first"), first);
    if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL terrain upload failed");
  }
  return function draw(bounds, unit, grid, dirty, routes) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    const uniform = terrain(bounds);
    if (dirty) landscape(grid, uniform);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!routes) return;
    gl.enable(gl.BLEND);
    gl.bindVertexArray(vao);
    const pen = lines(bounds);
    if (dirty) {
      const current = shell.querySelector(".edges");
      if (current !== graph) {
        paths.clear();
        graph = current;
      }
      const data = connections(shell, rgba, paths);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      instances = data.length / 12;
    }
    gl.uniform1f(pen("visibility"), Number(getComputedStyle(graph).opacity));
    gl.uniform1f(pen("unit"), unit);
    gl.uniform1f(pen("pixelSize"), bounds[2] / canvas.width);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, instances);
  };
}
