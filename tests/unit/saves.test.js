// Unit tests for the characters kept on a device (src/euphonia/euphonia.saves.js)
// where what is kept is damaged, or the device refuses: nothing that can't be
// read is written over, and every character that can be is kept.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { blank, decode, encode } from '../../src/euphonia/euphonia.build.js';
import { openSaves } from '../../src/euphonia/euphonia.saves.js';

const LIST = 'pm-euphonia-saved';
const device = (kept = {}, full = () => false) => {
  const m = new Map(Object.entries(kept));
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (full(k)) throw new Error('full'); m.set(k, v); }, removeItem: k => m.delete(k) };
};
// A name with braces and quotes in it, which the reading of a cut list meets.
const [ana, bo] = ['Ana', 'Bo "{the}" Odd'].map((name, i) => ({ id: `c${i}`, name, code: encode({ ...blank(), name }) }));
const whole = JSON.stringify({ list: [ana, bo], open: 'c1', shown: bo.code });
const aside = store => [...store.m].filter(([k]) => k.startsWith('pm-euphonia-damaged:')).map(([, v]) => v);

describe('saved characters', () => {
  test('sound ones are left exactly as they are', () => {
    const store = device({ [LIST]: whole }), saves = openSaves(store);
    expect([saves.list(), saves.missing(), aside(store), store.m.get(LIST)]).toEqual([[ana, bo], false, [], whole]);
  });

  test.each([
    ['a list that is null', '{"list":null}', []],
    ['words that aren\'t a list', 'not json', []],
    ['one entry that isn\'t a character', JSON.stringify({ list: [ana, null, { id: 'x', code: 'junk' }, bo], open: 'c1' }), [ana, bo]],
    ['a list cut short', whole.slice(0, whole.indexOf('"open"') - 2), [ana, bo]],
    ['a list cut inside its second', whole.slice(0, whole.indexOf('Odd')), [ana]],
  ])('%s is set aside as it stood, and the rest kept', (_, damaged, kept) => {
    const store = device({ [LIST]: damaged }), saves = openSaves(store);
    expect([saves.ok, saves.list(), aside(store)]).toEqual([true, kept, [damaged]]);
    // Told once, whichever part of the page opened them first.
    const again = openSaves(store);
    expect([again.missing(), again.missing(), openSaves(store).missing(), aside(store)]).toEqual([true, false, false, [damaged]]);
    saves.put(null, 'New', ana.code);
    expect(openSaves(store).list()).toHaveLength(kept.length + 1);
  });

  test('a device with no room to set it aside keeps what it holds', () => {
    const store = device({ [LIST]: '{"list":null}' }, k => !k.endsWith(':test')), saves = openSaves(store);
    saves.put(null, 'Ana', ana.code);
    expect([saves.ok, saves.list().map(c => c.code), store.m.get(LIST)]).toEqual([false, [ana.code], '{"list":null}']);
  });

  test('a device that fills up says so, and the page goes on with what it had', () => {
    let full = false;
    const store = device({ [LIST]: whole }, () => full), saves = openSaves(store);
    full = true;
    saves.put(null, 'New', ana.code);
    expect([saves.ok, saves.list().length, store.m.get(LIST)]).toEqual([false, 3, whole]);
  });

  test('a build with a choice of the wrong kind is read without it', () => {
    const bent = encode({ ...blank(), name: 7, skills: null, homeland: 'Mutapa' });
    expect(decode(bent)).toEqual({ ...blank(), homeland: 'Mutapa' });
  });
});
