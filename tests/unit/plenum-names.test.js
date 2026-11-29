// Unit tests for how the Plenum places its names (placeNames in
// src/euphonia/euphonia.plenum.js). The Plenum turns all the time, so each
// name is placed again every frame; these check that a name stays put while
// it can, and moves only a little when it can't.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { placeNames } from '../../src/euphonia/euphonia.plenum.js';

// A plain frame: a 1000 x 1000 window with the world far off it, so only the
// names themselves get in each other's way. Device pixels equal CSS pixels.
const FRAME = { w: 1000, h: 1000, cx: -1e6, cy: -1e6, clear: 0, gap: 10, edge: 0, dpr: 1 };
const SIZES = { road: { w: 100, h: 20 }, realm: { w: 60, h: 20 } };
const size = n => SIZES[n.kind];

// A road running level across the window at y = 300; its name may stand by
// any point along it, the middle (x = 500) first, as the Plenum's are ordered.
const xs = Array.from({ length: 201 }, (_, i) => 300 + 2 * i).sort((a, b) => Math.abs(a - 500) - Math.abs(b - 500));
const road = { text: 'The Road', kind: 'road', anchors: Float64Array.from(xs.flatMap(x => [x, 300])) };
// A realm, placed before the road, whose name lands where the road's stood.
const realm = { text: 'A Realm', kind: 'realm', anchors: Float64Array.of(520, 300) };

const centre = b => [(b.l + b.r) / 2, (b.t + b.b) / 2];
const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

describe('the Plenum\'s names', () => {
  test('a name alone stands by the middle of its road, to the right', () => {
    const { box } = placeNames([road], FRAME, size).get('The Road');
    expect([box.l, box.ax]).toEqual([510, 500]);
  });

  test('a name keeps its place while that stays clear, moving with its road', () => {
    const kept = new Map();
    placeNames([road], FRAME, size, kept);
    // The whole road moves 7 px down: the name moves with it, no more.
    const moved = { ...road, anchors: road.anchors.map((v, i) => (i % 2 ? v + 7 : v)) };
    const { box } = placeNames([moved], FRAME, size, kept).get('The Road');
    expect([box.l, box.t]).toEqual([510, 297]);
  });

  test('a name whose place is taken moves less than its own width', () => {
    const kept = new Map();
    const before = centre(placeNames([road], FRAME, size, kept).get('The Road').box);
    const placed = placeNames([realm, road], FRAME, size, kept);
    const after = placed.get('The Road').box;
    expect(overlap(after, placed.get('A Realm').box)).toBe(false);
    // The old rule took the first clear place in its order of preference,
    // across its point (120 px here); the nearest clear place is closer.
    expect(Math.hypot(centre(after)[0] - before[0], centre(after)[1] - before[1])).toBeLessThan(SIZES.road.w);
  });
});
