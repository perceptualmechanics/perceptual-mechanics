// The cosmos about the globe, worked by the reader: the line under it turns
// the Wheel to the Plenum and back, in step with the bar's button; a road
// lights when it's held and says its line; a realm sounds when it's clicked
// and never before; and the Plenum stays however far the reader zooms in.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';

// Every sound the page starts and every audio context it makes, counted.
const listen = () => {
  window.heard = { contexts: 0, started: 0 };
  const Own = window.AudioContext;
  window.AudioContext = class extends Own { constructor(...a) { super(...a); window.heard.contexts++; } };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { window.heard.started++; return start.apply(this, a); };
};
const heard = page => page.evaluate(() => window.heard);
const globe = async (size, options) => {
  const got = await open('/euphonia/?theme=letters', size, { before: listen, ...options });
  await got.page.click('#tab-map');
  await got.page.waitForFunction(() => document.querySelector('.map-stage.is-drawn') && document.querySelector('.map-disc').style.getPropertyValue('--globe-x'));
  return got;
};
const line = page => page.$eval('.map-line', p => p.textContent.replace(/\s+/g, ' ').trim());
const said = page => page.$eval('.map-said', p => p.textContent);
const turns = page => page.$eval('.map-line button', b => b.getAttribute('aria-description'));
const press = (page, list, name) => page.evaluate((list, name) => [...document.querySelectorAll(`${list} button`)].find(b => b.textContent === name).click(), list, name);
const inPlenum = page => page.waitForFunction(() => document.querySelector('canvas.map-plenum').style.opacity === '1');
const WHEEL = 'This is the map everyone knows. It\'s wrong.', PLENUM = 'This is what\'s really there. Put the Wheel back.';
// The first point down the page from (x, y) where the pointer finds a realm
// or a road, or null.
const find = async (page, x, y, down) => {
  for (let i = 0; i < down; i += 3) {
    await page.mouse.move(x, y + i);
    if (await page.$eval('.map-disc canvas:not([class*=map-])', c => c.classList.contains('is-over'))) return [x, y + i];
  }
  return null;
};

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the line under the globe, on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => { ({ page, errors, close } = await globe(size)); });
  afterAll(() => close());

  test('turns the Wheel to the Plenum and back, and says so to a screen reader', { timeout: 60_000 }, async () => {
    expect([await line(page), await turns(page)]).toEqual([WHEEL, 'Turns the Wheel to the Plenum']);
    await page.click('.map-line button');
    expect([await line(page), await turns(page)]).toEqual([PLENUM, 'Turns the Plenum back to the Wheel']);
    await inPlenum(page);
    await page.click('.map-line button');
    expect([await line(page), await turns(page)]).toEqual([WHEEL, 'Turns the Wheel to the Plenum']);
    expect((await heard(page)).started).toBe(0);
  });
  test('is big enough to touch, and the globe\'s names stand clear above it', async () => {
    const box = await page.$eval('.map-line button', b => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    expect(box.h).toBeGreaterThanOrEqual(size === PHONE ? 44 : 24);
    expect(box.w).toBeGreaterThanOrEqual(44);
  });
  test('goes when the reader zooms in, while the Plenum stays', { timeout: 60_000 }, async () => {
    await page.$eval('.map-line button', b => b.click());
    await inPlenum(page);
    await page.focus('.map-disc');
    for (let i = 0; i < 6; i++) await page.keyboard.press('+');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.map-foot')).visibility === 'hidden');
    expect(await page.$$eval('canvas.map-plenum', ([c]) => c.style.opacity)).toBe('1');
    await page.keyboard.press('0');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.map-foot')).visibility === 'visible');
    expect(errors).toEqual([]);
  });
});

