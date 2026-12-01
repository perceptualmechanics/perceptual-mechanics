// Holds the landing's shelves to the registry: every piece on exactly one
// shelf that exists, no shelf empty, and the nav and the shelves generated in
// one order, the order shelved() gives.
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SHELVES, SCENES, LINKS, shelved } from '../src/scenes/registry.js';
import { navIconsHtml, shelvesHtml, landingProperties } from './landing.js';

const ROOT = new URL('../', import.meta.url);

// The data alone, so a check can be shown to fail on a broken copy.
export function shelfProblems({ shelves = SHELVES, scenes = SCENES, links = LINKS } = {}) {
  const problems = [];
  const names = Object.keys(shelves);
  for (const key of Object.keys(scenes).filter(k => Object.hasOwn(links, k))) {
    problems.push(`"${key}" is both a scene and a link: a piece stands on the landing once`);
  }
  for (const [kind, list] of [['scene', scenes], ['link', links]]) {
    for (const [key, spec] of Object.entries(list)) {
      if (!spec.shelf) problems.push(`the ${kind} "${key}" has no shelf`);
      else if (!names.includes(spec.shelf)) problems.push(`the ${kind} "${key}" stands on "${spec.shelf}", which is not one of the shelves (${names.join(', ')})`);
    }
  }
  for (const [key, spec] of Object.entries(links)) {
    if (!spec.href) problems.push(`the link "${key}" goes nowhere: it has no href`);
    if (!spec.tile || !existsSync(new URL(`public${spec.tile}`, ROOT))) problems.push(`the link "${key}"'s tile picture ${spec.tile ?? '(none)'} is not in public/`);
  }
  const placed = shelved(shelves, scenes, links);
  for (const { shelf, pieces } of placed) if (!pieces.length) problems.push(`the shelf "${shelf}" holds nothing, so it would be a heading over an empty row`);
  const keys = placed.flatMap(s => s.pieces.map(p => p.key));
  for (const key of new Set(keys.filter((k, i) => keys.indexOf(k) !== i))) problems.push(`"${key}" stands on more than one shelf`);
  const missing = [...Object.keys(scenes), ...Object.keys(links)].filter(k => !keys.includes(k));
  if (missing.length) problems.push(`not on any shelf: ${missing.join(', ')}`);
  return { problems, placed };
}

export function verifyLanding() {
  const log = [];
  const { problems, placed } = shelfProblems();
  const order = placed.flatMap(s => s.pieces.map(p => p.key));

  // The markup is generated from shelved(), so matching the keys against it
  // asks whether the generators keep its order and the addresses the rest of
  // the site uses: main.js finds a scene's tile by #preview-<key> and its nav
  // button by data-scene.
  const nav = [...navIconsHtml().matchAll(/class="nav-icon"[^>]*data-(?:scene|link)="([a-z0-9-]+)"/g)].map(m => m[1]);
  const tiles = [...shelvesHtml().matchAll(/class="preview-wrapper" data-(?:scene|link)="([a-z0-9-]+)"/g)].map(m => m[1]);
  if (nav.join() !== order.join()) problems.push(`the nav runs [${nav.join(', ')}] but the shelves' order is [${order.join(', ')}]`);
  if (tiles.join() !== order.join()) problems.push(`the tiles run [${tiles.join(', ')}] but the shelves' order is [${order.join(', ')}]`);
  for (const key of Object.keys(SCENES)) {
    if (!shelvesHtml().includes(`id="preview-${key}"`)) problems.push(`no #preview-${key} in the generated shelves`);
  }
  const headings = [...shelvesHtml().matchAll(/<h2 class="shelf-name" id="shelf-([a-z]+)">([^<]*)<\/h2>/g)];
  if (headings.map(h => h[1]).join() !== Object.keys(SHELVES).join() || headings.some(h => h[1] !== h[2])) {
    problems.push(`the shelves' headings are [${headings.map(h => h[2]).join(', ')}], not the shelves [${Object.keys(SHELVES).join(', ')}]`);
  }
  // The stylesheet's counts: the nav's slots and the shelves' widest row.
  const props = landingProperties();
  const most = Math.max(...placed.map(s => s.pieces.length));
  if (!props.includes(`--nav-count: ${order.length};`) || !props.includes(`--shelf-most: ${most};`)) {
    problems.push(`virtual:landing.css gives "${props}", not ${order.length} nav slots and a widest shelf of ${most}`);
  }

  if (problems.length) {
    log.push(`\nlanding: ${problems.length} problem(s):`, ...problems.map(p => `  ${p}`));
  } else {
    log.push(`ok: ${order.length} pieces on ${placed.length} shelves (${placed.map(s => `${s.shelf} ${s.pieces.length}`).join(', ')}), each once; the nav and the tiles in that order`);
  }
  return { ok: problems.length === 0, failures: problems.length, log };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ok, log } = verifyLanding();
  log.forEach(line => console.log(line));
  if (!ok) process.exit(1);
}
