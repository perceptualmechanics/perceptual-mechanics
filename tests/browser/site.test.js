// The main site (perceptualmechanics.com itself, not Euphonia). For now one
// check, on reduced motion: someone who asks their system for less motion
// still gets every picture, just without the animation. The quiz's wheel is
// drawn per phase; with motion reduced it must still redraw when the phase
// changes.
import { describe, test, expect } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';

// A fingerprint of what a canvas shows: every tenth pixel value folded into
// one number. Two different pictures give different numbers. It's defined
// inside the page (window.fingerprint), so the waits below can call it there.
const FINGERPRINT = `window.fingerprint = () => {
  const c = document.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 40) h = (h * 31 + d[i]) | 0;
  return h;
}`;

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the quiz with reduced motion on a %s', (_, size) => {
  test('the wheel redraws when the phase changes', async () => {
    const { page, errors, close } = await open('/#quiz/5', size, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try {
      // Wait until the wheel has drawn something (a blank canvas is all zeros).
      await page.waitForFunction(() => {
        const c = document.querySelector('canvas');
        return c && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v);
      });
      await page.evaluate(FINGERPRINT);
      const before = await page.evaluate(() => window.fingerprint());
      await page.evaluate(() => { location.hash = 'quiz/9'; });
      // Wait for a different picture; if it never comes, this times out and fails.
      await page.waitForFunction(was => window.fingerprint() !== was, { timeout: 10_000 }, before);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
