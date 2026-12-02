// The player's own level 1 character, as Your Own Character (The Reading in
// Full) builds it from the reading's answers: the class, the background and
// the people from the book's tables, then every choice the builder's engine
// still asks, answered from the book's defaults until it asks nothing more.
// The engine decides what's open; this only answers it.
import { fnv1a, answerKey, tally } from './euphonia.reading.js';

const norm = s => String(s).normalize('NFC').replace(/’/g, "'").toLowerCase();
// A choice's label names its feature: "Divine Order (Cleric 1)" is the
// class's divine_order pick, "Keen Senses (Elf)" the Elf's Keen Senses.
const featureOf = label => label.replace(/ \(.*$/, '');
const pickName = label => norm(featureOf(label)).replace(/\W+/g, '_');
// Python's string order, which the book sorts by.
const byPoints = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// The book's order for filling: the background's own, the species', the
// class's, then any feat's.
const SOURCES = ['background', 'species', 'class', 'feat'];

// The first `count` of `order` that `from` offers and the sheet doesn't hold;
// a default "that lists more than the choice takes is an order". Past the
// book's list, the choice's own order, so every choice is answered: where
// everything it offers is held, with one held (the engine counts it once).
function take(order, from, count, held = () => false) {
  const offered = new Map(from.map(x => [norm(x), x])), ranked = [...new Set([...order, ...from].map(x => offered.get(norm(x))).filter(v => v !== undefined))];
  return [...ranked.filter(v => !held(v)), ...ranked.filter(held)].slice(0, count);
}

// Steps 1 to 3: the class, the Heart's row of backgrounds, and the people
// and name, from the answers; `others` are the book's people the reveal
// shows, the first of whom gives the region if none was picked.
export function ownChoice(d, answers, others) {
  const own = d.own, w = tally(answers), lot = fnv1a(answerKey(d, answers));
  // The lot settles every tie and every pick, counting through a list from
  // the place it picks.
  const fromLot = list => { const at = lot % list.length; return [...list.slice(at), ...list.slice(0, at)]; };
  const best = (list, score) => fromLot(list).reduce((a, b) => (score(b) > score(a) ? b : a));
  const profile = best([...own.classes].sort((a, b) => byPoints(a.class, b.class)), c => c.traits.reduce((n, t) => n + (w[t] ?? 0), 0));
  const region = answers.map?.region ?? others[0].region, people = fromLot(own.regions[region])[0];
  return { profile, heart: best(own.backgrounds, r => w[r.heart] ?? 0), region, people, name: fromLot(people.names)[0] };
}

// deps: the rulebook and the engine (character, speciesOptions), and blank().
export const ownCharacter = (d, answers, others, deps) => ownBuild(d, ownChoice(d, answers, others), deps);

// Steps 2 to 5 for a choice: the background its class's order takes from the
// row, the scores, and every pick.
export function ownBuild(d, { profile, heart, region, people, name }, { book, character, speciesOptions, blank }) {
  const own = d.own, cls = profile.class, picks = own.picks[cls], order = picks.abilities;
  // What the class gives outright, as the engine reads it on a sheet of the
  // class alone, where every choice is still open; a background that gives
  // any of it again is passed over, so no proficiency comes twice.
  const alone = character(book, { ...blank(), classes: [{ class: cls, level: 1, subclass: '' }] });
  const outright = new Set([...alone.skills.filter(x => x.proficient), ...alone.tools].map(x => norm(x.name)));
  const clear = heart.options.filter(o => { const b = book.backgrounds.find(x => x.name === o.name); return ![...b.skills, b.tool].filter(Boolean).some(p => outright.has(norm(p))); });
  const background = clear.find(o => o.ability_scores.includes(order[0])) ?? clear.find(o => o.ability_scores.includes(order[1])) ?? clear[0];
  if (!background) throw new Error(`${cls}: every background in the ${heart.heart} row shares a proficiency the class gives`);
  const [plus2, plus1] = order.filter(a => background.ability_scores.includes(a));
  const array = [...book.standardArray].sort((a, b) => b - a);

  const state = {
    ...blank(), name, species: people.species, background: background.name, homeland: region,
    base: Object.fromEntries(order.map((a, i) => [a, array[i]])), increases: { [plus2]: 2, [plus1]: 1 },
    classes: [{ class: cls, level: 1, subclass: '' }], languages: { Common: [people.common], standard: [...people.standard] },
    picks: {}, tools: {}, mastery: {}, spellAbilities: {},
  };
  const sourceOf = key => (key === cls || key.startsWith(`${cls} `) ? 'class'
    : key === background.name || key.startsWith(`${background.name} `) ? 'background'
      : key === people.species || key.startsWith(`${people.species} `) ? 'species' : 'feat');
  // The book's table of what a background, species or feat leaves open, for
  // the one a choice's key begins with (the longest, so "Magic Initiate
  // (Cleric)" before "Magic").
  const tableFor = key => own.choices[Object.keys(own.choices).filter(k => key === k || key.startsWith(`${k} `)).sort((a, b) => b.length - a.length)[0]] ?? {};
  const defaults = (key, label) => (sourceOf(key) === 'class' ? (label === cls ? null : picks[pickName(label)] ?? null) : tableFor(key)[featureOf(label)] ?? null);
  // A feat's spell list: the one chosen, or the one its source names.
  const featList = from => state.featLists[from] ?? book.backgrounds.find(b => b.name === from)?.feat.match(/\((\w+)\)/)?.[1];

  for (let round = 0; round < 64; round++) {
    const r = character(book, state);
    const cast = r.spellcasting.find(s => s.class === cls)?.ability ?? 'Wisdom';
    const skillHeld = key => s => r.skills.some(x => x.name === s && x.proficient) && !(state.skills[key] ?? []).includes(s);
    const toolHeld = key => t => r.tools.some(x => norm(x.name) === norm(t)) && !(state.tools[key] ?? []).map(norm).includes(norm(t));
    const answer = {
      increases: () => {}, base: () => {},
      skills: key => { const c = r.choices.find(x => x.key === key); state.skills[key] = take(defaults(key, c.label) ?? picks.skill_order, c.from, c.count, skillHeld(key)); },
      tools: key => {
        // A feat's "skills or tools" (Skilled) is skills, in the class's order.
        const n = key.startsWith('feat ') && r.choices.find(x => x.key === key);
        if (n) { state.skills[key] = take(picks.skill_order, n.from, n.count, skillHeld(key)); return; }
        const c = r.toolChoices.find(x => x.key === key);
        const lists = Object.values(sourceOf(key) === 'class' ? picks : tableFor(key.replace(/ tools$/, '')));
        const named = lists.find(l => Array.isArray(l) && l.some(t => c.from.some(f => norm(f) === norm(t)))) ?? [];
        state.tools[key] = take(named, c.from, c.count, toolHeld(key));
      },
      mastery: key => { const c = r.masteryChoices.find(x => x.key === key); state.mastery[key] = take(picks.weapon_mastery ?? [], c.from.map(x => x.name), c.count); },
      pick: key => { const c = r.pickChoices.find(x => x.key === key); state.picks[key] = take(picks[pickName(c.label)] ?? [], c.offered.map(x => x.name), 1)[0]; },
      style: key => { const c = r.styleChoices.find(x => x.key === key); state.styles[key] = (picks[pickName(c.label)] ?? [])[0]; },
      expertise: key => { const c = r.expertiseChoices.find(x => x.key === key); state.expertise[key] = take(picks[pickName(c.label)] ?? [], c.from, c.count); },
      option: key => {
        if (!key) { state.option = take(tableFor(people.species).Lineage ?? [], speciesOptions(r.species).names, 1)[0]; return; }
        // The class's options (an invocation, accomplishments): its pick
        // that names only options it has.
        const c = r.optionChoices.find(x => x.class === cls), names = c.open.map(x => x.name);
        const named = Object.values(picks).find(l => Array.isArray(l) && l.length && l.every(x => names.includes(x))) ?? [];
        state.options[cls] = take(named, names, c.count).map(name => ({ name }));
      },
      // One more language (a Rogue's Thieves' Cant): the people's other.
      language: key => { state.languages[key] = [people.other].slice(0, r.languageChoices.find(x => x.key === key).count); },
      origin: key => { state.originFeats[key] = take(defaults(key, 'Versatile') ?? [], book.feats.filter(f => f.category === 'Origin').map(f => f.name), 1, f => r.feats.some(x => x.feat.name === f && !x.feat.repeatable && x.from !== key))[0]; },
      ability: key => { const c = r.abilityChoices.find(x => x.key === key); state.spellAbilities[key] = c.offered.includes(cast) ? cast : 'Wisdom'; },
      // A spellbook's free spells, and a feat's list where it leaves one
      // open; the spells cast from either are counted below.
      spells: key => {
        if (key === `book ${cls}`) state.spellbooks = { ...state.spellbooks, [cls]: [...(picks.spellbook ?? [])] };
        else if (key.startsWith('feat ')) state.featLists[key.slice(5)] = (tableFor(key.slice(5))['Magic Initiate list'] ?? [])[0];
      },
      // The species' first size: the book names none (Medium, for a Human).
      size: () => { state.size = r.species.size.split(' or ')[0].replace(/ \(.*$/, ''); },
    };
    const fills = [];
    for (const p of r.problems.filter(x => x.open)) {
      const [kind, ...rest] = p.field.split(':'), key = rest.join(':');
      if (answer[kind]) fills.push({ source: sourceOf(key), run: () => answer[kind](key) });
    }
    // Spells are counted, not flagged: a list with room is open too.
    for (const c of r.spellChoices.filter(x => x.chosen.length < x.cantrips + x.prepared)) fills.push({ source: sourceOf(c.key), run: () => {
      const named = c.key.startsWith('feat ') ? Object.values(own.choices[`Magic Initiate (${featList(c.key.slice(5))})`] ?? {})
        : c.key === cls ? [picks.cantrips ?? [], picks.spells ?? []] : [[], defaults(c.key, c.label) ?? []];
      const cantrips = c.list.filter(s => s.level === 0).map(s => s.name), leveled = c.list.filter(s => s.level > 0).map(s => s.name);
      const given = s => c.given.some(g => g.name === s) || Object.entries(state.spells).some(([k, l]) => k !== c.key && l.includes(s));
      state.spells[c.key] = [...take(named[0] ?? [], cantrips, c.cantrips, given), ...take(named[1] ?? [], leveled, c.prepared, given)];
    } });
    // One answer a round, so the next sees what it holds: the first, in the
    // book's order of sources, that changes something. One waiting on
    // another (a Wizard's spells on its spellbook) passes. When none does,
    // what the engine still says is what the book leaves to the player.
    const before = JSON.stringify(state);
    if (!SOURCES.flatMap(source => fills.filter(f => f.source === source)).some(f => { f.run(); return JSON.stringify(state) !== before; })) {
      return { state, problems: r.problems.map(p => p.message), notes: r.notes.map(n => n.message), cls, traits: profile.traits, background, people: people.people, region };
    }
  }
  throw new Error(`${cls}: the build didn't settle`);
}
