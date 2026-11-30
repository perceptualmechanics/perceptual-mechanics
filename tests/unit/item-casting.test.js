// Unit tests for magic items that raise a caster's spell attacks and save
// DCs (the casting boosts in src/euphonia/euphonia.character.js). The book
// words the same rule two ways, "spell attack bonus" (the Doctor's Coat)
// and "spell attack modifier" (Walker's Strides); a sheet must count both,
// as the book's PDF sheets do.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const items = data('items').data;
const RAISE = /[^.\n]*spell save DC and spell attack \w+ each increase by (\d+)\.?/;
const bookWith = list => rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), list);
// The book as it is, and as it would be without one item's raise.
const without = name => bookWith({ ...items, items: items.items.map(i => (i.name === name ? { ...i, text: i.text.replace(RAISE, '') } : i)) });

// One of the Reading's people of a class at level 17, when the class's gear
// brings the item, and the casting their sheet works out from a book.
const roster = data('reading').data.roster;
const casting = (book, cls) => {
  const person = roster.find(p => p.build.classes.some(c => c.class === cls));
  const state = { ...person.build, classes: person.build.classes.map(c => ({ ...c, level: 17 })) };
  return character(book, state).spellcasting.find(s => s.class === cls);
};

describe('items that raise spell attacks and save DCs', () => {
  for (const [cls, name] of [['Physician', "Doctor's Coat"], ['Revelator', "Walker's Strides"]]) {
    test(`a ${cls} at level 17 counts what the ${name} raises, however it's worded`, () => {
      const n = +items.items.find(i => i.name === name).text.match(RAISE)[1];
      const got = casting(bookWith(items), cls), apart = casting(without(name), cls);
      expect(got.items).toContain(name);
      expect([got.attack - apart.attack, got.dc - apart.dc]).toEqual([n, n]);
    });
  }
});
