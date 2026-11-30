// The builder's ground: each theme's ornament, in ink, as a faint field
// behind the builder and, on a wide screen, one repeat of it as an emblem
// (euphonia.theme.js, euphonia.css). The form and the sheet stand on solid
// panels over it. Gone where more contrast is asked for, and in print.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { THEMES } from './rules.js';

// The ground as the page draws it: the field's and the emblem's images and
// strength, and what the form stands on.
const ground = page => page.evaluate(() => {
  const b = document.querySelector('.builder'), at = which => getComputedStyle(b, which);
  const drawn = which => at(which).display !== 'none' && at(which).content !== 'none' && /data:image\/svg\+xml/.test(at(which).backgroundImage);
  return {
    field: drawn('::before') && +at('::before').opacity,
    emblem: drawn('::after') && +at('::after').opacity,
    form: getComputedStyle(document.querySelector('.builder-form')).backgroundColor,
    paper: getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(),
  };
});
const ready = page => page.waitForSelector('.builder-form fieldset', { visible: true });
const rgb = hex => `rgb(${hex.match(/\w\w/g).map(h => parseInt(h, 16)).join(', ')})`;

describe.each(THEMES)('the builder\'s ground in the %s theme', theme => {
  test('on a desktop: the field at a twentieth of the ink, the emblem, and the form on solid ground', async () => {
    const { page, errors, close } = await open(`/euphonia/?theme=${theme}#builder`, DESKTOP);
    try {
      await ready(page);
      const g = await ground(page);
      expect(g).toMatchObject({ field: 0.05, emblem: 0.08 });
      expect(g.form).toBe(rgb(g.paper));
      expect(await axe(page, '.builder')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('on a phone: the field, without the emblem', async () => {
    const { page, close } = await open(`/euphonia/?theme=${theme}#builder`, PHONE);
    try {
      await ready(page);
      expect(await ground(page)).toMatchObject({ field: 0.05, emblem: false });
    } finally { await close(); }
  });
});

describe('where the ground goes', () => {
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open('/euphonia/#builder', DESKTOP, { media: [{ name: 'prefers-contrast', value: 'more' }] }));
    await ready(page);
  });
  afterAll(() => close());

  test('it\'s gone where more contrast is asked for', async () => expect(await ground(page)).toMatchObject({ field: false, emblem: false }));
  test('and from the printed sheet', async () => {
    await page.emulateMediaFeatures([]);
    expect(await ground(page)).toMatchObject({ field: 0.05 });
    await page.emulateMediaType('print');
    expect(await ground(page)).toMatchObject({ field: false, emblem: false });
    await page.emulateMediaType(null);
  });
});
