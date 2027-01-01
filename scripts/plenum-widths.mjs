// Measures the names the Plenum letters, each in the em of its type at the
// widest any theme sets it, into scripts/plenum-widths.json, which the build
// sets them by where there is no page (scripts/euphonia-plenum.mjs). Rerun it
// when a name or a theme's face changes: tests/browser/plenum-widths.test.js
// holds the file to the page.
//   npm run build && node scripts/plenum-widths.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { serve } from '../tests/serve.js';
import { wheelOf } from '../src/euphonia/euphonia.wheel.js';
import { LETTERED } from '../src/euphonia/euphonia.armillary.js';
import { plain } from '../src/euphonia/euphonia.markdown.js';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const read = name => JSON.parse(readFileSync(new URL(`../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
export const themes = read('themes').themes;

// The realms' names and the planes' about the world, in their capitals; the
// flat rings', plain; and the ones set in italic: the roads' and their earth
// ends' (euphonia.plenum.ambient.js, setTypes).
export function plenumLettering() {
  const classes = read('classes').data, wheel = wheelOf(read('wheel').data, classes);
  const ends = classes.find(c => c.name === 'Revelator').cosmography.groups.find(g => plain(g.name) === 'The Earth Ends');
  const lettered = kind => LETTERED.filter(n => n.kind === kind).map(n => n.text);
  return { upright: [...wheel.realms.map(r => r.name), ...lettered('plane')], flat: lettered('ring'), italic: [...wheel.roads.map(r => r.name), ...ends.revelations.map(r => plain(r.name))] };
}
// Each name's width in a page's own faces, in ems. Run in the page.
export const measure = async ({ upright, flat, italic }, smallCaps) => {
  const EM = 100, ctx = document.createElement('canvas').getContext('2d'), family = getComputedStyle(document.querySelector('.map-stage')).fontFamily, out = {};
  for (const [names, font, caps] of [[upright, `${EM}px ${family}`, smallCaps ? 'small-caps' : 'normal'], [flat, `${EM}px ${family}`, 'normal'], [italic, `italic ${EM}px ${family}`, 'normal']]) {
    await document.fonts.load(font, names.join(''));
    ctx.font = font; ctx.fontVariantCaps = caps;
    for (const name of names) out[name] = ctx.measureText(name).width / EM;
  }
  return out;
};
export const widest = all => Object.fromEntries(Object.keys(all[0]).map(name => [name, Math.ceil(1000 * Math.max(...all.map(w => w[name]))) / 1000]));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { origin, close } = await serve(), chrome = await puppeteer.launch({ executablePath: CHROME, headless: true });
  try {
    const all = await Promise.all(themes.map(async theme => {
      const page = await (await chrome.createBrowserContext()).newPage();
      await page.evaluateOnNewDocument(id => { try { localStorage.setItem('pm-euphonia-theme', id); } catch { /* the blank page has none */ } }, theme.id);
      await page.goto(`${origin}/euphonia/#globe`);
      await page.waitForSelector('.map-stage.is-drawn');
      return page.evaluate(measure, plenumLettering(), theme.smallCaps);
    }));
    writeFileSync(new URL('./plenum-widths.json', import.meta.url), `${JSON.stringify(widest(all), null, 2)}\n`);
  } finally { await chrome.close(); await close(); }
}
