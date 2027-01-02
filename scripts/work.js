// The front door, /work/: who made this site, what he makes and how to reach
// him, for a stranger with half a minute. The words are Chat's, for Scott, who
// said to publish them on 2026-12-16; every link and title inside the site is
// taken from what it points at, so a renamed scene or essay fails the build
// rather than the page.
import fs from 'fs';
import { SCENES, LINKS } from '../src/scenes/registry.js';
import { ESSAYS, readEssay } from './essays.js';
import { esc } from './landing.js';

const sceneHref = key => {
  if (!SCENES[key]) throw new Error(`work: no scene "${key}" in the registry`);
  return `/#${key}`;
};
const essay = slug => {
  const found = ESSAYS.find(e => e.slug === slug);
  if (!found) throw new Error(`work: no essay "${slug}" in scripts/essays.js`);
  return { title: readEssay(found).title, href: `/text/${slug}/` };
};

// The Producer's Kit's whole check, run on the kit's sample book at
// producers-kit 16f098a on 2026-12-16 (tools/qa.py): its table and last line,
// the figures as printed, each row cut to what a tile's width holds.
const KIT_QA = [
  'selftest  clean  1s  24 cases',
  'gate      clean  0s  6 lints',
  'pipeline  clean  1s',
  'worker    clean  8s  9 round trips',
  'promises  clean  1s  9 kept',
  'ledger    clean  0s  4 entries',
  '',
  'qa: clean in 8s',
];

// The loops are the Shorts' own frames, cut square by the capture
// (scripts/capture/capture.mjs --tile public/work).
const loop = key => ({ video: `/work/${key}.mp4`, poster: `/work/${key}.jpg` });

export const WORK = [
  { title: 'Euphonia', href: LINKS.euphonia.href,
    line: 'A tabletop world set in 1668, with its own classes, eight books and a web atlas you can turn in your hands.',
    role: 'Creator, writer and game designer; directed the build.',
    visual: { image: LINKS.euphonia.tile } },
  { title: 'Chaos Butterfly', href: sceneHref('butterfly'),
    line: 'The Lorenz attractor, drawing itself in real time.',
    role: 'Concept, code and design.',
    visual: loop('butterfly') },
  { title: 'Beamline', href: sceneHref('beamline'),
    line: 'A solar sailer crossing a world that’s playing Conway’s Game of Life.',
    role: 'Concept, code and design.',
    visual: loop('beamline') },
  { title: 'The Producer’s Kit', href: 'https://github.com/perceptualmechanics/producers-kit',
    line: 'The machinery behind Euphonia, open-sourced: one source of truth, a release pipeline, and checks that prove they work.',
    role: 'Designer; public on GitHub.',
    visual: { transcript: KIT_QA } },
  { ...essay('ai-creativity-discernment'),
    line: 'An essay on making art with AI without making slop.',
    role: 'Writer.',
    visual: { type: true } },
];

// No LinkedIn link: Scott picked that (2026-12-16).
export const CONTACT = [
  { label: 'perceptualmechanics@gmail.com', href: 'mailto:perceptualmechanics@gmail.com' },
  { label: 'YouTube', href: 'https://www.youtube.com/channel/UCzALlcscmGHgXJVyN6lMInw' },
  { label: 'Patreon', href: 'https://www.patreon.com/c/perceptualmechanics' },
];

// The reel has a place on the page from the day its file exists, and none before.
export const REEL = { video: '/work/reel.mp4', poster: '/work/reel.jpg' };
const inPublic = path => fs.existsSync(new URL(`../public${path}`, import.meta.url));

const external = href => /^https?:/.test(href);
const linkAttrs = href => external(href) ? ` href="${esc(href)}" rel="noopener noreferrer"` : ` href="${esc(href)}"`;

// The picture is decoration: the card's heading and words say what it shows.
function visualHtml({ title, visual }) {
  if (visual.image) return `<img src="${visual.image}" alt="" decoding="async">`;
  if (visual.video) {
    for (const file of [visual.video, visual.poster]) {
      if (!inPublic(file)) throw new Error(`work: ${title}'s ${file} is not in public/; render it with the capture's --tile`);
    }
    return `<video muted loop playsinline preload="none" poster="${visual.poster}" aria-hidden="true"><source src="${visual.video}" type="video/mp4"></video>`;
  }
  if (visual.transcript) return `<pre class="work-qa" aria-hidden="true">${visual.transcript.map(esc).join('\n')}</pre>`;
  return `<p class="work-type" aria-hidden="true">${esc(title)}</p>`;
}

// One link per card, its heading's, stretched over the card by the stylesheet.
function pieceHtml(piece) {
  return `      <li class="work-piece">\n`
    + `        <div class="work-visual">${visualHtml(piece)}</div>\n`
    + `        <h3><a${linkAttrs(piece.href)}>${esc(piece.title)}</a></h3>\n`
    + `        <p class="work-line">${esc(piece.line)}</p>\n`
    + `        <p class="work-role">${esc(piece.role)}</p>\n`
    + `      </li>`;
}

function reelHtml() {
  if (!inPublic(REEL.video)) return '';
  return `    <section class="work-reel" aria-label="Reel">\n`
    + `      <video controls playsinline preload="none" poster="${REEL.poster}"><source src="${REEL.video}" type="video/mp4"></video>\n`
    + `    </section>`;
}

// The transcript is set to fill its tile's width, so the stylesheet sizes it
// by its longest line, counted here (virtual:work.css).
export const workProperties = () => `:root { --qa-columns: ${Math.max(...KIT_QA.map(l => l.length))}; }`;

export const WORK_MARKERS = { reel: '<!--work-reel-->', pieces: '<!--work-pieces-->', contact: '<!--work-contact-->' };

export function injectWork(html) {
  const missing = Object.values(WORK_MARKERS).filter(m => !html.includes(m));
  if (missing.length) throw new Error(`work/index.html is missing ${missing.join(', ')}`);
  return html
    .replace(WORK_MARKERS.reel, () => reelHtml())
    .replace(WORK_MARKERS.pieces, () => WORK.map(pieceHtml).join('\n'))
    .replace(WORK_MARKERS.contact, () => CONTACT.map(c => `<li><a${linkAttrs(c.href)}>${esc(c.label)}</a></li>`).join('\n        '));
}
