// The rooftop, A First Look's opening game: every screen is reached by the
// choices alone, in the book's own words; the die is rolled and the sum done
// for the reader; and a fight is fought to its end by the book's numbers.
import { describe, test, expect } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';
import { fill, plain } from '../../src/euphonia/euphonia.markdown.js';
import { THEMES, THEME_KEY } from '../../src/euphonia/euphonia.themes.js';
import { SCREENS, choicesOf, isFight, rooftopWords } from '../../scripts/rooftop.js';

const roof = data('rooftop').data, words = rooftopWords();
const HERE = '.roof-screen:not([hidden])';
const at = (page, screen) => page.waitForFunction(s => document.querySelector('.roof-screen:not([hidden])')?.dataset.at === s, {}, screen);
const choose = async (page, to) => { await page.click(`${HERE} a[href="#${to}"]`); await at(page, to); };
const text = (page, sel) => page.$eval(`${HERE} ${sel}`, e => e.textContent);
const STILL = { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] };
// What the next dice show: { d: sides, n: number }, in order, set in the page.
const load = (page, ...dice) => page.evaluate(list => { Math.random = () => { const [n, sides] = list.shift(); return (n - 0.5) / sides; }; }, dice);
const press = page => page.click(`${HERE} .roof-die`);

// Where his roof ends and hers, the terrace, begins, in the drawing's units.
const ROOFS = [421, 722];
// Every way the choices lead from the first screen round to it again: each step
// the screen it goes to, and what its die or fight has to come to first.
function everyPath(here = 'rooftop') {
  const own = isFight(here) ? words.fight : words.screens[here];
  return ['choices', 'made', 'missed', 'run', 'won', 'lost'].flatMap(end => Object.keys(own[end] ?? {}).flatMap(next =>
    (next === 'rooftop' ? [[]] : everyPath(next)).map(rest => [{ end, next }, ...rest])));
}
// Run in the page: takes every path, then Back along it, and says which moves
// had him over the canal in a scene that isn't the elf's, and how many times he
// was seen to jump it. The page's pauses are cut short; his moves are not, but
// stepped through a frame at a time as each scene is set, with nothing
// drawn: the deploy's machine draws in software, too slowly to wait on.
async function walk({ paths, roofs: [ends, begins], here }) {
  const picture = document.querySelector('.roof-picture'), him = picture.querySelector('.roof-him'), $ = sel => document.querySelector(`${here} ${sel}`);
  const later = setTimeout;
  window.setTimeout = f => later(f, 0);
  const overCanal = () => { const x = new DOMMatrix(getComputedStyle(him).transform).e; return x > ends && x < begins; };
  const over = [];
  let walked = 0, jumps = 0, last = picture.dataset.scene;
  const look = () => {
    const { scene } = picture.dataset, [move] = him.getAnimations(), seen = [];
    if (move) {
      const { endTime } = move.effect.getComputedTiming();
      for (let t = 0; t < endTime; t += 1000 / 60) { move.currentTime = t; seen.push(overCanal()); }
      move.finish();
    }
    if (scene === 'elf') jumps += seen.includes(true); else if (overCanal() || seen.includes(true)) over.push(`${last} to ${scene}`);
    last = scene;
  };
  look();
  new MutationObserver(look).observe(picture, { attributeFilter: ['data-scene'] });
  const until = async ready => {
    for (let n = 0; !ready(); n++) {
      if (n > 2000) throw new Error(`${location.hash}: nothing came of it`);
      await new Promise(done => later(done, 0));
    }
  };
  const arrive = at => until(() => document.querySelector(here).dataset.at === at);
  for (const path of paths) {
    for (const { end, next } of path) {
      const choice = () => $(`a[href="#${next}"]`), ready = () => $('.roof-die').getAttribute('aria-disabled') === 'false';
      const come = () => choice() && (end !== 'won' || 'down' in picture.dataset);
      // Every die a 20, but a miss, and her blows in a fight she loses: 1s.
      while (!come()) {
        await until(ready);
        const hers = $('.roof-rule').textContent.startsWith('Your turn');
        Math.random = () => (end === 'missed' || (end === 'lost' && hers) ? 0.01 : 0.99);
        $('.roof-die').click();
        await until(() => come() || ready());
      }
      choice().click();
      await arrive(next);
    }
    for (const at of [...path.slice(0, -1).map(s => s.next).reverse(), 'rooftop']) { history.back(); await arrive(at); }
    walked++;
  }
  return { walked, jumps, over: [...new Set(over)] };
}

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
      for (const [n, says, next] of [[5, 'You made it. You rolled 5, and 5 makes 10. You needed 10.', 'rooftop-2'], [4, 'Not enough. You rolled 4, and 5 makes 9. You needed 10.', 'rooftop-3-across']]) {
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

  // What the die shows at its ends is told first, on a line of its own; a check
  // still comes to what its total does.
  test('a 1 and a 20 are noticed, on the Jump and on the Tiles', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop-1', size, STILL);
    const { checkBest, checkWorst, checkMade, checkMissed } = words.rolled;
    try {
      for (const [screen, need, made, missed] of [['rooftop-1', 10, 'rooftop-2', 'rooftop-3-across'], ['rooftop-4', 15, 'rooftop-7', 'rooftop-6']]) {
        for (const [n, end, came, next] of [[20, checkBest, checkMade, made], [1, checkWorst, checkMissed, missed]]) {
          await page.evaluate(() => { location.hash = 'rooftop-gap'; });
          await at(page, 'rooftop-gap');
          await page.evaluate(h => { location.hash = h; }, screen);
          await at(page, screen);
          await load(page, [n, 20]);
          await press(page);
          expect(await page.$eval(`${HERE} .roof-said`, e => e.innerText.split('\n'))).toEqual([plain(fill(end, { n })), plain(fill(came, { n, add: 5, total: n + 5, need }))]);
          expect(await page.$eval(`${HERE} .roof-die`, d => d.dataset.end)).toBe(n === 20 ? 'Best' : 'Worst');
          expect(await page.$$eval(`${HERE} .roof-choice`, as => as.map(a => a.hash))).toEqual([`#${next}`]);
        }
      }
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // 14 would do for him and 12 for you: a 20 rolls the harm die twice, for
  // either, and the next roll's die has forgotten it.
  test('a 1 and a 20 are noticed in the fight, whoever rolls', async () => {
    const { page, errors, close } = await open('/euphonia/#rooftop-3-ambush', size, STILL);
    const told = () => page.$eval(`${HERE} .roof-said`, e => e.innerText.split('\n')), hp = () => text(page, '.roof-hp');
    const { youBest, youWorst, heBest, heWorst } = words.fight, first = (line, n) => plain(fill(line, { n }));
    try {
      await at(page, 'rooftop-3-ambush');
      await load(page, [20, 20], [1, 6], [2, 6], [20, 20], [3, 6], [4, 6], [1, 20], [6, 6], [1, 20], [6, 6], [13, 20], [1, 6]);
      await press(page);
      expect([await told(), await hp()]).toEqual([[first(youBest, 20), '20 and 5 is 25. You hit him, for 6.'], 'You: 10 Hit PointsHim: 5']);
      await press(page);
      expect([await told(), await hp()]).toEqual([[first(heBest, 20), '20 and 3 is 23. He hits you, for 8.'], 'You: 2 Hit PointsHim: 5']);
      await press(page);
      expect([await told(), await hp()]).toEqual([[first(youWorst, 1)], 'You: 2 Hit PointsHim: 5']);
      await press(page);
      expect([await told(), await hp()]).toEqual([[first(heWorst, 1)], 'You: 2 Hit PointsHim: 5']);
      expect(await page.$eval(`${HERE} .roof-die`, d => d.dataset.end)).toBe('Worst');
      await press(page);
      expect([await told(), await hp()]).toEqual([['13 and 5 is 18. You hit him, for 4.'], 'You: 2 Hit PointsHim: 1']);
      expect(await page.$eval(`${HERE} .roof-die`, d => 'end' in d.dataset)).toBe(false);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // Neither end means anything there, so nothing is said of it or shown.
  test('who goes first takes no notice of a 1 or a 20', async () => {
    const { page, close } = await open('/euphonia/#rooftop-3', size, STILL);
    try {
      await at(page, 'rooftop-3');
      await load(page, [20, 20], [1, 20]);
      await press(page);
      expect(await text(page, '.roof-said')).toBe('You have 23 and he has 2. You go first.');
      expect(await page.$eval(`${HERE} .roof-die`, d => 'end' in d.dataset)).toBe(false);
    } finally { await close(); }
  });

  // She hangs by her hands, whole and in the picture, and he is on his own roof
  // until the reader has her climb; then he is across, without being seen to go.
  test.each([['moving', {}], ['still', STILL]])('a jump that falls short leaves you hanging from the terrace, %s', async (_, media) => {
    const { page, errors, close } = await open('/euphonia/#rooftop-1', size, media);
    const scene = () => page.$eval('.roof-picture', p => p.dataset.scene);
    const seen = () => page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect(), frame = box('.roof-picture'), you = box('.roof-you .as-hang'), him = box('.roof-him .as-stand'), wide = box('.roof-picture svg').width / 1200, left = box('.roof-picture svg').left, top = box('.roof-picture svg').top;
      const pose = [...document.querySelectorAll('.roof-you .roof-pose > *')].filter(p => getComputedStyle(p).visibility === 'visible').map(p => p.getAttribute('class').split(' ').at(-1));
      return { pose, whole: you.top > frame.top && you.bottom < frame.bottom && you.left > frame.left && you.right < frame.right, hands: (you.top - top) / wide, him: (him.left + him.width / 2 - left) / wide };
    });
    try {
      await at(page, 'rooftop-1');
      await page.waitForSelector('.roof-you');
      await load(page, ...Array(12).fill([4, 20]));
      await press(page);
      await page.waitForFunction(() => document.querySelector('.roof-picture').dataset.scene === 'hang');
      await page.waitForFunction(() => !document.querySelector('.roof-picture').getAnimations({ subtree: true }).length);
      const hangs = await seen();
      expect(hangs).toMatchObject({ pose: ['as-hang'], whole: true });
      // The terrace's floor is from 259 to 266, and his roof ends at 421.
      expect(hangs.hands).toBeGreaterThan(254);
      expect(hangs.hands).toBeLessThan(266);
      expect(hangs.him).toBeLessThan(421);
      expect(await scene()).toBe('hang');
      // The words wait for the picture: the climb is told when she has climbed.
      expect(await text(page, '.roof-after p')).toBe('You land on the edge of the terrace and hang from it.');
      await page.click(`${HERE} .roof-choice`);
      await at(page, 'rooftop-3-across');
      const up = await seen();
      expect([await scene(), up.pose]).toEqual(['cross', ['as-guard']]);
      expect(up.him).toBeGreaterThan(800);
      expect(await page.$eval(HERE, s => s.querySelector(':scope > p').textContent)).toBe("You climb up, but he's already across.");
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
      await load(page, [19, 20], [6, 6], [2, 20], [1, 6], [19, 20], [6, 6]);
      await press(page); await press(page);
      expect(await text(page, '.roof-said')).toBe('2 and 3 is 5. You feel the wind of it.');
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
      await load(page, [2, 20], [1, 6], [19, 20], [6, 6], [2, 20], [1, 6], [19, 20], [6, 6]);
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
      await load(page, [19, 20], [1, 6]);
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
      // Every frame from the press until she stands, the scene and the poses
      // that show; and at the moment she turns to land, how long since the roll
      // was told and how far she is from the moon's middle, in its radii. That
      // is asked at the moment itself: a slow machine draws few frames of it.
      const { frames, turn } = await page.evaluate(sel => new Promise(done => {
        const seen = [], picture = document.querySelector('.roof-picture'), you = picture.querySelector('.roof-you'), disc = picture.querySelector('.roof-moon circle');
        const middle = e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width / 2]; };
        Math.random = () => 0.62;
        document.querySelector(`${sel} .roof-die`).click();
        let told = null, turn = null;
        new MutationObserver(() => { told ??= performance.now(); }).observe(document.querySelector(`${sel} .roof-said`), { childList: true });
        new MutationObserver(() => {
          const [x, y] = middle(you.querySelector('.as-leap')), [mx, my, r] = middle(disc);
          if (picture.dataset.scene !== 'leap') turn ??= { hung: performance.now() - told, off: Math.hypot(x - mx, y - my) / r };
        }).observe(picture, { attributeFilter: ['data-scene'] });
        const look = () => {
          const poses = [...you.querySelectorAll('.roof-pose > *')].filter(p => getComputedStyle(p).visibility === 'visible').map(p => [...p.classList].find(c => c.startsWith('as-')));
          seen.push({ scene: picture.dataset.scene, poses });
          if (turn && !you.getAnimations({ subtree: true }).length) done({ frames: seen, turn }); else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }), HERE);
      expect(frames.every(f => f.poses.length === 1)).toBe(true);
      // One leap, then standing: never a stride dropped in the air.
      expect(frames.map(f => f.poses[0]).filter((p, i, all) => p !== all[i - 1])).toEqual(['as-leap', 'as-stand']);
      expect([...new Set(frames.map(f => f.scene))]).toEqual(['leap', 'terrace']);
      // Before the moon's face, with the roll already told and time to read it.
      expect(turn.off).toBeLessThan(0.4);
      expect(turn.hung).toBeGreaterThan(300);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // He is only ever over the canal as he jumps it, with the elf looking on.
  test.each([['moving', {}], ['still', STILL]])('the man in the beak is over the canal in the elf\'s scene and no other, by every path and Back, %s', async (_, media) => {
    const paths = everyPath(), { page, errors, close } = await open('/euphonia/#rooftop', size, media);
    try {
      await at(page, 'rooftop');
      await page.waitForSelector('.roof-him');
      const taken = new Set(paths.flat().map(s => s.next));
      expect([...taken].sort()).toEqual(Object.keys(SCREENS).sort());
      const seen = await page.evaluate(walk, { paths, roofs: ROOFS, here: HERE });
      expect(seen).toMatchObject({ walked: paths.length, over: [] });
      if (media !== STILL) expect(seen.jumps).toBeGreaterThanOrEqual(paths.length);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('it hands over to the Reading, with the other ways in under its first choice', async () => {
    const { page, errors, close } = await open('/euphonia/', size, STILL);
    const opened = () => page.evaluate(() => [location.hash, document.querySelector('[role=tab][aria-selected=true]').id]);
    try {
      await at(page, 'rooftop');
      expect(await page.$$eval(`${HERE} .ways-in a`, as => as.map(a => [a.textContent, a.hash]))).toEqual([['Play tonight', '#tonight'], ['Make a character', '#builder'], ['Explore the world', '#globe']]);
      // What all this is, over the title and on no later screen, and not a heading.
      expect(await page.$$eval('.roof-kind', ks => ks.map(k => [k.closest('.roof-screen').dataset.at, k.tagName, k.nextElementSibling.tagName, k.textContent]))).toEqual([['rooftop', 'P', 'H2', words.screens.rooftop.kind]]);
      await page.click(`${HERE} .ways-in a[href="#builder"]`);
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
        if (still) expect(['terrace', 'hang']).toContain(await page.$eval('.roof-picture', p => p.dataset.scene));
        await page.evaluate(() => { location.hash = 'rooftop-7'; });
        await at(page, 'rooftop-7');
        expect(await page.evaluate(() => document.querySelector('.roof-picture').getAnimations({ subtree: true }).length > 0)).toBe(!still);
      } finally { await close(); }
    }
  });
});

// The moon's disc is 98 units round, 150 down a drawing 1200 wide.
test.each([[1512, 739], [1512, 799], [1920, 1080], [2560, 1440], [2560, 1080], [1024, 768], [390, 844]])('the whole moon shows at %i by %i, with sky over it', async (width, height) => {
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

// The front door in every theme's face: the first choice shows whole without
// scrolling, above a phone's tabs, and so does the runner. 402 by 684 and 390
// by 664 are iPhones less Safari's own bars, 676 less Firefox's, and 1512 by
// 739 a laptop's window.
const FIRST = [[390, 844], [390, 676], [390, 664], [402, 684], [1512, 739]];
test.each(THEMES.flatMap(t => FIRST.map(size => [t.id, ...size])))('in %s, a window %i by %i opens on the runner, the words and "Run"', async (theme, width, height) => {
  const { page, close } = await open('/euphonia/', width > 700 ? { width, height } : { ...PHONE, width, height }, { storage: { [THEME_KEY]: theme } });
  try {
    await at(page, 'rooftop');
    await page.waitForSelector('.roof-you');
    await page.evaluate(() => document.fonts.ready);
    const seen = await page.evaluate(sel => {
      const box = s => document.querySelector(s).getBoundingClientRect(), picture = box('.roof-picture'), you = box('.roof-you .as-leap'), bar = box('.euphonia-tabs');
      return { runner: you.top > picture.top && you.bottom < picture.bottom && you.left > picture.left && you.right < picture.right, spare: (bar.top > innerHeight / 2 ? bar.top : innerHeight) - box(`${sel} .roof-choice`).bottom, scrolled: scrollY };
    }, HERE);
    expect(seen).toMatchObject({ runner: true, scrolled: 0 });
    expect(seen.spare).toBeGreaterThan(0);
  } finally { await close(); }
});

// Each theme's face runs to its own length, and the page opens in any of them.
test.each(THEMES.map(t => t.id))('in %s, a phone shows the runner whole with the choice her Jump leads to', async theme => {
  const { page, close } = await open('/euphonia/#rooftop-gap', PHONE, { ...STILL, storage: { [THEME_KEY]: theme } });
  try {
    await at(page, 'rooftop-gap');
    await page.waitForSelector('.roof-you');
    await page.evaluate(() => document.fonts.ready);
    for (const n of [5, 4]) {
      await choose(page, 'rooftop-1');
      await load(page, [n, 20]);
      await press(page);
      const seen = await page.evaluate(sel => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        return { runner: box('.roof-you').top, spare: box('.euphonia-tabs').top - box(`${sel} .roof-choice`).bottom };
      }, HERE);
      expect(seen.runner).toBeGreaterThan(0);
      expect(seen.spare).toBeGreaterThanOrEqual(0);
      await page.goBack();
      await at(page, 'rooftop-gap');
    }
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
