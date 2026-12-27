// Draws each book's cover on the shelf (public/euphonia/covers/) from its
// published PDF's first page, and records what the shelf says of the book,
// its page count and its size, read from the PDF itself, in
// src/euphonia/euphonia.covers.json with where each number came from. A
// deliberate step at release, after the book is built and published, never
// part of the build; it runs where the book is, on macOS:
//   node scripts/euphonia-covers.mjs
// The PDFs are the ones on Drive: each must be the file the book's stamps
// say build_euphonia.py built from the released master and publish.py sent
// to Drive, or the numbers would describe something no reader can download.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOOK_REPO, bookFile, stampsAt } from './euphonia-release.mjs';

const ROOT = new URL('../', import.meta.url);
const COVERS = new URL('../src/euphonia/euphonia.covers.json', import.meta.url);
const COVER_DIR = 'euphonia/covers/';
const MASTER = 'euphonia/Euphonia.md';
// AVIF quality: at 0.8 the covers' small type stays as sharp as the PNG to
// the eye at 2x.
const QUALITY = 0.8;

// The widths the shelf draws a cover at, and where the narrow one begins:
// their one source is the shelf's --book-cover in styles/euphonia.css, in rem
// of the page's 16px, the second inside a phone's @media.
function shelfCss() {
  const css = readFileSync(new URL('styles/euphonia.css', ROOT), 'utf8'), [wide, phone, ...more] = [...css.matchAll(/--book-cover:\s*([\d.]+)rem/g)];
  const below = phone && [...css.slice(0, phone.index).matchAll(/@media \(max-width: (\d+)px\) \{/g)].at(-1)?.[1];
  if (!below || more.length) throw new Error('styles/euphonia.css should set --book-cover twice, for the shelf and for a phone\'s');
  return { wide: Number(wide[1]), phone: Number(phone[1]), below };
}
// The engraved lines ripple when a browser shrinks them, so each width is
// drawn from the page itself, for the screens it meets: 1x and 2x, and a
// phone's 3x.
export function coverWidths() {
  const { wide, phone } = shelfCss();
  return [phone, wide, 2 * phone, 3 * phone, 2 * wide].map(rem => 16 * rem).sort((a, b) => a - b);
}
export function coverSizes() {
  const { wide, phone, below } = shelfCss();
  return `(max-width: ${below}px) ${phone}rem, ${wide}rem`;
}
export const coverFile = (cover, width) => `${cover}-${width}.avif`;

// A PDF's page count from its own page tree, by the trailer's /Root and its
// /Pages: an independent read of what Core Graphics counts, so the gate can hold the
// number to the file. The books' PDFs (pypdf) keep one classic cross-reference
// table; anything else is refused rather than guessed at.
export function pdfPages(pdf) {
  const text = pdf.toString('latin1');
  const start = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)?.[1]);
  if (!text.startsWith('xref', start)) throw new Error('its cross-references aren\'t a classic table');
  const end = text.indexOf('trailer', start), trailer = text.slice(end, text.indexOf('startxref', end));
  if (/\/Prev\b/.test(trailer)) throw new Error('it has been updated in place, with more than one cross-reference table');
  const offsets = new Map(), t = text.slice(start + 4, end).trim().split(/\s+/);
  for (let i = 0; i < t.length;) {
    const [first, count] = [Number(t[i]), Number(t[i + 1])];
    i += 2;
    for (let k = 0; k < count; k++, i += 3) if (t[i + 2] === 'n') offsets.set(first + k, Number(t[i]));
  }
  const object = n => text.slice(offsets.get(n), text.indexOf('endobj', offsets.get(n)));
  const ref = (s, key) => Number(new RegExp(`/${key}\\s+(\\d+)\\s+0\\s+R`).exec(s)?.[1]);
  const count = /\/Count\s+(\d+)/.exec(object(ref(object(ref(trailer, 'Root')), 'Pages')))?.[1];
  if (!count) throw new Error('its page tree has no count');
  return Number(count);
}

// An AVIF's size in pixels, from its image spatial extents ('ispe') box:
// four bytes of version and flags, then width and height.
export function avifSize(avif) {
  if (avif.toString('latin1', 4, 12) !== 'ftypavif') throw new Error('not an AVIF');
  const at = avif.indexOf('ispe', 0, 'latin1');
  if (at < 0) throw new Error('an AVIF with no ispe box');
  return { width: avif.readUInt32BE(at + 8), height: avif.readUInt32BE(at + 12) };
}

