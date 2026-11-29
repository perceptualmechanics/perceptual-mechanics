// The character builder in a real browser: its forms and the sheet it draws,
// on one full build (a level 20 Revelator of the Mountain, in
// tests/fixtures/revelator-20.url), at a phone's width and a laptop's.
//
// Where a check needs a number (how many feats, how many attacks …), it gets
// it from the builder's own engine, run here in Node on the same build. So the
// test asks "does the page show what the rules work out?", and it keeps
// passing when the books change, until the page and the rules disagree.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';
import { decode } from '../../src/euphonia/euphonia.build.js';
import { open, axe, PHONE, DESKTOP } from './page.js';

// --- What the rules say about this build, worked out in Node ---------------
const read = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const book = rulebook(read('srd'), read('classes'), read('characters'), read('subclasses'), read('items').data);
// The fixture is a builder link: /euphonia/?c=<the build, encoded>#builder.
const link = readFileSync(new URL('../fixtures/revelator-20.url', import.meta.url), 'utf8').trim();
const state = decode(new URLSearchParams(link.split('?')[1].split('#')[0]).get('c'));
const rules = character(book, state);
const journey = rules.walkedChoices[0]; // Soul's Journey: one Revelation the Revelator has walked

// --- The checks, once at each width -----------------------------------------
// describe.each runs the whole block once per entry, with `size` set to it.
describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the builder on a %s', (_, size) => {
  let page, errors, close;

  // beforeAll runs once before this block's tests: open the build and wait
  // until the sheet has drawn its numbers. afterAll closes the tab.
  beforeAll(async () => {
    ({ page, errors, close } = await open(link, size));
    await page.waitForSelector('.sheet .sheet-stat');
  });
  afterAll(() => close());

  // A shorthand: run `fn` inside the page and hand back what it returns.
  // (The function travels to the browser, so it can only use what's there.)
  const inPage = (fn, ...args) => page.evaluate(fn, ...args);

  // The tests in a file run in order, top to bottom. These first ones only
  // look; the ones after them change the build, so they come last.

  test('radio buttons only where each option has words to read', async () => {
    // The kits, the score method, hit points and a background's increases each
    // explain their options in a sentence; everything else is a dropdown.
    const groups = await inPage(() => [...new Set([...document.querySelectorAll('.builder-form input[type=radio]')].map(r => r.name.replace(/-.*/, '')))]);
    for (const g of groups) expect(['package', 'method', 'hp', 'shape', 'inc']).toContain(g);
  });

  test('Soul\'s Journey is a dropdown of every Revelation offered, with the chosen one selected', async () => {
    const got = await inPage(() => {
      const s = document.querySelector('select[data-key^="walked-"]');
      return s && { offered: s.options.length - 1, value: s.value }; // − 1: the empty "choose…" option
    });
    expect(got).toEqual({ offered: journey.offered.length, value: state.walked[journey.key] });
  });

  test('the level feats sit in one group, a dropdown for each', async () => {
    const groups = await inPage(() => [...document.querySelectorAll('.b-level-feats')].map(f => ({
      legend: f.querySelector('legend').textContent,
      dropdowns: f.querySelectorAll('select[data-key^="feat-"]').length,
    })));
    expect(groups).toHaveLength(1);
    expect(groups[0].dropdowns).toBe(rules.improvements.length);
    expect(groups[0].legend).toMatch(new RegExp(`of ${rules.improvements.length} chosen`));
  });

  test('the six ability scores sit in two rows of three', async () => {
    const rows = await inPage(() => new Set([...document.querySelectorAll('.b-scores .b-field')].map(f => Math.round(f.getBoundingClientRect().top))).size);
    expect(rows).toBe(2);
  });

  test('gear comes in folds, each saying how many it holds', async () => {
    const kit = await inPage(() => document.querySelector('.b-gear-fold[data-key=gear-kit] > summary').textContent);
    expect(kit).toMatch(new RegExp(`\\(${rules.inventory.kept.length}\\)$`));
  });

  test('the spell levels stack, one full-width row each', async () => {
    const got = await inPage(() => {
      const levels = [...document.querySelector('.b-levels').children];
      return {
        widths: new Set(levels.map(d => Math.round(d.getBoundingClientRect().width))).size,
        rows: new Set(levels.map(d => Math.round(d.getBoundingClientRect().top))).size,
        levels: levels.length,
      };
    });
    expect(got.widths).toBe(1);          // all the same width
    expect(got.rows).toBe(got.levels);   // each on a row of its own
  });

  test('the sheet lists every attack the rules work out, one a row, and no unknown level', async () => {
    const got = await inPage(() => {
      const s = document.querySelector('.sheet');
      return {
        attacks: s.querySelectorAll('.sheet-attacks > li').length,
        attackTable: !!s.querySelector('table.sheet-attacks'),
        unknowns: /Level null|undefined/.test(s.textContent),
      };
    });
    expect(got).toEqual({ attacks: rules.attacks.length, attackTable: false, unknowns: false });
  });

  test('Tools comes right after Skills, and Chosen right before Revelations', async () => {
    const order = await inPage(() => [...document.querySelectorAll('.sheet h3')].map(h => h.id));
    expect(order.indexOf('sheet-tools')).toBe(order.indexOf('sheet-skills') + 1);
    expect(order.indexOf('sheet-revelations')).toBe(order.indexOf('sheet-choices') + 1);
  });

  // --- From here on, the tests change the build -----------------------------
  // After a change the page redraws. Rather than sleeping a fixed time and
  // hoping, each test waits for the thing it expects (waitForFunction), which
  // is both faster and fails clearly if it never happens.

  test('choosing another Revelation for Soul\'s Journey shows on the sheet', async () => {
    const other = journey.offered.find(r => r !== state.walked[journey.key]);
    await page.select('select[data-key^="walked-"]', other);
    await page.waitForFunction(name => document.querySelector('[aria-labelledby=sheet-choices]')?.textContent.includes(`${name}, walked`), {}, other);
  });

  test('removing a kit item keeps its fold open and counts one fewer', async () => {
    const n = rules.inventory.kept.length;
    await inPage(() => { document.querySelector('.b-gear-fold[data-key=gear-kit]').open = true; });
    await page.click('.b-gear-fold[data-key=gear-kit] .b-remove');
    await page.waitForFunction(want => document.querySelector('.b-gear-fold[data-key=gear-kit] > summary')?.textContent.endsWith(`(${want})`), {}, n - 1);
    expect(await inPage(() => document.querySelector('.b-gear-fold[data-key=gear-kit]').open)).toBe(true);
  });

  test('checking a spell says so in its level\'s summary', async () => {
    await inPage(() => {
      const level = document.querySelector('.b-levels').children[1];
      level.open = true;
      level.querySelector('input[type=checkbox]:not(:checked)').click();
    });
    await page.waitForFunction(() => /1 chosen: /.test(document.querySelector('.b-levels').children[1].querySelector('summary').textContent));
  });

  test('axe finds no accessibility problems, with every fold open', async () => {
    await inPage(() => document.querySelectorAll('.builder details').forEach(d => { d.open = true; }));
    expect(await axe(page, '.builder')).toEqual([]);
  });

  test('the page threw no script errors', () => {
    expect(errors).toEqual([]);
  });
});
