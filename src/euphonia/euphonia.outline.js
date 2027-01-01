// A wide line filled as the outline its stroke covers. Firefox strokes a
// line wider than a device pixel through its general stroker, about sixteen
// times a hairline's cost; a fill of the same outline takes the fast path.
// The outline is the canvas's own stroke: offset half the width either
// side, mitred at each turn up to the default miter limit (10) and
// bevelled past it, cut square at the ends.

// Runs of points (polylines) in flat arrays that grow when they must and
// are otherwise reused, frame after frame.
// Each point may carry how near the reader it is (`near`, 0 to 1), for a line
// whose width goes by it.
export const newRuns = () => ({ xy: new Float64Array(2048), near: new Float64Array(1024), n: 0, starts: new Int32Array(64), count: 0 });
const grow = a => { const b = new a.constructor(a.length * 2); b.set(a); return b; };
export function addPoint(r, x, y, start, near = 0) {
  if (start) { if (r.count === r.starts.length) r.starts = grow(r.starts); r.starts[r.count++] = r.n; }
  else if (r.xy[2 * r.n - 2] === x && r.xy[2 * r.n - 1] === y) return;   // no direction to offset along
  if (2 * r.n + 2 > r.xy.length) { r.xy = grow(r.xy); r.near = grow(r.near); }
  r.xy[2 * r.n] = x; r.xy[2 * r.n + 1] = y; r.near[r.n++] = near;
}
// What of the runs is at least `least` near, into `out`, cut where a line
// passes it.
export function nearRuns(r, least, out) {
  out.n = out.count = 0;
  for (let k = 0; k < r.count; k++) {
    const a = r.starts[k], b = k + 1 < r.count ? r.starts[k + 1] : r.n;
    for (let v = a; v < b; v++) {
      const here = r.near[v] >= least, was = v > a && r.near[v - 1] >= least;
      if (v > a && here !== was) {
        const s = (least - r.near[v - 1]) / (r.near[v] - r.near[v - 1]), at = i => r.xy[2 * v - 2 + i] + (r.xy[2 * v + i] - r.xy[2 * v - 2 + i]) * s;
        addPoint(out, at(0), at(1), here, least);
      }
      if (here) addPoint(out, r.xy[2 * v], r.xy[2 * v + 1], v === a, r.near[v]);
    }
  }
}

// The runs as one path, stroked: a hairline, the fast path already.
export function strokeRuns(c, r) {
  c.beginPath();
  for (let k = 0; k < r.count; k++) {
    const a = r.starts[k], b = k + 1 < r.count ? r.starts[k + 1] : r.n;
    c.moveTo(r.xy[2 * a], r.xy[2 * a + 1]);
    for (let v = a + 1; v < b; v++) c.lineTo(r.xy[2 * v], r.xy[2 * v + 1]);
  }
  c.stroke();
}

// Every run's outline at the canvas's lineWidth, or the share of it
// `wide(near)` gives at each point, in its strokeStyle, as one
// fill: where runs overlap they paint once, as a stroke does. Each
// segment's unit normal is found once, into a buffer kept between frames.
let normals = new Float64Array(4096);
const whole = () => 1;
export function fillOutline(c, r, wide = whole) {
  const fill = c.fillStyle;
  c.fillStyle = c.strokeStyle; traceOutline(c, r, c.lineWidth / 2, wide);
  c.fill(); c.fillStyle = fill;
}
// That outline as the canvas's path, `hw` half its width, for its caller to fill.
export function traceOutline(c, r, hw, wide = whole) {
  const xy = r.xy;
  if (normals.length < 2 * r.n) normals = new Float64Array(2 * r.n);
  c.beginPath();
  for (let k = 0; k < r.count; k++) {
    const a = r.starts[k], b = k + 1 < r.count ? r.starts[k + 1] : r.n;
    if (b - a < 2) continue;
    for (let v = a; v < b - 1; v++) {
      const dx = xy[2 * v + 2] - xy[2 * v], dy = xy[2 * v + 3] - xy[2 * v + 1], d = Math.sqrt(dx * dx + dy * dy);
      normals[2 * v] = -dy / d; normals[2 * v + 1] = dx / d;
    }
    side(c, r, a, b, hw, wide); side(c, r, a, b, -hw, wide);
    c.closePath();
  }
}

// One side of a run's outline, walked forward for half > 0 and back for
// half < 0: at each vertex the turn's mitre, or a segment's normal at an end,
// and past the miter limit a bevel's two points.
function side(c, { xy, near }, a, b, half, wide) {
  const forward = half > 0;
  for (let step = 0, n = b - a; step < n; step++) {
    const v = forward ? a + step : b - 1 - step, x = xy[2 * v], y = xy[2 * v + 1], hw = half * wide(near[v]);
    const i = 2 * (v > a ? v - 1 : v), o = 2 * (v < b - 1 ? v : v - 1);
    const ix = normals[i], iy = normals[i + 1], ox = normals[o], oy = normals[o + 1];
    const mx = ix + ox, my = iy + oy, m2 = mx * mx + my * my;   // |m| is twice the cos of half the turn
    if (m2 >= 0.04) {   // cos ≥ 0.1: within the miter limit of 10
      const k = 2 * hw / m2;
      if (forward && step === 0) c.moveTo(x + mx * k, y + my * k); else c.lineTo(x + mx * k, y + my * k);
    } else if (forward) {
      if (step === 0) c.moveTo(x + ix * hw, y + iy * hw); else c.lineTo(x + ix * hw, y + iy * hw);
      c.lineTo(x + ox * hw, y + oy * hw);
    } else { c.lineTo(x + ox * hw, y + oy * hw); c.lineTo(x + ix * hw, y + iy * hw); }
  }
}
