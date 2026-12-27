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
// Pure, so the map gate can hold it and the build can search the roads.
import { plain } from './euphonia.markdown.js';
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
      const un = cpow(u, n), w = cpow([1 - un[0], -un[1]], 1 / n);
      let best = null, bd = Infinity;
      for (let k = 0; k < n; k++) { const cand = cmul(root(k), w), d = Math.hypot(cand[0] - v[0], cand[1] - v[1]); if (d < bd) { bd = d; best = cand; } }
      const f = flat(swap ? [best, u] : [u, best]), step = prev ? Math.hypot(f[0] - prev[0], f[1] - prev[1], f[2] - prev[2], f[3] - prev[3]) : 0;
      if (fine && step > fine && depth < FINE_DEPTH) { const mid = s - 0.5 ** (depth + 1) / LIFT_STEPS; take(mid, depth + 1); take(s, depth + 1); return; }
      v = best; len += step; prev = f; pts.push(f);
    };
    // `even` keeps which of the points are the even steps.
    const even = [];
    for (let i = 0; i <= LIFT_STEPS; i++) { take(i / LIFT_STEPS, 0); even.push(pts.length - 1); }
    return { pts, even, len, miss: Math.hypot(v[0] - v1[0], v[1] - v1[1]) };
  };
  // Of the curves whose control points lie on a grid about the midpoint, the
  // shortest that arrives as it is drawn; the grid widens only where the near
  // one finds none. The even steps judge first, being cheap, but near a branch
  // point one of them can cross the bend as a chord and land on the right
  // sheet by luck, where the drawn path goes round the other side: at degree 6
  // a leg of the Tree arrived by even steps and fell 1.0 short as drawn (0.2.4).
  const search = (p, q) => {
    for (const reach of SEARCH_REACH) {
      const arrive = [];
      for (const swap of [false, true]) {
        const [u0, u1] = swap ? [p[1], q[1]] : [p[0], q[0]], mid = [(u0[0] + u1[0]) / 2, (u0[1] + u1[1]) / 2];
        for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
          const c = [mid[0] + i * SEARCH_STEP, mid[1] + j * SEARCH_STEP], { miss, len } = lift(p, q, c, swap);
          if (miss < ARRIVES) arrive.push({ len, c, swap });
        }
      }
      const best = arrive.sort((x, y) => x.len - y.len).find(r => lift(p, q, r.c, r.swap, ROAD_STEP).miss < ARRIVES);
      if (best) return best;
    }
    return null;
  };
  return { n, point, realm, middle, lift, search };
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
// The Middle World's midpoint, where the world stands, and the points along
// it a road may cross.
const MIDDLE = Math.PI / 4, CROSSINGS = Array.from({ length: 9 }, (_, i) => (Math.PI / 2) * (i + 0.5) / 9);

// A road's course in its pathway's order: round the ring from where it rises,
// and through the Middle World where it passes it.
export function courseOf(road, at) {
  const ring = road.through.filter(n => at.get(n) !== 'centre').sort((a, b) => ((at.get(a) - road.from + 360) % 360) - ((at.get(b) - road.from + 360) % 360));
  const middleWorld = road.through.find(n => at.get(n) === 'centre');
  if (!road.centre) return ring.indexOf(road.rises) === ring.length - 1 ? ring.reverse() : ring;
  if (road.rises === middleWorld) return [middleWorld, ...ring];
  return [road.rises, middleWorld, ...ring.filter(n => n !== road.rises)];
}

