// Contents, and the classes on the books tab: a friendly line first, the
// depth a click further in. The classes came to this because their old list
// opened nothing, so every entry and every card is followed to what it opens.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data, book, shownIn, THEMES } from './rules.js';
import { classAddress } from '../../scripts/euphonia-classes.js';

const openings = data('openings').data, lines = data('characters').data.class_lines, added = data('subclasses').data;
const contents = data('contents'), regions = data('regions').data.map(r => r.name);
const all = [...openings.new, ...openings.core].map(c => c.name);
// How many regions have someone the globe places with a sheet in a class.
const regionOf = new Map(data('people').data.directory.map(p => [p.name, p.region]));
const regionsOf = name => new Set(data('reading').data.roster.filter(p => p.class === name).map(p => regionOf.get(p.name)).filter(Boolean)).size;
// The narrowest phone the site is read on, in the width it's checked at.
const NARROW = { ...PHONE, width: 390 };
const CARD = '.class-view[data-view=classes]:not([hidden]) .b-card';
const focused = page => page.evaluate(() => document.activeElement.textContent);
const at = (page, name) => page.waitForSelector(`.class-view[data-view="${name}"]:not([hidden])`, { visible: true });
// Whether what has the focus is on the screen, clear of a phone's tabs.
const inSight = page => page.evaluate(() => {
  const r = document.activeElement.getBoundingClientRect(), bar = document.querySelector('.euphonia-tabs'), foot = getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().top : innerHeight;
  return r.top >= 0 && r.bottom <= foot;
});

describe.each([['phone', NARROW], ['desktop', DESKTOP]])('the classes on a %s', (name, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/#books', size));
    await page.waitForSelector('#the-books .book a[href="#classes"]', { visible: true });
  });
  afterAll(() => close());

  test('the shelf gives way to them, on the same tab, at their title', async () => {
    await page.click('#the-books .book a[href="#classes"]');
    await at(page, 'classes');
    expect(await page.$eval('#tab-books', t => t.getAttribute('aria-selected'))).toBe('true');
    expect(await page.$eval('.shelf', s => s.checkVisibility())).toBe(false);
    expect(await focused(page)).toBe('The classes');
  });

  test('every class is a card with its line, in words, the new ones first', async () => {
    const cards = await page.$$eval(CARD, cs => cs.map(c => ({ name: c.querySelector('a').textContent, line: c.querySelector('.b-card-line').textContent, facts: c.querySelector('.b-card-facts').textContent })));
    expect(cards.map(c => c.name)).toEqual(all);
    expect(cards.map(c => c.line)).toEqual(all.map(n => lines[n]));
    for (const c of cards) {
      expect(c.facts).not.toMatch(/\b(Int|Wis|Cha|caster)\b/);
      const ours = added.filter(s => s.class_name === c.name).length;
      if (openings.core.some(x => x.name === c.name)) expect([c.name, /new subclass/.test(c.facts)]).toEqual([c.name, ours > 0]);
    }
    if (name === 'phone') expect(new Set(await page.$$eval(CARD, cs => cs.map(c => c.getBoundingClientRect().left))).size).toBe(1);
  });

  // One test each, here and for Contents below, so a slow machine's twenty
  // openings don't share one test's time.
  test.each(all)('the %s\'s card opens a page that says more than it did, and Back returns to the card', async c => {
    const said = await page.$eval(`${CARD}:has(a[href="#${classAddress(c)}"])`, el => { el.querySelector('a').focus(); return el.textContent.length; });
    await page.keyboard.press('Enter');
    await at(page, classAddress(c));
    expect(await focused(page)).toBe(c);
    const view = await page.$eval('.class-view:not([hidden])', v => ({ text: v.innerText.length, over: document.documentElement.scrollWidth - innerWidth, empty: [...v.querySelectorAll('details')].filter(d => d.textContent.length - d.querySelector('summary').textContent.length < 100).length }));
    expect(view.text).toBeGreaterThan(said + 300);
    expect(view).toMatchObject({ over: 0, empty: 0 });
    await page.goBack();
    await at(page, 'classes');
    expect(await focused(page)).toBe(c);
    expect(await inSight(page)).toBe(true);
  });

  test('a class lists its subclasses A to Z, past a leading "The", with the one to start with marked where it falls', async () => {
    const listed = async name => {
      await page.evaluate(h => { location.hash = h; }, classAddress(name));
      await at(page, classAddress(name));
      return page.$$eval('.class-view:not([hidden]) .class-ways', ls => ls.map(l => [...l.querySelectorAll('.class-way')].map(w => w.querySelector('h4').textContent + (w.querySelector('.class-start') ? ' *' : ''))));
    };
    expect(await listed('Sorcerer')).toEqual([['Allure Origin', 'Earth Origin *', 'Fire Origin', 'Light Origin', 'Storm Origin'], ['Frost Origin', 'Kinetic Origin']]);
    expect(await listed('Revelator')).toEqual([['The Bridge', 'The Forge', 'The Mountain', 'The River of Death', 'The River of Life', 'The Tree *']]);
    expect(await listed('Counsellor')).toEqual([['Factor', 'Gamester *', 'Majordomo', 'Marshal', 'Spymaster'], ['Hollowed']]);
    expect(await listed('Warlock')).toEqual([['Dreamlord Patron', 'Envoy Patron']]);
  });

  test('a new class asks which one you are, and shows every subclass and some people', async () => {
    for (const c of openings.new) {
      await page.evaluate(h => { location.hash = h; }, classAddress(c.name));
      await at(page, classAddress(c.name));
      const names = await page.$$eval('.class-view:not([hidden]) .class-way h4', hs => hs.map(h => h.textContent));
      expect([...names].sort()).toEqual(book.classNamed(c.name).subclasses.map(s => s.name).sort());
      const people = await page.$$eval('.class-view:not([hidden]) .people-list li', ls => ls.length);
      expect([c.name, people]).toEqual([c.name, Math.min(3, regionsOf(c.name))]);
    }
  });

  test('"Back to the books" lands on the link that left them', async () => {
    await page.evaluate(() => { location.hash = 'classes'; });
    await at(page, 'classes');
    await page.click('.class-view[data-view=classes] .class-back a');
    await page.waitForSelector('.shelf:not([hidden])', { visible: true });
    expect(await focused(page)).toBe('Browse the classes');
  });

  test('no script errors', () => expect(errors).toEqual([]));
});

