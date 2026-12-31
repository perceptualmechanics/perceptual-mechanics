// The shared roller (src/euphonia/euphonia.roll.js), with the dice fixed: what
// each roll comes to, what the page says of it, and the line Roll20 reads. Then
// every attack of every ready-made character, held to a formula that parses.
import { readFileSync } from 'node:fs';
import { describe, test, expect } from 'vitest';
import { check, critical, d20, damageCell, damageOf, bonusCell, forRoll20, harm, thrown, toHit } from '../../src/euphonia/euphonia.roll.js';
import { character, rulebook } from '../../src/euphonia/euphonia.character.js';
import { projectFiles } from '../../scripts/project-files.mjs';

// Dice that fall as told, in order.
const falls = (...dice) => ({ throwDie: () => dice.shift() });
const sword = { bonus: 5, damage: '1d8 + 3 Slashing', criticalFrom: 20 };

describe('a d20', () => {
  test('one die, and the bonus', () => expect(check(5, falls(13))).toMatchObject({ formula: '1d20+5', total: 18, text: '13 on the die, +5.' }));
  test('with Advantage, the higher of two, both shown', () => expect(check(5, { way: 'advantage', ...falls(4, 13) })).toMatchObject({ formula: '2d20kh1+5', total: 18, text: '13 on the die (Advantage: 4 and 13), +5.' }));
  test('with Disadvantage, the lower', () => expect(check(5, { way: 'disadvantage', ...falls(4, 13) })).toMatchObject({ formula: '2d20kl1+5', total: 9, text: '4 on the die (Disadvantage: 4 and 13), +5.' }));
  // The page writes a true minus sign; Roll20 needs a hyphen.
  test('a negative modifier', () => {
    expect(check(-1, falls(1))).toMatchObject({ formula: '1d20-1', total: 0, text: '1 on the die, −1.' });
    expect(forRoll20('Athletics', [d20(-1)])).toBe('Athletics: [[1d20-1]]');
  });
  test('nothing added', () => expect(d20(0)).toBe('1d20+0'));
});

describe('an attack', () => {
  test('a 20 is a Critical Hit', () => expect(toHit(sword, falls(20))).toMatchObject({ total: 25, critical: true, misses: false, text: 'to hit: 20 on the die, +5. **Critical Hit:** 2d8 + 3 Slashing.' }));
  test('a 1 misses', () => expect(toHit(sword, falls(1))).toMatchObject({ total: 6, critical: false, misses: true, text: 'to hit: 1 on the die, +5. It misses.' }));
  test('a 19 is one if it lands, for a Champion', () => expect(toHit({ ...sword, criticalFrom: 19 }, falls(19))).toMatchObject({ critical: true, text: 'to hit: 19 on the die, +5. **Critical Hit** if it lands: 2d8 + 3 Slashing.' }));
  test('and a plain hit for anyone else', () => expect(toHit(sword, falls(19))).toMatchObject({ critical: false, text: 'to hit: 19 on the die, +5. 1d8 + 3 Slashing if it lands.' }));
  test('the die that counts settles it', () => {
    expect(toHit(sword, { way: 'disadvantage', ...falls(20, 7) })).toMatchObject({ critical: false, total: 12 });
    expect(toHit(sword, { way: 'advantage', ...falls(1, 20) })).toMatchObject({ critical: true, misses: false });
  });
  test('a versatile weapon says both its damages', () => expect(toHit({ ...sword, versatile: '1d10 + 3 Slashing' }, falls(20)).text).toBe('to hit: 20 on the die, +5. **Critical Hit:** 2d8 + 3 Slashing, or 2d10 + 3 Slashing two-handed.'));
  test('one whose damage can\'t be read says only the roll', () => {
    expect(toHit({ ...sword, damage: null }, falls(9)).text).toBe('to hit: 9 on the die, +5.');
    expect(toHit({ ...sword, damage: null }, falls(20)).text).toBe('to hit: 20 on the die, +5. **Critical Hit.**');
  });
});