// What the build works out, so the page needn't search: the degree, the
// boundary's layers, and each road as the curves its legs were found on.
// Each road crosses the Middle World where its whole course is shortest. Its
// way in runs from the world to its Inner Circuit plane: down the axis from
// where its course meets it and along that leg, where the course runs on to
// the Middle World; otherwise a spur from the world, found the same way.
// The Cosmography's groups learned before the Inner Circuit are the
// boundary: the planes the Wheel leaves off, which lie in, under, beside or
// above the world.
export function plenumOf(wheel, classes) {
  const revelator = classes.find(c => c.name === 'Revelator');
  const groups = revelator.cosmography.groups.map(g => ({ name: plain(g.name), level: Number(/Level (\d+)/.exec(g.note)?.[1]), planes: g.revelations.map(r => plain(r.name)) }));
  const inner = groups.find(g => g.name === 'The Inner Circuit'), ends = groups.find(g => g.name === 'The Earth Ends');
  const boundary = groups.filter(g => g.level < inner.level);
  const n = wheel.roads.length, S = surface(n), at = new Map(wheel.realms.map(r => [r.name, r.at]));
  const middleWorld = wheel.realms.find(r => r.at === 'centre').name;
  const roads = wheel.roads.map(road => {
    const sub = revelator.subclasses.find(s => s.name === road.name);
    const innerPlane = sub?.features.find(f => f.level === inner.level && inner.planes.includes(f.name))?.name ?? null;
    const earthEnd = sub?.features.find(f => f.level === ends.level && ends.planes.includes(f.name))?.name ?? null;
    const names = courseOf(road, at);
    let best = null;
    for (const a of road.centre ? CROSSINGS : [MIDDLE]) {
      const place = name => (name === middleWorld ? S.middle(a) : S.realm(at.get(name)));
      const legs = [];
      let len = 0;
      for (let i = 0; i + 1 < names.length; i++) {
        const leg = S.search(place(names[i]), place(names[i + 1]));
        if (!leg) { len = Infinity; break; }
        legs.push({ c: leg.c, swap: leg.swap }); len += leg.len;
      }
      if (len < (best?.len ?? Infinity)) best = { legs, len, a };
    }
    const innerAt = names.indexOf(innerPlane), mwAt = names.indexOf(middleWorld);
    let inward = null;
    if (mwAt >= 0 && Math.abs(innerAt - mwAt) <= 1) {
      // Its Inner Circuit is the Middle World (the Mountain, which then comes
      // in by the leg it rises by) or next to it on the course.
      const other = innerAt === mwAt ? names.indexOf(road.rises) : innerAt;
      inward = { leg: Math.min(other, mwAt), reversed: other < mwAt };
    } else if (innerPlane) {
      const spur = S.search(S.middle(MIDDLE), S.realm(at.get(innerPlane)));
      if (spur) inward = { spur: { c: spur.c, swap: spur.swap } };
    }
    return { name: road.name, names, inner: innerPlane, earthEnd, crosses: best?.a ?? null, legs: best?.legs ?? null, inward };
  });
  return { degree: n, middleWorld, innerLevel: inner.level, boundary, roads };
}

