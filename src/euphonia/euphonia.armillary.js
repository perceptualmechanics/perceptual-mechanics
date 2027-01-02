// The inner planes about the world, under the glass. The planes that answer one
// another ride three tilted orbits about it, straight across it from each
// other, passing before the world and behind it; the planes that answer none
// have a flat, quiet ring each, where the boundary (euphonia.plenum.js,
// layersOf) has them. Scott asked for motion like a celestial body's, and
// approved how this looks in Chat's mock-up (1 January).
//
// Derived: the three orbits' planes, which are the Plenum's own equation's
// (axesOf); that opposites are opposite, as two bodies of equal weight about
// one point are; and the motion along each orbit, which is Kepler's. Chat's
// choice: the orbits' sizes, stretches, year and drift, the quarter of the
// Plenum's pace they turn at, and which planes ride which. Code's choice: where
// each orbit starts. All of it can be changed freely, if the tests still hold.
//
// Pure, so the gate and the tests can run it; euphonia.armillary.ambient.js
// draws it.
import { dot, BESIDE, BEFORE, HIDDEN } from './euphonia.plenum.js';

const RAD = Math.PI / 180;
export const TURN = 2 * Math.PI;
export const clamp01 = t => Math.max(0, Math.min(1, t));
// The orbits, nearest first. `pairs` is who faces whom: the book doesn't say
// yet, so it's kept here, and only here, till a release does (the Cosmography
// gives the planes, the Elemental Planes' entry the elements, and the map gate
// holds this to both). The pairs' firsts and then their seconds go evenly
// round, clockwise from `from` degrees, so each stands straight across from its
// opposite. Each orbit is an ellipse with the world at its focus, half as long
// as `size` of the world's radii and stretched by `stretch`, its eccentricity.
// The planes on one come near the world together and go far together, as the
// Tide floods and ebbs, each light `swell` more or less than its size by it;
// each orbit starts `phase` radians of its year further on than that, so the
// three don't flood at once.
export const ORBITS = [
  { pairs: [['The Hidden', 'The Ghostlands']], size: 1.34, stretch: 0.17, from: 90, swell: 0.4 },
  { pairs: [['Fire', 'Water'], ['Air', 'Earth']], size: 1.56, stretch: 0.08, from: 135, swell: 0.15 },
  { pairs: [['Positive Energy', 'Negative Energy']], size: 1.7, stretch: 0.08, from: 20, swell: 0.15 },
].map((orbit, i) => {
  const names = [0, 1].flatMap(side => orbit.pairs.map(pair => pair[side]));
  return { ...orbit, phase: 1 + 2 * i, planes: names.map((name, k) => ({ name, at: (orbit.from - 360 * k / names.length) * RAD })) };
});
// The flat rings: whose each is, the boundary's layer it lies on, and where its
// name starts, in degrees, to go round at FLAT_PACE of them a second. The Deep
// Ethereal is learned with the near planes, but the earth ends are regions of
// it, so it has theirs.
export const FLAT = [
  { name: 'The Border Ethereal', layer: 'The Border Ethereal', from: 152 },
  { name: 'The Deep Ethereal', layer: 'The Earth Ends', from: 108 },
  { name: 'The Astral', layer: 'The Crossings', from: 133 },
];
const FLAT_PACE = 1.1;
export const nameAngle = ({ from }, seconds) => (from + FLAT_PACE * seconds) * RAD;
// Each plane's colour, by its palette name. The Negative's is its name's, its
// light having a dark heart where the others' is pale.
export const PLANE_COLOUR = {
  'The Hidden': 'plane-hidden', 'The Ghostlands': 'plane-ghostlands', Fire: 'plane-fire', Air: 'plane-air', Water: 'plane-water', Earth: 'plane-earth',
  'Positive Energy': 'plane-positive', 'Negative Energy': 'plane-negative',
};
export const DARK = 'Negative Energy';

// How far they have come in with the glass, 0 to 1, at a zoom: not at all about
// the whole globe, and wholly by half as close again.
const IN_BY = 1.5;
export const comeIn = zoom => clamp01((zoom - 1) / (IN_BY - 1));

