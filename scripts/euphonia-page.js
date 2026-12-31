import { existsSync, readFileSync } from 'node:fs';
import { euphoniaFiles } from './verify-euphonia.mjs';
import { avifSize, coverFile, coverSizes, coverWidths } from './euphonia-covers.mjs';
import { inline, blocks, fill } from '../src/euphonia/euphonia.markdown.js';
import { slug } from '../src/euphonia/euphonia.places.js';
import { worldData, fixturesData, calendarsData, reliefData, rosesData, bordersData } from './verify-euphonia-map.mjs';
import { capitalOf, ribbonLine, tonguesData } from './verify-euphonia-tongues.mjs';
import { THEMES, THEME_KEY, THEME_PARAM } from '../src/euphonia/euphonia.themes.js';
import { DRAFT_NOTE_HTML } from './euphonia-draft-note.mjs';
import { OPENING } from '../src/euphonia/euphonia.steps.js';
import { rooftop, rooftopPlain } from './rooftop.js';
import { classCounts, classViews } from './euphonia-classes.js';

const esc = s => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// The footer every Euphonia page carries, in the page's own text so a reader
// with scripting off and a crawler both have it: the copyright line, the ORC
// Notice and the SRD 5.2.1 attribution, all from Appendix E via the export.
// Under the globe's tabs the notices fold behind a License line, a click
// away (euphonia.licence.js opens them for an address or a print); a sheet,
// a page to print, carries them open.
export function euphoniaFooter(legal, { folded = false } = {}) {
  const slots = legal.orc_open_slots.length;
  const notices = `  <section aria-labelledby="orc-notice">
    <h2 id="orc-notice">ORC Notice</h2>
${legal.orc_notice_status === 'draft' ? `    <p class="draft">A draft${slots ? `: this notice still has ${slots} detail${slots === 1 ? '' : 's'} to fill in` : ''}.</p>\n` : ''}${legal.orc_notice.map(p => `    <p>${inline(p)}</p>`).join('\n')}
  </section>
  <section aria-labelledby="srd-attribution">
    <h2 id="srd-attribution">SRD 5.2.1</h2>
    <p>${inline(legal.srd_attribution)}</p>
    <p>${inline(legal.independence)}</p>
  </section>`;
  return `<footer class="legal">
  <p><a href="/">perceptual mechanics</a> · <a href="/text/">All the writing</a> · <a href="/euphonia/workshop/">From the Workshop</a></p>
  <p class="copyright">${esc(legal.copyright)}</p>
${folded ? `  <details class="licence">
  <summary>License</summary>
${notices}
  </details>` : notices}
</footer>`;
}

function catalog(items) {
  return `<ul class="catalog">\n${items.join('\n')}\n</ul>`;
}

// The map's stage: it fills the screen, under the page's title. Its globe
// waits for the script that draws it, as does the line under it
// (euphonia.lines.js), and its two buttons, Whole world and
// Contents, sit in the bar over it (euphonia/index.html). How to work the
// globe is out of sight until the globe has the keyboard's focus, and always
// there for a screen reader. Everything to read is in
// its panel: the contents, each region's chapter, the moment shown, how the
// map is made and the games.
function mapStage(d, world, fixtures, calendars, tongues) {
  const globe = `<div class="map-cell"><div class="map-disc" tabindex="0" role="group" aria-label="The globe" aria-describedby="map-help map-plenum-about">
<canvas class="map-ambient" aria-hidden="true"></canvas>
<canvas class="map-ambient map-plenum" aria-hidden="true"></canvas>
<canvas aria-hidden="true"></canvas>
<div class="map-labels"></div>
</div><p class="visually-hidden" id="map-plenum-about"></p>
<div class="map-foot" hidden><p class="map-line"><span></span> <button type="button"></button></p><p class="map-said" aria-live="polite"></p></div></div>`;
  return `<div class="map-globe">
${globe}
</div>
<div class="map-panel" role="dialog" aria-modal="false" aria-labelledby="map-panel-title">
<div class="map-panel-bar">
<p class="map-panel-back" hidden><button type="button">Contents</button></p>
<button type="button" class="map-panel-close" aria-label="Close panel">&#215;</button>
</div>
<h2 id="map-panel-title" class="map-panel-title" tabindex="-1"></h2>
${panelSections(d, world, fixtures, calendars, tongues)}
<section class="map-panel-pick" aria-labelledby="map-panel-pick-title" hidden>
<h3 id="map-panel-pick-title">The place you picked</h3>
<dl class="map-panel-facts"></dl>
<p class="map-panel-mention"></p>
<p class="map-panel-nearby" hidden><button type="button" class="map-panel-read"></button></p>
</section>
<div class="map-panel-region" hidden>
<p class="map-panel-actions"><button type="button" class="map-panel-zoom">Zoom to it</button> <span class="map-panel-theme" hidden><button type="button"></button></span></p>
<div class="map-panel-content"></div>
<details class="map-chapter-more map-panel-placed"><summary><h3 id="map-panel-places-title">Places on the map</h3></summary>
<ul class="map-panel-places" aria-labelledby="map-panel-places-title"></ul>
</details>
${d.regions.status === 'draft' ? `${DRAFT_NOTE_HTML}\n` : ''}</div>
</div>
<p class="map-status" aria-live="polite"></p>
<div class="map-peek" hidden><p class="map-peek-label"></p><button type="button" class="map-peek-back">Back to entry</button></div>
<p class="map-help visually-hidden" id="map-help">Drag the globe across, or focus it and use the left and right arrows, to spin it on its axis; drag up or down, or use the up and down arrows, to look down on it from farther north or farther south, as far as the poles. The wheel, a pinch, or + and − zoom; 0 sets it home again. A region's name opens its chapter beside the globe, and Contents lists every chapter and the rest of the book's pages. Click or tap a place, or press Enter on the globe for the place at its centre: the panel gives its time, its sun and its tide, and opens its region's chapter at that place, or where the chapter names it.</p>
<noscript><p class="map-help">The map and its pages are drawn in the page by script.</p></noscript>`;
}

