// The page's theme: its tokens, as custom properties the build makes from
// euphonia.themes.json, which the stylesheet and the globe's drawing read;
// and the switcher. The theme the page opens in is set before it's drawn
// (public/euphonia/theme-first.js). Choosing one here keeps it for this
// reader where the browser allows, puts it in the address so a link carries
// it, says so aloud, and tells the globe, which recolours itself.
import 'virtual:euphonia-themes.css';
import { THEMES, THEME_KEY, THEME_PARAM } from './euphonia.themes.js';
import { ORNAMENTS } from './euphonia.ornament.js';

const root = document.documentElement;
const pick = document.getElementById('theme-pick'), said = document.getElementById('theme-said');
const tint = document.querySelector('meta[name="theme-color"]');

export const currentTheme = () => THEMES.find(t => t.id === root.dataset.theme) ?? THEMES[0];
// A theme's ornament on an element, drawn in the theme's colours as the
// element has them, at the element's own size: the page's rule and band on
// the root, for the bar and the sheet's head (euphonia.css), and the
// builder's ground; a book's band on its cover. A theme without one has none.
//
// The ground is the band again in ink alone, the text's colour on the
// ground's, which the stylesheet fades as a whole: a field of it tiled
// behind the builder, unless the theme names a field of its own (Tawantinsuyu
// sets no field of t'oqapu), and one repeat of the band (a course, a cell, a
// sort, a tile) as an emblem.
const one = pattern => (Array.isArray(pattern) ? pattern.slice(0, 1) : 1);
function ornament(el, t, parts) {
  const o = t.ornament;
  if (!o) { delete el.dataset.ornament; return; }
  const css = getComputedStyle(el), course = parseFloat(css.fontSize) * o.course;
  const v = name => css.getPropertyValue(`--${name}`).trim();
  // Stone and joint are the theme's granite unless its ornament names other
  // tokens (Mutapa's chevron is platinum on its dark surface).
  const colors = { stone: v(o.stone ?? 'frame'), joint: v(o.joint ?? 'frame-edge'), ring: v('accent'), dyes: [v('signal'), v('accent'), v('paper'), v('case')] };
  const ink = { stone: v('text'), joint: v('ground'), ring: v('text'), dyes: [v('text'), v('text'), v('ground'), v('ground')] };
  const drawn = { rule: [o.rule, colors], band: [o.band, colors], field: [o.band, ink], emblem: [one(o.band), ink] };
  for (const part of parts) {
    const [kind, pattern] = part === 'field' && o.field ? [o.field.kind, o.field.pattern] : [o.kind, drawn[part][0]];
    const { svg, height } = ORNAMENTS[kind](pattern, course, drawn[part][1], o);
    el.style.setProperty(`--ornament-${part}`, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
    el.style.setProperty(`--ornament-${part}-height`, `${height}px`);
  }
  el.dataset.ornament = o.kind;
}

// The browser's own chrome in the theme's ground, and the theme's ornament.
function paint() {
  const t = currentTheme();
  tint?.setAttribute('content', t.tokens.ground);
  if (t.smallCaps) delete root.dataset.caps; else root.dataset.caps = 'none';
  if (t.khipu) root.dataset.khipu = ''; else delete root.dataset.khipu;
  ornament(root, t, ['rule', 'band', 'field', 'emblem']);
}

export function setTheme(id) {
  if (id === root.dataset.theme || !THEMES.some(t => t.id === id)) return;
  root.dataset.theme = id;
  delete root.dataset.themeFirst;
  try { localStorage.setItem(THEME_KEY, id); } catch { /* not kept: the address still carries it */ }
  const url = new URL(location.href);
  url.searchParams.set(THEME_PARAM, id);
  history.replaceState(history.state, '', url);
  if (pick) pick.value = id;
  paint();
  if (said) said.textContent = `The page is now in the colours of ${currentTheme().name}.`;
  document.dispatchEvent(new CustomEvent('euphonia:theme', { detail: currentTheme() }));
}

if (pick) {
  pick.value = currentTheme().id;
  pick.addEventListener('change', () => setTheme(pick.value));
  pick.closest('label').hidden = false;
}
paint();
// The books' covers keep their own themes whatever the page's, so they're
// drawn once.
for (const el of document.querySelectorAll('[data-own-theme]')) ornament(el, THEMES.find(t => t.id === el.dataset.ownTheme), ['band']);
