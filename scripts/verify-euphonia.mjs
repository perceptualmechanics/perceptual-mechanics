import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { plain, blocks } from '../src/euphonia/euphonia.markdown.js';
import { ABILITIES } from '../src/euphonia/euphonia.character.js';
import { wheelOf } from '../src/euphonia/euphonia.wheel.js';
import { ORBITS } from '../src/euphonia/euphonia.armillary.js';
import { BOOK_REPO, RELEASE, bookFile, bookHas, bookHere, releasedMaster, stampsAt } from './euphonia-release.mjs';
import { DRAFT_NOTE, DRAFT_NOTE_HTML, HELP_URL } from './euphonia-draft-note.mjs';
import { projectFiles } from './project-files.mjs';
import { avifSize, builtPdf, coverFile, coverWidths, pdfPages, sha256 } from './euphonia-covers.mjs';

const ROOT = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, ROOT), 'utf8');
// The Reading joins them once the book exports it.
const FILES = ['classes', 'subclasses', 'items', 'people', 'sheets', 'regions', 'adventures', 'legal', 'hidden', 'characters', 'wheel', 'welcome', 'rooftop', 'languages', 'modules', 'openings', ...(existsSync(new URL('../src/euphonia/euphonia.reading.json', import.meta.url)) ? ['reading'] : [])];

// What may never reach a Euphonia page, besides draft brackets and braced names
// awaiting replacement: other people's names, and "Fey" outside the creature
// type. The one copy is euphonia.rules.json. The exporter (class-kit/site_export.py)
// reads it from this folder and records it in each file's provenance; this gate
// refuses an export made under rules the file no longer holds.
export function euphoniaFiles() {
  const d = Object.fromEntries(FILES.map(f => [f, JSON.parse(read(`src/euphonia/euphonia.${f}.json`))]));
  d.rules = JSON.parse(read('src/euphonia/euphonia.rules.json'));
  d.links = JSON.parse(read('src/euphonia/euphonia.links.json'));
  d.shelf = JSON.parse(read('src/euphonia/euphonia.shelf.json'));
  d.covers = JSON.parse(read('src/euphonia/euphonia.covers.json'));
  d.contents = JSON.parse(read('src/euphonia/euphonia.contents.json'));
  d.srd = JSON.parse(read('src/euphonia/euphonia.srd.json'));
  d.release = existsSync(RELEASE) ? JSON.parse(readFileSync(RELEASE, 'utf8')) : null;
  return d;
}

export function euphoniaData() {
  const d = euphoniaFiles();
  // The book is on Scott's machine and nowhere else, the deploy included:
  // the pinned commit's stamps and master, and the release the checkout's
  // main has reached.
  d.bookHere = bookHere();
  d.bookHasPin = d.release && bookHas(d.release.commit);
  d.stamps = d.release && stampsAt(d.release.commit);
  const master = d.stamps && bookFile(d.release.commit, 'Euphonia.md');
  d.master = master && { text: master.toString('utf8'), sha256: sha256(master) };
  d.newest = d.release && stampsAt('main')?.release?.tag;
  return d;
}

// Who faces whom about the world, as The Near Planes says it: the pairs of the
// outer planes, and those closer in. Null if the book says it some other way.
const short = name => name.trim().replace(/^the | Energy$/gi, '');
const pairsIn = list => list.split(', ').map(pair => pair.split(' and ').map(short).sort().join(' and ')).sort();
export function oppositesIn(text) {
  const said = /planes come in opposites, each across the world from the other: ([^.]+)\. So do ([^.]+), closer in\./.exec(text);
  return said && { outer: pairsIn(said[1]), inner: pairsIn(said[2]) };
}

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function problems(text, rules) {
  const out = [];
  if (/[[\]]/.test(text)) out.push('a bracket');
  if (/[{}]/.test(text)) out.push('a brace');
  if (text.includes('<!--')) out.push('a workshop note');
  rules.banned.forEach((w, i) => { if (new RegExp(`(?<!\\w)${escape(w)}(?!\\w)`, 'i').test(text)) out.push(`banned word ${i + 1}`); });
  if (/\bfey\b/i.test(text.replace(new RegExp(rules.fey_type, 'g'), ''))) out.push('the creature type used as prose');
  return out;
}

// Key order is the exporter's business; what the rules say is the gate's.
const canonical = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);

function* strings(o) {
  if (typeof o === 'string') yield o;
  else if (Array.isArray(o)) for (const v of o) yield* strings(v);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { yield k; yield* strings(v); }
}

