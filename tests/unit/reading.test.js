// Unit tests for the Reading's logic (src/euphonia/euphonia.reading.js): how it
// scores people, breaks ties, deals them into reveals, and checks its data.
//
// How a Vitest test file reads:
//   describe('a topic', () => { … })     groups related tests under a heading
//   test('what should be true', () => {   one check; its name says what it proves
//     expect(actual).toBe(wanted)          fails the test if they differ
//   })
// Run them with `npm test`. Each test should be seen failing once (break the
// code or the data on purpose) before you trust it to catch anything.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { critical, fnv1a, answerKey, asked, ranked, pages, checkReading, usesOf, paceOf, deeds, pictureFor, goesBy, moveKey, borrowed, saidOfSomebody } from '../../src/euphonia/euphonia.reading.js';
import { SYMBOLS } from '../../src/euphonia/euphonia.reading.symbols.js';
import { checkPictures, checkYou } from '../../scripts/verify-euphonia-reading.mjs';

// The real Reading data and the real region list, exactly as the site loads them.
const read = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));
const reading = read('reading').data;
// What checkReading compares the file against: the book's regions, and the
// symbols the site has a drawing for (one without a drawing would be blank).
const rules = { regions: read('regions').data.map(r => r.name), drawn: Object.keys(SYMBOLS) };

describe('the lot (FNV-1a)', () => {
  // The book breaks ties with FNV-1a, a published hash. These three values are
  // the algorithm's own published test vectors, so if they match, ours is it.
  test('matches the published values', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });
});

// A made-up Reading, small enough to work out by hand: one symbol round, one
// dilemma, two regions, and four people. Only the fields ranking reads.
// Traits nobody's answers touch (guard, lore, nature …) just score 0.
const tiny = {
  symbols: [{ options: [{ weights: { steel: 1, care: 1 } }] }],
  dilemmas: [{ options: [{ weights: { faith: 2, words: 1 } }, { weights: { words: 2, faith: 1 } }] }],
  regions: ['North', 'South', 'East'], // nobody comes from the East, so picking it adds to no one
  map: { weight: 3 },
  roster: [
    { id: 'ana', class: 'Fighter', region: 'North', traits: ['steel', 'faith', 'guard', 'mercy'] },
    { id: 'bo', class: 'Cleric', region: 'South', traits: ['care', 'words', 'lore', 'truth'] },
    { id: 'cy', class: 'Fighter', region: 'South', traits: ['steel', 'words', 'craft', 'wonder'] },
    { id: 'dee', class: 'Wizard', region: 'North', traits: ['lore', 'nature', 'power', 'road'] },
  ],
};
// The answers as the page stores them: which option was picked, and its weights.
// dilemma 0 = "faith first" (faith 2, words 1); dilemma 1 = "words first".
const answers = (dilemma, region) => ({
  s1: { index: 0, weights: tiny.symbols[0].options[0].weights },
  d1: { index: dilemma, weights: tiny.dilemmas[0].options[dilemma].weights },
  map: { region },
});
const ids = people => people.map(p => p.id);

