// Unit tests for how a class's or a background's starting equipment is read
// (packagesOf in src/euphonia/euphonia.character.js): what an item says of
// itself in brackets stays with it, whatever words are in them.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook } from '../../src/euphonia/euphonia.character.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);
// Whether every bracket opened is closed, in order.
const balanced = text => {
  let open = 0;
  for (const c of text) { open += { '(': 1, ')': -1 }[c] ?? 0; if (open < 0) return false; }
  return open === 0;
};

describe('starting equipment', () => {
  const givers = [...book.classes, ...book.backgrounds];
  test.each(givers.map(g => [g.name, g]))('the %s\'s items keep their brackets whole', (_, g) => {
    const items = g.packages.flatMap(p => p.items);
    expect(items.length).toBeGreaterThan(0);
    expect(items.filter(i => !balanced(i))).toEqual([]);
  });

  test('a book of charms and receipts is one book', () => {
    expect(book.backgrounds.find(b => b.name === 'Cunning Folk').packages[0].items).toContain('Book (charms and receipts)');
  });
});