test.each([['a new class', 'Counsellor'], ['a core class', 'Sorcerer']])('"Make one" opens the builder with %s chosen', async (_, name) => {
  const { page, errors, close } = await open(`/euphonia/#${classAddress(name)}`, DESKTOP);
  try {
    await at(page, classAddress(name));
    await Promise.all([page.waitForNavigation(), page.click('.class-view:not([hidden]) .class-on a[href*="#builder"]')]);
    await page.waitForSelector('.builder-form .b-deck-chosen .b-card');
    expect((await shownIn(page)).classes[0].class).toBe(name);
    expect(await page.$eval('.b-class .b-deck-chosen .b-card-line', l => l.textContent)).toBe(lines[name]);
    expect(errors).toEqual([]);
  } finally { await close(); }
});

test('a class the builder hasn\'t got offers no "Make one"', async () => {
  const { page, close } = await open('/euphonia/#classes', DESKTOP);
  try {
    await at(page, 'classes');
    const offers = await page.$$eval('.class-view:not([data-view=classes])', vs => vs.filter(v => v.querySelector('a[href*="#builder"].sheet-link, .class-on a[href*="#builder"]')).map(v => v.querySelector('h2').textContent));
    expect(offers).toEqual(all.filter(n => book.classes.some(c => c.name === n)));
    expect(offers.length).toBeLessThan(all.length);
  } finally { await close(); }
});

