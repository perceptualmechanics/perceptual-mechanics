// The Plenum runs through the world: what of it lies before the world is
// drawn over the globe and its mount, and flattened into the Wheel, whose
// world has no size, nothing is. Read from the canvases themselves: the
// globe's centre as the map gives it, the world's disc out to the mount's
// outer edge as the mount is drawn, and the ink over it.
import { describe, test, expect, beforeAll, afterAll, onTestFinished } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';
import { FLAT_STAGES, FLAT_STAGE_S } from '../../src/euphonia/euphonia.plenum.js';
import { LEANING, LETTERED } from '../../src/euphonia/euphonia.armillary.js';
import { HOLD_S, WIND_S, SURGE_S, PACE_S } from '../../src/euphonia/euphonia.plenum.motion.js';

// The surface has canvases of its own, drawn by WebGL, which a browser clears
// once it has shown them: kept, so they can be read. And any canvas's
// pixels, whatever draws it.
const readable = () => {
  const own = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, options) { return own.call(this, kind, kind === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options); };
  window.pixels = (c, x, y, w, h) => {
    const flat = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    flat.drawImage(c, -x, -y);
    return flat.getImageData(0, 0, w, h).data;
  };
};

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
    const d = window.pixels(c, x0, y0, 2 * r, 2 * r);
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
        before: readable,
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
      await page.$eval('.map-line button', b => b.click());
      await page.evaluate(flattened, FLAT_FRAMES);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect((await page.evaluate(over)).inked).toBe(0);
      expect(errors).toEqual([]);
    });
  });
});

// From here each page closes as its test finishes (onTestFinished), not at the
// end of its body: a test that has timed out never gets there, and its page,
// still moving, would starve the tests after it.

// The Plenum is for everyone: with no Revelator in view the page opens
// on the Wheel, the line under it offers the Plenum, and pressing that turns the globe to it.
test('a visitor with no Revelator is offered the Plenum, and it opens', { timeout: 60_000 }, async () => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', DESKTOP);
  onTestFinished(close);
  await page.click('#tab-map');
  await page.waitForFunction(() => document.querySelector('.map-stage.is-drawn'));
  expect(await page.$eval('#map-plenum-about', p => p.textContent)).toBe('');
  await page.click('.map-line button');
  await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
  expect(await page.$eval('#map-plenum-about', p => p.textContent)).toMatch(/^Behind the globe, the Plenum.* On the world's surface lie [^.]*\. Three leaning rings about the world [^.]*\. The Revelator's roads leave/);
  expect(errors).toEqual([]);
});

// The page's clock stopped as the Plenum first shows: whatever moves stays as
// it opened, however long the page takes.
const stopped = () => {
  const frame = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance);
  let at = null;
  performance.now = () => at ?? now();
  window.requestAnimationFrame = f => frame(t => f(at ?? t));
  const look = () => { if (document.querySelector('canvas.map-plenum')?.style.opacity === '1') at = now(); else frame(look); };
  frame(look);
};

// The surface is drawn: its layer, right under the Plenum's own canvas, has
// ink (2026-12-17: from 30 November the 2D canvas's strokes of it were of
// empty paths, and nothing said so). It opens in the mount's rim colour, and
// where the reader has asked for less motion it has the fourth dimension's
// from the start. At home the whole surface lies away from us in it, so it's
// blue, the waterline's own hue but brighter; the gold comes round as it turns.
test.each([['as it opens', 'no-preference'], ['held still', 'reduce']])('the surface is drawn behind the globe, %s', { timeout: 60_000 }, async (_, motion) => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', DESKTOP, {
    storage: { 'pm-euphonia-seer': JSON.stringify({ from: 'reading', revelator: true }) },
    before: `(${readable})(); (${stopped})();`,
    media: [{ name: 'prefers-reduced-motion', value: motion }],
  });
  onTestFinished(close);
  await page.click('#tab-map');
  await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const { share, off, away } = await page.evaluate(() => {
    const c = document.querySelector('canvas.map-plenum').previousElementSibling, d = window.pixels(c, 0, 0, c.width, c.height);
    const flat = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    flat.fillStyle = getComputedStyle(document.querySelector('.map-stage')).getPropertyValue('--map-rim').trim(); flat.fillRect(0, 0, 1, 1);
    const rim = flat.getImageData(0, 0, 1, 1).data;
    const sum = [0, 0, 0];
    let inked = 0, away = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20) { inked++; away += d[i + 2] > 1.5 * d[i]; for (let k = 0; k < 3; k++) sum[k] += d[i + k]; }
    return { share: inked / (d.length / 4), off: Math.max(...sum.map((v, k) => Math.abs(v / inked - rim[k]))), away: away / inked };
  });
  // Whole, its lines ink 4.25% of the layer, on the GPU and in software
  // alike; with 200 of its lines gone, 4.18%.
  if (motion === 'no-preference') {
    expect(share).toBeGreaterThan(0.042);
    expect(off).toBeLessThan(2);
  } else expect(away).toBeGreaterThan(0.8);
  expect(errors).toEqual([]);
});

