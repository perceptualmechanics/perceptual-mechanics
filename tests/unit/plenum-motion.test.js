// Unit tests for how the Plenum moves (src/euphonia/euphonia.plenum.motion.js):
// from the home view, and back to it however long it has run, by way of
// nothing that jumps. Its geometry and its roads are the site's own, and the
// motion is run here by its clock, an hour of it in a few seconds.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { readFileSync } from 'node:fs';
import { describe, test, expect } from 'vitest';
import { createMotion, HOLD_S, EASE_S, SLOW } from '../../src/euphonia/euphonia.plenum.motion.js';
import { plenumRows, plenumGeometry, reachOf, layersOf, endsDepth, earthEnds, plenumNames, setNames, nameFrame, WORLD, FLAT_STAGES, FLAT_STAGE_S } from '../../src/euphonia/euphonia.plenum.js';
import { plenumFound, windowFrame, nameSize, HOME_WINDOWS, REM } from '../../scripts/euphonia-plenum.mjs';
import { wheelOf } from '../../src/euphonia/euphonia.wheel.js';
import { WHEEL_REALMS } from '../../src/euphonia/euphonia.draw.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8')).data;
const FRAME = 1 / 60, EYE = Math.PI / 4, WHEEL = plenumRows(0, Math.PI / 2);
const found = plenumFound(), geo = plenumGeometry(wheelOf(data('wheel'), data('classes')), found), reach = reachOf(geo);
// How far two projections are from each other, at their worst number.
const apart = (a, b) => Math.max(...a.flatMap((row, i) => row.map((v, k) => Math.abs(v - b[i][k]))));
const run = (motion, seconds, dt = FRAME, slow = false) => { for (let t = 0; t < seconds; t += dt) motion.step(dt, slow); return motion; };

describe('the Plenum\'s motion', () => {
  test('it opens on the home view and holds it, then eases in', () => {
    const m = createMotion(reach);
    expect(apart(m.rows(0, EYE), plenumRows(0, EYE))).toBeLessThan(1e-12);
    run(m, HOLD_S - 2 * FRAME);
    expect(apart(m.rows(0, EYE), plenumRows(0, EYE))).toBeLessThan(1e-12);
    expect(m.look).toBe(0);
    // No frame of the ease is a start: each moves it little more than the last.
    let was = m.rows(0, EYE), before = 0, most = 0;
    for (let t = 0; t < EASE_S + 1; t += FRAME) {
      m.step(FRAME);
      const now = m.rows(0, EYE), moved = apart(now, was);
      most = Math.max(most, moved - before); before = moved; was = now;
    }
    expect(m.look).toBe(1);
    expect(before).toBeGreaterThan(1e-3);
    expect(most).toBeLessThan(5e-4);
  });

  test('the globe\'s own turn still turns it, at rest as it always did', () => {
    for (const spin of [-3, 0.3, 2]) expect(apart(createMotion(reach).rows(spin, 0.9), plenumRows(spin, 0.9))).toBeLessThan(1e-12);
  });

  test('however long it has moved, flattened it is the Wheel', () => {
    const m = createMotion(reach);
    for (let i = 0; i < 200; i++) {
      run(m, 18, 0.05);
      m.rows(i, EYE);
      expect(apart(m.rows(i, EYE, 1), WHEEL)).toBeLessThan(1e-12);
    }
  });

  // At its worst a whole half turn comes home at once in the flattening's
  // first stage: eased, π × 1.5 / 0.7 s, a ninth of a turn in a frame.
  test('it comes home the short way, never jumping, even as the globe turns', () => {
    const m = createMotion(reach), frames = Math.round(FLAT_STAGE_S / FRAME);
    let most = 0;
    for (let i = 0; i < 100; i++) {
      run(m, 9.7, 0.05);
      let was = m.rows(3, EYE);
      for (let f = 1; f <= frames; f++) {
        const t = f / frames, now = m.rows(3 + 0.4 * t, EYE, t * t * (3 - 2 * t));
        most = Math.max(most, apart(now, was)); was = now;
      }
    }
    expect(FLAT_STAGES).toBe(3);
    expect(most).toBeLessThan(3 * Math.PI * 1.5 / frames);
  });

  test('while the reader is on a name it runs at a quarter of its pace', () => {
    const fast = run(createMotion(reach), 20), slow = run(createMotion(reach), 20);
    const from = fast.seconds;
    run(fast, 20); run(slow, 20, FRAME, true);
    expect(fast.seconds - from).toBeCloseTo(20, 1);
    // A moment to slow (PACE_S), then a quarter.
    expect((slow.seconds - from) / (fast.seconds - from)).toBeCloseTo(SLOW, 1);
  });

  test('held still, it is the home view with its look, and moving again it starts from rest', () => {
    const m = run(createMotion(reach), 30);
    m.rest(true);
    expect(m.look).toBe(1);
    expect(m.atRest).toBe(true);
    expect(apart(m.rows(0, EYE), plenumRows(0, EYE))).toBeLessThan(1e-12);
  });
});

describe('at full motion', () => {
  // Forty stretches over an hour, a second and a half of each frame by frame.
  const STRETCHES = 40, HOUR = 3600, [W, H] = HOME_WINDOWS[0];
  const frame = windowFrame(W, H, 1, WORLD * reach), endsAt = endsDepth(layersOf(geo, found), geo, frame, reach, WHEEL_REALMS), names = nameFrame(W, H, frame.view, REM, 1), size = nameSize(1);
  // In CSS pixels a frame, at 1440 x 900, where the fastest point goes 2.7, a
  // name 4.0 as its side turns about its point, and a mark 3.2, its slide and
  // the road's own way under it.
  const POINT = 3, NAME = 5, SLIDE = 1.6 * frame.view.k * FRAME;
  const far = { point: 0, name: 0, mark: 0 };
  for (let s = 0; s < STRETCHES; s++) {
    const m = createMotion(reach), track = { at: null, most: SLIDE, fine: 1 };
    run(m, 8); run(m, HOUR * s / STRETCHES, 0.5);
    let was = null;
    for (let f = 0; f < 90; f++) {
      m.step(FRAME);
      const rows = m.rows(0, EYE), ends = earthEnds(geo, rows, frame, reach, WHEEL_REALMS, endsAt, 3, track);
      track.at ??= Float64Array.from(ends, e => e.from);
      const own = plenumNames(geo, found, rows, frame, reach, WHEEL_REALMS, 0), set = new Map(setNames([...own, ...ends], names, size).map(n => [n.text, n]));
      for (const [text, n] of set) {
        const p = was?.get(text);
        if (!p || Math.min(n.alpha, p.alpha) < 0.1) continue;
        const moved = Math.hypot(n.anchors[0] - p.anchors[0], n.anchors[1] - p.anchors[1]), mid = b => [(b.l + b.r) / 2, (b.t + b.b) / 2], [x, y] = mid(n.box), [u, v] = mid(p.box);
        const kind = n.kind === 'end' ? 'mark' : 'point';
        far[kind] = Math.max(far[kind], moved);
        far.name = Math.max(far.name, Math.hypot(x - u, y - v) - (n.kind === 'end' ? moved : 0));
      }
      was = set;
    }
  }
  test('no realm, road or name steps between frames', () => {
    expect(far.point).toBeGreaterThan(0.5);
    expect(far.point).toBeLessThan(POINT);
    expect(far.name).toBeLessThan(NAME);
  });
  test('an earth end\'s mark slides along its road and never leaps', () => {
    expect(far.mark).toBeGreaterThan(0.5);
    expect(far.mark).toBeLessThan(SLIDE + 1);
  });
});
