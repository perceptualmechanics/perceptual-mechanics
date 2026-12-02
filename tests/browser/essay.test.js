// Scott's essay, published from the markdown he approved (src/essays/). The
// page has to say exactly what the file says, so the check puts the markdown
// back together from what the browser renders and compares it byte for byte,
// without going through the parser that built the page. Then axe, on the whole
// document, at a phone and a desktop width under both colour-scheme
// preferences, and the colophon's link to it.
import { readFileSync } from 'node:fs';
import { describe, test, expect } from 'vitest';
import { open, axe } from './page.js';

const SLUG = 'ai-creativity-discernment';
const MARKDOWN = readFileSync(new URL(`../../src/essays/${SLUG}.md`, import.meta.url), 'utf8');
const SIZES = [['phone', { width: 390, height: 844, isMobile: true, hasTouch: true }], ['desktop', { width: 1440, height: 900 }]];

describe.each(SIZES)('the essay on a %s', (_, size) => {
  test.each(['light', 'dark'])('reads as the markdown does and axe finds no problems, preferring %s', async scheme => {
    const { page, errors, close } = await open(`/text/${SLUG}/`, size, { media: [{ name: 'prefers-color-scheme', value: scheme }] });
    try {
      const rendered = await page.evaluate(() => ({
        h1s: document.querySelectorAll('h1').length,
        title: document.querySelector('h1').textContent,
        byline: document.querySelector('.masthead .kicker').textContent,
        paragraphs: [...document.querySelectorAll('article.piece > p')].map(p => p.textContent),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      expect(rendered.h1s).toBe(1);
      expect([`# ${rendered.title}`, `*${rendered.byline}*`, ...rendered.paragraphs].join('\n\n') + '\n').toBe(MARKDOWN);
      expect(rendered.overflow).toBe(0);
      expect(await axe(page, 'html')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

test('the colophon links to the essay by its title', async () => {
  const { page, errors, close } = await open('/', SIZES[1][1]);
  try {
    await page.click('.colophon-mark');
    await page.waitForSelector('.colophon-backdrop.open');
    const link = await page.$eval(`.colophon-panel a[href="/text/${SLUG}/"]`, a => a.textContent);
    expect(`# ${link}`).toBe(MARKDOWN.split('\n')[0]);
    expect(errors).toEqual([]);
  } finally { await close(); }
});
