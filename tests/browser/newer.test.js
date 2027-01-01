// A page open since before a deploy (euphonia.newer.js): its next tab's code is
// gone, so it loads again on that tab, with the character it held. Where the
// site is the same one and only the file can't be had, it stays as it is.
import { test, expect, onTestFinished } from 'vitest';
import { open, DESKTOP } from './page.js';
import { link, shownIn } from './rules.js';

const fighter = { name: 'Sefa', species: 'Human', size: 'Medium', background: 'Soldier', classes: [{ class: 'Fighter', level: 1 }] };

// The page opened with the builder's code missing, and where `stale`, under the
// last build's name for its own.
async function opened(stale) {
  const { page, close } = await open(link(fighter), DESKTOP);
  onTestFinished(close);
  // Built, unsaved, and left for the globe.
  await page.waitForSelector('input[name=species]');
  await page.click('#tab-map');
  let old = stale, loads = 0, missed = 0;
  await page.setRequestInterception(true);
  page.on('request', async req => {
    const { pathname } = new URL(req.url());
    const html = pathname === '/euphonia/' && req.isNavigationRequest();
    if (html) loads++;
    if (/\/euphonia\.builder-[\w-]{8}\.js$/.test(pathname) && (old || !stale)) { missed++; return req.respond({ status: 404, contentType: 'text/html', body: 'not found' }); }
    if (html && old && loads === 1) {
      const body = await (await fetch(req.url())).text();
      return req.respond({ status: 200, contentType: 'text/html', body: body.replace(/(src="\/assets\/euphonia-)[\w-]{8}\.js/, '$1Replaced.js') });
    }
    // The last build's code is this one's, by another name.
    if (pathname === '/assets/euphonia-Replaced.js') {
      const body = await (await fetch(new URL('/euphonia/', req.url()))).text(), [src] = body.match(/\/assets\/euphonia-[\w-]{8}\.js/);
      return req.respond({ status: 200, contentType: 'text/javascript', body: await (await fetch(new URL(src, req.url()))).text() });
    }
    if (html) old = false;
    return req.continue();
  });
  await page.reload({ waitUntil: 'load' });
  return { page, loads: () => loads, missed: () => missed };
}

test('a tab whose code a deploy took away opens once the page has loaded again', async () => {
  const { page, loads, missed } = await opened(true);
  await page.click('#tab-builder');
  await page.waitForSelector('input[name=species]');
  expect(missed()).toBe(1);
  expect(loads()).toBe(2);
  expect((await shownIn(page)).name).toBe(fighter.name);
  expect(await page.$eval('input[name=species]:checked', i => i.value)).toBe(fighter.species);
  expect(await page.evaluate(() => location.hash)).toBe('#builder');
  expect(await page.$eval('#tab-builder', t => t.getAttribute('aria-selected'))).toBe('true');
});

test('where the site is the same one, a file that can\'t be had loads nothing again', async () => {
  const { page, loads, missed } = await opened(false);
  const asked = page.waitForResponse(r => new URL(r.url()).pathname === '/euphonia/' && !r.request().isNavigationRequest());
  await page.click('#tab-builder');
  await (await asked).text();
  await new Promise(r => setTimeout(r, 1000));
  expect(missed()).toBe(1);
  expect(loads()).toBe(1);
});
