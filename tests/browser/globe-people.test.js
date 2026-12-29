// The Globe's side panel: the People directory, the region chapters with
// their realms' folds, and the links between them. Who lives where, how many
// folds there are, which sections a chapter has: all read from the data
// (people.json, regions.json), so these tests follow the book as it grows.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { landing, arrived } from './folds.js';

const people = data('people').data.directory;          // everyone, each with a region and a place
const sidebars = data('people').data.notable.blocks.filter(b => b.text?.startsWith('>')); // Notable People's boxes
const secrets = data('people').data.regions.flatMap(r => r.secret.map(p => ({ ...p, region: r.region }))); // the people only the DM meets
const regions = data('regions').data;                    // the nine chapters, each with sections and its realms' folds
const FOLDS = regions.flatMap(r => r.folds).length;      // every realm's fold in the book
const shown = r => r.sections.filter(s => !s.dm); // a chapter's sections on the globe: For the DM stays in the book
const above = r => [r.opening, ...shown(r).map(s => s.text)].join('\n'); // what a player reads of a chapter
const at = anchor => people.filter(p => p.anchor === anchor).map(p => p.name); // who lives at a fold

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

    // Set as a plain paragraph, a sidebar prints its markdown's own marks.
    test('a sidebar in the panels is set as one, with no quote mark left in the text', async () => {
      const got = await page.evaluate(() => ({
        sidebars: document.querySelectorAll('.people-notes blockquote').length,
        marks: [...document.querySelectorAll('.map-panel-page p')].map(p => p.textContent.trim()).filter(t => t.startsWith('>')).map(t => t.slice(0, 40)),
      }));
      expect(got).toEqual({ sidebars: sidebars.length, marks: [] });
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
    const withFold = europe.folds.find(f => f.place);                    // a place that is a realm of its own
    const chapter = above(europe);
    const named = europe.places.find(p => !folded.has(p.name) && chapter.includes(p.name)); // no fold, but named in the text
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(`/euphonia/#${europe.name.toLowerCase()}`, size));
      await page.waitForSelector('.map-panel-region:not([hidden]) .map-chapter-more');
    });
    afterAll(() => close());

    // What a newcomer reads first stands open, before any list: the opening
    // and Playing Here. The rest folds, and the places, already on the map,
    // fold last under their count.
    test('opens on its opening and Playing Here, the rest and its places folded', async () => {
      const got = await page.evaluate(() => {
        const region = document.querySelector('.map-panel-region');
        const placed = region.querySelector('.map-panel-placed');
        return {
          opening: region.querySelector('.map-panel-content').firstElementChild.matches('p') && region.querySelector('.map-panel-content').textContent.indexOf('The one thing to remember:') < region.querySelector('.map-panel-content').textContent.indexOf('Playing Here'),
          open: [...region.querySelectorAll('.map-panel-content > h3')].map(h => h.textContent),
          folded: region.querySelectorAll('.map-panel-content details.map-chapter-more:not([open])').length,
          placed: { open: placed.open, title: placed.querySelector('summary').textContent, last: placed.compareDocumentPosition(region.querySelector('.map-panel-content')) === Node.DOCUMENT_POSITION_PRECEDING },
          firstList: [...region.querySelectorAll('ul')].find(u => u.checkVisibility())?.className ?? null,
        };
      });
      expect(got).toEqual({
        opening: true,
        open: ['Playing Here'],
        folded: shown(europe).length - 1,
        placed: { open: false, title: `Places on the map (${europe.places.length})`, last: true },
        firstList: expect.not.stringMatching(/map-panel-places/),
      });
      expect(europe.sections[0].heading).toBe('Playing Here');
    });

    // The places sit in their fold, which the reader opens first.
    const pick = async name => {
      await page.$eval('.map-panel-placed summary', s => s.closest('details').open || s.click());
      await page.evaluate(n => [...document.querySelectorAll('.map-panel-places button')].find(b => b.textContent.split(',')[0] === n).click(), name);
    };

    test(`${withFold.name}, from the place list, opens its fold, focused, clear of the bar`, async () => {
      await pick(withFold.name);
      await arrived(page, withFold.anchor);
      expect(await landing(page, withFold.anchor)).toMatchObject({ opens: true, focused: true, clearOfBar: true });
    });

    test(`${named.name}, with no fold, goes to where the chapter names it`, async () => {
      await pick(named.name);
      await page.waitForFunction(n => document.activeElement?.matches('mark.map-mention') && document.activeElement.textContent.includes(n), {}, named.name);
    });

    // What only the DM reads stays in the book: no line of it is on the page,
    // no one met only there has an entry, and a place it alone names (the
    // Taymyr) is nowhere, on the globe or off it.
    test('nothing only the DM reads is on the page', async () => {
      const plain = t => t.replace(/[*✦]/g, '').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
      const inText = (n, text) => new RegExp(`(?<!\\p{L})${n.replace(/^the /, '')}(?!\\p{L})`, 'iu').test(text);
      const said = plain(await page.evaluate(() => {
        const text = root => { const c = root.cloneNode(true); for (const d of c.querySelectorAll('script, style')) d.remove(); return c; };
        return [text(document.body), ...[...document.querySelectorAll('template')].map(t => text(t.content))]
          .flatMap(p => [p.textContent, ...[...p.querySelectorAll('*')].flatMap(e => [...e.attributes].map(a => a.value))]).join('\n');
      }));
      const lines = regions.flatMap(r => r.sections.filter(s => s.dm).flatMap(s => s.text.split(/\n+/)).filter(l => !/^(#|<!--)/.test(l)).map(l => plain(l).slice(0, 80)).filter(l => l.length > 40));
      const places = regions.flatMap(r => r.names.map(n => n.name).filter(n => !regions.some(x => inText(n, above(x)))));
      expect([lines, secrets, places].every(l => l.length)).toBe(true);
      expect(lines.filter(l => said.includes(l))).toEqual([]);
      expect(secrets.filter(p => said.includes(plain(p.text).slice(0, 60)))).toEqual([]);
      expect(places.filter(n => inText(n, said))).toEqual([]);
      expect(said).not.toContain('For the DM');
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
      // Watching from before the click and on each change to the page, not
      // each frame: a busy page (the globe in software WebGL) can go seconds
      // between frames, long enough for the sheet to arrive unseen.
      const loading = page.waitForFunction(() => {
        const d = document.querySelector('dialog.sheet-dialog');
        return d?.open && document.getElementById(d.getAttribute('aria-labelledby'))?.textContent;
      }, { polling: 'mutation' });
      await page.click('.map-panel-people a.sheet-link');
      expect(await (await loading).jsonValue()).toBe('Opening the sheet…');
      await page.emulateNetworkConditions(null); // back to full speed
      await page.waitForFunction(() => document.getElementById('sheet-dialog-title')?.tagName === 'H2', { timeout: 20_000 });
    });
  });
});
