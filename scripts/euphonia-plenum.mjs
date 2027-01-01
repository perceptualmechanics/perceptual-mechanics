// What the build works out of the Plenum (src/euphonia/euphonia.plenum.js), so
// the page needn't search: the curves its roads are found on, and where along
// the Middle World each road sets out from the world.
import { readFileSync } from 'node:fs';
import { surface, flat, dot, toPage, against, HIDDEN, plenumGeometry, roadLifter, pack, plenumRows, plenumNames, reachOf, reachOfPoints, layersOf, endsDepth, earthEnds, setNames, nameFrame, withGlobe, MIDDLE, WORLD, PLENUM_GLOBE, END_MARK } from '../src/euphonia/euphonia.plenum.js';
import { MERIDIAN, EYE } from '../src/euphonia/euphonia.mount.js';
import { REALM_REACH_REM } from '../src/euphonia/euphonia.ambient.js';
import { WHEEL_REALMS, WHEEL_REALM_REM, WHEEL_SMALL_REM, NAME_LINE } from '../src/euphonia/euphonia.draw.js';
import { wheelOf } from '../src/euphonia/euphonia.wheel.js';
import { plain } from '../src/euphonia/euphonia.markdown.js';

const RAD = Math.PI / 180;
// The points along the Middle World a road may cross.
const CROSSINGS = Array.from({ length: 9 }, (_, i) => (Math.PI / 2) * (i + 0.5) / 9);

// ---- The page's window ----
// The page's rem, and each name's width in ems at the widest any theme sets
// it (scripts/plenum-widths.mjs), for setting names where there is no page; a
// name not measured yet by its letters, at a little over any face's.
export const REM = 16, NAME_EM = 0.62;
const WIDTHS = JSON.parse(readFileSync(new URL('./plenum-widths.json', import.meta.url), 'utf8'));
// The Plenum framed in a window W × H CSS px as the map frames it, the world
// a ball of radius `ball` stepped back in the middle.
export function windowFrame(W, H, dpr, ball) {
  const m = REALM_REACH_REM * REM, f = PLENUM_GLOBE * Math.min(W - 2 * m, H - 2 * m) / (2 * MERIDIAN.outer);
  return { view: { cx: W / 2 * dpr, cy: H / 2 * dpr, k: f * dpr }, rim: { x: (W / 2 - m) / f, y: (H / 2 - m) / f }, origin: MERIDIAN.outer, ball };
}
export const nameSize = dpr => ({ text, kind }) => {
  const em = (kind === 'road' || kind === 'end' || kind === 'ring' ? WHEEL_SMALL_REM : WHEEL_REALM_REM) * REM * dpr;
  return { w: (WIDTHS[text] ?? text.length * NAME_EM) * em, h: em * NAME_LINE };
};

// ---- The roads ----
// A road's course in its pathway's order: round the ring from where it rises,
// and through the Middle World where it passes it.
function courseOf(road, at) {
  const ring = road.through.filter(n => at.get(n) !== 'centre').sort((a, b) => ((at.get(a) - road.from + 360) % 360) - ((at.get(b) - road.from + 360) % 360));
  const middleWorld = road.through.find(n => at.get(n) === 'centre');
  if (!road.centre) return ring.indexOf(road.rises) === ring.length - 1 ? ring.reverse() : ring;
  if (road.rises === middleWorld) return [middleWorld, ...ring];
  return [road.rises, middleWorld, ...ring.filter(n => n !== road.rises)];
}