describe('the roads and realms', () => {
  let page, errors, close;
  beforeAll(async () => { ({ page, errors, close } = await globe(DESKTOP, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })); });
  afterAll(() => close());

  test('nothing sounds on the way to a realm; clicked, it chimes and says its line', { timeout: 60_000 }, async () => {
    const { x, y } = await page.$eval('.map-disc', d => { const r = d.getBoundingClientRect(); return { x: r.left + parseFloat(d.style.getPropertyValue('--globe-x')), y: r.top }; });
    const at = await find(page, x, y, 120);
    expect(at).not.toBeNull();
    expect(await heard(page)).toEqual({ contexts: 0, started: 0 });
    await page.mouse.click(...at);
    await page.waitForFunction(() => window.heard.started === 1);
    expect(await said(page)).toBe('Elysium. Two notes, and nothing left to want.');
  });
  test('in the Plenum it says the deeper line, and the turn there makes no sound', { timeout: 60_000 }, async () => {
    const before = (await heard(page)).started;
    // Pressed by script: the realm's line may still stand where the line's own was.
    await page.$eval('.map-line button', b => b.click());
    await inPlenum(page);
    expect(await said(page)).toBe('');
    expect((await heard(page)).started).toBe(before);
    await press(page, '.map-realms', 'The Nine Circles');
    await page.waitForFunction(n => window.heard.started === n + 1, {}, before);
    expect(await said(page)).toBe('The Nine Circles. Nine sides. The wave goes around nine times before it gets home.');
  });
  test('the realm sounding has a halo of the ground about its name, over its wave, and no other name does', { timeout: 60_000 }, async () => {
    await page.evaluate(() => {
      window.haloed = {};
      const own = CanvasRenderingContext2D.prototype.strokeText;
      CanvasRenderingContext2D.prototype.strokeText = function (text, ...a) { window.haloed[text] = this.strokeStyle; return own.call(this, text, ...a); };
    });
    await press(page, '.map-realms', 'The House of Song');
    await page.waitForFunction(() => window.haloed['The House of Song']);
    const got = await page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d');
      c.fillStyle = getComputedStyle(document.querySelector('.map-stage')).getPropertyValue('--ground').trim();
      return { haloed: window.haloed, ground: c.fillStyle };
    });
    expect(got.haloed).toEqual({ 'The House of Song': got.ground });
  });
  test('the surface is drawn by the GPU on both sides of the world, and in 2D when the graphics are lost', { timeout: 60_000 }, async () => {
    // The layers whose contexts are WebGL and hold only the surface: the one
    // right under the Plenum's canvas, and the one over the pointer's.
    const layers = () => page.evaluate(() => {
      const under = document.querySelector('canvas.map-plenum').previousElementSibling, over = document.querySelector('.map-disc canvas:not([class*=map-])').nextElementSibling;
      const own = document.querySelector('canvas.map-plenum');
      return [under, over].map(c => ({ gl: Boolean(c.getContext('webgl2')), shown: getComputedStyle(c).visibility, sized: c.width === own.width && c.height === own.height }));
    });
    expect(await layers()).toEqual(Array(2).fill({ gl: true, shown: 'visible', sized: true }));
    // How much of its canvas the Plenum inks itself.
    const ink = () => page.$eval('canvas.map-plenum', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n / (d.length / 4); });
    const before = await ink();
    await page.evaluate(() => { window.lost = document.querySelector('canvas.map-plenum').previousElementSibling.getContext('webgl2').getExtension('WEBGL_lose_context'); window.lost.loseContext(); });
    await page.waitForFunction(() => { const c = document.querySelector('canvas.map-plenum'); dispatchEvent(new Event('resize')); return c.previousElementSibling.getContext('webgl2').isContextLost(); });
    await press(page, '.map-roads', 'The Tree'); await press(page, '.map-roads', 'The Tree');
    expect((await layers()).map(l => l.shown)).toEqual(['hidden', 'hidden']);
    expect(await ink()).toBeGreaterThan(before * 1.5);
    await page.evaluate(() => window.lost.restoreContext());
    await page.waitForFunction(() => !document.querySelector('canvas.map-plenum').previousElementSibling.getContext('webgl2').isContextLost());
    await press(page, '.map-roads', 'The Tree'); await press(page, '.map-roads', 'The Tree');
    expect((await layers()).map(l => l.shown)).toEqual(['visible', 'visible']);
    expect(await ink()).toBeCloseTo(before, 2);
  });
  test('a road held says its line; again, it lets go', async () => {
    const road = () => page.evaluate(() => [...document.querySelectorAll('.map-roads button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent));
    await press(page, '.map-roads', 'The River of Life');
    expect(await road()).toEqual(['The River of Life']);
    expect(await said(page)).toBe('It runs out to the sea, and every otherworld that lies across is waiting at its mouth.');
    expect(await page.$eval('.map-said em', e => e.textContent)).toBe('across');
    await press(page, '.map-roads', 'The River of Life');
    expect([await road(), await said(page)]).toEqual([[], '']);
  });
  test('the pointer finds a road and holds it, and empty space lets it go', { timeout: 60_000 }, async () => {
    const box = await page.$eval('.map-disc', d => { const r = d.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    // Down a line a third of the way in, past the Wheel's side: whatever's
    // first there is a realm or a road; a road is looked for.
    let held = null;
    for (const share of [0.3, 0.35, 0.65, 0.7]) {
      for (let y = box.y + 0.2 * box.h; y < box.y + 0.8 * box.h && !held; y += 6) {
        await page.mouse.click(box.x + share * box.w, y);
        held = await page.evaluate(() => [...document.querySelectorAll('.map-roads button')].find(b => b.getAttribute('aria-pressed') === 'true')?.textContent ?? null);
      }
      if (held) break;
    }
    expect(held).not.toBeNull();
    await page.mouse.click(box.x + 4, box.y + 4);
    expect(await page.$$eval('.map-roads button[aria-pressed=true]', b => b.length)).toBe(0);
  });
  test('Sound off, a realm says its line and nothing plays, and the choice is kept', async () => {
    await page.click('.map-sound');
    const before = (await heard(page)).started;
    await press(page, '.map-realms', 'Chaos');
    await page.waitForFunction(() => document.querySelector('.map-said').textContent.startsWith('Chaos.'));
    expect((await heard(page)).started).toBe(before);
    expect(await page.evaluate(() => localStorage.getItem('pm-sound-enabled:euphonia'))).toBe('0');
  });
  test('the keyboard reaches the roads, shown while they have the focus, and axe finds nothing', async () => {
    await page.focus('.map-roads button');
    expect(await page.$eval('.map-roads', l => l.getBoundingClientRect().width)).toBeGreaterThan(200);
    expect(await axe(page, '.map-globe')).toEqual([]);
    expect(errors).toEqual([]);
  });
});
