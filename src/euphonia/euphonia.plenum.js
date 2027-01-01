// The Plenum as a Revelator sees it (The Player's Book, The Plenum): the shape the
// Wheel is a flattening of, drawn behind the globe when a Revelator is in
// view. It is the surface z1^N + z2^N = 1 in two complex dimensions, made as
// Hanson made his picture of the extra dimensions ("A construction for
// computer visualization of certain complex curves", Notices AMS 41, 1994):
// N x N patches, one for each pair of N-th roots of unity. z1's phase is the
// height and z2's the bearing, so the nine patches whose phases are -1, 0 or
// +1 are the Setting's table, and each realm stands where its shadow on
// (Im z2, Im z1) falls at its Wheel bearing: the Wheel is the Plenum's exact
// shadow. The Middle World is the real curve of the patch with neither
// height nor bearing, which the Wheel sees as its centre. N is the number of
// the Revelator's roads, one for each pathway: the structures behind the Wheel.
//
// Pure, so the map gate can hold it and the build can search the roads
// (scripts/euphonia-plenum.mjs).
import { MERIDIAN } from './euphonia.mount.js';

const RAD = Math.PI / 180;
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cpow = (a, p) => {
  const r = Math.hypot(a[0], a[1]);
  if (r === 0) return [0, 0];
  const t = Math.atan2(a[1], a[0]);
  return [r ** p * Math.cos(p * t), r ** p * Math.sin(p * t)];
};
const ccos = ([x, y]) => [Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y)];
const csin = ([x, y]) => [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)];
const sign = v => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v));
// A point of C^2 as four reals: Re z1, Im z1, Re z2, Im z2.
export const flat = ([z1, z2]) => [z1[0], z1[1], z2[0], z2[1]];

// The surface of degree n: its points, its realms' places, the Middle World,
// and paths on it.
export function surface(n) {
  const root = k => [Math.cos(2 * Math.PI * k / n), Math.sin(2 * Math.PI * k / n)];
  const roots = Array.from({ length: n }, (_, k) => root(k));
  const point = (k1, k2, a, b) => { const z = [a, b]; return [cmul(root(k1), cpow(ccos(z), 2 / n)), cmul(root(k2), cpow(csin(z), 2 / n))]; };
  // On its patch's real core, at the a whose shadow falls at bearing `at`:
  // there tan(a)^(2/n) = |cos at| / |sin at|.
  const realm = at => {
    const c = Math.cos(at * RAD), s = Math.sin(at * RAD);
    return point(sign(s), sign(c), Math.atan2(Math.abs(c) ** (n / 2), Math.abs(s) ** (n / 2)), 0);
  };
  const middle = a => point(0, 0, a, 0);
  // A path from p to q: z1 carried along a quadratic curve through c, z2
  // continued with it, each step the n-th root of 1 - z1^n nearest the last
  // (or the same with z1 and z2 swapped). It arrives at q only if it went the
  // right way round the branch points; `miss` says how far it fell short.
  // With `fine`, a step that carries the point further than that is halved
  // and taken again: at a branch point (a realm at a cardinal bearing, where
  // z1 or z2 is 0) the root moves as the n-th root of the distance left, and
  // even steps there cross the bend as one long chord.
  const lift = (p, q, c, swap, fine = 0) => {
    const [u0, v0] = swap ? [p[1], p[0]] : p, [u1, v1] = swap ? [q[1], q[0]] : q;
    const pts = [];
    let v = v0, len = 0, prev = null;
    const take = (s, depth) => {
      const u = [0, 1].map(j => (1 - s) ** 2 * u0[j] + 2 * s * (1 - s) * c[j] + s * s * u1[j]);
      // The n roots lie evenly round a circle, so the nearest the last point is
      // the one nearest its bearing.
      const un = cpow(u, n), w = cpow([1 - un[0], -un[1]], 1 / n);
      const best = cmul(roots[(Math.round((Math.atan2(v[1], v[0]) - Math.atan2(w[1], w[0])) * n / (2 * Math.PI)) + n) % n], w);
      const f = flat(swap ? [best, u] : [u, best]), step = prev ? Math.hypot(f[0] - prev[0], f[1] - prev[1], f[2] - prev[2], f[3] - prev[3]) : 0;
      if (fine && step > fine && depth < FINE_DEPTH) { const mid = s - 0.5 ** (depth + 1) / LIFT_STEPS; take(mid, depth + 1); take(s, depth + 1); return; }
      v = best; len += step; prev = f; pts.push(f);
    };
    // `even` keeps which of the points are the even steps.
    const even = [];
    for (let i = 0; i <= LIFT_STEPS; i++) { take(i / LIFT_STEPS, 0); even.push(pts.length - 1); }
    return { pts, even, len, miss: Math.hypot(v[0] - v1[0], v[1] - v1[1]) };
  };
  // The curves that arrive as they are drawn, shortest first, of those whose
  // control points lie on a grid about the midpoint; the grid widens only
  // where the near one finds none. The even steps judge first, being cheap,
  // but near a branch point one of them can cross the bend as a chord and land
  // on the right sheet by luck, where the drawn path goes round the other
  // side: at degree 6 a leg of the Tree arrived by even steps and fell 1.0
  // short as drawn (0.2.4).
  function* arrivals(p, q) {
    for (const reach of SEARCH_REACH) {
      const arrive = [];
      for (const swap of [false, true]) {
        const [u0, u1] = swap ? [p[1], q[1]] : [p[0], q[0]], mid = [(u0[0] + u1[0]) / 2, (u0[1] + u1[1]) / 2];
        for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
          const c = [mid[0] + i * SEARCH_STEP, mid[1] + j * SEARCH_STEP], { miss, len } = lift(p, q, c, swap);
          if (miss < ARRIVES) arrive.push({ len, c, swap });
        }
      }
      let any = false;
      for (const r of arrive.sort((x, y) => x.len - y.len)) if (lift(p, q, r.c, r.swap, ROAD_STEP).miss < ARRIVES) { any = true; yield r; }
      if (any) return;
    }
  }
  const search = (p, q) => arrivals(p, q).next().value ?? null;
  return { n, point, realm, middle, lift, arrivals, search };
}
// Steps along a path, the grid of control points (its step and how far out,
// first near, then wide), and how near its end a path must come to arrive.
const LIFT_STEPS = 120, SEARCH_STEP = 0.25, SEARCH_REACH = [5, 12], ARRIVES = 1e-3;
// The drawn paths' longest step, in the surface's units: a hundredth of the
// Plenum's reach (1.18 at degree 5), a few device pixels where the reach
// meets the realms' ring; and how many halvings may reach it (each takes a
// step at a branch point down by 2^(1/n), so it needs some 30 at degree 5).
export const ROAD_STEP = 0.01;
const FINE_DEPTH = 48;
// The Middle World's midpoint, where the world stands.
export const MIDDLE = Math.PI / 4;

