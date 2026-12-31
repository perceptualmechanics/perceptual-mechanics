// The rooftop: A First Look's opening game, as the page plays it. The story and
// the numbers are the book's (euphonia.rooftop.json, from the export); the
// game's own short lines are in euphonia.rooftop.words.json; the picture is
// euphonia.rooftop.svg, which the page fetches when the tab first opens. Every
// screen is in the page, one section each, named by
// its address; euphonia.rooftop.js shows one at a time and rolls the die.
//
// A screen keeps the number of the book's step it plays (#rooftop-3), so an
// address from before the game still opens. Where the page needs to know how a
// reader got there, that is in the address too (#rooftop-3-ambush), so Back, a
// reload and a shared link all find the same scene.
import { readFileSync } from 'node:fs';
import { dieHtml } from '../src/euphonia/euphonia.die.js';
import { fill, inline, blocks } from '../src/euphonia/euphonia.markdown.js';

const file = name => readFileSync(new URL(`../src/euphonia/${name}`, import.meta.url), 'utf8');
export const rooftopWords = () => JSON.parse(file('euphonia.rooftop.words.json'));

// Each screen, in the order the story can reach it, and the scene its picture
// shows (styles/euphonia.css places everyone in it).
export const SCREENS = {
  'rooftop': 'chase', 'rooftop-gap': 'gap', 'rooftop-1': 'gap', 'rooftop-2': 'terrace', 'rooftop-5': 'terrace', 'rooftop-2-read': 'terrace',
  'rooftop-3': 'fight', 'rooftop-3-across': 'cross', 'rooftop-3-ambush': 'cross',
  'rooftop-4': 'run', 'rooftop-6': 'fall', 'rooftop-6-up': 'run', 'rooftop-7': 'elf', 'rooftop-7-ask': 'elf', 'rooftop-next': 'elf',
};
// The screen whose roll is a leap: she is in the air while the die is, and a
// leap that falls short leaves her in the scene named here until the reader
// chooses to climb.
const LEAP = 'rooftop-1', SHORT = 'hang';
// The book's step a screen plays, and what a fight, a check or a plain screen
// offers.
export const stepOf = at => /^rooftop-(\d+)/.exec(at)?.[1] ?? '';
export const isFight = at => stepOf(at) === '3';
export function choicesOf(at, words) {
  const own = isFight(at) ? words.fight : words.screens[at];
  return ['choices', 'made', 'missed', 'run', 'won', 'lost'].flatMap(k => Object.keys(own[k] ?? {}));
}

