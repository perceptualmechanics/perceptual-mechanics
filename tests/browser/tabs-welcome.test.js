// The Euphonia page's tabs (the Reading, the rooftop, the Globe, the character
// builder, the books): their order, the addresses that open each one, and the keyboard
// moves a tab list should have (arrows, Home, End). Then the welcome page.
import { describe, test, expect, afterEach } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { THEMES, THEME_KEY } from '../../src/euphonia/euphonia.themes.js';

// What the tabs look like right now: their order, which is selected, which
// panels show, and the address.
const tabState = page => page.evaluate(() => ({
  order: [...document.querySelectorAll('[role=tab]')].map(t => t.id),
  selected: document.querySelector('[role=tab][aria-selected=true]')?.id,
  showing: [...document.querySelectorAll('[role=tabpanel]')].filter(p => !p.hidden).map(p => p.id),
}));

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the tabs on a %s', (_, size) => {
  // afterEach runs after every test in this block: here, closing its tab.
  let close;
  afterEach(() => close?.());
  const at = async hash => {
    const o = await open(`/euphonia/${hash}`, size);
    close = o.close;
    await o.page.waitForSelector('.euphonia-tabs:not([hidden])');
    return o;
  };

  test('the Reading comes first, then the rooftop, the Globe, the builder and the books', async () => {
    const { page } = await at('');
    expect((await tabState(page)).order).toEqual(['tab-reading', 'tab-rooftop', 'tab-map', 'tab-builder', 'tab-books']);
  });

  test.each([
    ['a region\'s address opens the Globe', '#europe', 'tab-map', 'map-figure'],
    ['#builder opens the builder', '#builder', 'tab-builder', 'character-builder'],
    ['#reading opens the Reading', '#reading', 'tab-reading', 'the-reading'],
    ['#rooftop-3 opens the rooftop', '#rooftop-3', 'tab-rooftop', 'the-rooftop'],
    ['#books opens the shelf', '#books', 'tab-books', 'the-books'],
  ])('%s', async (_, hash, tab, panel) => {
    const { page } = await at(hash);
    const s = await tabState(page);
    expect(s.selected).toBe(tab);
    expect(s.showing).toContain(panel);
  });

  test('arrows, Home and End move along the tabs, wrapping round, and select as they go', async () => {
    const { page } = await at('#reading');
    await page.focus('#tab-reading');
    const moves = [];
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home']) {
      await page.keyboard.press(key);
      moves.push(await page.evaluate(() => [document.activeElement.id, document.querySelector('[role=tab][aria-selected=true]').id]));
    }
    // Each move: focus and selection land on the same tab.
    expect(moves.map(([focus]) => focus)).toEqual(['tab-rooftop', 'tab-map', 'tab-builder', 'tab-books', 'tab-reading', 'tab-books', 'tab-books', 'tab-reading']);
    expect(moves.every(([focus, selected]) => focus === selected)).toBe(true);
  });

  // Each theme sets its own face, and a wide one (Noto Serif) once pushed the
  // phone's bar past the screen's edge, so the page scrolled sideways. The
  // builder's tab holds the bar and the sheet's widest table.
  test.each(THEMES.map(t => t.id))('in %s, nothing runs past the screen\'s edge', async theme => {
    const o = await open('/euphonia/#builder', size, { storage: { [THEME_KEY]: theme } });
    close = o.close;
    await o.page.waitForSelector('.euphonia-tabs:not([hidden])');
    await o.page.waitForSelector('.sheet .sheet-abilities');
    await o.page.evaluate(() => document.fonts.ready);
    expect(await o.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });

  // The bar's buttons are padded for their target, its links bare and the
  // theme list padded again; their words stand on one line all the same. An
  // empty inline-block's bottom sits on the baseline of what holds it.
  if (size === DESKTOP) test.each(THEMES.map(t => t.id))('in %s, the bar\'s words share one baseline', async theme => {
    const o = await open('/euphonia/#europe', size, { storage: { [THEME_KEY]: theme } });
    close = o.close;
    await o.page.waitForSelector('.euphonia-tabs:not([hidden])');
    await o.page.evaluate(() => document.fonts.ready);
    const lines = await o.page.evaluate(() => [...document.querySelectorAll('.euphonia-aside > :is(button, a, .theme-pick)')].filter(e => e.checkVisibility()).map(e => {
      const m = document.createElement('span');
      m.style.cssText = 'display: inline-block; width: 0; height: 0';
      e.prepend(m);
      const y = m.getBoundingClientRect().bottom;
      m.remove();
      return Math.round(y * 10) / 10;
    }));
    expect(lines.length).toBeGreaterThan(4);
    expect(new Set(lines).size).toBe(1);
  });

  test('the top bar takes the Globe\'s dress only on the Globe', async () => {
    const { page } = await at('#reading');
    const dressed = () => page.$eval('.euphonia-top', t => !t.classList.contains('is-builder'));
    await page.click('#tab-map');
    await page.waitForFunction(() => !document.querySelector('.euphonia-top').classList.contains('is-builder'));
    expect(await dressed()).toBe(true);
    await page.click('#tab-reading');
    await page.waitForFunction(() => document.querySelector('.euphonia-top').classList.contains('is-builder'));
    expect(await dressed()).toBe(false);
  });
});