// The page's half: the geometry rebuilt from what the build found, every path
// lifted again on the curve it was found on.
export function plenumGeometry(wheel, found) {
  const S = surface(found.degree);
  const realms = wheel.realms.filter(r => r.at !== 'centre').map(r => ({ name: r.name, at: r.at, point: S.realm(r.at), p: rel(S)(flat(S.realm(r.at))) }));
  const patches = [];
  for (let k1 = 0; k1 < found.degree; k1++) for (let k2 = 0; k2 < found.degree; k2++) {
    const out = new Float32Array((MESH + 1) ** 2 * 4);
    for (let i = 0; i <= MESH; i++) for (let j = 0; j <= MESH; j++) out.set(rel(S)(flat(S.point(k1, k2, (Math.PI / 2) * i / MESH, -MESH_B + 2 * MESH_B * j / MESH))), (i * (MESH + 1) + j) * 4);
    patches.push(out);
  }
  const axis = pack(S, along(S, 0, Math.PI / 2, AXIS_DRAWN));
  // The axis ends at branch points, z2 = 0 and then z1 = 0, where the real
  // cores of the patches beside it in the table begin: (0, ±1) at one end,
  // (±1, 0) at the other.
  const n = found.degree, core = (k1, k2) => pack(S, Array.from({ length: AXIS_STEPS + 1 }, (_, i) => flat(S.point(k1, k2, (Math.PI / 2) * i / AXIS_STEPS, 0))));
  const cores = [[0, 1], [0, n - 1], [1, 0], [n - 1, 0]].map(([k1, k2]) => core(k1, k2));
  const lift = roadLifter(wheel, found);
  return { degree: found.degree, realms, patches, mesh: MESH, axis, cores, roads: found.roads.map(lift) };
}
// Points of the surface as the page holds them, from the Middle World's
// midpoint, packed in fours; and the Middle World from one point of it to
// another.
const rel = S => { const M0 = flat(S.middle(MIDDLE)); return f => f.map((x, i) => x - M0[i]); };
export const pack = (S, list) => { const from = rel(S), out = new Float32Array(list.length * 4); list.forEach((f, i) => out.set(from(f), i * 4)); return out; };
const along = (S, from, to, steps = AXIS_STEPS) => Array.from({ length: steps + 1 }, (_, i) => flat(S.middle(from + (to - from) * i / steps)));
// Lifts a road the build found: its course, and its way in from the world, by
// a leg of the course or by a spur from its own point of the Middle World.
export function roadLifter(wheel, found) {
  const S = surface(found.degree), at = new Map(wheel.realms.map(r => [r.name, r.at]));
  return road => {
    const place = name => (name === found.middleWorld ? S.middle(road.crosses) : S.realm(at.get(name)));
    const legs = road.legs.map((leg, i) => S.lift(place(road.names[i]), place(road.names[i + 1]), leg.c, leg.swap, ROAD_STEP));
    const pts = legs.flatMap((leg, i) => (i ? leg.pts.slice(1) : leg.pts));
    // The even steps of the whole road, legs after the first sharing their
    // first point with the last's end.
    const even = [], spans = [];
    legs.reduce((start, leg, i) => {
      const from = even.length;
      even.push(...(i ? leg.even.slice(1) : leg.even).map(k => start + k - (i ? 1 : 0)));
      spans.push([i ? from - 1 : from, even.length - 1]);
      return start + leg.pts.length - (i ? 1 : 0);
    }, 0);
    const { spur, leg, reversed } = road.inward;
    let inward;
    if (spur) inward = S.lift(S.middle(spur.from), S.realm(at.get(road.inner)), spur.c, spur.swap, ROAD_STEP).pts;
    else inward = [...along(S, MIDDLE, road.crosses), ...(reversed ? legs[leg].pts.toReversed() : legs[leg].pts).slice(1)];
    // Where each place on its course stands among its points.
    const places = legs.reduce((at, leg) => [...at, at.at(-1) + leg.pts.length - 1], [0]);
    return { ...road, places, pts: pack(S, pts), paces: pacesOf(pts), inward: pack(S, inward), inwardPaces: pacesOf(inward), spur: Boolean(spur), misses: legs.map(l => l.miss), middle: middleOf(even, spans) };
  };
}
// How far along a path each of its points is.
const pacesOf = pts => { let far = 0; return Float32Array.from(pts, (f, i) => (far += i ? Math.hypot(...f.map((v, k) => v - pts[i - 1][k])) : 0)); };
// Where a road's name stands: the middle of its longest leg, between two of
// the realms it joins, whose own names stand by them (the middle of the whole
// course can fall on a realm it passes through), as an offset into its packed
// points. A path's points lie closer where it bends round a branch point, so
// their count isn't a measure of how far along it a point is; its even steps,
// which `spans` gives each leg's first and last of, are.
const middleOf = (even, spans) => {
  const [from, to] = spans.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  return 4 * even[Math.round((from + to) / 2)];
};
// The mesh drawn of each patch, and how far its imaginary part runs: the
// surface runs out to infinity, so the drawing is fitted to what is named and
// the mesh runs on past the window. Steps down the axis.
// The axis is drawn in finer steps, to curve where it crosses the limb.
const MESH = 16, MESH_B = 1, AXIS_STEPS = 32, AXIS_DRAWN = 4 * AXIS_STEPS;

