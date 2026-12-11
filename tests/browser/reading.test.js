// The Reading, played through in the browser: start, answer every symbol
// round, every dilemma it draws and the map, and look at the reveal. The unit
// tests (tests/unit/reading.test.js, own.test.js) check who it chooses and
// what it builds; this checks the page shows the same.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { pages, ranked, asked } from '../../src/euphonia/euphonia.reading.js';
import { ownCharacter } from '../../src/euphonia/euphonia.own.js';
import { rulebook, character, speciesOptions } from '../../src/euphonia/euphonia.character.js';
import { blank, decode, PARAM } from '../../src/euphonia/euphonia.build.js';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';

const reading = data('reading').data;
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);
// How many answers a full Reading asks for: each symbol round, each dilemma
// drawn, then the map.
const ANSWERS = reading.symbols.length + asked(reading) + 1;

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    // A fresh context (see page.js), so no earlier Reading is remembered.
    ({ page, errors, close } = await open('/euphonia/', size));
    // Each step has its own address (#reading-s1, #reading-d2 …). Click, then
    // wait for the address to move on and the step clicked to be gone: the
    // next is drawn in the hashchange that follows, a task later, and until
    // then the old step's buttons would still match. (A real mouse click can
    // miss while a step is still sliding in, so the click goes straight to the
    // element.)
    const step = async selector => {
      const before = await page.evaluate(() => location.hash);
      const el = await page.waitForSelector(selector);
      await el.evaluate(e => e.click());
      await page.waitForFunction((h, e) => location.hash !== h && !e.isConnected, {}, before, el);
    };
    await step('.r-go'); // "Sit down"
    // Answer each step with its first choice.
    for (let i = 0; i < ANSWERS; i++) await step('.r-symbol, .r-pick, .r-regions button');
    await page.waitForSelector('.r-cards .r-card');
    await page.waitForSelector('.r-mine:not([aria-busy])');
    // The reveal fades in (a quarter-second CSS animation). Checking colours
    // mid-fade would measure text that's still see-through, so wait until the
    // stage's own animations have finished.
    await page.waitForFunction(() => document.querySelector('.r-stage').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
  });
  afterAll(() => close());

  // The same answers, worked out here: each step's first option, the
  // dilemmas the page drew, and the first region on the map.
  const answered = async () => {
    const { drawn } = await page.evaluate(() => JSON.parse(localStorage.getItem('pm-euphonia-reading')));
    const answers = { map: { region: reading.regions[0] } };
    reading.symbols.forEach((r, i) => { answers[`s${i + 1}`] = { index: 0, weights: r.options[0].weights }; });
    drawn.forEach((q, i) => { const o = reading.dilemmas[q].options[0]; answers[`d${i + 1}`] = { index: 0, said: o.said, weights: o.weights }; });
    return { drawn, answers };
  };

  test('asks the dilemmas it drew: as many as the book says, each once', async () => {
    const { drawn } = await answered();
    expect(drawn).toHaveLength(asked(reading));
    expect(new Set(drawn).size).toBe(drawn.length);
    expect(drawn.every(i => i >= 0 && i < reading.dilemmas.length)).toBe(true);
  });

  test('leads with the character the recipe builds from those answers, and opens it in the builder', async () => {
    const { answers } = await answered();
    const own = ownCharacter(reading, answers, pages(ranked(reading, answers))[0], { book, character, speciesOptions, blank });
    const card = await page.$eval('.r-mine', c => ({ name: c.querySelector('h3').textContent, text: c.textContent, href: c.querySelector('a.r-go').getAttribute('href') }));
    expect(card.name).toBe(own.state.name);
    expect(card.text).toContain(own.cls);
    const state = decode(new URL(card.href, 'https://x').searchParams.get(PARAM));
    expect(state).toEqual({ ...blank(), ...own.state });
  });

  test('the reveal shows the people the rule chooses for those answers', async () => {
    const { answers } = await answered();
    const chosen = pages(ranked(reading, answers))[0].map(p => p.name);
    const shown = await page.$$eval('.r-cards .r-card', cs => cs.map(c => c.querySelector('h3, h2')?.textContent ?? ''));
    expect(shown).toHaveLength(chosen.length);
    chosen.forEach((name, i) => expect(shown[i]).toContain(name));
  });

  test('each card keeps its scene and its "why" folded, says how to play, and offers to play', async () => {
    const cards = await page.$$eval('.r-cards .r-card', cs => cs.map(c => ({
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
    const name = await page.$eval('.r-cards .r-card', c => c.querySelector('h3, h2').textContent.trim());
    await page.$eval('.r-cards .r-card .r-go', el => el.click());
    await page.waitForSelector('.r-sheet');
    const before = await page.evaluate(() => location.pathname);
    await page.evaluate(() => [...document.querySelectorAll('.r-sheet a')].find(a => a.textContent === 'Who you could become').click());
    // The sheet's own title is an h2; until it arrives, a line saying it's coming holds the id.
    await page.waitForFunction(() => document.querySelector('dialog.sheet-dialog[open] h2#sheet-dialog-title'), { timeout: 20_000 });
    expect(await page.evaluate(() => location.pathname)).toBe(before);
    expect(await page.$eval('#sheet-dialog-title', h => h.textContent)).toContain(name);
    expect(await axe(page, 'dialog.sheet-dialog')).toEqual([]);
    await page.$eval('.sheet-dialog-close', b => b.click());
  });
  test('no script errors', () => expect(errors).toEqual([]));
});

// The crossroads comes in the page, so a first visit sees it while the
// Reading's file (the whole roster, every build) is still on its way; on a slow
// phone that file was most of a four-second blank. Its buttons come with the
// file, and the script draws the same screen the page did, without fading it in
// a second time.
describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading\'s first screen on a %s', (_, size) => {
  test('shows the crossroads before the Reading\'s file arrives', async () => {
    // The file never arrives: every fetch of it waits for good.
    const { page, errors, close } = await open('/euphonia/', size, { before: () => {
      const fetch = window.fetch;
      window.fetch = (url, ...rest) => (/\/euphonia\.reading-[^/]*\.json$/.test(String(url)) ? new Promise(() => {}) : fetch(url, ...rest));
    } });
    try {
      await page.waitForFunction(() => !document.getElementById('the-reading').hidden);
      const shown = await page.$eval('.r-stage', s => ({ art: s.querySelector('.r-open svg')?.getBoundingClientRect().height ?? 0, title: s.querySelector('h2')?.textContent, buttons: s.querySelectorAll('button').length, status: s.querySelector('[role=status]')?.textContent }));
      expect(shown.art).toBeGreaterThan(0);
      expect(shown.title).toBe(reading.frame.intro.title);
      expect(shown.buttons).toBe(0);
      expect(shown.status).toBe('Opening the reading…');
      expect(await axe(page, '#the-reading')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('the script draws the page\'s own crossroads, with its buttons, and doesn\'t fade it in again', async () => {
    const { page, errors, close } = await open('/euphonia/', size);
    try {
      await page.waitForSelector('.r-stage .r-go');
      const same = await page.evaluate(async () => {
        const sent = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), 'text/html').querySelector('.r-stage');
        const stage = document.querySelector('.r-stage');
        return { art: stage.querySelector('.r-open').isEqualNode(sent.querySelector('.r-open')), title: stage.querySelector('h2').innerHTML === sent.querySelector('h2').innerHTML, lede: stage.querySelector('.r-lede').isEqualNode(sent.querySelector('.r-lede')), moving: stage.querySelector('.r-open').getAnimations().length };
      });
      expect(same).toEqual({ art: true, title: true, lede: true, moving: 0 });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