test('a core class links to each book that holds a subclass of its own, and no other', async () => {
  const { page, close } = await open('/euphonia/#class-warlock', NARROW);
  try {
    await at(page, 'class-warlock');
    const { drive } = data('links'), printed = Object.fromEntries(data('modules').data.books.map(b => [b.key, b]));
    for (const { name } of openings.core) {
      const keys = new Set(added.filter(s => s.class_name === name).map(s => (s.place === 'border' ? 'border' : 'classes')));
      const links = await page.$$eval(`[data-view="${classAddress(name)}"] .class-on a[href*="drive.google.com"]`, as => as.map(a => [a.textContent, a.getAttribute('href')]));
      expect([name, links.sort()]).toEqual([name, [...keys].map(k => [`Read ${printed[k].title}`, `https://drive.google.com/file/d/${drive[printed[k].pdf]}/view`]).sort()]);
    }
    // The Warlock has one in each, so three buttons, on the narrowest phone.
    const boxes = await page.$$eval('[data-view="class-warlock"] .class-on a', as => as.map(a => a.getBoundingClientRect()).map(r => ({ left: r.left, right: r.right, height: r.height })));
    expect(boxes).toHaveLength(3);
    for (const b of boxes) { expect(b.left).toBeGreaterThanOrEqual(0); expect(b.right).toBeLessThanOrEqual(NARROW.width); expect(b.height).toBe(boxes[0].height); }
  } finally { await close(); }
});

test('classes that don\'t load say so, and the shelf still opens', async () => {
  const { page, close } = await open('/euphonia/#globe', DESKTOP);
  try {
    await page.setRequestInterception(true);
    page.on('request', r => (/euphonia-classes/.test(r.url()) ? r.abort() : r.continue()));
    await page.evaluate(() => { location.hash = 'classes'; });
    await page.waitForFunction(() => document.querySelector('#the-books > .didnt-load')?.checkVisibility());
    await page.click('#tab-builder');
    await page.evaluate(() => { location.hash = 'books'; });
    await page.waitForSelector('.shelf:not([hidden]) .book', { visible: true });
    expect(await page.$eval('.class-status', s => s.textContent)).toBe('');
    expect(await page.$('.didnt-load')).toBeNull();
  } finally { await close(); }
});

describe.each(THEMES)('the classes in the %s theme', theme => {
  test.each(['classes', 'class-counsellor', 'class-sorcerer'])('axe finds no problems on #%s', async view => {
    const { page, close } = await open(`/euphonia/?theme=${theme}#${view}`, DESKTOP);
    try {
      await at(page, view);
      await page.$$eval('.class-view:not([hidden]) details', ds => ds.forEach(d => { d.open = true; }));
      await still(page, '#the-books');
      expect(await axe(page, '#the-books')).toEqual([]);
    } finally { await close(); }
  });
});

describe.each([['phone', NARROW], ['desktop', DESKTOP]])('Contents on a %s', (_, size) => {
  let page, errors, close;
  const LIST = '.map-panel.open .map-panel-contents:not([hidden])';
  const names = contents.groups.flatMap(g => (g.regions ? regions : g.entries.map(e => e.name)));
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/#contents', size));
    await page.waitForSelector(LIST, { visible: true });
    await still(page, '.map-panel');
  });
  afterAll(() => close());

  test('its groups in order, each entry its name with a line under it, in one column', async () => {
    const got = await page.$eval(LIST, n => ({
      groups: [...n.querySelectorAll('h3')].map(h => h.textContent),
      entries: [...n.querySelectorAll('li')].map(l => l.querySelector('button, a').textContent),
      bare: [...n.querySelectorAll('li')].filter(l => !l.querySelector('p').textContent.trim() || /[{}]/.test(l.textContent)).length,
      lefts: new Set([...n.querySelectorAll('li')].map(l => l.getBoundingClientRect().left)).size,
      over: document.documentElement.scrollWidth - innerWidth,
    }));
    expect(got).toEqual({ groups: contents.groups.map(g => g.name), entries: names, bare: 0, lefts: 1, over: 0 });
    expect(await axe(page, '.map-panel')).toEqual([]);
  });

  test.each(names)('%s leads to more than it said, and the way back lands on it', async entry => {
    const said = await page.$$eval(`${LIST} li`, (ls, e) => {
      const li = ls.find(l => l.querySelector('button, a').textContent === e), way = li.querySelector('button, a');
      way.focus();
      return { length: li.textContent.length, leaves: way.dataset.leave ?? null };
    }, entry);
    await page.keyboard.press('Enter');
    if (said.leaves) {
      await page.waitForSelector(`#${said.leaves}[aria-selected=true]`);
      const panel = await page.$eval(`#${said.leaves}`, t => t.getAttribute('aria-controls'));
      await page.waitForFunction((p, n) => document.getElementById(p).innerText.length > n, {}, panel, said.length + 100);
      await page.goBack();
    } else {
      await page.waitForSelector(`.map-panel:not(:has(.map-panel-contents:not([hidden])))`);
      const shown = await page.$eval('.map-panel', p => p.innerText.length);
      expect(shown).toBeGreaterThan(said.length + 100);
      await page.click('.map-panel-back button');
    }
    await page.waitForSelector(LIST, { visible: true });
    await page.waitForFunction(e => document.activeElement.textContent === e, {}, entry);
    await still(page, '.map-panel');
    expect(await inSight(page)).toBe(true);
  });

  test('#regions opens it at the regions', async () => {
    await page.evaluate(() => { location.hash = 'regions'; });
    await page.waitForFunction(() => document.activeElement.dataset.group === 'regions');
    await still(page, '.map-panel');
    const { top, bar } = await page.evaluate(() => ({ top: document.activeElement.getBoundingClientRect().top, bar: document.querySelector('.map-panel-bar').getBoundingClientRect().bottom }));
    expect(top).toBeGreaterThanOrEqual(bar - 1);
    expect(top - bar).toBeLessThan(40);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test('no script errors', () => expect(errors).toEqual([]));
});

