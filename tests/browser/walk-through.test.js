// What a visitor on a phone meets on the way in: the Welcome's two doors, the
// globe and the panel over it, the Reading's answers, the menu, and a
// finished character in the builder.
import { describe, test, expect, afterEach } from 'vitest';
import { open, axe, still, PHONE, DESKTOP } from './page.js';
import { data } from './rules.js';

let close;
afterEach(() => close?.());
const visit = async (path, size = PHONE, options) => {
  const p = await open(path, size, options);
  close = p.close;
  return p;
};
const PANEL = '.map-panel.open';
const door = (page, name) => page.waitForSelector(`.reading .ways-in a[href="#${name}"]`).then(() => page.click(`.reading .ways-in a[href="#${name}"]`));
// Where the globe's names stand, which move as it turns; nothing until its first
// drawing has placed them, which on a slow machine is well after they're made.
const moved = async (page, from) => (await page.waitForFunction(from => {
  const now = [...document.querySelectorAll('.map-region')].map(b => b.style.transform).join('');
  return now !== from && now;
}, {}, from)).jsonValue();
const names = page => moved(page, '');
// Turning is the names moving again and again, however long a frame takes (a
// slow machine can be seconds over one); a late font moves them once.
const turning = async page => {
  let at = await names(page);
  for (let moves = 0; moves < 3; moves++) at = await moved(page, at);
};
const unturning = async page => {
  const before = await names(page);
  // Long enough to see it, and frames enough to have drawn it.
  await page.evaluate(async () => {
    const from = performance.now();
    for (let frames = 0; frames < 5 || performance.now() - from < 700; frames++) await new Promise(requestAnimationFrame);
  });
  expect(await names(page)).toBe(before);
};

test('"Play tonight" offers three ways to play, and the whole list after them', async () => {
  const { page, errors } = await visit('/euphonia/#reading');
  await door(page, 'tonight');
  await page.waitForSelector(PANEL);
  await still(page, PANEL);
  expect(await page.$$eval('.tonight-ways a', as => as.map(a => a.textContent))).toEqual(['By yourself, ten minutes.', 'With friends, two evenings.', 'One night, five characters ready.']);
  expect(await axe(page, PANEL)).toEqual([]);
  await page.click('.map-panel-tonight a[href="#games"]');
  await page.waitForSelector('[data-page=games]:not([hidden])');
  await page.goBack();
  await page.waitForSelector('[data-page=tonight]:not([hidden])');
  await page.click('.tonight-ways a[href="#module-venice"]');
  await page.waitForSelector('[data-page=module-venice]:not([hidden])');
  await page.goBack();
  await page.waitForSelector('[data-page=tonight]:not([hidden])');
  await page.click('.tonight-ways a[href="#rooftop"]');
  await page.waitForSelector('#tab-rooftop[aria-selected=true]');
  expect(errors).toEqual([]);
});

