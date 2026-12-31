// The build sets the Plenum's names with no page to measure them, by the
// widths in scripts/plenum-widths.json: here they're held to every theme's own
// faces, so a new name or face can't leave the build choosing by old ones.
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { open, DESKTOP } from './page.js';
import { themes, plenumLettering, measure, widest } from '../../scripts/plenum-widths.mjs';

// How far a width may stray, in ems: a tenth of a pixel or so at the size the
// names are set.
const STRAY = 0.01;

test('the names\' widths the build goes by are the widest any theme sets them', async () => {
  const kept = JSON.parse(readFileSync(new URL('../../scripts/plenum-widths.json', import.meta.url), 'utf8'));
  const all = await Promise.all(themes.map(async theme => {
    const { page, close } = await open('/euphonia/#globe', DESKTOP, { storage: { 'pm-euphonia-theme': theme.id } });
    await page.waitForSelector('.map-stage.is-drawn');
    const widths = await page.evaluate(measure, plenumLettering(), theme.smallCaps);
    await close();
    return widths;
  }));
  const now = widest(all);
  expect(Object.keys(kept).sort()).toEqual(Object.keys(now).sort());
  for (const [name, width] of Object.entries(now)) expect(Math.abs(kept[name] - width), `${name}: ${width} on the page, ${kept[name]} kept (node scripts/plenum-widths.mjs)`).toBeLessThan(STRAY);
});