// ---- The orbits' planes ----
// The Plenum is z1^6 + z2^6 = 1. With 0 for the 1 it is six flat planes through
// its middle, z1 = w z2 for each w with w^6 = -1, and w and -w are opposites:
// three pairs, three orbits. The map gate holds DEGREE to the Plenum's.
export const DEGREE = 6;
// Each plane as two directions square to each other, in Re z1, Im z1, Re z2 and
// Im z2: (w, 1) and i times it, made one long.
export const LINES = Array.from({ length: DEGREE / 2 }, (_, k) => {
  const w = Math.PI * (2 * k + 1) / DEGREE, c = Math.cos(w) * Math.SQRT1_2, s = Math.sin(w) * Math.SQRT1_2;
  return [[c, s, Math.SQRT1_2, 0], [-s, c, 0, Math.SQRT1_2]];
});
// How a plane in four dimensions stands in three: its two directions' areas,
// each added to the one square to it or taken from it, are two directions, and
// any turn in four dimensions turns each of them as an ordinary one in three.
// Added, they're an orbit's axis (`half` -1), 60 degrees from the next; taken
// (`half` 1), one direction all six planes share. `rows` is a projection
// (plenumRows); the axes come across, up the page and toward the reader, on the
// side that has all three orbits go the same way round as the Wheel is seen.
export const axesOf = (rows, half = -1) => LINES.map(line => {
  const [a, b] = line.map(p => [dot(rows[0], p), dot(rows[1], p), dot(rows[3], p), dot(rows[2], p)]), area = (i, j) => a[i] * b[j] - a[j] * b[i];
  return [half * area(1, 2) - area(0, 3), half * area(2, 0) - area(1, 3), half * area(0, 1) - area(2, 3)];
});
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const m = Math.hypot(...v); return v.map(x => x / m); };
// Each orbit's own directions as it stands, `open` of the way from flat to the
// reader (0) to its tilt (1): one along the line the three share and one a
// quarter round from it. Opening, each turns over the shortest way.
export function framesOf(rows, open) {
  const axes = axesOf(rows), shared = unit(cross(axes[0], axes[1]));
  return axes.map(n => {
    const frame = [shared, cross(n, shared)], sine = Math.hypot(n[0], n[1]);
    if (open === 1 || sine < 1e-9) return frame;
    const about = [n[1] / sine, -n[0] / sine, 0], by = (1 - open) * Math.atan2(sine, n[2]), c = Math.cos(by), s = Math.sin(by);
    return frame.map(v => { const over = cross(about, v), along = (about[0] * v[0] + about[1] * v[1]) * (1 - c); return v.map((x, i) => c * x + s * over[i] + along * about[i]); });
  });
}

