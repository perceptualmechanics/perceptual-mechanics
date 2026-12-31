// The numbers that roll, on the builder's sheet and on a ready-made
// character's opened over the page: what a press says, the damage it then
// offers, the line for Roll20, the keyboard's way through, and the strip that
// keeps it all in view. What a roll comes to is roll.test.js's in tests/unit;
// here the die is fixed and the page is held to the same words.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data, link, rules } from './rules.js';
import { projectFiles } from '../../scripts/project-files.mjs';
import { damageOf, d20, forRoll20, signed, toHit } from '../../src/euphonia/euphonia.roll.js';

const roster = data('reading').data.roster;
const champion = roster.find(p => p.build.classes[0].subclass === 'Champion').build;
const warlock = roster.find(p => p.build.classes[0].class === 'Warlock').build;
const saver = roster.map(p => p.build).find(b => rules(b).attacks.some(a => a.save && damageOf(a.damage).dice));
const deep = { ...warlock, classes: [{ ...warlock.classes[0], level: 5 }] };

// The next dice, as the faces they show: the page's chance, fixed.
const fix = (page, ...dice) => page.evaluate(dice => {
  window.chance ??= Math.random;
  Math.random = () => { const [face, sides] = dice.shift() ?? [1, 20]; return (face - 0.5) / sides; };
}, dice);
const free = page => page.evaluate(() => { Math.random = window.chance; });
const press = (page, name) => page.evaluate(name => [...document.querySelectorAll('.roll')].find(b => b.getAttribute('aria-label') === name).click(), name);
const said = page => page.$$eval('.roll-result p', ps => ps.map(p => p.textContent));
const offered = page => page.$$eval('.roll-offers button', bs => bs.map(b => b.textContent));
const choose = (page, words) => page.evaluate(words => [...document.querySelectorAll('.roll-strip button')].find(b => b.textContent === words).click(), words);
// What Copy for Roll20 puts on the clipboard.
const copied = page => page.evaluate(async () => {
  let line = null;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { line = t; } } });
  [...document.querySelectorAll('.roll-strip button')].find(b => b.textContent === 'Copy for Roll20').click();
  await Promise.resolve();
  return line;
});
const plain = text => text.replaceAll('**', '');

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the builder\'s sheet on a %s', (_, size) => {
  const r = rules(champion), sword = r.attacks.find(a => a.criticalFrom === 19 && damageOf(a.damage)?.dice);
  const name = a => `Roll ${a.name}, ${a.save ? `DC ${a.save.dc} ${a.save.ability} save` : `${signed(a.bonus)} to hit`}`;
  let page, errors, close;
  const show = async build => {
    ({ page, errors, close } = await open(link(build), size));
    await page.waitForSelector('.sheet:not([hidden]) .roll');
  };
  beforeAll(() => show(champion));
  afterAll(() => close());

  test('every modifier, save and skill, Initiative and each attack is a button', async () => {
    const names = await page.$$eval('.sheet .roll', bs => bs.map(b => b.getAttribute('aria-label')));
    expect(names).toHaveLength(6 + 6 + r.skills.length + 1 + r.attacks.length);
    expect(new Set(names).size).toBe(names.length);
    for (const a of r.attacks) expect(names).toContain(name(a));
    for (const s of r.skills) expect(names).toContain(`Roll ${s.name}, ${signed(s.bonus)}`);
  });

  test('a skill says what came up, and copies a line Roll20 reads', async () => {
    const s = r.skills[0];
    await fix(page, [13, 20]);
    await press(page, `Roll ${s.name}, ${signed(s.bonus)}`);
    expect(await said(page)).toEqual([`${s.name} ${13 + s.bonus} 13 on the die, ${signed(s.bonus)}.`]);
    expect(await offered(page)).toEqual([]);
    expect(await copied(page)).toBe(forRoll20(s.name, [d20(s.bonus)]));
  });

  test('Advantage lasts one roll, and shows both dice', async () => {
    const skill = r.skills[0], b = signed(skill.bonus);
    await choose(page, 'Advantage');
    expect(await page.$$eval('.roll-way', ws => ws.map(w => w.ariaPressed))).toEqual(['true', 'false']);
    await fix(page, [4, 20], [13, 20]);
    await press(page, `Roll ${skill.name}, ${b}`);
    expect(await said(page)).toEqual([`${skill.name} ${13 + skill.bonus} 13 on the die (Advantage: 4 and 13), ${b}.`]);
    expect(await page.$$eval('.roll-way', ws => ws.map(w => w.ariaPressed))).toEqual(['false', 'false']);
    expect(await copied(page)).toBe(forRoll20(skill.name, [d20(skill.bonus, 'advantage')]));
  });

  test.each([[20, false], [19, false], [10, false], [1, true]])('an attack on a %i', async (face, misses) => {
    await fix(page, [face, 20]);
    await press(page, name(sword));
    const roll = toHit(sword, { throwDie: () => face });
    expect((await said(page))[0]).toBe(plain(`${sword.name} ${roll.total} ${roll.text}`));
    const hands = sword.versatile ? ['one-handed ', 'two-handed '] : [''];
    expect(await offered(page)).toEqual(misses ? [] : hands.map(x => `Roll ${x}${face >= 19 ? 'critical ' : ''}damage`));
    if (!misses) for (const rider of sword.riders) expect((await said(page)).join(' ')).toContain(rider);
    expect(await axe(page, '.sheet')).toEqual([]);
  });

  test('by keyboard: the attack, its damage, and back to the number', async () => {
    await fix(page, [20, 20]);
    await page.evaluate(n => [...document.querySelectorAll('.roll')].find(b => b.getAttribute('aria-label') === n).focus(), name(sword));
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => document.activeElement.closest('.roll-offers') !== null)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => document.activeElement.getAttribute('aria-label'))).toBe(name(sword));
    expect(await offered(page)).toEqual([]);
    expect((await said(page)).at(-1)).toContain('from a Critical Hit');
    expect(await copied(page)).toMatch(/critical damage: \[\[\d+d\d+([+-]\d+)?\]\] \w/);
  });

  test('keeps the last five rolls', async () => {
    await free(page);
    for (let i = 0; i < 7; i++) await press(page, `Roll Initiative, ${signed(r.initiative)}`);
    await page.click('.roll-log summary');
    expect(await page.$$eval('.roll-log li', ls => ls.map(l => l.textContent.split(' ')[0]))).toEqual(Array(5).fill('Initiative'));
    await page.click('.roll-log summary');
  });

  // In view wherever the sheet is, above a phone's tabs, and never over the
  // number that has the keyboard.
  test('the strip stays in view, clear of the tabs', async () => {
    const seen = await page.evaluate(async () => {
      const out = [];
      for (const b of document.querySelectorAll('.sheet .roll')) {
        b.focus();
        await new Promise(requestAnimationFrame);
        const strip = document.querySelector('.roll-strip').getBoundingClientRect(), at = b.getBoundingClientRect(), tabs = document.querySelector('.euphonia-tabs');
        const floor = getComputedStyle(tabs).position === 'fixed' ? tabs.getBoundingClientRect().top : innerHeight;
        out.push({ name: b.getAttribute('aria-label'), inView: strip.top >= 0 && strip.bottom <= floor + 1, clear: at.bottom <= strip.top + 1, room: Math.min(at.width, at.height) });
      }
      return out;
    });
    expect(seen.filter(s => !s.inView || !s.clear || s.room < 24)).toEqual([]);
  });

  // At the top of the page a computer's sheet runs past the window's foot, and
  // its strip with it, though its first numbers can be pressed.
  test('a number pressed where it stands brings its result into view', async () => {
    await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); document.querySelector('.sheet').scrollTop = 0; });
    if (size === PHONE) await page.evaluate(() => document.querySelector('.sheet .roll').scrollIntoView({ block: 'end' }));
    const at = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet .roll')].map(b => b.getBoundingClientRect()).find(b => b.top >= 0 && b.bottom <= innerHeight); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await page.mouse.click(...at);
    const seen = await page.evaluate(() => { const s = document.querySelector('.roll-strip').getBoundingClientRect(); return { top: s.top >= 0, foot: s.bottom <= innerHeight + 1, inner: document.querySelector('.sheet').scrollTop, said: document.querySelector('.roll-result').textContent }; });
    expect(seen).toEqual({ top: true, foot: true, inner: 0, said: expect.stringContaining('on the die') });
  });

  test('prints none of it', async () => {
    await page.emulateMediaType('print');
    expect(await page.evaluate(() => [getComputedStyle(document.querySelector('.roll-strip')).display, getComputedStyle(document.querySelector('.roll')).textDecorationLine])).toEqual(['none', 'none']);
    await page.emulateMediaType('screen');
    expect(errors).toEqual([]);
  });

  test('a cantrip of two beams rolls each, with its own damage', async () => {
    await close();
    await show(deep);
    const attacks = rules(deep).attacks, blast = attacks.find(a => a.beams === 2);
    await fix(page, [20, 20], [1, 20]);
    await press(page, name(blast));
    expect((await said(page)).slice(0, 2)).toEqual([expect.stringContaining('beam 1'), expect.stringContaining('It misses.')]);
    expect(await offered(page)).toEqual(['Roll critical damage, beam 1']);
    expect(await copied(page)).toBe(forRoll20(`${blast.name} to hit`, Array(2).fill(d20(blast.bonus))));
    expect(await axe(page, '.sheet')).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('an attack that forces a save shows its DC, and rolls no d20', async () => {
    await close();
    await show(saver);
    const save = rules(saver).attacks.find(a => a.save && damageOf(a.damage).dice);
    await press(page, name(save));
    expect((await said(page))[0]).toBe(`${save.name} DC ${save.save.dc} ${save.save.ability} save. ${save.damage}.`);
    expect(await offered(page)).toEqual(['Roll damage']);
    await choose(page, 'Roll damage');
    expect((await said(page)).at(-1)).not.toContain('Critical');
    expect(errors).toEqual([]);
  });
});