// In motion: it holds its opening, jumps and moves on, slows while the reader
// has a panel open, goes straight on after the Wheel, and stops where it is
// under Pause. Told by where each name is lettered, frame by frame: some three
// hundred frames, which a machine without a GPU can take a second each over, so
// its time allows for them as the flattening's does.
test('the Plenum moves, slows while a panel is open, and stops where it is when paused', { timeout: 420_000 }, async () => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', DESKTOP, {
    storage: { 'pm-euphonia-seer': JSON.stringify({ from: 'reading', revelator: true }) },
    before: `(${readable})(); (${() => {
      const own = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
      // Each drawing of the Plenum's names, as { name: [x, y] }. One cleared
      // again before anything is lettered is the same drawing.
      window.drawings = [];
      CanvasRenderingContext2D.prototype.clearRect = function (...at) { if (this.canvas.classList.contains('map-plenum')) { window.opened ??= performance.now(); if (!window.drawings.length || Object.keys(window.drawings.at(-1)).length) window.drawings.push({}); } return clear.call(this, ...at); };
      // The names' halos, each lettered once on a canvas of its own.
      const outline = CanvasRenderingContext2D.prototype.strokeText;
      window.halos = 0;
      CanvasRenderingContext2D.prototype.strokeText = function (...at) { if (!this.canvas.isConnected) window.halos++; return outline.apply(this, at); };
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { if (window.drawings.length && text.length > 1 && /map-(plenum|ambient|layer)/.test(this.canvas.className)) window.drawings.at(-1)[text] = [x, y]; return own.call(this, text, x, y); };
    }})();`,
  });
  onTestFinished(close);
  // The surface's light, its strength of ink over its whole layer, and over the
  // outermost pixels of it.
  const surface = () => page.evaluate(() => {
    const c = document.querySelector('canvas.map-plenum').previousElementSibling, { width: w, height: h } = c, ink = (...at) => { const d = window.pixels(c, ...at); let sum = 0; for (let i = 3; i < d.length; i += 4) sum += d[i]; return sum / (d.length / 4); };
    return { all: ink(0, 0, w, h), edge: Math.max(ink(0, 0, w, 2), ink(0, h - 2, w, 2), ink(0, 0, 2, h), ink(w - 2, 0, 2, h)) };
  });
  // How far a name goes a frame, over the next `frames` the Plenum draws: the
  // middle one of them all, each name's whole way over those frames.
  const pace = frames => page.evaluate(async n => {
    const from = window.drawings.length;
    while (window.drawings.length < from + n + 2) await new Promise(r => requestAnimationFrame(r));
    const [a, b] = [window.drawings[from], window.drawings[from + n]];
    const went = Object.keys(a).filter(k => b[k]).map(k => Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]) / n).sort((x, y) => x - y);
    return went[went.length >> 1];
  }, frames);
  // So many seconds of the Plenum's clock, from now or from its first drawing:
  // as long as they take where frames are quick, and where they're slow as many
  // frames as they are at its longest step, 0.05 s.
  const passed = (seconds, opening) => page.evaluate(async (frames, ms, opening) => {
    const from = opening ? 0 : window.drawings.length, since = opening ? window.opened : performance.now();
    while (window.drawings.length < from + frames || performance.now() - since < ms) await new Promise(r => requestAnimationFrame(r));
  }, Math.ceil(seconds / 0.05), seconds * 1000, opening);
  await page.click('#tab-map');
  await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
  const opening = await surface();
  // The hold: at the clock's longest step, 0.05 s a frame, it is no fewer
  // drawings than these. Read over its second half: as the theme's faces come
  // in, just after the Plenum first shows, the page is laid out again for them
  // and the globe moves with it.
  const held = await page.evaluate(async n => {
    while (window.drawings.length <= n) await new Promise(r => requestAnimationFrame(r));
    const [a, b] = window.drawings.slice(n >> 1, n).filter(d => Object.keys(d).length).filter((d, i, all) => i === 0 || i === all.length - 1);
    return Math.max(...Object.keys(a).filter(k => b[k]).map(k => Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1])));
  }, HOLD_S / 0.05 - 1);
  // Jumped, and as good as settled.
  await passed(HOLD_S + WIND_S + 4 * SURGE_S, true);
  const free = await pace(10), moving = await surface();
  // Brighter than it opened, and gone by the window's edges.
  expect(moving.all).toBeGreaterThan(1.3 * opening.all);
  expect(moving.edge).toBeLessThan(0.1);
  await page.click('.map-contents-open');
  await page.waitForFunction(() => document.querySelector('.map-panel').classList.contains('open'));
  await passed(5 * PACE_S);
  const slowed = await pace(10);
  expect(held).toBeLessThan(0.01);
  expect(free).toBeGreaterThan(0.1);
  expect(slowed / free).toBeLessThan(0.5);
  expect(slowed).toBeGreaterThan(0);

  // To the Wheel and back, it goes straight on: no hold again, nor a jump.
  await page.click('.map-panel-close');
  const shown = plenum => page.waitForFunction(want => document.querySelector('canvas.map-plenum').style.opacity === want, { timeout: 0 }, plenum ? '1' : '0');
  const halos = await page.evaluate(() => window.halos);
  await page.$eval('.map-line button', b => b.click());
  await shown(false);
  await page.$eval('.map-line button', b => b.click());
  await shown(true);
  await passed((FLAT_STAGES - 1) * FLAT_STAGE_S + 2 * PACE_S);
  const back = await pace(10);
  expect(back / free).toBeGreaterThan(0.5);
  expect(back / free).toBeLessThan(2);
  // Made once, and not again for each step of the way: that took Safari from
  // 17 ms a frame to 55.
  expect(halos).toBeGreaterThan(20);
  expect(await page.evaluate(() => window.halos)).toBeLessThan(halos + 5);

  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /^Pause motion$/i.test(b.textContent.trim())).click());
  const at = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(window.drawings.length)))));
  await new Promise(r => setTimeout(r, 500));
  expect(await page.evaluate(() => window.drawings.length)).toBe(at);
  // Where it stopped is where it had got to, a frame's step or so on, and
  // not its opening.
  const { step, home } = await page.evaluate(() => {
    const far = (a, b) => Math.max(...Object.keys(a).filter(k => b[k]).map(k => Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]))), all = window.drawings;
    return { step: far(all.at(-1), all.at(-3)), home: far(all.at(-1), all.find(d => Object.keys(d).length)) };
  });
  expect(step).toBeLessThan(20);
  expect(home).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

