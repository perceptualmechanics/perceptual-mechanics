// The builder's sheet on paper (euphonia.css, @media print): a printed
// character sheet, in the order the book's own pregen sheets keep (who, the
// abilities in boxes, the fight in boxes, the skills, then the rest), every
// fold open with no marker, starting on the first page in every browser.
// A level 20 Revelator (tests/fixtures/revelator-20.url) fills it.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { open, DESKTOP } from './page.js';

const link = readFileSync(new URL('../fixtures/revelator-20.url', import.meta.url), 'utf8').trim();

describe('the printed sheet', () => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open(link, DESKTOP));
    await page.waitForSelector('.sheet .sheet-stat');
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    await page.emulateMediaType('print');
  });
  afterAll(() => close());

  test('stands in no grid or flex box, which Firefox won\'t split across pages', async () => {
    const boxes = await page.evaluate(() => {
      const out = [];
      for (let e = document.querySelector('.sheet').parentElement; e; e = e.parentElement) {
        const d = getComputedStyle(e).display;
        if (/grid|flex/.test(d)) out.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')}: ${d}`);
      }
      return out;
    });
    expect(boxes).toEqual([]);
  });

  test('sets the abilities and the fight in boxes, then the skills, before everything else', async () => {
    const got = await page.evaluate(() => {
      const top = sel => document.querySelector(sel).getBoundingClientRect().top;
      const block = has => [...document.querySelectorAll('.sheet > .sheet-block')].find(b => b.querySelector(`:scope > ${has}`));
      const rows = [...document.querySelectorAll('.sheet-abilities tbody tr')].map(r => r.getBoundingClientRect().top);
      const after = [...document.querySelectorAll('.sheet > .sheet-block')].filter(b => !b.querySelector(':scope > :is(.sheet-abilities, .sheet-stats, .sheet-skills)') && b !== document.querySelector('.sheet-head + .sheet-block'));
      const skills = block('.sheet-skills').getBoundingClientRect();
      return {
        abilitiesInARow: new Set(rows.map(Math.round)).size,
        boxes: getComputedStyle(document.querySelector('.sheet-abilities tr')).borderTopStyle,
        order: top('.sheet-head') < block('.sheet-abilities').getBoundingClientRect().top && block('.sheet-abilities').getBoundingClientRect().top < block('.sheet-stats').getBoundingClientRect().top && block('.sheet-stats').getBoundingClientRect().top < skills.top,
        restAfterSkills: after.every(b => b.getBoundingClientRect().top >= skills.bottom),
        rest: after.length,
      };
    });
    expect(got).toMatchObject({ abilitiesInARow: 1, boxes: 'solid', order: true, restAfterSkills: true });
    expect(got.rest).toBeGreaterThan(0);
  });

  test('prints every fold open, its title without the marker', async () => {
    const folds = await page.evaluate(() => [...document.querySelectorAll('.sheet details')].map(d => ({ open: d.open, marker: getComputedStyle(d.querySelector('summary')).listStyleType })));
    expect(folds.length).toBeGreaterThan(0);
    expect(folds.filter(f => !f.open || f.marker !== 'none')).toEqual([]);
  });

  test('sets its text at the sheet\'s size, not the screen\'s', async () => {
    const got = await page.evaluate(() => {
      const sheet = parseFloat(getComputedStyle(document.querySelector('.builder .sheet')).fontSize);
      // A fold's own paragraphs, not its notes (set smaller on purpose).
      const sizes = [...document.querySelectorAll('.builder .sheet details > div p:not([class])')].map(p => parseFloat(getComputedStyle(p).fontSize) / sheet);
      return { print: matchMedia('print').matches, tab: document.documentElement.dataset.tab, sheet, sizes };
    });
    expect(got).toMatchObject({ print: true, tab: 'builder' });
    expect(got.sizes.length).toBeGreaterThan(0);
    expect(got.sizes.filter(r => Math.abs(r - 1) > 0.01)).toEqual([]);
  });

  test('no script errors', () => expect(errors).toEqual([]));
});