// In the Plenum the world steps back, as the glass draws back from it, to
// this share of the size it has on the Wheel, so the Plenum has room about
// it (Scott, from the mockup, 28 November).
export const PLENUM_GLOBE = 0.42;
// The flattening into the Wheel runs in three stages, each of FLAT_STAGE_S
// seconds: the turn into the Wheel's projection, the realms filing out to
// its ring, and the Wheel's drawing coming up as the Plenum's goes. `flat`
// runs 0 to 3 through them.
export const FLAT_STAGES = 3, FLAT_STAGE_S = 0.7;
// The surface runs through the world, which the geometry makes a point; on
// the page it is a ball this share of the reach across the mount's disc, so
// the near side of the Plenum passes before it and the far side behind.
// The geometry gives the world no size, so this is chosen, by Scott (29
// November) from the three drawn for him, 0 (the world a point, as before),
// 0.2 and 0.35, for the Middle World and near surface crossing the face
// while the realms and rings keep nearly their places. At any size, realms
// pass before and behind it too when the Plenum is seen nearly edge on.
export const WORLD = 0.2;

// ---- Projections ----
// At rest the Plenum is a body in three of its four directions, the hidden
// plane (Im z1, Im z2) and UP, the real direction along the Middle World,
// which runs through the world: a body turning about the Middle World. `turn`
// is that spin, a rotation in 4-D that leaves the real Middle World where it
// is; `eye` is how far above the plane it spins in the reader looks from,
// PLENUM_EYE the real and the hidden in equal measure. Its fourth direction,
// DEPTH, is seen as colour. At turn 0 Good is up and Chaos to the
// right, as on the Wheel, which is the Plenum seen from straight above,
// unturned. In motion `body` is those four directions as they're turned
// through one another (euphonia.plenum.motion.js). Each projection is four
// rows: page x, page y, DEPTH, and the seen direction toward the reader,
// which says what lies before the world; and its lens, how much nearer is
// larger for each unit in the third dimension and the fourth, none at rest.
const S2 = Math.SQRT1_2, PLENUM_EYE = Math.PI / 4;
export const HIDDEN_ACROSS = [0, 0, 0, 1], HIDDEN_UP = [0, 1, 0, 0], DEPTH = [S2, 0, S2, 0], UP = [-S2, 0, S2, 0];
const AT_REST = [HIDDEN_ACROSS, HIDDEN_UP, UP, DEPTH], FLAT_LENS = [0, 0];
export function plenumRows(turn, eye = PLENUM_EYE, [across, along, up, depth] = AT_REST, lens = FLAT_LENS) {
  const c = Math.cos(turn), s = Math.sin(turn), x = across.map((v, i) => c * v - s * along[i]), y = across.map((v, i) => s * v + c * along[i]);
  return [x, y.map((v, i) => Math.sin(eye) * v + Math.cos(eye) * up[i]), depth, y.map((v, i) => Math.sin(eye) * up[i] - Math.cos(eye) * v), lens];
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
// Point i of packed points `p` as the reader sees it: across, up the page and
// toward them, each larger the nearer it is, and its depth in 4-D, into `out`.
// LENS_LEAST keeps what comes up to the eye from passing it.
export const LENS_LEAST = 0.25;
export function see(rows, p, i, out, at = 0) {
  const [rx, ry, rz, rw, lens] = rows, a = p[i], b = p[i + 1], c = p[i + 2], d = p[i + 3];
  const depth = rz[0] * a + rz[1] * b + rz[2] * c + rz[3] * d, k = 1 / Math.max(LENS_LEAST, 1 - lens[1] * depth);
  const near = k * (rw[0] * a + rw[1] * b + rw[2] * c + rw[3] * d), f = k / Math.max(LENS_LEAST, 1 - lens[0] * near);
  out[at] = f * (rx[0] * a + rx[1] * b + rx[2] * c + rx[3] * d); out[at + 1] = f * (ry[0] * a + ry[1] * b + ry[2] * c + ry[3] * d);
  out[at + 2] = near; out[at + 3] = depth;
}
// A whole turn, sampled.
export const TURN_SAMPLES = 24;
export const turnAt = i => 2 * Math.PI * i / TURN_SAMPLES;

// How far packed points reach from the world: their distance from it in the
// three directions the Plenum is seen in, which no turn or eye can carry
// farther.
export function reachOfPoints(p) {
  let m = 0;
  for (let i = 0; i < p.length; i += 4) m = Math.max(m, Math.hypot(p[i + 1], p[i + 3], UP[0] * p[i] + UP[2] * p[i + 2]));
  return m;
}
// How far the realms, the Middle World and the roads' courses reach. The
// farthest is set at the Wheel's ring of realms.
export const reachOf = geo => Math.max(...[Float32Array.from(geo.realms.flatMap(r => r.p)), geo.axis, ...geo.roads.map(r => r.pts)].map(reachOfPoints));
// The boundary's layers: a group learned at level L stands L/7 of the way
// from the world's edge to the nearest an Inner Circuit plane comes over a
// turn, the Inner Circuit being where the planes on the Wheel begin: each
// layer's share of that way, and how near (from the world's centre) the
// plane comes. Its depth on a page is share × depthOf(nearest).
export function layersOf(geo, found) {
  const inner = new Set(found.roads.map(r => r.inner));
  let nearest = Infinity;
  for (let i = 0; i < TURN_SAMPLES; i++) {
    const rows = plenumRows(turnAt(i));
    for (const r of geo.realms) if (inner.has(r.name)) nearest = Math.min(nearest, Math.hypot(dot(rows[0], r.p), dot(rows[1], r.p)));
  }
  return { nearest, layers: found.boundary.map(g => ({ ...g, share: g.level / found.innerLevel })) };
}

// ---- With the globe ----
// The Plenum is the space about and through the earth, so it turns and
// zooms as the globe does; the Wheel, the frame the cosmos is read in, stays
// fixed. The globe's turn about its pole turns the Plenum about the Middle
// World, and the eye's latitude raises the Plenum's eye, each by as much as
// the globe has moved from the theme's home view, where the Plenum stands as
// designed: the Middle World stays upright through the world's poles, and
// the realms keep about the world at every turn and eye.
export const withGlobe = ({ lon0, lat0 }, homeLon, homeLat) => ({ spin: -(lon0 - homeLon) * RAD, eye: PLENUM_EYE + (lat0 - homeLat) * RAD });

// ---- On the page ----
// How deep a point lies beside the world of radius `ball`: its distance from
// the world's edge, as a share of the way to `reach`, set at the Wheel's
// ring of realms.
export const depthOf = (r, ball, reach, ring) => ring * (r - ball) / (reach - ball);
// A projected point's place on the page, the world a ball of radius
// frame.ball on the disc of radius k·origin. Beside it, by its depth, laid
// out on the Wheel's elliptical rings, axes k(origin + (rim - origin) t): the
// Plenum measures from the mount's outer edge, the world's edge as the page
// shows it, so the boundary stands clear of the brass; the Wheel, whose world
// has no size, from the globe's limb (origin 1). Over the disc, as the ball
// is seen, at depth 0. The two meet at the world's edge. Writes page x, y and
// depth t into `out`.
//
// The page's scale changes at the limb, all at once: on a wide window to a
// third, up and down, so a line crossing it was bent at a point.
// In motion (`frame.bend`, 0 to 1) the one scale eases into the other over
// LIMB of the ball either side, and the line curves there instead. The limb
// itself stays where it is.
export const LIMB = 0.5;
export const RISING = 2.5;
// How far out a point at radius r lies along one of the page's axes, in
// globe radii: `rim` is the frame's on that axis.
function outAlong(r, rim, { ball = 0, origin, bend = 0 }, reach, ring) {
  const beyond = (rim - origin) * ring / (reach - ball), out = r < ball ? origin * r / ball : origin + beyond * (r - ball);
  const u = (r - ball) / (LIMB * ball);
  if (bend === 0 || ball === 0 || u <= -1 || u >= 1) return out;
  // A cubic either side from that side's scale to the two's mean at the limb,
  // held to RISING
  // of the slower, short of the 3 past which a cubic turns back.
  const within = origin / ball, limb = Math.min((within + beyond) / 2, RISING * Math.min(within, beyond));
  return out + bend * LIMB * ball * (limb - (u < 0 ? within : beyond)) * u * (1 - Math.abs(u)) ** 2;
}
export function toPage(x, y, frame, reach, ring, out, at = 0) {
  // A square root, not Math.hypot: this runs for every point each frame.
  const { cx, cy, k } = frame.view, r = Math.sqrt(x * x + y * y), ux = r > 1e-12 ? x / r : 0, uy = r > 1e-12 ? y / r : 0;
  out[at] = cx + ux * k * outAlong(r, frame.rim.x, frame, reach, ring);
  out[at + 1] = cy - uy * k * outAlong(r, frame.rim.y, frame, reach, ring);
  out[at + 2] = r < (frame.ball ?? 0) ? 0 : depthOf(r, frame.ball ?? 0, reach, ring);
}
// Where a point (seen x, y and toward the reader z) stands against a world
// of radius `ball`: beside it, before it, or behind or within it, where the
// globe hides it.
export const BESIDE = 0, BEFORE = 1, HIDDEN = 2;
export function against(x, y, z, ball) {
  const r2 = x * x + y * y, b2 = ball * ball;
  return r2 >= b2 ? BESIDE : z > 0 && r2 + z * z >= b2 ? BEFORE : HIDDEN;
}
// How far from point i to point j of `S` (seen x, y, z in threes), i
// outside, a segment first meets the world: its outline, the cylinder
// x² + y² = ball² (dims 2), or its surface (dims 3). The quadratic's nearer
// root, held to the segment.
export function crossing(S, i, j, dims, ball) {
  let A = 0, B = 0, C = -ball * ball;
  for (let k = 0; k < dims; k++) { const a = S[3 * i + k], d = S[3 * j + k] - a; A += d * d; B += 2 * a * d; C += a * a; }
  return Math.max(0, Math.min(1, (-B - Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A)));
}
// The names a frame letters, each at the point it stands by: each realm at
// its own (filed `filing` of the way out to the Wheel's ring), the Middle
// World at the end of its axis that is the lower at rest, and each road at
// the middle of its course. A name whose
// point is behind the world is hidden with it; one before it says so
// (`where`). The point is packed x, y, NaN when out of sight; `near` is how
// far toward the reader it lies, and `depth` in 4-D.
export function plenumNames(geo, found, rows, frame, reach, ring, filing) {
  const spot = [0, 0, 0], eyed = [0, 0, 0, 0], ball = frame.ball ?? 0;
  const at = (text, kind, pts, i) => {
    see(rows, pts, i, eyed);
    const [x, y, near, depth] = eyed, where = against(x, y, near, ball);
    if (where === HIDDEN) return { text, kind, where, near, depth, anchors: Float64Array.of(NaN, NaN) };
    toPage(x, y, frame, reach, ring, spot);
    return { text, kind, where, near, depth, anchors: Float64Array.of(spot[0], spot[1]) };
  };
  const low = dot(UP, geo.axis) < dot(UP, geo.axis.subarray(-4)) ? 0 : geo.axis.length - 4;
  const { cx, cy, k } = frame.view, rx = k * (frame.origin + (frame.rim.x - frame.origin) * ring), ry = k * (frame.origin + (frame.rim.y - frame.origin) * ring);
  const realms = geo.realms.map((r, i) => {
    const n = at(r.name, 'realm', r.p, 0), fx = cx + rx * Math.cos(r.at * RAD), fy = cy - ry * Math.sin(r.at * RAD), [x, y] = n.anchors;
    return { ...n, at: i, anchors: Float64Array.of(x + (fx - x) * filing, y + (fy - y) * filing) };
  });
  return [...realms, at(found.middleWorld, 'middle', geo.axis, low), ...geo.roads.map(r => at(r.name, 'road', r.pts, r.middle))];
}
// Where each road leaves the world: the first point of its way in that lies
// as deep as the Earth Ends' layer, `endsAt` (endsDepth), or its last. Its
// name stands beside the mark drawn there, `mark` its radius on the page
// (END_MARK in CSS pixels), on the side the build chose for it, `aside`: left
// (-1) or right (1) of it, or 0, out from the world. It keeps that side
// however the globe turns, so it never jumps across.
export const END_MARK = 3;
export const endsDepth = ({ nearest, layers }, geo, frame, reach, ring) => depthOf(nearest, frame.ball, reach, ring) * (layers.find(L => geo.roads.some(r => L.planes.includes(r.earthEnd)))?.share ?? 0);
export function earthEnds(geo, rows, frame, reach, ring, endsAt, mark, track = null) {
  const spot = [0, 0, 0], eyed = [0, 0, 0, 0];
  const set = (p, i) => { see(rows, p, i, eyed); toPage(eyed[0], eyed[1], frame, reach, ring, spot); return spot[2]; };
  return geo.roads.map((r, k) => {
    const p = r.inward, last = p.length - 4;
    let from = 0, fade = 1, left = null;
    if (track) ({ at: from, fade, left } = follow(r, track, k, endsAt, set, spot));
    else { let i = -4; do i += 4; while (set(p, i) < endsAt && i < last); from = i / 4; }
    // The road is drawn whole from `whole` out, and from `drawn` to there at
    // `share` of its strength.
    const drawn = Math.min(from, left ?? from), whole = Math.max(from, left ?? from), share = from < whole ? fade : 1 - fade;
    // Going out, a mark can be carried in over the world or behind it.
    const where = fade === 0 ? HIDDEN : Math.hypot(eyed[0], eyed[1]) < (frame.ball ?? 0) ? against(eyed[0], eyed[1], eyed[2], frame.ball) : BEFORE;
    return { text: r.earthEnd, kind: 'end', road: r, from, fade, drawn, whole, share, mark, aside: r.aside, where, near: eyed[2], anchors: where === HIDDEN ? Float64Array.of(NaN, NaN) : Float64Array.of(spot[0], spot[1]) };
  });
}
// In motion a road can come to cross the layer in more places than one, and a
// crossing can come or go in a moment. So its mark keeps to the crossing it's
// at, and where that's gone, or runs off along the road faster than a mark
// should, it goes out there and comes in again at the first there then is,
// always by the world. `track.marks`: for each road, where its mark is (`at`,
// a point of its way in and a share of the way to the next), how strong
// (`fade`), its place on the page (x, y), and, until it is whole at a new
// crossing, the one it left (`left`): the road between the two comes or goes
// as the mark comes in, so it never has an end with no mark by it. `track`
// also says how far a mark may slide this frame (`most`), on the page; how
// much it may fade (`step`); and how far it has come to the crossing itself
// (`fine`, 0 to 1) from where it stood at rest, on the next of the road's
// points, `past` it. Flattening can close a mark's crossing: where that was is
// kept (`lost`), and on the way back the mark waits there unseen (`home`,
// where it was before the Wheel) till a crossing opens between the two.
function follow({ inward: p, inwardPaces: paces }, track, k, endsAt, set, spot) {
  const count = p.length / 4, pace = v => { const i = Math.min(Math.floor(v), count - 2); return paces[i] + (paces[i + 1] - paces[i]) * (v - i); };
  const place = v => { const i = Math.min(Math.floor(v), count - 2); set(p, 4 * i); const [x, y] = spot; set(p, 4 * i + 4); return [x + (spot[0] - x) * (v - i), y + (spot[1] - y) * (v - i)]; };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), m = track.marks[k];
  const by = pace(m.home ?? m.at);
  let first = null, nearest = null;
  for (let i = 0, was = Infinity; i < count; i++) {
    const t = set(p, 4 * i);
    if (t >= endsAt && was < endsAt) {
      const exact = i - (t - endsAt) / (t - was);
      m.past ??= m.at - exact;
      const v = Math.min(count - 1, exact + (1 - track.fine) * m.past);
      first ??= exact;
      if (nearest === null || Math.abs(pace(v) - by) < Math.abs(pace(nearest) - by)) nearest = v;
    }
    was = t;
  }
  // No faster than its road carries it, and a slide more.
  const here = place(m.at), carried = m.x === undefined ? 0 : near(here, [m.x, m.y]);
  const opened = m.home !== null && nearest !== null && Math.abs(pace(nearest) - by) <= Math.abs(pace(m.at) - by);
  if (opened || (nearest !== null && near(place(nearest), here) <= track.most + carried)) { m.at = nearest; m.home = null; m.fade = Math.min(1, m.fade + track.step); }
  else {
    m.fade = Math.max(0, m.fade - track.step);
    if (m.fade === 0 && first !== null && m.home === null) { m.lost ??= m.at; m.left ??= m.at; m.at = first; m.past = 0; m.x = undefined; }
  }
  if (m.fade === 1) m.left = null;
  const at = place(m.at);
  [m.x, m.y] = at; [spot[0], spot[1]] = at;
  return m;
}
// Back from the Wheel, each mark that lost its crossing on the way there waits
// where it lost it. `homes`: where they all were before.
export function awaitCrossings(marks, homes) {
  marks.forEach((m, i) => { if (m.lost !== null) Object.assign(m, { at: m.lost, home: homes[i], left: null, fade: 0, x: undefined }); });
}
// Every mark where it stands, for `track` to begin from.
export const marksAt = ends => ends.map(({ from }) => ({ at: from, left: null, lost: null, home: null, past: null, fade: 1, x: undefined, y: undefined }));