// Everything but the names fades out before the edge of the globe's area, so
// nothing is cut in a line there: a realm's light least of all, as wide as it
// is. In the frames where a quarter of one or more lies past the edge, the
// canvases' outermost pixels are as good as clear.
test("the realms' lights fade out before the edge of the globe's area", { timeout: 180_000 }, async () => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', PHONE, {
    storage: { 'pm-euphonia-seer': JSON.stringify({ from: 'reading', revelator: true }) },
    before: () => {
      const own = CanvasRenderingContext2D.prototype.drawImage;
      // How many lights have been drawn that far past it since last asked.
      window.crossing = 0;
      CanvasRenderingContext2D.prototype.drawImage = function (image, ...at) {
        const [x, y, w, h] = at, { width, height, className } = this.canvas, past = (from, size, end) => (from < -size / 4 && from + size > 0) || (from < end && from + 3 * size / 4 > end);
        if (this.globalCompositeOperation === 'lighter' && /map-(plenum|layer)/.test(className) && (past(x, w, width) || past(y, h, height))) window.crossing++;
        // The names stay whole, so they're left out: their halos here, the one
        // thing drawn at its own size, and below the fine lines to their points.
        if (at.length > 2) own.call(this, image, ...at);
      };
      const stroke = CanvasRenderingContext2D.prototype.stroke;
      CanvasRenderingContext2D.prototype.stroke = function (...path) { if (this.lineWidth >= 1) stroke.apply(this, path); };
    },
  });
  onTestFinished(close);
  await page.click('#tab-map');
  await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
  // Under the glass the realms stand out to the edge and past it.
  await page.focus('.map-disc');
  await page.keyboard.press('+');
  const rims = await page.evaluate(async () => {
    const canvases = [...document.querySelectorAll('canvas.map-plenum, canvas.map-layer')].map(c => c.getContext('2d')).filter(Boolean), found = [];
    while (found.length < 12) {
      window.crossing = 0;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!window.crossing) continue;
      found.push(Math.max(...canvases.flatMap(c => {
        const { width: w, height: h } = c.canvas;
        return [[0, 0, w, 1], [0, h - 1, w, 1], [0, 0, 1, h], [w - 1, 0, 1, h]].map(at => c.getImageData(...at).data.reduce((most, v, i) => (i % 4 === 3 ? Math.max(most, v) : most), 0));
      })));
    }
    return found;
  });
  // Rounding leaves 1 to 3; cut, they stood at 40 to 255.
  expect(Math.max(...rims), `the strongest at the edge, of 255: ${rims}`).toBeLessThan(8);
  expect(errors).toEqual([]);
});

