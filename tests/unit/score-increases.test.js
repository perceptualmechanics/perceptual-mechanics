// Unit tests for the class features that raise ability scores themselves (the
// Barbarian's Primal Champion, the Monk's Body and Mind, the Counsellor's
// Checkmate): the scores, and what's worked out from them, at level 20.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';
import { blank } from '../../src/euphonia/euphonia.build.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);
const SCORES = { Strength: 16, Dexterity: 14, Constitution: 14, Intelligence: 17, Wisdom: 12, Charisma: 10 };
const at = (name, level, base = SCORES) => character(book, { ...blank(), method: 'rolled', base, classes: [{ class: name, level, subclass: '' }] });
const raised = (name, level, base = SCORES) => Object.fromEntries(Object.entries(at(name, level, base).scores).filter(([a, v]) => v !== base[a]));

describe('features that raise ability scores', () => {
  test('each raises the scores its sentence names, at its own level and not before', () => {
    for (const [name, want] of [['Barbarian', { Strength: 20, Constitution: 18 }], ['Monk', { Dexterity: 18, Wisdom: 16 }], ['Counsellor', { Intelligence: 19 }]]) {
      expect(raised(name, 19), `${name} 19`).toEqual({});
      expect(raised(name, 20), `${name} 20`).toEqual(want);
    }
  });

  test('every feature in the books that raises a score is read', () => {
    const says = c => c.features.filter(f => /\bscores? increases? by \d/.test(f.text));
    expect(book.classes.filter(c => says(c).length).map(c => c.name).sort()).toEqual(['Barbarian', 'Counsellor', 'Monk']);
    for (const c of book.classes) for (const f of says(c)) expect(at(c.name, 20).read, c.name).toContain(`${c.name} ${f.level} ${f.name}`);
  });

  test('a raise stops at the maximum its sentence sets, and never lowers a score', () => {
    expect(at('Barbarian', 20, { ...SCORES, Strength: 23 }).scores.Strength).toBe(25);
    expect(at('Barbarian', 20, { ...SCORES, Strength: 27 }).scores.Strength).toBe(27);
  });

  test("a Barbarian's hit points at 20 count the Constitution it has by then", () => {
    // 12, then 19 levels of 7, and +4 at every level (Constitution 18).
    expect(at('Barbarian', 20).hp).toBe(12 + 19 * 7 + 20 * 4);
  });
});
