// Unit tests for the options a class's feature counts out (the Sorcerer's
// Metamagic, the Warlock's invocations, the Courtier's accomplishments; the
// optionChoices of src/euphonia/euphonia.character.js): none is asked for
// before the level of the feature that gives it.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';
import { blank } from '../../src/euphonia/euphonia.build.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);
const at = (name, level) => character(book, { ...blank(), classes: [{ class: name, level, subclass: '' }] });
const asked = (name, level) => at(name, level).optionChoices.find(o => o.class === name)?.count ?? 0;

describe('options a class counts out', () => {
  test('each class with options is asked for none before its feature, and some from it', () => {
    const counted = book.classes.filter(c => c.choices);
    expect(counted.map(c => c.name)).toEqual(expect.arrayContaining(['Sorcerer', 'Warlock', 'Courtier']));
    for (const c of counted) {
      const from = c.features.find(f => f.name === c.choices.feature).level;
      if (from > 1) expect(asked(c.name, from - 1), `${c.name} ${from - 1}`).toBe(0);
      expect(asked(c.name, from), `${c.name} ${from}`).toBeGreaterThan(0);
    }
  });

  test('a level 1 Sorcerer has nothing open for Metamagic', () => {
    expect(at('Sorcerer', 1).problems.filter(p => p.field.startsWith('option:'))).toEqual([]);
    expect(asked('Sorcerer', 2)).toBe(2);
  });
});
