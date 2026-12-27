// The books' shelf, the books tab, and nowhere else: not on the Reading.
// Every book the site publishes is on it: on its row, in the row's order, as
// its cover, its PDF's first page, over its page count and size, with its PDF
// and, where the site holds the book, the part that holds it; or linked in
// words below the rows. The rows, the books and their themes come from the
// data (shelf.json, modules.json, links.json, covers.json, themes.json), so a
// book can't drop off the shelf unnoticed.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';
import { coverFile, coverWidths } from '../../scripts/euphonia-covers.mjs';

const { books: published, modules } = data('modules').data;
const { rows, below } = data('shelf');
const titled = title => published.find(b => b.title === title);
const books = rows.flatMap(r => r.books).map(b => titled(b.book));   // those on a row, in order
const links = data('links');
const covered = data('covers').books;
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
// Every cover drawn, as the page's Content-Security-Policy lets it load.
// They load lazily, and on a phone the last are screens below: asked for now,
// so a busy machine's later start can't leave one waiting.
const coversLoaded = page => page.$$eval('#the-books .book img', is => Promise.all(is.map(i => { i.loading = 'eager'; return i.decode(); })));

// What each book on a shelf says and wears.
const shelved = (page, scope) => page.$$eval(`${scope} .book`, bs => bs.map(b => ({
  title: b.querySelector('.book-title').textContent,
  cover: b.querySelector('.book-cover img').getAttribute('src'),
  paper: getComputedStyle(b.querySelector('.book-cover img')).backgroundColor,
  pdf: b.querySelector('.book-go a').href,
  held: [...b.querySelectorAll('.book-go a')].find(a => a.getAttribute('href').startsWith('#'))?.getAttribute('href') ?? null,
})));

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the shelf on a %s', (name, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/#books', size));
    await shelfShowing(page);
    await coversLoaded(page);
  });
  afterAll(() => close());

  test('every published book, in order, on its row or below, as its cover in its own theme, with its PDF and where the site holds it', async () => {
    expect(books.length + below.length).toBe(Object.keys(links.drive).length);
    expect(await page.$eval('#tab-books', t => t.getAttribute('aria-selected'))).toBe('true');
    expect(await shelved(page, '#the-books')).toEqual(books.map(b => ({ title: b.title, cover: `/${coverFile(covered[b.pdf].cover, coverWidths().at(-1))}`, paper: paper(b.theme), pdf: drive(b.pdf), held: held(b) })));
    expect(await page.$$eval('#the-books .shelf-row', rs => rs.map(r => ({ name: r.querySelector('.shelf-heading').textContent, books: [...r.querySelectorAll('.book-title')].map(t => t.textContent) })))).toEqual(rows.map(r => ({ name: r.name, books: r.books.map(b => b.book) })));
    expect(await page.$$eval('#the-books > :last-child, #the-books .shelf-below', ps => [...new Set(ps)].map(p => ({ says: p.textContent, pdf: p.querySelector('a')?.href })))).toEqual(below.map(b => ({ says: `${b.book} ${b.line}`, pdf: drive(titled(b.book).pdf) })));
  });

  test('each book says the site\'s line for it, and its link what it opens', async () => {
    const plain = s => s.replaceAll('*', '');
    expect(await page.$$eval('#the-books .book-line', ps => ps.map(p => p.textContent))).toEqual(rows.flatMap(r => r.books).map(b => plain(b.line)));
    const says = h => (h?.startsWith('#module-') ? 'Get the sheets' : { '#contents': 'See it on the globe', '#classes': 'Browse the classes' }[h]);
    const inside = await page.$$eval('#the-books .book-go a[href^="#"]', as => as.map(a => [a.getAttribute('href'), a.textContent]));
    expect(inside).toEqual(books.map(held).filter(Boolean).map(h => [h, says(h)]));
  });

  // The other tabs keep it at their foot; here it leads, and once.
  test('what Euphonia is leads the shelf, and isn\'t said again below it', async () => {
    const said = data('welcome').data.opening[0].replaceAll('*', '');
    expect(await page.$eval('#the-books > :first-child', p => p.textContent)).toBe(`${said} Welcome to Euphonia`);
    const footSays = () => page.$eval('.colophon', c => c.checkVisibility());
    expect(await footSays()).toBe(false);
    await page.click('#tab-builder');
    await page.waitForFunction(() => document.getElementById('the-books').hidden);
    expect(await footSays()).toBe(true);
    await page.click('#tab-books');
    await shelfShowing(page);
  });

  // The pages exactly; the size in megabytes to the two figures it's given in.
  test('each book\'s page count and size are its PDF\'s', async () => {
    const said = await page.$$eval('#the-books .book-size', ps => ps.map(p => p.textContent));
    said.forEach((s, i) => {
      const { pages, bytes } = covered[books[i].pdf];
      const [, n, mb] = s.match(/^(\d+) pages · ([\d.]+) MB$/);
      expect(Number(n)).toBe(pages);
      expect(Number(mb)).toBe(Number((bytes / 1e6).toPrecision(2)));
    });
  });

  // Beside its title the cover says nothing more: decorative, and its link
  // the PDF's again, kept out of the tab order and the accessibility tree.
  test('each cover is decorative, its link the PDF\'s', async () => {
    const marks = await page.$$eval('#the-books .book', bs => bs.map(b => {
      const a = b.querySelector('.book-cover'), img = a.querySelector('img');
      return { alt: img.getAttribute('alt'), hidden: a.getAttribute('aria-hidden'), tab: a.tabIndex, same: a.href === b.querySelector('.book-go a').href };
    }));
    expect(marks).toEqual(books.map(() => ({ alt: '', hidden: 'true', tab: -1, same: true })));
  });

  // The width and height the markup gives hold the shelf's shape while covers
  // load; `sizes` tells the browser the width it will show (the natural width
  // of an image taken from a srcset is that width).
  test('each cover keeps the shape its markup gives, at the width `sizes` says', async () => {
    const sizes = await page.$$eval('#the-books .book-cover img', is => is.map(i => ({ w: i.width, h: i.height, nw: i.naturalWidth, attr: [Number(i.getAttribute('width')), Number(i.getAttribute('height'))] })));
    expect(sizes).toHaveLength(books.length);
    for (const { w, h, nw, attr } of sizes) {
      expect(nw).toBe(w);
      expect(Math.abs(h - w * attr[1] / attr[0])).toBeLessThan(1);
    }
  });

  // Each by its own page's title: an address the panel doesn't know would
  // leave whatever page it showed last.
  test('each book\'s link opens its page on the globe', async () => {
    const titles = { '#contents': 'Contents', '#classes': 'The classes', ...Object.fromEntries(modules.map(m => [`#module-${m.key}`, m.title])) };
    for (const at of books.map(held).filter(Boolean)) {
      await page.click(`#the-books .book-go a[href="${at}"]`);
      await page.waitForSelector('#tab-map[aria-selected="true"]');
      await page.waitForSelector('.map-panel h2', { visible: true });
      expect([at, await page.$eval('.map-panel h2', h => h.textContent)]).toEqual([at, titles[at]]);
      await page.evaluate(() => { location.hash = 'books'; });
      await shelfShowing(page);
    }
  });

  test('axe finds no problems', async () => expect(await axe(page, '#the-books')).toEqual([]));
  test('no horizontal scroll', async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0));
  test('no script errors', () => expect(errors).toEqual([]));
});

