// How the builder walks someone through it: a blank builder shows only the
// first four sections, and the rest open once class, species and background
// are chosen; "Start again" really starts again; and a build crowded with tool
// choices keeps them folded, opening one at a time into grouped menus.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data, rules, link, shownIn } from './rules.js';
import { RENAMED, blank, encode } from '../../src/euphonia/euphonia.build.js';

// The names of the builder's sections that are showing, in order.
const shownSections = page => page.$$eval('.b-section', fs => fs.filter(f => !f.hidden).map(f => f.querySelector('legend').textContent.trim()));
// Set a dropdown the way a person would, so the page hears the change.
const choose = (page, selector, value) => page.select(selector, value);
// Pick a card from a deck (a class, a species) by pressing it, as a person does.
const pick = (page, key) => page.click(`.b-card:has([data-key="${key}"])`);

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the builder\'s flow on a %s', (_, size) => {
  describe('starting blank', () => {
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open('/euphonia/#builder', size));
      await page.waitForSelector('.builder-form select');
    });
    afterAll(() => close());

    test('shows only the first four sections', async () => {
      expect(await shownSections(page)).toEqual(['Name', 'Class', 'Species', 'Background']);
    });

    test('axe finds no problems on the blank builder', async () => {
      expect(await axe(page, 'body')).toEqual([]);
    });

    test('choosing a class alone keeps it at four', async () => {
      await pick(page, `class-0-${data('classes').data[0].name}`);
      expect(await shownSections(page)).toHaveLength(4);
    });

    test('species and background as well open the rest, Ability scores first', async () => {
      await pick(page, 'species-Human');
      await choose(page, 'select[name=background]', 'Sage');
      await page.waitForFunction(() => [...document.querySelectorAll('.b-section')].filter(f => !f.hidden).length > 4);
      expect((await shownSections(page))[4]).toBe('Ability scores');
    });

    test('the homeland\'s long text waits behind a closed "Why?"', async () => {
      const folded = await page.evaluate(() => {
        const s = [...document.querySelectorAll('.b-section')].find(f => f.querySelector(':scope > legend')?.textContent.trim() === 'Homeland');
        return !!s?.querySelector('details.b-why:not([open])');
      });
      expect(folded).toBe(true);
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('leaving a class', () => {
    // A Physician with a choice in each of the fields a class keeps them in,
    // then turned Revelator: none of the Physician's may stay behind, in the
    // kept build or in the pickers, which counted them as the character's own.
    // Its skills are two the Revelator is offered and the Sage doesn't give.
    const physician = { species: 'Human', size: 'Medium', background: 'Sage', classes: [{ class: 'Physician', level: 8, subclass: '' }],
      skills: { Physician: ['Insight', 'Medicine'] }, improvements: { 'Physician 4': { feat: 'Ability Score Improvement' } },
      spells: { Physician: ['Guidance'], 'Physician 6 Font-Touched': ['Bless'] }, spellbooks: { Physician: ['Bless'] } };
    const leftOver = state => Object.values(state).flatMap(v => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v) : [])).filter(k => k === 'Physician' || k.startsWith('Physician '));
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(link(physician), size));
      await page.waitForSelector('[data-key=class-0-change]');
    });
    afterAll(() => close());

    test('the Physician\'s choices are in the kept build to begin with', async () => {
      expect(leftOver(await shownIn(page))).not.toEqual([]);
    });

    test('turned Revelator, none of them stay', async () => {
      // The builder keeps the build as it handles the change.
      await page.click('[data-key=class-0-change]');
      await pick(page, 'class-0-Revelator');
      const state = await shownIn(page);
      expect(state.classes[0].class).toBe('Revelator');
      expect(leftOver(state)).toEqual([]);
    });

    test('and no skill is shown as already the character\'s', async () => {
      const yours = await page.$$eval('.b-section option, .b-section label', els => els.filter(e => /\(yours\)/.test(e.textContent)).map(e => e.textContent.trim()));
      expect(yours.filter(t => /Insight|Medicine/.test(t))).toEqual([]);
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  test('the subclass menu runs A to Z in each group, past a leading "The"', async () => {
    const { page, close } = await open(link({ species: 'Human', size: 'Medium', background: 'Sage', classes: [{ class: 'Revelator', level: 3, subclass: 'The Tree' }] }), size);
    try {
      await page.waitForSelector('[data-key=subclass-0]');
      expect(await page.$$eval('[data-key=subclass-0] option', os => os.map(o => o.value).filter(Boolean))).toEqual(['The Bridge', 'The Forge', 'The Mountain', 'The River of Death', 'The River of Life', 'The Tree']);
      expect(await page.$eval('[data-key=subclass-0]', s => s.value)).toBe('The Tree');
    } finally { await close(); }
  });

  describe('leaving a subclass', () => {
    // A College of Lore Bard with its Bonus Proficiencies picked, then made a
    // Hidden Bard: the Lore feature's skills may not stay behind, in the
    // kept build or in the Bard's own skill picker, which counted them as held.
    const lore = { species: 'Human', size: 'Medium', background: 'Sage', classes: [{ class: 'Bard', level: 3, subclass: 'College of Lore' }],
      skills: { Bard: ['Perception', 'Stealth', 'Survival'], 'Bard 3 Bonus Proficiencies': ['Insight', 'Medicine', 'Nature'] } };
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(link(lore), size));
      await page.waitForSelector('[data-key=subclass-0]');
    });
    afterAll(() => close());

    test('made a Hidden Bard, the Lore feature\'s skills are gone from the kept build', async () => {
      expect((await shownIn(page)).skills['Bard 3 Bonus Proficiencies']).toEqual(['Insight', 'Medicine', 'Nature']);
      await choose(page, '[data-key=subclass-0]', 'Hidden Bard');
      const state = await shownIn(page);
      expect(state.classes[0].subclass).toBe('Hidden Bard');
      expect(state.skills['Bard 3 Bonus Proficiencies']).toBeUndefined();
      expect(state.skills.Bard).toEqual(['Perception', 'Stealth', 'Survival']);
    });

    test('and none of them is shown as already the character\'s', async () => {
      const yours = await page.$$eval('.b-section option, .b-section label', els => els.filter(e => /\(yours\)/.test(e.textContent)).map(e => e.textContent.trim()));
      expect(yours.filter(t => /Insight|Medicine|Nature/.test(t))).toEqual([]);
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('levelling below a subclass', () => {
    // A College of Lore Bard taken down to level 2, typed, then back to 3:
    // below the level the class grants a subclass, the build has none (not
    // on the sheet, not in the menu, no complaint), and the pick comes back
    // with the level.
    const lore = { species: 'Human', size: 'Medium', background: 'Sage', classes: [{ class: 'Bard', level: 3, subclass: 'College of Lore' }], skills: { Bard: ['Perception', 'Stealth', 'Survival'] } };
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(link(lore), size));
      await page.waitForSelector('[data-key=subclass-0]');
    });
    afterAll(() => close());

    // Chosen from the level menu, as a person does.
    const chooseLevel = async n => {
      await page.select('[data-key=level-0]', String(n));
      await page.waitForFunction(n => document.querySelector('.sheet')?.textContent.includes(`Bard ${n}`), {}, n);
    };
    const shown = () => page.evaluate(() => {
      const sel = document.querySelector('[data-key=subclass-0]');
      return { value: sel.value, disabled: sel.disabled, sheet: document.querySelector('.sheet').textContent.includes('College of Lore'), problem: /gains a subclass|Choose a Bard subclass/.test(document.querySelector('.builder').textContent) };
    });

    test('at level 2 the subclass is gone from the sheet and the menu', async () => {
      expect(await shown()).toMatchObject({ value: 'College of Lore', disabled: false, sheet: true });
      await chooseLevel(2);
      expect(await shown()).toEqual({ value: '', disabled: true, sheet: false, problem: false });
    });

    test('and back at level 3 it returns', async () => {
      await chooseLevel(3);
      expect(await shown()).toEqual({ value: 'College of Lore', disabled: false, sheet: true, problem: false });
      expect((await shownIn(page)).classes[0].subclass).toBe('College of Lore');
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });

  describe('keeping your place', () => {
    // The class cards opened, then something pressed far below them: they
    // fold, and what was pressed stays under the pointer.
    const revelator = { species: 'Human', size: 'Medium', background: 'Soldier', classes: [{ class: 'Revelator', level: 15, subclass: 'The Forge' }] };
    test.each([['another choice\'s Change', '[data-key="species-change"]', '.b-section:has([data-key="species-change"])'],
      ['a skill', 'label:has([data-key^="skills-Revelator-"]:not(:disabled))', null],
      ['a fold of spells', '[data-key="Revelator-0"] > summary', null]])('%s stays where it was pressed', async (_, selector, stays) => {
      const { page, errors, close } = await open(link(revelator), size);
      try {
        await page.waitForSelector('[data-key="class-0-change"]');
        await page.click('[data-key="class-0-change"]');
        const height = await page.$eval('#deck-class-0', d => d.offsetHeight);
        expect(height).toBeGreaterThan(200);
        const spot = await page.$eval(selector, (el, stays) => {
          el.scrollIntoView({ block: 'center' });
          const r = el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: (stays ? document.querySelector(stays) : el).getBoundingClientRect().top };
        }, stays);
        await page.mouse.click(spot.x, spot.y);
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        expect(await page.$eval('#deck-class-0', d => d.hidden)).toBe(true);
        expect(Math.abs(await page.$eval(stays ?? selector, el => el.getBoundingClientRect().top) - spot.top)).toBeLessThan(2);
        expect(errors).toEqual([]);
      } finally { await close(); }
    });
  });

  describe('spells left to choose', () => {
    // The list of chapters had called Spells done with none chosen. A level
    // 15 Revelator with no spells, one short, and with every one.
    const revelator = spells => ({ species: 'Human', size: 'Medium', background: 'Soldier', classes: [{ class: 'Revelator', level: 15, subclass: 'The Forge' }], spells: { Revelator: spells } });
    const { list, cantrips, prepared } = rules(revelator([])).spellChoices.find(c => c.key === 'Revelator');
    const all = [...list.filter(sp => sp.level === 0).slice(0, cantrips), ...list.filter(sp => sp.level > 0).slice(0, prepared)].map(sp => sp.name);
    const spellsStep = page => page.$$eval('.b-step', steps => steps.map(b => b.textContent).filter(t => t.startsWith('Spells')));

    test.each([['none', [], 'to do'], ['all but one', all.slice(0, -1), 'to do'], ['every one', all, 'done']])('with %s chosen, the chapter says so', async (_, spells, status) => {
      const { page, errors, close } = await open(link(revelator(spells)), size);
      try {
        await page.waitForSelector('input[data-key^="spell-Revelator-"]');
        expect(all).toHaveLength(cantrips + prepared);
        expect(await spellsStep(page)).toEqual([`Spells, ${status}`]);
        expect(errors).toEqual([]);
      } finally { await close(); }
    });

    test('the sheet says how much of the SRD was adapted, in a whole sentence', async () => {
      const { page, errors, close } = await open(link(revelator(all)), size);
      try {
        const { changes } = data('srd').adapted;
        expect(changes.some(c => c.path.endsWith('/name'))).toBe(false);
        await page.waitForSelector('input[data-key^="spell-Revelator-"]');
        expect(await page.$eval('body', b => b.textContent.match(/Adapted [^.]*\./)?.[0])).toBe(`Adapted in ${changes.length} passages.`);
        expect(errors).toEqual([]);
      } finally { await close(); }
    });
  });

  describe('a full choice', () => {
    // A choice that's full greys out its other boxes, and unticking one
    // opens them again: a Rogue's skills (three of four chosen, then the
    // fourth), and a Bard's cantrips, all chosen, which grey out the other
    // cantrips but none of the spells. The counts are the engine's.
    const rogue = { species: 'Human', size: 'Medium', background: 'Sage', classes: [{ class: 'Rogue', level: 3, subclass: 'Thief' }], skills: { Rogue: ['Acrobatics', 'Stealth', 'Deception'] } };
    const bard = { species: 'Human', size: 'Medium', background: 'Sage', classes: [{ class: 'Bard', level: 3, subclass: 'College of Lore' }] };
    const skills = rules(rogue).choices.find(c => c.key === 'Rogue'), spells = rules(bard).spellChoices.find(c => c.key === 'Bard');
    bard.spells = { Bard: spells.list.filter(sp => sp.level === 0).slice(0, spells.cantrips).map(sp => sp.name) };
    const boxes = (page, prefix) => page.$$eval(`input[data-key^="${prefix}"]`, bs => bs.map(b => ({ name: b.value, checked: b.checked, disabled: b.disabled, held: b.hasAttribute('data-held'), level: b.dataset.level })));
    const unpicked = bs => bs.filter(b => !b.checked && !b.held);

    test('the last skill greys the rest out, and unticking one opens them', async () => {
      const { page, errors, close } = await open(link(rogue), size);
      try {
        await page.waitForSelector('[data-key="skills-Rogue-Insight"]');
        expect(skills.count).toBe(4);
        expect(unpicked(await boxes(page, 'skills-Rogue-')).some(b => b.disabled)).toBe(false);
        await page.click('[data-key="skills-Rogue-Insight"]');
        const full = await boxes(page, 'skills-Rogue-');
        expect(full.filter(b => b.checked).length).toBe(skills.count);
        expect(unpicked(full).length).toBeGreaterThan(0);
        expect(unpicked(full).every(b => b.disabled)).toBe(true);
        await page.click('[data-key="skills-Rogue-Stealth"]');
        expect(unpicked(await boxes(page, 'skills-Rogue-')).some(b => b.disabled)).toBe(false);
        expect(errors).toEqual([]);
      } finally { await close(); }
    });

    test('full cantrips grey out the other cantrips, not the spells', async () => {
      const { page, errors, close } = await open(link(bard), size);
      try {
        await page.waitForSelector('input[data-key^="spell-Bard-"]');
        const all = await boxes(page, 'spell-Bard-'), cantrips = all.filter(b => b.level === '0'), leveled = all.filter(b => b.level !== '0');
        expect(cantrips.filter(b => b.checked).length).toBe(spells.cantrips);
        expect(unpicked(cantrips).length).toBeGreaterThan(0);
        expect(unpicked(cantrips).every(b => b.disabled)).toBe(true);
        expect(leveled.length).toBeGreaterThan(0);
        expect(leveled.some(b => b.disabled)).toBe(false);
        expect(errors).toEqual([]);
      } finally { await close(); }
    });
  });

  describe('Start again', () => {
    // A build with rolled hit points; starting again must put them back to the
    // fixed default, along with everything else.
    const rolled = { species: 'Human', size: 'Medium', background: 'Soldier', classes: [{ class: 'Fighter', level: 3 }], hp: { method: 'Rolled', rolls: [] } };
    let page, close;
    beforeAll(async () => {
      ({ page, close } = await open(link(rolled), size));
      await page.waitForSelector('input[name=hp-method]');
    });
    afterAll(() => close());

    test('puts hit points back to Fixed', async () => {
      expect(await page.$eval('input[name=hp-method]:checked', r => r.value)).toBe('Rolled');
      await page.evaluate(() => [...document.querySelectorAll('.builder button, .sheet button')].find(b => /Start again/.test(b.textContent)).click());
      await page.click('[data-key=again-yes]'); // the "are you sure?" step
      await page.waitForFunction(() => document.querySelector('input[name=hp-method]:checked')?.value === 'Fixed');
    });
  });

  describe('a build crowded with tool choices', () => {
    // Whoever in the Reading's roster has the most tool choices, worked out by
    // the engine, so the test keeps working when the roster changes.
    const person = data('reading').data.roster.map(p => ({ p, n: rules(p.build).toolChoices.length })).sort((a, b) => b.n - a.n)[0].p;
    const TOOLS = '[...document.querySelectorAll(".b-section")].find(f => f.querySelector(":scope > legend")?.textContent.trim() === "Tools")';
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(link(person.build), size));
      await page.waitForSelector('.b-section fieldset.b-skills');
      // Finished characters arrive on a phone with their chapters folded.
      if (size === PHONE) await page.evaluate(`${TOOLS}.querySelector('.b-fold').click()`);
    });
    afterAll(() => close());

    test(`${person.name}: every tool choice starts folded to what's picked`, async () => {
      const folded = await page.evaluate(`[...${TOOLS}.querySelectorAll('fieldset.b-skills')].map(f => f.classList.contains('is-folded'))`);
      expect(folded.length).toBeGreaterThan(2);
      expect(folded.every(Boolean)).toBe(true);
    });

    test('"Change" opens one into a grouped menu, with focus inside it', async () => {
      await page.evaluate(`(() => { const b = [...${TOOLS}.querySelectorAll('.b-picked button')][2]; b.focus(); b.click(); })()`);
      const got = await page.evaluate(`(() => {
        const f = [...${TOOLS}.querySelectorAll('fieldset.b-skills')][2], menu = f.querySelector('select');
        return { open: !f.classList.contains('is-folded'), focus: document.activeElement === menu, groups: [...menu.querySelectorAll('optgroup')].map(g => g.label) };
      })()`);
      expect(got.open).toBe(true);
      expect(got.focus).toBe(true);
      // The SRD's own kinds of tool, each once, with its catch-all kind last.
      expect(got.groups.length).toBeGreaterThan(1);
      expect(new Set(got.groups).size).toBe(got.groups.length);
      if (got.groups.includes('Other Tools')) expect(got.groups.at(-1)).toBe('Other Tools');
    });

    test('picking a tool keeps it open; leaving folds it to the new pick, and the sheet has it', async () => {
      // Any tool in the menu that isn't picked already and isn't held elsewhere.
      const tool = await page.evaluate(`[...document.activeElement.options].find(o => o.value && !o.disabled && !o.selected).value`);
      await page.select(`select:focus`, tool);
      const after = await page.evaluate(`(() => { const f = [...${TOOLS}.querySelectorAll('fieldset.b-skills')][2]; return { open: !f.classList.contains('is-folded'), focus: document.activeElement === f.querySelector('select') }; })()`);
      expect(after).toEqual({ open: true, focus: true });
      await page.keyboard.press('Tab'); // focus moves on, out of the choice
      await page.waitForFunction(`(() => { const f = [...${TOOLS}.querySelectorAll('fieldset.b-skills')][2]; return f.classList.contains('is-folded') && f.querySelector('.b-picked').textContent.includes(${JSON.stringify(tool)}); })()`);
      expect(await page.$eval('#character-builder .sheet', s => s.textContent)).toContain(tool);
    });

    test('axe finds no problems', async () => expect(await axe(page, 'body')).toEqual([]));
    test('no script errors', () => expect(errors).toEqual([]));
  });
});

// The book renames a subclass now and then (RENAMED in euphonia.build.js):
// one kept before then opens under the name it has now, still the one saved.
test('a character saved with a subclass since renamed opens with it, still saved', async () => {
  const [was, now] = Object.entries(RENAMED.Courtier)[0];
  const code = encode({ ...blank(), name: 'Kept', classes: [{ class: 'Courtier', level: 3, subclass: was }] });
  const { page, errors, close } = await open('/euphonia/#books', DESKTOP);
  try {
    await page.evaluate(c => localStorage.setItem('pm-euphonia-saved', JSON.stringify({ list: [{ id: 'kept', name: 'Kept', code: c }], open: 'kept', shown: c })), code);
    await page.click('#tab-builder');
    await page.waitForSelector('.b-saved-pick select');
    expect(await page.$eval('.b-saved-pick select', s => s.value)).toBe('kept');
    expect((await shownIn(page)).classes[0].subclass).toBe(now);
    expect(await page.$eval('#character-builder .sheet', s => s.textContent)).toContain(now);
    expect(errors).toEqual([]);
  } finally { await close(); }
});
