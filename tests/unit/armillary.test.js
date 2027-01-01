// The inner planes' orbits about the world (src/euphonia/euphonia.armillary.js):
// where the Plenum's equation puts them, moving as Kepler's laws have it, each
// plane straight across from its opposite whatever the moment, what lies before
// the world told from what lies behind it, and all of them in sight where the
// reader has asked for less motion.
import { describe, test, expect } from 'vitest';
import { ORBITS, FLAT, TURN, DEGREE, ORBIT_PACE, LINES, GLOW_PX, GLOW_NEAR, CORE, axesOf, framesOf, momentOf, placeOf, outAt, yearOf, fitOf, sideOf, trailOf, comeIn, inWords } from '../../src/euphonia/euphonia.armillary.js';
import { createMotion, HOLD_S, WIND_S, SURGE_S } from '../../src/euphonia/euphonia.plenum.motion.js';
import { plenumRows, surface, flat, dot, within, setNames, nameFrame, BEFORE, BESIDE, HIDDEN, FLAT_STAGE_S } from '../../src/euphonia/euphonia.plenum.js';
import { windowFrame, nameSize, HOME_WINDOWS, REM } from '../../scripts/euphonia-plenum.mjs';

// An hour of it, every nine seconds or so, at moments that share no beat with
// its turns, with the globe turned and tilted as the reader might; and the
// jump's stages of opening.
const EYE = Math.PI / 4, OPENS = [0, 0.3, 1], STEP = 9.07;
const motion = createMotion(1);
motion.step(HOLD_S); motion.step(WIND_S); motion.step(20 * SURGE_S);
const HOUR = Array.from({ length: 400 }, (_, i) => { motion.step(STEP); return { seconds: motion.seconds, rows: motion.rows(i * 0.37, EYE + 0.7 * Math.sin(i), 0, ORBIT_PACE) }; });
const standing = ({ rows, seconds }, open = 1) => {
  const frames = framesOf(rows, open);
  return new Map(ORBITS.flatMap((orbit, i) => { const moment = momentOf(orbit, seconds); return orbit.planes.map(plane => [plane.name, placeOf(orbit, frames[i], moment, plane, moment.past, [0, 0, 0])]); }));
};
const length = v => Math.hypot(...v), dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const OPPOSITES = [['The Hidden', 'The Ghostlands'], ['Fire', 'Water'], ['Air', 'Earth'], ['Positive Energy', 'Negative Energy']];
const ELEMENTS = ['Fire', 'Air', 'Water', 'Earth'];