describe('"Explore the world"', () => {
  test('opens the globe with nothing over it, turning until a hand takes hold', async () => {
    const { page, errors } = await visit('/euphonia/#reading');
    await door(page, 'globe');
    await page.waitForSelector('.map-region');
    expect(await page.$(PANEL)).toBeNull();
    await turning(page);
    const { x, y } = await (await page.$('.map-globe')).boundingBox();
    await page.touchscreen.tap(x + 20, y + 20);
    await unturning(page);
    expect(errors).toEqual([]);
  });

  test('turns it as well for a reader who gets there before its files do', async () => {
    const { page, errors } = await visit('/euphonia/#reading');
    await page.setCacheEnabled(false);
    await page.setRequestInterception(true);
    // Its files wait until the link has been followed.
    const held = [];
    let followed = false;
    page.on('request', q => (!followed && /euphonia\.(?:world|borders)-.*\.json$/.test(q.url()) ? held.push(q) : q.continue()));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await door(page, 'globe');
    await page.waitForFunction(() => location.hash === '#globe');
    expect(await page.$('.map-region')).toBeNull();
    followed = true;
    for (const q of held) q.continue();
    await page.waitForSelector('.map-region');
    await turning(page);
    expect(errors).toEqual([]);
  });

  test('leaves it still when the page opens on it', async () => {
    const { page } = await visit('/euphonia/#globe');
    await page.waitForSelector('.map-region');
    await unturning(page);
  });

  test('leaves it still for a reader who asked for less motion', async () => {
    const { page } = await visit('/euphonia/#globe', PHONE, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.waitForSelector('.map-region');
    await unturning(page);
  });
});

test.each(['europe', 'welcome'])('on a phone the %s page fills the screen under a strip of globe, the one thing to scroll', async page_ => {
  const { page } = await visit(`/euphonia/#${page_}`);
  await page.waitForSelector(PANEL);
  await still(page, PANEL);
  const at = await page.evaluate(() => {
    const box = s => document.querySelector(s).getBoundingClientRect(), panel = box('.map-panel'), tabs = box('.euphonia-tabs'), stage = box('.map-stage');
    return { foot: panel.bottom - tabs.top, strip: panel.top - stage.top, height: panel.height, screen: innerHeight, middle: panel.top + panel.height / 2, foots: document.querySelector('.euphonia-foot .colophon').checkVisibility() };
  });
  expect(Math.abs(at.foot)).toBeLessThan(1);
  expect(at.strip).toBeGreaterThan(80);
  expect(at.strip).toBeLessThan(120);
  expect(at.height).toBeGreaterThan(at.screen * 0.6);
  // A finger drawn up the text moves the text, and the page under it not at
  // all, even past the text's end.
  const swipe = async () => {
    await page.touchscreen.touchStart(180, at.middle + 150);
    for (let y = 100; y >= -200; y -= 50) await page.touchscreen.touchMove(180, at.middle + y);
    await page.touchscreen.touchEnd();
  };
  await swipe();
  await page.waitForFunction(() => document.querySelector('.map-panel').scrollTop > 100);
  await page.$eval('.map-panel', p => { p.scrollTop = p.scrollHeight; });
  await swipe();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  if (page_ === 'welcome') expect(at.foots).toBe(false);
});

test('a first visit on a phone says what to do with the globe, until it is done', async () => {
  const { page } = await visit('/euphonia/#globe');
  const hint = await page.waitForSelector('.map-hint');
  expect(await hint.evaluate(p => p.textContent)).toBe('Drag to turn. Tap a name.');
  await page.waitForFunction(() => [...document.querySelectorAll('.map-region')].some(b => b.checkVisibility({ visibilityProperty: true })));
  await page.evaluate(() => [...document.querySelectorAll('.map-region')].find(b => b.checkVisibility({ visibilityProperty: true })).click());
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.map-hint')).opacity === '0');
  await page.reload();
  await page.waitForSelector('.map-region');
  expect(await page.$('.map-hint')).toBeNull();
});

test('a mouse is not told to tap', async () => {
  const { page } = await visit('/euphonia/#globe', DESKTOP);
  await page.waitForSelector('.map-region');
  expect(await page.$('.map-hint')).toBeNull();
});

test('no answer in the Reading takes a hover colour where nothing can hover', async () => {
  // A phone keeps the last tap's :hover, so the next question's answer in the
  // same place looks chosen. Headless Chrome lets it go, so this reads the
  // rules: which hover colours are in force on this screen.
  const hovers = page => page.evaluate(() => {
    const inForce = rules => [...rules].flatMap(r => (r instanceof CSSMediaRule ? (matchMedia(r.conditionText).matches ? inForce(r.cssRules) : []) : r.selectorText ? [r.selectorText] : []));
    return [...document.styleSheets].flatMap(s => inForce(s.cssRules)).filter(s => /\.r-(symbol|pick|regions|map)/.test(s) && s.includes(':hover'));
  });
  const phone = await visit('/euphonia/#reading');
  expect(await hovers(phone.page)).toEqual([]);
  await close();
  const desktop = await visit('/euphonia/#reading', DESKTOP);
  expect(await hovers(desktop.page)).not.toEqual([]);
});

test('From the Workshop is in the phone\'s menu, and only the foot\'s on a desktop', async () => {
  const shown = page => page.$eval('.euphonia-aside .from-workshop', a => [getComputedStyle(a).display !== 'none', a.getAttribute('href')]);
  const phone = await visit('/euphonia/');
  expect(await shown(phone.page)).toEqual([true, '/euphonia/workshop/']);
  await close();
  const desktop = await visit('/euphonia/', DESKTOP);
  expect((await shown(desktop.page))[0]).toBe(false);
});

describe('a finished character in the builder', () => {
  const someone = data('reading').data.roster.find(p => p.build);
  const chapters = page => page.$$eval('.b-section', ss => ss.filter(s => !s.hidden).map(s => ({ title: s.querySelector('legend').textContent, height: s.offsetHeight, open: s.querySelector('.b-fold').getAttribute('aria-expanded') === 'true', line: s.querySelector('.b-fold-line').textContent })));

  test('on a phone comes folded, a line to a chapter, and a tap opens one', async () => {
    const { page, errors } = await visit(`/euphonia/?person=${someone.id}#builder`);
    await page.waitForSelector('.b-section[data-folded]');
    const all = await chapters(page);
    expect(all.length).toBeGreaterThan(10);
    for (const c of all) { expect(c.height, c.title).toBeLessThan(60); expect(c.height, c.title).toBeGreaterThanOrEqual(44); expect(c.line, c.title).not.toBe(''); }
    expect(all.find(c => c.title === 'Class').line).toContain(someone.build.classes[0].class);
    expect(await axe(page, '.builder-form')).toEqual([]);
    await page.click('.b-section:has(select[name=background]) .b-fold');
    expect((await chapters(page)).filter(c => c.open).map(c => c.title)).toEqual(['Background']);
    expect(await page.$eval('select[name=background]', s => s.checkVisibility())).toBe(true);
    expect(await axe(page, '.builder-form')).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a chapter a change leaves unfinished opens by itself', async () => {
    const { page } = await visit(`/euphonia/?person=${someone.id}#builder`);
    await page.waitForSelector('.b-section[data-folded]');
    await page.evaluate(() => { const s = document.querySelector('select[name=background]'); s.value = [...s.options].find(o => o.value && !o.selected).value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    const unfinished = await page.$$eval('.b-section', ss => ss.filter(s => !s.hidden && s.querySelector('.b-problem:not([hidden])')).map(s => s.hasAttribute('data-folded')));
    expect(unfinished.length).toBeGreaterThan(0);
    expect(unfinished).not.toContain(true);
  });

  test('on a desktop shows every chapter whole', async () => {
    const { page } = await visit(`/euphonia/?person=${someone.id}#builder`, DESKTOP);
    await page.waitForSelector('.builder-form select');
    expect(await page.$$eval('.b-section', ss => ss.filter(s => !s.hidden && [...s.children].every(c => c.localName === 'legend' || !c.checkVisibility())).length)).toBe(0);
  });
});
