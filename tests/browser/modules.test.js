// The two adventure modules in the Globe's panel: Contents lists them and the
// books (whose shelf, tests/browser/shelf.test.js, links each PDF), and each
// module's page links its pregenerated characters' sheets, its Roll20 game and
// its PDF.
// Titles, sheet files, Drive ids and Roll20 games all come from the data
// (modules.json, links.json).
import { readFileSync } from 'node:fs';
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';

const { modules } = data('modules').data;
const links = data('links');
// A sheet with every mark: a proficient save and an Expertise (●●).
const EXPERT = modules.flatMap(m => m.pregens).find(p => /class=["'][^"']*\bprof\b[\s\S]*●●/.test(readFileSync(new URL(`../../public/euphonia/sheets/${p.file}`, import.meta.url), 'utf8')));
const drive = pdf => `https://drive.google.com/file/d/${links.drive[pdf]}/view`;
// Wait until a panel page (data-page="games", "module-venice" …) is showing.
const showing = (page, name) => page.waitForSelector(`section[data-page="${name}"]:not([hidden])`, { visible: true });
// Open a pregenerated character's sheet from its module's page and wait for
// it in the dialog, titled by the sheet itself.
const sheetOver = async (page, p) => {
  await page.click(`.map-panel a.sheet-link[href$="/${p.file}"]`);
  await page.waitForFunction(() => document.querySelector('dialog.sheet-dialog[open] h2#sheet-dialog-title'), { timeout: 20_000 });
};

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the books and modules on a %s', (_, size) => {
  test('Contents lists both modules and the books', async () => {
    const { page, close } = await open('/euphonia/#contents', size);
    try {
      await page.waitForSelector('.map-panel-contents:not([hidden])');
      const listed = await page.$$eval('.map-panel-contents button', bs => bs.map(b => b.textContent).join('\n'));
      for (const m of modules) expect(listed).toContain(m.title);
      expect(listed).toContain('The books');
    } finally { await close(); }
  });

  describe.each(modules)('$title\'s page', m => {
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(`/euphonia/#module-${m.key}`, size));
      await showing(page, `module-${m.key}`);
    });
    afterAll(() => close());

    test('its title, every pregenerated character\'s sheet, its Roll20 game and its PDF', async () => {
      const got = await page.evaluate(key => {
        const p = document.querySelector(`section[data-page=module-${key}]`);
        return {
          title: document.querySelector('.map-panel-title').textContent,
          sheets: [...p.querySelectorAll('li .t a')].map(a => ({ name: a.textContent, file: a.getAttribute('href').split('/').at(-1) })),
          roll20: p.querySelector('a[href*="roll20"]')?.href,
          pdf: p.querySelector('a[href*="drive.google"]')?.href,
        };
      }, m.key);
      expect(got).toEqual({
        title: m.title,
        sheets: m.pregens.map(p => ({ name: p.name, file: p.file })),
        roll20: `https://app.roll20.net/campaigns/details/${links.roll20[m.key]}`,
        pdf: drive(m.pdf),
      });
    });

    test('axe finds no problems', async () => {
      await still(page, '.map-panel');
      expect(await axe(page, '.map-panel')).toEqual([]);
    });

    // Over the module's page, in the site's dress: the people's sheets'
    // layout, from the same engine, with nothing only a printed page needs.
    test.each(m.pregens)('$name\'s sheet opens over the page', async p => {
      const before = await page.evaluate(() => location.href);
      await sheetOver(page, p);
      const got = await page.evaluate(() => {
        const d = document.querySelector('dialog.sheet-dialog');
        return {
          at: location.href,
          title: d.querySelector('#sheet-dialog-title').textContent,
          focused: document.activeElement.id,
          scores: d.querySelectorAll('.abil > .stat').length,
          links: d.querySelectorAll('.sheet-dialog-body a').length,
          sections: [...d.querySelectorAll('h3')].map(h => h.textContent),
          styled: getComputedStyle(d.querySelector('.abil > .stat')).borderTopStyle,
        };
      });
      expect(got).toMatchObject({ at: before, title: p.name, focused: 'sheet-dialog-title', scores: 6, links: 0, styled: 'solid' });
      expect(got.sections).toEqual(expect.arrayContaining(['Skills', 'Attacks', 'Who you are', 'Features']));
      expect(await axe(page, 'dialog.sheet-dialog')).toEqual([]);
      await page.click('.sheet-dialog-close');
      expect(await page.evaluate(f => document.activeElement.getAttribute('href')?.endsWith(`/${f}`), p.file)).toBe(true);
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('the Games page', () => {
    let page, close;
    beforeAll(async () => {
      ({ page, close } = await open('/euphonia/#games', size));
      await showing(page, 'games');
    });
    afterAll(() => close());

    test('links each module\'s adventure to its page, and the link opens it', async () => {
      const hrefs = await page.$$eval('[data-page=games] a[href^="#module-"]', as => as.map(a => a.getAttribute('href')));
      expect(hrefs.sort()).toEqual(modules.map(m => `#module-${m.key}`).sort());
      const last = modules.at(-1);
      await page.click(`[data-page=games] a[href="#module-${last.key}"]`);
      await showing(page, `module-${last.key}`);
      expect(await page.$eval('.map-panel-title', t => t.textContent)).toBe(last.title);
    });
  });

  // Every pregenerated character's sheet opens on its own, titled as the
  // people's are, with their name and the line the module lists in the
  // sheet's order ("Barbarian (Path of the Faebreaker) 5" is "Barbarian 5,
  // Path of the Faebreaker"). One tab, opened by the first and moved from sheet to sheet: the
  // sheets run no script, so a fresh one each time bought nothing.
  let sheets;
  afterAll(() => sheets?.close());
  describe.each(modules.flatMap(m => m.pregens))('$name\'s sheet', p => {
    test('opens, titled with their name and class, with the sheet\'s text', async () => {
      sheets ??= await open('/euphonia/sheets/', size);
      const { page, errors } = sheets;
      errors.length = 0;
      await page.goto(`${new URL(page.url()).origin}/euphonia/sheets/${p.file}`, { waitUntil: 'load' });
      const [, cls, sub, level] = p.line.match(/^(.+) \((.+)\) (\d+)$/);
      expect(await page.title()).toBe(`${p.name} (${cls} ${level}, ${sub})`);
      expect(await page.evaluate(() => document.body.innerText.length)).toBeGreaterThan(2000);
      expect(errors).toEqual([]);
    });
  });
});

// Each module page in every theme, through axe: one page
// per theme, moved from address to address, each check waiting for its own
// page, in that theme, standing still.
describe.each(THEMES)('the %s theme', theme => {
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(`/euphonia/?theme=${theme}`, DESKTOP));
  });
  afterAll(() => close());

  test.each(modules.map(m => `module-${m.key}`))('axe finds no problems on #%s', async name => {
    await page.evaluate(h => { location.hash = h; }, name);
    await showing(page, name);
    await still(page, '.map-panel');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    expect(await axe(page, '.map-panel')).toEqual([]);
  });

  // A pregenerated character's sheet in the dialog: its boxes, notes and
  // marks take the theme's colours, so its contrast is checked in each, on a
  // sheet with every mark (an Expertise among them).
  test('axe finds no problems in a pregenerated character\'s sheet', async () => {
    const m = modules.find(x => x.pregens.some(p => p.file === EXPERT.file)), p = EXPERT;
    await page.evaluate(h => { location.hash = h; }, `module-${m.key}`);
    await showing(page, `module-${m.key}`);
    await sheetOver(page, p);
    expect(await axe(page, 'dialog.sheet-dialog')).toEqual([]);
    await page.click('.sheet-dialog-close');
  });
});