// Every number the game plays with, read out of the book's sentences: where the
// book says one twice (the list of who you are tonight, and the rule), both.
// [name, step ('' is the opening), the sentence].
const NUMBERS = [
  ['you.hp', '', /Hit Points \*\*(\d+)\*\*/], ['you.hp', '3', /Take it off your (\d+)/],
  ['you.ac', '', /Armor Class \*\*(\d+)\*\*/], ['you.ac', '3', /If it's \*\*(\d+) or more,\*\* he hits you/],
  ['you.first', '', /Initiative \*\*\+(\d+)\*\*/], ['you.first', '3', /Add \*\*(\d+)\*\* to yours/],
  ['you.hit', '', /Shortsword \*\*\+(\d+)\*\* to hit/], ['you.hit', '3', /On your turn,\*\* roll a d20 and add \*\*(\d+)\.\*\*/],
  ['you.die', '', /to hit, \*\*1d(\d+) \+/], ['you.die', '3', /you hit him: roll a d(\d+)/],
  ['you.harm', '', /to hit, \*\*1d\d+ \+ (\d+)\*\* damage/], ['you.harm', '3', /you hit him: roll a d\d+, add \*\*(\d+),\*\*/],
  ['him.hp', '3', /He has \*\*(\d+)\.\*\*/],
  ['him.ac', '3', /\*\*(\d+) or more,\*\* which is his Armor Class/],
  ['him.first', '3', /\*\* to yours and \*\*(\d+)\*\* to his/],
  ['him.hit', '3', /roll a d20 for him and add \*\*(\d+)\.\*\*/],
  ['him.die', '3', /he hits you, for a d(\d+) plus/],
  ['him.harm', '3', /he hits you, for a d\d+ plus \*\*(\d+)\.\*\*/],
  ['die.best', '3', /If the die itself shows a (\d+),\*\*/], ['die.worst', '3', /If it shows a \*\*(\d+),\*\* it always misses/],
  ['die.critical', '3', /you roll (\w+) d\d+s for it instead of one/],
  ['you.die', '3', /you roll \w+ d(\d+)s for it/], ['him.die', '3', /you roll \w+ d(\d+)s for it/],
  ['rooftop-1.add', '', /Acrobatics \*\*\+(\d+)\*\*/], ['rooftop-1.add', '1', /add your Acrobatics, \+(\d+)\./],
  ['rooftop-1.need', '1', /If the total is \*\*(\d+) or more/], ['rooftop-1.need', '1', /^- \*\*(\d+) or more:/m],
  ['rooftop-4.add', '', /Dexterity saving throw \*\*\+(\d+)\*\*/], ['rooftop-4.add', '4', /add yours for Dexterity, \*\*\+(\d+)\.\*\*/],
  ['rooftop-4.need', '4', /You need \*\*(\d+)\.\*\*/], ['rooftop-4.need', '4', /^- \*\*(\d+) or more:/m],
];

// The book spells out how many dice there are.
const COUNTS = { one: 1, two: 2, three: 3 };

const textOf = (r, step) => step ? r.steps.find(s => String(s.n) === step).text : r.lead;

// { rules, errors }: the numbers, and wherever the book no longer says one, or
// says it two ways.
export function rooftopRules(r) {
  const rules = {}, errors = [];
  for (const [name, step, says] of NUMBERS) {
    const [who, what] = name.split('.'), said = says.exec(textOf(r, step))?.[1], found = COUNTS[said] ?? Number(said), where = step ? `step ${step}` : 'the opening';
    if (!found) { errors.push(`${name}: ${where} no longer says it (${says.source})`); continue; }
    const had = (rules[who] ??= {})[what];
    if (had !== undefined && had !== found) errors.push(`${name}: the book says ${had}, and ${found} in ${where}`);
    rules[who][what] = found;
  }
  return { rules, errors };
}

// The book's step without what the page does for a reader: its rules (a quote),
// its list of where to go, and what to fetch before starting.
const OPENING_ONLY = /^\*\*(?:Get a twenty-sided die|You tonight:)/;
const story = text => text.split(/\n{2,}/).filter(p => !p.startsWith('>') && !p.startsWith('- ') && !OPENING_ONLY.test(p) && !p.startsWith('Keep going until'));
// What the book says a turn of the story comes to: "- **10 or more:** you land
// … Go to **2.**", its first letter a sentence's.
function outcome(text, when) {
  const said = new RegExp(`^- \\*\\*${when}:\\*\\* (.+?) Go to \\*\\*\\d+\\.\\*\\*$`, 'm').exec(text)?.[1];
  if (!said) throw new Error(`the rooftop: no "${when}" in the book's step`);
  return said[0].toUpperCase() + said.slice(1);
}
// The book tells a leap that falls short in one breath. Here she hangs until
// the reader has her climb, so its first sentence is told on the leap's screen
// and the rest opens the next one.
function fallsShort(r, rules) {
  const said = outcome(textOf(r, stepOf(LEAP)), `${rules[LEAP].need - 1} or less`), end = said.indexOf('. ') + 1;
  if (!end) throw new Error('the rooftop: a leap that falls short is one sentence, with nothing for the next screen');
  return [said.slice(0, end), said.slice(end + 1)];
}
// A step cut in two where the reader acts in the middle of it: the paragraphs
// before the one that starts so, and those from it on.
function cut(paragraphs, starts) {
  const i = paragraphs.findIndex(p => p.startsWith(starts));
  if (i < 1) throw new Error(`the rooftop: no paragraph starts "${starts}"`);
  return [paragraphs.slice(0, i), paragraphs.slice(i)];
}

// Each screen's story, in the book's words.
function stories(r, rules) {
  const at = n => story(textOf(r, String(n)));
  const [fall, up] = cut(at(6), 'The gutter lets go.'), [elf, ask] = cut(at(7), '"Who sent the letter?"');
  const [run, gap] = cut(story(r.lead), 'So now you\'re on a roof.'), [letter, bearer] = cut(at(5), 'You are the bearer.');
  return {
    'rooftop': run, 'rooftop-gap': gap, 'rooftop-1': at(1), 'rooftop-2': at(2), 'rooftop-5': letter, 'rooftop-2-read': [/^.*?\./.exec(bearer[0])[0]],
    'rooftop-3': at(3), 'rooftop-3-across': [fallsShort(r, rules)[1], ...at(3)], 'rooftop-3-ambush': at(3), 'rooftop-4': at(4),
    // The last sentence of the fall is where to go next, not the story.
    'rooftop-6': fall, 'rooftop-6-up': up.map(p => p.replace(/ Go to \*\*7\.\*\*$/, '')), 'rooftop-7': elf, 'rooftop-7-ask': ask,
    'rooftop-next': story(r.after.text),
  };
}

const paragraphs = list => blocks(list.join('\n\n'));
const choices = (list = {}) => Object.entries(list).map(([to, says]) => `<a class="roof-choice" href="#${to}">${inline(says)}</a>`).join('\n');
const turn = (name, says, list) => `<template data-on="${name}">${says ? `<p>${inline(says)}</p>` : ''}${choices(list)}</template>`;
const die = (words, rule, live) => `<div class="roof-roll"><button type="button" class="roof-die" aria-label="${words.die.label}"><span aria-hidden="true">${dieHtml(20, words.die.face)}</span></button>
<p class="roof-rule"${live ? ' aria-live="polite"' : ''}>${rule}</p></div>`;

// A roll is told in its own line, which a screen reader hears as it lands;
// what comes of it follows, with the next choice.
function check(at, r, words, rules) {
  const own = words.screens[at], text = textOf(r, stepOf(at)), { need } = rules[at];
  return `${die(words, inline(fill(own.rule, rules[at])))}
<p class="roof-said" aria-live="polite"></p>
<div class="roof-after" aria-live="polite"></div>
${turn('made', outcome(text, `${need} or more`), own.made)}
${turn('missed', at === LEAP ? fallsShort(r, rules)[0] : outcome(text, `${need - 1} or less`), own.missed)}`;
}
function fight(r, words) {
  const text = textOf(r, '3');
  return `<p class="roof-hp" aria-live="polite"></p>
${die(words, '', true)}
<p class="roof-said" aria-live="polite"></p>
<div class="roof-after" aria-live="polite"></div>
${turn('run', '', words.fight.run)}
${turn('won', outcome(text, 'He runs out first'), words.fight.won)}
${turn('lost', outcome(text, 'You run out first'), words.fight.lost)}`;
}

// A person to be next: who they are beside their name, the rest under it.
function friend({ name, text }) {
  const [who, ...rest] = text.split(/\n{2,}/);
  return `<details class="roof-friend"><summary>${inline(name)} <small>${inline(who.replace(/^\*(.*)\*$/, '$1'))}</small></summary>\n${blocks(rest.join('\n\n'))}\n</details>`;
}

// The game, a tab's panel. `book` is the line that sends a reader to the book,
// `ways` the list of the other ways in, under the first choice, and `reading`
// whether there is a Reading for the elf to hand over to.
export function rooftop(r, book, { ways, reading }) {
  const words = rooftopWords(), { rules, errors } = rooftopRules(r);
  if (errors.length) throw new Error(`the rooftop's numbers: ${errors.join('; ')}`);
  const told = stories(r, rules);
  const screen = (at, scene) => {
    const own = words.screens[at] ?? {}, n = stepOf(at);
    const title = own.title ?? (n ? r.steps.find(s => String(s.n) === n).title : at === 'rooftop' ? r.title : r.after.title);
    const said = own.line ? [`${told[at].join(' ')} ${own.line}`] : told[at];
    const onward = own.onward && reading ? `<a class="roof-choice is-onward" href="#reading">${inline(own.onward)}</a>\n` : '';
    const kind = own.kind ? `<p class="roof-kind">${inline(own.kind)}</p>\n` : '', others = at === 'rooftop' ? `\n${ways}` : '';
    return `<section class="roof-screen" data-at="${at}" data-scene="${scene}"${at === LEAP ? ` data-leap="${SHORT}"` : ''} aria-labelledby="${at}-title"${at === 'rooftop' ? '' : ' hidden'}>
${kind}<h2 id="${at}-title" tabindex="-1">${inline(title)}</h2>
${paragraphs(said)}
${isFight(at) ? fight(r, words) : own.rule ? check(at, r, words, rules) : at === 'rooftop-next' ? `${r.cast.map(friend).join('\n')}\n${choices(own.choices)}\n${book}` : `${onward}${choices(own.choices)}${others}`}
</section>`;
  };
  return `<section class="rooftop" id="the-rooftop" role="tabpanel" aria-labelledby="tab-rooftop" tabindex="-1" data-rules="${JSON.stringify(rules).replace(/"/g, '&quot;')}" hidden>
<div class="roof-picture" data-scene="${SCREENS.rooftop}" role="img" aria-label="${words.picture}"></div>
${Object.entries(SCREENS).map(([at, scene]) => screen(at, scene)).join('\n')}
</section>`;
}

// The same game as the book prints it, for a reader without scripts: the
// numbered steps one after another, each "go to 3" a link to its step.
export function rooftopPlain(r, book) {
  const goLinks = html => html.replace(/\b((?:go|back) to) <strong>(\d+)([.,]?)<\/strong>/gi, '<a href="#rooftop-$2">$1 <strong>$2</strong></a>$3');
  const step = (at, title, body) => `<section id="${at}"><h2>${title}</h2>\n${body}\n</section>`;
  return `<noscript><div class="roof-plain">
${step('rooftop', inline(r.title), goLinks(blocks(r.lead)))}
${r.steps.map(s => step(`rooftop-${s.n}`, `${s.n}. ${inline(s.title)}`, goLinks(blocks(s.text)))).join('\n')}
${step('rooftop-next', inline(r.after.title), `${blocks(r.after.text)}\n${r.cast.map(friend).join('\n')}\n${book}`)}
</div></noscript>`;
}
