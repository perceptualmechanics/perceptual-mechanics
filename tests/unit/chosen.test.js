// The line a folded chapter of the builder says, for every person in the
// Reading: what they chose, never a gap or an object's own name for itself.
import { test, expect } from 'vitest';
import { chosenIn } from '../../src/euphonia/euphonia.chosen.js';
import { blank } from '../../src/euphonia/euphonia.build.js';
import { data, rules } from '../browser/rules.js';

const TITLES = ['Name', 'Class', 'Species', 'Background', 'Ability scores', 'Homeland', 'Languages', 'Class choices', 'Skills', 'Tools', 'Feats', 'Spells', 'Starting equipment', 'Gear', 'Hit points'];
const people = data('reading').data.roster.filter(p => p.build);

test('every person has a line for every chapter, each in words', () => {
  expect(people.length).toBeGreaterThan(0);
  for (const p of people) {
    const state = { ...blank(), ...p.build }, result = rules(state);
    for (const title of TITLES) expect(chosenIn(title, result, state), `${p.id}, ${title}`).not.toMatch(/undefined|null|NaN|\[object/);
    expect(chosenIn('Class', result, state)).toContain(state.classes[0].class);
    expect(chosenIn('Background', result, state)).toBe(state.background);
  }
});

test('a chapter with nothing chosen says so', () => {
  expect(chosenIn('Homeland', rules(blank()), blank())).toBe('Nothing chosen');
});