describe('a Disadvantage the sheet knows of', () => {
  const heavy = roster.map(p => p.build).find(b => rules(b).stealthDisadvantage), stealth = rules(heavy).skills.find(s => s.name === 'Stealth');
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(link(heavy), DESKTOP));
    await page.waitForSelector('.sheet:not([hidden]) .roll');
  });
  afterAll(() => close());
  test('is rolled, with its reason, and Advantage cancels it', async () => {
    const button = `Roll Stealth, ${signed(stealth.bonus)}`;
    await fix(page, [15, 20], [6, 20]);
    await press(page, button);
    expect(await said(page)).toEqual([`Stealth ${6 + stealth.bonus} 6 on the die (Disadvantage: 15 and 6), ${signed(stealth.bonus)}.`, 'Disadvantage: the armor you wear. Advantage would cancel it.']);
    await choose(page, 'Advantage');
    await fix(page, [15, 20]);
    await press(page, button);
    expect((await said(page))[0]).toBe(`Stealth ${15 + stealth.bonus} 15 on the die, ${signed(stealth.bonus)}.`);
  });
});

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('a ready-made character\'s sheet on a %s', (_, size) => {
  const FILE = 'venice_pregen_spymaster.html';
  let page, errors, close;
  const openSheet = file => page.evaluate(file => {
    document.querySelector('.sheet-dialog[open] .sheet-dialog-close')?.click();
    const a = Object.assign(document.createElement('a'), { className: 'sheet-link', href: `/euphonia/sheets/${file}` });
    document.body.append(a);
    a.click();
    a.remove();
  }, file).then(() => page.waitForFunction(() => document.querySelector('.sheet-dialog[open] .roll-strip:not([hidden])')));
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/#reading', size));
    await openSheet(FILE);
  });
  afterAll(() => close());

  test('its abilities, saves, skills, Initiative and attacks roll', async () => {
    const names = await page.$$eval('.sheet-dialog .roll', bs => bs.map(b => b.getAttribute('aria-label')));
    expect(names.filter(n => /check, [+−]\d+$/.test(n))).toHaveLength(6);
    expect(names.filter(n => /saving throw, [+−]\d+$/.test(n))).toHaveLength(6);
    expect(names.some(n => /^Roll Stealth, [+−]\d+$/.test(n))).toBe(true);
    expect(names.some(n => /^Roll Initiative, [+−]\d+$/.test(n))).toBe(true);
    const attack = await page.$eval('.sheet-dialog table.ref .roll', b => b.ariaLabel), words = attack.match(/^Roll (.*) to hit/)[1];
    await fix(page, [20, 20]);
    await press(page, attack);
    expect((await said(page))[0]).toMatch(/ \d+ to hit: 20 on the die, .*Critical Hit: \d+d/);
    expect((await said(page))[0].startsWith(`${words} `)).toBe(true);
    expect(await offered(page)).toEqual(['Roll critical damage']);
    await choose(page, 'Roll critical damage');
    expect((await said(page)).some(t => t.includes('damage from a Critical Hit'))).toBe(true);
    expect(await axe(page, 'dialog.sheet-dialog')).toEqual([]);
  });

  test('the strip is at its foot, and nothing runs off the side', async () => {
    const got = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-dialog .sheet'), strip = sheet.querySelector('.roll-strip').getBoundingClientRect(), box = sheet.getBoundingClientRect();
      return { gap: box.bottom - strip.bottom, wide: sheet.scrollWidth - sheet.clientWidth, on: strip.bottom <= innerHeight };
    });
    expect(got.on).toBe(true);
    expect(got.gap).toBeLessThan(12);
    expect(got.wide).toBeLessThanOrEqual(0);
  });

  // Six checks, six saves, eighteen skills and Initiative on every one of them;
  // a sheet the page can't read would open as a page of its own instead.
  if (size === DESKTOP) test('every ready-made sheet rolls', async () => {
    const root = new URL('../../', import.meta.url), files = projectFiles(root, 'public/euphonia/sheets/').map(f => f.split('/').pop()).filter(f => f.endsWith('.html') && f !== 'index.html');
    expect(files.length).toBeGreaterThan(150);
    // Walked in the page: a call to Chrome for each would take a full run's
    // machine a minute.
    const { short, boxes } = await page.evaluate(async files => {
      const short = [];
      let boxes = 0;
      for (const file of files) {
        const a = Object.assign(document.createElement('a'), { className: 'sheet-link', href: `/euphonia/sheets/${file}` });
        document.body.append(a);
        a.click();
        a.remove();
        const dialog = document.querySelector('.sheet-dialog');
        for (let n = 0; dialog.querySelector('.roll-strip').hidden; n++) {
          if (n > 500) throw new Error(`${file} never opened`);
          await new Promise(done => setTimeout(done, 10));
        }
        const rolls = [...dialog.querySelectorAll('.roll')].filter(b => !/ to hit, | damage, /.test(b.ariaLabel)).length;
        if (rolls !== 6 + 6 + 18 + 1) short.push(`${file}: ${rolls}`);
        boxes += [...dialog.querySelectorAll('.grid .roll')].filter(b => b.ariaLabel.startsWith('Roll Weapon attack to hit, ')).length;
        dialog.close();
      }
      return { short, boxes };
    }, files);
    expect(short).toEqual([]);
    expect(boxes).toBe(files.filter(f => readFileSync(new URL(`public/euphonia/sheets/${f}`, root), 'utf8').includes('<span>Weapon attack</span>')).length);
    expect(boxes).toBeGreaterThan(0);
  });

  // The box gives a bonus and what it counts, and no damage to offer.
  test('a "Weapon attack" box rolls to hit, and offers no damage', async () => {
    await openSheet('cover_cape_gobetween.html');
    const [button, basis] = await page.$$eval('.sheet-dialog .grid .stat', boxes => { const b = boxes.find(x => x.firstElementChild.textContent === 'Weapon attack'); return [b.querySelector('.roll').ariaLabel, b.lastElementChild.textContent]; });
    const bonus = Number(button.match(/^Roll Weapon attack to hit, \+(\d+)$/)[1]);
    for (const [face, comes] of [[20, ' Critical Hit.'], [12, ''], [1, ' It misses.']]) {
      await fix(page, [face, 20]);
      await press(page, button);
      expect(await said(page)).toEqual([`Weapon attack ${face + bonus} to hit: ${face} on the die, +${bonus}.${comes}`, basis]);
      expect(await offered(page)).toEqual([]);
    }
    expect(await copied(page)).toBe(forRoll20('Weapon attack to hit', [d20(bonus)]));
    expect(await axe(page, 'dialog.sheet-dialog')).toEqual([]);
  });

  test('another sheet starts afresh', async () => {
    await openSheet('hunt_pregen_danae.html');
    expect(await said(page)).toEqual(['Press a number to roll it.']);
    expect(await page.$eval('.roll-log', d => d.hidden)).toBe(true);
    expect(errors).toEqual([]);
  });
});