// The degree, the boundary's layers, and each road as the curves its legs were
// found on. Each road crosses the Middle World where its whole course is
// shortest. Its way in runs from the world to its Inner Circuit plane: along
// that leg of its course, where the course runs on to the Middle World;
// otherwise a spur from a point of the Middle World. Which point, and which
// of the curves that arrive, waysIn chooses for all the roads together.
// The Cosmography's groups learned before the Inner Circuit are the
// boundary: the planes the Wheel leaves off, which lie in, under, beside or
// above the world.
export function plenumOf(wheel, classes) {
  const revelator = classes.find(c => c.name === 'Revelator');
  const groups = revelator.cosmography.groups.map(g => ({ name: plain(g.name), level: Number(/Level (\d+)/.exec(g.note)?.[1]), planes: g.revelations.map(r => plain(r.name)) }));
  const inner = groups.find(g => g.name === 'The Inner Circuit'), ends = groups.find(g => g.name === 'The Earth Ends');
  const boundary = groups.filter(g => g.level < inner.level);
  // The four elements, as the Elemental Planes' entry offers them.
  const offered = revelator.cosmography.groups.flatMap(g => g.revelations).find(r => plain(r.name) === 'The Elemental Planes')?.parts.find(p => p.label === 'The Elements')?.text ?? '';
  const elements = [...(/choose an element: ([^.]*)/.exec(offered)?.[1] ?? '').matchAll(/(\w+) \(/g)].map(m => m[1]);
  const n = wheel.roads.length, S = surface(n), at = new Map(wheel.realms.map(r => [r.name, r.at]));
  const middleWorld = wheel.realms.find(r => r.at === 'centre').name;
  const roads = wheel.roads.map(road => {
    const sub = revelator.subclasses.find(s => s.name === road.name);
    const innerPlane = sub?.features.find(f => f.level === inner.level && inner.planes.includes(f.name))?.name ?? null;
    const earthEnd = sub?.features.find(f => f.level === ends.level && ends.planes.includes(f.name))?.name ?? null;
    const names = courseOf(road, at);
    let best = null;
    for (const a of road.centre ? CROSSINGS : [MIDDLE]) {
      const place = name => (name === middleWorld ? S.middle(a) : S.realm(at.get(name)));
      const legs = [];
      let len = 0;
      for (let i = 0; i + 1 < names.length; i++) {
        const leg = S.search(place(names[i]), place(names[i + 1]));
        if (!leg) { len = Infinity; break; }
        legs.push({ c: leg.c, swap: leg.swap }); len += leg.len;
      }
      if (len < (best?.len ?? Infinity)) best = { legs, len, a };
    }
    const innerAt = names.indexOf(innerPlane), mwAt = names.indexOf(middleWorld);
    // Its Inner Circuit is the Middle World (the Mountain, which then comes in
    // by the leg it rises by) or next to it on the course; or else off it, and
    // it comes in by a spur, for now the shortest from the world's middle.
    let inward = null;
    if (mwAt >= 0 && Math.abs(innerAt - mwAt) <= 1) {
      const other = innerAt === mwAt ? names.indexOf(road.rises) : innerAt;
      inward = { leg: Math.min(other, mwAt), reversed: other < mwAt };
    } else if (innerPlane) {
      const spur = S.search(S.middle(MIDDLE), S.realm(at.get(innerPlane)));
      if (spur) inward = { spur: { from: MIDDLE, c: spur.c, swap: spur.swap } };
    }
    return { name: road.name, names, inner: innerPlane, earthEnd, crosses: best?.a ?? null, legs: best?.legs ?? null, inward };
  });
  const found = { degree: n, middleWorld, innerLevel: inner.level, boundary, elements, roads };
  // A road with no course or no plane to come in by is the gate's to name.
  return roads.every(r => r.legs && r.inward && r.earthEnd) ? { ...found, roads: waysIn(S, at, wheel, found) } : found;
}

// ---- The ways in ----
// Each road leaves the world at its own mark, its earth end's. From one point
// of the Middle World the marks piled up: the Maelstrom's and the Hearth's
// stood on each other in nearly every view. So each road may set out from any
// of STARTS points along the stretch of it inside the world, by any of the
// WAYS shortest curves that part there by more than SAME (between their marks,
// meaned over the views), and its earth end's name may stand on any of the
// ASIDES of its mark. A way in may swing out past the realms and roads by
// BULGE, no farther, which keeps it well inside the window's edge.
//
// Of the sets of six, those will do that keep every two marks from crowding in
// more than CROWDED_MOST of the views and, in the home view, the one a reader
// opens on, leave every name in sight that could be (homeClashes) and the LOW
// ends in the lower half. Of those the roads take the one whose sharpest bend
// there is the gentlest and, between equals, the shortest. One name may give
// way, SPARED: a set as gentle that keeps it is taken before one that doesn't.
const STARTS = 9, WAYS = 6, SAME = 5 * RAD, ASIDES = [0, -1, 1], BULGE = 1.1;
export const CROWDED_MOST = 0.5;
// Two marks crowd, each at its place on the page from the globe's centre,
// nearer than two CROWDED apart on a ring as far out as they are: 60 px on a
// 1440 px window's, 135 in radius, and the same share of a phone's, whose ring
// is too small to hold six 60 px apart.
const CROWDED = 60 / 135;
export const crowd = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by) < CROWDED * (Math.hypot(ax, ay) + Math.hypot(bx, by)) / 2;
// Kept, Acheron's name on a phone costs a hook in one road or another.
const SPARED = 'Acheron';
// The ends that lie low (The Classes, the Revelator's Cosmography): the Wells
// at the Tree's roots, where the Deep Ethereal meets the Lower World, and the
// Source Mists at the Lower World's edge.
const LOW = ['The Wells', 'The Source Mists'];
// The views: whole turns of the hidden plane, from pole to pole. A turn of the
// globe is one of those too (withGlobe).
export const TURNS = 24, EYES = [-90, -45, 0, EYE, 45, 90];
// The globe's cell in a 1440 × 900 window and a 390 × 844 one, less the line
// under the globe.
export const HOME_WINDOWS = [[1440, 676], [390, 669]];
const apartBy = (a, b) => Math.abs(((a - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
const meet = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

// The home view in a window W × H: its frame, its rows, its marks, the names it
// letters with them and the ones it would letter without.
const HOME_ROWS = plenumRows(0);
function homeView(geo, found, reach, layers, [W, H]) {
  const frame = windowFrame(W, H, 1, WORLD * reach), letter = names => setNames(names, nameFrame(W, H, frame.view, REM, 1), nameSize(1));
  const ends = earthEnds(geo, HOME_ROWS, frame, reach, WHEEL_REALMS, endsDepth(layers, geo, frame, reach, WHEEL_REALMS), END_MARK);
  const others = plenumNames(geo, found, HOME_ROWS, frame, reach, WHEEL_REALMS, 0);
  return { frame, ends, letter, names: letter([...others, ...ends]), without: letter(others) };
}
const markBox = ({ mark, anchors: [x, y] }) => ({ l: x - mark, r: x + mark, t: y - mark, b: y + mark });
// Two marks with less than a mark's width between them read as one.
const touching = (a, b) => Math.hypot(a.anchors[0] - b.anchors[0], a.anchors[1] - b.anchors[1]) < 2 * (a.mark + b.mark);
const held = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const overGlobe = ({ l, r, t, b }, { view: { cx, cy, k }, origin }) => Math.hypot(held(cx, l, r) - cx, held(cy, t, b) - cy) < k * origin;
const isLow = (end, frame) => end.anchors[1] > frame.view.cy;
// What stands in the way of a home view's names: an earth end's name less than
// whole or on the globe, or its mark under a name or touching another; one that
// reads without the ends (at READS or more) fainter for them, but for SPARED
// when `spare`; and a LOW end that comes out high.
const READS = 0.5;
export function homeClashes(geo, found, reach, layers, window, spare = true) {
  const { frame, ends, names, without } = homeView(geo, found, reach, layers, window), alone = new Map(without.map(n => [n.text, n.alpha]));
  return [...names.filter(n => (n.kind === 'end' ? n.alpha < 1 : !(spare && n.text === SPARED) && alone.get(n.text) >= READS && n.alpha < alone.get(n.text))).map(n => `${n.text} is covered`),
    ...ends.flatMap(e => names.filter(n => n.text !== e.text && n.alpha > 0 && meet(markBox(e), n.box)).map(n => `${e.text}'s mark stands under ${n.text}`)),
    ...ends.flatMap((a, i) => ends.slice(i + 1).filter(b => touching(a, b)).map(b => `${a.text}'s mark touches ${b.text}'s`)),
    ...names.filter(n => n.kind === 'end' && overGlobe(n.box, frame)).map(n => `${n.text} stands on the globe`),
    ...ends.filter(e => LOW.includes(e.text) && !isLow(e, frame)).map(e => `${e.text} comes out in the upper half`)];
}
// How sharply a way in bends as the home view draws it, from its mark on: the
// most its line turns within BEND_WITHIN CSS px, in steps of BEND_STEP. A
// round turn at the drawing's edge turns less in that room than a hook does.
const BEND_WITHIN = 12, BEND_STEP = 2;
function sharpestBend(points, from, frame, reach) {
  const seen = [], spot = [0, 0, 0];
  for (let i = 4 * from; i < points.length; i += 4) {
    const [x, y, , near] = HOME_ROWS.map(row => dot(row, points.subarray(i, i + 4)));
    if (against(x, y, near, frame.ball) === HIDDEN) continue;
    toPage(x, y, frame, reach, WHEEL_REALMS, spot);
    const last = seen.at(-1);
    if (!last || Math.hypot(spot[0] - last[0], spot[1] - last[1]) >= BEND_STEP) seen.push(spot.slice(0, 2));
  }
  const headed = seen.slice(1).map(([x, y], i) => Math.atan2(y - seen[i][1], x - seen[i][0]));
  return Math.max(0, ...headed.flatMap((a, i) => headed.slice(i + 1, i + BEND_WITHIN / BEND_STEP).map(b => apartBy(a, b))));
}

// The roads with their ways in and their names' sides chosen.
function waysIn(S, at, wheel, found) {
  const base = plenumGeometry(wheel, found), reach = reachOf(base), ball = WORLD * reach, layers = layersOf(base, found), lift = roadLifter(wheel, found);
  // The stretch of the Middle World the world covers from every eye, found by
  // halving, and STARTS points spread evenly along it.
  let out = 0, within = MIDDLE;
  for (let i = 0; i < 30; i++) { const a = (out + within) / 2; if (reachOfPoints(pack(S, [flat(S.middle(a))])) < ball) within = a; else out = a; }
  const starts = Array.from({ length: STARTS }, (_, i) => within + 2 * (MIDDLE - within) * i / (STARTS - 1));
  const views = EYES.flatMap(lat0 => Array.from({ length: TURNS }, (_, i) => { const { spin, eye } = withGlobe({ lon0: 0, lat0 }, 0, EYE); return plenumRows(2 * Math.PI * i / TURNS + spin, eye); }));
  const frames = HOME_WINDOWS.map(([W, H]) => windowFrame(W, H, 1, ball)), depths = frames.map(frame => endsDepth(layers, base, frame, reach, WHEEL_REALMS));
  // A road's mark in every view, window by window.
  const marked = road => frames.map((frame, w) => views.map(rows => { const [{ anchors: [x, y] }] = earthEnds({ roads: [road] }, rows, frame, reach, WHEEL_REALMS, depths[w], END_MARK); return [x - frame.view.cx, y - frame.view.cy]; }));
  const bearing = ([x, y]) => Math.atan2(-y, x);
  const parted = (a, b) => a.marks[0].reduce((sum, mark, i) => sum + apartBy(bearing(mark), bearing(b.marks[0][i])), 0) / views.length > SAME;
  // How a way stands at home in each window, its name on each side: only the
  // sides that keep it off the globe and its mount and leave the realms' names
  // as they would read without it.
  const atHome = lifted => {
    const homes = HOME_WINDOWS.map(window => homeView({ ...base, roads: [lifted] }, found, reach, layers, window));
    const sides = ASIDES.map(aside => ({ aside, ends: homes.map(({ ends: [end] }) => end), marks: homes.map(({ ends: [end] }) => markBox(end)), boxes: homes.map(({ ends: [end], letter }) => letter([{ ...end, aside }])[0].box) }));
    return {
      bend: Math.max(...homes.map(({ ends: [end], frame }) => sharpestBend(lifted.inward, end.from, frame, reach))),
      fits: homes.every(({ ends: [end], frame }) => !LOW.includes(end.text) || isLow(end, frame)),
      sides: sides.filter(({ marks, boxes }) => homes.every(({ frame, without }, w) => !overGlobe(boxes[w], frame) && without.every(n => n.kind === 'road' || n.text === SPARED || n.alpha < READS || !(meet(n.box, boxes[w]) || meet(n.box, marks[w]))))),
    };
  };
  // Every way each road could take, the gentlest first and then the shortest.
  const gentler = (a, b) => a.bend - b.bend || a.len - b.len;
  const ways = found.roads.map(road => starts.flatMap(from => {
    const { spur, leg } = road.inward, here = [];
    // A way in by a leg of the course is that leg, from where it crosses.
    const place = name => (name === found.middleWorld ? S.middle(from) : S.realm(at.get(name)));
    const [p, q] = spur ? [S.middle(from), S.realm(at.get(road.inner))] : [place(road.names[leg]), place(road.names[leg + 1])];
    for (const { c, swap, len } of S.arrivals(p, q)) {
      const way = spur ? { ...road, inward: { spur: { from, c, swap } } } : { ...road, crosses: from, legs: road.legs.with(leg, { c, swap }) };
      const lifted = lift(way), candidate = { way, lifted, len, marks: marked(lifted) };
      if (reachOfPoints(lifted.inward) <= BULGE * reach && here.every(other => parted(candidate, other))) here.push(candidate);
      if (here.length === WAYS) break;
    }
    return here.map(w => ({ ...w, ...atHome(w.lifted) }));
  }).filter(w => w.fits && w.sides.length).sort(gentler));
  const crowded = (a, b) => frames.some((_, w) => a.marks[w].reduce((n, mark, i) => n + crowd(mark, b.marks[w][i]), 0) > CROWDED_MOST * views.length);
  // Of each way, the ones of the roads after it that it crowds.
  ways.forEach((list, i) => { for (const way of list) way.crowds = new Set(ways.slice(i + 1).flat().filter(other => crowded(way, other))); });
  // The sides a set's names may stand on, one after another: no two marks
  // touching, no name or mark of one on another's, and every name in sight
  // that could be.
  const apart = (a, b) => HOME_WINDOWS.every((_, w) => !touching(a.ends[w], b.ends[w]) && !meet(a.boxes[w], b.boxes[w]) && !meet(a.boxes[w], b.marks[w]) && !meet(a.marks[w], b.boxes[w]));
  const lettered = (set, spare, sides = []) => {
    if (sides.length === set.length) {
      const roads = set.map(({ lifted }, i) => ({ ...lifted, aside: sides[i].aside }));
      return HOME_WINDOWS.every(window => !homeClashes({ ...base, roads }, found, reach, layers, window, spare).length) ? sides : null;
    }
    for (const side of set[sides.length].sides) {
      const rest = sides.every(other => apart(side, other)) && lettered(set, spare, [...sides, side]);
      if (rest) return rest;
    }
    return null;
  };
  // The best set, its sharpest bend no more than `gentlest`, by branch and
  // bound: a set begun is dropped as soon as two of it crowd, or it is no
  // better than the best yet.
  const choose = (spare, gentlest = Infinity) => {
    let best = null;
    (function add(set, bend, len) {
      if (bend > gentlest || (best && gentler({ bend, len }, best) >= 0)) return;
      if (set.length === ways.length) { const sides = lettered(set, spare); if (sides) best = { set, sides, bend, len }; return; }
      for (const way of ways[set.length]) if (!set.some(other => other.crowds.has(way))) add([...set, way], Math.max(bend, way.bend), len + way.len);
    }([], 0, 0));
    return best;
  };
  const best = choose(true);
  if (!best) throw new Error('the Plenum: no set of ways in keeps the earth ends apart, every name in sight at home and the low ends low');
  const { set, sides } = choose(false, best.bend) ?? best;
  return set.map(({ way }, i) => ({ ...way, aside: sides[i].aside }));
}

// What the page's virtual module holds and the gate checks, from the vendored
// export.
export function plenumFound() {
  const data = name => JSON.parse(readFileSync(new URL(`../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8')).data, classes = data('classes');
  return plenumOf(wheelOf(data('wheel'), classes), classes);
}
