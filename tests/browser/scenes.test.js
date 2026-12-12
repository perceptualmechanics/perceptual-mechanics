// The scenes themselves and the addresses that open them: an address the
// site can't read leaves the page whole, and Apollo's Sunlight strikes its
// lines whether or not the browser lets it sound.
import { describe, test, expect } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('an address that can\'t be decoded, on a %s', (_, size) => {
  test('opens the landing, with everything on it working', async () => {
    const { page, errors, close } = await open('/#%', size);
    try {
      expect(await page.evaluate(() => location.hash)).toBe('');
      // The colophon is built after the address is read.
      await page.waitForSelector('.colophon-mark');
      // And the same address typed over an open scene goes back to the landing.
      await page.evaluate(() => { location.hash = 'quiz'; });
      await page.waitForFunction(() => document.querySelector('#experience-container canvas'));
      await page.evaluate(() => { location.hash = '%E0%A4%A'; });
      await page.waitForFunction(() => location.hash === '' && !document.querySelector('#experience-container canvas'));
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('Apollo\'s Sunlight, with sound on from an earlier visit', () => {
  // Each struck line is marked by a small dot over the band, the only arcs
  // Apollo draws in this ink.
  const countMarks = () => {
    window.marks = 0;
    const arc = CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.arc = function (...a) {
      if (/^rgba\(240, 228, 196/.test(this.fillStyle)) window.marks++;
      return arc.apply(this, a);
    };
  };
  // A direct link hasn't been clicked yet, so the browser holds the audio
  // context suspended, and its clock at zero. The stub keeps it so however
  // this Chrome treats autoplay.
  const holdAudio = () => { AudioContext.prototype.resume = () => new Promise(() => {}); const C = AudioContext; window.AudioContext = class extends C { constructor() { super(); this.suspend(); } }; };
  test('a direct link strikes lines before the first click', async () => {
    const { page, errors, close } = await open('/', DESKTOP, { storage: { 'pm-sound-enabled:apollo': '1' }, before: `(${countMarks})(); (${holdAudio})();` });
    try {
      await page.evaluate(() => { location.hash = 'apollo/ca63,fe60,h50,mg40,na40,sun'; });
      await page.waitForSelector('#experience-container canvas');
      // The landing's own Apollo preview strikes lines too, and is paused now.
      await page.waitForFunction(() => document.querySelector('.apollo-sound-toggle')?.getAttribute('aria-pressed') === 'true');
      await page.evaluate(() => new Promise(r => setTimeout(r, 1500)));
      await page.evaluate(() => { window.marks = 0; });
      // At 0.55 notes a second, sixty silent seconds would be a chance in e^33.
      await page.waitForFunction(() => window.marks > 0, { timeout: 50_000 });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
