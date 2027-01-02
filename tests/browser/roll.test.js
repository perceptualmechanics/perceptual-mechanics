// The numbers that roll, on the builder's sheet and on a ready-made
// character's opened over the page: what a press says, the damage it then
// offers, the line for Roll20, the keyboard's way through, and the tray the
// dice fall in, which keeps it all in view. What a roll comes to is roll.test.js's in tests/unit;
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
const themes = data('themes').themes.map(t => t.id);
const THREE = ['Ice Knife', 'Arcane Hand', 'Scorching Ray'];
const caster = { ...roster.find(p => p.build.classes[0].class === 'Wizard').build, classes: [{ class: 'Wizard', level: 9, subclass: 'Evoker' }], spellbooks: { Wizard: THREE }, spells: { Wizard: THREE } };
const deep = { ...warlock, classes: [{ ...warlock.classes[0], level: 5 }] };

// The next dice, as the faces they show: the page's chance, fixed.
const fix = (page, ...dice) => page.evaluate(dice => {
  window.chance ??= Math.random;
  Math.random = () => { const [face, sides] = dice.shift() ?? [1, 20]; return (face - 0.5) / sides; };
}, dice);
const free = page => page.evaluate(() => { Math.random = window.chance; });
// The dice down, and what they came to said.
const landed = page => page.waitForFunction(() => !document.querySelector('.is-tumbling'));
const press = (page, name) => page.evaluate(name => [...document.querySelectorAll('.roll')].find(b => b.getAttribute('aria-label') === name).click(), name).then(() => landed(page));
const said = page => page.$$eval('.roll-result p', ps => ps.map(p => p.textContent));
const offered = page => page.$$eval('.roll-offers button span', bs => bs.map(b => b.textContent));
const choose = (page, words) => page.evaluate(words => [...document.querySelectorAll('.roll-tray button')].find(b => (b.querySelector('span') ?? b).textContent === words).click(), words).then(() => landed(page));
// The rolls the tray shows as pictures: each die's face, with those that don't
// count in brackets, the words beside them, and the total.
const pictured = page => page.$$eval('.tray-line', ls => ls.map(l => ({ dice: [...l.querySelectorAll('.die')].map(d => (d.classList.contains('is-out') ? `(${d.textContent})` : d.textContent)).join(' '), says: [...l.querySelectorAll('.tray-says > span')].map(x => x.textContent), total: l.querySelector('.tray-total').textContent })));
// What Copy for Roll20 puts on the clipboard.
const copied = page => page.evaluate(async () => {
  let line = null;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { line = t; } } });
  [...document.querySelectorAll('.roll-tray button')].find(b => b.textContent === 'Copy for Roll20').click();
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
    expect(await page.$$eval('.roll-way', ws => ws.map(w => w.ariaPressed))).toEqual(['false', 'true']);
    await fix(page, [4, 20], [13, 20]);
    await press(page, `Roll ${skill.name}, ${b}`);
    expect(await said(page)).toEqual([`${skill.name} ${13 + skill.bonus} 13 on the die (Advantage: 4 and 13), ${b}.`]);
    expect(await page.$$eval('.roll-way', ws => ws.map(w => w.ariaPressed))).toEqual(['false', 'false']);
    expect(await pictured(page)).toEqual([{ dice: '(4) 13', says: [skill.name, `13 + ${skill.bonus}, with Advantage`], total: String(13 + skill.bonus) }]);
    expect(await copied(page)).toBe(forRoll20(skill.name, [d20(skill.bonus, 'advantage')]));
  });

  test.each([[20, false], [19, false], [10, false], [1, true]])('an attack on a %i', async (face, misses) => {
    await fix(page, [face, 20]);
    await press(page, name(sword));
    const roll = toHit(sword, { throwDie: () => face });
    expect((await said(page))[0]).toBe(plain(`${sword.name} ${roll.total} ${roll.text}`));
    const [{ says, total }] = await pictured(page);
    expect([says[1], total]).toEqual([{ 20: 'Critical Hit', 19: 'Critical Hit if it lands', 1: 'It misses' }[face] ?? `10 + ${sword.bonus}`, String(face + sword.bonus)]);
    const hands = sword.versatile ? ['one-handed ', 'two-handed '] : [''];
    expect(await offered(page)).toEqual(misses ? [] : hands.map(x => `Roll ${x}${face >= 19 ? 'critical ' : ''}damage`));
    if (!misses) for (const rider of sword.riders) expect((await said(page)).join(' ')).toContain(rider);
    expect(await axe(page, '.sheet')).toEqual([]);
  });

  test('by keyboard: the attack, its damage, and back to the number', async () => {
    await fix(page, [20, 20]);
    await page.evaluate(n => [...document.querySelectorAll('.roll')].find(b => b.getAttribute('aria-label') === n).focus(), name(sword));
    await page.keyboard.press('Enter');
    await landed(page);
    expect(await page.evaluate(() => document.activeElement.closest('.roll-offers') !== null)).toBe(true);
    await page.keyboard.press('Enter');
    await landed(page);
    expect(await page.$eval('.tray-was', p => p.textContent)).toBe(`${sword.name}, ${20 + sword.bonus} to hit. Critical Hit`);
    expect(await page.evaluate(() => document.activeElement.getAttribute('aria-label'))).toBe(name(sword));
    expect(await offered(page)).toEqual([]);
    expect((await said(page)).at(-1)).toContain('from a Critical Hit');
    expect(await copied(page)).toMatch(/critical damage: \[\[\d+d\d+([+-]\d+)?\]\] \w/);
  });

  test('keeps the last five rolls: the one in the tray, and four along its foot', async () => {
    await free(page);
    for (let i = 0; i < 7; i++) await press(page, `Roll Initiative, ${signed(r.initiative)}`);
    expect(await page.$$eval('.tray-past li', ls => ls.map(l => l.textContent.replace(/^\d+ /, '')))).toEqual(Array(4).fill('Initiative'));
  });

  test('a skill\'s or an attack\'s whole row is its button, and its number stays marked', async () => {
    for (const row of ['.sheet-skills li', '.sheet-attacks li']) {
      const { name, tall } = await page.$eval(row, li => { li.scrollIntoView({ block: 'center' }); li.querySelector('span:not(.roll-unit), strong').click(); return { name: li.querySelector('.roll').ariaLabel, tall: li.offsetHeight }; });
      await landed(page);
      expect(await page.$$eval('.is-rolled', bs => bs.map(b => b.ariaLabel))).toEqual([name]);
      if (size === PHONE) expect(tall).toBeGreaterThanOrEqual(44);
    }
  });

  // In view wherever the sheet is, above a phone's tabs, and never over the
  // number that has the keyboard.
  test('the tray stays in view, clear of the tabs', async () => {
    const seen = await page.evaluate(async () => {
      const out = [];
      for (const b of document.querySelectorAll('.sheet .roll')) {
        b.focus();
        await new Promise(requestAnimationFrame);
        const tray = document.querySelector('.roll-tray').getBoundingClientRect(), at = b.getBoundingClientRect(), tabs = document.querySelector('.euphonia-tabs');
        const floor = getComputedStyle(tabs).position === 'fixed' ? tabs.getBoundingClientRect().top : innerHeight;
        out.push({ name: b.getAttribute('aria-label'), inView: tray.top >= 0 && tray.bottom <= floor + 1, clear: at.bottom <= tray.top + 1, room: Math.min(at.width, at.height) });
      }
      return out;
    });
    expect(seen.filter(s => !s.inView || !s.clear || s.room < 24)).toEqual([]);
  });

  // At the top of the page a computer's sheet runs past the window's foot, and
  // its tray with it, though its first numbers can be pressed.
  test('a number pressed where it stands brings its result into view', async () => {
    await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); document.querySelector('.sheet').scrollTop = 0; });
    if (size === PHONE) await page.evaluate(() => document.querySelector('.sheet .roll').scrollIntoView({ block: 'end' }));
    const at = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet .roll')].map(b => b.getBoundingClientRect()).find(b => b.top >= 0 && b.bottom <= innerHeight); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await page.mouse.click(...at);
    await landed(page);
    const seen = await page.evaluate(() => { const s = document.querySelector('.roll-tray').getBoundingClientRect(); return { top: s.top >= 0, foot: s.bottom <= innerHeight + 1, inner: document.querySelector('.sheet').scrollTop, said: document.querySelector('.roll-result').textContent }; });
    expect(seen).toEqual({ top: true, foot: true, inner: 0, said: expect.stringContaining('on the die') });
  });

  test('prints none of it', async () => {
    await page.emulateMediaType('print');
    expect(await page.evaluate(() => [getComputedStyle(document.querySelector('.roll-tray')).display, getComputedStyle(document.querySelector('.roll')).borderTopStyle, document.querySelector('.sheet-attacks .roll').innerText])).toEqual(['none', 'none', name(r.attacks[0]).split(', ').at(-1)]);
    await page.emulateMediaType('screen');
    expect(errors).toEqual([]);
  });

  test('a cantrip of two beams rolls each, with its own damage', async () => {
    await close();
    await show(deep);
    const attacks = rules(deep).attacks, blast = attacks.find(a => a.shots?.each === 'beam');
    await fix(page, [20, 20], [1, 20]);
    await press(page, name(blast));
    expect((await said(page)).slice(0, 2)).toEqual([expect.stringContaining('beam 1'), expect.stringContaining('It misses.')]);
    expect(await offered(page)).toEqual(['Roll critical damage, beam 1']);
    expect(await copied(page)).toBe(forRoll20(`${blast.name} to hit`, Array(2).fill(d20(blast.bonus))));
    expect(await axe(page, '.sheet')).toEqual([]);
    expect(errors).toEqual([]);
  });

  const row = a => page.$$eval('.sheet-attacks li', (ls, n) => [...ls.find(l => l.querySelector('strong').textContent === n).querySelectorAll('p')].map(p => p.textContent), a.name);
  test('a spell of three rays rolls each, and says so', async () => {
    await close();
    await show(caster);
    const ray = rules(caster).attacks.find(a => a.name === 'Scorching Ray');
    expect((await row(ray))[1]).toBe('3 rays, 2d6 Fire each · 120 feet');
    await fix(page, [20, 20], [1, 20], [10, 20]);
    await press(page, name(ray));
    expect((await pictured(page)).map(l => l.says[0])).toEqual(['Ray 1', 'Ray 2', 'Ray 3']);
    expect(await offered(page)).toEqual(['Roll critical damage, ray 1', 'Roll damage, ray 3']);
    expect(await copied(page)).toBe(forRoll20('Scorching Ray to hit', Array(3).fill(d20(ray.bonus))));
    expect(errors).toEqual([]);
  });

  test.each([[20, ['Roll critical damage', 'Roll Cold damage']], [1, ['Roll Cold damage']]])('Ice Knife on a %i: its attack, and the Cold either way', async (face, offers) => {
    const knife = rules(caster).attacks.find(a => a.name === 'Ice Knife'), { dc } = knife.burst.save;
    expect((await row(knife)).slice(0, 3)).toEqual([`Ice Knife ${signed(knife.bonus)} to hit`, '1d10 Piercing · 60 feet', `Hit or miss, DC ${dc} Dexterity save: 2d6 Cold, to the target and each creature within 5 feet of it`]);
    await fix(page, [face, 20]);
    await press(page, name(knife));
    expect((await said(page))[1]).toBe(`Ice Knife, hit or miss DC ${dc} Dexterity save: 2d6 Cold, to the target and each creature within 5 feet of it.`);
    // A higher slot raises the Cold, so a miss says so too.
    expect((await said(page)).at(-1)).toMatch(/^Not added: With a higher slot: The Cold damage increases/);
    expect(await offered(page)).toEqual(offers);
    expect(await copied(page)).toBe(forRoll20('Ice Knife to hit', [d20(knife.bonus)]));
    expect(await axe(page, '.sheet')).toEqual([]);
    if (face === 20) {
      await choose(page, 'Roll critical damage');
      expect(await copied(page)).toBe('Ice Knife critical damage: [[2d10]] Piercing');
    }
    await choose(page, 'Roll Cold damage');
    expect(await copied(page)).toBe('Ice Knife burst damage: [[2d6]] Cold');
    expect((await said(page)).at(-1)).not.toContain('Critical');
    expect(errors).toEqual([]);
  });

  test('Arcane Hand rolls its Clenched Fist, and says so', async () => {
    const hand = rules(caster).attacks.find(a => a.name === 'Arcane Hand'), [head, sub, notes] = await row(hand);
    expect([head, sub]).toEqual([`Arcane Hand ${signed(hand.bonus)} to hit`, '5d8 Force · 120 feet']);
    expect(notes).toMatch(/^Clenched Fist; the hand’s other effects are in the spell\. With a higher slot: /);
    // What it rolls, so not among what wasn't added.
    await fix(page, [12, 20]);
    await press(page, name(hand));
    expect((await said(page)).slice(1).map(t => t.slice(0, 27))).toEqual(['Clenched Fist; the hand’s o', 'Not added: With a higher sl']);
  });

  test('an ability is rolled with its own article', async () => {
    const names = await page.$$eval('.sheet .roll', bs => bs.map(b => b.getAttribute('aria-label')));
    expect(names.filter(n => /^Roll an? /.test(n)).map(n => n.split(' ').slice(1, 3).join(' ')).filter((n, i, all) => all.indexOf(n) === i)).toEqual(['a Strength', 'a Dexterity', 'a Constitution', 'an Intelligence', 'a Wisdom', 'a Charisma']);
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
  }, file).then(() => page.waitForFunction(() => document.querySelector('.sheet-dialog[open] .roll-tray:not([hidden])')));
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

  test('the tray is at its foot, and nothing runs off the side', async () => {
    const got = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-dialog .sheet'), tray = sheet.querySelector('.roll-tray').getBoundingClientRect(), box = sheet.getBoundingClientRect();
      return { gap: box.bottom - tray.bottom, wide: sheet.scrollWidth - sheet.clientWidth, on: tray.bottom <= innerHeight };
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
        for (let n = 0; dialog.querySelector('.roll-tray').hidden; n++) {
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
    expect(await said(page)).toEqual(['Press any boxed number to roll it.']);
    expect(await page.$eval('.tray-past', d => d.hidden)).toBe(true);
    expect(errors).toEqual([]);
  });
});

