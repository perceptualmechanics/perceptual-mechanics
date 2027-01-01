// Unit tests for how the Plenum sets its names (setNames in
// src/euphonia/euphonia.plenum.js). The Plenum turns all the time, so each
// name is set every frame: by its point alone, never searched for, so it
// rides that point and can't step from place to place; where names meet, the
// farther fades instead of moving.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { setNames, uncovered, ringPlaces, setRings, NAME_FADE, BEFORE, BESIDE } from '../../src/euphonia/euphonia.plenum.js';

// A 1000 x 1000 window, the world at its centre with nothing to keep clear
// of, a gap of 10 and no margin at the edge. Device pixels equal CSS pixels.
const FRAME = { w: 1000, h: 1000, cx: 500, cy: 500, clear: 0, gap: 10, edge: 0 };
const size = () => ({ w: 100, h: 20 });
const name = (text, x, y, where = BESIDE) => ({ text, kind: 'realm', where, anchors: Float64Array.of(x, y) });
const set = (names, frame = FRAME) => new Map(setNames(names, frame, size).map(n => [n.text, n]));
const centre = b => [(b.l + b.r) / 2, (b.t + b.b) / 2];
const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

describe('the Plenum\'s names', () => {
  test('a name stands out from the world through its point, a gap clear of it', () => {
    // Right of the world, its box starts a gap past its point; above it, it
    // ends a gap short of it.
    expect(set([name('East', 800, 500)]).get('East').box).toMatchObject({ l: 810, t: 490 });
    expect(set([name('North', 500, 200)]).get('North').box).toMatchObject({ l: 450, b: 190 });
  });

  test('it rides its point: on the ray from the world through it, moving as little as its point does', () => {
    const before = set([name('East', 800, 500)]).get('East').box, after = set([name('East', 800, 507)]).get('East').box;
    // Its middle stays on the ray through the point, so it turns with it.
    const [x, y] = centre(after);
    expect((x - 500) * (507 - 500) - (y - 500) * (800 - 500)).toBeCloseTo(0, 6);
    // 7 px at 300 out turns the ray by 1.34°; the name, 60 px further out,
    // moves 7 × 360 / 300 = 8.4 px with it, never by a step.
    expect(Math.hypot(...centre(after).map((v, i) => v - centre(before)[i]))).toBeCloseTo(8.4, 1);
  });

  test('one passing before the world\'s middle comes in over its point, and isn\'t swung round it', () => {
    // 2 px wide of the middle, where the ray turns half round in a few px.
    const clear = { ...FRAME, clear: 200 }, at = x => centre(set([name('Over', x, 498, BEFORE)], clear).get('Over').box);
    let most = 0;
    for (let x = 400; x < 600; x++) most = Math.max(most, Math.hypot(...at(x + 1).map((v, i) => v - at(x)[i])));
    expect(most).toBeLessThan(3);
    // Well clear of it, it stands out from its point as any other does.
    expect(at(620)[0]).toBeGreaterThan(620 + 50);
  });

  test('where two meet, the later fades by how much of it the earlier covers, and moves for neither', () => {
    const a = name('A', 800, 500);
    // The same point: wholly covered, it's gone.
    expect(set([a, name('B', 800, 500)]).get('B').alpha).toBe(0);
    // Partly covered, it's drawn at 1 − covered share / NAME_FADE, in the
    // place it has alone.
    const got = set([a, name('B', 800, 515)]), b = got.get('B'), share = overlap(got.get('A').box, b.box) / 2000;
    expect(share).toBeGreaterThan(0);
    expect(b.alpha).toBeCloseTo(1 - share / NAME_FADE, 9);
    expect(b.box).toEqual(set([name('B', 800, 515)]).get('B').box);
  });

  test('a name at half strength or more covers wholly; one fainter, by twice its strength; one gone, not at all', () => {
    // C partly under A, then B partly under C alone.
    const got = set([name('A', 800, 500), name('C', 800, 516), name('B', 800, 530)]), [c, b] = [got.get('C'), got.get('B')];
    const cover = overlap(c.box, b.box) / 2000;
    expect(overlap(got.get('A').box, b.box)).toBe(0);
    expect(cover).toBeGreaterThan(0);
    // C is faded a little, but still at more than half strength: it covers B wholly.
    expect(c.alpha).toBeGreaterThan(0.5);
    expect(c.alpha).toBeLessThan(1);
    expect(b.alpha).toBeCloseTo(Math.max(0, 1 - Math.min(1, 2 * c.alpha) * cover / NAME_FADE), 9);
    // And C wholly under A covers nothing.
    const gone = set([name('A', 800, 500), name('C', 800, 500), name('B', 800, 516)]);
    expect(gone.get('C').alpha).toBe(0);
    expect(gone.get('B').alpha).toBeCloseTo(1 - overlap(gone.get('A').box, gone.get('B').box) / 2000 / NAME_FADE, 9);
  });

  test('a name is held inside the window', () => {
    expect(set([name('Edge', 960, 500)]).get('Edge').box.r).toBe(1000);
  });

  test('beside the world it keeps clear of the mount; held in over it, it fades, and before the world it stands by its point', () => {
    const mount = { ...FRAME, clear: 300 }, at = (where, x = 700) => set([name('N', x, 500, where)], mount).get('N');
    // A point 200 out stands its name past the mount's 300.
    expect(at(BESIDE).box.l).toBe(800);
    expect(at(BESIDE).alpha).toBe(1);
    expect(at(BEFORE).box.l).toBe(710);
    // In a window too narrow to clear the mount, it's held in over it and
    // fades: 20 px under, two gaps (20) in, it's gone.
    const narrow = { ...mount, w: 760, cx: 380 }, held = set([name('N', 580, 500)], narrow).get('N');
    expect([held.box.l, held.box.r]).toEqual([660, 760]);
    expect(held.alpha).toBe(0);
  });

  test('where two meet, the nearer the reader stays, whichever comes first', () => {
    const far = { ...name('Far', 800, 500), near: 1 }, close = { ...name('Close', 800, 500), near: 2 };
    for (const names of [[far, close], [close, far]]) expect([...set(names)].map(([t, n]) => [t, n.alpha])).toEqual([['Close', 1], ['Far', 0]]);
  });

  test('one marked always shows whatever covers it, and the map\'s own names come before the rest', () => {
    const held = { ...name('Held', 800, 500), near: 0, always: true }, close = { ...name('Close', 800, 500), near: 2 };
    expect(set([close, held]).get('Held').alpha).toBe(1);
    const taken = [{ l: 810, t: 490, r: 910, b: 510 }];
    expect(setNames([close], FRAME, size, taken)[0].alpha).toBe(0);
    expect(setNames([held], FRAME, size, taken)[0].alpha).toBe(1);
  });

  test('an earth end stands clear of its mark, and a name whose point leaves the window goes with it', () => {
    expect(set([{ ...name('End', 800, 500, BEFORE), mark: 3 }]).get('End').box.l).toBe(813);
    // Ten past the edge, half of two gaps, it's half there; two gaps past, gone.
    expect(set([name('Leaving', 1010, 500)]).get('Leaving').alpha).toBeCloseTo(0.5, 9);
    expect(set([name('Left', 1020, 500)]).get('Left').alpha).toBe(0);
  });

  test('a name set aslant is covered letter by letter, not by the box about it', () => {
    const cell = (x, y) => ({ l: x, t: y, r: x + 10, b: y + 10 }), slant = [cell(0, 0), cell(10, 10), cell(20, 20), cell(30, 30)];
    // In the corner the slant leaves empty.
    expect(uncovered(slant, [{ box: cell(30, 0), alpha: 1 }])).toBe(1);
    expect(uncovered(slant, [{ box: cell(0, 0), alpha: 1 }])).toBe(0);
  });

  test('a name out of sight isn\'t set', () => {
    expect(set([name('Hidden', NaN, NaN)]).size).toBe(0);
  });
});

