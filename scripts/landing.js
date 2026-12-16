// The landing page's per-piece markup, generated from the registry so that
// adding a scene means editing one list instead of three. shelved() is the
// display order, for the nav and the shelves both.
import { SHELVES, shelved, tileAria } from '../src/scenes/registry.js';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// `icon` is the whole <svg> element, indentation and all, not path data to be
// rebuilt: the icons differ in their open tags (stroke-width, stroke-linejoin),
// and a generator that reconstructs those can get them subtly wrong.
export function navIconsHtml() {
  return shelved().flatMap(({ pieces }) => pieces).map(({ key, spec, link }) => link
    ? `    <a class="nav-icon" href="${spec.href}" data-link="${key}" aria-label="${esc(spec.label)}">${spec.icon}\n    </a>`
    : `    <button type="button" class="nav-icon" data-scene="${key}" aria-label="${esc(spec.label)}">${spec.icon}\n    </button>`,
  ).join('\n\n');
}

// A scene's tile is a button its preview draws into; a link's is a link
// holding its picture. The name under the tile opens the piece too: a <label>
// for the scene's button, a second way to the link's page out of the tab
// order. Either is hidden from assistive technology, which already has the
// name in the tile's own label.
function tileHtml({ key, spec, link }) {
  const name = link
    ? `<a class="tile-name" href="${spec.href}" tabindex="-1" aria-hidden="true">${esc(spec.label)}</a>`
    : `<label class="tile-name" for="preview-${key}" aria-hidden="true">${esc(spec.label)}</label>`;
  const tile = link
    ? `<a class="preview-container preview-link" href="${spec.href}" aria-label="${esc(tileAria(spec))}">`
      + `<img src="${spec.tile}" alt="" decoding="async"></a>`
    : `<button type="button" class="preview-container" id="preview-${key}" aria-label="${esc(tileAria(spec))}"></button>`;
  return `          <li class="preview-wrapper" data-${link ? 'link' : 'scene'}="${key}">\n`
    + `            ${tile}\n`
    + `            ${name}\n`
    + `          </li>`;
}

export function shelvesHtml() {
  return shelved().map(({ shelf, pieces }) => {
    const more = SHELVES[shelf].more;
    return `    <section class="shelf" aria-labelledby="shelf-${shelf}">\n`
      + `      <h2 class="shelf-name" id="shelf-${shelf}">${esc(shelf)}</h2>\n`
      + `      <ul class="shelf-tiles">\n${pieces.map(tileHtml).join('\n')}\n      </ul>\n`
      + (more ? `      <p class="shelf-more"><a href="${more.href}">${esc(more.label)}</a></p>\n` : '')
      + `    </section>`;
  }).join('\n\n');
}

// The custom properties the stylesheet sizes the nav and the shelves by,
// counted here so the CSS never carries a copy (virtual:landing.css).
export function landingProperties() {
  const shelves = shelved();
  return `:root { --nav-count: ${shelves.reduce((n, s) => n + s.pieces.length, 0)}; `
    + `--shelf-most: ${Math.max(...shelves.map(s => s.pieces.length))}; }`;
}

// The markers index.html carries in place of the markup. Exported so the
// prerender gate checks the source keeps a place for each.
export const NAV_MARKER = '<!--scene-nav-->';
export const SHELVES_MARKER = '<!--scene-shelves-->';

// A marker sits indented on a line of its own, so replacing the marker alone
// leaves that indentation in front of the first generated element while every
// later one starts at its own indent. Take the line's leading whitespace with
// the marker. The replacement is a function so a `$&` in the markup is literal.
const markerLine = (marker) =>
  new RegExp(`^[ \\t]*${marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm');

export function injectLanding(html) {
  const missing = [NAV_MARKER, SHELVES_MARKER].filter(m => !html.includes(m));
  if (missing.length) {
    throw new Error(`index.html is missing ${missing.join(' and ')} — the landing markup has nowhere to go`);
  }
  return html
    .replace(markerLine(NAV_MARKER), () => navIconsHtml())
    .replace(markerLine(SHELVES_MARKER), () => shelvesHtml());
}
