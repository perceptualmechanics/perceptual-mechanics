// The Reading, played through in the browser: start, answer every symbol
// round, every dilemma it draws and the map, and look at the reveal. The unit
// tests (tests/unit/reading.test.js, own.test.js) check who it chooses and
// what it builds; this checks the page shows the same.
import { readFileSync } from 'node:fs';
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { pages, ranked, asked, deeds, pictureFor, goesBy, tonight } from '../../src/euphonia/euphonia.reading.js';
import { critical } from '../../src/euphonia/euphonia.roll.js';
import { ownCharacter, ownChoice } from '../../src/euphonia/euphonia.own.js';
import { rulebook, character, speciesOptions } from '../../src/euphonia/euphonia.character.js';
import { blank, decode, PARAM } from '../../src/euphonia/euphonia.build.js';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { THEMES } from '../../src/euphonia/euphonia.themes.js';

const reading = data('reading').data, pictures = data('reading.pictures'), you = data('reading.you');
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);
// How many answers a full Reading asks for: each symbol round, each dilemma
// drawn, then the map.
const ANSWERS = reading.symbols.length + asked(reading) + 1;

// What the Attack button says when the die shows n: the roll, and any line of
// help under it.
const attackOn = (page, n) => page.evaluate(async n => {
  const { random } = Math;
  Math.random = () => (n - 0.5) / 20;
  document.querySelector('.r-acts button').click();
  Math.random = random;
  while (document.querySelector('.r-result .is-tumbling')) await new Promise(requestAnimationFrame);
  return [...document.querySelectorAll('.r-result p')].map(p => p.textContent);
}, n);
const toHit = (n, { bonus }) => `${n + bonus} to hit: ${n} on the die, ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)}.`;

