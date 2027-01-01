// The inner planes about the world, under the glass: an armillary sphere. The
// planes that answer one another stand opposite each other on three rings that
// lean and turn, each in its own way, passing before the world and behind it;
// the planes that answer none have a flat, quiet ring each, where the boundary
// (euphonia.plenum.js, layersOf) has them. Scott chose it, and its numbers,
// from Chat's mock-up (1 January).
//
// Pure, so the gate and the tests can run it; euphonia.armillary.ambient.js
// draws it.
const RAD = Math.PI / 180;
export const TURN = 2 * Math.PI;
export const clamp01 = t => Math.max(0, Math.min(1, t));
// The rings that lean, nearest first. `pairs` is who faces whom: the book
// doesn't say yet, so it's kept here, and only here, till a release does (the
// Cosmography gives the planes, the Elemental Planes' entry the elements, and
// the map gate holds this to both). The pairs' firsts and then their seconds go
// evenly round, clockwise from `from` degrees, so each stands straight across
// from its opposite. Each ring is `radius` of the world's disc across, and
// leans `lean` radians about a line that starts at `way` and travels round at
// `roll` radians a second, while the planes go round it at `pace`.
export const LEANING = [
  { pairs: [['The Hidden', 'The Ghostlands']], radius: 1.2, from: 90, lean: 1.12, way: 0.6, pace: 0.15, roll: 0.092 },
  { pairs: [['Fire', 'Water'], ['Air', 'Earth']], radius: 1.52, from: 135, lean: 0.98, way: 2.5, pace: -0.083, roll: -0.062 },
  { pairs: [['Positive Energy', 'Negative Energy']], radius: 1.84, from: 20, lean: 1.2, way: 4.4, pace: 0.052, roll: 0.046 },
].map(ring => {
  const names = [0, 1].flatMap(side => ring.pairs.map(pair => pair[side]));
  return { ...ring, planes: names.map((name, i) => ({ name, at: (ring.from - 360 * i / names.length) * RAD })) };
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
// Each plane's colour, by its palette name. The Negative's is its name's: it
// is no light, but a dark disc in a thin rim.
export const PLANE_COLOUR = {
  'The Hidden': 'plane-hidden', 'The Ghostlands': 'plane-ghostlands', Fire: 'plane-fire', Air: 'plane-air', Water: 'plane-water', Earth: 'plane-earth',
  'Positive Energy': 'plane-positive', 'Negative Energy': 'plane-negative',
};
export const DARK = 'Negative Energy';

// How far they have come in with the glass, 0 to 1, at a zoom: not at all about
// the whole globe, and wholly by half as close again.
const IN_BY = 1.5;
export const comeIn = zoom => clamp01((zoom - 1) / (IN_BY - 1));
// How far a lean deepens and eases, and how fast, each ring that far out of
// step with the last.
const NOD = 0.12, NOD_PACE = 0.21, NOD_APART = 2;
// A leaning ring as it stands `seconds` into the motion, `open` of its lean
// taken up (0 flat, 1 whole). Held still from the start (`still`), a pair stands
// on the line its ring leans about and two pairs either side of it, where the
// world hides none of them: there it would hide them for good.
export function pose(ring, seconds, open, still = false) {
  const lean = ring.lean * open * (1 + NOD * Math.sin(NOD_PACE * seconds + NOD_APART * LEANING.indexOf(ring))), way = ring.way + ring.roll * seconds;
  const turned = still ? way - ring.from * RAD + (ring.pairs.length > 1 ? Math.PI / (2 * ring.pairs.length) : 0) : ring.pace * seconds;
  return { way, turned, cl: Math.cos(lean), sl: Math.sin(lean), cw: Math.cos(way), sw: Math.sin(way) };
}
// A point of it, `from` radians round from the line it leans about: across, up
// the page and toward the reader, in the ring's own radii.
export function onRing({ cl, sl, cw, sw }, from, out) {
  const x = Math.cos(from), y = Math.sin(from);
  out[0] = x * cw - y * cl * sw; out[1] = x * sw + y * cl * cw; out[2] = y * sl;
  return out;
}
// A plane's place on it, so.
export const planeAt = (p, { at }, out) => onRing(p, at + p.turned - p.way, out);
// Whether the world, a disc one across to a ring's `radius`, hides a point.
export const behind = ([x, y, z], radius) => z < 0 && Math.hypot(x, y) * radius < 1;
// The arcs of a ring in sight, by that angle: the near half whole, and of the
// far half what stands outside the world's disc, which it goes behind where
// its foreshortened radius is the disc's.
export function arcs({ sl }, radius) {
  const s = Math.sqrt(1 - radius ** -2) / Math.max(sl, 1e-9);
  const far = s >= 1 ? [[Math.PI, TURN]] : [[Math.PI, Math.PI + Math.asin(s)], [TURN - Math.asin(s), TURN]];
  return { near: [[0, Math.PI]], far };
}

// The rings in words, for whoever can't see them: Chat's sentence, its planes
// read from the table, so the two can't disagree.
export function inWords() {
  const [nearest, next, widest] = LEANING.map(({ pairs }) => pairs.map(pair => pair.map(name => name.replace(/^The /, 'the '))));
  return `Three leaning rings about the world carry planes that face each other across it: ${nearest[0].join(' and ')} on the nearest; on the next, ${next.map(pair => pair.join(' facing ')).join(' and ')}; and ${widest[0].join(' and ')} on the widest.`;
}

// Every name lettered here, and as what.
export const LETTERED = [...LEANING.flatMap(r => r.planes.map(({ name }) => ({ text: name, kind: 'plane' }))), ...FLAT.map(({ name }) => ({ text: name, kind: 'ring' }))];
