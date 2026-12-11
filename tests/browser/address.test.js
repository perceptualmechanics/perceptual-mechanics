// The address stays the page and its tab. A link may bring a character, a
// person or a theme; the page opens with it, keeps it on the device, and
// takes it off the address, so a reload finds it and the address never
// carries a build. Sharing is a button that copies the link.
import { describe, test, expect, afterEach } from 'vitest';
import { open, DESKTOP } from './page.js';
import { data, link, shownIn, stateOf } from './rules.js';

const person = data('reading').data.roster.find(p => p.build);
const build = { ...stateOf(link(person.build)), name: 'Ottavia' };
const builder = page => page.waitForSelector('.builder-form select');
const address = page => page.evaluate(() => location.pathname + location.search + location.hash);
const named = page => page.$eval('.builder-form input[name=name]', i => i.value);

let opened;
afterEach(() => opened?.close());

describe('the address', () => {
  test('a character\'s link opens it, leaves the address clean, and a reload keeps it', async () => {
    opened = await open(link(build), DESKTOP);
    const { page, errors } = opened;
    await builder(page);
    expect(await address(page)).toBe('/euphonia/#builder');
    expect(await named(page)).toBe('Ottavia');
    await page.reload({ waitUntil: 'load' });
    await builder(page);
    expect(await named(page)).toBe('Ottavia');
    expect(errors).toEqual([]);
  });

  test('changing the character keeps it on the device, not in the address', async () => {
    opened = await open('/euphonia/#builder', DESKTOP);
    const { page } = opened;
    await builder(page);
    await page.type('.builder-form input[name=name]', 'Bartolomeo');
    await page.waitForFunction(() => document.querySelector('.sheet #sheet-title')?.textContent.includes('Bartolomeo'));
    expect(await address(page)).toBe('/euphonia/#builder');
    expect((await shownIn(page)).name).toBe('Bartolomeo');
  });

  test('a person\'s link opens their build, and leaves the address clean', async () => {
    opened = await open(`/euphonia/?person=${person.id}#builder`, DESKTOP);
    const { page } = opened;
    await builder(page);
    expect(await address(page)).toBe('/euphonia/#builder');
    expect((await shownIn(page)).classes).toEqual(stateOf(link(person.build)).classes);
  });

  test('a theme\'s link opens in it, leaves the address clean, and keeps it', async () => {
    opened = await open('/euphonia/?theme=mutapa#books', DESKTOP);
    const { page } = opened;
    expect(await address(page)).toBe('/euphonia/#books');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('mutapa');
    await page.reload({ waitUntil: 'load' });
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('mutapa');
  });

  test('Copy a link copies one that opens the same character', async () => {
    opened = await open(link(build), DESKTOP, { before: () => { navigator.clipboard.writeText = text => { window.copied = text; return Promise.resolve(); }; } });
    const { page } = opened;
    await builder(page);
    await page.$$eval('.b-tools button', bs => bs.find(b => b.textContent === 'Copy a link to this character').click());
    await page.waitForFunction(() => window.copied);
    expect(await page.$eval('.b-tools [role=status]', s => s.textContent)).toBe('Link copied.');
    const copied = await page.evaluate(() => window.copied);
    expect(stateOf(copied)).toEqual(await shownIn(page));
  });
});
