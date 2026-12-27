// What the globe stands on that a visitor's machine can take away or bend:
// its graphics context, and the day it reads from the clock.
import { describe, test, expect } from 'vitest';
import { open, DESKTOP } from './page.js';

// How many colours stand about the globe's centre, read from the page as shown.
const globeInk = async page => {
  const at = await page.evaluate(() => {
    const disc = document.querySelector('.map-disc'), box = disc.getBoundingClientRect();
    return { x: box.left + parseFloat(disc.style.getPropertyValue('--globe-x')), y: box.top + parseFloat(disc.style.getPropertyValue('--globe-y')) };
  });
  const size = 160;
  // Within the viewport: by default Puppeteer shrinks the page to the clip for
  // the shot, and the globe redraws itself for a window 160 px wide.
  const shot = await page.screenshot({ encoding: 'base64', captureBeyondViewport: false, clip: { x: at.x - size / 2, y: at.y - size / 2, width: size, height: size } });
  return page.evaluate(async src => {
    const img = await createImageBitmap(new Blob([Uint8Array.from(atob(src), c => c.charCodeAt(0))]));
    const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
    c.drawImage(img, 0, 0);
    const seen = new Set(), { data } = c.getImageData(0, 0, img.width, img.height);
    for (let i = 0; i < data.length; i += 4) seen.add(data[i] << 16 | data[i + 1] << 8 | data[i + 2]);
    return seen.size;
  }, shot);
};

// The name over a lost globe has some 560 colours of its own, in its
// letters' edges and their shadow; the land and sea drawn have over 2000.
const BLANK = 1000;
describe('the globe\'s graphics context', () => {
  test('lost, the globe draws in 2D; given back, in WebGL again', async () => {
    const { page, errors, close } = await open('/euphonia/#europe', DESKTOP);
    try {
      await page.waitForFunction(() => document.querySelectorAll('canvas.map-layer').length === 5);
      await page.evaluate(() => {
        // The globe's own layer, right under the canvas that takes the pointer.
        window.lose = document.querySelector('.map-disc canvas:not([class*=map-])').previousElementSibling.getContext('webgl2').getExtension('WEBGL_lose_context');
        window.lose.loseContext();
      });
      // The Plenum's foreground and its surface's two layers stay; the globe's own layer and the
      // mount's back leave with the context. The next frame draws the globe.
      await page.waitForFunction(() => document.querySelectorAll('canvas.map-layer').length === 3);
      await expect.poll(() => globeInk(page), { timeout: 30_000 }).toBeGreaterThan(BLANK);
      await page.evaluate(() => window.lose.restoreContext());
      await page.waitForFunction(() => document.querySelectorAll('canvas.map-layer').length === 5);
      await expect.poll(() => globeInk(page), { timeout: 30_000 }).toBeGreaterThan(BLANK);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('the map\'s day', () => {
  // Between them these two are a day off Greenwich's at every hour.
  test.each(['Pacific/Kiritimati', 'Etc/GMT+12'])('is Greenwich\'s, as its hour is, read in %s', async zone => {
    const { page, errors, close } = await open('/euphonia/#welcome', DESKTOP);
    try {
      await page.emulateTimezone(zone);
      await page.reload();
      await page.waitForFunction(() => /UT/.test(document.querySelector('.map-readout')?.textContent));
      const [day, readout] = await page.evaluate(() => [
        new Date().toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' }), document.querySelector('.map-readout').textContent,
      ]);
      expect(readout.startsWith(`${day} `)).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