// Four rings about the globe, 40 apart: room for a line of type on each.
describe("the boundary's names on their rings", () => {
  const EM = 10, axes = i => [200 + 40 * i, 200 + 40 * i], glyphs = text => [...text].map(() => 5);
  const window = { w: 1000, h: 1000, cx: 500, cy: 500 };
  const place = (rings, axesOf = axes) => ringPlaces(rings, window, axesOf, glyphs, EM, 1);
  const RINGS = [{ group: 'The Echoes', ring: 0, planes: ['The Hidden', 'The Ghostlands'] }, { group: 'The Crossings', ring: 1, planes: ['The Astral'] }];
  const upperLeft = run => run.every(g => g.x < 500 + 1 && g.y < 500 + 1);

  test('each stands on its own ring, over its upper left, reading left to right', () => {
    const set = setRings(place(RINGS), []);
    expect(set.map(n => n.alpha)).toEqual([1, 1]);
    set.forEach(({ run }, i) => {
      expect(upperLeft(run)).toBe(true);
      for (const g of run) expect(Math.hypot(g.x - 500, g.y - 500)).toBeCloseTo(axes(i)[0] + 1.5, 9);
      run.slice(1).forEach((g, j) => expect(g.x).toBeGreaterThan(run[j].x));
      // Spaced along the ring as the type is, a glyph's width apart.
      run.slice(1).forEach((g, j) => expect(Math.hypot(g.x - run[j].x, g.y - run[j].y)).toBeCloseTo(5, 1));
    });
  });

  test('its planes are named where the arc holds them, and the group where it doesn\'t', () => {
    expect(place(RINGS)[0].text).toBe('The Hidden\u2003\u2003The Ghostlands');
    const many = [{ ...RINGS[0], planes: Array(12).fill('The Ghostlands') }];
    expect(place(many)[0].text).toBe('The Echoes');
  });

  test('a ring too thin for the type isn\'t lettered, nor one outside the window', () => {
    expect(place(RINGS, i => [200 + 4 * i, 200 + 4 * i])).toEqual([]);
    expect(place(RINGS, i => [900 + 40 * i, 900 + 40 * i])).toEqual([]);
  });

  test('one a nearer name covers moves along its ring to a clear place, a share of the way at a time, and stays', () => {
    const places = place(RINGS.slice(1)), stood = new Map(), [first] = setRings(places, [], stood), box = first.run[4].box;
    const over = [{ box: { l: box.l - 20, t: box.t - 20, r: box.r + 20, b: box.b + 20 }, alpha: 1 }], from = stood.get('The Crossings').bearing;
    setRings(places, over, stood, 0.1);
    const { to, bearing } = stood.get('The Crossings');
    expect(to).not.toBe(from); expect(Math.sign(bearing - from)).toBe(Math.sign(to - from)); expect(Math.abs(bearing - from)).toBeLessThan(Math.abs(to - from) / 2);
    const [there] = setRings(places, over, stood);
    expect(there.alpha).toBe(1);
    setRings(places, [], stood);
    expect(stood.get('The Crossings').to).toBe(to);
  });

  // The whole of the upper left covered, then clear again.
  const everywhere = [{ box: { l: 0, t: 0, r: 1000, b: 1000 }, alpha: 1 }];
  test('one that went comes back only once a place has stayed clear, and not while the globe turns', () => {
    const places = place(RINGS.slice(1)), stood = new Map(), alpha = (over, turned) => setRings(places, over, stood, 0.1, turned)[0].alpha;
    setRings(places, [], stood);
    expect(alpha(everywhere)).toBe(0);
    // Names passing one after another don't blink it.
    for (let i = 0; i < 40; i++) expect(alpha(i % 10 ? [] : everywhere)).toBe(0);
    let waited = 0;
    while (!alpha([]) && waited < 100) waited++;
    expect(waited).toBeGreaterThan(3); expect(waited).toBeLessThan(20);
    expect(alpha(everywhere)).toBe(0);
    for (let i = 0; i < 40; i++) expect(alpha([], true)).toBe(0);
    expect(alpha([])).toBe(1);
  });

  test('where no place is clear it stays and fades', () => {
    const places = place(RINGS.slice(1)), stood = new Map();
    setRings(places, [], stood);
    const from = stood.get('The Crossings').bearing, [n] = setRings(places, [{ box: { l: 0, t: 0, r: 1000, b: 1000 }, alpha: 1 }], stood);
    expect(n.alpha).toBe(0); expect(stood.get('The Crossings').bearing).toBe(from);
  });
});
