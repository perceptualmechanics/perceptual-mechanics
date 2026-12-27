// Unit tests for the player's own character (src/euphonia/euphonia.own.js)
// and the draw of dilemmas (euphonia.reading.js), against Your Own Character
// and How the Reading Chooses (The Reading in Full).
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rulebook, character, speciesOptions } from '../../src/euphonia/euphonia.character.js';
import { blank } from '../../src/euphonia/euphonia.build.js';
import { asked, draw, answerKey, ranked, pages } from '../../src/euphonia/euphonia.reading.js';
import { ownChoice, ownBuild } from '../../src/euphonia/euphonia.own.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const d = data('reading').data;
const deps = { book: rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data), character, speciesOptions, blank };
// A seeded random number, so a failure can be run again.
const seeded = seed => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 2 ** 32);
function reading(random, region = d.regions[Math.floor(random() * d.regions.length)]) {
  const a = {};
  d.symbols.forEach((r, i) => { const k = Math.floor(random() * r.options.length); a[`s${i + 1}`] = { index: k, weights: r.options[k].weights }; });
  draw(d, [], random).forEach((q, i) => { const k = Math.floor(random() * 2), o = d.dilemmas[q].options[k]; a[`d${i + 1}`] = { index: k, said: o.said, weights: o.weights }; });
  a.map = { region };
  return a;
}

describe('the draw', () => {
  test('asks the book\'s count of its pool, each once, in the pool\'s order', () => {
    expect(asked(d)).toBe(d.draw.count);
    expect(d.draw.of).toBe(d.dilemmas.length);
    const random = seeded(1);
    for (let i = 0; i < 200; i++) {
      const got = draw(d, [], random);
      expect(got).toHaveLength(asked(d));
      expect(got).toEqual([...new Set(got)].sort((a, b) => a - b));
    }
  });
  test('a reading taken again asks none of the last one\'s', () => {
    const random = seeded(2);
    let last = draw(d, [], random);
    for (let i = 0; i < 200; i++) { const next = draw(d, last, random); expect(next.filter(q => last.includes(q))).toEqual([]); last = next; }
  });
  test('every dilemma in the pool is drawn', () => {
    const random = seeded(3), seen = new Set();
    for (let i = 0; i < 200; i++) for (const q of draw(d, [], random)) seen.add(q);
    expect(seen.size).toBe(d.dilemmas.length);
  });
  test('the lot\'s key holds the answers in the order asked', () => {
    const a = reading(seeded(4));
    expect(answerKey(d, a)).toMatch(new RegExp(`^S\\d{${d.symbols.length}}\\|D[01]{${asked(d)}}\\|R\\d+$`));
  });
});