describe('the orbits\' planes', () => {
  test('are where the Plenum\'s own surface runs to, far out', () => {
    // Far from the middle the 1 in z1^6 + z2^6 = 1 is as good as 0, so every
    // patch lies along one of the six planes: an orbit's, or its opposite's,
    // which z1 turned about gives.
    const S = surface(DEGREE), planes = LINES.flatMap(line => [line, line.map(([a, b, c, d]) => [-a, -b, c, d])]), met = new Set();
    for (let k1 = 0; k1 < DEGREE; k1++) for (let k2 = 0; k2 < DEGREE; k2++) for (const a of [0.3, 0.8, 1.3]) for (const b of [-6, 6]) {
      const p = flat(S.point(k1, k2, a, b)), off = planes.map(line => Math.hypot(...line.reduce((left, d) => left.map((v, i) => v - dot(p, d) * d[i]), p)) / Math.hypot(...p)), least = Math.min(...off);
      expect(least).toBeLessThan(1e-4);
      met.add(off.indexOf(least));
    }
    expect(met.size).toBe(DEGREE);
  });

  test('stand 60 degrees apart at every moment, and share the other half of their turn', () => {
    for (const { rows } of HOUR) {
      const axes = axesOf(rows), same = axesOf(rows, 1);
      axes.forEach((n, i) => {
        expect(length(n)).toBeCloseTo(1, 9);
        expect(Math.abs(dot3(n, axes[(i + 1) % 3]))).toBeCloseTo(0.5, 9);
        for (let c = 0; c < 3; c++) expect(same[i][c]).toBeCloseTo(same[0][c], 9);
      });
    }
  });

  test('turn rigidly with the surface: the globe\'s turn turns them by as much', () => {
    const [a, b] = [0, 0.4].map(turn => axesOf(plenumRows(turn, Math.PI / 2)));
    a.forEach((n, i) => {
      expect(b[i][2]).toBeCloseTo(n[2], 9);
      expect(n[0] * Math.cos(0.4) - n[1] * Math.sin(0.4)).toBeCloseTo(b[i][0], 9);
    });
  });

  test('turn at a quarter of the Plenum\'s pace', () => {
    // The same rows as a Plenum whose clock has run a quarter as long.
    const fast = createMotion(1), slow = createMotion(1);
    for (const m of [fast, slow]) { m.step(HOLD_S); m.step(WIND_S); m.step(40 * SURGE_S); }
    fast.step(1000);
    while (slow.seconds < fast.seconds / 4) slow.step(Math.min(1, fast.seconds / 4 - slow.seconds + 1e-12));
    const a = fast.rows(0.3, EYE, 0, ORBIT_PACE), b = slow.rows(0.3, EYE);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) expect(a[r][c]).toBeCloseTo(b[r][c], 6);
  });

  test('lie flat as it opens, tilt without a jump, and all go round one way as the Wheel is seen', () => {
    const rows = plenumRows(0);
    for (const [u, v] of framesOf(rows, 0)) { expect(u[2]).toBeCloseTo(0, 9); expect(v[2]).toBeCloseTo(0, 9); expect(u[0] * v[1] - u[1] * v[0]).toBeCloseTo(1, 9); }
    for (const [, , z] of axesOf(plenumRows(0, Math.PI / 2))) expect(z).toBeGreaterThan(0.4);
    let was = framesOf(rows, 0);
    for (let i = 1; i <= 100; i++) {
      const now = framesOf(rows, i / 100);
      now.forEach((frame, k) => frame.forEach((v, j) => { expect(length(v)).toBeCloseTo(1, 9); expect(length(v.map((x, c) => x - was[k][j][c]))).toBeLessThan(Math.PI / 100 + 1e-9); }));
      was = now;
    }
  });

  test('flattening from any moment of the hour, they come to the Wheel flat and never jump', () => {
    const m = createMotion(1), frames = Math.round(FLAT_STAGE_S * 60);
    m.step(HOLD_S); m.step(WIND_S);
    for (let i = 0; i < 100; i++) {
      m.step(37.3);
      let was = framesOf(m.rows(i, EYE, 0, ORBIT_PACE), 1), most = 0;
      for (let f = 1; f <= frames; f++) {
        const t = f / frames, s = t * t * (3 - 2 * t), now = framesOf(m.rows(i, EYE, s, ORBIT_PACE), 1 - s);
        // Once they've faded to a tenth, nobody sees which way they go.
        if (1 - t > 0.1) now.forEach((frame, k) => frame.forEach((v, j) => { most = Math.max(most, length(v.map((x, c) => x - was[k][j][c]))); }));
        was = now;
      }
      for (const [u, v] of was) { expect(u[2]).toBeCloseTo(0, 9); expect(v[2]).toBeCloseTo(0, 9); }
      expect(most).toBeLessThan(0.6);
    }
  });
});

describe('the planes on them', () => {
  test.each(OPPOSITES)('%s is straight across from %s, and as far, at every moment', (a, b) => {
    for (const open of OPENS) for (const at of HOUR) {
      const all = standing(at, open), one = all.get(a), other = all.get(b);
      for (let c = 0; c < 3; c++) expect(one[c] + other[c]).toBeCloseTo(0, 9);
      expect(length(one)).toBeGreaterThan(1);
    }
  });

  test('the elements go Fire, Air, Water, Earth round their orbit, a quarter apart', () => {
    expect(ORBITS[1].planes.map(p => p.name)).toEqual(ELEMENTS);
    for (const at of HOUR) {
      const all = standing(at);
      ELEMENTS.forEach((name, i) => { const p = all.get(name), q = all.get(ELEMENTS[(i + 1) % 4]); expect(dot3(p, q) / length(p) / length(q)).toBeCloseTo(0, 9); });
    }
  });

  test('equal areas in equal times, the nearest speeding them', () => {
    for (const orbit of ORBITS) {
      const year = yearOf(orbit), n = 4008, slice = Math.PI * orbit.size ** 2 * Math.sqrt(1 - orbit.stretch ** 2) / 12, areas = [];
      for (let part = 0; part < 12; part++) {
        let area = 0;
        for (let i = 0; i < n / 12; i++) {
          const t = s => momentOf(orbit, year * (part + s / (n / 12)) / 12).past, p = t(i), q = t(i + 1), r = outAt(orbit, (p + q) / 2);
          expect(q).toBeGreaterThan(p);
          area += r * r * (q - p) / 2;
        }
        areas.push(area);
      }
      for (const area of areas) expect(area / slice).toBeCloseTo(1, 4);
    }
  });

  test('once round in a year, and the years go as the 3/2 power of the sizes', () => {
    for (const orbit of ORBITS) {
      const year = yearOf(orbit);
      expect(momentOf(orbit, 7 + year).past - momentOf(orbit, 7).past).toBeCloseTo(TURN, 9);
      expect(year ** 2 / orbit.size ** 3).toBeCloseTo(yearOf(ORBITS[0]) ** 2 / ORBITS[0].size ** 3, 9);
    }
    expect(ORBITS.map(o => Math.round(yearOf(o)))).toEqual([36, 45, 51]);
  });

  test('near together and far together, as far as the stretch says', () => {
    for (const orbit of ORBITS) {
      const far = Array.from({ length: 2000 }, (_, i) => momentOf(orbit, yearOf(orbit) * i / 2000)), out = far.map(m => outAt(orbit, m.past));
      expect(Math.min(...out)).toBeCloseTo(orbit.size * (1 - orbit.stretch), 4);
      expect(Math.max(...out)).toBeCloseTo(orbit.size * (1 + orbit.stretch), 4);
      far.forEach((m, i) => expect(out[i]).toBeCloseTo(orbit.size * (1 + orbit.stretch * m.far), 9));
    }
  });
});

