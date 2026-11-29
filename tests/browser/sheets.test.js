// Every printable character sheet (public/euphonia/sheets/*.html), in light
// and in dark mode, served with the sheets' own Content-Security-Policy: each
// must load its styles (a policy that blocks them leaves a bare page) and pass
// axe, contrast included.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readdirSync } from 'node:fs';
import { open, axe, DESKTOP } from './page.js';

// The sheets, by file name. (iCloud sometimes leaves "name 2.html" copies in
// these folders; they aren't the site's files, so they're skipped.)
const SHEETS = readdirSync(new URL('../../public/euphonia/sheets/', import.meta.url))
  .filter(f => f.endsWith('.html') && !/ \d+\.html$/.test(f)).sort();

describe.each(['light', 'dark'])('every sheet in %s mode', scheme => {
  // One tab for the whole run, moved from sheet to sheet: much quicker than a
  // fresh tab for each of almost two hundred sheets.
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open('/euphonia/sheets/', DESKTOP, { media: [{ name: 'prefers-color-scheme', value: scheme }] }));
  });
  afterAll(() => close());

  test.each(SHEETS)('%s: styled, and axe finds no problems', async file => {
    await page.goto(`${new URL(page.url()).origin}/euphonia/sheets/${file}`, { waitUntil: 'load' });
    expect(await page.evaluate(() => document.styleSheets.length)).toBeGreaterThan(0);
    expect(await axe(page, 'html')).toEqual([]);
  });
});
