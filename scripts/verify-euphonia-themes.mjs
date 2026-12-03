import { readFileSync } from 'node:fs';
import { projectFiles } from './project-files.mjs';
import { pathToFileURL } from 'node:url';
import { THEMES, CONTRAST } from '../src/euphonia/euphonia.themes.js';
import { luminance, ratio } from '../src/utils/contrast.js';
import { placesData } from './verify-euphonia-map.mjs';
import { khipu as drawKhipu, ORNAMENTS } from '../src/euphonia/euphonia.ornament.js';

const ROOT = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, ROOT), 'utf8');

// A theme's colour as linear-light luminance, composited over the ground when
// it has alpha. Tokens are #rgb, #rrggbb or rgb()/rgba(), which the gate reads.
const channels = c => {
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (m) { const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  m = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/.exec(c);
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
};
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];
const lum = rgb => luminance(rgb.map(v => v / 255));
export const contrast = (fg, bg, ground) => ratio(lum(over(fg, over(bg, ground))), lum(over(bg, ground)));

// Colour literals: hex, functional notation with numbers, and CSS's named
// colours (CSS Color 4, section 6.1), as values.
const NAMED = 'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' ');
const LITERAL = new RegExp(`#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(\\s*[\\d.]|(?<![\\w-])(?:${NAMED.join('|')})(?![\\w-])`, 'i');
// In a script's string a named colour is a value: the whole string ('red'),
// a declaration's (color: red) or an attribute's (fill="red"); a word in a
// sentence (the Red Sea) is not one.
const FORMED = new RegExp(`#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(\\s*[\\d.]|^\\s*(?:${NAMED.join('|')})\\s*$|[:=]\\s*["']?(?:${NAMED.join('|')})(?![\\w-])`, 'i');

// Where the page's colours may come from: the theme data alone. The ribbons'
// fade is a mask, whose black and transparent are opacities, not colours.
const SOURCES = ['styles/euphonia.css', 'scripts/euphonia-page.js', 'euphonia/index.html', ...projectFiles(ROOT, 'src/euphonia/').filter(f => f.endsWith('.js') && f !== 'euphonia.themes.js').map(f => `src/euphonia/${f}`)];
const EXEMPT = /^\s*mask-image:/;

// The literal text of a line's strings: a template's ${…} is code, not text
// (`${gear.gold} GP` names a property, not a colour), and a template inside
// one is text again.
function literals(line) {
  const out = [], stack = [];
  let quote = null, text = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === '\\') { text += line[++i] ?? ''; continue; }
      if (c === quote) { out.push(text); text = ''; quote = stack.pop()?.quote ?? null; continue; }
      if (quote === '`' && c === '$' && line[i + 1] === '{') { out.push(text); text = ''; stack.push({ quote, depth: 0 }); quote = null; i++; continue; }
      text += c;
    } else if (c === "'" || c === '"' || c === '`') {
      if (stack.length) stack.push({ quote: null, depth: stack.at(-1).depth });
      quote = c;
    } else if (stack.length && c === '{') stack.at(-1).depth++;
    else if (stack.length && c === '}') {
      if (stack.at(-1).depth-- === 0) { stack.pop(); quote = '`'; }
    }
  }
  if (text) out.push(text);
  return out;
}