// The planes about the world (euphonia.armillary.js) are there only under the
// glass: each lettered, the two of a pair across the world from each other, and
// none left about the Wheel. A press on one's name goes to what's under it.
test('the inner planes stand about the world under the glass, opposite their pairs, and not about the whole globe or the Wheel', { timeout: 60_000 }, async () => {
  const { page, errors, close } = await open('/euphonia/?theme=letters', DESKTOP, {
    storage: { 'pm-euphonia-seer': JSON.stringify({ from: 'reading', revelator: true }) },
    media: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    before: () => {
      const own = CanvasRenderingContext2D.prototype.fillText;
      // Each name the Plenum letters, at its middle and in CSS pixels.
      window.lettered = {};
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
        const c = this.canvas, s = c.width / c.clientWidth;
        if (/map-(plenum|layer)/.test(c.className) && this.globalAlpha > 0.3) window.lettered[text] = [(x + this.measureText(text).width / 2) / s, y / s];
        return own.call(this, text, x, y);
      };
    },
  });
  onTestFinished(close);
  const PLANES = LETTERED.filter(n => n.kind === 'plane').map(n => n.text), lettered = () => page.evaluate(() => window.lettered);
  const drawnAgain = async act => {
    await page.evaluate(() => { window.lettered = {}; });
    await act();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    return lettered();
  };
  await page.click('#tab-map');
  await page.waitForFunction(() => document.querySelector('canvas.map-plenum')?.style.opacity === '1');
  await page.focus('.map-disc');
  const whole = await drawnAgain(() => page.keyboard.press('ArrowLeft'));
  expect(Object.keys(whole)).toContain('The Bridgehead');
  expect(LETTERED.filter(n => n.text in whole)).toEqual([]);
  const close1 = await drawnAgain(() => page.keyboard.press('+'));
  expect(Object.keys(close1)).toEqual(expect.arrayContaining(PLANES));
  const [gx, gy] = await page.$eval('.map-disc', d => ['--globe-x', '--globe-y'].map(v => parseFloat(d.style.getPropertyValue(v))));
  for (const { pairs } of LEANING) for (const [a, b] of pairs) {
    const [p, q] = [a, b].map(n => [close1[n][0] - gx, close1[n][1] - gy]);
    // Each name stands out from the world by its light, so the two are as good
    // as straight across: within 15 degrees of it.
    expect((p[0] * q[0] + p[1] * q[1]) / Math.hypot(...p) / Math.hypot(...q), `${a} and ${b}`).toBeLessThan(-Math.cos(15 * Math.PI / 180));
  }
  // A press on a name does what it did before there was one: no road is held,
  // no realm sounds and no error is thrown.
  const disc = await page.$eval('.map-disc', d => { const r = d.getBoundingClientRect(); return [r.left, r.top]; }), said = () => page.$eval('.map-said', s => s.textContent);
  for (const name of ['Fire', 'The Hidden']) await page.mouse.click(disc[0] + close1[name][0], disc[1] + close1[name][1]);
  expect(await said()).toBe('');
  await page.$eval('.map-line button', b => b.click());
  await page.waitForFunction(() => document.querySelector('canvas.map-plenum').style.opacity === '0');
  await page.focus('.map-disc');
  const wheel = await drawnAgain(() => page.keyboard.press('ArrowLeft'));
  expect(LETTERED.filter(n => n.text in wheel)).toEqual([]);
  expect(errors).toEqual([]);
});
