// What a character carries, on the sheet: money (coin and paper), the weight
// of it all, and magic items, each checked against what the engine works out
// for the same build. Plus a class choice that swaps cantrips in (the
// Physician's Immortalist and its Attuned Energy).
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { rules as rulesFor, stateOf, link } from './rules.js';

// The level 20 Revelator: rich enough to carry paper money and a full set of
// magic items. (A starting character's gold is its kit's plus its level's.)
const revelator = stateOf(readFileSync(new URL('../fixtures/revelator-20.url', import.meta.url), 'utf8').trim());
const rich = rulesFor(revelator), gear = rich.equipment;
const gp = n => `${n.toLocaleString('en')} GP`; // 19250 → "19,250 GP", as the sheet writes it

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('gear and money on a %s', (_, size) => {
  let page, errors, close;
  // The text of the sheet's Equipment entry whose label (dt) matches `label`.
  const entry = label => page.evaluate(l => {
    const dt = [...document.querySelectorAll('[aria-labelledby=sheet-equipment] dt')].find(d => d.textContent === l);
    return dt?.nextElementSibling?.textContent ?? null;
  }, label);

  beforeAll(async () => {
    ({ page, errors, close } = await open(link(revelator), size));
    await page.waitForSelector('[aria-labelledby=sheet-equipment] dt');
  });
  afterAll(() => close());

  test('money: the coin carried and the rest on paper, as the rules divide it', async () => {
    // A high-level character's wealth is mostly a bill of exchange: the coin
    // is only what their kits held, so nobody hauls 19,000 gold pieces.
    const money = await entry('Money');
    // \b is a word boundary: "in coin" must end there, so "in coins" won't do.
    expect(money).toMatch(new RegExp(`${gp(gear.coin)} in coin\\b`));
    expect(money).toMatch(new RegExp(`${gp(gear.paper)} on paper\\b`));
  });

  test('weight: the coin\'s share and what can be carried, from the rules', async () => {
    const weight = await entry('Weight carried');
    expect(weight).toContain(`${rich.load.coins} lb. of it coin`);
    expect(weight).toContain(`of the ${rich.load.carry} lb. you can carry`);
  });

  test('magic items: every item the rules assign, and the empty slots left for the DM', async () => {
    const got = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.sheet h4')].find(x => x.textContent === 'Magic items');
      return { items: [...h.nextElementSibling.querySelectorAll('summary')].map(s => s.textContent), dm: h.nextElementSibling.nextElementSibling?.textContent ?? '' };
    });
    // Each reads "<rarity>: <name>…", and says whether it's attuned or only
    // carried (a character can attune to so many at a time).
    const assigned = gear.magicItems.filter(m => m.item);
    expect(got.items).toHaveLength(assigned.length);
    for (const m of assigned) {
      const line = got.items.find(s => s.startsWith(`${m.rarity}: ${m.item.name}`));
      expect(line, m.item.name).toBeDefined();
      if (m.item.attunement) expect(line).toContain(rich.unattuned.includes(m.item.name) ? 'carried, not attuned' : '; attuned');
    }
    // "Left for the DM: 2 Common, 3 Uncommon, …", one count per rarity.
    const left = gear.magicItems.filter(m => !m.item).map(m => m.rarity);
    for (const rarity of new Set(left)) expect(got.dm).toContain(`${left.filter(r => r === rarity).length} ${rarity}`);
  });

  test('no script errors', () => expect(errors).toEqual([]));
});

// The Immortalist's Attuned Energy: a cantrip picked from a list, each option
// labelled with its energy, the choice asked for until made.
const immortalist = { name: 'Test', species: 'Human', size: 'Medium', background: 'Soldier', classes: [{ class: 'Physician', level: 10, subclass: 'Immortalist' }] };
const swaps = rulesFor(immortalist).swapChoices.filter(c => c.key.startsWith('Attuned Energy'));

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('a cantrip swap on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open(link(immortalist), size));
    await page.waitForSelector('[data-key="swap-Attuned Energy 0"]');
  });
  afterAll(() => close());

  test('a dropdown for each pick, options named with their energy, nothing chosen yet', async () => {
    const got = await page.evaluate(() => {
      const all = [...document.querySelectorAll('[data-key^="swap-Attuned Energy"]')], first = all[0];
      return { picks: all.length, options: [...first.options].map(o => o.textContent), value: first.value, problem: document.getElementById(first.getAttribute('aria-describedby'))?.textContent ?? '' };
    });
    expect(got.picks).toBe(swaps.length);
    const [cantrip, energy] = Object.entries(swaps[0].from)[0];      // e.g. Fire Bolt, Fire
    expect(got.options).toContain(`${cantrip} (${energy})`);
    expect(got.value).toBe('');
    expect(got.problem).toMatch(/Choose a cantrip/);
  });

  test('picking one puts it on the sheet', async () => {
    const pick = swaps[0].offered.at(-1);
    await page.select('[data-key="swap-Attuned Energy 0"]', pick);
    await page.waitForFunction(name => document.querySelector('#character-builder .sheet').textContent.includes(name), {}, pick);
  });

  test('axe finds no problems', async () => expect(await axe(page, '#character-builder')).toEqual([]));
  test('no script errors', () => expect(errors).toEqual([]));
});