// The checks that build a character for every choice take up to 18 s with a core
// to themselves, and several times that on a busy machine. The limit is there to
// catch a hang, so it is set well clear of both.
const PATIENCE = 120_000;
describe('your own character', () => {
  const peoples = Object.entries(d.own.regions).flatMap(([region, rows]) => rows.map(people => ({ region, people })));
  // A sheet is wrong where the engine leaves anything open or broken, or
  // where a skill or tool comes from two sources, which the book's step 2
  // and its order of filling rule out.
  const twice = o => { const r = character(deps.book, o.state); return [...r.notes.filter(n => n.field === 'skills').map(n => n.message), ...r.tools.filter(t => t.from.length > 1).map(t => `${t.name} from ${t.from.join(' and ')}`)]; };
  // The first of the class's book people stands in for the mentor where a
  // test doesn't name one.
  const mentorOf = cls => d.roster.find(p => p.class === cls);
  const wrongOf = combos => combos.map(c => ({ c, o: ownBuild(d, { mentor: mentorOf(c.profile.class), ...c, name: c.people.names[0] }, deps) }))
    .map(({ c, o }) => ({ c, o, wrong: [...o.problems, ...twice(o)] }))
    .filter(({ wrong }) => wrong.length)
    .map(({ c, o, wrong }) => `${c.profile.class} / ${o.background.name} / ${c.people.people}: ${wrong.join(' ')}`);

  // A people reaches the engine as its species and its languages: every
  // class and row of backgrounds with each species, then every people.
  test('is complete and legal at the reading\'s level for every class, background and species', () => {
    const species = [...new Map(peoples.map(p => [p.people.species, p])).values()];
    expect(species.length).toBeGreaterThan(1);
    expect(wrongOf(d.own.classes.flatMap(profile => d.own.backgrounds.flatMap(heart => species.map(p => ({ profile, heart, ...p })))))).toEqual([]);
  }, PATIENCE);
  // Each mentor's level 2 and 3 picks must fit any sheet of the class.
  test('is complete and legal with each of the book\'s people of its class as the mentor', () => {
    const p = peoples[0], heart = d.own.backgrounds[0];
    expect(wrongOf(d.roster.map(mentor => ({ profile: d.own.classes.find(c => c.class === mentor.class), heart, ...p, mentor })))).toEqual([]);
  }, PATIENCE);
  test('starts at the reading\'s level, with the subclass of the best fit of its class among all the book\'s people', () => {
    expect(d.own.level).toBe(d.level);
    const random = seeded(6);
    for (let i = 0; i < 100; i++) {
      const a = reading(random), c = ownChoice(d, a, pages(ranked(d, a))[0]);
      expect(c.mentor).toBe(ranked(d, a).find(p => p.class === c.profile.class));
      expect(ownBuild(d, c, deps).state.classes).toEqual([{ class: c.profile.class, level: d.level, subclass: c.mentor.build.classes[0].subclass }]);
    }
  }, PATIENCE);
  test('takes every people\'s species, Common and languages', () => {
    const profile = d.own.classes.find(c => c.class === 'Fighter'), heart = d.own.backgrounds[0];
    expect(wrongOf(peoples.map(p => ({ profile, heart, ...p })))).toEqual([]);
  });

  // The pool is the classes the builder builds, not the book's class lines:
  // the book has a line for a class it only names (the Artificer), and the
  // Reading never chooses one it can't build (Chat, 2026-12-17).
  test('chooses from exactly the classes the builder builds', () => {
    expect(d.own.classes.map(c => c.class).sort()).toEqual(deps.book.classes.map(c => c.name).sort());
  });

  test('every class comes up from the answers, within half to double of an even share', () => {
    const random = seeded(5), won = {}, n = 3000;
    for (let i = 0; i < n; i++) { const a = reading(random), c = ownChoice(d, a, pages(ranked(d, a))[0]).profile.class; won[c] = (won[c] ?? 0) + 1; }
    const even = n / d.own.classes.length;
    for (const { class: c } of d.own.classes) expect(won[c] / even, c).toBeGreaterThan(0.5), expect(won[c] / even, c).toBeLessThan(2);
  });

  // The book's samples, as its note gives them (2026-12-02f), now at level 3:
  // the book's level 1 picks lead, and what level 3 adds is the mentor's, the
  // first of theirs that fit.
  const sample = (cls, heart, region, people, name) => {
    const c = { profile: d.own.classes.find(x => x.class === cls), heart: d.own.backgrounds.find(r => r.heart === heart), region, people: d.own.regions[region].find(p => p.people === people), name, mentor: mentorOf(cls) };
    const o = ownBuild(d, c, deps);
    return { o, r: character(deps.book, o.state) };
  };
  const tools = r => r.tools.map(t => t.name.replace(/’/g, "'"));
  test('builds the book\'s sample: a Venetian Danae, Entertainer', () => {
    const { o, r } = sample('Danae', 'road', 'Europe', 'Venetian', 'Alvise');
    expect(o.background.name).toBe('Entertainer');
    expect([r.scores.Charisma, r.scores.Constitution, r.scores.Dexterity]).toEqual([17, 14, 14]);
    expect(tools(r).sort()).toEqual(['Herbalism Kit', 'Musical Instrument (Drum)', 'Musical Instrument (Flute)']);
    expect(o.state.spells.Danae).toEqual(['Vicious Mockery', 'Starry Wisp', 'Ray of Frost', 'Command', 'Faerie Fire', 'Hideous Laughter', 'Sleep', 'Silent Image', 'Disguise Self']);
    expect(o.problems).toEqual([]);
  });
  test('builds the book\'s sample: a Shona Mhizha, Retainer, not the Mutapan Agent who shares Tinker\'s Tools', () => {
    const { o, r } = sample('Mhizha', 'loyalty', 'Mutapa and the Indian Ocean', 'Shona', 'Tendai');
    expect(o.background.name).toBe('Retainer');
    expect(r.scores.Intelligence).toBe(17);
    expect(tools(r).sort()).toEqual(["Calligrapher's Supplies", "Smith's Tools", "Tinker's Tools"]);
    expect(o.state.spells.Mhizha).toEqual(['Guidance', 'Prestidigitation', 'Cure Wounds', 'Faerie Fire', 'Alarm', 'Feather Fall']);
    expect(o.problems).toEqual([]);
  });
  test('builds the book\'s sample: a Quechua Ranger, Taken', () => {
    const c = { profile: d.own.classes.find(x => x.class === 'Ranger'), heart: d.own.backgrounds.find(r => r.heart === 'hidden'), region: 'The Americas', people: d.own.regions['The Americas'].find(p => p.people === 'Quechua'), name: 'Chuqui', mentor: mentorOf('Ranger') };
    const o = ownBuild(d, c, deps), r = character(deps.book, o.state);
    expect(o.background.name).toBe('Taken');
    expect(r.scores.Dexterity).toBe(17);
    expect(o.state.spells.Ranger).toEqual(['Cure Wounds', 'Goodberry', 'Ensnaring Strike', 'Speak with Animals']);
    // Magic Initiate's spell falls past Cure Wounds, which the Ranger has.
    expect(o.state.spells['feat Taken']).toEqual(['Guidance', 'Produce Flame', 'Healing Word']);
    expect(o.problems).toEqual([]);
  });
});