// The page's half: the geometry rebuilt from what the build found, every path
// lifted again on the curve it was found on.
export function plenumGeometry(wheel, found) {
  const S = surface(found.degree), at = new Map(wheel.realms.map(r => [r.name, r.at]));
  const M0 = flat(S.middle(MIDDLE)), rel = f => f.map((x, i) => x - M0[i]);
  const realms = wheel.realms.filter(r => r.at !== 'centre').map(r => ({ name: r.name, at: r.at, point: S.realm(r.at), p: rel(flat(S.realm(r.at))) }));
  const patches = [];
  for (let k1 = 0; k1 < found.degree; k1++) for (let k2 = 0; k2 < found.degree; k2++) {
    const out = new Float32Array((MESH + 1) ** 2 * 4);
    for (let i = 0; i <= MESH; i++) for (let j = 0; j <= MESH; j++) out.set(rel(flat(S.point(k1, k2, (Math.PI / 2) * i / MESH, -MESH_B + 2 * MESH_B * j / MESH))), (i * (MESH + 1) + j) * 4);
    patches.push(out);
  }
  const pack = list => { const out = new Float32Array(list.length * 4); list.forEach((f, i) => out.set(rel(f), i * 4)); return out; };
  const along = (from, to) => Array.from({ length: AXIS_STEPS + 1 }, (_, i) => flat(S.middle(from + (to - from) * i / AXIS_STEPS)));
  const axis = pack(along(0, Math.PI / 2));
  // The axis ends at branch points, z2 = 0 and then z1 = 0, where the real
  // cores of the patches beside it in the table begin: (0, ±1) at one end,
  // (±1, 0) at the other.
  const n = found.degree, core = (k1, k2) => pack(Array.from({ length: AXIS_STEPS + 1 }, (_, i) => flat(S.point(k1, k2, (Math.PI / 2) * i / AXIS_STEPS, 0))));
  const cores = [[0, 1], [0, n - 1], [1, 0], [n - 1, 0]].map(([k1, k2]) => core(k1, k2));
  const roads = found.roads.map(road => {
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
    let inward;
    if (road.inward.spur) inward = S.lift(S.middle(MIDDLE), S.realm(at.get(road.inner)), road.inward.spur.c, road.inward.spur.swap, ROAD_STEP).pts;
    else {
      const leg = legs[road.inward.leg].pts;
      inward = [...along(MIDDLE, road.crosses), ...(road.inward.reversed ? leg.toReversed() : leg).slice(1)];
    }
    return { ...road, pts: pack(pts), inward: pack(inward), spur: Boolean(road.inward.spur), misses: [...legs.map(l => l.miss)], middle: middleOf(even, spans) };
  });
  return { degree: found.degree, realms, patches, mesh: MESH, axis, cores, roads };
}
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
const MESH = 16, MESH_B = 1, AXIS_STEPS = 32;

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
// As drawn, the Plenum is a body in three of its four directions, the hidden
// plane (Im z1, Im z2) and UP, the real direction along the Middle World,
// which runs through the world: a body turning about the Middle World. `turn`
// is that spin, a rotation in 4-D that leaves the real Middle World where it
// is; `eye` is how far above the plane it spins in the reader looks from,
// PLENUM_EYE the real and the hidden in equal measure. Its fourth direction,
// DEPTH, is never seen; it shades. At turn 0 Good is up and Chaos to the
// right, as on the Wheel, which is the Plenum seen from straight above,
// unturned. Each projection is four rows: page x, page y, DEPTH, and the
// seen direction toward the reader, which says what lies before the world.
const S2 = Math.SQRT1_2, PLENUM_EYE = Math.PI / 4, WHEEL_EYE = Math.PI / 2;
const DEPTH = [S2, 0, S2, 0], UP = [-S2, 0, S2, 0];
export function plenumRows(turn, eye = PLENUM_EYE) {
  const x = [0, -Math.sin(turn), 0, Math.cos(turn)], y = [0, Math.cos(turn), 0, Math.sin(turn)];
  return [x, y.map((v, i) => Math.sin(eye) * v + Math.cos(eye) * UP[i]), DEPTH, y.map((v, i) => Math.sin(eye) * UP[i] - Math.cos(eye) * v)];
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
// Flattening into the Wheel by `s` (0 to 1): the spin comes home the short
// way as the eye rises to look straight down the Middle World.
export function flattening(turn, eye, s) {
  const home = ((turn + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return plenumRows(home * (1 - s), eye + (WHEEL_EYE - eye) * s);
}
// A whole turn, sampled.
export const TURN_SAMPLES = 24;
export const turnAt = i => 2 * Math.PI * i / TURN_SAMPLES;

// How far the named things reach from the world: their distance from it in
// the three directions the Plenum is seen in, which no turn or eye can carry
// farther. The farthest is set at the Wheel's ring of realms.
export function reachOf(geo) {
  const named = [Float32Array.from(geo.realms.flatMap(r => r.p)), geo.axis, ...geo.roads.flatMap(r => [r.pts, r.inward])];
  let m = 0;
  for (const p of named) for (let i = 0; i < p.length; i += 4) m = Math.max(m, Math.hypot(p[i + 1], p[i + 3], dot(UP, [p[i], p[i + 1], p[i + 2], p[i + 3]])));
  return m;
}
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
export function toPage(x, y, frame, reach, ring, out, at = 0) {
  // A square root, not Math.hypot: this runs for every point each frame.
  const { cx, cy, k } = frame.view, ball = frame.ball ?? 0, r = Math.sqrt(x * x + y * y);
  if (r < ball) {
    out[at] = cx + k * frame.origin * x / ball; out[at + 1] = cy - k * frame.origin * y / ball; out[at + 2] = 0;
    return;
  }
  const t = depthOf(r, ball, reach, ring), ux = r > 1e-12 ? x / r : 0, uy = r > 1e-12 ? y / r : 0;
  out[at] = cx + ux * k * (frame.origin + (frame.rim.x - frame.origin) * t);
  out[at + 1] = cy - uy * k * (frame.origin + (frame.rim.y - frame.origin) * t);
  out[at + 2] = t;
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
// World at its axis's lower end, which no turn moves (the axis stays upright
// on the page), and each road at the middle of its course. A name whose
// point is behind the world is hidden with it; one before it says so
// (`where`). The point is packed x, y, NaN when out of sight; `near` is how
// far toward the reader it lies.
export function plenumNames(geo, found, rows, frame, reach, ring, filing) {
  const spot = [0, 0, 0], ball = frame.ball ?? 0;
  const seen = (row, p, i) => row[0] * p[i] + row[1] * p[i + 1] + row[2] * p[i + 2] + row[3] * p[i + 3];
  const at = (text, kind, pts, i) => {
    const x = seen(rows[0], pts, i), y = seen(rows[1], pts, i), near = seen(rows[3], pts, i), where = against(x, y, near, ball);
    if (where === HIDDEN) return { text, kind, where, near, anchors: Float64Array.of(NaN, NaN) };
    toPage(x, y, frame, reach, ring, spot);
    return { text, kind, where, near, anchors: Float64Array.of(spot[0], spot[1]) };
  };
  // The Plenum's y runs up the page, so the lower end is the one less far up.
  const low = seen(rows[1], geo.axis, 0) < seen(rows[1], geo.axis, geo.axis.length - 4) ? 0 : geo.axis.length - 4;
  const { cx, cy, k } = frame.view, rx = k * (frame.origin + (frame.rim.x - frame.origin) * ring), ry = k * (frame.origin + (frame.rim.y - frame.origin) * ring);
  const realms = geo.realms.map((r, i) => {
    const sx = seen(rows[0], r.p, 0), sy = seen(rows[1], r.p, 0), near = seen(rows[3], r.p, 0), where = against(sx, sy, near, ball), fx = cx + rx * Math.cos(r.at * RAD), fy = cy - ry * Math.sin(r.at * RAD);
    toPage(sx, sy, frame, reach, ring, spot);
    const [x, y] = spot;
    return { text: r.name, kind: 'realm', at: i, where, near, anchors: where === HIDDEN ? Float64Array.of(NaN, NaN) : Float64Array.of(x + (fx - x) * filing, y + (fy - y) * filing) };
  });
  return [...realms, at(found.middleWorld, 'middle', geo.axis, low), ...geo.roads.map(r => at(r.name, 'road', r.pts, r.middle))];
}
// Where each road leaves the world: the first point of its way in that lies
// as deep as the Earth Ends' layer, `endsAt` (endsDepth), or its last. Its
// name stands just beyond the mark drawn there, `mark` its radius on the page
// (END_MARK in CSS pixels).
export const END_MARK = 3;
export const endsDepth = ({ nearest, layers }, geo, frame, reach, ring) => depthOf(nearest, frame.ball, reach, ring) * (layers.find(L => geo.roads.some(r => L.planes.includes(r.earthEnd)))?.share ?? 0);
export function earthEnds(geo, rows, frame, reach, ring, endsAt, mark) {
  const spot = [0, 0, 0];
  const seen = (row, p, i) => row[0] * p[i] + row[1] * p[i + 1] + row[2] * p[i + 2] + row[3] * p[i + 3];
  return geo.roads.map(r => {
    const p = r.inward, last = p.length - 4;
    let i = -4;
    do { i += 4; toPage(seen(rows[0], p, i), seen(rows[1], p, i), frame, reach, ring, spot); } while (i < last && spot[2] < endsAt);
    return { text: r.earthEnd, kind: 'end', road: r, from: i / 4, mark, where: BEFORE, near: seen(rows[3], p, i), anchors: Float64Array.of(spot[0], spot[1]) };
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
// world, and a road's earth end, stands by its point. Each is held inside the
// window, and where that brings it in over the mount (a long name on a narrow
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
export const NAME_GAP = 0.3, NAME_FADE = 0.25;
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
  const { w: W, h: H, cx, cy, clear, gap, edge } = frame, out = [], over = taken.map(box => ({ box, alpha: 1 }));
  for (const n of names.filter(n => !Number.isNaN(n.anchors[0])).sort(nearest)) {
    const [ax, ay] = n.anchors;
    // Along a unit u, a box w × h reaches (w|ux| + h|uy|) / 2 from its centre.
    const { w, h } = size(n), d = Math.hypot(ax - cx, ay - cy) || 1, ux = (ax - cx) / d, uy = (ay - cy) / d;
    const far = (n.where === BEFORE ? gap + (n.mark ?? 0) : Math.max(gap, clear - d)) + (w * Math.abs(ux) + h * Math.abs(uy)) / 2;
    const x = between(ax + ux * far, edge + w / 2, W - edge - w / 2), y = between(ay + uy * far, edge + h / 2, H - edge - h / 2);
    const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2, ax, ay };
    const under = n.where === BEFORE ? 0 : clear - Math.hypot(between(cx, box.l, box.r) - cx, between(cy, box.t, box.b) - cy);
    const gone = Math.max(under, -ax, ax - W, -ay, ay - H), seen = between(1 - gone / (2 * gap), 0, 1);
    const set = { ...n, box, alpha: n.always ? seen : Math.min(seen, uncovered([box], over)) };
    out.push(set); over.push(set);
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