describe('about the world, in a window', () => {
  const ZOOM = 1.5, sized = ([W, H], zoom = ZOOM) => { const f = windowFrame(W, H, 1, 0.2), disc = f.view.k * f.origin * zoom; return { W, H, disc, room: Math.min(W, H) / 2, fit: fitOf(disc, Math.min(W, H) / 2, 1) }; };

  test('no plane\'s light touches the world, at any size of window or zoom', () => {
    for (const window of [...HOME_WINDOWS, [1920, 960], [768, 900], [320, 500]]) for (const zoom of [ZOOM, 2, 3, 8]) {
      const { disc, fit } = sized(window, zoom);
      for (const at of HOUR) {
        const all = standing(at);
        for (const [i, orbit] of ORBITS.entries()) for (const { name } of orbit.planes) {
          const p = all.get(name), heart = CORE * GLOW_PX * (1 - orbit.swell * momentOf(orbit, at.seconds).far);
          expect(length(p) * fit * disc - heart, `${name} at ${window}, ${zoom}, orbit ${i}`).toBeGreaterThan(disc - 1e-6);
        }
      }
    }
  });

  test('once they have come in, none leaves the window, nor goes dark in the fade at its edge', () => {
    // An hour from the opening, twice a second, the globe as it stands at home.
    const at = createMotion(1), windows = [...HOME_WINDOWS, [320, 568], [768, 900], [1440, 705], [1920, 856], [1920, 885], [1920, 960]].map(w => ({ ...sized(w), least: 1 }));
    at.step(HOLD_S); at.step(WIND_S);
    for (let i = 0; i < 7200; i++) {
      at.step(0.5);
      for (const [x, y] of standing({ rows: at.rows(0, EYE, 0, ORBIT_PACE), seconds: at.seconds }).values())
        for (const w of windows) w.least = Math.min(w.least, within(w.W / 2 + x * w.fit * w.disc, w.H / 2 - y * w.fit * w.disc, w.W, w.H));
    }
    // The taller the window, the more of it the world fills, and past 900 or so
    // the nearest, held clear of the world, lets the orbits draw in no further.
    for (const { W, H, least } of windows) expect(least, `${W} x ${H}`).toBeGreaterThan(H > 900 ? 0.25 : 0.3);
    expect(sized([1440, 676]).fit).toBeLessThan(1); expect(sized([390, 669]).fit).toBe(1);
  });

  test('a trail is drawn where it can be seen: before the world whole, behind it nowhere, back to the next plane', () => {
    let cut = 0, points = 0;
    for (const open of OPENS) for (const at of HOUR.filter((_, i) => i % 4 === 0)) {
      const frames = framesOf(at.rows, open), all = standing(at, open);
      ORBITS.forEach((orbit, i) => orbit.planes.forEach((plane, k) => {
        const moment = momentOf(orbit, at.seconds), parts = [];
        trailOf(orbit, frames[i], moment, plane, 1, side => parts.push({ side, pts: [] }), (...p) => parts.at(-1).pts.push(p));
        if (parts.length > 1) cut++;
        let drawn = 0;
        for (const { side, pts } of parts) {
          expect(side).not.toBe(HIDDEN);
          for (const [x, y, z] of pts) {
            points++;
            if (side === BEFORE) expect(z).toBeGreaterThan(-1e-4);
            else { expect(z).toBeLessThan(1e-4); expect(Math.hypot(x, y)).toBeGreaterThan(1 - 1e-4); }
          }
          for (let j = 1; j < pts.length; j++) expect(pts[j][3]).toBeLessThan(pts[j - 1][3]);
          drawn += pts[0][3] - pts.at(-1)[3];
        }
        // All of it that the world doesn't hide, counted another way.
        let seen = 0;
        const span = TURN / orbit.planes.length, N = 720;
        for (let j = 0; j < N; j++) if (sideOf(...placeOf(orbit, frames[i], moment, plane, moment.past - span * (j + 0.5) / N, [0, 0, 0])) !== HIDDEN) seen++;
        expect(Math.abs(drawn - seen / N)).toBeLessThan(4 / N);
        // It starts at the plane and ends where the next on its orbit is.
        const own = all.get(plane.name), next = all.get(orbit.planes[(k + 1) % orbit.planes.length].name);
        if (sideOf(...own) !== HIDDEN) expect(length(parts[0].pts[0].slice(0, 3).map((v, c) => v - own[c]))).toBeLessThan(1e-9);
        if (sideOf(...next) !== HIDDEN) expect(Math.hypot(...parts.at(-1).pts.at(-1).slice(0, 3)) / length(next)).toBeGreaterThan(0.7);
      }));
    }
    expect(cut).toBeGreaterThan(100); expect(points).toBeGreaterThan(10000);
  });

  test('sides: the near half before the world, the far half behind its disc or beside it', () => {
    expect([sideOf(0, 0, 1.2), sideOf(1.5, 0, 0.1), sideOf(0.5, 0, -1), sideOf(1.5, 0, -0.1)]).toEqual([BEFORE, BEFORE, HIDDEN, BESIDE]);
  });

  test('every plane goes behind the world and comes out again', () => {
    const hidden = new Map();
    for (const at of HOUR) for (const [name, p] of standing(at)) hidden.set(name, (hidden.get(name) ?? 0) + (sideOf(...p) === HIDDEN));
    for (const n of hidden.values()) { expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(HOUR.length / 2); }
  });

  test('held still, all eight are in sight, clear of the world and of one another, every name whole', () => {
    const still = createMotion(1);
    still.rest(true);
    for (const window of [...HOME_WINDOWS, [1920, 960]]) {
      const { W, H, disc, fit } = sized(window), at = { rows: still.rows(0, EYE, 0, ORBIT_PACE), seconds: still.seconds };
      const lights = ORBITS.flatMap(orbit => orbit.planes.map(({ name }) => {
        const [x, y, z] = standing(at, still.look).get(name).map(v => v * fit * disc);
        return { name, x, y, z, heart: CORE * (GLOW_PX + GLOW_NEAR * z / fit / disc / orbit.size) * (1 - orbit.swell * momentOf(orbit, 0).far) };
      }));
      lights.forEach((p, i) => {
        expect(sideOf(p.x / disc, p.y / disc, p.z), p.name).not.toBe(HIDDEN);
        if (p.z < 0) expect(Math.hypot(p.x, p.y) - p.heart, p.name).toBeGreaterThan(disc);
        expect(Math.abs(p.x)).toBeLessThan(W / 2); expect(Math.abs(p.y)).toBeLessThan(H / 2);
        for (const q of lights.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y), `${p.name} and ${q.name}`).toBeGreaterThan(20);
      });
      // And flat, as they open from the same moment.
      const { view } = windowFrame(W, H, 1, 0.2), named = open => [...standing(at, open)].map(([text, [x, y, z]]) => ({ text, kind: 'plane', where: BEFORE, near: 2 + z, mark: CORE * GLOW_PX, anchors: [W / 2 + x * fit * disc, H / 2 - y * fit * disc] }));
      for (const open of [0, 1]) for (const n of setNames(named(open), nameFrame(W, H, { ...view, k: view.k * ZOOM }, REM, 1), nameSize(1))) expect(n.alpha, `${n.text} at ${window}, ${open ? 'tilted' : 'flat'}`).toBe(1);
    }
  });
});

describe('with the map', () => {
  test('they stay away from the whole globe, and the orbits stand apart', () => {
    expect(comeIn(1)).toBe(0); expect(comeIn(1.25)).toBeCloseTo(0.5, 9); expect(comeIn(3)).toBe(1);
    ORBITS.forEach((orbit, i) => expect(orbit.size).toBeGreaterThan(i ? ORBITS[i - 1].size : 1));
    expect(FLAT.find(f => f.name === 'The Deep Ethereal').layer).toBe('The Earth Ends');
  });

  test("said in Chat's words, pair by pair", () => {
    expect(inWords()).toBe('Three tilted orbits about the world carry planes that stand straight across it from each other: the Hidden and the Ghostlands on the nearest; on the next, Fire facing Water and Air facing Earth; and Positive Energy and Negative Energy on the widest.');
  });
});