export function verifyEuphonia(d = euphoniaData()) {
  const log = [];
  const warnings = [];
  const problemsFound = [];
  const fail = m => problemsFound.push(m);

  // One export, from one master, under these rules.
  const prov = FILES.map(f => d[f]?.provenance);
  FILES.forEach((f, i) => {
    const p = prov[i];
    if (!/^[0-9a-f]{64}$/.test(p?.sha256 ?? '')) fail(`euphonia.${f}.json: no SHA-256 of the master in its provenance`);
    if (!p?.tag || !/^[0-9a-f]{40}$/.test(p?.commit ?? '')) fail(`euphonia.${f}.json: provenance names no release (tag and commit): export from a released, unedited master`);
    if (p?.exporter !== 'class-kit/site_export.py' || !Number.isInteger(p?.exporter_version)) fail(`euphonia.${f}.json: provenance doesn't name the exporter and its version`);
    if (p?.sha256 !== prov[0]?.sha256 || p?.commit !== prov[0]?.commit || p?.exporter_version !== prov[0]?.exporter_version) fail(`euphonia.${f}.json: from a different export than euphonia.classes.json; refresh them all together`);
    if (canonical(p?.rules) !== canonical(d.rules)) fail(`euphonia.${f}.json: exported under different rules than euphonia.rules.json holds; run npm run euphonia:refresh`);
  });
  // From the released master, as pinned (scripts/euphonia-release.mjs); and
  // where the book's stamps are on this machine, the pin is theirs.
  if (!/^[0-9a-f]{64}$/.test(d.release?.sha256 ?? '') || !d.release?.tag || !/^[0-9a-f]{40}$/.test(d.release?.commit ?? '')) fail('euphonia.release.json: no release (tag, master and commit) pinned; run node scripts/euphonia-release.mjs');
  else {
    if (prov[0]?.sha256 !== d.release.sha256) fail(`the export is from master ${prov[0]?.sha256?.slice(0, 12)}…, not the released ${d.release.sha256.slice(0, 12)}…; export from the released master`);
    if (prov[0]?.commit !== d.release.commit || prov[0]?.tag !== d.release.tag) fail(`the export is from ${prov[0]?.tag} at ${prov[0]?.commit?.slice(0, 12)}, but the pin is ${d.release.tag} at ${d.release.commit.slice(0, 12)}; pin and export the same commit`);
    const released = d.stamps && releasedMaster(d.stamps);
    if (d.bookHere && !d.bookHasPin) fail(`euphonia.release.json pins ${d.release.commit.slice(0, 12)}, which the book at ${BOOK_REPO} doesn't hold; run node scripts/euphonia-release.mjs`);
    else if (!d.stamps) log.push(`euphonia: the book's stamps aren't on this machine, so the pin (${d.release.sha256.slice(0, 12)}…) is taken as released`);
    else if (released.error) fail(`euphonia.release.json: ${released.error}`);
    else if (released.sha256 !== d.release.sha256 || released.tag !== d.release.tag) fail(`euphonia.release.json pins ${d.release.tag} (${d.release.sha256.slice(0, 12)}…), but the book released ${released.tag} (${released.sha256.slice(0, 12)}…); run node scripts/euphonia-release.mjs`);
  }
  if (d.master) {
    const said = oppositesIn(d.master.text), held = orbits => orbits.flatMap(orbit => orbit.pairs).map(pair => pair.map(short).sort().join(' and ')).sort();
    const drawn = { outer: held(ORBITS.slice(1)), inner: held(ORBITS.slice(0, 1)) };
    if (!said) fail("the Plenum: the book no longer says which planes come in opposites as oppositesIn reads it");
    else for (const ring of ['outer', 'inner']) if (said[ring].join() !== drawn[ring].join()) fail(`the Plenum: the book's ${ring} opposites are ${said[ring].join(', ')}, but the orbits pair ${drawn[ring].join(', ')}`);
  }
  const rulesFailures = problemsFound.length;
  if (!Array.isArray(d.rules.banned) || !d.rules.banned.length || !d.rules.banned.every(w => typeof w === 'string' && w)) fail('euphonia.rules.json: "banned" is not a list of names');
  try { new RegExp(d.rules.fey_type); } catch { fail('euphonia.rules.json: "fey_type" is not a pattern'); }
  const rulesHold = problemsFound.length === rulesFailures;

  // Whether the book has released since this pin. A warning, not a failure:
  // the site follows a release by a deliberate step, and the deploy can't see
  // the book. Edits between releases are the book's own business.
  if (d.newest && d.newest !== d.release?.tag) warnings.push(`the book has released ${d.newest} since ${d.release.tag}; run the site step of its PROCESS.md section 6`);

  // Nothing forbidden in what's shown, or in the record of what was withheld,
  // once there are rules to check it by.
  let checked = 0;
  for (const f of rulesHold ? FILES : []) {
    for (const s of strings([d[f].data, d[f].withheld])) {
      checked++;
      const why = problems(s, d.rules);
      if (why.length) fail(`euphonia.${f}.json: ${why.join(', ')} in "${s.slice(0, 80)}"`);
    }
  }

  // The regions are Claude's draft of Scott's setting, shown as one (Scott
  // asked for the label, 2026-10-28).
  if (d.regions.status !== 'draft') fail(`euphonia.regions.json: status is "${d.regions.status}", not "draft"; the chapters call themselves a draft`);

  // The Tide the map reads, whole: the rule names each thing the map shows.
  const tide = (d.hidden.data?.tide ?? []).join('\n\n');
  for (const word of ['**at the flood**', '**at the ebb**', 'first quarter', '**dark half**', 'light half', '**open nights**', '**autumn open night**', '**spring open night**', '31 October', '1 May']) {
    if (!tide.includes(word)) fail(`euphonia.hidden.json: the Tide doesn't say ${word}, which the map shows`);
  }

  // What the files say about each other.
  const regionNames = new Set(d.regions.data.map(r => r.name));
  for (const g of d.adventures.data) {
    for (const r of g.regions) if (!regionNames.has(r)) fail(`the game "${g.title}" is placed in "${r}", which isn't a region`);
  }
  for (const c of d.classes.data) {
    // The builder multiclasses from these: the score asked, and how the
    // class's levels count toward multiclass spell slots, as its paragraph says.
    const mc = c.multiclass;
    // A paragraph withheld for a placeholder is absent, and the record says
    // so; the builder then sets the class aside.
    const withheldMc = mc === null && d.classes.withheld?.some(w => w.where === `${c.name} · As a Multiclass Character`);
    if (!withheldMc && (!mc || mc.abilities?.length !== 1 || mc.any !== false || !ABILITIES.includes(mc.abilities[0]) || !Number.isInteger(mc.score) || !mc.text?.includes(`${mc.abilities[0]} score of ${mc.score}`))) fail(`${c.name}: no multiclass prerequisite the builder can read`);
    else if (mc && mc.spell_slots !== null && !(mc.spell_slots?.fraction === 1 || (mc.spell_slots?.fraction === 0.5 && ['up', 'down'].includes(mc.spell_slots.round)))) fail(`${c.name}: multiclass spell slots read ${JSON.stringify(mc.spell_slots)}`);
    else if (mc && (mc.spell_slots !== null) !== /multiclass spell slots/.test(mc.text)) fail(`${c.name}: its multiclass paragraph and its spell-slot count disagree`);
    // A subclass shown has something to show: one whose every feature was
    // withheld is withheld whole, or the builder offers a choice that gives
    // nothing.
    for (const sub of c.subclasses) if (!sub.features.length) fail(`${c.name}: the subclass ${sub.name} is shown with no features`);
    // A class whose features send the reader to its own spell list has one:
    // the Courtier's, written as a table, once read as nothing.
    const sendsToList = c.features.some(x => x.text.includes(`the ${c.name} spell list`));
    if (sendsToList && !Object.values(c.spells ?? {}).flat().length) fail(`${c.name}: its features name the ${c.name} spell list, but the export has no spells for it`);
    const kept = new Set(c.features.map(x => x.name));
    for (const row of c.table.rows) {
      for (const name of row['Class Features'].split(/,\s*/)) {
        if (name && name !== '—' && !name.endsWith('Subclass') && !kept.has(name)) fail(`${c.name}'s table lists "${name}" at level ${row.Level}, but no such feature is shown`);
      }
    }
  }

  // A Cosmography's summary names each of its Revelations once, and nothing
  // else (a Dominion's Revelation by its realm's: "The Sphere of the Moon").
  for (const c of d.classes.data.filter(x => x.cosmography)) {
    const names = c.cosmography.groups.flatMap(g => g.revelations.map(r => r.name.replace(/^.+?: /, '')));
    const rows = c.cosmography.summary.rows.map(r => r.Plane);
    const missing = names.filter(n => !rows.includes(n)), extra = rows.filter(n => !names.includes(n));
    if (missing.length || extra.length || rows.length !== names.length) fail(`${c.name}'s Cosmography: the summary lacks ${missing.join(', ') || 'none'} and adds ${extra.join(', ') || 'none'}`);
  }
  // The subclasses the books add to the core classes: each to an SRD class,
  // named as none of its own is, beginning at the level the class takes its
  // subclass (the builder offers it beside the SRD's there), from a book the
  // page can cite, with features to show.
  const srdClasses = d.srd.classes;
  const BOOKS = d.modules.data.books.map(b => `Euphonia: ${b.title}`);
  for (const sub of d.subclasses.data) {
    const core = srdClasses.find(c => c.name === sub.class_name);
    const at = `${sub.class_name} subclass ${sub.name}`;
    if (!core) { fail(`${at}: ${sub.class_name} isn't one of the SRD's classes`); continue; }
    const first = Math.min(...core.subclasses.flatMap(s => s.features.map(f => f.level)));
    if (core.subclasses.some(s => s.name === sub.name) || d.subclasses.data.filter(s => s.class_name === sub.class_name && s.name === sub.name).length > 1) fail(`${at}: its name is taken`);
    if (!sub.features.length) fail(`${at}: shown with no features`);
    else if (Math.min(...sub.features.map(f => f.level)) !== first) fail(`${at}: begins at level ${Math.min(...sub.features.map(f => f.level))}, but ${sub.class_name} takes its subclass at ${first}`);
    if (!BOOKS.includes(sub.book)) fail(`${at}: from "${sub.book}", which isn't one of the books`);
  }

  // The books' items, for the builder's gear: each from a published book, a
  // magic item with a rarity and a piece of gear without one, and each period
  // weapon counted as a weapon the SRD has.
  for (const it of d.items.data.items) {
    if (!BOOKS.includes(it.place.book)) fail(`item ${it.name}: from "${it.place.book}", which isn't one of the books`);
    if (it.magical !== Boolean(it.rarities.length)) fail(`item ${it.name}: ${it.magical ? 'a magic item with no rarity' : 'gear with a rarity'}`);
  }
  const srdWeapons = JSON.parse(read('src/euphonia/euphonia.srd.json')).weapons.map(w => w.name);
  for (const w of d.items.data.weapons) for (const n of w.counts_as) if (!srdWeapons.includes(n)) fail(`period weapon ${w.name}: counts as "${n}", which the SRD hasn't`);

  // Every chapter's lists nest as the master writes them: no item opens on a
  // sub-list with nothing of its own (the empty bullet a list indented four
  // spaces once left).
  for (const r of d.regions.data) for (const sec of r.sections) if (/<li>\s*<ul>/.test(blocks(sec.text))) fail(`${r.name}, ${sec.heading}: a list item with nothing in it but a sub-list`);

  // Each title, ruler or power a chapter places (its @names line) stands in
  // that chapter's text, so its link has somewhere to be; and each people it
  // letters on the globe (its @peoples line), so the label is the book's:
  // above For the DM, since the globe shows nothing only the DM knows. (A
  // @names link shows only where the text does, so the DM's text will do.)
  for (const r of d.regions.data) for (const line of ['names', 'peoples']) for (const n of r[line] ?? []) {
    if (!new RegExp(`(?<![\\p{L}])${n.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test([r.opening, ...r.sections.filter(s => line === 'names' || !s.dm).map(s => s.text)].join('\n'))) fail(`${r.name}: its @${line} line places "${n.name}", which its chapter never names${line === 'peoples' ? ' above For the DM' : ''}`);
  }

  // The people a table meets, each in a realm in their region's chapter.
  // Each chapter has The Realms, its #### headings its folds, in order, each fold's anchor once on the page; the directory names each
  // person once, in the regions' order, at the fold that holds them, and
  // each holds only directory people; each person's short entry stands in
  // their fold as the chapter shows it. For the DM closes each chapter, the
  // one section marked for the DM, opening with its warning; the people met
  // only there are in no fold and not in the directory. Notable People is the book's
  // guidance: paragraphs and its index.
  const people = d.people.data, regionOrder = d.regions.data.map(r => r.name);
  const anchors = d.regions.data.flatMap(r => r.folds.map(f => f.anchor));
  if (new Set(anchors).size !== anchors.length) fail('euphonia.regions.json: two folds share an anchor');
  for (const r of d.regions.data) {
    if (!r.opening) fail(`euphonia.regions.json: ${r.name} has no opening`);
    const text = r.sections.find(sec => sec.heading === 'The Realms')?.text ?? '';
    if (!text) fail(`euphonia.regions.json: ${r.name} has no Realms section`);
    const dm = r.sections.at(-1), secret = people.regions.find(x => x.region === r.name)?.secret ?? [];
    if (dm.heading !== 'For the DM' || r.sections.filter(sec => sec.dm).length !== 1 || !dm.dm || !/^\*[^*\n]+\*\n\n/.test(dm.text)) fail(`euphonia.regions.json: ${r.name} doesn't close on one For the DM section that opens with its warning`);
    for (const p of secret) {
      if (!dm.text.includes(`**${p.name}.** ${p.text}`)) fail(`euphonia.people.json: ${p.name}, whom only the DM meets, isn't as ${r.name}'s For the DM shows them`);
      if (people.directory.some(x => x.name === p.name) || r.folds.some(f => f.people.includes(p.name))) fail(`euphonia.people.json: ${p.name}, whom only the DM meets, is in the directory or a realm`);
    }
    const shownFolds = [...text.matchAll(/^#### (.+)$/gm)].map(m => m[1]);
    if (shownFolds.join('|') !== r.folds.map(f => f.name).join('|')) fail(`euphonia.regions.json: ${r.name}'s Realms shows ${shownFolds.join(', ')}, not its folds (${r.folds.map(f => f.name).join(', ')})`);
    const parts = text.split(/^#### (.+)$/m);
    for (const f of r.folds) {
      if (f.groups.some(g => !g.people.length) || f.groups.flatMap(g => g.people).join('|') !== f.people.join('|')) fail(`euphonia.regions.json: ${r.name}'s ${f.name} has a group with no one in it, or its groups aren't its people`);
      const body = parts[parts.indexOf(f.name) + 1] ?? '';
      for (const name of f.people) {
        const p = people.regions.find(x => x.region === r.name)?.people.find(x => x.name === name);
        const listed = people.directory.find(x => x.name === name);
        if (!p || !body.includes(`**${name}.** ${p.text}`)) fail(`euphonia.people.json: ${r.name}'s ${name} isn't as ${f.name} shows them`);
        if (listed?.anchor !== f.anchor || listed?.region !== r.name) fail(`euphonia.people.json: the directory doesn't put ${name} at ${r.name}'s ${f.name}`);
      }
    }
  }
  const held = d.regions.data.flatMap(r => r.folds.flatMap(f => f.people));
  if (people.directory.length !== held.length || new Set(people.directory.map(p => p.name)).size !== people.directory.length) fail(`euphonia.people.json: the directory lists ${people.directory.length} people, the folds hold ${held.length}, each once`);
  if (people.directory.some((p, i) => i && regionOrder.indexOf(p.region) < regionOrder.indexOf(people.directory[i - 1].region))) fail('euphonia.people.json: the directory isn\'t in the regions\' order');
  if (people.notable.title !== 'Notable People' || !people.notable.blocks.length || people.notable.blocks.some(b => !['paragraph', 'list'].includes(b.kind))) fail('euphonia.people.json: Notable People is missing or not the book\'s shape');

  // The character sheets the People page links (euphonia.sheets.json, copied
  // into public/euphonia/sheets): each one a person the page shows, its file
  // there, laid out as the sheet dialog reads it (euphonia.sheet.js) and
  // titled with their name and the class it lists, its text clean,
  // with no script and nothing from elsewhere, its one link back to the
  // People page; no other page in the folder; and the folder's own policy,
  // which lets the sheets' inline styles through and runs no script.
  const SHEETS = 'public/euphonia/sheets/';
  const unescape = t => t.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e]);
  const shown = new Set([...people.directory.map(p => p.name), ...people.regions.flatMap(r => r.secret.map(p => p.name)), ...(d.reading?.data.roster ?? []).map(p => p.name)]);
  const files = d.sheetFiles ?? projectFiles(ROOT, SHEETS).filter(f => f.endsWith('.html'));
  const sheetText = d.sheetText ?? (f => read(SHEETS + f));
  for (const sh of d.sheets.data) {
    const at = `character sheet ${sh.file}`;
    if (!shown.has(sh.name)) { fail(`${at}: ${sh.name} isn't on the People page or in the Reading`); continue; }
    if (!files.includes(sh.file)) { fail(`${at}: not in ${SHEETS}`); continue; }
    const src = sheetText(sh.file), title = unescape(src.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').trim();
    if (title !== `${sh.name} (${sh.line})`) fail(`${at}: titled "${title}", not ${sh.name} (${sh.line})`);
    if (/<script|<iframe|<object|<embed|\son\w+\s*=/i.test(src)) fail(`${at}: it carries a script`);
    if (!/<main class=["']wrap["']>/.test(src)) fail(`${at}: it has no <main class="wrap">, which the sheet dialog reads`);
    const links = [...src.matchAll(/(?:src|href)\s*=\s*["']([^"']*)/g)].map(m => m[1]);
    if (links.some(l => l !== '/euphonia/#people') || /url\((?!["']?(?:data:|#))/.test(src)) fail(`${at}: it links or loads ${links.filter(l => l !== '/euphonia/#people').join(', ') || 'something from elsewhere'}`);
    const why = problems(unescape(src.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ')), d.rules);
    if (why.length) fail(`${at}: its text has ${why.join(', ')}`);
  }
  // Each module's pregenerated characters, the same way: their sheets come
  // from the same engine, titled as the people's are from the line the
  // module lists ("Barbarian (Path of the Faebreaker) 5" is "Barbarian 5,
  // Path of the Faebreaker"), and link nowhere, the module's page being
  // theirs. A module keeps its own book's title.
  for (const m of d.modules.data.modules) if (m.pdf !== `Euphonia - ${m.title}.pdf`) fail(`the module ${m.key}: titled "${m.title}", not its book's (${m.pdf})`);
  const pregens = d.modules.data.modules.flatMap(m => m.pregens.map(p => ({ ...p, module: m.title })));
  for (const p of pregens) {
    const at = `${p.module}'s sheet ${p.file}`, line = p.line.match(/^(.+) \((.+)\) (\d+)$/);
    if (!line) { fail(`${at}: its line "${p.line}" isn't Class (Subclass) level`); continue; }
    if (!files.includes(p.file)) { fail(`${at}: not in ${SHEETS}`); continue; }
    const src = sheetText(p.file), title = unescape(src.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').trim();
    if (title !== `${p.name} (${line[1]} ${line[3]}, ${line[2]})`) fail(`${at}: titled "${title}", not ${p.name} (${line[1]} ${line[3]}, ${line[2]})`);
    if (/<script|<iframe|<object|<embed|\son\w+\s*=/i.test(src)) fail(`${at}: it carries a script`);
    if (!/<main class=["']wrap["']>/.test(src)) fail(`${at}: it has no <main class="wrap">, which the sheet dialog reads`);
    if (/(?:src|href)\s*=/.test(src) || /url\((?!["']?(?:data:|#))/.test(src)) fail(`${at}: it links or loads something`);
    const why = problems(unescape(src.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ')), d.rules);
    if (why.length) fail(`${at}: its text has ${why.join(', ')}`);
  }
  for (const f of files) if (!d.sheets.data.some(sh => sh.file === f) && !pregens.some(p => p.file === f)) fail(`${SHEETS}${f}: a page no person links`);

  // Where the site sends readers off it (euphonia.links.json): every book as
  // published has its PDF on Drive, and nothing there is for a book retired;
  // every module has its Roll20 game.
  const books = d.modules.data.books;
  for (const b of books) if (!/^[\w-]{20,}$/.test(d.links.drive[b.pdf] ?? '')) fail(`euphonia.links.json: ${b.pdf} has no Drive file`);
  for (const pdf of Object.keys(d.links.drive)) if (!books.some(b => b.pdf === pdf)) fail(`euphonia.links.json: ${pdf} isn't a book as published`);
  for (const m of d.modules.data.modules) if (!/^\d+$/.test(String(d.links.roll20[m.key] ?? ''))) fail(`euphonia.links.json: ${m.title} has no Roll20 game`);
  // The shelf (euphonia-page.js) shows the books where the site puts them
  // (euphonia.shelf.json), each cover in the theme the book build sets it in:
  // every book has one place there, with a clean line, and one of the page's themes.
  const { rows, below } = d.shelf, lined = [...rows.flatMap(r => r.books), ...below], shelved = rows.flatMap(r => r.books.map(b => b.book)), placed = lined.map(b => b.book);
  for (const b of books) {
    const places = placed.filter(t => t === b.title).length;
    if (places !== 1) fail(`euphonia.shelf.json: ${b.title} has ${places} places on the shelf, not one`);
  }
  for (const t of placed) if (!books.some(b => b.title === t)) fail(`euphonia.shelf.json: "${t}" isn't a book as published`);
  for (const b of lined) if (!b.line) fail(`euphonia.shelf.json: ${b.book} has no line`);
  for (const text of [...rows.map(r => r.name), ...lined.map(b => b.line ?? '')]) { const why = problems(text, d.rules); if (why.length) fail(`euphonia.shelf.json: "${text}" has ${why.join(', ')}`); }
  const themeIds = new Set(JSON.parse(read('src/euphonia/euphonia.themes.json')).themes.map(t => t.id));
  for (const b of books) {
    if (!themeIds.has(b.theme)) fail(`euphonia.modules.json: ${b.title}'s theme "${b.theme}" isn't one of the page's (euphonia.themes.json)`);
  }
  // Every book on a row stands as its cover, with its page count and
  // size (euphonia.covers.json, scripts/euphonia-covers.mjs): drawn at each
  // width the shelf shows it, from the PDFs built from the released master.
  // Where the book is on this machine, the numbers are the PDF's own, and the
  // PDF is the one on Drive.
  const covers = d.covers.books, rerun = 'run node scripts/euphonia-covers.mjs';
  if (d.covers.master !== d.release?.sha256) fail(`euphonia.covers.json: the covers are from master ${d.covers.master?.slice(0, 12)}…, not the released ${d.release?.sha256?.slice(0, 12)}…; ${rerun}`);
  const covered = books.filter(b => shelved.includes(b.title));
  for (const pdf of Object.keys(covers)) if (!covered.some(b => b.pdf === pdf)) fail(`euphonia.covers.json: ${pdf} isn't on a row of the shelf; ${rerun}`);
  const book = d.stamps && (file => bookFile(d.release.commit, file));
  for (const b of covered) {
    const c = covers[b.pdf];
    if (!c) { fail(`euphonia.covers.json: ${b.title} has no cover; ${rerun}`); continue; }
    if (!Number.isInteger(c.pages) || c.pages < 1 || !Number.isInteger(c.bytes) || c.bytes < 1 || !/^[0-9a-f]{64}$/.test(c.sha256 ?? '')) fail(`euphonia.covers.json: ${b.title} has no page count, size or hash`);
    for (const w of coverWidths()) {
      const name = `public/${coverFile(c.cover, w)}`, file = new URL(name, ROOT);
      if (!existsSync(file)) { fail(`euphonia.covers.json: ${b.title}'s cover, ${name}, isn't there; ${rerun}`); continue; }
      try {
        const { width } = avifSize(readFileSync(file));
        if (width !== w) fail(`${name}: ${width}px wide; ${rerun}`);
      } catch (e) { fail(`${name}: ${e.message}`); }
    }
    if (!book) continue;
    if (d.stamps[`drive:${b.pdf}`]?.sha256 !== c.sha256) fail(`euphonia.covers.json: ${b.pdf} on Drive isn't the PDF its cover and numbers were read from; ${rerun}`);
    const built = builtPdf(book, b.pdf);
    if (!built?.pdf) { fail(`euphonia.covers.json: ${b.pdf} isn't in the book at ${d.release.commit.slice(0, 12)}; ${rerun}`); continue; }
    const { pdf } = built;
    if (sha256(pdf) !== c.sha256) fail(`euphonia.covers.json: ${built.local} at ${d.release.commit.slice(0, 12)} isn't the PDF its cover was drawn from; ${rerun}`);
    else {
      if (pdf.length !== c.bytes) fail(`euphonia.covers.json: ${b.title} says ${c.bytes} bytes; its PDF is ${pdf.length}`);
      try { if (pdfPages(pdf) !== c.pages) fail(`euphonia.covers.json: ${b.title} says ${c.pages} pages; its PDF has ${pdfPages(pdf)}`); } catch (e) { fail(`${built.local}: its pages can't be counted: ${e.message}`); }
    }
  }

  // What the books say is on the site is. Each claim takes one of the forms
  // below, each held to the data; a claim in any other form fails, so a new
  // one can't go unchecked.
  const sheeted = new Set(d.sheets.data.map(sh => sh.name));
  const claims = [];
  const gather = (o, where) => {
    if (typeof o === 'string') { for (const m of o.matchAll(/[^.]*\bon the site\b[^.]*\./g)) claims.push({ where, text: o, at: m.index, said: m[0].trim() }); return; }
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) gather(v, where.concat(v?.name ?? v?.region ?? v?.title ?? k));
  };
  for (const f of FILES) gather(d[f]?.data, [f]);
  for (const c of claims) {
    const where = c.where.join(' / ');
    const intro = c.said.match(/^The sheets are on the site\b/) && c.text.slice(0, c.at).match(/Each has a pregen sheet(?: except ([^.]+))?\.\s*$/);
    const module = /their sheets and a Roll20 game are on the site/.test(c.said) && d.modules.data.modules.find(m => c.where.includes(m.title));
    const titled = c.said.match(/\*Euphonia: ([^*]+)\*, on the site/);
    const own = c.said.match(/\b(his|her|their) sheets? (?:are |among the pregens )?on the site|\b(?:has|have) (his|her|their) sheets? among the pregens on the site/);
    if (intro) {
      const region = c.where.find(w => d.regions.data.some(r => r.name === w)), except = intro[1] ? intro[1].split(/,\s*|\s+and\s+/) : [];
      const cast = people.regions.find(r => r.region === region)?.people.map(p => p.name) ?? [];
      for (const n of cast.filter(n => !except.includes(n) && !sheeted.has(n))) fail(`${where}: says ${n} has a sheet on the site, and none is`);
      for (const n of except.filter(n => !cast.includes(n))) fail(`${where}: excepts ${n}, who isn't in its cast`);
    } else if (module) {
      if (!module.pregens.length || !d.links.roll20[module.key]) fail(`${where}: says ${module.title}'s sheets and Roll20 game are on the site; ${module.pregens.length ? 'its game isn\'t' : 'its sheets aren\'t'}`);
    } else if (titled) {
      if (!d.modules.data.modules.some(m => m.title === titled[1] && d.links.drive[m.pdf])) fail(`${where}: says Euphonia: ${titled[1]} is on the site, and it isn't`);
    } else if (own) {
      // A sheet an entry gives its own person ("his sheet"), or the people
      // its place has named so far ("both are level 8, and their sheets …").
      const region = d.regions.data.find(r => c.where.includes(r.name)), before = c.text.slice(0, c.at);
      const fold = region?.folds.find(f => f.name === [...before.matchAll(/^#### (.+)$/gm)].at(-1)?.[1]);
      const led = [...before.slice(before.lastIndexOf('#### ')).matchAll(/\*\*([^*]+?)\.\*\* /g)].map(m => m[1]).filter(n => fold?.people.includes(n));
      const whose = /their/.test(own[0]) ? led : led.slice(-1);
      if (!whose.length) fail(`${where}: "${c.said}" names no one the gate can find`);
      for (const n of whose.filter(n => !sheeted.has(n))) fail(`${where}: says ${n}'s sheet is on the site, and none is`);
    } else fail(`${where}: "${c.said}" is a claim about the site the gate doesn't know how to check`);
  }
  if (!/script-src 'none'/.test(d.sheetPolicy ?? (existsSync(new URL(`${SHEETS}.htaccess`, ROOT)) ? read(`${SHEETS}.htaccess`) : ''))) fail(`${SHEETS}.htaccess: no policy that runs no script`);

  // The Wheel behind the globe: every plane the table files by height and
  // bearing reads as a place on it, no two share a place, and each of the
  // Revelator's roads runs through two or more of them. How many roads there
  // are is the book's to say (six since the Forge, 0.2.4): a count here would be
  // a second copy, and the five it held went stale.
  const wheel = wheelOf(d.wheel.data, d.classes.data);
  for (const p of d.wheel.data.planes) {
    if (/\b(Good|Evil|Law|Chaos)\b/.test(p.filed) && !wheel.realms.some(r => r.name === p.name.replace(/\*\*/g, ''))) fail(`euphonia.wheel.json: ${p.name} is filed "${p.filed}", which isn't a place on the Wheel`);
  }
  const places = wheel.realms.map(r => r.at);
  if (new Set(places).size !== places.length) fail('euphonia.wheel.json: two planes share a place on the Wheel');
  if (!wheel.roads.length) fail('the export has no Revelator pathways, so the Wheel has no roads');
  for (const r of wheel.roads) if (r.through.length < 2) fail(`the road ${r.name} runs through ${r.through.length} plane(s) the Wheel files`);

  // The colophon: what Euphonia is, in the book's own words.
  if (!d.welcome.data?.opening?.length || !d.welcome.data?.world?.length) fail('euphonia.welcome.json: no opening or no "What Will Your World Be?" for the colophon');
  // The front door: what Euphonia is, opening the Welcome; The Pitch; How to
  // Use This Book's building paragraph; and the moment from Life in 1668. The
  // opening may be set in italics (the tagline, 2026-12-17).
  const w = d.welcome.data ?? {};
  if (!/^\*?Euphonia is /.test(w.opening?.[0] ?? '') || !w.pitch?.length || !/^\*\*Building on Euphonia\.\*\*/.test(w.building ?? '') || !/^\*\*The lamp in the kitchen\.\*\*/.test(w.moment?.text ?? '') || !w.moment?.where)
    fail('euphonia.welcome.json: no "Euphonia is" opening the Welcome, no Pitch, no building paragraph or no moment for the front door');
  // The builder names languages by the book's rule: Common is the vernacular.
  if (!d.languages.data?.paragraphs?.some(p => /^- \*\*Common\*\* is the character's own vernacular/.test(p))) fail('euphonia.languages.json: no "Common is the character\'s own vernacular" for the builder');

  // The footer's text: the SRD attribution, the ORC Notice, the copyright line.
  const legal = d.legal.data;
  if (!/System Reference Document 5\.2\.1/.test(legal.srd_attribution ?? '') || !/Creative Commons Attribution 4\.0/.test(legal.srd_attribution ?? '')) fail('euphonia.legal.json: the SRD attribution is missing or not the SRD 5.2.1 CC-BY 4.0 one');
  if (!/not affiliated with, endorsed by, or sponsored by Wizards of the Coast/.test(legal.independence ?? '')) fail('euphonia.legal.json: no line beside the SRD attribution saying Euphonia is unaffiliated');
  if (!legal.orc_notice?.length) fail('euphonia.legal.json: no ORC Notice');
  if (!/^Euphonia © \d{4} \S/.test(legal.copyright ?? '')) fail(`euphonia.legal.json: the copyright line reads "${legal.copyright}"`);

  if (problemsFound.length) {
    log.push(`\neuphonia: ${problemsFound.length} problem(s):`);
    for (const p of problemsFound) log.push(`  ${p}`);
  } else {
    const n = k => d[k].data.length;
    log.push(`ok: one export (${prov[0].sha256.slice(0, 12)}…, exporter v${prov[0].exporter_version}) under this gate's rules; ${checked} strings clean; ${n('classes')} classes, ${n('subclasses')} subclasses for the SRD's classes, ${d.items.data.items.length} items and ${d.items.data.weapons.length} period weapons, ${people.directory.length} people in ${anchors.length} places, ${d.sheets.data.length} character sheets shown (${d.sheets.withheld.length} waiting), ${n('regions')} regions (draft), ${n('adventures')} games, ${d.characters.data.backgrounds.length} backgrounds, ${wheel.realms.length} places on the Wheel and ${wheel.roads.length} roads; ${shelved.length} books on the shelf's rows, each with its cover, page count and size${d.stamps ? ', read from the PDFs on Drive' : ''}, and ${below.length} linked below them; the ORC Notice is ${legal.orc_notice_status === 'draft' ? `a draft with ${legal.orc_open_slots.length} open slots` : 'final'}`);
  }
  return { ok: problemsFound.length === 0, failures: problemsFound.length, log, warnings };
}

// What a reader gets of a built page's footer: its text, entities decoded,
// whitespace as it reads.
function footerText(html) {
  const m = [...html.matchAll(/<footer\b([^>]*)>([\s\S]*?)<\/footer>/g)].find(f => /class="legal"/.test(f[1]));
  if (!m) return null;
  if (/\b(hidden|aria-hidden)\b/.test(m[1])) return null;
  // Inline tags join their words as a reader sees them; block tags separate.
  return m[2].replace(/<\/?(?:a|em|strong)\b[^>]*>/g, '').replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

// Every built Euphonia page carries the copyright line, the ORC Notice and the
// SRD 5.2.1 attribution in its own text, so they reach a reader with scripting
// off and survive printing. Run on the build's output, not the template.
export function verifyEuphoniaPages(outDir, legal = euphoniaFiles().legal.data) {
  const log = [];
  const problemsFound = [];
  const dir = join(outDir, 'euphonia');
  const pages = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.html')) : [];
  if (!pages.length) problemsFound.push(`no Euphonia pages were built under ${dir}`);
  const owed = [
    ['the copyright line', legal.copyright],
    ...legal.orc_notice.map((p, i) => [`ORC Notice paragraph ${i + 1}`, plain(p)]),
    ['the SRD 5.2.1 attribution', legal.srd_attribution],
    ['the line beside it, that Euphonia is unaffiliated', legal.independence],
  ].map(([what, text]) => [what, text.replace(/\s+/g, ' ')]);
  for (const page of pages) {
    const text = footerText(readFileSync(join(dir, page), 'utf8'));
    if (text === null) { problemsFound.push(`euphonia/${page}: no visible <footer class="legal">`); continue; }
    for (const [what, want] of owed) if (!text.includes(want)) problemsFound.push(`euphonia/${page}: the footer doesn't carry ${what} as written`);
  }
  // Every chapter in draft says so in the one wording, with its invitation
  // to the Patreon page the header links, and the old wording is gone.
  const front = existsSync(join(dir, 'index.html')) ? readFileSync(join(dir, 'index.html'), 'utf8') : '';
  const notes = front.split(DRAFT_NOTE_HTML).length - 1, said = front.split(DRAFT_NOTE).length - 1;
  if (!notes || said !== notes) problemsFound.push(`euphonia/index.html: ${notes} whole draft note(s) for ${said} use(s) of its wording`);
  if (!front.includes(`<a class="elsewhere" href="${HELP_URL}"`)) problemsFound.push(`euphonia/index.html: the header doesn't link ${HELP_URL}, where the draft note sends people`);
  if (/A living setting: Scott Cohen/.test(front)) problemsFound.push('euphonia/index.html: still carries the old "living setting" note');
  if (problemsFound.length) {
    log.push(`\neuphonia pages: ${problemsFound.length} problem(s):`);
    for (const p of problemsFound) log.push(`  ${p}`);
  } else {
    log.push(`ok: all ${pages.length} Euphonia page(s) carry the copyright line, the ORC Notice (${legal.orc_notice.length} paragraphs) and the SRD 5.2.1 attribution in their footer; the draft note stands whole in ${notes} place(s)`);
  }
  return { ok: problemsFound.length === 0, failures: problemsFound.length, log };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ok, log, warnings } = verifyEuphonia();
  log.forEach(l => console.log(l));
  warnings.forEach(w => console.warn(`warning: ${w}`));
  if (!ok) process.exit(1);
}
