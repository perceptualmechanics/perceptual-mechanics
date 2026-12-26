// The rooftop, A First Look's opening game: every step is reached by the
// choices alone, in the book's own words, and the dice roll what they say.
import { describe, test, expect } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { plain } from '../../src/euphonia/euphonia.markdown.js';

const roof = data('rooftop').data;
const shown = page => page.$$eval('.roof-step:not([hidden])', s => s.map(x => x.dataset.step));
const at = (page, step) => page.waitForFunction(s => document.querySelector('.roof-step:not([hidden])')?.dataset.step === s, {}, step);

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the rooftop on a %s', (_, size) => {
  test('the choices reach every step, and Back takes one back', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop', size);
    try {
      await at(page, 'rooftop');
      expect(await page.evaluate(() => scrollY)).toBe(0);
      const seen = new Set(), queue = ['rooftop'];
      while (queue.length) {
        const step = queue.shift();
        if (seen.has(step)) continue;
        seen.add(step);
        await page.evaluate(s => { location.hash = `#${s}`; }, step);
        await at(page, step);
        queue.push(...await page.$$eval('.roof-step:not([hidden]) a[href^="#rooftop"]', as => as.map(a => a.hash.slice(1))));
      }
      expect([...seen].sort()).toEqual(['rooftop', ...roof.steps.map(s => `rooftop-${s.n}`), 'rooftop-next'].sort());
      await page.evaluate(() => { location.hash = '#rooftop'; });
      await at(page, 'rooftop');
      await page.click('.roof-step:not([hidden]) a[href="#rooftop-3"]');
      await at(page, 'rooftop-3');
      expect(await page.evaluate(() => document.activeElement.id)).toBe('rooftop-3-title');
      await page.goBack();
      await at(page, 'rooftop');
      expect(await shown(page)).toEqual(['rooftop']);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('each step says what the book says, and nothing is out of place', async () => {
    const { page, close } = await open('/euphonia/#rooftop-3', size);
    try {
      await at(page, 'rooftop-3');
      const words = s => plain(s).replace(/^[>\-\s]+/gm, '').replace(/\s+/g, ' ').trim();
      const read = await page.$$eval('.roof-step', steps => steps.map(s => [...s.querySelectorAll('p:not(.roof-dice, .roof-book), li')].filter(e => !e.closest('details') && !(e.children.length === 1 && e.firstElementChild.hash === '#rooftop-next')).map(e => e.textContent.trim()).join(' ').replace(/\s+/g, ' ')));
      expect(read).toEqual([roof.lead, ...roof.steps.map(s => s.text), roof.after.text].map(words));
      expect(await axe(page, '#the-rooftop')).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    } finally { await close(); }
  });

  test('a die rolls its own sides, and a tab left and come back to is where it was', async () => {
    const { page, close } = await open('/euphonia/#rooftop-3', size);
    try {
      await at(page, 'rooftop-3');
      for (const sides of [20, 6]) {
        const rolls = await page.evaluate(n => { const b = document.querySelector(`.roof-step:not([hidden]) [data-die="${n}"]`), out = b.parentElement.querySelector('output'); return Array.from({ length: 400 }, () => { b.click(); return out.textContent; }); }, sides);
        expect(new Set(rolls)).toEqual(new Set(Array.from({ length: sides }, (_, i) => `d${sides}: ${i + 1}`)));
      }
      await page.click('#tab-books');
      await page.click('#tab-rooftop');
      expect(await page.evaluate(() => location.hash)).toBe('#rooftop-3');
      expect(await shown(page)).toEqual(['rooftop-3']);
    } finally { await close(); }
  });
});
