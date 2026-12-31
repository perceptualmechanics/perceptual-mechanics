// The Euphonia page's tabs (the rooftop, the Reading, the Globe, the character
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

  test('the rooftop comes first, then the Reading, the Globe, the builder and the books', async () => {
    const { page } = await at('');
    expect((await tabState(page)).order).toEqual(['tab-rooftop', 'tab-reading', 'tab-map', 'tab-builder', 'tab-books']);
  });

  test('a first visit opens on the rooftop, a return on the tab it left, and a reload on the Globe stays there', async () => {
    const { page } = await at('');
    const opened = async () => [await page.evaluate(() => location.hash), (await tabState(page)).selected];
    expect(await opened()).toEqual(['#rooftop', 'tab-rooftop']);
    await page.click('#tab-map');
    expect(await opened()).toEqual(['#globe', 'tab-map']);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.euphonia-tabs:not([hidden])');
    expect(await opened()).toEqual(['#globe', 'tab-map']);
    // Away and back by the bare address; the game starts again from its opening.
    for (const [left, back] of [['#globe', ['#globe', 'tab-map']], ['#books', ['#books', 'tab-books']], ['#rooftop-3', ['#rooftop', 'tab-rooftop']]]) {
      await page.evaluate(h => { location.hash = h; }, left);
      await page.waitForFunction(h => localStorage.getItem('pm-euphonia-last') === h, {}, left);
      const site = page.url().split('/euphonia/')[0];
      await page.goto(`${site}/`);
      await page.goto(`${site}/euphonia/`);
      await page.waitForSelector('.euphonia-tabs:not([hidden])');
      expect(await opened()).toEqual(back);
    }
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
    const { page } = await at('#rooftop');
    await page.focus('#tab-rooftop');
    const moves = [];
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home']) {
      await page.keyboard.press(key);
      moves.push(await page.evaluate(() => [document.activeElement.id, document.querySelector('[role=tab][aria-selected=true]').id]));
    }
    // Each move: focus and selection land on the same tab.
    expect(moves.map(([focus]) => focus)).toEqual(['tab-reading', 'tab-map', 'tab-builder', 'tab-books', 'tab-rooftop', 'tab-books', 'tab-books', 'tab-rooftop']);
    expect(moves.every(([focus, selected]) => focus === selected)).toBe(true);
  });

  // A link from one tab into another, each followed from as far down as its
  // page then stands, by a reader who hasn't opened the other yet; and again
  // from the page's foot, further down than the other goes, with no help from
  // the browser, which gives a place back only if it wins a race: [from, link, the tab it opens, what shows it is there].
  test.each([
    ['rooftop', '.roof-screen:not([hidden]) .ways-in a[href="#builder"]', 'builder', '.sheet .sheet-abilities'],
    ['rooftop', '.roof-screen:not([hidden]) .ways-in a[href="#tonight"]', 'map', '.map-panel.open'],
    ['reading', '.reading .ways-in a[href="#builder"]', 'builder', '.sheet .sheet-abilities'],
    ['books', '.colophon a[href="#welcome"]', 'map', '.map-panel.open'],
  ])('from %s, %s opens its tab at the top, and Back goes back to the place it was left', async (from, link, tab, there) => {
    const { page } = await at(`#${from}`);
    await page.waitForSelector(link);
    if (from === 'reading') await page.waitForSelector('.r-stage .r-go');
    await page.$eval(link, a => a.scrollIntoView({ block: 'center' }));
    for (const least of [60, 1e5]) {
      const left = await page.evaluate(async least => { if (scrollY < least) scrollTo(0, least); await new Promise(requestAnimationFrame); return scrollY; }, least);
      expect(left).toBeGreaterThan(0);
      if (least > 60) await page.evaluate(() => { history.scrollRestoration = 'manual'; });
      await page.$eval(link, a => a.click());
      await page.waitForSelector(there, { visible: true });
      expect((await tabState(page)).selected).toBe(`tab-${tab}`);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await page.goBack();
      await page.waitForFunction(t => document.getElementById(t).getAttribute('aria-selected') === 'true', {}, `tab-${from}`);
      await page.waitForFunction(y => Math.abs(scrollY - y) <= 1, { timeout: 5000 }, left);
    }
  });

  test('the Reading, coming to a tab opened from the keyboard, leaves the focus on it', async () => {
    const { page } = await at('#rooftop');
    await page.focus('#tab-rooftop');
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('.r-stage .r-go');
    expect(await page.evaluate(() => document.activeElement.id)).toBe('tab-reading');
    await page.click('.r-go');
    await page.waitForFunction(() => document.activeElement.matches('.r-stage h2'));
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

// An iPhone zooms in on a field with type under 16px, and stays there.
test('on a phone no field is small enough for an iPhone to zoom in on', async () => {
  const { page, close } = await open('/euphonia/#builder', PHONE);
  try {
    await page.waitForSelector('.builder select');
    const sizes = await page.$$eval('.builder :is(input[type=text], input[type=number], select)', fs => fs.map(f => parseFloat(getComputedStyle(f).fontSize)));
    expect(sizes.length).toBeGreaterThan(5);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  } finally { await close(); }
});

// On a phone the five tabs are a bar along the bottom, whatever the theme's
// face: five equal columns a thumb can hit, each word on one line inside its
// own, and the page's end clear of the bar.
test.each(THEMES.map(t => t.id))('in %s, the tabs are a bar that fits a 320px screen', async theme => {
  const { page, close } = await open('/euphonia/#rooftop', { ...PHONE, width: 320 }, { storage: { [THEME_KEY]: theme } });
  try {
    await page.waitForSelector('.euphonia-tabs:not([hidden])');
    await page.evaluate(() => document.fonts.ready);
    const bar = await page.evaluate(() => {
      scrollTo(0, document.documentElement.scrollHeight);
      const box = document.querySelector('.euphonia-tabs').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('.euphonia-tabs [role=tab]')].map(t => {
        const range = document.createRange(); range.selectNodeContents(t.lastChild);
        const word = range.getBoundingClientRect(), own = t.getBoundingClientRect();
        return { width: own.width, tall: own.height >= 58, inside: word.left >= own.left && word.right <= own.right, lines: range.getClientRects().length };
      });
      const foot = Math.max(...[...document.querySelectorAll('.euphonia-foot *')].filter(e => e.checkVisibility()).map(e => e.getBoundingClientRect().bottom));
      return { sits: [box.left, box.right, box.bottom], screen: [0, innerWidth, innerHeight], tabs, clear: foot <= box.top, over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(bar.sits).toEqual(bar.screen);
    expect(bar.tabs).toEqual(Array(5).fill({ width: 64, tall: true, inside: true, lines: 1 }));
    expect(bar.clear).toBe(true);
    expect(bar.over).toBeLessThanOrEqual(0);
  } finally { await close(); }
});

test('the bar is a phone\'s alone, says nothing of its icons, and goes while a keyboard is up', async () => {
  const { page, close } = await open('/euphonia/#europe', { ...PHONE, width: 700 });
  try {
    await page.waitForSelector('.euphonia-tabs:not([hidden])');
    const place = () => page.$eval('.euphonia-tabs', t => getComputedStyle(t).position);
    const names = () => page.$$eval('.euphonia-tabs [role=tab]', ts => ts.map(t => t.getAttribute('aria-label') ?? t.textContent.trim()));
    expect([await place(), await names()]).toEqual(['fixed', ['The rooftop', 'The Reading', 'Globe', 'Character builder', 'The books']]);
    expect(await page.$$eval('.euphonia-tabs svg', s => s.every(x => x.getAttribute('aria-hidden') === 'true'))).toBe(true);
    // The globe's stage, and the panel over its foot, end where the bar begins.
    expect(await page.evaluate(() => document.querySelector('.map-stage').getBoundingClientRect().bottom <= document.querySelector('.euphonia-tabs').getBoundingClientRect().top)).toBe(true);
    // A keyboard takes 300px of what shows and leaves the window its height; a
    // browser's toolbar takes less, and a zoom takes none.
    const shows = (height, scale = 1) => page.evaluate((h, s) => {
      Object.defineProperties(visualViewport, { height: { configurable: true, value: h }, scale: { configurable: true, value: s } });
      visualViewport.dispatchEvent(new Event('resize'));
      return document.querySelector('.euphonia-tabs').checkVisibility();
    }, height, scale);
    const { height } = PHONE;
    expect([await shows(height - 300), await shows(height - 90), await shows(height / 2, 2), await shows((height - 300) / 2, 2), await shows(height)]).toEqual([false, true, true, false, true]);
    await page.setViewport({ width: 701, height, deviceScaleFactor: 1 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.euphonia-tabs')).position === 'static');
    expect(await page.$eval('.euphonia-tabs svg', s => s.checkVisibility())).toBe(false);
  } finally { await close(); }
});

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the welcome page on a %s', (_, size) => {
  const welcome = data('welcome').data;

  test('a press in the page keeps your place: its fold, and its text', async () => {
    const { page, errors, close } = await open('/euphonia/#welcome', size);
    try {
      await page.waitForSelector('section[data-page=welcome]:not([hidden])');
      await page.waitForFunction(() => document.activeElement.matches('.map-panel-title'));
      const place = () => page.$eval('.map-panel', p => p.scrollTop);
      for (const selector of ['.welcome-more summary', '.welcome-more p']) {
        const target = await page.$(selector);
        await target.evaluate(el => { const p = el.closest('.map-panel'); p.scrollTop += el.getBoundingClientRect().top - p.getBoundingClientRect().top - p.clientHeight / 3; });
        const before = await place();
        expect(before).toBeGreaterThan(0);
        const { x, y } = await target.boundingBox();
        await page.mouse.click(x + 20, y + 10);
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        expect(await place()).toBe(before);
      }
      expect(await page.$eval('.welcome-more', d => d.open)).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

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

// A phone's top row: the ribbon's words, then Menu, over the theme's rule.
describe.each([320, 390])('the top of the page on a phone %i wide', width => {
  test.each(THEMES.map(t => t.id))('in %s, is one row, with no letter cut and the rule from edge to edge', async theme => {
    // It arrives in another theme, so what a letter needs is measured again.
    const { page, errors, close } = await open('/euphonia/', { ...PHONE, width, height: 676 }, { storage: { [THEME_KEY]: THEMES.find(t => t.id !== theme).id } });
    try {
      await page.waitForSelector('.euphonia-menu-open:not([hidden])');
      await page.select('#theme-pick', theme);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => document.querySelector('.euphonia-top').style.getPropertyValue('--ribbon-below'));
      const look = () => page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect(), ribbon = box('.ribbon-top'), menu = box('.euphonia-menu-open'), bar = box('.euphonia-bar'), word = box('.ribbon-top [lang]'), lines = box('.euphonia-menu-open path'), style = getComputedStyle(document.querySelector('.ribbon-top'));
        const ink = document.createElement('canvas').getContext('2d');
        ink.font = `${style.fontSize} ${style.fontFamily}`;
        // Each word's box is trimmed to the capitals, so its foot is the baseline.
        const cut = [...document.querySelectorAll('.ribbon-top [lang]')].filter(e => { const m = ink.measureText(e.textContent), foot = e.getBoundingClientRect().bottom; return foot - m.actualBoundingBoxAscent < ribbon.top - 0.5 || foot + m.actualBoundingBoxDescent > ribbon.bottom + 0.5; }).map(e => e.textContent);
        return { cut, menu: [menu.width, menu.height], apart: ribbon.right <= menu.left, row: ribbon.top === bar.top && menu.bottom <= bar.bottom, rule: [bar.left, bar.right - innerWidth], low: bar.bottom < 64, level: Math.abs((word.top + word.bottom) / 2 - (lines.top + lines.bottom) / 2) < 1, under: box('.roof-picture').top - bar.bottom, wide: document.documentElement.scrollWidth - innerWidth };
      });
      await expect.poll(look, { timeout: 10000 }).toEqual({ cut: [], menu: [44, 44], apart: true, row: true, rule: [0, 0], low: true, level: true, under: 0, wide: 0 });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('Menu says its name and whether it is open, and opens under the rule', async () => {
    const { page, close } = await open('/euphonia/', { ...PHONE, width, height: 676 });
    try {
      const menu = await page.waitForSelector('.euphonia-menu-open:not([hidden])');
      const said = async () => { const { name, role, expanded } = await page.accessibility.snapshot({ root: menu }); return { name, role, expanded: !!expanded }; };
      expect(await said()).toEqual({ name: 'Menu', role: 'button', expanded: false });
      await page.click('.euphonia-menu-open');
      expect(await said()).toEqual({ name: 'Menu', role: 'button', expanded: true });
      // (The rule's own height is drawn to a whole pixel.)
      const gap = await page.evaluate(() => document.querySelector('.euphonia-aside').getBoundingClientRect().top - document.querySelector('.euphonia-bar').getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(1);
      expect(await axe(page, '.euphonia-top')).toEqual([]);
    } finally { await close(); }
  });
});
