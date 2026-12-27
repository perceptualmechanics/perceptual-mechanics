// The rooftop's gate, seen to fail for each thing it holds: the game and the
// book playing the same numbers, the same choices, in lines that state none.
import { describe, test, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { euphoniaFiles } from '../../scripts/verify-euphonia.mjs';
import { rooftopRules, rooftopWords } from '../../scripts/rooftop.js';
import { verifyEuphoniaRooftop } from '../../scripts/verify-euphonia-rooftop.mjs';

vi.spyOn(console, 'error').mockImplementation(() => {});
const files = euphoniaFiles();
const run = ({ book = t => t, words = () => {} } = {}) => {
  const roof = JSON.parse(book(JSON.stringify(files.rooftop))), w = rooftopWords();
  words(w);
  return verifyEuphoniaRooftop({ files: { ...files, rooftop: roof }, words: w }).errors;
};
// Changes the one place the book says something, and says so if it's gone.
const swap = (from, to) => t => { expect(t.split(from).length).toBe(2); return t.replace(from, to); };

describe('the rooftop against the book', () => {
  test('the book as it is passes, with the numbers it prints', () => {
    expect(run()).toEqual([]);
    expect(rooftopRules(files.rooftop.data).rules).toEqual({
      'you': { hp: 10, ac: 14, first: 3, hit: 5, die: 6, harm: 3 }, 'him': { hp: 11, ac: 12, first: 1, hit: 3, die: 6, harm: 1 },
      'rooftop-1': { add: 5, need: 10 }, 'rooftop-4': { add: 5, need: 15 },
    });
  });
  test.each([
    ['a number said two ways', { book: swap('Armor Class **14**', 'Armor Class **15**') }, /you\.ac: the book says 15, and 14/],
    ['a number no longer said', { book: swap('He has **11.**', 'He has eleven.') }, /him\.hp: step 3 no longer says it/],
    ['a choice the game lacks', { book: swap('**To jump,** go to **1.**', '**To jump,** go to **2.**') }, /the opening: the book goes to 2, 3, the game to 1, 3/],
    ['a screen nothing leads to', { words: w => { delete w.screens['rooftop-5'].choices['rooftop-2-read']; } }, /rooftop-2-read: no choice leads to it/],
    ['a line with a number of its own', { words: w => { w.fight.youWon = 'You won 11 to 0.'; } }, /fight\.youWon: a number of its own/],
    ['a line nothing fills', { words: w => { w.fight.run['rooftop-4'] = 'Run, with {hp} left'; } }, /nothing fills \{hp\}/],
    ['a name the site may not print', { words: w => { w.screens['rooftop-6-up'].title = files.rules.banned[0]; } }, /banned word 1/],
  ])('%s fails', (_, change, says) => {
    expect(run(change).join('\n')).toMatch(says);
  });
});

// The covers' three colours, whatever the theme; gold only where there is light.
test('the picture is drawn in black, bone and gold', () => {
  const svg = readFileSync(new URL('../../src/euphonia/euphonia.rooftop.svg', import.meta.url), 'utf8');
  expect([...new Set([...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map(m => m[1]))].sort()).toEqual(['#0a0a0a', '#d8c79a', '#f0b43c', 'none']);
  expect(svg.match(/#f0b43c/g).length).toBe(4);
});