// Five tabs are a tight fit on the narrowest phones, in the widest faces most.
test.each(THEMES.map(t => t.id))('in %s, the tabs fit a 320px screen', async theme => {
  const { page, close } = await open('/euphonia/#rooftop', { ...PHONE, width: 320 }, { storage: { [THEME_KEY]: theme } });
  try {
    await page.waitForSelector('.euphonia-tabs:not([hidden])');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  } finally { await close(); }
});

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the welcome page on a %s', (_, size) => {
  const welcome = data('welcome').data;

  test('"More about Euphonia" holds the whole welcome, and the colophon points to it', async () => {
    const { page, errors, close } = await open('/euphonia/#welcome', size);
    try {
      await page.waitForSelector('section[data-page=welcome]:not([hidden])');
      // One paragraph for each of the book's opening and world paragraphs.
      expect(await page.$$eval('.welcome-more p', ps => ps.length)).toBe(welcome.opening.length + welcome.world.length);
      const colophon = await page.$eval('.colophon', c => ({ paragraphs: c.querySelectorAll('p').length, toWelcome: !!c.querySelector('a[href="#welcome"]') }));
      expect(colophon).toEqual({ paragraphs: 1, toWelcome: true });
      await still(page, '.map-panel');
      expect(await axe(page, 'body')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

// The licences fold behind one License line under the tabs, a click away;
// the welcome's link to the ORC Notice opens them at it, and a print carries
// them in full, then folds them again.
test('the licences fold behind a License line, and open for their address and a print', async () => {
  const { page, errors, close } = await open('/euphonia/#europe', DESKTOP);
  try {
    const fold = () => page.$eval('footer.legal details.licence', d => ({ open: d.open, summary: d.querySelector('summary').textContent, notice: d.querySelector('#orc-notice') !== null, shown: d.querySelector('#orc-notice').checkVisibility() }));
    expect(await fold()).toEqual({ open: false, summary: 'License', notice: true, shown: false });
    await page.evaluate(() => { dispatchEvent(new Event('beforeprint')); });
    expect((await fold()).shown).toBe(true);
    await page.evaluate(() => { dispatchEvent(new Event('afterprint')); });
    expect((await fold()).open).toBe(false);
    await page.evaluate(() => { location.hash = '#orc-notice'; });
    await page.waitForFunction(() => document.querySelector('footer.legal details.licence').open);
    expect(await page.$eval('#orc-notice', h => h.getBoundingClientRect().top < innerHeight)).toBe(true);
    expect(errors).toEqual([]);
  } finally { await close(); }
});