// ---- Along them ----
// The nearest orbit's year, in seconds of the motion's clock, the others' being
// longer as the 3/2 power of their size; how fast that one turns in its own
// plane, in radians a second, the others slower as the 7/2 power, as a world a
// little flat has them; and the share of the Plenum's pace their planes turn at
// (euphonia.plenum.motion.js).
const YEAR = 36, DRIFT = 0.02;
export const ORBIT_PACE = 0.25;
// Where in that they open, in seconds: held still from there, as under reduced
// motion, all eight planes are in sight and clear of one another (the unit
// tests hold it).
const OPENS_AT = 267;
const wider = ({ size }) => size / ORBITS[0].size;
export const yearOf = orbit => YEAR * wider(orbit) ** 1.5;
// How far out a body `past` radians past its nearest point is, in the world's radii.
export const outAt = ({ size, stretch }, past) => size * (1 - stretch * stretch) / (1 + stretch * Math.cos(past));
// An orbit `seconds` into the motion: how far past its nearest point each of
// its bodies is, how far it has turned in its plane, and how far out they are,
// -1 at the nearest and 1 at the farthest. Kepler's equation by Newton's way,
// which settles to rounding in four steps for orbits as round as these.
const SETTLES = 4;
export function momentOf(orbit, seconds) {
  const { size, stretch: e, phase } = orbit, t = OPENS_AT + seconds, mean = phase + TURN * t / yearOf(orbit);
  let E = mean;
  for (let i = 0; i < SETTLES; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
  const past = E + 2 * Math.atan2(e * Math.sin(E), 1 + Math.sqrt(1 - e * e) - e * Math.cos(E));
  return { past, turned: t * DRIFT * wider(orbit) ** -3.5, far: (outAt(orbit, past) / size - 1) / e };
}
// Where the body of `plane` is `past` its nearest point: across, up the page
// and toward the reader, in the world's radii.
export function placeOf(orbit, [u, v], { turned }, { at }, past, out) {
  const r = outAt(orbit, past), a = past + at + turned, x = r * Math.cos(a), y = r * Math.sin(a);
  for (let i = 0; i < 3; i++) out[i] = x * u[i] + y * v[i];
  return out;
}
// A plane's light: its glow's radius in CSS pixels at the world's depth, how
// much more as far nearer as its orbit is large, and how much of it is the
// light's heart. HEART_PX is the nearest orbit's, beside the world, at most.
export const GLOW_PX = 21.6, GLOW_NEAR = 16.8, CORE = 0.18;
const HEART_PX = CORE * GLOW_PX * (1 + ORBITS[0].swell);
// The share of their size the orbits are drawn at about a world `disc` in
// radius, `room` from the window's middle to its nearest edge, both in device
// pixels: whole, or as the widest needs to keep to ROOM of that, inside the
// fade at the window's edge (within, euphonia.plenum.js), but never so small
// that the nearest's light touches the world. Closer in than that, the planes
// pass out of the window, as the world's own edge does.
const ROOM = 0.88;
const WIDEST = outAt(ORBITS.at(-1), Math.PI), NEAREST = outAt(ORBITS[0], 0);
export function fitOf(disc, room, dpr) {
  const heart = HEART_PX * dpr;
  return Math.min(1, Math.max((ROOM * room - heart) / (disc * WIDEST), (1 + heart / disc) / NEAREST));
}

// ---- Their trails ----
// What's before the world, behind it where the world hides it, or beside it.
export const sideOf = (x, y, z) => (z >= 0 ? BEFORE : x * x + y * y < 1 ? HIDDEN : BESIDE);
// The steps round an orbit, and the halvings that find where a trail goes
// behind the world or comes before it, to a millionth of a step.
const STEPS = 120, HALVINGS = 20;
// A plane's trail: from where it is back to where the next on its orbit is now,
// in the parts of it in sight, each on one side of the world. `fit` is the
// orbits' share of their size. Calls `part(side)` as each begins and
// `point(x, y, z, left)` along it, `left` being 1 at the plane and 0 at the end.
const spot = [0, 0, 0];
export function trailOf(orbit, frame, moment, plane, fit, part, point) {
  const span = TURN / orbit.planes.length, steps = Math.ceil(STEPS / orbit.planes.length);
  const at = s => { placeOf(orbit, frame, moment, plane, moment.past - span * s, spot); for (let i = 0; i < 3; i++) spot[i] *= fit; return sideOf(...spot); };
  let side = at(0);
  if (side !== HIDDEN) { part(side); point(...spot, 1); }
  for (let i = 1; i <= steps; i++) {
    const s = i / steps, next = at(s);
    if (next !== side) {
      let lo = (i - 1) / steps, hi = s;
      for (let h = 0; h < HALVINGS; h++) { const mid = (lo + hi) / 2; if (at(mid) === side) lo = mid; else hi = mid; }
      at(hi);
      if (side !== HIDDEN) point(...spot, 1 - hi);
      if (next !== HIDDEN) { part(next); point(...spot, 1 - hi); }
      side = next; at(s);
    }
    if (side !== HIDDEN) point(...spot, 1 - s);
  }
}

// The orbits in words, for whoever can't see them: Chat's sentence, its planes
// read from the table, so the two can't disagree.
export function inWords() {
  const [nearest, next, widest] = ORBITS.map(({ pairs }) => pairs.map(pair => pair.map(name => name.replace(/^The /, 'the '))));
  return `Three tilted orbits about the world carry planes that stand straight across it from each other: ${nearest[0].join(' and ')} on the nearest; on the next, ${next.map(pair => pair.join(' facing ')).join(' and ')}; and ${widest[0].join(' and ')} on the widest.`;
}

// Every name lettered here, and as what.
export const LETTERED = [...ORBITS.flatMap(o => o.planes.map(({ name }) => ({ text: name, kind: 'plane' }))), ...FLAT.map(({ name }) => ({ text: name, kind: 'ring' }))];
