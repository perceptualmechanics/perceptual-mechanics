// What a character has chosen, a line to each of the builder's chapters: the
// line a chapter folded shut on a phone says (euphonia.builder.js). A
// chapter with nothing chosen in it says so.
const names = list => [...new Set(list.flat(Infinity).filter(Boolean).map(x => x.name ?? x))].join(', ');
const picked = choices => choices.map(c => c.chosen);

// The languages a character speaks, as the sheet says them too.
export const languages = result => result.languageChoices.flatMap(c => [...(c.key === 'Common' ? c.chosen.map(n => `${n} (vernacular)`) : c.chosen), ...c.given]).join(', ');
// Each class at its level, as the sheet's head has them.
export const classLine = result => result.classes.map(c => `${c.class} ${c.level}${c.subclass ? ` (${c.subclass})` : ''}`).join(' / ');
export const speciesLine = result => (result.species ? `${result.species.name}${result.option ? ` (${result.option})` : ''}` : '');

const LINES = {
  Name: (r, state) => state.name.trim(),
  Class: classLine,
  Species: speciesLine,
  Background: r => r.background?.name,
  'Ability scores': r => r.saves.map(({ ability }) => `${ability.slice(0, 3)} ${r.scores[ability]}`).join(', '),
  Homeland: (r, state) => state.homeland,
  Languages: languages,
  'Class choices': r => names([
    ...picked([r.kindChoices, r.swapChoices, r.pickChoices, r.revelationChoices, r.walkedChoices, r.spellSetChoices, r.formChoices, r.saveChoices, r.weaponChoices, r.masteryChoices].flat()),
    ...r.optionChoices.map(o => o.taken)]),
  Skills: r => names(r.skills.filter(s => s.proficient)),
  Tools: r => names(r.tools),
  Feats: r => names(r.feats.map(f => f.feat)),
  Spells: r => names(r.spellChoices.map(c => [c.given, c.always, c.chosen])),
  'Starting equipment': r => names(r.equipment.kits.map(k => k.items)),
  Gear: r => names([r.armor, r.shield && 'Shield', r.equipment.magicItems.map(m => m.item)]),
  'Hit points': r => `${r.hp}, ${r.hpMethod.toLowerCase()}`,
};
export const chosenIn = (title, result, state) => LINES[title](result, state) || 'Nothing chosen';
