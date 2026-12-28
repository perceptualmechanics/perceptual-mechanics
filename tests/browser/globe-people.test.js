// The Globe's side panel: the People directory, the region chapters with
// their realms' folds, and the links between them. Who lives where, how many
// folds there are, which sections a chapter has: all read from the data
// (people.json, regions.json), so these tests follow the book as it grows.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';
import { slug } from '../../src/euphonia/euphonia.places.js';

const people = data('people').data.directory;          // everyone, each with a region and a place
const sidebars = data('people').data.notable.blocks.filter(b => b.text?.startsWith('>')); // Notable People's boxes
const secrets = data('people').data.regions.flatMap(r => r.secret.map(p => ({ ...p, region: r.region }))); // the people only the DM meets
const regions = data('regions').data;                    // the nine chapters, each with sections and its realms' folds
const FOLDS = regions.flatMap(r => r.folds).length;      // every realm's fold in the book
const above = r => [r.opening, ...r.sections.filter(s => !s.dm).map(s => s.text)].join('\n'); // what a player reads of a chapter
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
        folded: europe.sections.length - 1,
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

    // What only the DM reads: shut, its warning on the fold, and the people
    // met there named inside it and nowhere else, with no way to the globe.
    test('For the DM is shut in every chapter, warning first, its people only inside', async () => {
      const got = await page.evaluate(names => {
        const chapters = [...document.querySelectorAll('template.map-chapter')].map(t => t.content);
        const folds = chapters.map(c => [...c.querySelectorAll('.map-chapter-dm')]);
        return {
          shut: folds.every(f => f.length === 1 && !f[0].open && !f[0].nextElementSibling),
          warned: folds.every(([f]) => /^For the DM Players can read everything above this line\./.test(f.querySelector('summary').textContent)),
          inside: names.filter(n => folds.some(([f]) => [...f.querySelectorAll(':scope > p > strong')].some(s => s.textContent === `${n}.`))),
          linked: names.filter(n => chapters.some(c => c.querySelector(`.map-person[data-person="${n}"]`)) || document.querySelector(`.map-panel-people li[data-name="${n}"]`)),
        };
      }, secrets.map(p => p.name));
      expect(secrets.length).toBeGreaterThan(0);
      expect(got).toEqual({ shut: true, warned: true, inside: secrets.map(p => p.name), linked: [] });
    });

    // A name the book places that only the DM's text has (the Taymyr) is a
    // secret: nowhere on the page but in the fold, and not on the globe.
    test('a name only the DM\'s text has shows nowhere else on the page', async () => {
      const inText = (n, text) => new RegExp(`(?<!\\p{L})${n.replace(/^the /, '')}(?!\\p{L})`, 'iu').test(text);
      const secret = regions.flatMap(r => r.names.map(n => n.name).filter(n => !regions.some(x => inText(n, above(x)))));
      const got = await page.evaluate(() => {
        const outside = root => { const c = root.cloneNode(true); for (const d of c.querySelectorAll('.map-chapter-dm, script, style')) d.remove(); return c; };
        const parts = [outside(document.body), ...[...document.querySelectorAll('template')].map(t => outside(t.content))];
        const said = parts.flatMap(p => [p.textContent, ...[...p.querySelectorAll('*')].flatMap(e => [...e.attributes].map(a => a.value))]).join('\n');
        const dm = [...document.querySelectorAll('template.map-chapter')].map(t => t.content.querySelector('.map-chapter-dm').textContent).join('\n');
        return { said, dm };
      });
      expect(secret.length).toBeGreaterThan(0);
      expect(secret.filter(n => !inText(n, got.dm))).toEqual([]);
      expect(secret.filter(n => inText(n, got.said))).toEqual([]);
    });

    test('a place on the map never opens For the DM', async () => {
      for (const p of europe.places) {
        await pick(p.name);
        expect(await page.$eval('.map-panel-content .map-chapter-dm', d => d.open), p.name).toBe(false);
      }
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
