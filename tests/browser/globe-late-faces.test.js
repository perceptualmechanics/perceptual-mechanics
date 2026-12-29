// The Globe's panel on a slow load, whose faces come after the reader has: the
// place they were sent to stays where they can read it, in every theme.
import { describe, test, expect } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';
import { landing, arrived } from './folds.js';

const regions = data('regions').data;
const above = r => [r.opening, ...r.sections.filter(s => !s.dm).map(s => s.text)].join('\n'); // what a player reads of a chapter

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Globe\'s panel on a %s', (_, size) => {
  // A slow load: the page's faces (font-display: swap) arrive after the fold
  // is placed, and the text they reflow above it would carry it away, under
  // the bar or out of view. The faces are held until the fold has landed,
  // then let through; it must land again where it was, in every theme.
  describe.each(THEMES)('a fold\'s address in %s, its faces arriving late', theme => {
    const americas = regions.find(r => r.name === 'The Americas'), fold = americas.folds.at(-1);
    test(`#${fold.anchor} stays clear of the bar once its faces arrive`, async () => {
      const { page, close } = await open('/euphonia/', size);
      try {
        const held = [];
        await page.setRequestInterception(true);
        page.on('request', r => (r.resourceType() === 'font' ? held.push(r) : r.continue()));
        await page.goto(`${page.url().split('#')[0]}?theme=${theme}#${fold.anchor}`, { waitUntil: 'domcontentloaded' });
        await arrived(page, fold.anchor);
        expect(await page.evaluate(() => document.fonts.status)).toBe('loading');
        for (const r of held.splice(0)) r.continue();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))).then(() => true));
        expect(await landing(page, fold.anchor)).toMatchObject({ opens: true, inView: true, clearOfBar: true, focused: true });
        // And still at the panel's top, not carried down it: the panel scrolls
        // in whole pixels from fractional layout, so a fold lands a pixel or so
        // under the bar's edge (0.5 to 1.4 in every theme on a fast load).
        const below = await page.evaluate(id => document.querySelector(`.map-panel-content #${id} > summary`).getBoundingClientRect().top - document.querySelector('.map-panel-bar').getBoundingClientRect().bottom, fold.anchor);
        expect(below).toBeLessThan(2);
      } finally { await close(); }
    });
  });

  // The same for a place the chapter only names: the panel scrolls its
  // mention to the middle, and the faces arriving must leave it there.
  describe.each(THEMES)('a mention in %s, its faces arriving late', theme => {
    const europe = regions[0], folded = new Set(europe.folds.map(f => f.name));
    const chapter = above(europe);
    const named = europe.places.find(p => !folded.has(p.name) && chapter.includes(p.name));
    test(`${named.name} stays at the panel's middle once its faces arrive`, async () => {
      const { page, close } = await open('/euphonia/', size);
      try {
        const held = [];
        await page.setRequestInterception(true);
        page.on('request', r => (r.resourceType() === 'font' ? held.push(r) : r.continue()));
        await page.goto(`${page.url().split('#')[0]}?theme=${theme}#${europe.name.toLowerCase()}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.map-panel-region:not([hidden]) .map-chapter-more');
        await page.$eval('.map-panel-placed summary', s => s.closest('details').open || s.click());
        await page.evaluate(n => [...document.querySelectorAll('.map-panel-places button')].find(b => b.textContent.split(',')[0] === n).click(), named.name);
        await page.waitForFunction(n => document.activeElement?.matches('mark.map-mention') && document.activeElement.textContent.includes(n), {}, named.name);
        expect(await page.evaluate(() => document.fonts.status)).toBe('loading');
        for (const r of held.splice(0)) r.continue();
        await page.evaluate(() => document.fonts.ready);
        // The panel glides there again once they have, and on a slow machine
        // it can stand still for many frames before it starts, where the text
        // carried it. So wait for the mark to reach the middle and stay there;
        // a panel that never brings it back times out and fails.
        await page.waitForFunction(() => new Promise(done => {
          const panel = document.querySelector('.map-panel'), mark = document.activeElement;
          let held = 0;
          const look = () => {
            const pinned = panel.scrollTop === 0 || panel.scrollTop >= panel.scrollHeight - panel.clientHeight - 1;
            const fromMiddle = mark.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientHeight / 2;
            if (pinned || Math.abs(fromMiddle) >= 2) done(false);
            else if (++held === 10) done(true);
            else requestAnimationFrame(look);
          };
          look();
        }), { timeout: 20_000 });
      } finally { await close(); }
    });
  });
});
