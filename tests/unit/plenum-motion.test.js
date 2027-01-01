// Unit tests for how the Plenum moves (src/euphonia/euphonia.plenum.motion.js):
// from the home view, and back to it however long it has run, by way of
// nothing that jumps. Its geometry and its roads are the site's own, and the
// motion is run here by its clock, an hour of it in a few seconds.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { readFileSync } from 'node:fs';
import { describe, test, expect } from 'vitest';
import { createMotion, HOLD_S, WIND_S, SURGE, SURGE_S, SLOW } from '../../src/euphonia/euphonia.plenum.motion.js';
import { plenumRows, plenumGeometry, reachOf, layersOf, endsDepth, earthEnds, marksAt, awaitCrossings, roundCorners, see, toPage, plenumNames, setNames, nameFrame, WORLD, PLENUM_GLOBE, FLAT_STAGES, FLAT_STAGE_S } from '../../src/euphonia/euphonia.plenum.js';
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
  test('it opens on the home view and holds it, then jumps', () => {
    const m = createMotion(reach), jump = [];
    expect(apart(m.rows(0, EYE), plenumRows(0, EYE))).toBeLessThan(1e-12);
    run(m, HOLD_S - 2 * FRAME);
    expect(apart(m.rows(0, EYE), plenumRows(0, EYE))).toBeLessThan(1e-12);
    expect(m.look).toBe(0);
    for (let t = 0; t < WIND_S + 6 * SURGE_S; t += FRAME) { const from = m.seconds; m.step(FRAME); jump.push({ live: m.live, pace: (m.seconds - from) / FRAME }); }
    const at = s => jump[Math.round(s / FRAME)], most = jump.reduce((a, b) => (b.pace > a.pace ? b : a));
    // Half-way it has barely stirred; it's there on time, at its fastest, and
    // settles to its own pace.
    expect(at(WIND_S / 2).live).toBeLessThan(0.06);
    expect(at(WIND_S * 0.9).live).toBeLessThan(0.45);
    expect(at(WIND_S + 3 * FRAME).live).toBe(1);
    expect(most.pace).toBeGreaterThan(0.97 * (1 + SURGE));
    expect(Math.abs(jump.indexOf(most) * FRAME - WIND_S)).toBeLessThan(3 * FRAME);
    expect(jump.at(-1).pace).toBeCloseTo(1, 1);
    expect(m.look).toBe(1);
  });

  test('put away for the Wheel it comes back in full motion, with no second jump', () => {
    // Left while it held, in the jump, and long after.
    for (const left of [0.5, HOLD_S + WIND_S - 0.1, 30]) {
      const m = run(createMotion(reach), left), frames = Math.round(FLAT_STAGE_S / FRAME), eased = t => t * t * (3 - 2 * t);
      m.away();
      // It goes back the way it came home, the globe turned since.
      let was = m.rows(5, EYE, 1), most = 0;
      expect(apart(was, WHEEL)).toBeLessThan(1e-12);
      for (let f = frames - 1; f >= 0; f--) { const now = m.rows(5, EYE, eased(f / frames)); most = Math.max(most, apart(now, was)); was = now; }
      expect(most).toBeLessThan(3 * Math.PI * 1.5 / frames);
      expect(apart(was, plenumRows(5, EYE))).toBeGreaterThan(0.1);
      // Its clock takes up again from nothing, and never past its own pace.
      for (let pace = 0, f = 0; f < 60 * (HOLD_S + WIND_S + 1); f++) {
        const from = m.seconds;
        m.step(FRAME);
        const now = (m.seconds - from) / FRAME;
        expect(now).toBeGreaterThan(pace - 1e-6); expect(now).toBeLessThan(1 + 1e-6); expect(m.live).toBe(1);
        if (f === 0) expect(now).toBeLessThan(0.1);
        if (f === 90) expect(now).toBeGreaterThan(0.95);
        pace = now;
      }
    }
  });

  test('put away before it has ever moved, it still opens as it does', () => {
    const m = createMotion(reach);
    m.rest(true); m.away();
    expect(m.atRest).toBe(true);
    expect(m.look).toBe(0);
  });

  test('off a name it eases in, without the jump', () => {
    const m = run(createMotion(reach), 20);
    run(m, 5, FRAME, true);
    for (let was = 0, f = 0; f < 180; f++) {
      const from = m.seconds;
      m.step(FRAME);
      const pace = (m.seconds - from) / FRAME;
      expect(pace).toBeGreaterThan(was); expect(pace).toBeLessThan(1 + 1e-6); was = pace;
    }
  });

  test('flattened in the middle of its jump it lands on the Wheel, never jumping', () => {
    const frames = Math.round(FLAT_STAGE_S / FRAME);
    let most = 0;
    for (let at = HOLD_S; at < HOLD_S + WIND_S + 2; at += 0.1) {
      const m = run(createMotion(reach), at);
      let was = m.rows(3, EYE);
      for (let f = 1; f <= frames; f++) {
        const t = f / frames, now = m.rows(3 + 0.4 * t, EYE, t * t * (3 - 2 * t));
        most = Math.max(most, apart(now, was)); was = now;
      }
      expect(apart(was, WHEEL)).toBeLessThan(1e-12);
    }
    expect(most).toBeLessThan(3 * Math.PI * 1.5 / frames);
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
  // name 4.0 as its side turns about its point. A mark goes as its road carries
  // it, and then no farther along it than that and a slide. Its rounded corners take a road's points no
  // faster than ROUNDED (4.1; 24.8 while how round they were went by whole points).
  const POINT = 3, NAME = 5, ROUNDED = 8, SLIDE = 1.6 * frame.view.k * FRAME, TIGHT = 6;
  const far = { point: 0, name: 0, mark: 0, leapt: 0, astray: 0, strength: 0, parted: 0, road: 0, kept: 0 }, turned = { raw: 0, rounded: 0, all: 0 };
  frame.bend = 1;
  // The Earth Ends' ring, half-way round, its radius found by its depth.
  const ring = (() => {
    const at = [0, 0, 0];
    let lo = frame.ball, hi = reach;
    for (let i = 0; i < 50; i++) { const r = (lo + hi) / 2; toPage(r, 0, frame, reach, WHEEL_REALMS, at); if (at[2] < endsAt) lo = r; else hi = r; }
    return Array.from({ length: 720 }, (_, i) => { toPage(lo * Math.cos(i * Math.PI / 360), lo * Math.sin(i * Math.PI / 360), { ...frame, bend: 0 }, reach, WHEEL_REALMS, at); return [at[0], at[1]]; });
  })();
  // A road on the page, its corners rounded or not.
  const drawn = (road, rows, round) => {
    const n = road.pts.length / 4, sight = new Float32Array(3 * n), page = new Float32Array(4 * n), eyed = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { see(rows, road.pts, 4 * i, eyed); sight.set(eyed.slice(0, 3), 3 * i); toPage(eyed[0], eyed[1], frame, reach, WHEEL_REALMS, page, 4 * i); }
    if (round) { roundCorners(sight, page, 0, n, road.places, TIGHT); for (let i = 0; i < n; i++) toPage(sight[3 * i], sight[3 * i + 1], frame, reach, WHEEL_REALMS, page, 4 * i); }
    return page;
  };
  // Where on the page a place on a road's way in is, `at` a point of it and a
  // share of the way to the next.
  const placeOn = ({ inward }, at, rows) => {
    const i = Math.min(Math.floor(at), inward.length / 4 - 2), [a, b] = [i, i + 1].map(k => { const eyed = [0, 0, 0, 0], page = [0, 0, 0]; see(rows, inward, 4 * k, eyed); toPage(eyed[0], eyed[1], frame, reach, WHEEL_REALMS, page); return page; });
    return [a[0] + (b[0] - a[0]) * (at - i), a[1] + (b[1] - a[1]) * (at - i)];
  };
  // The sharpest a road turns, in degrees, between 4 px before a point and 4 px
  // after: clear of its places, and of folds whose sides lie together.
  const sharpest = (page, { places }) => {
    const n = page.length / 4, s = [0], turn = (a, b) => Math.atan2(page[4 * b + 1] - page[4 * a + 1], page[4 * b] - page[4 * a]);
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(page[4 * i] - page[4 * i - 4], page[4 * i + 1] - page[4 * i - 3]));
    let worst = 0;
    for (let i = 0, a = 0, b = 0; i < n; i++) {
      while (s[i] - s[a + 1] >= 4) a++;
      while (b < n - 1 && s[b] - s[i] < 4) b++;
      if (s[i] - s[a] < 4 || s[b] - s[i] < 4 || places.some(p => Math.abs(s[p] - s[i]) < 20) || Math.hypot(page[4 * a] - page[4 * b], page[4 * a + 1] - page[4 * b + 1]) < 3) continue;
      const t = Math.abs(turn(a, i) - turn(i, b));
      worst = Math.max(worst, Math.min(t, 2 * Math.PI - t));
    }
    return worst * 180 / Math.PI;
  };
  for (let s = 0; s < STRETCHES; s++) {
    const m = createMotion(reach), track = { marks: null, most: SLIDE, step: FRAME / 0.3, fine: 1 };
    run(m, 8); run(m, HOUR * s / STRETCHES, 0.5);
    let was = null, roads = null, lines = null;
    for (let f = 0; f < 90; f++) {
      m.step(FRAME);
      const rows = m.rows(0, EYE), ends = earthEnds(geo, rows, frame, reach, WHEEL_REALMS, endsAt, 3, track.marks ? track : null);
      track.marks ??= marksAt(ends);
      for (const { fade, anchors: [x, y] } of ends) if (fade === 1 && x === x) far.astray = Math.max(far.astray, Math.min(...ring.map(([u, v]) => Math.hypot(u - x, v - y))));
      // How strongly each point of a road's way in is drawn, beside the frame
      // before: but for what its end slid over, a mark's own fade at most.
      const strengths = ends.map(e => Array.from({ length: e.road.inward.length / 4 }, (_, i) => (i >= e.whole ? 1 : i >= e.drawn ? e.share : 0)));
      if (lines) ends.forEach((e, k) => {
        far.parted += e.drawn < e.whole;
        // (It slides only along the crossing it's at: gone out, it leaves for another.)
        const slid = i => e.fade > 0 && [[e.drawn, lines[k].drawn], [e.whole, lines[k].whole]].some(([a, b]) => i >= Math.min(a, b) && i <= Math.max(a, b));
        strengths[k].forEach((v, i) => { if (!slid(i)) far.strength = Math.max(far.strength, Math.abs(v - lines[k].strengths[i])); });
      });
      if (lines) ends.forEach((e, k) => {
        const p = lines[k];
        if (Math.min(e.fade, p.fade) < 0.1) return;
        const [x, y] = placeOn(e.road, p.from, rows), [u, v] = p.anchors;
        far.leapt = Math.max(far.leapt, Math.hypot(e.anchors[0] - u, e.anchors[1] - v) - 2 * Math.hypot(x - u, y - v));
      });
      lines = ends.map((e, k) => ({ ...e, strengths: strengths[k] }));
      const now = geo.roads.map(road => drawn(road, rows, true));
      if (roads) now.forEach((page, k) => { for (let i = 0; i < page.length; i += 4) far.road = Math.max(far.road, Math.hypot(page[i] - roads[k][i], page[i + 1] - roads[k][i + 1])); });
      roads = now;
      if (f === 0) geo.roads.forEach((road, k) => {
        const raw = drawn(road, rows, false);
        turned.all++; turned.raw += sharpest(raw, road) > 60; turned.rounded += sharpest(now[k], road) > 60;
        for (const p of road.places) far.kept = Math.max(far.kept, Math.hypot(raw[4 * p] - now[k][4 * p], raw[4 * p + 1] - now[k][4 * p + 1]));
      });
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
  test('an earth end\'s mark never leaps, and stays by the world', () => {
    expect(far.mark).toBeGreaterThan(0.5);
    expect(far.leapt).toBeLessThan(SLIDE + 0.01);
    // Its ring is 29 px out from the world's edge, and it was 170 px off it.
    expect(far.astray).toBeLessThan(6);
  });
  test('a road comes and goes with its mark, all at once along it', () => {
    expect(far.parted).toBeGreaterThan(20);
    expect(far.strength).toBeLessThan(FRAME / 0.3 + 1e-9);
  });
  test('a road\'s corners are rounded, without a jump, and its realms stay', () => {
    // 16 of these 240 turned sharply, and 6 still do, at folds.
    expect(turned.raw).toBeGreaterThan(10);
    expect(turned.rounded).toBeLessThan(turned.raw / 2);
    expect(far.road).toBeLessThan(ROUNDED);
    expect(far.kept).toBeLessThan(0.01);
  });
});

// Through the jump things go many times faster than that, for as long as it
// lasts: what tells a fast thing from one that skips is that in frames a
// quarter as long it goes a fraction as far.
describe('through the jump', () => {
  const [W, H] = HOME_WINDOWS[0], size = nameSize(1);
  const jump = rate => {
    const dt = FRAME / rate, frame = windowFrame(W, H, 1, WORLD * reach), endsAt = endsDepth(layersOf(geo, found), geo, frame, reach, WHEEL_REALMS), names = nameFrame(W, H, frame.view, REM, 1);
    const far = { point: 0, mark: 0, name: 0, out: 0 };
    for (let s = 0; s < 8; s++) {
      const m = run(createMotion(reach), HOLD_S - FRAME), track = { marks: null, step: dt / 0.3 };
      let was = null, n = 0;
      for (let t = 0; t < WIND_S + 1; t += dt, n++) {
        m.step(dt);
        frame.bend = track.fine = m.live; track.most = 1.6 * frame.view.k * dt * m.surge;
        const rows = m.rows(s * Math.PI / 4, EYE), ends = earthEnds(geo, rows, frame, reach, WHEEL_REALMS, endsAt, 3, track.marks ? track : null);
        track.marks ??= marksAt(ends);
        far.out += ends.reduce((a, e) => a + 1 - e.fade, 0) / ends.length * dt / (WIND_S + 1) / 8;
        const now = new Map(setNames([...plenumNames(geo, found, rows, frame, reach, WHEEL_REALMS, 0), ...ends], names, size).map(n => [n.text, n]));
        for (const [text, { kind, alpha, box, anchors: [x, y] }] of now) {
          const p = was?.get(text);
          if (!p || Math.min(alpha, p.alpha) < 0.1) continue;
          const [u, v] = p.anchors, off = b => [(b.l + b.r) / 2, (b.t + b.b) / 2];
          far[kind === 'end' ? 'mark' : 'point'] = Math.max(far[kind === 'end' ? 'mark' : 'point'], Math.hypot(x - u, y - v));
          far.name = Math.max(far.name, Math.hypot(off(box)[0] - x - off(p.box)[0] + u, off(box)[1] - y - off(p.box)[1] + v));
        }
        was = now;
      }
    }
    return far;
  };
  const whole = jump(1), fine = jump(4);
  test('nothing skips, and every name keeps to its point', () => {
    expect(whole.point).toBeGreaterThan(15);
    for (const what of ['point', 'mark', 'name']) expect(fine[what]).toBeLessThan(whole[what] / 2);
  });
  // A mark that hopped along its road's points was taken for one that had
  // leapt, and went out: the faster the display, the more of them.
  test('the marks stay lit, however fast the display', () => {
    for (const far of [whole, fine]) expect(far.out).toBeLessThan(0.01);
  });
});

// Flattening closes crossings, and the one a mark has followed there isn't
// always the first its road would be given.
test('to the Wheel and back, every road comes back by the crossing it left by', () => {
  const [W, H] = HOME_WINDOWS[0], open = windowFrame(W, H, 1, WORLD * reach), slide = 1.6 * open.view.k * FRAME, frames = Math.round(FLAT_STAGE_S / FRAME);
  const m = run(createMotion(reach), 5), track = { marks: null, most: slide, step: FRAME / 0.3, fine: 1 };
  const draw = flat => {
    // The globe comes forward from where the Plenum has it, to fill the Wheel.
    const s = flat * flat * (3 - 2 * flat), near = 1 + (1 / PLENUM_GLOBE - 1) * s, { view, rim } = open;
    const frame = { view: { ...view, k: view.k * near }, rim: { x: rim.x / near, y: rim.y / near }, ball: (1 - s) * WORLD * reach, origin: open.origin + (1 - open.origin) * s, bend: 1 - s }, rows = m.rows(0, EYE, s);
    const ends = earthEnds(geo, rows, frame, reach, WHEEL_REALMS, endsDepth(layersOf(geo, found), geo, frame, reach, WHEEL_REALMS), 3, track.marks ? track : null);
    track.marks ??= marksAt(ends);
    return ends.map(e => e.from);
  };
  let others = 0, astray = 0;
  const apartOnPage = (a, b, i) => { const { inwardPaces: P } = geo.roads[i], pace = v => { const j = Math.min(Math.floor(v), P.length - 2); return P[j] + (P[j + 1] - P[j]) * (v - j); }; return Math.abs(pace(a) - pace(b)) / P.at(-1); };
  for (let n = 0; n < 40; n++) {
    for (let f = 0; f < 90; f++) { m.step(FRAME); draw(0); }
    const marks = track.marks.map(mark => ({ ...mark })), still = track.marks.map(({ fade }) => fade === 1), left = draw(0), going = [];
    for (const mark of track.marks) mark.lost = null;
    for (let f = 1; f <= frames; f++) { draw(f / frames); going.push(track.marks.map(mark => mark.lost ?? mark.at)); }
    // Flat, while the realms are filed out to the Wheel's ring and back.
    for (let f = 0; f < 2 * (FLAT_STAGES - 1) * frames; f++) draw(1);
    awaitCrossings(track.marks, left);
    // And by no other on its way back: at each step it's where it was on its way there.
    for (let f = frames; f > 0; f--) draw(f / frames).forEach((from, i) => { if (still[i]) astray = Math.max(astray, apartOnPage(from, going[f - 1][i], i)); });
    // A mark has 0.3 s to go out and as long to come in.
    for (let f = 0; f < 0.6 / FRAME; f++) draw(0);
    draw(0).forEach((from, i) => { if (still[i]) expect(Math.abs(from - left[i])).toBeLessThan(0.1); });
    // Those a road found afresh would have put elsewhere.
    track.marks = null;
    others += draw(0).some((from, i) => still[i] && Math.abs(from - left[i]) > 1);
    track.marks = marks;
  }
  expect(others).toBeGreaterThan(0);
  // A seventh of its way in at most, where a mark going out had stood still
  // and its crossing run on; by another crossing, nine tenths.
  expect(astray).toBeLessThan(0.2);
});

// The page's scale, across the world's edge.
describe('the limb', () => {
  const page = (r, turn, bend) => { const out = [0, 0, 0]; toPage(r * Math.cos(turn), r * Math.sin(turn), { ...windowFrame(...HOME_WINDOWS[0], 1, WORLD * reach), bend }, reach, WHEEL_REALMS, out); return out; };
  const frame = windowFrame(...HOME_WINDOWS[0], 1, WORLD * reach), { ball } = frame, D = 1e-5;
  const scale = (r, turn, bend) => { const [a, b] = [page(r - D, turn, bend), page(r + D, turn, bend)]; return Math.hypot(b[0] - a[0], b[1] - a[1]) / (2 * D); };
  test('in motion a line crosses it without a corner, and never turns back', () => {
    for (const turn of [0, 0.7, Math.PI / 2]) {
      expect(scale(ball - 2 * D, turn, 0) / scale(ball + 2 * D, turn, 0)).toSatisfy(v => Math.abs(v - 1) > 0.05);
      expect(scale(ball - 2 * D, turn, 1) / scale(ball + 2 * D, turn, 1)).toBeCloseTo(1, 2);
      let was = -1;
      for (let r = 0; r < reach; r += reach / 500) { const out = page(r, turn, 1), far = Math.hypot(out[0] - frame.view.cx, out[1] - frame.view.cy); expect(far).toBeGreaterThan(was); was = far; }
    }
  });
  test('it stays where it is, and at rest the page is as it was', () => {
    for (const turn of [0, 0.7, Math.PI / 2]) expect(page(ball, turn, 1)).toEqual(page(ball, turn, 0));
    const { view: { cx, cy, k }, origin, rim } = frame, r = 1.1 * ball, t = page(r, 0, 0)[2];
    expect(page(r, 0, 0)[0]).toBeCloseTo(cx + k * (origin + (rim.x - origin) * t), 9);
    expect(page(r, Math.PI / 2, 0)[1]).toBeCloseTo(cy - k * (origin + (rim.y - origin) * t), 9);
    expect(page(ball / 2, 0, 0)[0]).toBeCloseTo(cx + k * origin / 2, 9);
  });
});
