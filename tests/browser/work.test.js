// The front door (/work/, scripts/work.js): served under the live policy it
// loads whole, its loops play only while on screen and never under reduced
// motion, axe finds nothing, and the landing has the way to it.
import { describe, test, expect } from 'vitest';
import { open, axe, PHONE } from './page.js';

const REDUCE = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
const loops = () => [...document.querySelectorAll('.work-visual video')].map(v => ({ paused: v.paused, time: v.currentTime }));
const show = (page, selector) => page.evaluate(sel => document.querySelector(sel).scrollIntoView({ block: 'center' }), selector);
const playing = page => page.waitForFunction(() => {
  const v = document.querySelector('.work-visual video');
  return !v.paused && v.currentTime > 0.5;
});

describe('the front door', () => {
  test('loads under the policy, plays its loops in view and stops them out of it', async () => {
    const { page, errors, close } = await open('/work/', PHONE);
    // A request the policy refuses is reported on the console, not thrown.
    const refused = [];
    page.on('console', m => { if (m.type() === 'error') refused.push(m.text()); });
    try {
      const atTop = await page.evaluate(loops);
      expect(atTop.length).toBe(2);
      expect(atTop.every(l => l.paused)).toBe(true);
      await show(page, '.work-visual video');
      await playing(page);
      await show(page, '.work-contact');
      await page.waitForFunction(() => [...document.querySelectorAll('.work-visual video')].every(v => v.paused));
      expect(await axe(page, 'body')).toEqual([]);
      expect(errors).toEqual([]);
      expect(refused).toEqual([]);
    } finally { await close(); }
  });

  test('under reduced motion the loops never start', async () => {
    const { page, close } = await open('/work/', PHONE, { media: REDUCE });
    try {
      await show(page, '.work-visual video');
      await new Promise(r => setTimeout(r, 1000));
      expect(await page.evaluate(loops)).toEqual([{ paused: true, time: 0 }, { paused: true, time: 0 }]);
    } finally { await close(); }
  });

  test('the landing leads to it', async () => {
    const { page, close } = await open('/', PHONE);
    try {
      const link = await page.evaluate(() => {
        const a = document.querySelector('.landing-maker a');
        const box = a.getBoundingClientRect();
        return { href: a.getAttribute('href'), onScreen: box.bottom <= innerHeight && box.top >= 0 };
      });
      expect(link).toEqual({ href: '/work/', onScreen: true });
    } finally { await close(); }
  });
});