export function verifyEuphoniaThemes({ themes = THEMES, sources = SOURCES, khipu = drawKhipu } = {}) {
  const errors = [], measured = [];
  // Colours only in the theme data.
  for (const file of sources) {
    const text = read(file).replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"])\/\/[^\n]*/g, (m, a) => a + m.slice(a.length).replace(/./g, ' '));
    // In a script a colour can only be a string; in the stylesheet and the
    // page, anything but a character reference (&#215;) may be one.
    const script = file.endsWith('.js');
    text.split('\n').forEach((line, i) => {
      if (EXEMPT.test(line)) return;
      const m = script ? literals(line).map(x => FORMED.exec(x)).find(Boolean) : LITERAL.exec(line.replace(/&#x?[0-9a-f]+;/gi, ''));
      if (m) errors.push(`${file}:${i + 1}: a colour outside the themes (${m[0]})`);
    });
  }
  // Every theme: whole, readable, and sourced.
  const keys = Object.keys(themes[0].tokens);
  const placed = placesData().regions.flatMap(r => r.places);
  for (const t of themes) {
    for (const k of keys) if (!(k in t.tokens)) errors.push(`${t.id}: no ${k}`);
    for (const [k, v] of Object.entries(t.tokens)) if (!channels(v)) errors.push(`${t.id}: ${k} is "${v}", not a colour the gate can read`);
    const ground = channels(t.tokens.ground);
    for (const { fg, bg, need } of CONTRAST) {
      const [f, b] = [channels(t.tokens[fg]), channels(t.tokens[bg])];
      if (!f || !b) continue;
      const r = contrast(f, b, ground);
      measured.push({ theme: t.id, fg, bg, ratio: +r.toFixed(2), need });
      if (r < need) errors.push(`${t.id}: ${fg} on ${bg} is ${r.toFixed(2)} to 1, under ${need}`);
    }
    // The globe's home: a place the book names, or a turn in degrees. A place
    // opens in the globe's middle, the eye at its latitude.
    const place = t.home?.place && placed.find(p => p.name === t.home.place);
    if (!t.home?.why || !(place || Number.isFinite(t.home?.lon0))) errors.push(`${t.id}: its home must name a place the book places, or give lon0, and say why`);
    // An ornament drawn in tokens of its own names ones the theme has.
    for (const part of ['stone', 'joint']) if (t.ornament?.[part] && !(t.ornament[part] in t.tokens)) errors.push(`${t.id}: its ornament's ${part} is "${t.ornament[part]}", not one of its tokens`);
    // Every theme has an ornament the page can draw: its kind is one the
    // ornament code knows, and its rule and band are patterns of that kind.
    // The builder's ground (euphonia.theme.js) is drawn from the band.
    if (!t.ornament) errors.push(`${t.id}: no ornament; the builder's ground and the sheet's head are drawn from one`);
    else if (!ORNAMENTS[t.ornament.kind]) errors.push(`${t.id}: its ornament's kind "${t.ornament.kind}" isn't one the ornament code draws (${Object.keys(ORNAMENTS).join(', ')})`);
    else {
      // A field of its own, where the theme names one, is drawn the same way.
      const o = t.ornament, ink = { stone: '#000', joint: '#fff', ring: '#000', dyes: ['#000', '#000', '#fff', '#fff'] };
      const parts = [['rule', o.kind, o.rule], ['band', o.kind, o.band], ...(o.field ? [['field', o.field.kind, o.field.pattern]] : [])];
      for (const [part, kind, pattern] of parts) {
        try { if (!/^<svg[\s\S]*<\/svg>$/.test(ORNAMENTS[kind](pattern, 10, ink, o).svg)) throw new Error('no SVG'); } catch (e) { errors.push(`${t.id}: its ornament's ${part} doesn't draw (${e.message})`); }
      }
    }
    if (!t.provenance?.length) errors.push(`${t.id}: no provenance; name the objects its colours and motifs come from`);
    // Each entry names what it gives and where it comes from: a real object or
    // text with a source to check it by, or, honestly, who authored it.
    for (const p of t.provenance ?? []) {
      const sourced = p.source?.title && /^https:\/\//.test(p.source?.url ?? '');
      if (!p.what || !p.from || (!sourced && !p.authored)) errors.push(`${t.id}: provenance entry "${p.what ?? '?'}" needs what, from, and either a source (a title and an https address) or who authored it`);
    }
  }
  // The khipu draws ability scores, which the SRD caps at 30: for every one,
  // each knot stays on its cord and no place's knots run into another's.
  for (let n = 0; n <= 30; n++) {
    const svg = khipu([n]), height = +/height="([\d.]+)"/.exec(svg)[1];
    const knots = [...svg.matchAll(/<circle class="knot" cx="[\d.]+" cy="([\d.-]+)" r="([\d.]+)"/g)].map(m => ({ place: 'tens', from: +m[1] - +m[2], to: +m[1] + +m[2] }))
      .concat([...svg.matchAll(/<rect class="knot" x="[\d.]+" y="([\d.-]+)" width="[\d.]+" height="([\d.]+)"/g)].map(m => ({ place: 'units', from: +m[1], to: +m[1] + +m[2] })));
    // A unit of one is a figure-eight, two loops: those are its units.
    if (n % 10 === 1) knots.slice(-2).forEach(k => { k.place = 'units'; });
    if (knots.some(k => k.from < 0 || k.to > height)) errors.push(`the khipu for ${n} draws a knot off its cord`);
    if (knots.some(a => a.place === 'tens' && knots.some(b => b.place === 'units' && a.from < b.to && b.from < a.to))) errors.push(`the khipu for ${n} runs its tens into its units`);
  }
  errors.forEach(e => console.error(`  ✗ verify-euphonia-themes: ${e}`));
  return { failures: errors.length, themes: themes.length, pairs: measured.length / themes.length, measured };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = verifyEuphoniaThemes();
  if (process.argv.includes('--table')) console.table(r.measured);
  process.exit(r.failures ? 1 : 0);
}
