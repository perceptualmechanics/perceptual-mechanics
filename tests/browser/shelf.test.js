// The books' shelf, the books tab, and nowhere else: not on the Reading.
// Every book the site publishes is on it, in the export's order under
// its groups, each cover in its own book's theme whatever the page's, with
// its PDF and, where the site holds the book, the part that holds it. The
// books, their order, groups and themes come from the data (modules.json,
// links.json, themes.json), so a book can't drop off the shelf unnoticed.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';

const { books, modules } = data('modules').data;
const links = data('links');
const themes = data('themes').themes;
const drive = pdf => `https://drive.google.com/file/d/${links.drive[pdf]}/view`;
// Where the site holds a book: a module's page, or the globe's part for it.
const held = b => {
  const m = modules.find(x => x.pdf === b.pdf);
  return m ? `#module-${m.key}` : { setting: '#contents', classes: '#classes' }[b.key] ?? null;
};
// A theme token as the browser resolves a colour: rgb(r, g, b).
const rgb = hex => `rgb(${hex.match(/\w\w/g).map(h => parseInt(h, 16)).join(', ')})`;
const paper = id => rgb(themes.find(t => t.id === id).tokens.paper);
const shelfShowing = page => page.waitForSelector('#the-books:not([hidden]) .book', { visible: true });

// What each cover on a shelf says and wears.
const covers = (page, scope) => page.$$eval(`${scope} .book`, bs => bs.map(b => ({
  title: b.querySelector('.book-title').textContent,
  theme: b.dataset.ownTheme,
  paper: getComputedStyle(b).backgroundColor,
  pdf: [...b.querySelectorAll('a')].find(a => a.href.includes('drive.google'))?.href ?? null,
  held: [...b.querySelectorAll('a')].find(a => a.getAttribute('href').startsWith('#'))?.getAttribute('href') ?? null,
})));

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the shelf on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/#books', size));
    await shelfShowing(page);
  });
  afterAll(() => close());

  test('every published book, in order, under its group, in its own theme, with its PDF and where the site holds it', async () => {
    expect(books).toHaveLength(Object.keys(links.drive).length);
    expect(await page.$eval('#tab-books', t => t.getAttribute('aria-selected'))).toBe('true');
    expect(await covers(page, '#the-books')).toEqual(books.map(b => ({ title: b.title, theme: b.theme, paper: paper(b.theme), pdf: drive(b.pdf), held: held(b) })));
    expect(await page.$$eval('#the-books .shelf-heading', hs => hs.map(h => h.textContent))).toEqual([...new Set(books.map(b => b.group))]);
    // Each cover's title is in its own book's face.
    const faces = await page.$$eval('#the-books .book-title', ts => ts.map(t => getComputedStyle(t).fontFamily.split(',')[0].replace(/["']/g, '')));
    expect(faces).toEqual(books.map(b => themes.find(t => t.id === b.theme).type.split(',')[0].replace(/["']/g, '')));
  });

  test('a cover whose book has an ornament wears its band', async () => {
    const bands = await page.$$eval('#the-books .book', bs => bs.map(b => b.dataset.ornament ?? null));
    expect(bands).toEqual(books.map(b => themes.find(t => t.id === b.theme).ornament?.kind ?? null));
  });

  test('a module\'s cover opens its page on the globe', async () => {
    const m = modules[0];
    await page.click(`#the-books a[href="#module-${m.key}"]`);
    await page.waitForSelector(`section[data-page="module-${m.key}"]:not([hidden])`, { visible: true });
    expect(await page.$eval('#tab-map', t => t.getAttribute('aria-selected'))).toBe('true');
    await page.evaluate(() => { location.hash = 'books'; });
    await shelfShowing(page);
  });

  test('axe finds no problems', async () => expect(await axe(page, '#the-books')).toEqual([]));
  test('no horizontal scroll', async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0));
  test('no script errors', () => expect(errors).toEqual([]));
});

// The Reading is the welcome alone: the books are a tab away, and the
// contents' "The books" opens them.
describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading\'s front door on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/', size));
    await page.waitForSelector('.reading.is-door .r-go', { visible: true });
  });
  afterAll(() => close());

  test('holds no books', async () => expect(await page.$$eval('#the-reading .book', bs => bs.length)).toBe(0));

  test('the contents\' "The books" opens the shelf', async () => {
    await page.click('#tab-map');
    await page.evaluate(() => { location.hash = 'contents'; });
    await page.waitForSelector('.map-panel-contents:not([hidden]) button[data-go="#books"]', { visible: true });
    await page.click('.map-panel-contents button[data-go="#books"]');
    await shelfShowing(page);
    expect(await page.$eval('#tab-books', t => t.getAttribute('aria-selected'))).toBe('true');
  });

  test('no script errors', () => expect(errors).toEqual([]));
});

// The shelf in every page theme, through axe: the covers keep their own
// themes whatever the page's, and the headings and the page round them take
// the page's.
describe.each(THEMES)('the shelf in the %s theme', theme => {
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(`/euphonia/?theme=${theme}#books`, DESKTOP));
    await shelfShowing(page);
    await still(page, '#the-books');
  });
  afterAll(() => close());

  test('the covers keep their books\' themes, and axe finds no problems', async () => {
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    expect((await covers(page, '#the-books')).map(c => c.paper)).toEqual(books.map(b => paper(b.theme)));
    expect(await axe(page, '#the-books')).toEqual([]);
  });
});