// The page draws its dilemmas at random. The phone's Reading takes what comes;
// the desktop's draws the same ones every time (Park and Miller's generator).
const sameDraw = () => { let n = 2; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; };

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    // A fresh context (see page.js), so no earlier Reading is remembered.
    ({ page, errors, close } = await open('/euphonia/#reading', size, size === DESKTOP ? { before: sameDraw } : {}));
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
    const { drawn, answers } = await answered();
    const own = ownCharacter(reading, answers, pages(ranked(reading, answers))[0], { book, character, speciesOptions, blank });
    const card = await page.$eval('.r-mine', c => ({ name: c.querySelector('h3').textContent, text: c.textContent, href: c.querySelector('.r-row a').getAttribute('href'), alt: c.querySelector('.r-picture')?.getAttribute('aria-label'), did: c.querySelector('.r-did').textContent }));
    expect(card.name).toBe(own.state.name);
    // What they did, in the order asked, then what that makes them.
    const steps = deeds(reading, own.traits, answers), said = [...steps].sort().map(s => answers[s].said);
    expect(card.did.toLowerCase()).toBe(`${said.join('. ')}.`.toLowerCase());
    expect(card.text).toContain(`So you’re a ${own.cls}. ${you.classes[own.cls]}`);
    expect(card.alt).toBe(pictureFor(reading, pictures.questions, own.traits, drawn, answers).alt);
    const state = decode(new URL(card.href, 'https://x').searchParams.get(PARAM));
    expect(state).toEqual({ ...blank(), ...own.state });
  });

  test('the picture stands beside the words where there is room, over them where there is not', async () => {
    const at = await page.$eval('.r-mine', c => { const [p, w] = ['.r-picture', '.r-words'].map(s => c.querySelector(s).getBoundingClientRect()); return { beside: p.right <= w.left, over: p.bottom <= w.top, go: c.querySelector('.r-go').getBoundingClientRect().bottom + scrollY }; });
    expect(at).toMatchObject(size === PHONE ? { over: true, beside: false } : { over: false, beside: true });
    // "This is me" stands on the first screen of a 1440 by 820 window, whose
    // card is laid out as this one's is. A few draws' answers run a line longer
    // and put it just under, which is fine, so this is held on one draw.
    if (size === DESKTOP) expect(at.go).toBeLessThanOrEqual(820);
  });

  test('the reveal shows the people the rule chooses for those answers', async () => {
    const { answers } = await answered();
    const { name } = ownChoice(reading, answers, []), chosen = pages(ranked(reading, answers).filter(p => !goesBy(name, p)))[0].map(p => p.name);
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

  // The player's own card opens the same sheet, and it is there after a reload.
  test('"This is me" on your own card opens the sheet you play from, and says what comes next', async () => {
    await page.evaluate(() => { location.hash = '#reading-reveal'; });
    await page.waitForSelector('.r-mine:not([aria-busy]) button.r-go');
    const { answers } = await answered(), own = ownCharacter(reading, answers, [], { book, character, speciesOptions, blank });
    await page.$eval('.r-mine .r-go', b => b.click());
    const sheet = () => page.waitForSelector('.r-sheet').then(() => page.$eval('.r-sheet', s => ({ name: s.querySelector('h2').textContent, line: s.querySelector('.r-top .r-from').textContent, acts: [...s.querySelectorAll('.r-acts button')].map(b => b.firstChild.textContent), next: [...s.querySelectorAll('.r-next :is(a, button)')].map(x => x.textContent) })));
    const first = await sheet();
    expect(first).toMatchObject({ name: own.state.name, line: you.classes[own.cls], next: ['Two evenings with friends', 'Send this to a friend', 'Change one thing'] });
    expect(first.acts).toContain(own.mentor.signature.name);
    expect(await page.$eval('.r-next a', a => a.href)).toBe(await page.$eval('.roof-book a', a => a.href));
    await still(page, '.r-stage'); // it fades in, as the reveal does
    expect(await axe(page, '.r-sheet')).toEqual([]);
    await page.reload();
    expect(await sheet()).toEqual(first);
  });
  test('an attack says what a 20 and a 1 come to, and what any other roll does if it lands', async () => {
    const { answers } = await answered(), { attack } = tonight(character(book, ownCharacter(reading, answers, [], { book, character, speciesOptions, blank }).state));
    for (const [n, comes] of [[20, `Critical Hit: ${critical(attack.damage)}.`], [1, 'It misses.'], [19, `${attack.damage} if it lands.`], [2, `${attack.damage} if it lands.`]])
      expect((await attackOn(page, n))[0]).toBe(`${toHit(n, attack)} ${comes}`);
  });
  // The tray's die, so the tray's reactions: what you try can't fail on a 1.
  test('something you try goes gray and slumps on a 1, and flashes on a 20, and says no more than the sum', async () => {
    for (const [n, gray, moves] of [[12, false, []], [1, true, ['die-slump']], [20, false, ['tray-shine']]]) {
      const got = await page.evaluate(async n => {
        const { random } = Math;
        Math.random = () => (n - 0.5) / 20;
        document.querySelectorAll('.r-acts')[1].querySelector('button').click();
        Math.random = random;
        const box = document.querySelector('.r-result');
        while (box.querySelector('.is-tumbling')) await new Promise(requestAnimationFrame);
        return { gray: box.querySelector('.die').matches('.is-one'), verdict: box.querySelector('.tray-verdict') !== null, said: box.querySelector('p').textContent, moves: box.getAnimations({ subtree: true }).map(a => a.animationName).filter(x => x !== 'total-land') };
      }, n);
      expect(got).toEqual({ gray, verdict: false, said: expect.stringMatching(new RegExp(` ${n} on the die, [+−]\\d+\\.$`)), moves });
    }
  });
  test('the number on a gray die holds 4.5 to 1 in every theme', async () => {
    expect((await attackOn(page, 1))[0]).toContain('It misses.');
    const least = await page.evaluate(ids => {
      const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), root = document.documentElement, pick = document.querySelector('.theme-pick select'), was = pick.value;
      const light = colour => { ink.fillStyle = colour; ink.fillRect(0, 0, 1, 1); return [...ink.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0); };
      const wear = id => { pick.value = id; pick.dispatchEvent(new Event('change', { bubbles: true })); return root.dataset.theme; };
      const out = ids.map(id => {
        wear(id);
        const { fill, color } = getComputedStyle(document.querySelector('.r-result .die')), [hi, lo] = [light(fill), light(color)].sort((x, y) => y - x);
        return [fill, Math.round((hi + 0.05) / (lo + 0.05) * 100) / 100];
      });
      wear(was);
      return out;
    }, THEMES.map(t => t.id));
    expect(new Set(least.map(([fill]) => fill)).size).toBe(THEMES.length);
    expect(least.filter(([, ratio]) => ratio < 4.5)).toEqual([]);
  });
  test('"Send this to a friend" shares the words and the Reading\'s address, or copies them', async () => {
    const send = async share => page.evaluate(async share => {
      const got = [];
      Object.defineProperty(navigator, 'share', { configurable: true, value: share ? async x => { got.push(x); } : undefined });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async x => { got.push(x); } } });
      document.querySelector('.r-next button').click();
      await new Promise(r => setTimeout(r));
      return { got, status: document.querySelector('.r-next [role=status]').textContent };
    }, share);
    const url = await page.evaluate(() => `${location.origin}/euphonia/#reading`), name = await page.$eval('.r-sheet h2', x => x.textContent);
    const own = ownChoice(reading, (await answered()).answers, []).profile.class, text = `I sat down at the crossroads and got up as ${name}, a ${own}. Who are you?`;
    expect(await send(true)).toEqual({ got: [{ text, url }], status: '' });
    expect(await send(false)).toEqual({ got: [`${text} ${url}`], status: 'Link copied.' });
  });
  test('no script errors', () => expect(errors).toEqual([]));
});

