// Unit tests for the Gaming Sets the builder offers (gamingSetsOf and the
// tool choices in src/euphonia/euphonia.character.js). The book's Games of
// 1668 lists the kinds of game a character may own, each with the names it
// also goes by; a set of any of them costs what the core rules' set it plays
// as does.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';

// The real data, exactly as the site loads it.
const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const characters = data('characters'), games = characters.data.gaming_sets;
const book = rulebook(data('srd'), data('classes'), characters, data('subclasses'), data('items').data);

// One of the Reading's people whose build chooses a Gaming Set, and that
// choice's key, so a test can swap in another game.
const person = data('reading').data.roster.find(p => Object.values(p.build.tools ?? {}).flat().some(t => t.startsWith('Gaming Set (')));
const [key] = Object.entries(person.build.tools).find(([, list]) => list.some(t => t.startsWith('Gaming Set (')));
const choosing = name => ({ ...person.build, tools: { ...person.build.tools, [key]: [name] } });
const toolsOf = state => character(book, state).tools.map(t => t.name);
const costOf = name => book.catalog.find(c => c.name === `Gaming Set (${name})`)?.cost;

describe('Gaming Sets from Games of 1668', () => {
  test('every name the book accepts is a Gaming Set the builder knows', () => {
    const known = book.tools.find(t => t.name === 'Gaming Set').variants;
    for (const name of games.accept) expect(known.map(k => k.normalize('NFC').toLowerCase())).toContain(name.normalize('NFC').toLowerCase());
    expect(known).toHaveLength(games.accept.length);
  });

  test('each kind, and every name it also goes by, costs what the set it plays as costs', () => {
    for (const k of games.kinds) for (const name of [k.name, ...k.also.map(a => a.name)]) expect([name, costOf(name)]).toEqual([name, costOf(games.srd.find(g => g.name === k.as).name)]);
  });

  test('a build may choose a game by any of its names, and the sheet names it so', () => {
    const named = games.kinds.find(k => k.also.length).also[0].name;
    expect(toolsOf(choosing(`Gaming Set (${named})`))).toContain(`Gaming Set (${named})`);
  });

  test('a name matches whatever its case and accents', () => {
    const accented = games.accept.find(n => n.normalize('NFD') !== n);
    const plain = accented.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
    expect(toolsOf(choosing(`Gaming Set (${plain})`))).toContain(`Gaming Set (${accented})`);
  });

  test('the core rules\' four still load, as older builds name them', () => {
    // The SRD spells one "Three-dragon ante"; builds made before may too.
    for (const name of ['Dice', 'Dragonchess', 'Playing cards', 'Three-dragon ante']) {
      const got = toolsOf(choosing(`Gaming Set (${name})`)).filter(t => t.startsWith('Gaming Set ('));
      expect(got.map(t => t.toLowerCase())).toContain(`gaming set (${name.toLowerCase()})`);
    }
  });

  test('the book\'s accept list and its kinds must agree', () => {
    const broken = { ...characters, data: { ...characters.data, gaming_sets: { ...games, accept: [...games.accept, 'tlachtli'] } } };
    expect(() => rulebook(data('srd'), data('classes'), broken, data('subclasses'), data('items').data)).toThrow(/tlachtli/);
  });
});
