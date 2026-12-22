// Capture mode (src/utils/capture.js, driven by scripts/capture): without its
// flag a scene is exactly as it was; with it the page shows the scene alone,
// its clock moves only when stepped, the same steps draw the same frames, and
// its sound renders offline from the scene's own graph.
import { describe, test, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { open, axe, DESKTOP } from './page.js';

const FRAME = 1000 / 30;
const sceneUp = () => document.querySelector('#experience-container canvas');
// Watched for in the page's DOM: puppeteer's default polls on animation
// frames, and capture mode holds those still.
const sceneShown = page => page.waitForFunction(sceneUp, { polling: 'mutation' });
// What is on top anywhere on screen other than the scene's own drawing,
// hit-tested on a 20 by 20 grid over the viewport.
const shownChrome = () => {
  const seen = new Set();
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
    const el = document.elementFromPoint((i + 0.5) / 20 * innerWidth, (j + 0.5) / 20 * innerHeight);
    const chrome = el?.closest('[id]:not(#experience-container, #experience-overlay, body, html)');
    if (!el?.closest('#experience-container')) seen.add(chrome?.id ?? el?.tagName);
  }
  return [...seen];
};

describe('without the flag', () => {
  test('a scene runs on the page\'s own clock, its chrome shown', async () => {
    const { page, errors, close } = await open('/#outside', DESKTOP);
    try {
      await sceneShown(page);
      expect(await page.evaluate(() => [document.documentElement.classList.contains('pm-capture'), typeof window.__pmCapture])).toEqual([false, 'undefined']);
      const t0 = await page.evaluate(() => performance.now());
      await new Promise(r => setTimeout(r, 200));
      expect(await page.evaluate(() => performance.now()) - t0).toBeGreaterThan(150);
      expect(await page.evaluate(shownChrome)).toContain('pm-nav');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('with the flag', () => {
  test('shows the scene alone, its clock held until stepped', async () => {
    const { page, errors, close } = await open('/?capture#outside', DESKTOP);
    try {
      await sceneShown(page);
      expect(await page.evaluate(shownChrome)).toEqual([]);
      const t0 = await page.evaluate(() => performance.now());
      await new Promise(r => setTimeout(r, 200));
      expect(await page.evaluate(() => performance.now())).toBe(t0);
      await page.evaluate(ms => __pmCapture.step(ms), FRAME);
      expect(await page.evaluate(() => performance.now())).toBeCloseTo(t0 + FRAME, 9);
      // What is left has nothing a machine can fault. axe waits on timers,
      // which here run only as the clock is stepped.
      let found = null;
      axe(page, 'body').then(v => { found = v; });
      while (!found) await page.evaluate(ms => __pmCapture.step(ms), FRAME);
      expect(found).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the same steps draw the same frame', async () => {
    const frameAfter = async steps => {
      const { page, errors, close } = await open('/?capture#butterfly', DESKTOP);
      try {
        await sceneShown(page);
        await page.evaluate((n, ms) => { for (let i = 0; i < n; i++) __pmCapture.step(ms); }, steps, FRAME);
        const shot = await page.screenshot();
        expect(errors).toEqual([]);
        return createHash('sha256').update(shot).digest('hex');
      } finally { await close(); }
    };
    const first = await frameAfter(90);
    expect(await frameAfter(90)).toBe(first);
    expect(await frameAfter(91)).not.toBe(first);
  });

  test('renders the scene\'s sound offline', async () => {
    const { page, errors, close } = await open('/?capture', DESKTOP, { storage: { 'pm-sound-enabled:outside': '1' } });
    try {
      await page.evaluate(() => { __pmCapture.soundSeconds = 4; location.hash = 'outside'; });
      await sceneShown(page);
      // The first ambient note comes in after 0.3 s and swells for 1.4 s or more.
      await page.evaluate((n, ms) => { for (let i = 0; i < n; i++) __pmCapture.step(ms); }, 120, FRAME);
      const info = await page.evaluate(() => __pmCapture.renderSound());
      expect(info).toEqual({ channels: 2, length: 4 * 48000, sampleRate: 48000 });
      const peak = await page.evaluate(() => {
        const bytes = Uint8Array.from(atob(__pmCapture.soundChunk(0, 4 * 48000)), c => c.charCodeAt(0));
        return new Float32Array(bytes.buffer).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      });
      expect(peak).toBeGreaterThan(0.001);
      expect(peak).toBeLessThan(1);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // Apollo's faders stand in the scene's own container, and its Sunlight
  // sounds a line only while the audio context says it is running.
  test('Apollo shows the band alone, and its Sunlight is heard', async () => {
    const { page, errors, close } = await open('/?capture', DESKTOP, { storage: { 'pm-sound-enabled:apollo': '1' } });
    try {
      await page.evaluate(() => { __pmCapture.soundSeconds = 8; location.hash = 'apollo'; });
      await sceneShown(page);
      const controls = await page.evaluate(() => [...document.querySelectorAll('#experience-container :is(button, input, fieldset)')].map(el => el.getClientRects().length));
      expect(controls.length).toBeGreaterThan(5);
      expect(controls.filter(Boolean)).toEqual([]);
      await page.evaluate((n, ms) => {
        document.querySelector('.apollo-ambient').click();
        for (let i = 0; i < n; i++) __pmCapture.step(ms);
      }, 240, FRAME);
      await page.evaluate(() => __pmCapture.renderSound());
      const peak = await page.evaluate(() => {
        const bytes = Uint8Array.from(atob(__pmCapture.soundChunk(0, 8 * 48000)), c => c.charCodeAt(0));
        return new Float32Array(bytes.buffer).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      });
      expect(peak).toBeGreaterThan(0.001);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
