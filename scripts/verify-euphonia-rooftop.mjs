// The rooftop against the book. The game's numbers are read out of the book's
// own sentences (scripts/rooftop.js), so they can't differ from it; what can go
// wrong is that the book says one two ways, stops saying it in words the page
// can read, or sends a reader somewhere the game doesn't, and that the game's
// own lines (euphonia.rooftop.words.json) state a number, ask for one no roll
// has, or carry what no Euphonia page may.
import { pathToFileURL } from 'node:url';
import { euphoniaFiles, problems } from './verify-euphonia.mjs';
import { SCREENS, choicesOf, isFight, rooftopRules, rooftopWords, stepOf } from './rooftop.js';

// The values each line is given to fill it.
const ROLL = ['n', 'add', 'total'], GIVEN = {
  checkMade: [...ROLL, 'need'], checkMissed: [...ROLL, 'need'], checkBest: ['n'], checkWorst: ['n'], youBest: ['n'], youWorst: ['n'], heBest: ['n'], heWorst: ['n'], rule: ['add', 'need'], you: ['hp'], him: ['hp'], first: ['you', 'him'], youFirst: ['you', 'him'], himFirst: ['you', 'him'],
  yourTurn: ['add', 'need'], hisTurn: ['add', 'need'], youHits: [...ROLL, 'harm'], youMisses: ROLL, heHits: [...ROLL, 'harm'], heMisses: ROLL,
};

function* lines(o, name = '') {
  for (const [k, v] of Object.entries(o)) {
    if (k === 'about') continue;
    if (typeof v === 'string') yield [k, v, `${name}${k}`];
    else yield* lines(v, `${name}${k}.`);
  }
}

export function verifyEuphoniaRooftop({ files = euphoniaFiles(), words = rooftopWords() } = {}) {
  const r = files.rooftop.data, { rules, errors } = rooftopRules(r);
  // Where the book sends a reader from each step, and where the game does.
  const goes = text => [...text.matchAll(/\b(?:go|back) to \*\*(\d+)[.,]?\*\*/gi)].map(m => m[1]);
  const steps = ['', ...r.steps.map(s => String(s.n))];
  const list = set => [...set].sort().join(', ') || 'nowhere';
  for (const step of steps) {
    const screens = Object.keys(SCREENS).filter(at => at !== 'rooftop-next' && stepOf(at) === step);
    if (!screens.length) { errors.push(`step ${step}: the game has no screen for it`); continue; }
    const book = new Set(goes(step ? r.steps.find(s => String(s.n) === step).text : r.lead));
    // The last step sends a reader on to the people, which the book does by
    // printing them next.
    const game = new Set(screens.flatMap(at => choicesOf(at, words)).filter(to => to !== 'rooftop-next').map(stepOf).filter(to => to !== step));
    if (list(book) !== list(game)) errors.push(`${step ? `step ${step}` : 'the opening'}: the book goes to ${list(book)}, the game to ${list(game)}`);
  }
  const reached = new Set(Object.keys(SCREENS).flatMap(at => choicesOf(at, words)));
  for (const at of Object.keys(SCREENS)) if (!reached.has(at)) errors.push(`${at}: no choice leads to it`);
  for (const to of reached) if (!SCREENS[to]) errors.push(`${to}: a choice leads to it, and it isn't a screen`);
  for (const at of Object.keys(words.screens)) if (!SCREENS[at] || isFight(at)) errors.push(`${at}: the words are for no screen that reads them`);
  let count = 0;
  for (const [key, line, name] of lines(words)) {
    count++;
    const asks = [...line.matchAll(/\{(\w+)\}/g)].map(m => m[1]), bare = line.replace(/\{\w+\}/g, '');
    if (/\d/.test(bare)) errors.push(`${name}: a number of its own ("${line}"); the book's go in as a {name}`);
    for (const k of asks) if (!GIVEN[key]?.includes(k)) errors.push(`${name}: nothing fills {${k}}`);
    for (const p of problems(bare, files.rules)) errors.push(`${name}: ${p}`);
  }
  errors.forEach(e => console.error(`  ✗ verify-euphonia-rooftop: ${e}`));
  return { failures: errors.length, errors, numbers: Object.values(rules).flatMap(Object.values).length, steps: steps.length, count };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { failures, numbers, steps, count } = verifyEuphoniaRooftop();
  if (!failures) console.log(`  ✓ verify-euphonia-rooftop: ${numbers} numbers from the book, ${steps} steps' choices, ${count} lines`);
  process.exit(failures ? 1 : 0);
}
