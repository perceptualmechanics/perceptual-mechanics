import { readFileSync } from 'node:fs';
import { euphoniaFiles } from './verify-euphonia.mjs';
import { euphoniaFooter, preview, themed, themePick } from './euphonia-page.js';
import { projectFiles } from './project-files.mjs';
import { esc } from './landing.js';
import { blocks, inline, plain } from '../src/euphonia/euphonia.markdown.js';

// From the Workshop, the developer's blog at /euphonia/workshop/. An entry is
// one markdown file in src/workshop/, with any picture it shows beside it, and
// nothing else: its page, its line on the list, its place in the sitemap and
// its tests all come from the file. The words come from Chat, under
// Scott's byline and published on Scott's yes, and are kept byte for byte.
const ROOT = new URL('../', import.meta.url), DIR = 'src/workshop/', BASE = 'euphonia/workshop/';
export const TITLE = 'From the Workshop', LEDE = 'Notes from the making of Euphonia: what we tried, what broke and what we found out.';

// A JPEG's size, from the frame header that carries it, so the page can hold
// the picture's place before it loads. Every segment before it gives its own
// length.
export function jpegSize(buf) {
  if (buf.readUInt16BE(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 < buf.length && buf[at] === 0xff; at += 2 + buf.readUInt16BE(at + 2)) {
    // SOF0 to SOF15, but for the three in that range that are other tables.
    if (buf[at + 1] >= 0xc0 && buf[at + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(buf[at + 1])) return { width: buf.readUInt16BE(at + 7), height: buf.readUInt16BE(at + 5) };
  }
  return null;
}

// A picture, and a link to it at its full size. The build renames the picture
// by its content and rewrites its src alone, so pictureLinks then sends the
// link after it.
function figure(alt, file, name) {
  let size;
  try { size = jpegSize(readFileSync(new URL(`${DIR}${file}`, ROOT))); } catch { /* said below */ }
  if (!size) throw new Error(`${name}: ${file} isn't a JPEG in ${DIR}`);
  return `<figure><a href="/${DIR}${esc(file)}"><img src="/${DIR}${esc(file)}" width="${size.width}" height="${size.height}" alt="${esc(alt)}" decoding="async"></a></figure>`;
}

export const pictureLinks = html => html.replace(/<a href="[^"]+"><img src="([^"]+)"/g, '<a href="$1"><img src="$1"');

// The body: the book's own markdown (euphonia.markdown.js), and the three
// blocks only an entry has, a heading, a rule and a picture. Markup none of
// them reads is an error, never something to pass through half-converted.
function body(chunks, name) {
  return chunks.map(chunk => {
    const heading = chunk.match(/^## ([^\n]+)$/)?.[1], picture = chunk.match(/^!\[([^\]]+)\]\(([\w.-]+)\)$/);
    if (heading) return `<h2>${inline(heading)}</h2>`;
    if (chunk === '---') return '<hr>';
    if (picture) return figure(picture[1], picture[2], name);
    const html = blocks(chunk);
    if (/^(#|\d+\. )/m.test(chunk) || /\]\(|`|\*/.test(html)) throw new Error(`${name}: "${chunk.slice(0, 60)}…" holds markdown the workshop's pages don't render`);
    return html;
  }).join('\n');
}

export function parseEntry(markdown, name) {
  const [heading, by, opening, ...rest] = markdown.trim().split(/\n\s*\n/);
  const title = heading?.match(/^# ([^\n]+)$/)?.[1], date = by?.match(/^By [^·\n]+ · (\d{1,2} [A-Z][a-z]+ \d{4})$/)?.[1];
  if (!title) throw new Error(`${name}: the first block must be a single "# " title line`);
  const day = new Date(`${date} UTC`);
  if (!date || Number.isNaN(day.getTime())) throw new Error(`${name}: the second block must be the byline, "By <name> · <day> <month> <year>"`);
  if (!opening) throw new Error(`${name}: no opening line after the byline`);
  return { title, by, date, iso: day.toISOString().slice(0, 10), opening, html: body([opening, ...rest], name) };
}

// A file is named for its place in the run and its address: 02-grand-tournament.md
// is the second entry, at /euphonia/workshop/grand-tournament/. The number orders
// two entries of one day, which their dates can't.
export function entryName(file) {
  const [, number, slug] = file.match(/^(\d+)-([\w-]+)\.md$/) ?? [];
  if (!slug) throw new Error(`${DIR}${file}: an entry is named "<number>-<address>.md"`);
  return { number: Number(number), slug };
}

// Every entry, newest first.
export const entries = () => projectFiles(ROOT, DIR).filter(f => f.endsWith('.md'))
  .map(f => ({ ...entryName(f), ...parseEntry(readFileSync(new URL(DIR + f, ROOT), 'utf8'), DIR + f) }))
  .sort((a, b) => b.iso.localeCompare(a.iso) || b.number - a.number);

function page({ path, title, description, heading, main, list = false }) {
  const html = `<!DOCTYPE html>
<html lang="en" data-themes="<!--euphonia-theme-ids-->" data-theme-key="<!--euphonia-theme-key-->" data-theme-param="<!--euphonia-theme-param-->">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${esc(title)} — Euphonia</title>
  <meta name="description" content="${esc(description)}"/>
  <meta name="author" content="Scott Jason Cohen"/>
  <link rel="canonical" href="https://perceptualmechanics.com/${path}"/>
  <!--euphonia-preview-->
  <link rel="icon" href="/favicon.ico" sizes="any"/>
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png"/>
  <link rel="apple-touch-icon" href="/apple-touch-icon.png"/>
  <meta name="theme-color" content="<!--euphonia-theme-color-->"/>
  <script src="/euphonia/theme-first.js"></script>
  <link rel="stylesheet" href="/styles/euphonia.css">
  <script type="module" src="/src/euphonia/euphonia.theme.js"></script>
  <script type="module" src="/src/euphonia/euphonia.licence.js"></script>
</head>
<body>
<a href="#main" class="skip-link">Skip to the text</a>
<div class="workshop">
<header class="euphonia-bar">
<nav class="workshop-way" aria-label="Euphonia"><a href="/euphonia/">Euphonia</a>${list ? '' : ` <a href="/${BASE}">${TITLE}</a>`}</nav>
<p class="euphonia-aside">${themePick()} <a class="home" href="/">perceptual mechanics</a></p>
</header>
<main id="main" tabindex="-1">
<h1>${heading}</h1>
${main}
</main>
</div>
<div class="euphonia-foot">
${euphoniaFooter(euphoniaFiles().legal.data, { folded: true })}
</div>
</body>
</html>
`;
  return themed(html.replace('<!--euphonia-preview-->', preview(html)));
}

const entryPage = e => ({
  path: `${BASE}${e.slug}/`, title: e.title, description: plain(e.opening), heading: inline(e.title),
  main: `<article>\n<p class="workshop-by">${inline(e.by)}</p>\n${e.html}\n</article>`,
});
const listPage = all => ({
  path: BASE, title: TITLE, description: LEDE, heading: TITLE, list: true,
  main: `<p>${LEDE}</p>
<ul class="catalog">
${all.map(e => `<li><time class="e" datetime="${e.iso}">${e.date}</time> <a class="t" href="/${BASE}${e.slug}/">${inline(e.title)}</a> <span class="n">${inline(e.opening)}</span></li>`).join('\n')}
</ul>`,
});

// The addresses, and the pages by the file each would be, for the build and
// the dev server (vite.config.js, pm-workshop).
export const workshopPages = () => {
  const all = entries();
  return new Map([listPage(all), ...all.map(entryPage)].map(p => [`${p.path}index.html`, page(p)]));
};
export const workshopPaths = () => [BASE, ...entries().map(e => `${BASE}${e.slug}/`)];