// ---- A road's corners ----
// A road turns sharply on the page where its legs join at a realm, and where
// it comes at the reader and away. So in motion each of its points is drawn
// at the mean of the road about it, as far as `over` along the page either
// way, each point there weighed (1 - u²)² by how far off it is, which makes a
// corner a curve. How round depends on how narrow the corner is: one whose
// sides stand `a` either side of its middle comes out with a tip 8/15 over
// sin²a / cos a in radius, so for a tip of `tight`, `over` is that turned
// about, at most OVER_MOST of it: narrower still, the sides lie on each other
// and show no corner. Nowhere is it less than OVER_LEAST of it. The road's
// places on its course and its ends are then set back where they were, and the
// road beside them with them.
//
// `sight` is its `n` points as seen (x, y and toward the reader, packed), from
// point `from`, `page` where they lie on the page, four numbers a point, and
// `places` which of them stay; written back into `sight`.
const OVER_LEAST = 2.5, OVER_MOST = 25;
let means = new Float64Array(0), paced = new Float64Array(0), over = new Float64Array(0);
export function roundCorners(sight, page, from, n, places, tight) {
  if (paced.length < n) { means = new Float64Array(3 * n); paced = new Float64Array(n); over = new Float64Array(n); }
  const s = paced, m = means, arm = 2 * tight, least = OVER_LEAST * tight;
  s[from] = 0; over.fill(least, from, n);
  for (let i = from + 1; i < n; i++) { const dx = page[4 * i] - page[4 * i - 4], dy = page[4 * i + 1] - page[4 * i - 3]; s[i] = s[i - 1] + Math.sqrt(dx * dx + dy * dy); }
  // How narrow the road turns at each point, by where it is an `arm` before
  // and after, and how far that asks for, easing off either side.
  for (let i = from, a = from, b = from; i < n; i++) {
    while (a + 1 < i && s[i] - s[a + 1] >= arm) a++;
    while (b < n - 1 && s[b] - s[i] < arm) b++;
    const before = s[i] - s[a], after = s[b] - s[i];
    if (before === 0 || after === 0) continue;
    const p = Math.max(0, before - arm) / Math.max(s[a + 1] - s[a], 1e-9), q = Math.max(0, after - arm) / Math.max(s[b] - s[b - 1], 1e-9), x = page[4 * i], y = page[4 * i + 1];
    const ux = page[4 * a] + (page[4 * a + 4] - page[4 * a]) * p - x, uy = page[4 * a + 1] + (page[4 * a + 5] - page[4 * a + 1]) * p - y;
    const vx = page[4 * b] + (page[4 * b - 4] - page[4 * b]) * q - x, vy = page[4 * b + 1] + (page[4 * b - 3] - page[4 * b + 1]) * q - y, l = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    if (l === 0) continue;
    // The cosine of the whole corner, 2a, gives sin²a and cos a. An end
    // nearer than an arm asks for less.
    const sin2 = (1 - (ux * vx + uy * vy) / l) / 2, asks = tight * Math.min(OVER_MOST, 15 / 8 * Math.sqrt(Math.max(0, 1 - sin2)) / sin2) * Math.min(1, before / arm, after / arm);
    if (asks <= least) continue;
    for (let way = -1; way <= 1; way += 2) for (let k = way < 0 ? i : i + 1; k >= from && k < n; k += way) {
      const u = (s[k] - s[i]) / asks;
      if (u >= 1 || u <= -1) break;
      over[k] = Math.max(over[k], least + (asks - least) * (1 - u * u) ** 2);
    }
  }
  for (let i = from; i < n; i++) {
    let x = 0, y = 0, z = 0, all = 0;
    for (let way = -1; way <= 1; way += 2) for (let k = way < 0 ? i : i + 1; k >= from && k < n; k += way) {
      const u = (s[k] - s[i]) / over[i], v = 1 - u * u;
      if (v <= 0) break;
      // Each point stands for the road half-way to the next either side.
      const w = v * v * (s[Math.min(n - 1, k + 1)] - s[Math.max(from, k - 1)]);
      x += w * sight[3 * k]; y += w * sight[3 * k + 1]; z += w * sight[3 * k + 2]; all += w;
    }
    if (all > 0) { m[3 * i] = x / all; m[3 * i + 1] = y / all; m[3 * i + 2] = z / all; }
    else for (let c = 0; c < 3; c++) m[3 * i + c] = sight[3 * i + c];
  }
  const stay = [from, ...places.filter(p => p > from && p < n - 1), n - 1], off = stay.map(p => [0, 1, 2].map(c => sight[3 * p + c] - m[3 * p + c]));
  for (let c = 3 * from; c < 3 * n; c++) sight[c] = m[c];
  stay.forEach((p, k) => {
    // No farther than the next that stays, which is its own to set.
    const wide = Math.min(over[p], k > 0 ? s[p] - s[stay[k - 1]] : Infinity, k + 1 < stay.length ? s[stay[k + 1]] - s[p] : Infinity);
    for (let way = -1; way <= 1; way += 2) for (let i = way < 0 ? p : p + 1; i >= from && i < n; i += way) {
      const u = wide > 0 ? (s[i] - s[p]) / wide : i === p ? 0 : 1;
      if (u >= 1 || u <= -1) break;
      const share = (1 - u * u) ** 2;
      for (let c = 0; c < 3; c++) sight[3 * i + c] += off[k][c] * share;
    }
  });
}

