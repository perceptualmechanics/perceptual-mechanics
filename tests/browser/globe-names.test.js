import { describe, test, expect } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { slug } from '../../src/euphonia/euphonia.places.js';

const regions = data('regions').data;

// The globe's names stand where they're anchored, and none covers another:
// a lesser name gives way to a greater until there's room for it (place()
// in euphonia.map.js). Only regions' names, the chapters' ways in, may meet,
// one over the other. Read from the page: each shown name's letters, its
// text's width by an em of its height, on the whole globe and on every
// chapter's region.
const meeting = () => {
  const names = [...document.querySelectorAll(':is(.map-region, .map-circle-name, .map-book-name):not([hidden])')].map(e => {
    const range = document.createRange();
    range.selectNodeContents(e.matches('.map-region') ? e.firstChild : e);
    const r = range.getBoundingClientRect(), em = parseFloat(getComputedStyle(e).fontSize);
    return { name: e.textContent.replace(', on the globe', ''), region: e.matches('.map-region'), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, em };
  });
  const met = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = names[i], b = names[j];
    if (a.region && b.region) continue;
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.em + b.em) / 2) met.push(`${a.name} / ${b.name}`);
  }
  return { shown: names.length, met };
};

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the globe\'s names on a %s', (_, size) => {
  test.each([['the whole globe', ''], ...regions.map(r => [r.name, `#${slug(r.name)}`])])('none covers another: %s', async (_, hash) => {
    const { page, errors, close } = await open(`/euphonia/?theme=letters${hash}`, size);
    try {
      if (!hash) await page.click('#tab-map');
      await page.waitForFunction(() => document.querySelector('.map-stage.is-drawn'));
      // The glass settled where the address sends it: its names unmoved for
      // a quarter of a second of frames.
      await page.evaluate(() => new Promise(done => {
        let last = '', same = 0;
        const look = () => {
          const now = [...document.querySelectorAll('.map-region, .map-book-name')].map(e => `${e.hidden}${e.style.transform}`).join();
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 15) done(); else requestAnimationFrame(look);
        };
        look();
      }));
      const got = await page.evaluate(meeting);
      expect(got.shown).toBeGreaterThan(0);
      expect(got.met).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