// The PDF Drive has by a name, as the book holds it: publish.json names each
// built PDF by the name it has on Drive, the name the export gives the shelf.
// `book` reads a file of the book (euphonia-release.mjs bookFile).
export function builtPdf(book, pdf) {
  const publish = book('publish.json');
  const local = publish && Object.entries(JSON.parse(publish).publish).find(([, drive]) => drive === pdf)?.[0];
  return local && { local, pdf: book(local) };
}

export const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const slug = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = name => JSON.parse(readFileSync(new URL(`src/euphonia/euphonia.${name}.json`, ROOT), 'utf8'));
  // The books on the shelf's rows; one linked in words below them has no cover.
  const rowed = read('shelf').rows.flatMap(r => r.books.map(b => b.book)), books = read('modules').data.books.filter(b => rowed.includes(b.title)), release = read('release');
  const stamps = stampsAt(release.commit);
  if (!stamps) throw new Error(`no build-stamps.json at ${release.commit?.slice(0, 12)} in ${BOOK_REPO}; the covers are drawn where the book is (EUPHONIA_REPO)`);
  const book = file => bookFile(release.commit, file);
  const tmp = mkdtempSync(join(tmpdir(), 'euphonia-covers-'));
  const made = books.map((b, i) => {
    const { local, pdf } = builtPdf(book, b.pdf) ?? {};
    if (!local) throw new Error(`publish.json doesn't publish ${b.pdf}`);
    if (!pdf) throw new Error(`${local} isn't in the book at ${release.commit.slice(0, 12)}`);
    // Core Graphics draws from a file: the commit's PDF, written out.
    const path = join(tmp, `${i}.pdf`), sha = sha256(pdf);
    writeFileSync(path, pdf);
    const built = stamps[`${dirname(MASTER)}/${local}`], sent = stamps[`drive:${b.pdf}`];
    if (built?.sha256 !== sha) throw new Error(`${local} isn't the PDF the book's stamps say build_euphonia.py built; rebuild the book`);
    if (built.sources?.[MASTER] !== release.sha256) throw new Error(`${local} was built from master ${built.sources?.[MASTER]?.slice(0, 12)}…, not the released ${release.sha256.slice(0, 12)}…`);
    if (sent?.sha256 !== sha) throw new Error(`${local} isn't the PDF on Drive; publish it first`);
    return { b, path, pdf, sha, built, cover: `${COVER_DIR}${slug(b.title)}-${sha.slice(0, 8)}` };
  });

  const swift = fileURLToPath(new URL('scripts/euphonia-covers.swift', ROOT));
  const widths = coverWidths(), files = made.flatMap((m, i) => widths.map(w => ({ from: join(tmp, coverFile(i, w)), to: coverFile(m.cover, w) })));
  const out = execFileSync('swift', [swift, widths.join(','), String(QUALITY), ...made.flatMap((m, i) => [m.path, join(tmp, String(i))])], { encoding: 'utf8' }).trim().split('\n');
  const record = {};
  made.forEach((m, i) => {
    const pages = Number(out[i]);
    if (pages !== pdfPages(m.pdf)) throw new Error(`${m.b.pdf}: Core Graphics counts ${pages} pages, its page tree ${pdfPages(m.pdf)}`);
    record[m.b.pdf] = { cover: m.cover, pages, bytes: m.pdf.length, sha256: m.sha, built: m.built.at };
  });
  // A cover is named by its PDF's hash, so a new build's is a new file and
  // no browser keeps the old one; the old ones go.
  const covers = fileURLToPath(new URL(`public/${COVER_DIR}`, ROOT));
  mkdirSync(covers, { recursive: true });
  for (const f of readdirSync(covers)) if (!files.some(x => x.to === `${COVER_DIR}${f}`)) rmSync(join(covers, f));
  for (const x of files) renameSync(x.from, fileURLToPath(new URL(`public/${x.to}`, ROOT)));
  rmSync(tmp, { recursive: true });
  writeFileSync(COVERS, `${JSON.stringify({
    about: 'Each book on the shelf: its cover, the first page of its PDF drawn by scripts/euphonia-covers.mjs at each width the shelf shows it (the file is the cover, a hyphen, the width and .avif), and its page count and size in bytes, read from the PDF that is on Drive (its sha256, as build-stamps.json records it), built from the released master.',
    master: release.sha256,
    books: record,
  }, null, 2)}\n`);
  const weight = w => made.reduce((n, m) => n + readFileSync(new URL(`public/${coverFile(m.cover, w)}`, ROOT)).length, 0);
  console.log(`euphonia.covers.json: ${made.length} covers, ${widths.map(w => `${(weight(w) / 1000).toFixed(1)} kB at ${w}px`).join(', ')}, from master ${release.sha256.slice(0, 12)}…`);
}