describe('who the Reading chooses (How the Reading Chooses)', () => {
  test('the answer string is S<symbols>|D<answers>|R<region>, counting from 0', () => {
    expect(answerKey(tiny, answers(1, 'South'))).toBe('S0|D1|R1');
  });

  test('a person scores the total of their four traits', () => {
    // Faith first, map on the East (no one's region, so only traits count).
    // Ana: steel 1 + faith 2 = 3. Bo: care 1 + words 1 = 2. Cy: steel 1 +
    // words 1 = 2. Dee: none of his traits were picked = 0.
    // (Were traits ignored, all four would tie on 0 and the lot alone would
    // order them Cy, Dee, Ana, Bo, so this can't pass by accident.)
    const order = ids(ranked(tiny, answers(0, 'East')));
    expect(order[0]).toBe('ana');
    expect(order.at(-1)).toBe('dee');
  });

  test('…plus the map\'s weight if they come from the region picked', () => {
    // Same answers, map on South instead. Ana: steel 1 + faith 2 = 3, no bonus.
    // Bo: 2 + South 3 = 5. Cy: 2 + South 3 = 5. Only the map moves Ana off the
    // top, so if the map's weight were ignored, Ana would still lead here.
    expect(ranked(tiny, answers(0, 'South'))[0].id).not.toBe('ana');
  });

  test('a tie goes to whoever the lot reaches first, counting along the roster', () => {
    // Words first, map on South: Bo (care 1 + words 2 + 3) and Cy (steel 1 +
    // words 2 + 3) tie on 6. The lot is fnv1a("S0|D1|R1") mod 4: counting starts
    // at that place in the roster and goes round; the first of the pair it
    // reaches wins.
    const a = answers(1, 'South'), start = fnv1a(answerKey(tiny, a)) % tiny.roster.length;
    const order = ids([...tiny.roster.slice(start), ...tiny.roster.slice(0, start)]);
    const firstReached = order.find(id => id === 'bo' || id === 'cy');
    expect(ranked(tiny, a)[0].id).toBe(firstReached);
  });

  test('a reveal shows three different classes, best fit first', () => {
    // Same answers: Bo and Cy on 6, Ana on 2, Dee on 0. In plain score order the
    // first three would be Bo, Cy and Ana, two of them Fighters. pages() skips a
    // class the page already has, so Ana (Fighter) gives way to Dee (Wizard).
    const [page] = pages(ranked(tiny, answers(1, 'South')));
    expect(ids(page).sort()).toEqual(['bo', 'cy', 'dee']);
    expect(new Set(page.map(p => p.class)).size).toBe(3);
  });
});

describe('the Reading\'s data file', () => {
  test('the real file passes every check', () => {
    // checkReading returns a list of problems; an empty list means all clear.
    expect(checkReading(reading, rules)).toEqual([]);
  });

  test('a person with three traits of one kind is caught', () => {
    // The book: "Each person in the reading carries four, two of each kind."
    // Break one person on purpose: swap a trait for one of the other kind.
    const broken = structuredClone(reading), p = broken.roster[0];
    const kind = broken.traits[p.traits[0]].axis;
    const other = p.traits.findIndex(t => broken.traits[t].axis !== kind);
    p.traits[other] = Object.keys(broken.traits).find(t => broken.traits[t].axis === kind && !p.traits.includes(t));
    expect(checkReading(broken, rules).join('\n')).toMatch(/needs two traits of each kind/);
  });
});

describe('a signature no rest gives back', () => {
  // The Count comes once a round and Exploit once a turn: the tracker says so,
  // and draws no circles to spend.
  test('is told by its round or its turn, and not counted out', () => {
    const count = { uses: 1, per: 'round' }, exploit = { uses: 1, per: 'turn' };
    expect([usesOf(count, {}), usesOf(exploit, {})]).toEqual([null, null]);
    expect([paceOf(count), paceOf(exploit), paceOf({ uses: null, per: 'at will' })]).toEqual(['1 a round', '1 a turn', 'At will']);
  });
});

// The pictures' check, seen to fail for each thing it holds.
describe('the pictures against their questions', () => {
  const dilemmas = [{ title: 'A ship', options: [{ label: 'Board it' }] }, { title: 'A river', options: [{ label: 'Cross' }] }], files = ['road.svg', 'ship.svg'];
  const right = { opening: { file: 'road.svg', alt: 'A road' }, questions: { 'A ship': { file: 'ship.svg', alt: 'A ship' } } };
  test.each([
    ['as they are', () => {}, []],
    ['a question the book renamed', p => { p.questions['The ship'] = p.questions['A ship']; delete p.questions['A ship']; }, ['no question is called "The ship"']],
    ['an answer the book renamed', p => { p.questions['A ship'].shows = 'Get on it'; }, ['A ship: no answer is "Get on it"']],
    ['a file that is missing', p => { p.questions['A river'] = { file: 'river.svg', alt: 'A river' }; }, ["A river: reading/river.svg isn't there"]],
    ['a picture nobody describes', p => { p.opening.alt = ''; }, ["the opening: its picture isn't described"]],
    ['a file nobody uses', p => { delete p.questions['A ship']; }, ["reading/ship.svg is nobody's picture"]],
  ])('%s', (_, change, says) => {
    const p = structuredClone(right);
    change(p);
    expect(checkPictures(p, dilemmas, files)).toEqual(says);
  });
});

