// The rooftop, A First Look's opening game: every screen is reached by the
// choices alone, in the book's own words; the die is rolled and the sum done
// for the reader; and a fight is fought to its end by the book's numbers.
import { describe, test, expect } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { plain } from '../../src/euphonia/euphonia.markdown.js';
import { THEMES, THEME_KEY } from '../../src/euphonia/euphonia.themes.js';
import { SCREENS, choicesOf, rooftopWords } from '../../scripts/rooftop.js';

const roof = data('rooftop').data, words = rooftopWords();
const HERE = '.roof-screen:not([hidden])';
const at = (page, screen) => page.waitForFunction(s => document.querySelector('.roof-screen:not([hidden])')?.dataset.at === s, {}, screen);
const choose = async (page, to) => { await page.click(`${HERE} a[href="#${to}"]`); await at(page, to); };
const text = (page, sel) => page.$eval(`${HERE} ${sel}`, e => e.textContent);
const STILL = { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] };
// What the next dice show: { d: sides, n: number }, in order, set in the page.
const load = (page, ...dice) => page.evaluate(list => { Math.random = () => { const [n, sides] = list.shift(); return (n - 0.5) / sides; }; }, dice);
const press = page => page.click(`${HERE} .roof-die`);

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the rooftop on a %s', (_, size) => {
  test('the choices reach every screen, and Back takes one back', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop', { ...size }, STILL);
    try {
      await at(page, 'rooftop');
      expect(await page.evaluate(() => scrollY)).toBe(0);
      // Each screen's choices, those behind a roll or a fight's end included.
      const offered = await page.$$eval('.roof-screen', screens => screens.map(s => [s.dataset.at, [s, ...[...s.querySelectorAll('template')].map(t => t.content)].flatMap(x => [...x.querySelectorAll('.roof-choice:not(.is-onward)')].map(a => a.hash.slice(1)))]));
      const to = Object.fromEntries(offered), seen = new Set(), queue = ['rooftop'];
      while (queue.length) { const s = queue.shift(); if (!seen.has(s)) { seen.add(s); queue.push(...to[s]); } }
      expect([...seen].sort()).toEqual(Object.keys(SCREENS).sort());
      for (const s of seen) expect([...new Set(to[s])].sort()).toEqual([...new Set(choicesOf(s, words))].sort());
      await choose(page, 'rooftop-gap');
      await choose(page, 'rooftop-3');
      expect(await page.evaluate(() => document.activeElement.id)).toBe('rooftop-3-title');
      await page.goBack();
      await at(page, 'rooftop-gap');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('each screen says what the book says, and nothing is out of place', async () => {
    const { page, close } = await open('/euphonia/#rooftop', size, STILL);
    try {
      await at(page, 'rooftop');
      const tidy = s => plain(s).replace(/\s+/g, ' ').trim();
      const book = tidy([roof.lead, ...roof.steps.map(s => s.text), roof.after.text].join(' '));
      // The story, less the page's own lines, sentence by sentence.
      const own = tidy(words.screens['rooftop-2-read'].line);
      const told = await page.$$eval('.roof-screen', screens => screens.flatMap(s => [...s.querySelectorAll(':scope > p:not([class])')].map(p => p.textContent)));
      expect(told.length).toBeGreaterThan(20);
      for (const p of told) expect(book).toContain(tidy(p).replace(own, '').trim());
      expect(told.join(' ')).not.toMatch(/\bpencil\b|\bgo (?:back )?to \d/i);
      for (const s of ['rooftop', 'rooftop-gap', 'rooftop-1', 'rooftop-3', 'rooftop-7-ask', 'rooftop-next']) {
        await page.evaluate(h => { location.hash = h; }, s);
        await at(page, s);
        expect(await axe(page, '#the-rooftop')).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      }
    } finally { await close(); }
  });

  test('a roll is made, summed and told, and the choice it leads to is on the screen', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop-gap', size, STILL);
    try {
      await at(page, 'rooftop-gap');
      await page.waitForSelector('.roof-you');
      for (const [n, says, next] of [[5, "You rolled 5. Add 5 and that's 10. You needed 10.", 'rooftop-2'], [4, "You rolled 4. Add 5 and that's 9. You needed 10.", 'rooftop-3-across']]) {
        await choose(page, 'rooftop-1');
        await load(page, [n, 20]);
        await press(page);
        expect(await text(page, '.roof-said')).toBe(says);
        expect(await text(page, '.roof-die')).toBe(String(n));
        expect(await page.$$eval(`${HERE} .roof-choice`, as => as.map(a => a.hash))).toEqual([`#${next}`]);
        // The picture's foot, the die and the choice share the screen, clear of the tabs' bar.
        const seen = await page.evaluate(sel => {
          const box = s => document.querySelector(s).getBoundingClientRect(), bar = box('.euphonia-tabs');
          return { above: box('.roof-you').top, figure: box('.roof-you').bottom, die: box(`${sel} .roof-die`).top, choice: box(`${sel} .roof-choice`).bottom, foot: bar.top > innerHeight / 2 ? bar.top : innerHeight };
        }, HERE);
        expect(seen.above).toBeGreaterThan(0);
        expect(seen.die).toBeGreaterThan(seen.figure);
        expect(seen.choice).toBeLessThanOrEqual(seen.foot);
        // A die that has been rolled doesn't roll again, and keeps the focus.
        await press(page);
        expect(await text(page, '.roof-said')).toBe(says);
        await page.goBack();
        await at(page, 'rooftop-gap');
      }
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a fight passes back and forth, with the Hit Points on the screen', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop-3', size, STILL);
    const hp = () => text(page, '.roof-hp');
    try {
      await at(page, 'rooftop-3');
      expect(await hp()).toBe('You: 10 Hit PointsHim: 11');
      // A tie goes to you: 3 and 3, 5 and 1.
      await load(page, [3, 20], [5, 20], [7, 20], [6, 6], [11, 20], [6, 6]);
      await press(page);
      expect(await text(page, '.roof-said')).toBe('You have 6 and he has 6. You go first.');
      expect(await text(page, '.roof-choice')).toBe("That's enough. Run for it");
      await press(page);
      expect([await text(page, '.roof-said'), await hp()]).toEqual(['7 and 5 is 12. You hit him, for 9.', 'You: 10 Hit PointsHim: 2']);
      expect(await page.$(`${HERE} .roof-choice`)).toBe(null);
      await press(page);
      expect([await text(page, '.roof-said'), await hp()]).toEqual(['11 and 3 is 14. He hits you, for 7.', 'You: 3 Hit PointsHim: 2']);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the two ends of a fight, and the surprise', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop-3-ambush', size, STILL);
    const hp = () => text(page, '.roof-hp');
    try {
      await at(page, 'rooftop-3-ambush');
      expect(await text(page, '.roof-said')).toBe("You've surprised him, so you go first.");
      await load(page, [20, 20], [6, 6], [1, 20], [1, 6], [20, 20], [6, 6]);
      await press(page); await press(page);
      expect(await text(page, '.roof-said')).toBe('1 and 3 is 4. You feel the wind of it.');
      await press(page);
      expect([await hp(), await text(page, '.roof-rule')]).toEqual(['You: 10 Hit PointsHim: 0', words.fight.youWon]);
      expect(await text(page, '.roof-after')).toBe('He sits down against the chimney with great care, and stays there.Go, before he arrives');
      expect(await page.$eval('.roof-picture', p => 'down' in p.dataset)).toBe(true);
      await choose(page, 'rooftop-4');
      expect(await page.$eval('.roof-picture', p => 'down' in p.dataset)).toBe(false);
      // Back is a fresh fight, not the end of the last.
      await page.goBack();
      await at(page, 'rooftop-3-ambush');
      expect(await hp()).toBe('You: 10 Hit PointsHim: 11');
      await load(page, [1, 20], [1, 6], [20, 20], [6, 6], [1, 20], [1, 6], [20, 20], [6, 6]);
      for (let i = 0; i < 4; i++) await press(page);
      expect([await hp(), await text(page, '.roof-rule')]).toEqual(['You: 0 Hit PointsHim: 11', words.fight.youLost]);
      await choose(page, 'rooftop-6');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a tab left and come back to is where it was, the fight and all', async () => {
    const { page, close } = await open('/euphonia/#rooftop-3-ambush', size, STILL);
    try {
      await at(page, 'rooftop-3-ambush');
      await load(page, [20, 20], [1, 6]);
      await press(page);
      const before = await text(page, '.roof-hp');
      expect(before).toBe('You: 10 Hit PointsHim: 7');
      await page.click('#tab-books');
      await page.click('#tab-rooftop');
      expect(await page.evaluate(() => location.hash)).toBe('#rooftop-3-ambush');
      expect(await text(page, '.roof-hp')).toBe(before);
    } finally { await close(); }
  });

  test('the die on the jump sends you across the moon, in full stride until you land', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop-1', size);
    try {
      await at(page, 'rooftop-1');
      await page.waitForSelector('.roof-you');
      // Every frame from the press until she stands: the scene, the poses that
      // show, and how far the runner is from the moon's middle, in its radii.
      const frames = await page.evaluate(sel => new Promise(done => {
        const seen = [], picture = document.querySelector('.roof-picture'), you = picture.querySelector('.roof-you'), disc = picture.querySelector('.roof-moon circle');
        const middle = e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width / 2]; };
        Math.random = () => 0.62;
        document.querySelector(`${sel} .roof-die`).click();
        const start = performance.now();
        const look = () => {
          const poses = [...you.querySelectorAll('.roof-pose > *')].filter(p => getComputedStyle(p).visibility === 'visible').map(p => [...p.classList].find(c => c.startsWith('as-')));
          const [x, y] = middle(you.querySelector(`.${poses[0]}`)), [mx, my, r] = middle(disc);
          seen.push({ t: performance.now() - start, scene: picture.dataset.scene, poses, off: Math.hypot(x - mx, y - my) / r, told: document.querySelector(`${sel} .roof-said`).textContent !== '' });
          if (seen.at(-1).t < 2600) requestAnimationFrame(look); else done(seen);
        };
        requestAnimationFrame(look);
      }), HERE);
      expect(frames.length).toBeGreaterThan(20);
      expect(frames.every(f => f.poses.length === 1)).toBe(true);
      // One leap, then standing: never a stride dropped in the air.
      expect(frames.map(f => f.poses[0]).filter((p, i, all) => p !== all[i - 1])).toEqual(['as-leap', 'as-stand']);
      expect([...new Set(frames.map(f => f.scene))]).toEqual(['leap', 'terrace']);
      // Before the moon's face, with the die settled and the roll already told.
      const across = frames.filter(f => f.off < 0.4);
      expect(across.at(-1).t - across[0].t).toBeGreaterThan(300);
      expect(across.some(f => f.told)).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('it hands over to the Reading, with a way past it for someone who has been before', async () => {
    const { page, errors, close } = await open('/euphonia/', size, STILL);
    const opened = () => page.evaluate(() => [location.hash, document.querySelector('[role=tab][aria-selected=true]').id]);
    try {
      await at(page, 'rooftop');
      await page.click(`${HERE} .roof-else a`);
      await page.waitForFunction(() => !document.getElementById('character-builder').hidden);
      expect(await opened()).toEqual(['#builder', 'tab-builder']);
      await page.evaluate(() => { location.hash = 'rooftop-7-ask'; });
      await at(page, 'rooftop-7-ask');
      expect(await page.$$eval(`${HERE} .roof-choice`, as => as.map(a => a.textContent))).toEqual(['Find out who you are', 'Be one of her friends']);
      await page.click(`${HERE} .is-onward`);
      await page.waitForFunction(() => !document.getElementById('the-reading').hidden);
      expect(await opened()).toEqual(['#reading', 'tab-reading']);
      await page.goBack();
      await at(page, 'rooftop-7-ask');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the die spins and the view follows, and nothing moves for a reader who asks', async () => {
    for (const still of [false, true]) {
      const { page, close } = await open('/euphonia/#rooftop-1', size, still ? STILL : {});
      try {
        await at(page, 'rooftop-1');
        await page.waitForSelector('.roof-you');
        // Every face the die shows from the press on.
        await page.evaluate(sel => { const face = document.querySelector(`${sel} .roof-die span`); window.faces = []; new MutationObserver(() => faces.push(face.textContent)).observe(face, { childList: true, characterData: true, subtree: true }); }, HERE);
        await press(page);
        await page.waitForSelector(`${HERE} .roof-choice`);
        expect(await page.evaluate(() => faces.length)).toBe(still ? 1 : 10);
        if (still) expect(['terrace', 'cross']).toContain(await page.$eval('.roof-picture', p => p.dataset.scene));
        await page.evaluate(() => { location.hash = 'rooftop-7'; });
        await at(page, 'rooftop-7');
        expect(await page.evaluate(() => document.querySelector('.roof-picture').getAnimations({ subtree: true }).length > 0)).toBe(!still);
      } finally { await close(); }
    }
  });
});

// The front door on a phone, in every theme's face: the first choice shows
// without scrolling, above the tabs' bar, and so does the runner.
// The moon's disc is 98 units round, 150 down a drawing 1200 wide.
test.each([[1512, 799], [1920, 1080], [2560, 1440], [2560, 1080], [1024, 768], [390, 844]])('the whole moon shows at %i by %i, with sky over it', async (width, height) => {
  const { page, close } = await open('/euphonia/#rooftop', { width, height }, STILL);
  try {
    await page.waitForSelector('.roof-picture svg');
    const seen = await page.evaluate(() => {
      const frame = document.querySelector('.roof-picture').getBoundingClientRect(), art = document.querySelector('.roof-picture svg').getBoundingClientRect(), unit = art.width / 1200;
      return { sky: (art.top + 52 * unit - frame.top) / unit, under: (frame.bottom - art.top - 248 * unit) / unit };
    });
    expect(seen.sky).toBeGreaterThan(19);
    expect(seen.under).toBeGreaterThan(0);
  } finally { await close(); }
});

// 676 is an iPhone's 844 less Firefox's own bars.
test.each(THEMES.flatMap(t => [[t.id, 844], [t.id, 676]]))('in %s, a phone %i tall opens on the runner, the words and "Run"', async (theme, height) => {
  const { page, close } = await open('/euphonia/', { ...PHONE, width: 390, height }, { storage: { [THEME_KEY]: theme } });
  try {
    await at(page, 'rooftop');
    await page.waitForSelector('.roof-you');
    await page.evaluate(() => document.fonts.ready);
    const seen = await page.evaluate(sel => {
      const box = s => document.querySelector(s).getBoundingClientRect(), picture = box('.roof-picture'), you = box('.roof-you .as-leap');
      return { runner: you.top > picture.top && you.bottom < picture.bottom && you.left > picture.left && you.right < picture.right, spare: box('.euphonia-tabs').top - box(`${sel} .roof-choice`).bottom, scrolled: scrollY };
    }, HERE);
    expect(seen).toMatchObject({ runner: true, scrolled: 0 });
    expect(seen.spare).toBeGreaterThan(0);
  } finally { await close(); }
});

// A quarter of a megabyte: nobody who came for the globe or a book pays for it.
test('the picture comes when the rooftop opens, once, and the game is all there without it', async () => {
  const { page, errors, close } = await open('/euphonia/#books', DESKTOP);
  try {
    const asked = [];
    page.on('request', q => { if (/rooftop.*\.svg/.test(q.url())) asked.push(q.url()); });
    await page.reload({ waitUntil: 'networkidle0' });
    expect(asked).toEqual([]);
    await page.click('#tab-rooftop');
    await page.waitForSelector('.roof-picture svg');
    await page.click('#tab-books');
    await page.click('#tab-rooftop');
    expect(asked.length).toBe(1);
    await page.setRequestInterception(true);
    page.on('request', q => (/rooftop.*\.svg/.test(q.url()) ? q.abort() : q.continue()));
    await page.reload({ waitUntil: 'load' });
    await at(page, 'rooftop');
    await choose(page, 'rooftop-gap');
    await choose(page, 'rooftop-1');
    await press(page);
    await page.waitForSelector(`${HERE} .roof-choice`);
    expect(await page.$eval('.roof-picture', p => [p.innerHTML, p.checkVisibility()])).toEqual(['', false]);
    expect(errors).toEqual([]);
  } finally { await close(); }
});

test('without scripts the game is on the page as the book prints it, every step with its address', async () => {
  const { page, close } = await open('/euphonia/', DESKTOP);
  try {
    await page.setJavaScriptEnabled(false);
    await page.reload({ waitUntil: 'load' });
    const steps = await page.$$eval('.roof-plain section', s => s.map(x => [x.id, x.checkVisibility(), x.querySelector('h2').textContent]));
    expect(steps).toEqual([['rooftop', true, roof.title], ...roof.steps.map(s => [`rooftop-${s.n}`, true, `${s.n}. ${s.title}`]), ['rooftop-next', true, roof.after.title]]);
    const links = await page.$$eval('.roof-plain a[href^="#"]', as => as.map(a => a.hash.slice(1)));
    expect(links.length).toBeGreaterThan(10);
    for (const to of links) expect(steps.map(s => s[0])).toContain(to);
    expect(await page.$eval('.euphonia-tabs', t => t.checkVisibility())).toBe(false);
  } finally { await close(); }
});