// A row's four stand on one board where they fit, then two and two, then one
// to a line, always in the row's order and always on the page. The widths are
// those either side of each change.
describe('the shelf\'s columns', () => {
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open('/euphonia/#books', DESKTOP));
    await shelfShowing(page);
  });
  afterAll(() => close());

  test.each([[1440, 4], [971, 4], [970, 2], [621, 2], [620, 1], [320, 1]])('%ipx across: %i to a line', async (width, columns) => {
    await page.setViewport({ ...DESKTOP, width });
    const lines = await page.$$eval('#the-books .shelf-books', uls => uls.map(ul => {
      const at = [...ul.children].map(li => li.getBoundingClientRect()), tops = [...new Set(at.map(r => Math.round(r.top)))];
      return { across: tops.map(y => at.filter(r => Math.round(r.top) === y).length), ordered: at.every((r, i) => !i || r.top > at[i - 1].top + 1 || r.left > at[i - 1].left) };
    }));
    expect(lines).toEqual(rows.map(r => ({ across: Array(r.books.length / columns).fill(columns), ordered: true })));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});

// The covers held back until the shelf is drawn, then let through: every
// book's words stand where they stood, because each cover's box was the
// image's size before it came.
describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the shelf as its covers load on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => ({ page, errors, close } = await open('/euphonia/', size)));
  afterAll(() => close());

  test('nothing on it moves', async () => {
    const held = [];
    await page.setRequestInterception(true);
    page.on('request', r => (r.url().endsWith('.avif') ? held.push(r) : r.continue()));
    await page.evaluate(() => { location.hash = 'books'; });
    await shelfShowing(page);
    // Where each book's words stand on the shelf.
    const where = () => page.$$eval('#the-books .book-about', as => as.map(a => {
      const shelf = document.getElementById('the-books').getBoundingClientRect(), r = a.getBoundingClientRect();
      return [r.left - shelf.left, r.top - shelf.top];
    }));
    await page.waitForFunction(n => document.querySelectorAll('#the-books .book img').length === n, {}, books.length);
    const before = await where();
    expect(await page.$$eval('#the-books .book img', is => is.filter(i => i.complete).length)).toBe(0);
    for (const r of held.splice(0)) r.continue();
    page.removeAllListeners('request');
    page.on('request', r => r.continue());
    await coversLoaded(page);
    expect(await where()).toEqual(before);
  });

  test('no script errors', () => expect(errors).toEqual([]));
});

