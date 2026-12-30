// The classes, on the books tab: the list of all of them (#classes) and a page
// for each (#class-counsellor …), which the shelf gives way to
// (euphonia.classes.js). A friendly line first, the depth a click further in:
// a new class's page is its chapter's own way in, a core class's its entry in
// Classes in 1668 and what Euphonia adds to it (euphonia.openings.json). What
// a class does, level by level, is the builder's and the book's to say.
import { inline, blocks, fill } from '../src/euphonia/euphonia.markdown.js';
import { slug } from '../src/euphonia/euphonia.places.js';
import { alphabetical, blank, builderLink, classFacts, counted } from '../src/euphonia/euphonia.build.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = n => WORDS[n] ?? String(n);
// How many classes there are of each kind, in words, for the lines that say so.
export function classCounts({ new: added, core }) {
  const w = word(added.length);
  return { New: w[0].toUpperCase() + w.slice(1), core: word(core.length) };
}

export const classAddress = name => `class-${slug(name)}`;
const PEOPLE = 3;

// Every class as its card and its page need it, the book's new ones first.
function classesOf({ openings, classes, subclasses, characters, srd }) {
  const lineOf = characters.data.class_lines;
  return [
    ...openings.data.new.map(o => {
      const c = classes.data.find(x => x.name === o.name);
      return { ...o, isNew: true, rules: c, line: lineOf[o.name], subclasses: c.subclasses, place: c.place, firstFight: c.first_fight, facts: classFacts(c, counted(c.subclasses.length, 'subclass')) };
    }),
    // The Artificer's rules are in a book the SRD doesn't hold, so its card
    // names that book in place of facts.
    ...openings.data.core.map(o => {
      const c = srd.classes.find(x => x.name === o.name), ours = subclasses.data.filter(s => s.class_name === o.name);
      return { ...o, isNew: false, rules: c, line: lineOf[o.name], subclasses: ours, facts: c ? classFacts(c, ours.length && counted(ours.length, 'new subclass')) : inline(`From ${o.source}`) };
    }),
  ];
}

const card = c => `<li class="b-card"><a class="b-card-name" href="#${classAddress(c.name)}">${inline(c.name)}</a><span class="b-card-line">${inline(c.line)}</span><span class="b-card-facts">${c.facts}</span></li>`;
const group = (id, title, list) => `<section aria-labelledby="${id}">
<h3 id="${id}">${title}</h3>
<ul class="b-deck-cards">
${list.map(card).join('\n')}
</ul>
</section>`;

// A subclass: what the chapter's choosing table says of it, where it's in the
// table, opening to its scene and description.
const WHEN = [['fight', 'In a fight'], ['field', 'Off the field'], ['learn', 'To learn']];
const way = (s, row) => `<li><details class="class-way"><summary><h4>${inline(s.name)}</h4>${row?.start ? ' <span class="class-start">Start here</span>' : ''}${row
  ? `<span class="class-when">${WHEN.map(([k, label]) => `<span><b>${label}</b> ${inline(row[k])}</span>`).join(' ')}</span>` : ''}</summary>
${blocks(s.lead)}
</details></li>`;
const ways = list => `<ul class="class-ways">\n${list.join('\n')}\n</ul>`;
function waysIn(c) {
  if (!c.subclasses.length) return '';
  const named = name => c.subclasses.find(s => s.name === name);
  if (!c.choosing) return `<h3>New in Euphonia</h3>\n${ways(alphabetical(c.subclasses).map(s => way(s)))}`;
  const rows = alphabetical(c.choosing), rest = alphabetical(c.subclasses.filter(s => !rows.some(r => r.name === s.name)));
  return `<h3>Which one are you?</h3>
${ways(rows.map(r => way(named(r.name), r)))}${rest.length ? `\n<h3>And more</h3>\n${ways(rest.map(s => way(s)))}` : ''}`;
}

// Up to three people the globe places who have a sheet in the class, each from
// a different region and, where there's a choice, of another subclass. The
// regions are gone round from a different one for each class, or every page
// would open on Europe.
function peopleOf(name, turn, { people, regions, reading }) {
  const placed = new Map(people.data.directory.map(p => [p.name, p]));
  const roster = (reading?.data.roster ?? []).filter(p => p.class === name && placed.has(p.name));
  const names = regions.data.map(r => r.name), start = turn % names.length, seen = new Set(), out = [];
  for (const region of [...names.slice(start), ...names.slice(0, start)]) {
    const here = roster.filter(p => placed.get(p.name).region === region);
    const p = here.find(x => !seen.has(x.level3.subclass)) ?? here[0];
    if (!p || out.length === PEOPLE) continue;
    seen.add(p.level3.subclass);
    out.push(placed.get(p.name));
  }
  return out;
}

// `sheet(name)` is a person's links to their sheet; `bookOf(place)` the
// title and PDF of the book that prints a class or subclass.
export function classViews(d, { sheet, bookOf }) {
  const all = classesOf(d), added = all.filter(c => c.isNew), core = all.filter(c => !c.isNew);
  const view = (id, title, back, body) => `<div class="class-view" data-view="${id}" hidden>
<p class="class-back"><a href="#${back[0]}">${back[1]}</a></p>
<h2 tabindex="-1">${title}</h2>
${body.filter(Boolean).join('\n')}
</div>`;
  // On to the book: a new class's chapter, or each book that holds a
  // subclass the book adds to a class it doesn't.
  const waysOn = c => {
    if (c.isNew) return [`<a href="${bookOf(c.place).pdf}">Read the chapter</a>`];
    const books = new Map(c.subclasses.map(s => bookOf(s.place)).map(b => [b.title, b.pdf]));
    return [...books].map(([title, pdf]) => `<a href="${pdf}">Read <em>${inline(title)}</em></a>`);
  };
  const page = (c, i) => {
    const people = peopleOf(c.name, i, d);
    const on = [c.rules && `<a href="${builderLink({ ...blank(), classes: [{ class: c.name, level: 1, subclass: '' }] })}">Make one</a>`, ...waysOn(c)].filter(Boolean);
    return view(classAddress(c.name), inline(c.name), ['classes', 'All the classes'], [
      `<p class="class-line">${inline(c.line)}</p>\n<p class="b-card-facts">${c.facts}</p>`,
      blocks(c.isNew ? c.opening : c.entry),
      c.glance && `<h3>At a Glance</h3>\n${blocks(c.glance)}`,
      waysIn(c),
      c.firstFight && `<details class="class-fight"><summary><h3>Your first fight</h3></summary>\n${blocks(c.firstFight.text)}\n</details>`,
      people.length && `<h3>Someone who does this</h3>\n<ul class="catalog people-list">\n${people.map(p => `<li><span class="t">${inline(p.name)}</span><span class="e">${inline(p.place)} · ${sheet(p.name)}</span><p>${inline(p.line)}</p></li>`).join('\n')}\n</ul>`,
      on.length && `<p class="class-on">${on.join(' ')}</p>`,
    ]);
  };
  return [
    view('classes', 'The classes', ['books', 'Back to the books'], [
      `<p>${fill('{New} classes are new in Euphonia. The {core} you know are here too, with their place in 1668.', classCounts(d.openings.data))}</p>`,
      group('classes-new', 'New in Euphonia', added),
      group('classes-core', 'The classes you know', core),
    ]),
    ...all.map(page),
  ].join('\n');
}
