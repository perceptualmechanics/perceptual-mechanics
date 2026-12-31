// The lowest number on the die that scores a Critical Hit, on each attack
// (src/euphonia/euphonia.character.js): a 20, and lower for a Champion's
// weapons and Unarmed Strikes.
import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { character, rulebook } from '../../src/euphonia/euphonia.character.js';
import { blank } from '../../src/euphonia/euphonia.build.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);
const SCORES = { Strength: 15, Dexterity: 14, Constitution: 13, Intelligence: 12, Wisdom: 10, Charisma: 8 };
const attacks = (name, level, subclass = '') => character(book, { ...blank(), method: 'rolled', base: SCORES, classes: [{ class: name, level, subclass }] }).attacks;
const lowest = got => [...new Set(got.map(a => a.criticalFrom))];

test.each([[2, 20], [3, 19], [14, 19], [15, 18]])('a level %i Champion\'s strikes score one from a %i', (level, from) => {
  const got = attacks('Fighter', level, 'Champion');
  expect(new Set(got.map(a => a.kind))).toEqual(new Set(['weapon', 'unarmed']));
  expect(lowest(got)).toEqual([from]);
});
test('no other Fighter\'s do', () => expect(lowest(attacks('Fighter', 3))).toEqual([20]));
// The Ballistician's 19 counts only "against a creature you're studying", so
// it is no standing fact of the attack.
test('one that asks for more than the roll isn\'t counted', () => expect(lowest(attacks('Natural Philosopher', 20, 'Ballistician'))).toEqual([20]));