describe('the dice in the tray', () => {
  // Every face the first die shows from the press on.
  // What moves is counted as each face shows: once the die is down, a slow
  // machine can find the last of it over.
  const thrown = async page => {
    await page.evaluate(() => {
      window.faces = []; window.running = 0;
      new MutationObserver(() => {
        const f = document.querySelector('.roll-tray .die-face')?.textContent;
        if (!f) return;
        faces.push(f); running = Math.max(running, document.querySelector('.roll-tray').getAnimations({ subtree: true }).length);
      }).observe(document.querySelector('.tray-shown'), { childList: true, characterData: true, subtree: true });
      document.querySelector('.sheet .roll').click();
    });
    await landed(page);
    return page.evaluate(() => ({ faces: faces.length, running }));
  };
  test('turn over nine times and land, and are down at once for a reader who wants no movement', async () => {
    for (const still of [false, true]) {
      const { page, close } = await open(link(champion), DESKTOP, still ? { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] } : {});
      try {
        await page.waitForSelector('.sheet:not([hidden]) .roll');
        const { faces, running } = await thrown(page);
        expect(faces).toBe(still ? 1 : 10);
        expect(running > 0).toBe(!still);
      } finally { await close(); }
    }
  });

  // What each die is painted and how it lies, the total's colour, and what
  // moves as it lands, beside an ordinary roll's.
  const reaction = page => page.evaluate(async () => {
    const tray = document.querySelector('.roll-tray'), css = (el, p) => getComputedStyle(el).getPropertyValue(p);
    const swatch = document.body.appendChild(document.createElement('i'));
    const gold = (swatch.style.color = css(document.documentElement, '--accent'), css(swatch, 'color'));
    swatch.remove();
    return {
      dice: [...tray.querySelectorAll('.die')].map(d => ({ gold: css(d, 'fill') === gold, fill: css(d, 'fill'), slumped: css(d, 'rotate') !== 'none', small: css(d, 'scale') !== 'none', edged: css(d.querySelector('polygon'), 'stroke') !== 'none' })),
      total: css(tray.querySelector('.tray-total'), 'color'), verdict: tray.querySelector('.tray-verdict')?.textContent ?? null,
      moves: [...new Set(tray.getAnimations({ subtree: true }).map(a => a.animationName))].filter(n => n !== 'total-land'),
    };
  });
  const HOW = [['a reader', {}], ['one who wants no movement', { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }]];
  test.each(HOW)('a check\'s 1 slumps gray and its 20 flashes the tray, in no other words or colour, for %s', async (who, how) => {
    const { page, close } = await open(link(champion), DESKTOP, how), moving = who === 'a reader';
    try {
      await page.waitForSelector('.sheet:not([hidden]) .roll');
      for (const name of [`Roll Initiative, ${signed(rules(champion).initiative)}`, await page.$eval('.sheet-abilities tbody td:nth-child(3) .roll', b => b.ariaLabel), await page.$eval('.sheet-abilities tbody td:nth-child(4) .roll', b => b.ariaLabel)]) {
        const roll = async (...faces) => { await fix(page, ...faces.map(f => [f, 20])); await press(page, name); return reaction(page); };
        const plain = await roll(12), one = await roll(1), twenty = await roll(20);
        expect(plain).toMatchObject({ dice: [{ gold: true, slumped: false, small: false, edged: false }], verdict: null, moves: [] });
        expect(one).toMatchObject({ dice: [{ gold: false, slumped: true, small: false }], total: plain.total, verdict: null, moves: moving ? ['die-slump'] : [] });
        expect(twenty).toMatchObject({ dice: [plain.dice[0]], total: plain.total, verdict: null, moves: moving ? ['tray-shine'] : [] });
        expect(await said(page)).toEqual([expect.stringMatching(/ 20 on the die, [+−]\d+\.$/)]);
      }
    } finally { await close(); }
  });

  // Of two, only the die that counts moves anything; a 20 or a 1 on the other
  // is seen all the same.
  test('the die that doesn\'t count keeps a 20\'s gold, with an edge, and a 1\'s gray, and lies still', async () => {
    const { page, close } = await open(link(champion), DESKTOP);
    try {
      await page.waitForSelector('.sheet:not([hidden]) .roll');
      const roll = async (way, ...faces) => { await choose(page, way); await fix(page, ...faces.map(f => [f, 20])); await press(page, `Roll Initiative, ${signed(rules(champion).initiative)}`); return reaction(page); };
      const faded = await roll('Advantage', 12, 5), lost = await roll('Disadvantage', 12, 20), dodged = await roll('Advantage', 12, 1), both = await roll('Disadvantage', 1, 20), twice = await roll('Advantage', 1, 1);
      expect(faded).toMatchObject({ dice: [{ gold: true, small: false }, { gold: false, small: true, slumped: false, edged: false }], moves: [] });
      expect(lost).toMatchObject({ dice: [{ gold: true }, { gold: true, small: true, slumped: false, edged: true }], moves: [] });
      expect(dodged).toMatchObject({ dice: [{ gold: true }, { gold: false, small: true, slumped: false, edged: false }], moves: [] });
      expect(dodged.dice[1].fill).not.toBe(faded.dice[1].fill);
      expect(both).toMatchObject({ dice: [{ gold: false, slumped: true, small: false }, { gold: true, small: true, slumped: false, edged: true }], moves: ['die-slump'] });
      expect(both.dice[0].fill).toBe(dodged.dice[1].fill);
      expect(twice).toMatchObject({ dice: [{ slumped: true }, { slumped: false, small: true, fill: both.dice[0].fill }] });
    } finally { await close(); }
  });

  // Pressed again before they are down, the first throw is not lost.
  test('a throw cut short by the next is still kept', async () => {
    const { page, close } = await open(link(champion), DESKTOP);
    try {
      await page.waitForSelector('.sheet:not([hidden]) .roll');
      await page.evaluate(() => { const [a, b] = document.querySelectorAll('.sheet .roll'); a.click(); b.click(); });
      await landed(page);
      expect(await page.$$eval('.tray-past li', ls => ls.length)).toBe(1);
    } finally { await close(); }
  });

  // Fireball's eight, and a Critical Hit's fourteen, on the narrowest phone.
  test.each(themes)('in %s, many fit two rows, more are one and a count, and the tray keeps under half the screen', async theme => {
    const at = (id, level) => { const { build } = roster.find(p => p.id === id); return { ...build, classes: [{ ...build.classes[0], level }] }; };
    for (const [build, attack, dice, drawn] of [[at('show_earth_origin', 5), 'Fireball', 8, 8], [at('people_aj_kin_kuch', 17), 'Planar Strike', 14, 1]]) {
      const { page, close } = await open(link(build), { ...PHONE, width: 360, height: 740 }, { storage: { 'pm-euphonia-theme': theme } });
      try {
        await page.waitForSelector('.sheet:not([hidden]) .roll');
        const a = rules(build).attacks.find(x => x.name === attack);
        await fix(page, [20, 20]);
        await press(page, `Roll ${a.name}, ${a.save ? `DC ${a.save.dc} ${a.save.ability} save` : `${signed(a.bonus)} to hit`}`);
        await page.evaluate(() => document.querySelector('.tray-throw').click());
        await landed(page);
        const got = await page.evaluate(() => {
          const dice = [...document.querySelectorAll('.tray-line .die')], sheet = document.querySelector('.sheet');
          return { drawn: dice.length, rows: new Set(dice.map(d => Math.round(d.getBoundingClientRect().top))).size, count: document.querySelector('.die-count')?.textContent ?? null, half: document.querySelector('.roll-tray').offsetHeight < innerHeight / 2, wide: Math.max(document.documentElement.scrollWidth - innerWidth, sheet.scrollWidth - sheet.clientWidth) };
        });
        expect(got).toEqual({ drawn, rows: expect.any(Number), count: drawn === 1 ? `× ${dice}` : null, half: true, wide: 0 });
        expect(got.rows).toBeLessThanOrEqual(2);
      } finally { await close(); }
    }
  });

  // A proficient save is marked before its ability's name, and adds no line to
  // its row. Hindustan's and Qing's faces are too wide for the buttons at 360.
  test.each(themes)('in %s, at 360 px, every ability\'s row is one height, and Copy stands beside the buttons where it fits', async theme => {
    const { page, close } = await open(link(champion), { ...PHONE, width: 360, height: 740 }, { storage: { 'pm-euphonia-theme': theme }, media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try {
      await page.waitForSelector('.sheet:not([hidden]) .roll');
      await page.evaluate(async () => { await document.fonts.ready; document.querySelector('.sheet .roll').click(); });
      const got = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.sheet-abilities tbody tr')], top = s => document.querySelector(s).getBoundingClientRect().top;
        return { heights: new Set(rows.map(r => Math.round(r.getBoundingClientRect().height))).size, marked: rows.map(r => r.cells[0].textContent).filter(t => t.startsWith('●')), beside: Math.abs(top('.roll-ways') - top('.tray-copy')) < 4 };
      });
      expect(got).toEqual({ heights: 1, marked: rules(champion).saves.filter(s => s.proficient).map(s => `● ${s.ability} proficient`), beside: !['hindustan', 'qing'].includes(theme) });
      expect(got.marked.length).toBeGreaterThan(0);
    } finally { await close(); }
  });

  // What is beside the dice is hidden from a screen reader, which hears the
  // same in words, so axe doesn't measure it: this does.
  test.each(themes)('every word on it holds 4.5 to 1 in %s, the faded ones too', async theme => {
    const { page, close } = await open(link(champion), DESKTOP, { storage: { 'pm-euphonia-theme': theme }, media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try {
      await page.waitForSelector('.sheet:not([hidden]) .roll');
      const a = rules(champion).attacks.find(x => damageOf(x.damage)?.dice), least = [];
      for (const faces of [[20, 5], [1, 1], [12, 5], [12, 20], [1, 20]]) {
        await choose(page, 'Disadvantage');
        await fix(page, ...faces.map(f => [f, 20]));
        await press(page, `Roll ${a.name}, ${signed(a.bonus)} to hit`);
        least.push(...await page.evaluate(() => {
          const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const light = colour => { ink.clearRect(0, 0, 1, 1); ink.fillStyle = colour; ink.fillRect(0, 0, 1, 1); return [...ink.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0); };
          const tray = document.querySelector('.roll-tray'), walk = document.createTreeWalker(tray, NodeFilter.SHOW_TEXT), out = [];
          while (walk.nextNode()) {
            const el = walk.currentNode.parentElement;
            if (!walk.currentNode.data.trim() || el.closest('.visually-hidden') || !el.checkVisibility()) continue;
            const die = el.closest('.die'), button = el.closest('.tray-throw, [aria-pressed=true]'), under = die ? getComputedStyle(die).fill : getComputedStyle(button ?? tray).backgroundColor;
            const [hi, lo] = [light(getComputedStyle(el).color), light(under)].sort((x, y) => y - x);
            out.push([walk.currentNode.data, Math.round((hi + 0.05) / (lo + 0.05) * 100) / 100]);
          }
          return out;
        }));
      }
      expect(least.length).toBeGreaterThan(20);
      expect(least.filter(([, ratio]) => ratio < 4.5)).toEqual([]);
    } finally { await close(); }
  });
});