// The player's own card, at the end: what they did, what they are, and the move
// they borrow from one of the book's people.
describe('the player\'s own card', () => {
  const you = read('reading.you');
  const did = (...weights) => Object.fromEntries(weights.map((w, i) => [`d${i + 1}`, { weights: w }]));
  test('tells the three answers that did most to choose them, strongest first', () => {
    const a = did({ steel: 1, road: 1 }, { faith: 2 }, { mercy: 2, steel: 1 }, { mercy: 2, faith: 1 }, { road: 2 });
    expect(deeds(reading, ['mercy', 'faith', 'steel', 'power'], a)).toEqual(['d3', 'd4', 'd2']);
  });
  test('tells three even where only one swayed it, the rest as they were asked', () => {
    expect(deeds(reading, ['lore'], did({ steel: 1 }, { road: 2 }, { mercy: 1 }, { lore: 1 }, { care: 1 }))).toEqual(['d4', 'd1', 'd2']);
  });
  // Every picture that shows an answer, asked first and weighing most, with
  // each answer in turn: the one shown keeps it, the other goes on to the next
  // question, whose own picture suits either.
  const pictures = read('reading.pictures').questions, showing = reading.dilemmas.filter(q => pictures[q.title].shows);
  test('three pictures show an answer being taken', () => {
    expect(showing.map(q => q.title).sort()).toEqual(['The autumn pasture', 'The cunning woman of the Murg valley', 'The last night at Nagasaki']);
  });
  test.each(showing.map(q => [q.title, q]))('%s is on the card only of whoever did what it shows', (title, q) => {
    const next = reading.dilemmas.findIndex(x => !pictures[x.title].shows), drawn = [reading.dilemmas.indexOf(q), ...Array(asked(reading) - 1).fill(next)];
    const card = index => pictureFor(reading, pictures, ['steel'], drawn, Object.fromEntries(drawn.map((n, i) => [`d${i + 1}`, { index: i ? 0 : index, weights: i ? {} : { steel: 2 } }])));
    for (const [index, o] of q.options.entries()) expect(card(index), o.label).toBe(o.label === pictures[title].shows ? pictures[title] : pictures[reading.dilemmas[next].title]);
  });
  test('knows a namesake by a whole name, not by its letters', () => {
    expect(['Ana Kitumba', 'Ana', 'Mariana', 'Anatole Roy'].map(name => goesBy('Ana', { name }))).toEqual([true, true, false, false]);
  });
  test('nobody\'s move comes to the player as "she" or "his"', () => {
    const lines = reading.roster.map(p => borrowed(p, you.moves).line);
    expect(lines.filter(saidOfSomebody)).toEqual([]);
    // The book says some of them that way, so there was something to turn.
    expect(reading.roster.filter(p => saidOfSomebody(p.signature.line)).length).toBeGreaterThan(0);
  });
  test('the site\'s words fit the Reading, and the check says what doesn\'t', () => {
    expect(checkYou(you, reading)).toEqual([]);
    const broken = structuredClone(you), rage = reading.roster.find(p => saidOfSomebody(p.signature.line));
    delete broken.classes.Bard; broken.classes.Artificer = 'x'; delete broken.moves[moveKey(rage)]; broken.moves['Nobody: Nothing'] = 'x';
    expect(checkYou(broken, reading)).toEqual(['no line for the Bard', 'a line for "Artificer", which the Reading doesn\'t build', `"${moveKey(rage)}" is said of its owner, not of the player`, 'nobody has "Nobody: Nothing" to lend']);
  });
});

describe('a Critical Hit', () => {
  test('doubles the dice and not what is added to them', () => {
    expect(critical('1d8 + 3 Piercing')).toBe('2d8 + 3 Piercing');
    expect(critical('2d6 − 1 Slashing')).toBe('4d6 − 1 Slashing');
    expect(critical('1d10 Fire')).toBe('2d10 Fire');
    expect(critical('1d10 + 3 Force, or as the spell gives')).toBe('2d10 + 3 Force, or as the spell gives');
  });
  test('damage with no dice is dealt as it is', () => expect(critical('1 Bludgeoning')).toBe('1 Bludgeoning'));
});