describe.each([['phone', NARROW], ['desktop', DESKTOP]])('Contents from every tab on a %s', (_, size) => {
  const LIST = '.map-panel.open .map-panel-contents:not([hidden])';
  const opened = async name => {
    const o = await open(`/euphonia/#${name}`, size);
    await o.page.waitForSelector('.map-contents-open:not([hidden])');
    const folded = await o.page.$eval('.euphonia-menu-open', m => m.checkVisibility());
    const contentsOpened = async () => {
      if (folded) await o.page.click('.euphonia-menu-open');
      await o.page.click('.map-contents-open');
      await o.page.waitForSelector(LIST, { visible: true });
      await o.page.waitForFunction(() => document.activeElement.matches('.map-panel-title'));
      await still(o.page, '.map-panel');
    };
    return { ...o, folded, contentsOpened };
  };
  const tab = page => page.$eval('[role=tab][aria-selected=true]', t => t.id);

  test.each([['rooftop', 'tab-rooftop'], ['reading', 'tab-reading'], ['globe', 'tab-map'], ['builder', 'tab-builder'], ['books', 'tab-books']])('from #%s it opens, and put away it leaves the reader there', async (name, id) => {
    const { page, errors, close, folded, contentsOpened } = await opened(name);
    try {
      for (const away of [() => page.keyboard.press('Escape'), () => page.click('.map-panel-close')]) {
        await contentsOpened();
        await away();
        await page.waitForFunction(i => !document.querySelector('.map-panel.open') && document.getElementById(i).ariaSelected === 'true', {}, id);
        expect(await page.evaluate(() => document.activeElement.className)).toBe(folded ? 'euphonia-menu-open' : 'map-contents-open');
      }
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('put away in the middle of a Rooftop fight, it leaves the fight as it stood', async () => {
    const { page, close, contentsOpened } = await opened('rooftop');
    try {
      const fight = await page.$eval('.roof-screen:has(.roof-hp)', s => s.dataset.at);
      await page.evaluate(h => { location.hash = h; }, fight);
      const hp = `.roof-screen[data-at=${fight}]:not([hidden]) .roof-hp`;
      await page.waitForSelector(hp);
      await page.$eval(hp, x => { x.textContent = 'as it stood'; });
      await contentsOpened();
      await page.keyboard.press('Escape');
      await page.waitForSelector('#tab-rooftop[aria-selected=true]');
      expect(await page.$eval(hp, x => x.textContent)).toBe('as it stood');
      expect(await page.evaluate(() => location.hash)).toBe(`#${fight}`);
    } finally { await close(); }
  });

  test('a page opened from it over the builder closes onto the globe', async () => {
    const { page, close, contentsOpened } = await opened('builder');
    try {
      await contentsOpened();
      await page.click('.map-panel-contents [data-page=welcome]');
      await page.click('.map-panel-close');
      // A way back would have been taken by the second hashchange or frame.
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await tab(page)).toBe('tab-map');
    } finally { await close(); }
  });
});
