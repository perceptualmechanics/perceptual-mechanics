// Unit tests for the classes as they're typed and taken away: a level that
// isn't a whole number still builds, and a class removed leaves nothing.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';
import { blank, dropChoices, classChoices } from '../../src/euphonia/euphonia.build.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);

test.each([[2.5, 2], [0.5, 1], [20.5, 20]])('a level of %s is built as %s, and said', (typed, built) => {
  const got = character(book, { ...blank(), classes: [{ class: 'Wizard', level: typed, subclass: '' }] });
  expect(got.level).toBe(built);
  expect(got.problems.some(p => /a level of 1 or more/.test(p.message))).toBe(true);
});

test('a class removed takes its Hit Die rolls, and no other\'s', () => {
  const state = { ...blank(), hp: { method: 'Rolled', rolls: { 'Wizard 2': 4, 'Fighter 1': 9 } } };
  dropChoices(state, classChoices('Wizard'));
  expect(state.hp).toEqual({ method: 'Rolled', rolls: { 'Fighter 1': 9 } });
});