// Each boundary layer in the colour of what it is, by its palette name: the
// Echoes the page's own paper, the Ethereal the sea's grey-blue waterline,
// the earth ends the roads' scarlet, the near planes ember, the Astral the
// light above the Moon.
export const LAYER_COLOUR = { 'The Echoes': 'paper', 'The Border Ethereal': 'waterline', 'The Earth Ends': 'signal', 'The Near Planes': 'wheel-low', 'The Crossings': 'sun' };

// ---- Names ----
// Each name is set by its point, never searched for: it stands out from the
// world through that point, clear of it by a gap, so as the Plenum turns
// every name rides its point and none steps from place to place. One beside
// the world keeps clear of the mount, standing farther out where its point is
// close in (a leader joins them, euphonia.plenum.ambient.js); one before the
// world, and a road's earth end, stands by its point, the earth end's on its
// own side of it (`aside`). Each is held inside the window, and where that brings it in over the mount (a long name on a narrow
// phone) it fades as it goes, gone two gaps in; so does one whose point has
// itself left the window, under the glass. Where names meet, the farther from
// the reader fades by how much of it the nearer cover: a name a quarter
// covered (NAME_FADE) is gone. The map's own names (`taken`, their boxes) are
// nearer than any. Nothing moves to make room, so nothing jumps. A name marked
// `always` gives way to none.
//
// `frame`: the window (w, h), the globe's centre and the radius names beside
// the world keep clear of (the mount's outer edge and a gap), the gap, and
// how far names keep in from the window's edge. Gaps in rem. `size(name)` is
// its width and height. Returns each name in sight, nearest first, its box
// and how strongly it's drawn.
// PASSING is how near the world's middle a name before it starts to come in
// over its point, as a share of `clear`.
export const NAME_GAP = 0.3, NAME_FADE = 0.25;
const PASSING = 0.5;
const NAME_EDGE = 0.25;
export const nameFrame = (w, h, view, rem, dpr) => ({ w, h, cx: view.cx, cy: view.cy, clear: view.k * MERIDIAN.outer + NAME_GAP * rem * dpr, gap: NAME_GAP * rem * dpr, edge: NAME_EDGE * rem * dpr });
const between = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// How strongly a name is drawn under others' boxes, its own given whole or, for
// one set aslant, letter by letter. Another covers as much as it can still be
// read: wholly from half strength up.
export function uncovered(boxes, others) {
  let covered = 0, area = 0;
  for (const box of boxes) {
    area += (box.r - box.l) * (box.b - box.t);
    for (const { box: o, alpha } of others) covered += Math.min(1, 2 * alpha) * Math.max(0, Math.min(box.r, o.r) - Math.max(box.l, o.l)) * Math.max(0, Math.min(box.b, o.b) - Math.max(box.t, o.t));
  }
  return Math.max(0, 1 - covered / area / NAME_FADE);
}
const nearest = (a, b) => Boolean(b.always) - Boolean(a.always) || b.near - a.near;
export function setNames(names, frame, size, taken = []) {
  const { w: W, h: H, cx, cy, clear, gap, edge } = frame, out = [], nearer = taken.map(box => ({ box, alpha: 1 }));
  for (const n of names.filter(n => !Number.isNaN(n.anchors[0])).sort(nearest)) {
    const [ax, ay] = n.anchors;
    // Along a unit u, a box w × h reaches (w|ux| + h|uy|) / 2 from its centre.
    const { w, h } = size(n), d = Math.hypot(ax - cx, ay - cy) || 1, ux = n.aside || (ax - cx) / d, uy = n.aside ? 0 : (ay - cy) / d;
    // Passing before the world's middle, a name comes in over its point and
    // out the other side, where its ray would swing it round.
    const over = n.where === BEFORE && !n.aside ? Math.min(1, d / (PASSING * clear)) : 1;
    const far = over * ((n.where === BEFORE ? gap + (n.mark ?? 0) : Math.max(gap, clear - d)) + (w * Math.abs(ux) + h * Math.abs(uy)) / 2);
    const x = between(ax + ux * far, edge + w / 2, W - edge - w / 2), y = between(ay + uy * far, edge + h / 2, H - edge - h / 2);
    const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2, ax, ay };
    const under = n.where === BEFORE ? 0 : clear - Math.hypot(between(cx, box.l, box.r) - cx, between(cy, box.t, box.b) - cy);
    const gone = Math.max(under, -ax, ax - W, -ay, ay - H), seen = between(1 - gone / (2 * gap), 0, 1);
    const set = { ...n, box, alpha: (n.always ? seen : Math.min(seen, uncovered([box], nearer))) * (n.fade ?? 1) };
    out.push(set); nearer.push(set);
  }
  return out;
}

