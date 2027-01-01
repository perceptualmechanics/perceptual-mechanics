// The inner planes about the world (src/euphonia/euphonia.armillary.js): each
// straight across from its opposite whatever the moment, what lies before the
// world told from what lies behind it, and none hidden for good where the
// reader has asked for less motion.
import { describe, test, expect } from 'vitest';
import { LEANING, FLAT, TURN, pose, onRing, planeAt, behind, arcs, comeIn, inWords } from '../../src/euphonia/euphonia.armillary.js';

// An hour of it, at moments that share no beat with its turns, and the jump's
// stages of leaning open.
const MOMENTS = Array.from({ length: 400 }, (_, i) => 9.07 * i), OPENS = [0, 0.3, 1];
const place = (ring, p, name) => planeAt(p, ring.planes.find(plane => plane.name === name), [0, 0, 0]);
const OPPOSITES = [['The Hidden', 'The Ghostlands'], ['Fire', 'Water'], ['Air', 'Earth'], ['Positive Energy', 'Negative Energy']];
const ringOf = name => LEANING.find(ring => ring.planes.some(plane => plane.name === name));

describe('the planes about the world', () => {
  test.each(OPPOSITES)('%s is straight across from %s at every moment', (a, b) => {
    const ring = ringOf(a);
    expect(ringOf(b)).toBe(ring);
    for (const still of [false, true]) for (const open of OPENS) for (const t of MOMENTS) {
      const p = pose(ring, t, open, still), one = place(ring, p, a), other = place(ring, p, b);
      for (let c = 0; c < 3; c++) expect(one[c] + other[c]).toBeCloseTo(0, 9);
      expect(Math.hypot(...one)).toBeCloseTo(1, 9);
    }
  });

  test('the elements go Fire, Air, Water, Earth round their ring, a quarter apart', () => {
    const { planes } = ringOf('Fire');
    expect(planes.map(p => p.name)).toEqual(['Fire', 'Air', 'Water', 'Earth']);
    planes.forEach((p, i) => { if (i) expect(planes[i - 1].at - p.at).toBeCloseTo(TURN / 4, 9); });
  });

  test('they lie flat as it opens, and lean once it has jumped', () => {
    for (const ring of LEANING) {
      for (const plane of ring.planes) expect(planeAt(pose(ring, 0, 0), plane, [0, 0, 0])[2]).toBeCloseTo(0, 9);
      expect(pose(ring, 0, 1).sl).toBeGreaterThan(0.8);
    }
  });

  test('a ring is drawn where it can be seen: before the world whole, and behind it nowhere', () => {
    let cut = 0;
    for (const ring of LEANING) for (const open of OPENS) for (const t of MOMENTS) {
      const p = pose(ring, t, open), { near, far } = arcs(p, ring.radius), drawn = a => [...near, ...far].some(([from, to]) => a >= from && a <= to);
      if (far.length > 1) cut++;
      for (let i = 0; i < 90; i++) {
        // Between the steps the arcs' own ends fall on.
        const a = TURN * (i + 0.5) / 90, spot = onRing(p, a, [0, 0, 0]);
        // At the world's very edge either answer is right.
        if (Math.abs(Math.hypot(spot[0], spot[1]) * ring.radius - 1) < 1e-6) continue;
        expect(drawn(a)).toBe(!behind(spot, ring.radius));
        if (a < Math.PI) expect(spot[2]).toBeGreaterThanOrEqual(0); else expect(spot[2]).toBeLessThanOrEqual(0);
      }
    }
    expect(cut).toBeGreaterThan(100);
  });

  test('every plane goes behind the world and comes out again, and held still none is behind it', () => {
    for (const ring of LEANING) for (const plane of ring.planes) {
      const hidden = MOMENTS.filter(t => behind(planeAt(pose(ring, t, 1), plane, [0, 0, 0]), ring.radius)).length;
      expect(hidden).toBeGreaterThan(0);
      expect(hidden).toBeLessThan(MOMENTS.length / 2);
      expect(behind(planeAt(pose(ring, 0, 1, true), plane, [0, 0, 0]), ring.radius)).toBe(false);
    }
  });

  test('they stay away from the whole globe, and the rings stand apart', () => {
    expect(comeIn(1)).toBe(0); expect(comeIn(1.25)).toBeCloseTo(0.5, 9); expect(comeIn(3)).toBe(1);
    LEANING.forEach((ring, i) => expect(ring.radius).toBeGreaterThan(i ? LEANING[i - 1].radius : 1));
    expect(FLAT.find(f => f.name === 'The Deep Ethereal').layer).toBe('The Earth Ends');
  });

  test("said in Chat's words, pair by pair", () => {
    expect(inWords()).toBe('Three leaning rings about the world carry planes that face each other across it: the Hidden and the Ghostlands on the nearest; on the next, Fire facing Water and Air facing Earth; and Positive Energy and Negative Energy on the widest.');
  });
});
