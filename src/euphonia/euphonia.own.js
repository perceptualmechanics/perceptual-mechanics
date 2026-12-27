// The player's own character, as the reading's builder tables build it from
// the answers: the class, the background and the people from the book's
// tables, then every choice the builder's engine still asks, answered from
// the book's defaults until it asks nothing more. It starts at the reading's
// level, as the book's people do; what the book's level 1 defaults don't
// answer (the subclass, the picks of levels 2 and 3) comes from the nearest
// of the book's people of the same class, whose sheet is built already.
// The engine decides what's open; this only answers it.
import { fnv1a, answerKey, tally, ranked } from './euphonia.reading.js';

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
  const offered = new Map(from.map(x => [norm(x), x])), inOrder = [...new Set([...order, ...from].map(x => offered.get(norm(x))).filter(v => v !== undefined))];
  return [...inOrder.filter(v => !held(v)), ...inOrder.filter(held)].slice(0, count);
}

// Steps 1 to 3: the class, the Heart's row of backgrounds, and the people
// and name, from the answers; `others` are the book's people the reveal
// shows, the first of whom gives the region if none was picked. The mentor
// is the best fit of the class among all the book's people, as the reading
// ranks them.
export function ownChoice(d, answers, others) {
  const own = d.own, w = tally(answers), lot = fnv1a(answerKey(d, answers));
  // The lot settles every tie and every pick, counting through a list from
  // the place it picks.
  const fromLot = list => { const at = lot % list.length; return [...list.slice(at), ...list.slice(0, at)]; };
  const best = (list, score) => fromLot(list).reduce((a, b) => (score(b) > score(a) ? b : a));
  const profile = best([...own.classes].sort((a, b) => byPoints(a.class, b.class)), c => c.traits.reduce((n, t) => n + (w[t] ?? 0), 0));
  const region = answers.map?.region ?? others[0].region, people = fromLot(own.regions[region])[0];
  const mentor = ranked(d, answers).find(p => p.class === profile.class);
  return { profile, heart: best(own.backgrounds, r => w[r.heart] ?? 0), region, people, name: fromLot(people.names)[0], mentor };
}

// deps: the rulebook and the engine (character, speciesOptions), and blank().
export const ownCharacter = (d, answers, others, deps) => ownBuild(d, ownChoice(d, answers, others), deps);

