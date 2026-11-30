// The Reading, played through in the browser: start, answer every symbol
// round, every dilemma and the map, and look at the reveal. The unit tests
// (tests/unit/reading.test.js) check who it chooses; this checks the page.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { pages, ranked } from '../../src/euphonia/euphonia.reading.js';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';

const reading = data('reading').data;
// How many answers a full Reading asks for: each symbol round, each dilemma, then the map.
const ANSWERS = reading.symbols.length + reading.dilemmas.length + 1;

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    // A fresh context (see page.js), so no earlier Reading is remembered.
    ({ page, errors, close } = await open('/euphonia/', size));
    // Each step has its own address (#reading-s1, #reading-d2 …). Click, then
    // wait for the address to move on: that's the page saying the next step is
    // up. (A real mouse click can miss while a step is still sliding in, so the
    // click goes straight to the element.)
    const step = async selector => {
      const before = await page.evaluate(() => location.hash);
      await page.waitForSelector(selector);
      await page.$eval(selector, el => el.click());
      await page.waitForFunction(h => location.hash !== h, {}, before);
    };
    await step('.r-go'); // "Sit down"
    // Answer each step with its first choice.
    for (let i = 0; i < ANSWERS; i++) await step('.r-symbol, .r-pick, .r-regions button');
    await page.waitForSelector('.r-card');
    // The reveal fades in (a quarter-second CSS animation). Checking colours
    // mid-fade would measure text that's still see-through, so wait until the
    // stage's own animations have finished.
    await page.waitForFunction(() => document.querySelector('.r-stage').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
  });
  afterAll(() => close());

  test('the reveal shows the people the rule chooses for those answers', async () => {
    // The same answers, worked out here: each step's first option, and the
    // first region on the map.
    const answers = { map: { region: reading.regions[0] } };
    reading.symbols.forEach((r, i) => { answers[`s${i + 1}`] = { index: 0, weights: r.options[0].weights }; });
    reading.dilemmas.forEach((q, i) => { answers[`d${i + 1}`] = { index: 0, weights: q.options[0].weights }; });
    const chosen = pages(ranked(reading, answers))[0].map(p => p.name);
    const shown = await page.$$eval('.r-card', cs => cs.map(c => c.querySelector('h3, h2')?.textContent ?? ''));
    expect(shown).toHaveLength(chosen.length);
    chosen.forEach((name, i) => expect(shown[i]).toContain(name));
  });

  test('each card keeps its scene and its "why" folded, says how to play, and offers to play', async () => {
    const cards = await page.$$eval('.r-card', cs => cs.map(c => ({
      folded: !!c.querySelector('details.r-more:not([open]) .r-scene'),
      toPlay: /To play/.test(c.textContent),
      go: !!c.querySelector('.r-go'),
    })));
    expect(cards.every(c => c.folded && c.toPlay && c.go)).toBe(true);
  });

  test('axe finds no problems on the reveal', async () => expect(await axe(page, 'body')).toEqual([]));

  // Chosen, a person's first sheet links to who they could become: the book's
  // full sheet, opened over the Reading in the site's dress, not in place of it.
  test('"Who you could become" opens the full sheet over the Reading', async () => {
    const name = await page.$eval('.r-card', c => c.querySelector('h3, h2').textContent.trim());
    await page.$eval('.r-card .r-go', el => el.click());
    await page.waitForSelector('.r-sheet');
    const before = await page.evaluate(() => location.pathname);
    await page.evaluate(() => [...document.querySelectorAll('.r-sheet a')].find(a => a.textContent === 'Who you could become').click());
    await page.waitForFunction(() => document.querySelector('dialog.sheet-dialog[open] #sheet-dialog-title'));
    expect(await page.evaluate(() => location.pathname)).toBe(before);
    expect(await page.$eval('#sheet-dialog-title', h => h.textContent)).toContain(name);
    expect(await axe(page, 'dialog.sheet-dialog')).toEqual([]);
    await page.$eval('.sheet-dialog-close', b => b.click());
  });
  test('no script errors', () => expect(errors).toEqual([]));
});