describe('damage', () => {
  test('its dice, and what is added', () => expect(harm('1d8 + 3 Slashing', falls(4))).toMatchObject({ formula: '1d8+3', total: 7, text: 'Slashing damage: 4 on the die, +3.' }));
  test('of a Critical Hit: the dice twice, the rest once', () => expect(harm('2d6 + 3 Slashing', { critical: true, ...falls(1, 2, 3, 4) })).toMatchObject({ formula: '4d6+3', total: 13, text: 'Slashing damage from a Critical Hit: 1, 2, 3 and 4 on the dice, +3.' }));
  test('with no dice, dealt as it is', () => {
    expect(harm('3 Bludgeoning')).toMatchObject({ formula: '3', total: 3, text: 'Bludgeoning damage.' });
    expect(critical('3 Bludgeoning')).toBe('3 Bludgeoning');
  });
  test('never less than nothing', () => expect(harm('1d4 − 2 Piercing', falls(1))).toMatchObject({ formula: '1d4-2', total: 0 }));
  test('a kind the player or the spell sets', () => {
    expect(harm('1d8 of the chosen type', falls(5)).text).toBe('damage of the chosen type: 5 on the die.');
    expect(harm('1d10 + 2 Force, or as the spell gives', falls(5)).text).toBe('Force damage, or as the spell gives: 5 on the die, +2.');
  });
  test('with no number yet, none', () => expect(damageOf('— Bludgeoning')).toBeNull());
});

test('a formula that isn\'t one is refused', () => expect(() => thrown('1d8 + 3')).toThrow());

describe('a ready-made sheet\'s cells', () => {
  test.each([['+4', 4], ['−1', -1], ['+0', 0], ['—', null], ['DC 13 CON', null], ['+1d6', null], ['+9, 1d6 + 5', null]])('the bonus "%s"', (text, bonus) => expect(bonusCell(text)).toBe(bonus));
  test.each([
    ['1d4 + 2 Piercing', { damage: '1d4 + 2 Piercing', riders: [] }], ['4d6 Fire', { damage: '4d6 Fire', riders: [] }], ['5 Force', { damage: '5 Force', riders: [] }],
    ['1d12 + 3 Slashing (+2 raging)', { damage: '1d12 + 3 Slashing', riders: ['+2 raging'] }], ['1d6 + 3 Piercing, + Cold Iron as above', { damage: '1d6 + 3 Piercing', riders: ['+ Cold Iron as above'] }],
    ['Grappled', null], ['Speed 0, no Reactions', null], ['+1d6 Force (+2d6 Lioness)', null], ['1d8 + 3 Necrotic or Radiant (half on a success), or heal 1d8 + 3', null],
  ])('the damage "%s"', (text, read) => expect(damageCell(text)).toEqual(read));
});

describe('every ready-made character', () => {
  const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
  const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data), roster = data('reading').data.roster;
  const attacks = roster.flatMap(p => character(book, p.build).attacks.map(a => ({ who: p.name, ...a })));
  test('has attacks, each a formula that parses, and a Critical Hit\'s', () => {
    expect(new Set(attacks.map(a => a.who)).size).toBe(roster.length);
    for (const a of attacks) for (const text of [a.damage, a.versatile].filter(Boolean)) for (const x of [text, critical(text)]) expect(() => thrown(damageOf(x).formula), `${a.who}: ${a.name}, ${x}`).not.toThrow();
    for (const a of attacks) if (!a.save) expect(() => thrown(d20(a.bonus)), `${a.who}: ${a.name}`).not.toThrow();
  });
  // What Roll20 would take for a macro, a query, an attribute or another roll.
  test('has names Roll20 prints as they are', () => expect(attacks.filter(a => /[[\]{}@%#&|]|^[/!]/.test(a.name)).map(a => a.name)).toEqual([]));
  // Their sheets say no critical range in the table, so the pop-up takes a 20.
  test('has no wider critical range on a sheet with an Attacks table', () => {
    const root = new URL('../../', import.meta.url), sheets = projectFiles(root, 'public/euphonia/sheets/').filter(f => f.endsWith('.html')).map(f => readFileSync(new URL(`public/euphonia/sheets/${f}`, root), 'utf8')).filter(t => t.includes('<th>Hit / DC</th>'));
    expect(sheets.length).toBeGreaterThan(0);
    expect(sheets.filter(t => /Improved Critical|Critical Hit on a roll/.test(t))).toEqual([]);
  });
});