// Steps 2 to 5 for a choice: the background its class's order takes from the
// row, the scores, and every pick.
export function ownBuild(d, { profile, heart, region, people, name, mentor }, { book, character, speciesOptions, blank }) {
  const own = d.own, cls = profile.class, picks = own.picks[cls], order = picks.abilities;
  const classes = [{ class: cls, level: own.level, subclass: mentor.build.classes[0].subclass }];
  // A feature an option brings is keyed by the option's place in the list
  // ("Courtier accomplishment 3"): the mentor's key is the place of the same
  // option in theirs.
  const mentorKey = key => {
    const m = key.match(/^(.+) (\d+)$/), name = m?.[1].startsWith(`${cls} `) && state.options[cls]?.[+m[2]]?.name;
    if (!name) return key;
    const i = (mentor.build.options?.[cls] ?? []).findIndex(x => x.name === name);
    return i < 0 ? null : `${m[1]} ${i}`;
  };
  // The mentor's answer to a choice under the same key: after the book's
  // defaults, so it answers what they leave (a level 2 or 3 pick) and never
  // overrides one they make.
  const theirs = (field, key) => mentor.build[field]?.[mentorKey(key)];
  const also = (field, key) => [theirs(field, key) ?? []].flat();
  // What the class gives outright, as the engine reads it on a sheet of the
  // class alone, where every choice is still open; a background that gives
  // any of it again is passed over, so no proficiency comes twice. Where the
  // subclass's grants leave no background in the row clear, the class's own
  // at level 1 decide, as the book's tables were made for.
  const outright = cs => { const alone = character(book, { ...blank(), classes: cs }); return new Set([...alone.skills.filter(x => x.proficient), ...alone.tools].map(x => norm(x.name))); };
  const clearOf = given => heart.options.filter(o => { const b = book.backgrounds.find(x => x.name === o.name); return ![...b.skills, b.tool].filter(Boolean).some(p => given.has(norm(p))); });
  const atLevel = clearOf(outright(classes)), clear = atLevel.length ? atLevel : clearOf(outright([{ class: cls, level: 1, subclass: '' }]));
  const background = clear.find(o => o.ability_scores.includes(order[0])) ?? clear.find(o => o.ability_scores.includes(order[1])) ?? clear[0];
  if (!background) throw new Error(`${cls}: every background in the ${heart.heart} row shares a proficiency the class gives`);
  const [plus2, plus1] = order.filter(a => background.ability_scores.includes(a));
  const array = [...book.standardArray].sort((a, b) => b - a);

  const state = {
    ...blank(), name, species: people.species, background: background.name, homeland: region,
    base: Object.fromEntries(order.map((a, i) => [a, array[i]])), increases: { [plus2]: 2, [plus1]: 1 },
    classes, languages: { Common: [people.common], standard: [...people.standard] },
    picks: {}, tools: {}, mastery: {}, spellAbilities: {}, forms: {}, measures: {}, spellSets: {}, notes: {},
  };
  // More languages (a Rogue's Thieves' Cant, a Ranger's Deft Explorer): the
  // people's other, then the mentor's, past any the sheet speaks.
  const languagesFor = (key, theirLanguages) => {
    const spoken = new Set(Object.entries(state.languages).filter(([k]) => k !== key).flatMap(([, l]) => l));
    return [...new Set([people.other, ...(theirLanguages ?? [])])].filter(l => !spoken.has(l));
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
    // A tool is held if anything besides this choice gives it (a later
    // accomplishment can give the one the choice took at level 1).
    const toolHeld = label => t => r.tools.some(x => norm(x.name) === norm(t) && x.from.some(f => f !== label));
    const answer = {
      increases: () => {}, base: () => {},
      skills: key => { const c = r.choices.find(x => x.key === key); state.skills[key] = take([...(defaults(key, c.label) ?? picks.skill_order), ...also('skills', key)], c.from, c.count, skillHeld(key)); },
      tools: key => {
        // Expertise with tools: among those held, the mentor's first.
        const e = r.toolExpertise.find(x => x.key === key);
        if (e) { state.tools[key] = take(also('tools', key), e.from, e.count); return; }
        // A feat's "skills or tools" (Skilled) is skills, in the class's order.
        const n = key.startsWith('feat ') && r.choices.find(x => x.key === key);
        if (n) { state.skills[key] = take(picks.skill_order, n.from, n.count, skillHeld(key)); return; }
        const c = r.toolChoices.find(x => x.key === key);
        const lists = Object.values(sourceOf(key) === 'class' ? picks : tableFor(key.replace(/ tools$/, '')));
        const named = lists.find(l => Array.isArray(l) && l.some(t => c.from.some(f => norm(f) === norm(t)))) ?? [];
        state.tools[key] = take([...named, ...also('tools', key)], c.from, c.count, toolHeld(c.label));
      },
      mastery: key => { const c = r.masteryChoices.find(x => x.key === key); state.mastery[key] = take(picks.weapon_mastery ?? [], c.from.map(x => x.name), c.count); },
      pick: key => { const c = r.pickChoices.find(x => x.key === key); state.picks[key] = take([...(picks[pickName(c.label)] ?? []), ...also('picks', key)], c.offered.map(x => x.name), 1)[0]; },
      style: key => { const c = r.styleChoices.find(x => x.key === key); state.styles[key] = [...(picks[pickName(c.label)] ?? []), ...also('styles', key)][0]; },
      expertise: key => { const c = r.expertiseChoices.find(x => x.key === key); state.expertise[key] = take([...(picks[pickName(c.label)] ?? []), ...also('expertise', key)], c.from, c.count); },
      kind: key => { const c = r.kindChoices.find(x => x.key === key); state.kinds = { ...state.kinds, [key]: take(also('kinds', key), c.offered, 1)[0] }; },
      cantrip: key => { const c = r.cantripTargets.find(x => x.key === key); state.cantripTargets = { ...state.cantripTargets, [key]: take(also('cantripTargets', key), c.from, 1)[0] }; },
      // A spell a feature swaps in by energy (Attuned Energy): the mentor's,
      // or the spell of the energy a sheet saved before the swap was each
      // spell's.
      swap: key => {
        const c = r.swapChoices.find(x => x.key === key), energy = Object.entries(mentor.build.kinds ?? {}).find(([k]) => k.endsWith(` ${key.replace(/ \d+$/, '')}`))?.[1];
        state.swaps = { ...state.swaps, [key]: take([...also('swaps', key), ...Object.keys(c.from).filter(n => c.from[n] === energy)], c.offered, 1)[0] };
      },
      forms: key => { const c = r.formChoices.find(x => x.key === key); state.forms[key] = take(also('forms', key), c.from.map(b => b.name), c.count); },
      measures: key => { const c = r.measureChoices.find(x => x.key === key); state.measures[key] = take(also('measures', key), c.offered.map(p => p.name), c.count); },
      spellset: key => { const c = r.spellSetChoices.find(x => x.key === key); state.spellSets[key] = take(also('spellSets', key), c.sets.map(x => x.name), 1)[0]; },
      // A name the player gives (a house, a field of study): the mentor's.
      note: key => { if (theirs('notes', key)) state.notes[key] = theirs('notes', key); },
      option: key => {
        if (!key) { state.option = take(tableFor(people.species).Lineage ?? [], speciesOptions(r.species).names, 1)[0]; return; }
        // The art of one the subclass gives: the mentor's.
        const given = key.match(/^[^:]+:given:(.+)$/)?.[1];
        if (given) { const g = r.optionChoices.find(x => x.class === cls).given.find(x => x.name === given), k = `${cls} ${given}`; state.optionArts = { ...state.optionArts, [k]: take(also('optionArts', k), g.arts, 1)[0] }; return; }
        // The class's options (an invocation, accomplishments): its pick
        // that names only options it has.
        // An option the mentor took comes whole, with the art it counts as.
        const c = r.optionChoices.find(x => x.class === cls), names = c.open.map(x => x.name), mine = also('options', cls);
        const named = Object.values(picks).find(l => Array.isArray(l) && l.length && l.every(x => names.includes(x))) ?? [];
        // One by one, passing over any the subclass gives already, any that
        // would give a proficiency the sheet holds (a skill or tool twice, or
        // a skill choice with too few left to take), or that asks what
        // neither the tables nor the mentor answer (a house to name,
        // languages past the people's and theirs), unless nothing else is
        // open.
        const ranking = take([...named, ...mine.map(x => x.name)], names, names.length), taken = [];
        const objects = list => list.map(name => mine.find(x => x.name === name) ?? { name });
        const sheet = list => character(book, { ...state, options: { ...state.options, [cls]: objects(list) } });
        const extra = t => t.optionChoices.find(x => x.class === cls).extra.length, twice = t => t.notes.filter(n => n.field === 'skills').length;
        let base;
        const wastes = name => {
          const t = sheet([...taken, name]), key = `${cls} ${c.noun} ${taken.length}`;
          base ??= sheet(taken);
          // One the subclass gives already only turns into another to choose;
          // a skill it gives the sheet may hold already.
          if (extra(t) > extra(base) || twice(t) > twice(base)) return true;
          const own = t.choices.find(x => x.key === key), held = s => t.skills.some(x => x.name === s && x.proficient);
          const i = mine.findIndex(x => x.name === name), theirKey = `${cls} ${c.noun} ${i}`, lang = t.languageChoices.find(x => x.key === key);
          return t.tools.some(x => x.from.length > 1 && !r.tools.some(y => y.name === x.name && y.from.length > 1)) || (own && own.from.filter(sk => !held(sk)).length < own.count)
            || (t.noteChoices.some(x => x.key === key) && !(i >= 0 && mentor.build.notes?.[theirKey]))
            || (lang && languagesFor(key, i >= 0 ? mentor.build.languages?.[theirKey] : []).length < lang.count);
        };
        for (let i = 0; i < c.count; i++) { const left = ranking.filter(n => !taken.includes(n)); base = undefined; taken.push(left.find(n => !wastes(n)) ?? left[0]); }
        // A further one of a named art, where the subclass gives one that's
        // taken already: the mentor's of that art first.
        for (const e of c.extra) {
          const left = take(mine.map(x => x.name), c.open.filter(x => x.arts.includes(e.art)).map(x => x.name), names.length).filter(n => !taken.includes(n));
          base = undefined;
          taken.push(left.find(n => !wastes(n)) ?? left[0]);
        }
        state.options[cls] = objects(taken);
      },
      language: key => { state.languages[key] = languagesFor(key, also('languages', key)).slice(0, r.languageChoices.find(x => x.key === key).count); },
      origin: key => { state.originFeats[key] = take(defaults(key, 'Versatile') ?? [], book.feats.filter(f => f.category === 'Origin').map(f => f.name), 1, f => r.feats.some(x => x.feat.name === f && !x.feat.repeatable && x.from !== key))[0]; },
      ability: key => { const c = r.abilityChoices.find(x => x.key === key); state.spellAbilities[key] = c.offered.includes(cast) ? cast : 'Wisdom'; },
      // A spellbook's free spells, and a feat's list where it leaves one
      // open; the spells cast from either are counted below.
      spells: key => {
        if (key === `book ${cls}`) { const b = r.spellbooks.find(x => x.key === key); state.spellbooks = { ...state.spellbooks, [cls]: take([...(picks.spellbook ?? []), ...also('spellbooks', cls)], b.offered.map(sp => sp.name), b.free) }; }
        else if (key.startsWith(`book ${cls} `)) { const e = r.spellbooks.find(b => b.class === cls).extra.find(x => x.key === key); state.spellbooks = { ...state.spellbooks, [key]: take(also('spellbooks', key), e.from.map(sp => sp.name), e.count) }; }
        else if (key.startsWith('feat ')) state.featLists[key.slice(5)] = (tableFor(key.slice(5))['Magic Initiate list'] ?? [])[0];
      },
      // The species' first size: the book names none (Medium, for a Human).
      size: () => { state.size = r.species.size.split(' or ')[0].replace(/ \(.*$/, ''); },
    };
    const fills = [];
    // Open choices, and made ones the engine rejects (a tool a later level
    // gives again): an answer that changes nothing passes.
    for (const p of r.problems) {
      const [kind, ...rest] = p.field.split(':'), key = rest.join(':');
      if (answer[kind]) fills.push({ source: sourceOf(key), run: () => answer[kind](key) });
    }
    // Spells are counted, not flagged: a list with room is open too.
    for (const c of r.spellChoices.filter(x => x.chosen.length < x.cantrips + x.prepared)) fills.push({ source: sourceOf(c.key), run: () => {
      const named = c.key.startsWith('feat ') ? Object.values(own.choices[`Magic Initiate (${featList(c.key.slice(5))})`] ?? {})
        : c.key === cls ? [[...(picks.cantrips ?? []), ...also('spells', cls)], [...(picks.spells ?? []), ...also('spells', cls)]] : [[], [...(defaults(c.key, c.label) ?? []), ...also('spells', c.key)]];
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
      return { state, problems: r.problems.map(p => p.message), notes: r.notes.map(n => n.message), cls, traits: profile.traits, background, people: people.people, region, mentor };
    }
  }
  throw new Error(`${cls}: the build didn't settle`);
}