// The front door (the front-door brief, 16 November 2026), the panel's first
// page on a first visit: what Euphonia is, in the first sentences of the
// book's Welcome and its Pitch; one moment of it, warmth before rules, from
// Life in 1668; three ways in, by who the reader is, the first the games a
// table can play tonight; and what the books leave open to build on
// (euphonia.welcome.json, euphonia.adventures.json). Every word of it is the
// book's but the doors' names.
// A sentence ends at its stop, before the space and the capital (or the
// emphasis) the next begins with.
const sentences = md => md.split(/(?<=[.?!])\s+(?=[*“A-Z])/);
// The moment stops before the sentence that sends the reader elsewhere in the
// book: a cross-reference in parentheses, "(The World in 1668, The Mark)".
const CROSS_REFERENCE = /\([A-Z][^)]*,[^)]*\)/;
// A paragraph's bold lead ("**Ready to run.**"), which names it rather than says it.
const LEAD = /^\*\*[^*]+\*\*\s*/;
// The doors' names, as the Reading's frame words them; without the Reading
// the Welcome is the front door, under the names it has always had. The
// builder's is the page's own, for a reader who hasn't been before.
const doorNames = () => ({ make: 'Make a character', ...(hasReading() ? readingFrame().doors : { play: 'Play tonight', explore: 'Explore the world' }) });
// The ways in under a front door's first choice: [address, name].
const waysIn = (list, more = '') => `<nav class="ways-in" aria-label="Other ways in">
<ul>
${list.map(([to, name]) => `<li><a href="#${to}">${esc(name)}</a></li>`).join('\n')}
</ul>${more}
</nav>`;
// The quiet line for those who build on the setting, on either front door.
const forBuilders = welcome => `<p class="welcome-open">${inline(sentences(welcome.building.replace(LEAD, ''))[0])} <a href="#orc-notice">The ORC Notice</a></p>`;
function welcomePage(welcome, games) {
  const tonight = games.filter(g => g.ready);
  if (!tonight.length) throw new Error('euphonia: no game in Adventures and Hooks is Ready to run, for the front door\'s first way in');
  const moment = sentences(welcome.moment.text);
  const cut = moment.findIndex(t => CROSS_REFERENCE.test(t)), told = cut < 0 ? moment : moment.slice(0, cut);
  const door = (title, body) => `<h3>${title}</h3>\n${body}`;
  const ways = items => `<ul class="welcome-ways">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
  const page = (id, name) => `<button type="button" data-page="${id}">${name}</button>`;
  return `<section class="map-panel-page map-panel-welcome" data-page="welcome" data-title="Welcome to Euphonia" data-address hidden>
<p class="welcome-lead">${inline(sentences(welcome.opening[0])[0])}</p>
<p>${inline(sentences(welcome.pitch[0])[0])}</p>
<figure class="welcome-moment">
<blockquote><p>${inline(told.join(' '))}</p></blockquote>
<figcaption>${esc(welcome.moment.where.replace(/^[^,]+, /, ''))}</figcaption>
</figure>
<details class="welcome-more"><summary>More about Euphonia</summary>
${[...welcome.opening, ...welcome.world].map(p => `<p>${inline(p)}</p>`).join('\n')}
</details>
${door(esc(doorNames().play), `${tonight.map(g => `<p>${inline(g.ready.replace(LEAD, ''))}</p>`).join('\n')}
${ways([page('games', 'Adventures and Hooks')])}`)}
${door(esc(doorNames().make), ways([...(hasReading() ? ['<a href="#reading" data-leave="tab-reading">The Reading</a>'] : []), '<a href="#builder" data-leave="tab-builder">The character builder</a>']))}
${door(esc(doorNames().explore), ways(['<button type="button" data-leave>The globe</button>', '<a href="#regions">The State of the World</a>', page('people', 'People')]))}
${forBuilders(welcome)}
</section>`;
}

// The door for somebody who wants to play now: three ways to, by who is there,
// and the whole list after them.
function tonightPage(books, links) {
  const { pdf } = books.find(b => b.title === 'A First Look');
  return `<section class="map-panel-page map-panel-tonight" data-page="tonight" data-title="${esc(doorNames().play)}" data-address hidden>
<ul class="tonight-ways">
<li><a href="#rooftop" data-leave="tab-rooftop">By yourself, ten minutes.</a> You’re on a roof in Venice.</li>
<li><a href="${drive(links, pdf)}">With friends, two evenings.</a> The same roof, and the people the elf had in mind.</li>
<li><a href="#module-venice">One night, five characters ready.</a> Venice has a report it means to sell. See that it doesn’t.</li>
</ul>
<p><a href="#games">More adventures</a></p>
</section>`;
}

// What Euphonia is, at the foot of every tab, in the book's first paragraph;
// the rest of its welcome is the Welcome page's (euphonia.welcome.json).
const opening = welcome => `${inline(welcome.opening[0])} <a href="#welcome">Welcome to Euphonia</a>`;
function colophon(welcome) {
  return `<section class="colophon" aria-labelledby="colophon-title">
<h2 id="colophon-title">What is Euphonia?</h2>
<p>${opening(welcome)}</p>
</section>`;
}

// The theme switcher, beside Contents and Pause motion: a labelled list,
// hidden until the script that runs it does, and a line that says aloud what
// changed.
export function themePick() {
  return `<label class="theme-pick" hidden>Theme <select id="theme-pick">${THEMES.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><span class="visually-hidden" id="theme-said" aria-live="polite"></span>`;
}

// The Reading appears only once the book has exported it, and is then the
// front door: its first screen carries the other ways in, in the page itself
// so they stand even if the Reading's data doesn't load. Its opening is in
// the page too, as start() in euphonia.reading.ui.js draws it, so a visit sees
// it without waiting on the whole file: the stranger at the crossroads, or for
// one who skipped the stranger the plain questions (euphonia.tabs.js shows
// which). The buttons come with the file.
const READING = new URL('../src/euphonia/euphonia.reading.json', import.meta.url);
const hasReading = () => existsSync(READING);
export const readingPictures = () => JSON.parse(readFileSync(new URL('../src/euphonia/euphonia.reading.pictures.json', import.meta.url), 'utf8'));
const readingFile = () => (hasReading() ? JSON.parse(readFileSync(READING, 'utf8')) : null);
const readingFrame = () => readingFile()?.data.frame ?? null;
function reading(welcome, firstLook) {
  const frame = readingFrame();
  if (!frame) return '';
  const { doors, intro, plain } = frame, { opening } = readingPictures();
  return `<section class="reading is-door" id="the-reading" role="tabpanel" aria-labelledby="tab-reading" tabindex="-1" data-first-look="${firstLook}" hidden>
<div class="r-bar"><span class="r-act"></span><ol class="r-road" aria-hidden="true"></ol><a class="r-door" href="#builder" hidden>${esc(doors.know)}</a></div>
<div class="r-stage is-still"><div class="r-picture" data-frame="intro" data-drawing="reading/${opening.file}" role="img" aria-label="${esc(opening.alt)}"></div><h2 data-frame="intro">${esc(intro.title)}</h2><p class="r-lede" data-frame="intro">${inline(intro.text)}</p><h2 data-frame="plain" hidden>${esc(plain.title)}</h2><p class="r-lede" data-frame="plain" hidden>${inline(plain.text)}</p><p role="status">Opening the reading…</p></div>
${waysIn([['tonight', doors.play], ['globe', doors.explore], ['builder', doors.know]], `\n${forBuilders(welcome)}`)}
</section>`;
}

// Where the rooftop (scripts/rooftop.js) sends a reader next: the book it is
// from, with the shelf's line for it.
function rooftopBook(r, { rows }, href) {
  const { line } = rows.flatMap(x => x.books).find(b => b.book === r.book);
  return `<p class="roof-book"><a href="${href}">${esc(r.book)}</a> ${inline(line)}</p>`;
}

// The tabs over the map and the builder. Hidden until the script that runs
// them does: without it, the page is the map and its text.
// On a phone they are a bar along the bottom, an icon over a word; the icons
// are drawn 24 by 24, in the word's colour, and have nothing to say of their own.
const TAB_ICONS = {
  reading: '<path d="M12 21V4M12 5.5h7l2 2-2 2h-7M12 11.5H5l-2 2 2 2h7"/>',
  rooftop: '<path d="M2 14.5 12 7.5l10 7M4.5 13v7.5h15V13M10 20.5V16h4v4.5"/><path d="M19.3 2.2a2.9 2.9 0 1 0 2.5 4.1 2.7 2.7 0 0 1-2.5-4.1z"/>',
  map: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3.4 3 3.4 14 0 17M12 3.5c-3.4 3-3.4 14 0 17"/>',
  builder: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5c.6-4.4 3.4-6.5 7-6.5s6.4 2.1 7 6.5"/>',
  books: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
};
// Each tab: its name, the panel it opens, and its words, of which a phone
// shows the last (tab-long is the rest).
const TABS = [['rooftop', 'the-rooftop', 'The', 'Rooftop'], ['reading', 'the-reading', 'The', 'Reading'], ['map', 'map-figure', '', 'Globe'], ['builder', 'character-builder', 'Character', 'Builder'], ['books', 'the-books', 'The', 'Books']];
function tabs() {
  const tab = ([name, panel, long, word]) => {
    // The name whole, as a sentence has it; the Reading is a proper name.
    const open = name === 'map', label = `${long} ${name === 'reading' ? word : word.toLowerCase()}`;
    return `<button type="button" role="tab" id="tab-${name}" aria-controls="${panel}" aria-selected="${open}"${open ? '' : ` tabindex="-1" aria-label="${label}"`}><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICONS[name]}</svg>${long ? `<span class="tab-long">${long} </span>` : ''}${word}</button>`;
  };
  return `<div class="euphonia-tabs" role="tablist" aria-label="Euphonia" hidden>
${TABS.filter(([name]) => name !== 'reading' || hasReading()).map(tab).join('\n')}
</div>`;
}

// The ribbons in place of a title: Euphonia in the languages of the cultures
// the book names, ordered so look-alikes stand apart, as one line that runs
// leftward across the top ribbon and back rightward along the bottom, like a
// belt round a wheel at the window's left edge: the bottom carries the line
// in reverse and runs the same loop backwards, so a word leaving the top comes
// straight in on the bottom. Each carries the line twice, the second time
// hidden, so its drift can wrap without a seam. The top is the one a reader
// reaches; the bottom only repeats it, so it's hidden from them.
function ribbons(regions, tongues) {
  const order = regions.map(r => r.name);
  const words = ribbonLine(regions, tongues);
  const item = t => `<li><span lang="${esc(t.lang)}" title="${esc(`${t.language}: ${t.sense}`)}">${esc(capitalOf(t))}</span></li>`;
  const list = words.map(item).join(''), back = words.toReversed().map(item).join('');
  const names = order.filter(name => words.some(t => t.region === name));
  return [`<div class="ribbon ribbon-top" role="region" tabindex="0" aria-label="Euphonia, in the languages of ${esc(names.join('; '))}">
<div class="ribbon-track"><ul class="ribbon-words">${list}</ul><ul class="ribbon-words ribbon-copy" aria-hidden="true">${list}</ul></div>
</div>`, `<div class="ribbon ribbon-bottom" aria-hidden="true">
<div class="ribbon-track"><ul class="ribbon-words ribbon-echo">${back}</ul><ul class="ribbon-words ribbon-copy">${back}</ul></div>
</div>`];
}

// Where each word on the ribbons comes from, and the languages whose
// dictionaries gave none.
function ribbonsPage(tongues) {
  const source = s => `<a href="${esc(s.url)}">${esc(s.title)}</a>, ${esc(s.by)}${s.year ? `, ${s.year}` : ''}`;
  return `<section class="map-panel-page" data-page="ribbons" data-title="The ribbons" hidden>
<p class="note">${esc(tongues.about)}</p>
${catalog(tongues.tongues.map(t => `<li><span class="t" lang="${esc(t.lang)}">${esc(t.word)}</span><span class="e">${esc(t.language)}${t.roman ? ` · <i>${esc(t.roman)}</i>` : ''}${t.dated ? ` · attested ${esc(t.dated)}` : ''}</span><span class="n">“${esc(t.sense)}” ${source(t.source)}</span></li>`))}
<p class="note">${esc(tongues.spelling)}</p>
<h3>No word found</h3>
${catalog(tongues.unfound.map(u => `<li><span class="t">${esc(u.language)}</span><span class="n">Searched: ${u.searched.map(esc).join('; ')}.</span></li>`))}
</section>`;
}

// Everyone the book names for a table to meet, on one page: the directory
// (euphonia.people.json), each person by name, line and the place they
// stand, linked to that place in their region's chapter, where their full
// entry is; then the book's Notable People, its guidance for a table. A
// reader can narrow it to one region or search it by name
// (euphonia.people.js); without script it's all there, in order.
// Someone with a character sheet the site can show links to it, with the
// class its title gives (euphonia.sheets.json), wherever the book names them
// for a table: the People page and their region's chapter. The link opens
// the sheet in a dialog (euphonia.sheet.js), or as its own page without
// script.
// A person's sheets: their level 3 build from the Reading first, which a
// newcomer can play, opened in the builder by id; then the book's sheet at
// their full level.
let levelThree = null;
function sheetLink(sheets, name) {
  levelThree ??= new Map((readingFile()?.data.roster ?? []).filter(p => p.build).map(p => [p.name, p.id]));
  const sh = sheets.find(x => x.name === name), id = levelThree.get(name);
  const full = sh ? `<a class="sheet-link" href="/euphonia/sheets/${esc(sh.file)}">${id ? 'At full strength' : 'Character sheet'}</a> (${esc(sh.line)})` : '';
  return id ? `<a href="/euphonia/?person=${esc(id)}#builder">Character sheet</a>${full ? ` · ${full}` : ''}` : full;
}
// A person the book places (their entry's @at line) is named by a button
// that turns the globe to them (euphonia.map.js); one it doesn't yet place,
// by their name alone.
function personName(name, at) {
  return at ? `<button type="button" class="map-person" data-person="${esc(name)}">${esc(name)}<span class="visually-hidden">, on the globe</span></button>` : esc(name);
}
// A region chapter's text with people in it. A person's short entry opens
// with their name, which turns the globe to them, and ends with their sheet;
// the @at line under it is the book's, for the gazetteer, not the reader. A
// full entry follows its short one as the book's own paragraphs. A heading
// in it is an h5 under a realm's h4 (People to Meet in Paris). `named` is
// each person's name as it shows.
const AT_LINE = /\n<!-- @at [^\n]*-->$/;
function withPeople(text, named, sheets) {
  return text.trim().split(/\n{2,}/).map(chunk => {
    const heading = chunk.match(/^##### (.+)$/);
    if (heading) return `<h5>${inline(heading[1])}</h5>`;
    const lead = chunk.match(/^\*\*(.+?)\.\*\* /);
    if (!lead || !named.has(lead[1])) return blocks(chunk);
    const sheet = sheetLink(sheets, lead[1]);
    return `<p><strong>${named.get(lead[1])}.</strong> ${inline(chunk.slice(lead[0].length).replace(AT_LINE, '').replace(/\n/g, ' '))}${sheet ? ` <span class="sheet-ref">${sheet}</span>` : ''}</p>`;
  }).join('\n');
}
// A chapter's Realms, as the book has them: the intro, then each realm
// (####) as a fold under the anchor the directory links to, holding its text
// and the people met there.
function chapterRealms(r, text, sheets, people) {
  const [intro, ...parts] = text.split(/^#### (.+)$/m);
  const folds = [];
  for (let i = 0; i < parts.length; i += 2) {
    const fold = r.folds.find(f => f.name === parts[i]);
    if (!fold) throw new Error(`euphonia: ${r.name}'s Realms names ${parts[i]}, which isn't one of its folds`);
    const named = new Map(fold.people.map(name => [name, personName(name, people.get(name).at)]));
    folds.push(`<details class="map-chapter-place" id="${esc(fold.anchor)}"><summary><h4>${esc(fold.name)}</h4></summary>\n${withPeople(parts[i + 1], named, sheets)}\n</details>`);
  }
  return `${blocks(intro.trim())}\n${folds.join('\n')}`;
}
function peoplePage(people, regions, status, sheets) {
  const sheet = name => sheetLink(sheets, name);
  const groupOf = (id, title, body) => `<section class="people-group" data-group="${id}" aria-labelledby="people-${id}">
<h3 id="people-${id}">${esc(title)}</h3>
${body}
</section>`;
  const regional = regions.map(r => groupOf(slug(r.name), r.name, `<ul class="catalog people-list">
${people.directory.filter(p => p.region === r.name).map(p => `<li class="person" data-name="${esc(p.name)}"><span class="t">${personName(p.name, p.at)}</span><span class="e"><a href="#${esc(p.anchor)}">${esc(p.place)}</a>${sheet(p.name) ? ` · ${sheet(p.name)}` : ''}</span><p>${inline(p.line)}</p></li>`).join('\n')}
</ul>`));
  // Notable People, as the book has it: its paragraphs of guidance, a sidebar
  // among them, and its index of the full entries, each pointing to its place.
  // It's guidance, not a group of people, so the finding hides it rather than
  // counting it.
  const notable = people.notable.blocks.map(b => (b.kind === 'paragraph' ? blocks(b.text) : `<ul>${b.items.map(i => `<li>${inline(i)}</li>`).join('')}</ul>`)).join('\n');
  return `<section class="map-panel-page map-panel-people" data-page="people" data-title="People" hidden>
<div class="people-find" hidden>
<label>Region <select class="people-in"><option value="">Everyone</option>${regions.map(r => `<option value="${slug(r.name)}">${esc(r.name)}</option>`).join('')}</select></label>
<label>Name <input type="search" class="people-name" autocomplete="off" spellcheck="false"></label>
</div>
<p class="people-said note" aria-live="polite" hidden></p>
${regional.join('\n')}
<section class="people-notes" id="notable-people" aria-labelledby="people-notable-people">
<h3 id="people-notable-people">${esc(people.notable.title)}</h3>
${notable}
</section>
${status === 'draft' ? DRAFT_NOTE_HTML : ''}
</section>`;
}

// In each section of a chapter, the first mention of each place its @places
// line names, and of each title, ruler or power its @names line places, is a
// button that turns the globe there (euphonia.map.js). A place is matched as
// the book writes it, a name whatever its case ("The shah", "the shah"), and
// both accents aside, as the map finds a place in a chapter ("Nojpeten"
// finds "Nojpetén"). Text already in a link or a button is left as it is,
// and so is a fold's summary, which can't hold a button of its own.
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '');
function globeMarks(r) {
  const id = slug(r.name);
  const mark = (text, flags, attr) => ({
    re: new RegExp(`(?<![\\p{L}])${escapeRe(fold(esc(text)))}(?![\\p{L}])`, flags),
    button: shown => `<button type="button" class="map-mark" data-region="${id}" ${attr}>${shown}<span class="visually-hidden">, on the globe</span></button>`,
  });
  return [
    ...r.places.map(p => mark(p.name, 'u', `data-place="${esc(p.name)}"`)),
    ...(r.names ?? []).map(n => mark(n.name, 'iu', `data-name="${esc(n.name)}"`)),
  ];
}
function globeLinks(html, marks) {
  const left = [...marks];
  let inside = 0;
  return html.split(/(<[^>]+>)/).map(part => {
    if (part.startsWith('<')) {
      if (/^<(a|button|summary)\b/i.test(part)) inside++;
      else if (/^<\/(a|button|summary)>/i.test(part)) inside--;
      return part;
    }
    let out = '', rest = part;
    while (!inside && left.length) {
      // Matched in the text with its accents folded away, each folded
      // character keeping the index of the one it came from, and cut from
      // the text as written.
      let folded = '';
      const from = [];
      [...rest].reduce((at, ch) => { for (const f of fold(ch)) { folded += f; from.push(at); } return at + ch.length; }, 0);
      let first = null;
      for (const m of left) {
        const found = m.re.exec(folded);
        if (found && (!first || found.index < first.found.index)) first = { m, found };
      }
      if (!first) break;
      const start = from[first.found.index], end = from[first.found.index + first.found[0].length - 1] + 1;
      out += rest.slice(0, start) + first.m.button(rest.slice(start, end));
      rest = rest.slice(end);
      left.splice(left.indexOf(first.m), 1);
    }
    return out + rest;
  }).join('');
}

// The character builder's panel: its choices beside the sheet they make. The
// rules load when it first opens, and the script fills both sides. Its id
// isn't the address's #builder, which names the tab, so opening that address
// doesn't scroll the tabs away. Until they load, the form shows the shape of
// its opening chapters, each a card with its title and the places its fields
// will stand (the Class's a few choice cards), unread by a screen reader,
// which hears the status instead.
// A deck's ghost is one row of cards: three, as many as a deck sets in a row
// across the form at its widest (euphonia.css, .b-deck).
const GHOST_ROW = 3;
const ghost = ({ title, deck }) => `<div class="b-ghost"><p class="b-ghost-title">${esc(title)}</p>${deck
  ? `<span class="b-ghost-deck">${'<span class="b-ghost-card"></span>'.repeat(GHOST_ROW)}</span>`
  : '<span class="b-ghost-label"></span><span class="b-ghost-field"></span>'}</div>`;
function builder() {
  return `<section class="builder" id="character-builder" role="tabpanel" aria-labelledby="tab-builder" tabindex="-1" hidden>
<form class="builder-form" aria-label="Your character's choices" aria-busy="true" novalidate>
<p class="builder-status" role="status">Loading the rules…</p>
<div class="b-skeleton" aria-hidden="true">${OPENING.map(ghost).join('')}</div>
</form>
<article class="sheet" aria-labelledby="sheet-title" tabindex="0" hidden></article>
</section>`;
}

// The panel's pages, each shown on its own: the contents; the moment the
// map shows (its readouts, filled as time runs); how the map is made; the
// games; and each region's chapter, as a template the panel
// copies when the region opens.
// The states of 1668: whose they are, under what licence, how they're drawn,
// and every change from the record, from the vendored provenance.
function bordersNote({ provenance: b, polities, fronts }) {
  const changes = b.corrections.map(c => `${esc(c.row)} ${c.at ? `at ${esc(c.at.name)}` : `in ${esc(c.within.country)}${c.within.southOf ? ` south of ${esc(c.within.southOf.name)}` : ''}`} ${c.to ? `to ${esc(c.to)}` : 'dropped'} (${c.region ? `the book: “${esc(c.because[0])}”` : `<a href="${esc(c.source.url)}">${esc(c.source.title)}</a>`})`).join('; ');
  const departs = [...polities.filter(q => q.kind === 'departs'), ...fronts].map(d => esc(d.star.replace(/^✦\s*/, ''))).join(' ');
  return `<p class="note">The states of ${b.year} are Seshat's Cliopatria (<a href="https://github.com/Seshat-Global-History-Databank/cliopatria">release ${esc(b.release)}</a>, <a href="${esc(b.licence)}">CC BY 4.0</a>; ${esc(b.cite)}), cut back from the shore this map draws and simplified as its coasts are. Each region's chapter says which of its states had firm edges and which were zones. A fine line is a firm edge, drawn and argued over. Elsewhere a band of wash runs along the inside of a state's edge, as Dutch colourists coloured boundaries, with no line under it: a people's country, not a surveyor's mark. Changed from the record: ${changes}.</p>
<p class="note">✦ marks where the book departs from the record, drawn from its chapters: dashed where the book names a firm side, washed where it names a zone, and a dotted ring for a front. ${departs}</p>`;
}
// The books, on the rows and with the lines the site gives them
// (euphonia.shelf.json). Each stands as its cover, its PDF's first
// page (euphonia.covers.json, drawn by scripts/euphonia-covers.mjs), over the
// book's page count and size, read from the PDF on Google Drive
// (euphonia.links.json) that it opens, and, where the site holds the book,
// the part that holds it: the globe's chapters, the classes on this tab, a
// module's page.
const drive = (links, pdf) => `https://drive.google.com/file/d/${links.drive[pdf]}/view`;
const moduleAddress = m => `module-${m.key}`;
const HELD = { setting: ['#regions', 'See it on the globe'], classes: ['#classes', 'Browse the classes'] };
function heldAt(b, modules) {
  const m = modules.find(x => x.pdf === b.pdf);
  return m ? [`#${moduleAddress(m)}`, 'Get the sheets'] : HELD[b.key];
}
// Sizes as a reader's file browser gives them: decimal megabytes, to two
// figures.
const megabytes = bytes => `${Number((bytes / 1e6).toPrecision(2))} MB`;
// The cover beside the title says nothing the title doesn't, so it's
// decorative: its link is the PDF's link again, for the eye and the pointer,
// out of the tab order and the accessibility tree. Its width and height are
// the image's own, so the shelf keeps its shape while it loads.
function cover(b, line, modules, links, covers) {
  const at = heldAt(b, modules), c = covers.books[b.pdf], pdf = drive(links, b.pdf), widths = coverWidths(), largest = coverFile(c.cover, widths.at(-1));
  const { width, height } = avifSize(readFileSync(new URL(`../public/${largest}`, import.meta.url)));
  return `<li class="book">
<a class="book-cover" href="${pdf}" tabindex="-1" aria-hidden="true"><img src="/${esc(largest)}" srcset="${widths.map(w => `/${esc(coverFile(c.cover, w))} ${w}w`).join(', ')}" sizes="${coverSizes()}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async" data-own-theme="${esc(b.theme)}"></a>
<div class="book-about">
<h3 class="book-title">${esc(b.title)}</h3>
<p class="book-line">${inline(line)}</p>
<p class="book-size">${c.pages} pages · ${megabytes(c.bytes)}</p>
<p class="book-go"><a href="${pdf}">Read the PDF<span class="visually-hidden"> of ${esc(b.title)}</span></a>${at ? `<a href="${at[0]}">${esc(at[1])}</a>` : ''}</p>
</div>
</li>`;
}
// The books tab's panel: the shelf (what Euphonia is, then each row's books
// under its name, then the books linked in words). The classes, which take its
// place, come when the tab first opens (classesHtml, euphonia.classes.js):
// they'd be a fifth more page for everyone who never asks for them.
function booksPanel(d) {
  const { links, covers, shelf: { rows, below }, welcome: { data: welcome }, modules: { data: { books, modules } } } = d;
  const titled = title => books.find(b => b.title === title);
  return `<section id="the-books" role="tabpanel" aria-labelledby="tab-books" tabindex="-1" hidden>
<div class="shelf" data-view="books">
<p class="shelf-opening">${opening(welcome)}</p>
${rows.map(r => `<section class="shelf-row" aria-labelledby="shelf-${slug(r.name)}">
<h2 id="shelf-${slug(r.name)}" class="shelf-heading">${esc(r.name)}</h2>
<ul class="shelf-books">
${r.books.map(({ book, line }) => cover(titled(book), line, modules, links, covers)).join('\n')}
</ul>
</section>`).join('\n')}
${below.map(({ book, line }) => `<p class="shelf-below"><a href="${drive(links, titled(book).pdf)}">${esc(book)}</a> ${inline(line)}</p>`).join('\n')}
</div>
</section>`;
}
export function classesHtml(d = euphoniaFiles()) {
  return classViews({ ...d, reading: readingFile() }, {
    sheet: name => sheetLink(d.sheets.data, name),
    bookOf: place => {
      const { title, pdf } = d.modules.data.books.find(b => b.key === (place === 'border' ? 'border' : 'classes'));
      return { title, pdf: drive(d.links, pdf) };
    },
  });
}
// A module's page: what a table needs, as the book says it; its
// pregenerated characters' sheets, each opened over the page; its Roll20
// game, where its DM invites the players; and its PDF.
function modulePage(m, links) {
  return `<section class="map-panel-page" data-page="${moduleAddress(m)}" data-title="${esc(m.title)}" data-address hidden>
<p><strong>You need</strong> ${inline(m.need)}</p>
<h3>The pregenerated characters</h3>
${catalog(m.pregens.map(p => `<li><span class="t"><a class="sheet-link" href="/euphonia/sheets/${esc(p.file)}">${esc(p.name)}</a></span><span class="e">${esc(p.line)}${p.role ? ` · ${esc(p.role)}` : ''}</span></li>`))}
<h3>To play</h3>
<ul>
<li><a href="https://app.roll20.net/campaigns/details/${links.roll20[m.key]}">The game on Roll20</a>, where its DM invites the players</li>
<li><a href="${drive(links, m.pdf)}">The module as a PDF</a>, on Google Drive</li>
</ul>
</section>`;
}

// How many of a chapter's sections stand open under its opening: Playing
// Here, the first in every region's chapter (the globe-people test holds it).
const OPEN_SECTIONS = 1;
// The panel's Contents: the site's groups (euphonia.contents.json), each entry
// its name with a line under it, the whole of it the entry's to press. A
// group's address isn't its heading's id, or the browser would jump the window
// to it as well.
function contentsPage({ contents, regions, openings }) {
  const lines = contents.groups.find(g => g.regions).regions, names = regions.data.map(r => r.name);
  const odd = [...names.filter(n => !lines[n]).map(n => `the region ${n} has no line`), ...Object.keys(lines).filter(n => !names.includes(n)).map(n => `"${n}" is no region`)];
  if (odd.length) throw new Error(`euphonia.contents.json: ${odd.join('; ')}`);
  const entry = (name, line, way) => `<li>${way(esc(name))}<p>${esc(fill(line, classCounts(openings.data)))}</p></li>`;
  const button = attr => name => `<button type="button" ${attr}>${name}</button>`;
  const listed = g => (g.regions
    ? names.map(n => entry(n, lines[n], button(`data-region="${slug(n)}"`)))
    : g.entries.filter(e => e.tab !== 'reading' || hasReading()).map(e => entry(e.name, e.line, e.page ? button(`data-page="${e.page}"`) : name => `<a href="${e.go}" data-leave="tab-${e.tab}">${name}</a>`)));
  return `<nav class="map-panel-page map-panel-contents" aria-label="Contents" data-title="Contents" data-address hidden>
${contents.groups.map(g => `<h3${g.id ? ` data-group="${g.id}" tabindex="-1"` : ''}>${esc(g.name)}</h3>\n<ul>\n${listed(g).join('\n')}\n</ul>`).join('\n')}
${regions.status === 'draft' ? `${DRAFT_NOTE_HTML}\n` : ''}</nav>`;
}
function panelSections({ regions, adventures, hidden, people, sheets, welcome, modules, links, contents, openings }, world, fixtures, calendars, tongues, relief = reliefData()) {
  const cited = Object.values(calendars.sources).map(s => `<a href="${esc(s.url)}">${esc(s.title)}</a>`).join(', ');
  const lakes = world.historic.map(l => `${esc(l.name)} (${esc(l.date)})`).join(', ');
  const versions = [...new Set(world.provenance.files.map(f => f.version))].join(' and ');
  const directory = new Map(people.data.directory.map(p => [p.name, p]));
  // A game whose "Ready to run" one-shot is a module ("*Euphonia: The Venice
  // Job*, …") leads to that module's page.
  const moduleOf = g => modules.data.modules.find(m => g.ready?.includes(`*Euphonia: ${m.title}*`));
  return `${contentsPage({ contents, regions, openings })}
${welcomePage(welcome.data, adventures.data)}
<section class="map-panel-page map-panel-moment" data-page="moment" data-title="This moment" hidden>
<p class="map-readout">The world between 1 November 1668 and 31 October 1669, on one globe.</p>
<table class="map-dates" hidden>
<caption>The same moment, as each kept the date</caption>
<thead><tr><th scope="col">Calendar</th><th scope="col">Date</th><th scope="col">The Hidden (Euphonia)</th><th scope="col">Kept in</th></tr></thead>
<tbody></tbody>
</table>
<p class="map-tide" hidden></p>
<p class="map-moon" hidden><svg viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true" focusable="false"><circle class="face" r="1"/><path class="lit"/></svg><span></span></p>
</section>
<section class="map-panel-page" data-page="about" data-title="About the map" hidden>
<blockquote class="map-rule">
${hidden.data.tide.map(p => `<p>${inline(p)}</p>`).join('\n')}
<p class="by">From Euphonia, Scott Cohen's setting: not history. ${esc(hidden.data.where)}.</p>
<p class="by">How the map reads it, where the rule leaves it to the DM (Scott, 1 November 2026): a night runs from sunset to sunrise in each place's own calendar, so the dark half begins at sunset on its first night and ends at sunrise after its last. Where a place's calendar has no 31 October, its half and open nights are as the DM says. The moon, the sun and the dates the rule reads are computed; the rule is Scott's.</p>
</blockquote>
<p class="note">Coasts, lakes and rivers are Natural Earth's (public domain, versions ${esc(versions)}), and modern. Natural Earth has no outlines from 1668; where it has older ones, the map draws them dashed, each with its own date: ${lakes}. The regions glow round the places each chapter names, looked up in Natural Earth's populated places.</p>
<p class="note">Relief and ocean depths are ${esc(relief.provenance.source)}, averaged to a quarter degree; its detail is ${esc(relief.provenance.note.split(';')[0].replace(/^Five-minute resolution/, 'five-minute'))}, and coarser elsewhere. The land is lit from the northwest, its slopes steepened ${relief.shading.exaggeration.toFixed(0)} times, so the steepest hundredth of them shade as 45°; the sea is banded at Natural Earth's bathymetric depths. The wind roses stand at the ${rosesData().roses.length} points of open sea farthest from the coasts this map draws.</p>
${bordersNote(bordersData())}
<p class="note">The sun's place is NOAA's, checked against JPL Horizons; the moon's phases are checked against Espenak's catalogue. ${esc(fixtures.moon.acknowledgment)} The moon is drawn as it looked from north of the tropics; south of them it is mirrored.</p>
<p class="note">Each date is the one its seat's sundials gave at that moment, and the Hijri day begins at the seat's sunset. The Hijri dates are tabular (the 30-year cycle, from the civil epoch); months begun by sighting the new moon could differ by a day. Which calendar each polity kept: ${cited} (Wikipedia). The Safavids' and the Mughals' are not shown yet: no source in hand says which calendar their governments kept in 1668.</p>
</section>
${tonightPage(modules.data.books, links)}
<section class="map-panel-page" data-page="games" data-title="Adventures and Hooks" data-address hidden>
${catalog(adventures.data.map(g => `<li><span class="t">${esc(g.title)}</span><span class="e">${[g.kind, g.where].filter(Boolean).map(inline).join(' · ')}</span>${g.summary ? `<span class="n">${inline(g.summary)}</span>` : ''}${g.ready ? `<span class="n">${inline(g.ready)}</span>` : ''}${moduleOf(g) ? `<span class="n"><a href="#${moduleAddress(moduleOf(g))}">${esc(moduleOf(g).title)}: its sheets, its Roll20 game and its PDF</a></span>` : ''}${g.hooks.length ? `<details><summary>Hooks</summary><ul>${g.hooks.map(h => `<li>${inline(h)}</li>`).join('')}</ul></details>` : ''}</li>`))}
</section>
${modules.data.modules.map(m => modulePage(m, links)).join('\n')}
${peoplePage(people.data, regions.data, regions.status, sheets.data)}
${ribbonsPage(tongues)}
${regions.data.map(r => `<template class="map-chapter" data-region="${slug(r.name)}">
${globeLinks(blocks(r.opening), globeMarks(r))}
${r.sections.filter(sec => !sec.dm).map((sec, i) => {
    // (For the DM, which closes each chapter in the book, stays in the book:
    // the globe is the players'.)
    const body = globeLinks(sec.heading === 'The Realms' ? chapterRealms(r, sec.text, sheets.data, directory) : blocks(sec.text), globeMarks(r));
    // A chapter opens on what a newcomer reads first, its opening (with the
    // one thing to remember) and Playing Here; the rest wait, each under its
    // heading, until the reader opens it.
    return i >= OPEN_SECTIONS ? `<details class="map-chapter-more"><summary><h3>${esc(sec.heading)}</h3></summary>\n${body}\n</details>` : `<h3>${esc(sec.heading)}</h3>\n${body}`;
  }).join('\n')}
</template>`).join('\n')}`;
}

// What a link to the page shows where it's posted (Open Graph, which
// Patreon and most sites read, and X's card): the page's own title, address
// and description from its head, so they can't drift from what the page
// says, and its picture, sized from the file itself. A new picture takes
// a new name: some sites keep the copy they have of an address, and posts made
// before this one still ask for the last, og.png.
const PREVIEW = 'euphonia/link-card.png';
const PREVIEW_ALT = 'A runner leaps between two rooftops in front of a full moon over Venice, with a masked figure behind her. Below, the word Euphonia.';
export function preview(html) {
  const meta = re => html.match(re)?.[1] ?? (() => { throw new Error(`the page has no ${re.source.slice(1, 30)}…, which its link preview reads`); })();
  const description = meta(/<meta name="description" content="([^"]*)"/), url = meta(/<link rel="canonical" href="([^"]*)"/);
  const [title, site] = meta(/<title>([^<]*)<\/title>/).split(' — ');
  // A PNG names its size in its header: eight bytes of signature, then the
  // IHDR chunk's length and type, then width and height.
  const png = readFileSync(new URL(`../public/${PREVIEW}`, import.meta.url));
  if (png.toString('latin1', 1, 4) !== 'PNG' || png.toString('latin1', 12, 16) !== 'IHDR') throw new Error(`public/${PREVIEW} isn't a PNG`);
  const tags = {
    'og:type': 'website', 'og:url': url, 'og:site_name': site, 'og:title': title, 'og:description': description,
    'og:image': new URL(`/${PREVIEW}`, url).href, 'og:image:type': 'image/png', 'og:image:width': png.readUInt32BE(16), 'og:image:height': png.readUInt32BE(20), 'og:image:alt': PREVIEW_ALT,
  };
  return [...Object.entries(tags).map(([k, v]) => `<meta property="${k}" content="${esc(String(v))}"/>`), '<meta name="twitter:card" content="summary_large_image"/>'].join('\n  ');
}

// The themes, for the page's first script, which picks one before the page is
// drawn (public/euphonia/theme-first.js), and the browser's own chrome in the
// ground of the theme it opens in.
export const themed = html => html
  .replace('<!--euphonia-theme-color-->', THEMES[0].tokens.ground)
  .replace('<!--euphonia-theme-ids-->', THEMES.map(t => t.id).join(' '))
  .replace('<!--euphonia-theme-key-->', THEME_KEY)
  .replace('<!--euphonia-theme-param-->', THEME_PARAM);

// Fills euphonia/index.html's markers from the vendored export, in dev
// and in build alike, the way landing.js fills the landing's.
const MARKERS = ['<!--euphonia-rooftop-plain-->', '<!--euphonia-preview-->', '<!--euphonia-colophon-->', '<!--euphonia-theme-ids-->', '<!--euphonia-theme-key-->', '<!--euphonia-theme-param-->', '<!--euphonia-theme-pick-->', '<!--euphonia-theme-color-->', '<!--euphonia-ribbon-top-->', '<!--euphonia-tabs-->', '<!--euphonia-reading-->', '<!--euphonia-map-->', '<!--euphonia-builder-->', '<!--euphonia-ribbon-bottom-->', '<!--euphonia-footer-->'];
export function injectEuphonia(html, d = euphoniaFiles(), world = worldData(), fixtures = fixturesData(), calendars = calendarsData(), tongues = tonguesData()) {
  const roof = d.rooftop.data, firstLook = drive(d.links, d.modules.data.books.find(b => b.title === roof.book).pdf), roofBook = rooftopBook(roof, d.shelf, firstLook);
  const missing = MARKERS.filter(m => !html.includes(m));
  if (missing.length) throw new Error(`euphonia/index.html is missing ${missing.join(' and ')}: the page has nowhere to go`);
  const [top, bottom] = ribbons(d.regions.data, tongues);
  return themed(html)
    .replace('<!--euphonia-preview-->', preview(html))
    .replace('<!--euphonia-theme-pick-->', themePick())
    .replace('<!--euphonia-ribbon-top-->', top)
    .replace('<!--euphonia-ribbon-bottom-->', bottom)
    .replace('<!--euphonia-tabs-->', tabs())
    .replace('<!--euphonia-map-->', mapStage(d, world, fixtures, calendars, tongues))
    .replace('<!--euphonia-builder-->', `${builder()}\n${booksPanel(d)}`)
    .replace('<!--euphonia-reading-->', `${rooftop(roof, roofBook, { ways: waysIn([['tonight', doorNames().play], ['builder', doorNames().make], ['globe', doorNames().explore]]), reading: hasReading() })}\n${reading(d.welcome.data, firstLook)}`)
    .replace('<!--euphonia-rooftop-plain-->', rooftopPlain(roof, roofBook))
    .replace('<!--euphonia-colophon-->', colophon(d.welcome.data))
    .replace('<!--euphonia-footer-->', euphoniaFooter(d.legal.data, { folded: true }));
}
