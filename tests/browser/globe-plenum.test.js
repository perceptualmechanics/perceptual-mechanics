// The Plenum runs through the world: what of it lies before the world is
// drawn over the globe and its mount, and flattened into the Wheel, whose
// world has no size, nothing is. Read from the canvases themselves: the
// globe's centre as the map gives it, the world's disc out to the mount's
// outer edge as the mount is drawn, and the ink over it.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';
import { FLAT_STAGES, FLAT_STAGE_S } from '../../src/euphonia/euphonia.plenum.js';

// Plenum ink inside the world's disc on canvases over the mount, each read
// at its own resolution: the mount's front is on the one canvas that takes
// the pointer; any after it lie over it.
const over = () => {
  const disc = document.querySelector('.map-disc'), mount = disc.querySelector('canvas:not(.map-layer):not(.map-ambient)');
  const gx = parseFloat(disc.style.getPropertyValue('--globe-x')), gy = parseFloat(disc.style.getPropertyValue('--globe-y'));
  // The mount's outer edge, in CSS pixels: the farthest its front reaches
  // across from the globe's centre.
  const ms = mount.width / mount.clientWidth, m = mount.getContext('2d').getImageData(0, 0, mount.width, mount.height).data;
  let edge = 0;
  for (let y = 0; y < mount.height; y++) for (let x = 0; x < mount.width; x++) if (m[4 * (y * mount.width + x) + 3]) edge = Math.max(edge, Math.abs(x / ms - gx));
  if (!edge) return { edge, canvasesOver: 0, inked: 0 };
  const above = [...disc.querySelectorAll('canvas')].filter(c => c.compareDocumentPosition(mount) & Node.DOCUMENT_POSITION_PRECEDING);
  let inked = 0;
  for (const c of above) {
    const s = c.width / c.clientWidth, r = Math.floor(edge * s), x0 = Math.round(gx * s) - r, y0 = Math.round(gy * s) - r;
    const d = c.getContext('2d').getImageData(x0, y0, 2 * r, 2 * r).data;
    for (let y = 0; y < 2 * r; y++) for (let x = 0; x < 2 * r; x++) if ((x - r) ** 2 + (y - r) ** 2 < r * r && d[4 * (y * 2 * r + x) + 3]) inked++;
  }
  return { edge, canvasesOver: above.length, inked };
};

// The flattening, waited for until the page says it is done: the Plenum's
// canvas faded out. Its clock steps at most 0.05 s a frame, so a slow
// machine takes more time but no more frames; at most the flattening's
// seconds times the display's rate, held here to 240 Hz, the highest a
// display runs. Past that the flattening has stopped short.
const HIGHEST_RATE = 240, FLAT_FRAMES = Math.ceil(FLAT_STAGES * FLAT_STAGE_S * HIGHEST_RATE);
const flattened = frames => new Promise((done, fail) => {
  let n = 0;
  const look = () => {
    if (document.querySelector('canvas.map-plenum').style.opacity === '0') return done(n);
    if (++n > frames) return fail(new Error(`still flattening after ${frames} frames`));
    requestAnimationFrame(look);
  };
  look();
});

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Plenum through the world on a %s', (_, size) => {
  describe.each([['moving', 'no-preference'], ['still, under reduced motion', 'reduce']])('%s', (_, motion) => {
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open('/euphonia/?theme=letters', size, {
        media: [{ name: 'prefers-reduced-motion', value: motion }],
        storage: { 'pm-euphonia-seer': JSON.stringify({ from: 'reading', revelator: true }) },
      }));
      await page.click('#tab-map');
      await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1' && document.querySelector('.map-disc').style.getPropertyValue('--globe-x'));
      // The mount drawn, so its edge can be read.
      await page.waitForFunction(`(${over})().edge > 0`);
      // A frame drawn after the globe has stood at home.
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    });
    afterAll(() => close());

    test('what lies before the world is drawn over the globe and its mount', async () => {
      const got = await page.evaluate(over);
      expect(got.edge).toBeGreaterThan(0);
      expect(got.canvasesOver).toBeGreaterThan(0);
      expect(got.inked).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    });

    // Moving, the flattening's frames come as slowly as the machine draws
    // them: on CI, without a GPU, they outlasted a 30 s wait. The frames are
    // the bound; the time allowed only keeps a hung page from running on.
    test('flattened into the Wheel, nothing lies before the world', { timeout: 300_000 }, async () => {
      // Pressed as a keyboard or screen reader presses it: on a phone it sits in a sheet.
      await page.$eval('.map-plenum-toggle', b => b.click());
      await page.evaluate(flattened, FLAT_FRAMES);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect((await page.evaluate(over)).inked).toBe(0);
      expect(errors).toEqual([]);
    });
  });
});

// The Plenum is for everyone: with no Revelator in view the bar offers it,
// the page opens on the Wheel, and pressing the button turns the globe to it.
test('a visitor with no Revelator is offered the Plenum, and it opens', { timeout: 60_000 }, async () => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', DESKTOP);
  try {
    await page.click('#tab-map');
    await page.waitForFunction(() => document.querySelector('.map-stage.is-drawn'));
    const before = await page.$eval('.map-plenum-toggle', b => ({ shown: b.checkVisibility(), pressed: b.getAttribute('aria-pressed') }));
    expect(before).toEqual({ shown: true, pressed: 'false' });
    await page.click('.map-plenum-toggle');
    await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
    expect(await page.$eval('.map-plenum-toggle', b => b.getAttribute('aria-pressed'))).toBe('true');
    expect(await page.$eval('#map-plenum-about', p => p.textContent)).toMatch(/^Behind the globe, the Plenum/);
    expect(errors).toEqual([]);
  } finally { await close(); }
});

// The surface is drawn: its mesh, in the mount's rim colour, is stroked on
// the Plenum's canvas behind the globe with points in its path. Read from
// the strokes the page makes (2026-12-17: from 30 November the mesh's
// points went into the runs the wide lines are filled from, and its strokes
// were of empty paths).
const countStrokes = () => {
  const P = CanvasRenderingContext2D.prototype, points = new WeakMap(), strokes = window.plenumStrokes = [];
  const wrap = (name, f) => { const own = P[name]; P[name] = function (...a) { f(this); return own.apply(this, a); }; };
  wrap('beginPath', c => points.set(c, 0));
  for (const name of ['moveTo', 'lineTo']) wrap(name, c => points.set(c, (points.get(c) ?? 0) + 1));
  wrap('stroke', c => { if (c.canvas.classList.contains('map-plenum')) strokes.push({ style: c.strokeStyle, points: points.get(c) ?? 0 }); });
};
test('the surface is drawn behind the globe', { timeout: 60_000 }, async () => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', DESKTOP, {
    storage: { 'pm-euphonia-seer': JSON.stringify({ from: 'reading', revelator: true }) },
    before: countStrokes,
  });
  try {
    await page.click('#tab-map');
    await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const meshPoints = await page.evaluate(() => {
      // The rim colour as the canvas writes it back.
      const c = document.createElement('canvas').getContext('2d');
      c.strokeStyle = getComputedStyle(document.querySelector('.map-stage')).getPropertyValue('--map-rim').trim();
      return window.plenumStrokes.filter(s => s.style === c.strokeStyle).reduce((n, s) => n + s.points, 0);
    });
    expect(meshPoints).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  } finally { await close(); }
});
