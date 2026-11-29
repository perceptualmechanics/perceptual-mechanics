// The Plenum runs through the world: what of it lies before the world is
// drawn over the globe and its mount, and flattened into the Wheel, whose
// world has no size, nothing is. Read from the canvases themselves: the
// globe's centre as the map gives it, the world's disc out to the mount's
// outer edge as the mount is drawn, and the ink over it.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';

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

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Plenum through the world on a %s', (_, size) => {
  describe.each([['moving', 'no-preference'], ['still, under reduced motion', 'reduce']])('%s', (_, motion) => {
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open('/euphonia/?theme=letters', size, { media: [{ name: 'prefers-reduced-motion', value: motion }] }));
      await page.evaluate(() => localStorage.setItem('pm-euphonia-seer', JSON.stringify({ from: 'reading', revelator: true })));
      await page.reload({ waitUntil: 'networkidle0' });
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

    // Checked where the flattening is a step: moving, it takes its 2.1 s in
    // frames the page's clock caps, which a machine without a GPU draws so
    // slowly that it outlasts the wait (CI, 29 November).
    test.runIf(motion === 'reduce')('flattened into the Wheel, nothing lies before the world', async () => {
      // Pressed as a keyboard or screen reader presses it: on a phone it sits in a sheet.
      await page.$eval('.map-plenum-toggle', b => b.click());
      await page.waitForFunction(() => document.querySelector('canvas.map-plenum').style.opacity === '0');
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect((await page.evaluate(over)).inked).toBe(0);
      expect(errors).toEqual([]);
    });
  });
});
