// From the Workshop, the developer's blog. Every entry in src/workshop/ is
// held to its file: the page has to say what the file says, so the check
// strips the markdown its own plain way and compares the words, without going
// through the parser that built the page. Then that nothing runs past the
// screen (the table, the picture), that the picture opens larger, axe on the
// whole document, and the way in from Euphonia's footer. A new entry is tested
// by being there.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, test, expect } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';

const DIR = new URL('../../src/workshop/', import.meta.url);
const ENTRIES = readdirSync(DIR).filter(f => /^\d+-[\w-]+\.md$/.test(f)).sort().reverse().map(f => ({ slug: f.replace(/^\d+-|\.md$/g, ''), md: readFileSync(new URL(f, DIR), 'utf8') }));
const LIST = '/euphonia/workshop/', NARROW = { ...PHONE, width: 320 };

const squash = s => s.replace(/\s+/g, ' ').trim();
const words = md => squash(md
  .replace(/^!\[.*$/gm, '').replace(/^\|[\s|:-]+\|$/gm, '').replace(/^---$/gm, '').replace(/^#+ /gm, '').replace(/^- /gm, '')
  .replace(/\|/g, ' ').replace(/\]\([^)]*\)/g, '').replace(/[[*]/g, ''));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('there is an entry to test', () => expect(ENTRIES.length).toBeGreaterThan(0));

describe.each([['narrow phone', NARROW], ['phone', PHONE], ['desktop', DESKTOP]])('the workshop on a %s', (_, size) => {
  test.each(ENTRIES)('$slug says what its file says, fits, and axe finds no problems', async ({ slug, md }) => {
    const { page, errors, close } = await open(`${LIST}${slug}/`, size);
    try {
      // Each block's words apart, as a reader sees them: textContent runs a table's cells together.
      const said = await page.$eval('main', main => {
        const copy = main.cloneNode(true);
        copy.querySelectorAll('h1, h2, p, li, th, td').forEach(el => el.append(' '));
        return copy.textContent;
      });
      expect(squash(said)).toBe(words(md));
      expect(await overflow(page)).toBe(0);
      const pictures = await page.$$eval('main img', is => Promise.all(is.map(async i => {
        await i.decode();
        return { alt: i.alt, opens: i.closest('a')?.href === i.src, larger: i.naturalWidth > i.clientWidth, whole: Math.abs(i.clientWidth / i.clientHeight - i.naturalWidth / i.naturalHeight) < 0.01 };
      })));
      expect(pictures).toEqual([...md.matchAll(/^!\[([^\]]+)\]/gm)].map(([, alt]) => ({ alt, opens: true, larger: true, whole: true })));
      expect(await axe(page, 'html')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the list has every entry, newest first, with its date and opening line', async () => {
    const { page, errors, close } = await open(LIST, size);
    try {
      const listed = await page.$$eval('.catalog li', ls => ls.map(l => ({ date: l.querySelector('time').textContent, title: l.querySelector('a').textContent, to: l.querySelector('a').getAttribute('href'), opening: l.querySelector('.n').textContent })));
      const wanted = ENTRIES.map(({ slug, md }) => {
        const [title, by, opening] = md.split('\n\n');
        return { date: by.split(' · ')[1], title: words(title), to: `${LIST}${slug}/`, opening: words(opening) };
      });
      // The files are numbered in the order they were written.
      expect(listed).toEqual(wanted);
      const days = listed.map(l => Date.parse(l.date));
      expect(days).toEqual([...days].sort((a, b) => b - a));
      expect(await overflow(page)).toBe(0);
      expect(await axe(page, 'html')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

test("Euphonia's footer leads to the workshop, and the workshop back", async () => {
  const { page, close } = await open('/euphonia/', DESKTOP);
  try {
    expect(await page.$eval(`footer.legal a[href="${LIST}"]`, a => a.textContent)).toBe('From the Workshop');
    await page.goto(new URL(LIST, page.url()).href);
    expect(await page.$eval('.workshop-way a', a => a.getAttribute('href'))).toBe('/euphonia/');
  } finally { await close(); }
});