// The opening comes in the page, so a visit sees it while the Reading's file
// (the whole roster, every build) is still on its way; on a slow phone that
// file was most of a four-second blank. Its buttons come with the file, and the
// script draws the same screen the page did, without fading it in a second
// time. One who skipped the stranger meets the plain questions from the first
// paint. The globe waits for the Reading's first screen, or for its own tab:
// its data took a slow line from the Reading.
// Every fetch of the Reading's file waits for good.
const holdReading = () => {
  const fetch = window.fetch;
  window.fetch = (url, ...rest) => (/\/euphonia\.reading-[^/]*\.json$/.test(String(url)) ? new Promise(() => {}) : fetch(url, ...rest));
};
// A reader who skipped the stranger on an earlier visit.
const PLAIN = { 'pm-euphonia-reading': JSON.stringify({ answers: {}, framed: false, page: 0, chosen: null, reached: null, drawn: null }) };
const requested = (page, pattern) => page.evaluate(p => performance.getEntriesByType('resource').some(e => new RegExp(p).test(e.name)), pattern);
// What the stage shows: the stranger's art, the title on screen, its buttons, its status line.
const shownStage = page => page.$eval('.r-stage', s => ({
  art: s.querySelector('.r-picture')?.getBoundingClientRect().height ?? 0,
  title: [...s.querySelectorAll('h2')].filter(h => h.getClientRects().length).map(h => h.textContent),
  buttons: s.querySelectorAll('button').length,
  status: s.querySelector('[role=status]')?.textContent,
}));
// The script's opening against the page's, as the server sent it; the picture's
// frame alone, since the drawing comes after.
const sameAsSent = (page, frame) => page.evaluate(async frame => {
  const sent = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), 'text/html').querySelector('.r-stage');
  const stage = document.querySelector('.r-stage'), of = sel => sent.querySelector(`${sel}[data-frame=${frame}]`);
  return {
    art: frame === 'intro' ? stage.querySelector('.r-picture').cloneNode().isEqualNode(of('.r-picture')) : !stage.querySelector('.r-picture'),
    title: stage.querySelector('h2').innerHTML === of('h2').innerHTML,
    lede: stage.querySelector('.r-lede').innerHTML === of('.r-lede').innerHTML,
    moving: stage.getAnimations({ subtree: true }).length,
  };
}, frame);

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Reading\'s first screen on a %s', (_, size) => {
  test('shows the crossroads before the Reading\'s file arrives, and the globe waits', async () => {
    const { page, errors, close } = await open('/euphonia/#reading', size, { before: holdReading });
    try {
      await page.waitForFunction(() => !document.getElementById('the-reading').hidden);
      const shown = await shownStage(page);
      expect(shown.art).toBeGreaterThan(0);
      expect(shown.title).toEqual([reading.frame.intro.title]);
      expect(shown.buttons).toBe(0);
      expect(shown.status).toBe('Opening the reading…');
      expect(await axe(page, '#the-reading')).toEqual([]);
      // The Reading's code has come; the globe's world hasn't been asked for.
      await page.waitForFunction(() => performance.getEntriesByType('resource').some(e => /euphonia\.reading\.ui-/.test(e.name)));
      expect(await requested(page, 'euphonia\\.world-')).toBe(false);
      // Its own tab starts it at once, the Reading still waiting.
      await page.click('#tab-map');
      await page.waitForFunction(() => document.querySelector('.map-disc canvas').width > 300 && [...document.querySelectorAll('.map-labels > *')].some(e => !e.hidden && e.getBoundingClientRect().width > 0), { timeout: 20_000 });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('the script draws the page\'s own crossroads, with its buttons, without fading it in again; then the globe starts', async () => {
    const { page, errors, close } = await open('/euphonia/#reading', size);
    try {
      await page.waitForSelector('.r-stage .r-go');
      expect(await sameAsSent(page, 'intro')).toEqual({ art: true, title: true, lede: true, moving: 0 });
      await page.waitForFunction(() => performance.getEntriesByType('resource').some(e => /euphonia\.world-/.test(e.name)));
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('one who skipped the stranger meets the plain questions from the first paint', async () => {
    // Every frame until the buttons come, the stage as drawn: the stranger
    // must never be on screen.
    const { page, errors, close } = await open('/euphonia/#reading', size, { storage: PLAIN, before: () => {
      window.__stranger = 0;
      const tick = () => { if (document.querySelector('.r-picture')?.getBoundingClientRect().height > 0) window.__stranger++; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    } });
    try {
      await page.waitForSelector('.r-stage .r-go');
      expect(await page.evaluate(() => window.__stranger)).toBe(0);
      expect(await sameAsSent(page, 'plain')).toEqual({ art: true, title: true, lede: true, moving: 0 });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  test('and sees them while the Reading\'s file is on its way', async () => {
    const { page, errors, close } = await open('/euphonia/#reading', size, { storage: PLAIN, before: holdReading });
    try {
      await page.waitForFunction(() => !document.getElementById('the-reading').hidden);
      const shown = await shownStage(page);
      expect(shown).toEqual({ art: 0, title: [reading.frame.plain.title], buttons: 0, status: 'Opening the reading…' });
      expect(await axe(page, '#the-reading')).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

test('the Reading\'s tab comes back to the step it was left at, address and all', async () => {
  const { page, errors, close } = await open('/euphonia/#reading', DESKTOP);
  try {
    await (await page.waitForSelector('.r-go')).evaluate(e => e.click());
    await page.waitForFunction(() => /^#reading-./.test(location.hash));
    const left = await page.evaluate(() => location.hash);
    await page.click('#tab-map');
    expect(await page.evaluate(() => location.hash)).toBe('#globe');
    await page.click('#tab-reading');
    expect(await page.evaluate(() => location.hash)).toBe(left);
    expect(errors).toEqual([]);
  } finally { await close(); }
});

test('one who left a sitting can go back to it or start over; one who hasn\'t sits down', async () => {
  const buttons = async page => { await page.waitForSelector('.r-stage .r-go'); return page.$$eval('.r-stage .r-row button', bs => bs.map(b => b.textContent)); };
  const { page, close } = await open('/euphonia/#reading', DESKTOP);
  try {
    const { intro, resume, skip } = reading.frame;
    expect(await buttons(page)).toEqual([intro.begin, skip]);
    await page.click('.r-go');
    await page.waitForSelector('.r-symbol');
    await page.evaluate(() => { location.hash = 'reading'; });
    expect(await buttons(page)).toEqual([resume, 'Start over', skip]);
  } finally { await close(); }
});

// The picture is as wide as the two answers under it, and a laptop shows all
// of them where the page comes to rest.
test('on a laptop, every question shows its picture and both answers at once', async () => {
  const symbols = Object.fromEntries(reading.symbols.map((r, i) => [`s${i + 1}`, { index: 0, weights: r.options[0].weights }])), all = [...reading.dilemmas.keys()];
  const { page, close } = await open('/euphonia/', { width: 1512, height: 799 });
  try {
    for (const first of all) {
      const drawn = [first, ...all.filter(n => n !== first)].slice(0, asked(reading));
      await page.evaluate(s => { localStorage.setItem('pm-euphonia-reading', s); location.hash = 'reading-d1'; }, JSON.stringify({ answers: symbols, framed: true, page: 0, chosen: null, reached: 'd1', drawn }));
      await page.reload();
      await page.waitForSelector('.r-stage .r-picture svg');
      for (const theme of THEMES) {
        const seen = await page.evaluate(async id => {
          const pick = document.getElementById('theme-pick');
          pick.value = id;
          pick.dispatchEvent(new Event('change', { bubbles: true }));
          // Laid out once in the theme's face, the page asks for it; it is
          // measured in that face and not in the one that stands in, and from
          // where a step brings itself, which a reload can put back to the top.
          document.body.getBoundingClientRect();
          await document.fonts.ready;
          document.getElementById('the-reading').scrollIntoView({ block: 'start' });
          const [art, answers] = ['.r-stage .r-picture', '.r-picks'].map(s => document.querySelector(s).getBoundingClientRect());
          return { left: art.left - answers.left, wide: art.width - answers.width, below: Math.max(0, answers.bottom - innerHeight) };
        }, theme.id);
        expect(seen, `${reading.dilemmas[first].title}, ${theme.id}`).toEqual({ left: 0, wide: 0, below: 0 });
      }
    }
  } finally { await close(); }
});

// A sitting's questions and their pictures, one ahead and no more.
describe.each([['phone', { ...PHONE, width: 390, height: 844 }, 2], ['desktop', DESKTOP, 3]])('the Reading\'s pictures on a %s', (_, size, shape) => {
  const titles = reading.dilemmas.map(q => q.title), shown = Object.entries(pictures.questions);
  const drawn = [...shown.map(([t]) => titles.indexOf(t)), ...titles.keys()].filter((n, i, all) => all.indexOf(n) === i).slice(0, asked(reading)).sort((a, b) => a - b);
  const symbols = Object.fromEntries(reading.symbols.map((r, i) => [`s${i + 1}`, { index: 0, weights: r.options[0].weights }]));
  const storage = { 'pm-euphonia-reading': JSON.stringify({ answers: symbols, framed: true, page: 0, chosen: null, reached: `s${reading.symbols.length}`, drawn }) };

  test('each question brings its own, at its shape, the next one while this is answered, and no more', async () => {
    const { page, errors, close } = await open(`/euphonia/#reading-s${reading.symbols.length}`, size, { storage });
    try {
      // The pictures this page has fetched, in order.
      const fetched = () => page.evaluate(() => performance.getEntriesByType('resource').map(e => /\/(\w+)-[^/]*\.svg$/.exec(e.name)?.[1]).filter(Boolean));
      await page.waitForSelector('.r-symbol');
      const fileAt = n => pictures.questions[titles[drawn[n]]]?.file.replace('.svg', '');
      const due = [fileAt(0)];
      await expect.poll(fetched, { timeout: 10000 }).toEqual(due.filter(Boolean));
      for (let i = 0; i < drawn.length; i++) {
        // The question answered is gone before the next one's buttons count.
        const answer = await page.$('.r-symbol, .r-pick');
        await answer.evaluate(e => e.click());
        await page.waitForFunction((n, e) => location.hash === `#reading-d${n}` && !e.isConnected && document.querySelector('.r-pick'), {}, i + 1, answer);
        const want = pictures.questions[titles[drawn[i]]];
        if (want) await page.waitForSelector('.r-stage .r-picture svg');
        const got = await page.$$eval('.r-stage .r-picture', is => is.map(p => ({ alt: p.getAttribute('aria-label'), drawn: p.querySelectorAll('svg').length, wide: p.clientWidth / p.clientHeight, above: p.getBoundingClientRect().bottom <= document.querySelector('.r-stage h2').getBoundingClientRect().top })));
        expect(got).toEqual(want ? [{ alt: want.alt, drawn: 1, wide: expect.closeTo(shape, 1), above: true }] : []);
        due.push(fileAt(i + 1));
        await expect.poll(fetched, { timeout: 10000 }).toEqual(due.filter(Boolean));
        await page.waitForFunction(() => document.querySelector('.r-stage').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
        if (want) expect(await axe(page, '#the-reading')).toEqual([]);
      }
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the first screen has the crossroads, on a way back to it too', async () => {
    const { page, close } = await open(`/euphonia/#reading-s${reading.symbols.length}`, size, { storage });
    try {
      await page.waitForSelector('.r-symbol');
      await page.evaluate(() => { location.hash = 'reading'; });
      await page.waitForFunction(alt => { const p = document.querySelector('.r-stage .r-picture'); return p?.getAttribute('aria-label') === alt && p.checkVisibility() && p.querySelector('svg'); }, {}, pictures.opening.alt);
    } finally { await close(); }
  });

  test('a picture that never comes gives its place back', async () => {
    const { page, errors, close } = await open('/euphonia/#reading', size);
    try {
      await page.setRequestInterception(true);
      page.on('request', r => (r.url().endsWith('.svg') ? r.abort() : r.continue()));
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('.r-stage .r-go');
      await page.waitForFunction(() => !document.querySelector('.r-stage .r-picture').checkVisibility());
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the theme colours the picture on the screen, as it changes', async () => {
    const { page, close } = await open('/euphonia/#reading', size);
    try {
      await page.waitForSelector('.r-stage .r-picture svg');
      await page.waitForSelector('#theme-pick', { visible: false });
      for (const t of THEMES) {
        await page.evaluate(id => { const s = document.getElementById('theme-pick'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, t.id);
        const seen = await page.evaluate(() => {
          const css = (s, p) => getComputedStyle(document.querySelector(`.r-stage .r-picture ${s}`))[p], [light, line, far] = ['light', 'line', 'far'].map(k => css(`.pic-stop-${k}`, 'stopColor'));
          return { theme: document.documentElement.dataset.theme, ground: css('.pic-ground', 'fill'), line, far, light };
        });
        const rgb = h => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
        expect(seen).toEqual({ theme: t.id, ...Object.fromEntries(['ground', 'line', 'far', 'light'].map(k => [k, rgb(t.tokens[`pic-${k}`])])) });
      }
    } finally { await close(); }
  });

  test('a picture\'s place is kept before it comes, so the words don\'t move', async () => {
    const i = drawn.findIndex(n => pictures.questions[titles[n]]);
    const answers = { ...symbols, ...Object.fromEntries(drawn.slice(0, i).map((n, k) => [`d${k + 1}`, { index: 0, said: '', weights: {} }])) };
    const { page, close } = await open(`/euphonia/#reading-d${i + 1}`, size, { storage: { 'pm-euphonia-reading': JSON.stringify({ answers, framed: true, page: 0, chosen: null, reached: `d${i + 1}`, drawn }) } });
    try {
      const held = [];
      await page.setRequestInterception(true);
      page.on('request', r => (r.url().endsWith('.svg') ? held.push(r) : r.continue()));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.r-pick');
      await page.waitForFunction(() => document.querySelector('.r-stage').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
      await page.evaluate(() => document.fonts.ready);
      // In the stage, since the reload puts the page back at its own scroll.
      const where = () => page.$eval('.r-stage', s => [s.querySelector('h2').getBoundingClientRect().top - s.getBoundingClientRect().top, s.getBoundingClientRect().height]);
      const before = await where();
      expect(held.length).toBeGreaterThan(0);
      for (const r of held) await r.continue();
      await page.waitForSelector('.r-stage .r-picture svg');
      expect(await where()).toEqual(before);
    } finally { await close(); }
  });
});

// A phone shows the middle of a picture made for a wide screen, or whichever
// side the drawing asks to keep: never without the gold figure, which is you.
test('nobody is cropped out of their own picture on a phone', async () => {
  const { page, close } = await open('/euphonia/#reading', PHONE);
  try {
    await page.waitForSelector('.r-picture svg');
    const drawings = [pictures.opening, ...Object.values(pictures.questions)].map(({ file }) => [file, readFileSync(new URL(`../../src/euphonia/reading/${file}`, import.meta.url), 'utf8')]).filter(([, svg]) => svg.includes('pic-you'));
    expect(drawings).toHaveLength(10);
    const outside = await page.$eval('.r-picture', (frame, drawings) => drawings.filter(([, svg]) => {
      frame.innerHTML = svg;
      const f = frame.getBoundingClientRect(), y = frame.querySelector('.pic-you').getBoundingClientRect();
      return !y.width || y.left < f.left || y.right > f.right || y.top < f.top || y.bottom > f.bottom;
    }).map(([file]) => file), drawings);
    expect(outside).toEqual([]);
  } finally { await close(); }
});

// Improved Critical, which a Champion has from level 3.
test('a Champion\'s 19 is a Critical Hit if it lands, and the help says so to nobody else', async () => {
  const champions = reading.roster.filter(p => p.level3.subclass === 'Champion'), other = reading.roster.find(p => p.level3.class === 'Fighter' && !champions.includes(p)) ?? reading.roster.find(p => !champions.includes(p));
  expect(champions.length).toBeGreaterThan(0);
  const answers = { ...Object.fromEntries(reading.symbols.map((r, i) => [`s${i + 1}`, { index: 0, weights: r.options[0].weights }])), ...Object.fromEntries(Array.from({ length: asked(reading) }, (_, i) => [`d${i + 1}`, { index: 0, weights: {} }])), map: { index: 0, weights: {} } };
  const { page, close } = await open('/euphonia/', PHONE);
  try {
    for (const p of [...champions, other]) {
      await page.evaluate(s => { localStorage.setItem('pm-euphonia-reading', s); location.hash = 'reading-tonight'; }, JSON.stringify({ answers, framed: true, page: 0, chosen: p.id, reached: 'tonight', drawn: [...Array(asked(reading)).keys()] }));
      await page.reload();
      await page.waitForSelector('.r-sheet');
      const { attack } = tonight(character(book, p.build)), wide = champions.includes(p), twice = critical(attack.damage), lands = `${attack.damage} if it lands.`;
      expect(await attackOn(page, 19), p.name).toEqual([`${toHit(19, attack)} ${wide ? `Critical Hit if it lands: ${twice}.` : lands}`, `${reading.teach.attack}${wide ? ' A 19 is a Critical Hit too, if it hits.' : ''}`]);
      expect(await attackOn(page, 18), p.name).toEqual([`${toHit(18, attack)} ${lands}`]);
      expect(await attackOn(page, 20), p.name).toEqual([`${toHit(20, attack)} Critical Hit: ${twice}.`]);
    }
  } finally { await close(); }
});
