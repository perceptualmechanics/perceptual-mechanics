// The Globe's side panel: the People directory, the region chapters with
// their place folds, and the links between them. Who lives where, how many
// folds there are, which sections a chapter has: all read from the data
// (people.json, regions.json), so these tests follow the book as it grows.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';

const people = data('people').data.directory;          // everyone, each with a region and a place
const regions = data('regions').data;                    // the nine chapters, each with sections and place folds
const FOLDS = regions.flatMap(r => r.folds).length;      // every place fold in the book
const at = anchor => people.filter(p => p.anchor === anchor).map(p => p.name); // who lives at a fold

// Where a fold has landed after a link or an address: open (and every fold
// around it), in the panel's view, clear of the panel's top bar, focused, and
// the people it names. `id` is the fold's id, e.g. 'place-europe-venice'.
const landing = (page, id) => page.evaluate(id => {
  const f = document.querySelector(`.map-panel-content #${id}`), panel = document.querySelector('.map-panel');
  if (!f) return null;
  let opens = true;
  for (let d = f; d; d = d.parentElement.closest('details')) opens &&= d.open;
  const fr = f.getBoundingClientRect(), pr = panel.getBoundingClientRect();
  return {
    region: document.querySelector('.map-panel-title').textContent,
    opens,
    inView: fr.top >= pr.top - 1 && fr.top < pr.bottom - 40,
    clearOfBar: document.querySelector('.map-panel-bar').getBoundingClientRect().bottom <= f.querySelector('summary').getBoundingClientRect().top + 0.5,
    focused: document.activeElement === f.querySelector('summary'),
    people: [...f.querySelectorAll(':scope > p > strong > .map-person')].map(b => b.firstChild.textContent),
  };
}, id);
// Wait until a fold's heading has focus: that's the page saying "I've arrived".
const arrived = (page, id) => page.waitForFunction(id => document.activeElement === document.querySelector(`.map-panel-content #${id} > summary`), {}, id);

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Globe\'s panel on a %s', (_, size) => {
  describe('People', () => {
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open('/euphonia/#people', size));
      await page.waitForSelector('.map-panel-people:not([hidden]) li.person');
    });
    afterAll(() => close());

    test('a directory of everyone, each linked to their place, by region, with Notable People under it', async () => {
      const got = await page.evaluate(() => {
        const pg = document.querySelector('.map-panel-people'), li = [...pg.querySelectorAll('li.person')];
        return { people: li.length, linked: li.filter(l => l.querySelector('a[href^="#place-"]')).length, groups: pg.querySelectorAll('.people-group').length, notable: !!pg.querySelector('.people-notes#notable-people p') };
      });
      expect(got).toEqual({ people: people.length, linked: people.length, groups: regions.length, notable: true });
    });

    test('Notable People isn\'t a filter; it shows with everyone and hides when narrowed to a region', async () => {
      const got = await page.evaluate(region => {
        const s = document.querySelector('.people-in'), notes = document.querySelector('.people-notes');
        const offered = [...s.options].map(o => o.value), before = !notes.hidden;
        s.value = region; s.dispatchEvent(new Event('change'));
        const narrowed = notes.hidden;
        s.value = ''; s.dispatchEvent(new Event('change'));
        return { isOption: offered.some(v => /notable/.test(v)), before, narrowed, after: !notes.hidden, said: document.querySelector('.people-said').textContent };
      }, await page.$eval('.people-in option:nth-child(2)', o => o.value));
      expect(got).toEqual({ isOption: false, before: true, narrowed: true, after: true, said: `${people.length} people.` });
    });

    test('searching by name finds the one person', async () => {
      const surname = people[0].name.split(' ').at(-1).toLowerCase(); // e.g. "zorzi"
      const matches = people.filter(p => p.name.toLowerCase().includes(surname)).length;
      await page.$eval('.people-name', (i, q) => { i.value = q; i.dispatchEvent(new Event('input')); }, surname);
      expect(await page.$eval('.people-said', s => s.textContent)).toBe(matches === 1 ? 'One person.' : `${matches} people.`);
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('a place link from People', () => {
    const first = people[0]; // the directory's first person, and the fold they live at
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open('/euphonia/#people', size));
      await page.waitForSelector('.map-panel-people:not([hidden]) li.person');
    });
    afterAll(() => close());

    const follow = () => page.evaluate(name => {
      const a = [...document.querySelectorAll('.map-panel-people li.person')].find(l => l.dataset.name === name).querySelector('a[href^="#place-"]');
      a.click();
      return a.getAttribute('href').slice(1);
    }, first.name);

    test(`opens ${first.name}'s region at their fold: open, in view, clear of the bar, focused`, async () => {
      const id = await follow();
      expect(id).toBe(first.anchor);
      await arrived(page, id);
      expect(await landing(page, id)).toEqual({ region: first.region, opens: true, inView: true, clearOfBar: true, focused: true, people: at(id) });
    });

    test('the same link again, back from People with the fold closed, opens it again', async () => {
      await page.click('.map-panel-back button');
      await page.evaluate(() => [...document.querySelectorAll('.map-panel-contents button')].find(b => /^People$/.test(b.textContent.trim())).click());
      await page.waitForSelector('.map-panel-people:not([hidden])');
      await page.evaluate(id => document.querySelector(`.map-panel-content #${id}`)?.removeAttribute('open'), first.anchor);
      const id = await follow();
      await arrived(page, id);
      expect(await landing(page, id)).toMatchObject({ region: first.region, opens: true, inView: true });
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('a fold\'s own address', () => {
    // A fold in the Americas: its address opens the chapter straight at it.
    const americas = regions.find(r => r.name === 'The Americas'), fold = americas.folds.at(-1);
    let page, close;
    beforeAll(async () => {
      ({ page, close } = await open(`/euphonia/#${fold.anchor}`, size));
      await arrived(page, fold.anchor);
    });
    afterAll(() => close());

    test(`#${fold.anchor} opens there, with its people`, async () => {
      expect(await landing(page, fold.anchor)).toMatchObject({ region: americas.name, opens: true, clearOfBar: true, people: at(fold.anchor) });
    });

    test('across every chapter: every fold is there, no fold heading holds a button or link, and no @at line shows', async () => {
      const got = await page.evaluate(() => {
        const t = [...document.querySelectorAll('template.map-chapter')].map(t => t.content);
        return {
          folds: t.reduce((n, c) => n + c.querySelectorAll('details.map-chapter-place[id^="place-"]').length, 0),
          controlsInHeadings: t.reduce((n, c) => n + c.querySelectorAll('summary button, summary a').length, 0),
          atLines: t.reduce((n, c) => n + (c.textContent.match(/@at/g) || []).length, 0),
        };
      });
      expect(got).toEqual({ folds: FOLDS, controlsInHeadings: 0, atLines: 0 });
    });
  });

  describe('a region chapter and its place list', () => {
    const europe = regions[0];
    const folded = new Set(europe.folds.map(f => f.name));
    const withFold = europe.folds[0];                                    // a place with a fold of its own
    const chapter = europe.sections.map(s => s.text).join('\n');
    const named = europe.places.find(p => !folded.has(p.name) && chapter.includes(p.name)); // no fold, but named in the text
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(`/euphonia/#${europe.name.toLowerCase()}`, size));
      await page.waitForSelector('.map-panel-region:not([hidden]) .map-chapter-more');
    });
    afterAll(() => close());

    test('opens on its first section, the rest folded', async () => {
      const got = await page.evaluate(() => ({
        open: [...document.querySelectorAll('.map-panel-content > h3')].map(h => h.textContent),
        folded: document.querySelectorAll('.map-panel-content details.map-chapter-more:not([open])').length,
      }));
      expect(got).toEqual({ open: [europe.sections[0].heading], folded: europe.sections.length - 1 });
    });

    const pick = name => page.evaluate(n => [...document.querySelectorAll('.map-panel-places button')].find(b => b.textContent.split(',')[0] === n).click(), name);

    test(`${withFold.name}, from the place list, opens its fold, focused, clear of the bar`, async () => {
      await pick(withFold.name);
      await arrived(page, withFold.anchor);
      expect(await landing(page, withFold.anchor)).toMatchObject({ opens: true, focused: true, clearOfBar: true });
    });

    test(`${named.name}, with no fold, goes to where the chapter names it`, async () => {
      await pick(named.name);
      await page.waitForFunction(n => document.activeElement?.matches('mark.map-mention') && document.activeElement.textContent.includes(n), {}, named.name);
    });

    test('axe finds no problems in the chapter', async () => expect(await axe(page, '.map-panel')).toEqual([]));
    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('the sheet dialog on a slow connection', () => {
    let page, close;
    beforeAll(async () => {
      ({ page, close } = await open('/euphonia/#people', size));
      await page.waitForSelector('.map-panel-people:not([hidden]) a.sheet-link');
    });
    afterAll(() => close());

    test('is named while the sheet loads, then by the sheet itself', async () => {
      // Slow the network right down, so we can catch the dialog mid-load.
      await page.emulateNetworkConditions({ download: 50_000, upload: 50_000, latency: 1500 });
      await page.click('.map-panel-people a.sheet-link');
      const loading = await page.waitForFunction(() => {
        const d = document.querySelector('dialog.sheet-dialog');
        return d?.open && document.getElementById(d.getAttribute('aria-labelledby'))?.textContent;
      });
      expect(await loading.jsonValue()).toBe('Opening the sheet…');
      await page.emulateNetworkConditions(null); // back to full speed
      await page.waitForFunction(() => document.getElementById('sheet-dialog-title')?.tagName === 'H2', { timeout: 20_000 });
    });
  });
});

// Accessibility in every theme: the People page and two folds, each theme
// checked by axe. (Colours change per theme, so contrast is worth checking in
// each.) One page per theme, moved from address to address as a reader's
// links move it: each check waits for its own view, in that theme, standing
// still.
describe.each(THEMES)('the %s theme', theme => {
  const europe = regions[0].folds[0].anchor, americas = regions.find(r => r.name === 'The Americas').folds.at(-1).anchor;
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(`/euphonia/?theme=${theme}`, DESKTOP));
  });
  afterAll(() => close());

  test.each([
    ['People', 'people', () => page.waitForSelector('.map-panel-people:not([hidden]) li.person', { visible: true })],
    ['a fold in Europe', europe, () => arrived(page, europe)],
    ['a fold in the Americas', americas, () => arrived(page, americas)],
  ])('axe finds no problems on %s', async (_, hash, ready) => {
    await page.evaluate(h => { location.hash = h; }, hash);
    await ready();
    await still(page, '.map-panel');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    expect(await axe(page, '.map-panel')).toEqual([]);
  });
});
