import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, still, DESKTOP } from './page.js';
import { data, THEMES } from './rules.js';
import { arrived } from './folds.js';

const regions = data('regions').data;

// Accessibility in every theme: the People page and two folds, each theme
// checked by axe. (Colours change per theme, so contrast is worth checking in
// each.) One page per theme, moved from address to address as a reader's
// links move it: each check waits for its own view, in that theme, standing
// still.
describe.each(THEMES)('the %s theme', theme => {
  const europe = regions[0].folds[0].anchor, americas = regions.find(r => r.name === 'The Americas').folds.at(-1).anchor;
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(`/euphonia/?theme=${theme}`, DESKTOP));
  });
  afterAll(() => close());

  test.each([
    ['People', 'people', () => page.waitForSelector('.map-panel-people:not([hidden]) li.person', { visible: true })],
    ['a fold in Europe', europe, () => arrived(page, europe)],
    ['a fold in the Americas', americas, () => arrived(page, americas)],
  ])('axe finds no problems on %s', async (_, hash, ready) => {
    await page.evaluate(h => { location.hash = h; }, hash);
    await ready();
    await still(page, '.map-panel');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    expect(await axe(page, '.map-panel')).toEqual([]);
  });
});
