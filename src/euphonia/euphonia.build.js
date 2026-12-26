// A character as the builder holds it, and as the address carries it.
export const PARAM = 'c';
export const blank = () => ({ name: '', species: '', option: '', size: '', background: '', increases: {}, method: 'standard', base: {}, classes: [{ class: '', level: 1, subclass: '' }], skills: {}, improvements: {}, originFeats: {}, featLists: {}, spells: {}, homeland: '', market: '', styles: {}, expertise: {}, options: {}, optionArts: {}, languages: {} });

// Its choices as JSON, base64url.
export const encode = state => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(state)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function decode(code) {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const state = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    return state && typeof state === 'object' && Array.isArray(state.classes) ? { ...blank(), ...state } : null;
  } catch { return null; }
}
// The character without the choices something it left made. Each choice is
// kept under the key of what asked for it (a class's "Physician", a feature's
// "Physician 6 Font-Touched", a subclass feature's "Bard 3 Bonus
// Proficiencies"), and a class or subclass left or removed must take its
// choices with it: kept, they rode in the address and the saved character,
// and the pickers that count what's held elsewhere showed them as the
// character's own. A class's Hit Die rolls are kept the same way, a level
// deeper. `owned(key)` says which are its. Changes `state` in place,
// as the builder's edits do.
export function dropChoices(state, owned) {
  for (const value of [...Object.values(state), state.hp?.rolls]) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    for (const key of Object.keys(value)) if (owned(key)) delete value[key];
  }
}
// A class's choices: every key its name begins.
export const classChoices = name => key => Boolean(name) && (key === name || key.startsWith(`${name} `));
// A subclass's: its features' keys, as the engine keys a feature's choices.
export const subclassChoices = (className, subclass) => key => Boolean(subclass) && subclass.features.some(f => key === `${className} ${f.level} ${f.name}`);
// A choice's options: every one it offers, each marked held where the
// character has it from elsewhere and didn't take it here.
export const choiceOptions = (from, chosen, held) => from.map(value => ({ value, held: !chosen.includes(value) && held(value) }));
// Where in the books a class or subclass of Euphonia's stands, as the export
// marks it (`place`): the main chapters, Life on the Border or The Classes'
// appendix. The menus group by it, in that order, each group labelled; until
// every one carries a place, they stay as one group, unsorted.
export const PLACES = [
  ['chapter', noun => `Euphonia’s core ${noun}`],
  ['border', noun => `${noun[0].toUpperCase()}${noun.slice(1)} from Life on the Border`],
  ['appendix', noun => `Euphonia’s additional ${noun}`],
];
export const placeGroups = (list, noun) => (list.every(x => PLACES.some(([p]) => p === x.place))
  ? PLACES.map(([p, label]) => [label(noun), list.filter(x => x.place === p)]).filter(([, l]) => l.length)
  : list.length ? [[`Euphonia’s ${noun}`, list]] : []);
// The book's "Your First Fight" boxes a finished character is shown: its
// classes', and a subclass's own for that subclass, each from the level it's
// written at. One stands open through the SRD's first tier of play (levels 1
// to 4), and is folded after it. A class the book prints none for has none.
const FIRST_TIER = 4;
export const firstFights = (book, result) => (result.problems.length ? [] : result.classes.flatMap(({ class: name, subclass, level }) => {
  const rules = book.classNamed(name);
  return [rules, rules.subclasses.find(x => x.name === subclass)].map(x => x?.first_fight).filter(f => f && level >= f.level)
    .map(f => ({ ...f, class: name, open: level <= FIRST_TIER }));
}));
export const builderLink = state => `/euphonia/?${PARAM}=${encode(state)}#builder`;