// The Reading is the welcome alone: the books are a tab away, and the
// contents' "The books" opens them.
describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading\'s front door on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/#reading', size));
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
// books' paper whatever the page's theme, and the words round them take the
// page's.
describe.each(THEMES)('the shelf in the %s theme', theme => {
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(`/euphonia/?theme=${theme}#books`, DESKTOP));
    await shelfShowing(page);
    await coversLoaded(page);
    await still(page, '#the-books');
  });
  afterAll(() => close());

  test('the covers keep their books\' themes, and axe finds no problems', async () => {
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    expect((await shelved(page, '#the-books')).map(c => c.paper)).toEqual(books.map(b => paper(b.theme)));
    expect(await axe(page, '#the-books')).toEqual([]);
  });
});

// Shrunk by the browser, a cover's engraved lines ripple: on each screen it
// takes the image drawn for the very pixels the cover stands on.
test.each([['phone', PHONE, 2], ['phone', PHONE, 3], ['desktop', DESKTOP, 1], ['desktop', DESKTOP, 2]])('on a %s (%o) at %ix, each cover is the image drawn for its size there', async (_, size, deviceScaleFactor) => {
  const { page, close } = await open('/euphonia/#books', { ...size, deviceScaleFactor });
  try {
    await shelfShowing(page);
    await coversLoaded(page);
    const taken = await page.$$eval('#the-books .book img', is => is.map(i => ({ src: new URL(i.currentSrc).pathname, pixels: i.getBoundingClientRect().width * devicePixelRatio })));
    expect(taken).toEqual(books.map(b => ({ src: `/${coverFile(covered[b.pdf].cover, taken[0].pixels)}`, pixels: taken[0].pixels })));
  } finally { await close(); }
});
