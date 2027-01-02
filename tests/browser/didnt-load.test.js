// A tab whose code or data doesn't come (euphonia.load.js): it says so in one
// line, with a button that loads the page again on the same tab. And a saved
// character that can't be read, which the builder says it has left out.
import { test, expect, onTestFinished } from 'vitest';
import { open, axe, DESKTOP, PHONE } from './page.js';

const TABS = [
  ['The globe', '#globe', /euphonia\.world[\w.-]*\.json$/, '.is-drawn'],
  ['The character builder', '#builder', /\/euphonia\.builder-[\w-]+\.js$/, 'input[name=species]'],
  ['The character builder', '#builder', /euphonia\.srd-[\w-]+\.json$/, 'input[name=species]'],
  ['The Reading', '#reading', /euphonia\.reading-[\w-]+\.json$/, '.r-stage .b-button, .r-stage button'],
  ['The classes', '#classes', /euphonia-classes[\w-]*\.js$/, '[data-view=classes]:not([hidden])'],
  ['The rooftop', '#rooftop', /\/euphonia\.rooftop-[\w-]+\.js$/, '.roof-screen'],
];
test.each(TABS)('%s (%s) says it didn\'t load, and Try again brings it', async (what, hash, missing, there) => {
  const { page, errors, close } = await open('/euphonia/#books', PHONE);
  onTestFinished(close);
  let gone = true, missed = 0;
  await page.setRequestInterception(true);
  page.on('request', req => {
    if (gone && missing.test(new URL(req.url()).pathname)) { missed++; return req.respond({ status: 503, body: '' }); }
    return req.continue();
  });
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[role=alert]');
  expect(missed).toBeGreaterThan(0);
  expect(await page.$$eval('[role=tabpanel]:not([hidden]) [role=alert]', ps => ps.map(p => p.textContent))).toEqual([`${what} didn’t load.`]);
  expect(await page.$$('[role=tabpanel]:not([hidden]) [aria-busy=true]')).toHaveLength(0);
  expect(await axe(page, '[role=tabpanel]:not([hidden])')).toEqual([]);
  expect(errors).toEqual([]);
  // In the middle of the same room in every tab, and nothing drawn behind it.
  // Turning a phone into a laptop loads the page again, so the message is
  // waited for at each size.
  const at = async size => { await page.setViewport(size); await page.waitForSelector('.didnt-load'); };
  for (const size of [PHONE, DESKTOP]) {
    await at(size);
    const { off, left, drawn } = await page.evaluate(() => {
      const box = el => el.getBoundingClientRect(), panel = document.querySelector('[role=tabpanel]:not([hidden])'), ribbon = document.querySelector('.ribbon-bottom');
      const said = box(panel.querySelector('.didnt-load')), room = box(panel), foot = ribbon.checkVisibility() ? box(ribbon).top : box(document.querySelector('.euphonia-top')).bottom;
      return { off: [said.left + said.right - innerWidth, said.top + said.bottom - room.top - room.bottom], left: foot - room.bottom, drawn: ['::before', '::after'].map(p => getComputedStyle(panel, p).content) };
    });
    for (const d of [...off, left]) expect(Math.abs(d)).toBeLessThan(1);
    expect(drawn).toEqual(['none', 'none']);
  }
  await at(PHONE);
  gone = false;
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.evaluate(() => [...document.querySelectorAll('[role=tabpanel]:not([hidden]) button')].find(b => b.textContent === 'Try again').click())]);
  await page.waitForSelector(there);
  expect(await page.$('[role=alert]')).toBeNull();
  expect(new URL(page.url()).hash).toBe(hash);
});

test('a saved character that can\'t be read is set aside, and the builder says so once', async () => {
  const { page, errors, close } = await open('/euphonia/#books', PHONE, { storage: { 'pm-euphonia-saved': '{"list":null}' } });
  onTestFinished(close);
  const notes = async () => { await page.waitForSelector('.b-told'); return page.$$eval('.builder-form > .b-told', ns => ns.map(n => n.textContent)); };
  await page.evaluate(() => { location.hash = '#builder'; });
  expect(await notes()).toEqual(['A saved character couldn’t be read, so it isn’t listed.']);
  expect(await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('pm-euphonia-damaged:')).map(([, v]) => v))).toEqual(['{"list":null}']);
  expect(errors).toEqual([]);
});
