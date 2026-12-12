// The scenes themselves and the addresses that open them: an address the
// site can't read leaves the page whole, quick Backs and Forwards all count,
// motion reduced stills the panels and Apollo's tile, the Orrery's story opens
// by address and by touch, the Theater's headings are said, and Apollo's
// Sunlight strikes its lines whether or not the browser lets it sound.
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

describe('Back and Forward, quicker than the crossfade', () => {
  const shown = scene => document.querySelector('#experience-overlay').classList.contains('active')
    && document.querySelector('#experience-overlay').dataset.scene === scene && document.querySelector('#experience-container canvas');
  const opened = async () => {
    const got = await open('/', DESKTOP);
    for (const scene of ['sphere', 'orbiter']) {
      await got.page.click(`.nav-icon[data-scene="${scene}"]`);
      await got.page.waitForFunction(shown, {}, scene);
    }
    return got;
  };
  const go = (page, ...steps) => page.evaluate(async steps => {
    for (const step of steps) { history.go(step); await new Promise(r => setTimeout(r, 150)); }
  }, steps);
  test('two Backs reach the gallery', async () => {
    const { page, errors, close } = await opened();
    try {
      await go(page, -1, -1);
      await page.waitForFunction(() => document.querySelector('#landing').checkVisibility() && !document.querySelector('#experience-container canvas'), { timeout: 10_000 });
      expect(await page.evaluate(() => location.hash)).toBe('');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('a Back and a Forward leave the scene showing', async () => {
    const { page, errors, close } = await opened();
    try {
      await go(page, -1, 1);
      // Past both crossfades, whichever way the page took them.
      await new Promise(r => setTimeout(r, 2000));
      expect(await page.evaluate(() => location.hash)).toBe('#orbiter');
      expect(Boolean(await page.evaluate(shown, 'orbiter'))).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

const REDUCED = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
// Each line Apollo strikes is marked by a small dot over the band, the only
// arcs it draws in this ink.
const countMarks = () => {
  window.marks = 0;
  const arc = CanvasRenderingContext2D.prototype.arc;
  CanvasRenderingContext2D.prototype.arc = function (...a) {
    if (/^rgba\(240, 228, 196/.test(this.fillStyle)) window.marks++;
    return arc.apply(this, a);
  };
};

describe('with motion reduced', () => {
  test.each(['sphere', 'orbiter', 'library', 'harmonics'])('%s\'s panel arrives without sliding', async scene => {
    const { page, errors, close } = await open(`/#${scene}`, DESKTOP, { media: REDUCED });
    try {
      await page.waitForSelector(`.${scene}-panel`);
      expect(await page.$eval(`.${scene}-panel`, p => [p.classList.add('open'), getComputedStyle(p).transitionDuration][1])).toBe('0s');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('Apollo\'s tile strikes nothing', async () => {
    const { page, errors, close } = await open('/', DESKTOP, { media: REDUCED, before: countMarks });
    try {
      await page.waitForSelector('#preview-apollo canvas');
      // At 0.55 notes a second, ten silent seconds by chance are one in 250.
      await new Promise(r => setTimeout(r, 10_000));
      expect(await page.evaluate(() => window.marks)).toBe(0);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('the Orrery\'s story', () => {
  test('opens by its address, and closing it clears the address', async () => {
    const { page, errors, close } = await open('/#orrery/1', DESKTOP);
    try {
      await page.waitForSelector('.orrery-panel.open');
      await page.click('.orrery-panel-close');
      expect(await page.evaluate(() => location.hash)).toBe('#orrery');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('a tap on a phone isn\'t taken to lock a pointer it hasn\'t got', async () => {
    const { page, errors, close } = await open('/#orrery', PHONE, { before: () => {
      window.locks = 0;
      Element.prototype.requestPointerLock = () => { window.locks++; return Promise.resolve(); };
    } });
    try {
      await page.waitForSelector('.orrery-walkpad');
      await page.touchscreen.tap(187, 300);
      expect(await page.evaluate(() => window.locks)).toBe(0);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('the Theater, to a listener', () => {
  test('each scene\'s heading is said as it opens, after the intermission and ahead of a line', async () => {
    const { page, errors, close } = await open('/#theater', DESKTOP, { media: REDUCED });
    try {
      await page.waitForSelector('.tab-actor');
      const { first, card, opening, back } = await page.evaluate(() => {
        const $ = q => document.querySelector(q);
        const step = act => $(`.tab-btn[data-act="${act}"]`).click();
        const now = () => ({ heading: $('.tab-slug').textContent.slice(2, -2), said: $('.tab-sr-live').textContent });
        const first = now();
        while (!$('.tab-interstitial').classList.contains('on')) step('next');
        const card = { ...now(), main: $('.tab-inter-main').textContent };
        step('next');
        const opening = now();
        step('prev'); step('prev');
        return { first, card, opening, back: now() };
      });
      expect(first.said).toBe(first.heading);
      expect(card.said).toContain(card.main);
      expect(card.said).not.toContain(card.heading);
      expect(opening.said).toBe(opening.heading);
      expect(opening.heading).not.toBe(first.heading);
      expect(back.heading).toBe(first.heading);
      expect(back.said.startsWith(`${back.heading} `)).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('Apollo\'s Sunlight, with sound on from an earlier visit', () => {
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