// ---- Lettering on the rings ----
// The boundary's planes lie beside the whole world and belong to no country
// of it, so each layer is lettered along its own ring, as the Wheel letters
// its spheres: standing on the ring, over its upper left, reading left to
// right, and still on the page however the globe turns. The earth ends' ring
// is lettered by its roads' own ends.
//
// A ring is lettered where its band, out to the next, holds a line of type
// (ASCENT over the ring and DESCENT under it, in ems, standing STAND px off
// it), and nowhere else: about the whole globe the rings crowd together, and
// the names come in ring by ring as the reader closes in. Neighbours start
// from opposite ends of the arc, so they don't stand in a row.
const ASCENT = 0.75, DESCENT = 0.25, STAND = 1.5, BETWEEN = 2;
const UPPER_LEFT = [90, 180], BEARING_STEP = 2, BEARINGS = Array.from({ length: (UPPER_LEFT[1] - UPPER_LEFT[0]) / BEARING_STEP + 1 }, (_, i) => UPPER_LEFT[0] + BEARING_STEP * i);
// Each lettered ring: its planes by name where its arc has room for them, or
// else the group they belong to.
export const ringNames = found => found.boundary.flatMap((g, ring) => (found.roads.some(r => g.planes.includes(r.earthEnd)) ? [] : [{ group: g.name, ring, planes: g.planes }]));
// A run of glyphs along the ellipse rx × ry about (cx, cy), centred at
// `bearing` and standing `stand` off it, clockwise: each glyph's middle on
// the ring, how it's turned, and its box.
function alongRing({ cx, cy, rx, ry }, bearing, widths, em, stand) {
  const total = widths.reduce((a, b) => a + b, 0), pace = a => Math.hypot(rx * Math.sin(a), ry * Math.cos(a));
  // Back half the run in steps of about a glyph, then on, glyph by glyph,
  // each step paced at its middle.
  const go = (a, s) => a - s / pace(a - s / pace(a) / 2);
  let a = bearing * RAD;
  for (let i = 0; i < widths.length; i++) a = go(a, -total / 2 / widths.length);
  return widths.map(w => {
    const mid = go(a, w / 2); a = go(a, w);
    const c = Math.cos(mid), s = Math.sin(mid), p = pace(mid), tx = rx * s / p, ty = ry * c / p;   // the way it reads, on the page
    const x = cx + rx * c + ty * stand, y = cy - ry * s - tx * stand, up = (ASCENT - DESCENT) * em / 2, tall = (ASCENT + DESCENT) * em, X = x + ty * up, Y = y - tx * up;
    const hw = (w * Math.abs(tx) + tall * Math.abs(ty)) / 2, hh = (w * Math.abs(ty) + tall * Math.abs(tx)) / 2;
    return { x, y, turn: Math.atan2(ty, tx), at: mid / RAD, box: { l: X - hw, r: X + hw, t: Y - hh, b: Y + hh } };
  });
}
// Every place each ring's name can stand whole, on the part of its ring that
// holds it and within the window, and the box a letter would have at each
// bearing (`spots`): worked out once for a frame. `axes(ring)` is a ring's
// half-widths on the page, for one past the last too; `glyphs(text)` each
// glyph's width at the type's size, `em`. A ring with no place isn't lettered.
export function ringPlaces(rings, { w: W, h: H, cx, cy }, axes, glyphs, em, dpr) {
  return rings.flatMap(({ group, ring, planes }, i) => {
    const [rx, ry] = axes(ring), [ox, oy] = axes(ring + 1);
    // How deep the band is at a bearing, square to the ring.
    const deep = b => { const c = Math.cos(b * RAD), s = Math.sin(b * RAD); return ((ox - rx) * c * c / rx + (oy - ry) * s * s / ry) / Math.hypot(c / rx, s / ry); };
    const holds = BEARINGS.filter(b => deep(b) >= (ASCENT + DESCENT) * em + STAND * dpr), least = holds[0], most = holds.at(-1);
    for (const text of new Set([planes.join('\u2003'.repeat(BETWEEN)), group])) {
      const widths = glyphs(text), set = bearing => alongRing({ cx, cy, rx, ry }, bearing, widths, em, STAND * dpr);
      const places = holds.map(bearing => ({ bearing, run: set(bearing) }))
        .filter(({ run }) => run[0].at <= most && run.at(-1).at >= least && run.every(({ box: b }) => b.l >= 0 && b.t >= 0 && b.r <= W && b.b <= H));
      if (places.length) return [{ group, text, set, places, home: i % 2 ? least : most, spots: BEARINGS.map(b => alongRing({ cx, cy, rx, ry }, b, [em], em, STAND * dpr)[0].box) }];
    }
    return [];
  });
}
// Sets each ring's name among its places. `over`: the boxes that win over it
// (the names setNames set, the earth ends' marks, the map's own names) and
// how strongly each is drawn. They ride the globe and the hidden plane, so
// one after another crosses a ring, and a name that came back the moment
// each had passed would blink all through a drag. So a name goes only where
// nothing has crossed for CLEAR_S: covered, it moves along its ring to the
// nearest such place, and where there's none it fades, and stays away until
// there is and the globe has been let be. `stood` keeps, from frame to frame, where each belongs (`to`)
// and stands (`bearing`), whether it's away, and how long each bearing has
// been clear; `passed` is the seconds since the last frame, Infinity where
// nothing moves, and `turned` whether the globe turned in it.
// SLIDE_S is the move's time constant.
const CLEAR_S = 1.5, SLIDE_S = 0.3;
export function setRings(lettered, over, stood = new Map(), passed = Infinity, turned = false) {
  const share = 1 - Math.exp(-passed / SLIDE_S), seen = over.filter(o => o.alpha > 0);
  return lettered.map(({ group, text, set, places, home, spots }) => {
    const was = stood.get(group), from = was?.to ?? home, off = p => Math.abs(p.bearing - from);
    const clear = spots.map((spot, i) => (seen.some(({ box: o }) => spot.l < o.r && o.l < spot.r && spot.t < o.b && o.t < spot.b) ? 0 : (was?.clear[i] ?? CLEAR_S) + passed));
    const nearest = (a, b) => (a && off(a) <= off(b) ? a : b);
    const here = places.reduce(nearest, null), sure = places.filter(({ run }) => clear.every((s, i) => s >= CLEAR_S || BEARINGS[i] > run[0].at + BEARING_STEP || BEARINGS[i] < run.at(-1).at - BEARING_STEP)).reduce(nearest, null);
    const covered = uncovered(here.run.map(g => g.box), seen) < 1, back = sure && !(was?.away && turned), away = !back && (covered || (was?.away ?? false)), to = back && (covered || was?.away) ? sure : here;
    // One that was away comes in where it belongs; one in sight moves there.
    const bearing = was && !was.away ? was.bearing + (to.bearing - was.bearing) * share : to.bearing, there = Math.abs(bearing - to.bearing) < BEARING_STEP / 100;
    stood.set(group, { to: to.bearing, bearing: there ? to.bearing : bearing, away, clear });
    const run = there ? to.run : set(bearing);
    return { group, text, run, alpha: away ? 0 : uncovered(run.map(g => g.box), seen) };
  });
}
