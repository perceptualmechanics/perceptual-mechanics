// The Plenum about the globe when the reader turns to it (euphonia.plenum.js
// has its geometry): on a canvas of its own under the globe, as the Wheel's
// ambient life is, and on one over the mount, where what passes before the
// world is drawn with the earth ends about its limb.
//
// - The surface, its realms, the Middle World as the axis rising from the
//   world's poles, and the Revelator's roads, turning in all four of their
//   dimensions (euphonia.plenum.motion.js): nearer is larger, heavier and
//   brighter, the fourth dimension is colour, and lights travel the roads
//   outward. They run through the world:
//   what lies before it is drawn over the globe, what lies behind it the
//   globe hides.
// - The reader can light a road, by pointing at it or holding it, and sound a
//   realm, whose wave is drawn about its point while it lasts.
// - Under the glass it stays, for it's what is there however close the reader
//   looks: whole behind and beside the world, and thinned before it, so the
//   map reads through.
// - The world's surface is the boundary: the planes the Wheel leaves off lie
//   on it in bands of light, each as deep as the level it is learned at and
//   lettered along its ring as the Wheel letters its spheres, and
//   each road leaves the world at its earth end.
// - Flattening into the Wheel is the eye rising to look straight down the
//   Middle World: the realms come to their Wheel bearings because those are
//   their shadows, then file out to the Wheel's ring, and the Wheel's own
//   drawing comes up over them.
//
// It draws only while it can be seen and motion is allowed: under reduced
// motion it holds one still frame, turned as the Wheel is; paused with the
// bar's button it stops where it is; and then the flattening is a step, not
// a turn.
import { plenumGeometry, reachOf, layersOf, see, toPage, plenumNames, earthEnds, marksAt, awaitCrossings, roundCorners, endsDepth, setNames, nameFrame, ringNames, ringPlaces, setRings, withGlobe, against, crossing, depthOf, WORLD, END_MARK, BESIDE, BEFORE, HIDDEN, FLAT_STAGES, FLAT_STAGE_S, LAYER_COLOUR, NAME_GAP } from './euphonia.plenum.js';
import { WHEEL_REALMS, WHEEL_REALM_REM, WHEEL_SMALL_REM, WHEEL_TYPE_ALPHA, WHEEL_ROAD_ALPHA, NAME_LINE } from './euphonia.draw.js';
import { BREATH_DEPTH, sprite, rgb, mix } from './euphonia.ambient.js';
import { MERIDIAN } from './euphonia.mount.js';
import { createFrameClock, BREATHE_FREQ } from '../utils/sceneKit.js';
import { createMesh } from './euphonia.mesh.js';
import { createMotion } from './euphonia.plenum.motion.js';
import { newRuns, addPoint, strokeRuns, fillOutline, nearRuns } from './euphonia.outline.js';

const RAD = Math.PI / 180;
// The boundary's bands: how bright, at the top of the breath, and their
// edges. They stay under the manifold, the shape the Revelator sees, rather
// than ringing the world in front of it.
const BAND_ALPHA = 0.07, BAND_EDGE_ALPHA = 0.25;
// A realm's glow, as the Wheel's are; the mesh's four depth bands, nearer
// brighter, the manifold leading the picture; and the rings' lettering.
const GLOW_REM = 1, MESH_ALPHAS = [0, 1, 2, 3].map(band => 0.12 + 0.2 * band / 3), RING_ALPHA = 0.8;
// In motion the mesh's bands are the fourth dimension, from away to toward us:
// the sea's waterline blue, the mount's rim between, the sun's gold. Each
// band's middle is so far to one or the other, whole by FOURTH_WHOLE of the
// reach; and the nearest line's strength there. The sea's blue is a dark one,
// some themes' nearly gray, so here it's as bright as the sun's gold and at
// least VIVID saturated, its own hue kept. A window less than three
// quarters of NARROW CSS pixels wide packs the lines closer, and has them fainter.
const FOURTH_WHOLE = 2 / 3, MESH_LIVE = 0.35, NARROW = 900, VIVID = 0.6, FOURTH = [-0.75, -0.25, 0.25, 0.75].map(w => ({ to: w < 0 ? 'waterline' : 'sun', share: Math.min(1, Math.abs(w) / FOURTH_WHOLE) }));
const vivid = (c, value) => { const most = Math.max(...c), own = 1 - Math.min(...c) / most; return c.map(v => value * (1 - (1 - v / most) * Math.max(1, VIVID / own))); };
const tint = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
// And a road's width and strength, as shares of its own, by how near it is
// (0 the farthest, 1 the nearest), both whole about midway. A line can't
// change strength along its length on a canvas, so it's laid in ROAD_LAYERS,
// each over only what is at least so near, up to where it's whole.
const nearWidth = n => 0.55 + 1.8 * n * n, nearStrength = n => Math.min(1 / 0.85, 0.37 + 1.26 * n), ROAD_LAYERS = 5, NEAR_WHOLE = (1 / 0.85 - 0.37) / 1.26;
// And a realm's glow's width, by how near it is (-1 to 1).
const nearGlow = n => 0.6 + 0.8 * Math.max(0, n + 0.5);
// Lights travel the roads outward, LIGHTS to a road and evenly along it, a
// road in LIGHT_S; each starts LIGHT_APART of a road behind the last road's,
// comes and goes over LIGHT_FADE of the road at its ends, and is this wide in
// CSS px, far and near.
const LIGHTS = 2, LIGHT_S = 22, LIGHT_APART = 0.17, LIGHT_FADE = 0.06, LIGHT_PX = [5, 12];
// An earth end's mark goes along its road no faster than this, in the globe's
// radii a second over the road's own pace (and as many times that as the
// motion is running at, in its jump); past that it goes out and comes in
// at another crossing, over MARK_S each way. Held still, a turn of the globe
// counts as STILL_S.
const MARK_SLIDE = 1.6, MARK_S = 0.3, STILL_S = 1 / 60;
// In motion, the radius a road's corners are rounded to (roundCorners), in CSS pixels,
// and over what share of the window's shorter side the surface and the roads
// fade out before its edge, their names and realms staying whole.
const CORNER_PX = 6, EDGE = 0.1, EDGE_STOPS = 8;
// Where frames come slower than SLOW_S for WATCH_S on end, the mesh gives up
// every other line, over THIN_S, before the motion gives up frames.
const SLOW_S = 1 / 50, WATCH_S = 1, THIN_S = 0.5;
// Under the glass, the strength the lines before the world thin to, and the
// share kept of its lights: the map reads through, and the reader can still
// tell it's the Plenum.
const FORE_LEAST = 0.2;
// The road that leads (the one held or pointed at, or the character's in
// view) leads so: it's drawn in the theme's accent, nearly twice
// as wide as the other roads (CSS px), over a soft glow (a wide faint
// stroke, cheaper than a canvas shadow's blur); every other road
// at a third of its strength; its course's realms and the plane its build
// names lit the more and lettered in the accent.
const ROAD = 1.4, LEAD_ROAD = 2.4, LEAD_ROAD_GLOW = 9, LEAD_ROAD_GLOW_ALPHA = 0.22, OTHER_ROADS = 1 / 3, LEAD_GLOW = 0.35;
// How far from a road's line a pointer still finds it, in CSS pixels.
const ROAD_CATCH = 12;
// A name stands off its point by a leader once it's further than the gap it
// keeps from it: two gaps, measured from the name's box, so a name pushed out
// past the mount, or held in by the window's edge, shows whose it is.
const LEADER_GAPS = 2;
// How long a name takes to come or go where others cover it, in seconds.
const NAME_S = 0.2;
// A sounding realm's wave, left ear against right: how far it reaches from
// the realm's point, in rem (four of the realm's glows), its line's width in
// CSS pixels, how many samples it shows at once, and the loudness it's scaled
// by at least, so a fading wave shrinks to its point.
const WAVE_REM = 4 * GLOW_REM, WAVE_LINE = 1.3, WAVE_SAMPLES = 2048, WAVE_LOUD = 0.05, WAVE_SILENT = 0.004;
// The name of the realm sounding stands on its own wave, so it has a halo of
// the ground about it, as far as the globe's names have theirs, in CSS pixels.
// In motion every name stands on a bright surface, and has a soft one as far.
const HALO = 3;
const smooth = t => t * t * (3 - 2 * t), clamp01 = t => Math.max(0, Math.min(1, t));
// How long a turned globe stands still before the map draws it at full
// resolution again (euphonia.map.js).
export const SETTLE_MS = 150;

// `under` is the canvases the surface has to itself, beneath `canvas` and
// beneath `fore`. `rendering()` says whether the map has a frame of its own waiting, in which
// it will set the globe; `reading()` whether the reader is on a name or has a
// panel open, when the motion slows to let it be caught.
export function createPlenum(canvas, fore, under, { wheel, found, colors, top, onFlat, rendering, reading }) {
  const ctx = canvas.getContext('2d'), rctx = fore.getContext('2d');
  const geo = plenumGeometry(wheel, found), reach = reachOf(geo);
  const { nearest, layers } = layersOf(geo, found);
  const rings = ringNames(found), surface = [BESIDE, BEFORE].map(side => createMesh(under[side], side, geo, reach, WHEEL_REALMS));
  const clock = createFrameClock();
  let frame = null, globe = null, running = 0, seen = true, flat = FLAT_STAGES, target = FLAT_STAGES;
  const motion = createMotion(reach), track = { marks: null, most: 0, step: 0, fine: 0 };
  const halos = new Map();
  let roadLight = null, fourth = null, edges = [], edge = 0, lights = [], scratch = new Float32Array(4), sight = new Float32Array(3), where = new Uint8Array(1);
  // The road that leads, the realms on its course, and the realm the
  // character's first voyage walked: the road the reader holds or points at,
  // or else the character's own (setOwn).
  let own = { road: null, walked: -1 }, reader = null, lead = { road: null, course: new Set(), walked: -1 };
  const leads = i => lead.course.has(geo.realms[i].name) || i === lead.walked;
  function follow() {
    const road = reader ?? own.road;
    lead = { road, course: new Set(road?.names ?? []), walked: road === own.road ? own.walked : -1 };
    if (frame && !running) draw(clock.elapsed);
  }
  // What the last frame showed, for the pointer (at), and each name's
  // strength as it comes and goes; the map's own names, in device pixels; and
  // the wave sounding.
  let last = null, mapNames = [], takenKey = '', taken = [], wave = null, namesAt = 0;
  const strength = new Map(), curve = newRuns();
  const scaleTaken = () => { taken = mapNames.map(b => ({ l: b.l * frame.dpr, t: b.t * frame.dpr, r: b.r * frame.dpr, b: b.b * frame.dpr })); };
  // The whole mesh projected once a frame, into a buffer made once, where
  // the 2D canvas draws it.
  const meshLength = geo.patches.reduce((s, p) => s + p.length, 0), mesh = new Float32Array(meshLength);
  const meshSight = new Float32Array(meshLength / 4 * 3), meshWhere = new Uint8Array(meshLength / 4);

  // The page's frame and where depth is measured from (euphonia.plenum.js,
  // toPage): the mount's edge in the Plenum, about a world WORLD of the reach
  // across, coming back to the globe's limb and a world of no size as it
  // flattens into the Wheel. A layer's ring at depth t, and points projected
  // into `scratch` (page x, y, depth from the world, depth in 4-D), `sight`
  // (seen x, y and toward the reader) and `where` (against the world), grown,
  // never reallocated per frame.
  let paged = null;
  const eyed = [0, 0, 0, 0], spot = [0, 0, 0];
  const kx = t => paged.view.k * (paged.origin + (paged.rim.x - paged.origin) * t), ky = t => paged.view.k * (paged.origin + (paged.rim.y - paged.origin) * t);
  // Into the buffers given, from point `at` on (the mesh's own), or the
  // scratch buffers.
  function project(pts, rows, P = null, S = null, W = null, at = 0) {
    const n = pts.length / 4;
    if (!P) {
      if (scratch.length < pts.length) { scratch = new Float32Array(pts.length); sight = new Float32Array(n * 3); where = new Uint8Array(n); }
      P = scratch; S = sight; W = where;
    }
    for (let i = 0, v = at; i < n; i++, v++) {
      see(rows, pts, 4 * i, eyed);
      toPage(eyed[0], eyed[1], paged, reach, WHEEL_REALMS, P, 4 * v);
      P[4 * v + 3] = eyed[3];
      S[3 * v] = eyed[0]; S[3 * v + 1] = eyed[1]; S[3 * v + 2] = eyed[2]; W[v] = against(eyed[0], eyed[1], eyed[2], paged.ball);
    }
  }
  // A road's points from `from` on, its corners rounded in motion. Where it
  // starts, or is to be parted (`part`), between two of them, the one before
  // is moved up to there.
  function projectRoad(pts, rows, places = [], from = 0, part = from) {
    project(pts, rows);
    const n = pts.length / 4, first = Math.floor(from), tight = CORNER_PX * frame.dpr * paged.bend;
    for (const at of part === from ? [from] : [from, part]) {
      const i = Math.floor(at);
      if (i === at) continue;
      for (let c = 0; c < 3; c++) sight[3 * i + c] += (sight[3 * i + 3 + c] - sight[3 * i + c]) * (at - i);
      replace(i);
    }
    if (tight >= 1) { roundCorners(sight, scratch, first, n, places, tight); for (let v = first; v < n; v++) replace(v); }
  }
  // A scratch point put back on the page from where it's seen.
  function replace(v) {
    const x = sight[3 * v], y = sight[3 * v + 1];
    toPage(x, y, paged, reach, WHEEL_REALMS, spot);
    scratch[4 * v] = spot[0]; scratch[4 * v + 1] = spot[1]; where[v] = against(x, y, sight[3 * v + 2], paged.ball);
  }
  // A segment from point i to j split against the world: beside it on the
  // canvas behind the globe, before it on the one over the globe, and behind
  // or within it nowhere, the globe hiding it; cut where it crosses the
  // world's outline or surface. Each canvas's pen stays down along a line
  // while its pieces join; `foreInk` says the fore canvas has some.
  const pens = [-1, -1], cut = [0, 0, 0];
  let foreInk = false;
  function cross(S, from, to, dims) {
    const s = crossing(S, from, to, dims, paged.ball);
    for (let k = 0; k < 3; k++) cut[k] = S[3 * from + k] + (S[3 * to + k] - S[3 * from + k]) * s;
    const z = cut[2];
    toPage(cut[0], cut[1], paged, reach, WHEEL_REALMS, cut, 0);
    cut[2] = z;
  }
  // How near the reader a point seen `z` toward them is, 0 to 1.
  const nearOf = z => clamp01((z / reach + 1) / 2);
  function piece(side, i, x0, y0, z0, x1, y1, z1, j) {
    const before = side === BEFORE, pen = before ? 1 : 0;
    if (i < 0 || pens[pen] !== i) addPoint(runs[pen], x0, y0, true, nearOf(z0));
    addPoint(runs[pen], x1, y1, false, nearOf(z1)); pens[pen] = j;
    if (before) foreInk = true;
  }
  function segment(P, S, W, i, j) {
    const x0 = P[4 * i], y0 = P[4 * i + 1], z0 = S[3 * i + 2], x1 = P[4 * j], y1 = P[4 * j + 1], z1 = S[3 * j + 2], wi = W[i], wj = W[j];
    if (wi === wj) { if (wi !== HIDDEN) piece(wi, i, x0, y0, z0, x1, y1, z1, j); return; }
    // From the end more in view (beside, then before) to where it meets the
    // world; a line from beside to before goes on over the globe.
    const out = wi < wj ? i : j, wo = W[out], inn = out === i ? j : i, over = wo === BESIDE && W[inn] === BEFORE;
    cross(S, out, inn, wo === BESIDE ? 2 : 3);
    const [xc, yc, zc] = cut;
    if (out === i) {
      piece(wo, i, x0, y0, z0, xc, yc, zc, -1);
      if (over) piece(BEFORE, -1, xc, yc, zc, x1, y1, z1, j);
    } else {
      if (over) piece(BEFORE, i, x0, y0, z0, xc, yc, zc, -1);
      piece(wo, -1, xc, yc, zc, x1, y1, z1, j);
    }
  }
  function path(pts, from = 0, to = pts.length / 4 - 1) {
    pens[0] = pens[1] = -1;
    for (const r of runs) r.n = r.count = 0;
    for (let i = from; i < to; i++) segment(scratch, sight, where, i, i + 1);
  }
  // Both canvases' paths in the back canvas's pen. A line wider than a
  // device pixel is filled as the outline its stroke covers
  // (euphonia.outline.js): stroked, the roads held the Plenum's p95 frame
  // at 25 ms in Firefox at 2x. A hairline stays a stroke. Before the world a
  // line may take a share of its strength.
  function stroke(share = 1) {
    rctx.globalAlpha = thinned(ctx.globalAlpha) * share; rctx.strokeStyle = ctx.strokeStyle; rctx.lineWidth = ctx.lineWidth;
    if (ctx.lineWidth <= 1) { strokeRuns(ctx, runs[0]); strokeRuns(rctx, runs[1]); return; }
    fillOutline(ctx, runs[0]); fillOutline(rctx, runs[1]);
  }
  // How far the glass has closed, 0 to 1, and a line's strength before the
  // world and a light's there as it does.
  let closed = 0, surfaced = true;
  const thinned = a => a + (Math.min(a, FORE_LEAST) - a) * closed, dimmed = () => 1 + (FORE_LEAST - 1) * closed;
  // The same path, a road's, as wide and as strong as it is near (`look` how
  // far that has come in): each layer over the last brings what is nearer up
  // to its strength. `even` keeps its strength the same all along.
  const layer = newRuns();
  function strokeNear(look, even = false) {
    if (look === 0) { stroke(); return; }
    const wide = n => 1 + (nearWidth(n) - 1) * look, whole = ctx.globalAlpha, strong = n => (even ? whole : whole * (1 + (nearStrength(n) - 1) * look));
    rctx.strokeStyle = ctx.strokeStyle; rctx.lineWidth = ctx.lineWidth;
    [ctx, rctx].forEach((c, pen) => {
      let laid = 0;
      for (let i = 0; i < (even ? 1 : ROAD_LAYERS); i++) {
        const least = NEAR_WHOLE * i / (ROAD_LAYERS - 1), to = Math.min(1, strong(least)), alpha = pen ? thinned(to) : to;
        if (i) nearRuns(runs[pen], least, layer);
        if (alpha > laid) { c.globalAlpha = (alpha - laid) / (1 - laid); fillOutline(c, i ? layer : runs[pen], wide); laid = alpha; }
      }
    });
    ctx.globalAlpha = whole;
  }
  // The runs of points path() lays out for each canvas, drawn by stroke().
  const runs = [newRuns(), newRuns()];

  // What is made once for a window's size, its type and its theme: the types
  // and names' sizes, their halos, the realms' lights, the window's edges.
  // Flattening sets a new frame every frame, and made anew each time these
  // took Safari to 55 ms.
  let fitted = '';
  function fit() {
    const { dpr, rem, font, typeSet, theme } = frame, key = [canvas.width, canvas.height, dpr, rem, font, typeSet, theme].join('|');
    if (key === fitted) return;
    fitted = key;
    setTypes(); halos.clear();
    const glow = GLOW_REM * rem * dpr;
    lights = geo.realms.map(r => {
      const height = Math.sin(r.at * RAD), color = height < 0 ? mix(colors['wheel-low'], colors.paper, 1 + height) : mix(colors.paper, colors.sun, height);
      return { color: `rgb(${color.join(',')})`, light: sprite(glow, color) };
    });
    roadLight = sprite(LIGHT_PX[1] * dpr, rgb(colors.sun));
    fourth = { waterline: vivid(rgb(colors.waterline), Math.max(...rgb(colors.sun))), sun: rgb(colors.sun) };
    // The window's four edges, each a strip fading in toward it as the
    // surface's shader does.
    const { width: w, height: h } = canvas, deep = edge = EDGE * Math.min(w, h), strip = (x0, y0, x1, y1, ...at) => {
      const fill = ctx.createLinearGradient(x0, y0, x1, y1);
      for (let i = 0; i <= EDGE_STOPS; i++) fill.addColorStop(i / EDGE_STOPS, `rgba(${rgb(colors.ground).join(',')},${1 - smooth(i / EDGE_STOPS)})`);
      return [fill, ...at];
    };
    edges = [strip(0, 0, deep, 0, 0, 0, deep, h), strip(w, 0, w - deep, 0, w - deep, 0, deep, h), strip(0, 0, 0, deep, 0, 0, w, deep), strip(0, h, 0, h - deep, 0, h - deep, w, deep)];
  }
  function setFrame(next) {
    frame = next;
    fit(); scaleTaken();
    // The canvases keep their drawing when the frame's size holds (the map
    // resizes them only when it changes): cleared here, as a resize did, so
    // nothing of the old frame stays, drawn or not again (draw() skips a
    // faded Plenum). The type may have changed too: place the rings' names
    // again.
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (foreInk) { rctx.clearRect(0, 0, fore.width, fore.height); foreInk = false; }
    for (const s of surface) s?.clear();
    ringKey = '';
    // Drawn by setGlobe, which the map calls next, once it knows the globe.
    owed = true;
  }
  // The globe as it is drawn: centre and radius in device pixels, the
  // meridian and latitude it faces, and the theme's home meridian and eye,
  // where the Plenum is set on the earth; and how whole the mount stands, 1
  // to 0 as the glass closes on the earth. The Plenum turns and zooms with
  // it.
  let owed = false;
  function setGlobe(v) {
    const moved = !globe || ['cx', 'cy', 'k', 'lon0', 'lat0', 'homeLon', 'homeLat', 'whole'].some(key => v[key] !== globe[key]);
    if (moved) globe = v;
    if (moved || owed) draw(clock.elapsed);
  }

  // The surface in the 2D canvas, where WebGL2 isn't there to draw it. A
  // hairline: Firefox strokes thousands of segments wider than a pixel
  // through its general stroker, about 16× slower (95 ms against 6 for a mesh
  // this size at 2×). Each band's lines beside the world are stroked as the
  // band ends; those before it gather over every band and go over the globe
  // at once. Its bands take the fourth dimension's colours as the GPU's do, but
  // not how near each line is.
  function strokeSurface(rows, alphas, over, width, tints) {
    let at = 0;
    for (const p of geo.patches) { project(p, rows, mesh, meshSight, meshWhere, at / 4); at += p.length; }
    ctx.lineWidth = rctx.lineWidth = width; ctx.strokeStyle = rctx.strokeStyle = colors.rim;
    const n = geo.mesh + 1, patch = n * n * 4, bands = alphas.length, bandOf = (o, q) => Math.max(0, Math.min(bands - 1, Math.floor(((mesh[o + 3] + mesh[q + 3]) / 2 / reach + 1) / 2 * bands)));
    runs[1].n = runs[1].count = 0;
    alphas.forEach((alpha, band) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = tints[band];
      runs[0].n = runs[0].count = 0; pens[0] = pens[1] = -1;
      for (let base = 0; base < meshLength; base += patch) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const o = base + (i * n + j) * 4, v = o / 4;
        if (i + 1 < n && bandOf(o, o + n * 4) === band) segment(mesh, meshSight, meshWhere, v, v + n);
        if (j + 1 < n && bandOf(o, o + 4) === band) segment(mesh, meshSight, meshWhere, v, v + 1);
      }
      strokeRuns(ctx, runs[0]);
    });
    rctx.globalAlpha = over;
    strokeRuns(rctx, runs[1]);
  }

  function draw(t, still = !moving()) {
    owed = false;
    // Nothing drawn here shows once it's the Wheel (every canvas takes
    // visible() as its opacity), and it's drawn again on the way back.
    if (!frame || !visible()) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (foreInk) { rctx.clearRect(0, 0, fore.width, fore.height); foreInk = false; }
    const turning = clamp01(flat), filing = clamp01(flat - 1), boundary = 1 - turning;
    // About the globe as drawn, as it zooms and moves, on the Wheel's own
    // ellipse: a fixed map of the page, under which the spheres about the
    // world keep their shape however the globe turns. Flattening, it comes
    // back to the Wheel's frame, fixed at home.
    const s = smooth(turning), lerp = (a, b) => a + (b - a) * s, home = frame.view, earth = globe ?? { ...home, lon0: 0, lat0: 0, homeLon: 0, homeLat: 0 };
    paged = { view: { cx: lerp(earth.cx, home.cx), cy: lerp(earth.cy, home.cy), k: lerp(earth.k, home.k) }, rim: frame.rim, origin: lerp(MERIDIAN.outer, 1), ball: (1 - s) * WORLD * reach, bend: motion.live * (1 - s) };
    const { spin, eye } = withGlobe(earth, earth.homeLon, earth.homeLat), rows = motion.rows(spin, eye, s), look = motion.look * (1 - s), { dpr, rem } = frame;
    closed = 1 - (globe?.whole ?? 1);
    const breath = still ? 1 : 1 + BREATH_DEPTH * Math.sin(t * BREATHE_FREQ);
    // The surface, nearer brighter, in depth bands. Before the world it is
    // nearer the reader than anything else drawn, so there it takes the
    // nearest band's strength whatever its depth in 4-D: a little stronger
    // over the globe (Scott, 29 November). Never wider than a device pixel,
    // the rest carried as alpha: the same ink, as a hairline.
    const width = 0.6 * dpr, ink = Math.max(1, width), hair = Math.min(1, width);
    const lively = MESH_LIVE * Math.min(1, 0.25 + canvas.width / dpr / NARROW), alphas = MESH_ALPHAS.map(a => ink * (a + (lively - a) * look) * (1 - turning / 2)), over = thinned(alphas.at(-1));
    const tints = look === 0 ? FOURTH.map(() => colors.rim) : FOURTH.map(({ to, share }) => `rgb(${tint(rgb(colors.rim), fourth[to], share * look).join(',')})`);
    // A graphics reset can take one of its canvases and leave the other its
    // last picture, so where the 2D canvas draws it neither shows.
    const drawn = surface.every(s => s?.ready);
    if (drawn !== surfaced) { surfaced = drawn; for (const c of under) c.style.visibility = drawn ? '' : 'hidden'; }
    if (drawn) for (const side of [BESIDE, BEFORE]) surface[side].draw({ w: canvas.width, h: canvas.height, rows, page: paged, alphas: side === BESIDE ? alphas : alphas.map(() => over), tints, width: hair, look, fine, edge, bend: paged.bend });
    else strokeSurface(rows, alphas, over, hair, tints);
    // The boundary's bands, each from its own depth out to the next.
    const { cx, cy } = paged.view, inner = depthOf(nearest, paged.ball, reach, WHEEL_REALMS);
    layers.forEach((L, i) => {
      const t = L.share * inner, out = inner * (layers[i + 1]?.share ?? 2 * L.share - layers[i - 1].share), colour = colors[LAYER_COLOUR[L.name]] ?? colors.paper;
      ctx.globalAlpha = boundary * BAND_ALPHA * breath / (1 + BREATH_DEPTH) * (1 - i / layers.length / 2);
      ctx.fillStyle = ctx.strokeStyle = colour;
      ctx.beginPath(); ctx.ellipse(cx, cy, kx(out), ky(out), 0, 0, 2 * Math.PI); ctx.ellipse(cx, cy, kx(t), ky(t), 0, 0, 2 * Math.PI, true); ctx.fill();
      ctx.globalAlpha = boundary * BAND_EDGE_ALPHA; ctx.lineWidth = 0.8 * dpr;
      ctx.beginPath(); ctx.ellipse(cx, cy, kx(t), ky(t), 0, 0, 2 * Math.PI); ctx.stroke();
    });
    // The cores that leave the axis's ends, already in the mesh, in its ink
    // as well: the Middle World joins the surface there.
    ctx.globalAlpha = alphas.at(-1); ctx.strokeStyle = colors.historic; ctx.lineWidth = hair;
    for (const c of geo.cores) { project(c, rows); path(c); stroke(); }
    // The Middle World, the still axis.
    project(geo.axis, rows);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = colors.historic; ctx.lineWidth = 1.6 * dpr;
    path(geo.axis); stroke();
    // The roads, and where each leaves the world (earthEnds).
    const ends = earthEnds(geo, rows, paged, reach, WHEEL_REALMS, endsDepth({ nearest, layers }, geo, paged, reach, WHEEL_REALMS), END_MARK * dpr, motion.atRest || !track.marks ? null : track);
    if (motion.atRest) track.marks = null; else track.marks ??= marksAt(ends);
    ctx.strokeStyle = colors.signal;
    // The road that leads drawn last, over the rest, wider and whole: the
    // roads in turn, then (one past the last) the leading one.
    for (let i = 0; i <= geo.roads.length; i++) {
      const road = i < geo.roads.length ? geo.roads[i] : lead.road, leading = i === geo.roads.length;
      if (!road || (!leading && road === lead.road)) continue;
      projectRoad(road.pts, rows, road.places);
      const dim = lead.road && !leading ? OTHER_ROADS : 1;
      if (leading) {
        ctx.strokeStyle = colors['accent-bright'];
        ctx.lineWidth = LEAD_ROAD_GLOW * dpr; ctx.globalAlpha = LEAD_ROAD_GLOW_ALPHA * boundary;
        path(road.pts); stroke(dimmed());
      }
      ctx.lineWidth = (leading ? LEAD_ROAD : ROAD) * dpr;
      ctx.globalAlpha = leading ? 1 : dim * (WHEEL_ROAD_ALPHA + (0.85 - WHEEL_ROAD_ALPHA) * boundary);
      path(road.pts); strokeNear(look, leading);
      if (motion.live > 0) lightRoad(road, i < geo.roads.length ? i : geo.roads.indexOf(road), dim * boundary * motion.live);
      if (road.spur) {
        const { drawn, whole, share } = ends[geo.roads.indexOf(road)], parted = Math.floor(whole), alpha = (leading ? 1 : 0.85 * dim) * boundary;
        projectRoad(road.inward, rows, [], drawn, whole);
        ctx.globalAlpha = alpha; path(road.inward, parted); strokeNear(look, leading);
        // What of it comes or goes with its mark, at a new crossing.
        if (drawn < whole && share > 0) { ctx.globalAlpha = alpha * share; path(road.inward, Math.floor(drawn), parted); strokeNear(look, leading); }
      }
      ctx.strokeStyle = colors.signal;
    }
    ctx.fillStyle = colors['heaven-far']; ctx.strokeStyle = colors['signal-text']; ctx.lineWidth = 1.2 * dpr;
    for (const { anchors: [x, y], where: w, fade } of ends) {
      if (Number.isNaN(x)) continue;
      ctx.globalAlpha = boundary * fade;
      // One going out before the world is over the globe.
      const c = w === BEFORE && Math.hypot(x - cx, y - cy) < kx(0) ? rctx : ctx;
      if (c === rctx) { foreInk = true; for (const key of ['globalAlpha', 'fillStyle', 'strokeStyle', 'lineWidth']) c[key] = ctx[key]; }
      c.beginPath(); c.arc(x, y, END_MARK * dpr, 0, 2 * Math.PI); c.fill(); c.stroke();
    }
    if (paged.bend > 0) { fadeEdges(ctx, paged.bend); if (foreInk) fadeEdges(rctx, paged.bend); }
    // The realms at their points, then filed out to the Wheel's ring; their
    // names, the Middle World's, the roads' and the earth ends'. A realm behind the world is hidden; one before
    // it is drawn, name and all, over the globe.
    const names = plenumNames(geo, found, rows, paged, reach, WHEEL_REALMS, smooth(filing)), on = n => (n.where === BEFORE ? rctx : ctx);
    ctx.globalCompositeOperation = rctx.globalCompositeOperation = 'lighter';
    geo.realms.forEach((r, i) => {
      const [x, y] = names[i].anchors;
      if (Number.isNaN(x)) return;
      const { depth, near } = names[i], { light } = lights[i], c = on(names[i]), lit = (depth + (near - depth) * look) / reach;
      const size = light.width * (1 + (nearGlow(near / reach) - 1) * look);
      c.globalAlpha = Math.min(1, 0.45 + 0.35 * Math.max(-1, Math.min(1, lit)) * boundary + (leads(i) ? LEAD_GLOW : 0)) * (c === rctx ? dimmed() : 1);
      c.drawImage(light, x - size / 2, y - size / 2, size, size);
      if (c === rctx) foreInk = true;
    });
    ctx.globalCompositeOperation = rctx.globalCompositeOperation = 'source-over';
    if (wave) foreInk = drawWave(names[wave.realm], on(names[wave.realm]), still) || foreInk;
    for (const c of [ctx, rctx]) { c.textBaseline = 'middle'; c.textAlign = 'left'; }
    // Each name rides its point; one a nearer covers fades (setNames), over
    // NAME_S while the Plenum moves, since which is nearer turns with it.
    if (boundary > 0) names.push(...ends.map(e => (reader && e.road === reader ? { ...e, always: true } : e)));
    const set = setNames(names, nameFrame(canvas.width, canvas.height - frame.foot * dpr, paged.view, rem, dpr), nameSize, taken);
    const passed = t - namesAt, step = still ? 1 : Math.min(1, passed / NAME_S), before = new Map(strength);
    // The rings' names, which every other wins over: under the glass alone,
    // since about the whole globe the rings crowd together.
    const lettered = boundary > 0 && closed > 0 ? letterRings(set, ends, still ? Infinity : passed) : [];
    namesAt = t; strength.clear();
    for (const n of [...set, ...lettered]) {
      const was = before.size ? before.get(n.text) ?? 0 : n.alpha;
      n.alpha = was + Math.max(-step, Math.min(step, n.alpha - was));
      strength.set(n.text, n.alpha);
    }
    // A name whose point has gone behind the world goes as the others do.
    for (const n of last?.names ?? []) {
      const was = before.get(n.text) ?? 0;
      if (strength.has(n.text) || was <= step) continue;
      strength.set(n.text, was - step); set.push({ ...n, alpha: was - step });
    }
    last = { rows, names: set };
    if (lettered.length) {
      type(ctx, 'ring'); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
      for (const { group, text, run, alpha } of lettered) {
        if (alpha === 0) continue;
        ctx.globalAlpha = RING_ALPHA * boundary * alpha; ctx.fillStyle = ringColour(group);
        [...text].forEach((glyph, i) => { const g = run[i], c = Math.cos(g.turn), s = Math.sin(g.turn); ctx.setTransform(c, s, -s, c, g.x, g.y); ctx.fillText(glyph, 0, 0); });
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    }
    // The halos wanted once it moves are made while it holds, one a frame: all
    // at once, as it began to move, they took Safari 50 ms.
    const unmade = still || paged.bend > 0 ? null : set.find(n => !halos.has(n.text));
    if (unmade) halo(unmade.text, unmade.kind, unmade.box.r - unmade.box.l, unmade.box.b - unmade.box.t);
    for (const n of set) {
      if (n.alpha === 0) continue;
      const { l, t: top, r, b, ax, ay } = n.box, w = r - l, h = b - top, y = (top + b) / 2;
      const c = on(n);
      type(c, n.kind);
      const leading = n.kind === 'realm' ? leads(n.at) : (n.kind === 'road' && n.text === lead.road?.name) || (n.always ?? false);
      const colour = leading ? colors['accent-bright'] : n.kind === 'road' || n.kind === 'end' ? colors['signal-text'] : n.kind === 'middle' ? colors.historic : colors.paper;
      if (n.kind === 'realm') { c.globalAlpha = 1; c.fillStyle = leading ? colour : lights[n.at].color; c.beginPath(); c.arc(n.anchors[0], n.anchors[1], 2 * dpr, 0, 2 * Math.PI); c.fill(); }
      c.globalAlpha = (n.kind === 'end' ? boundary : WHEEL_TYPE_ALPHA + (1 - WHEEL_TYPE_ALPHA) * boundary) * n.alpha;
      if (c === rctx) foreInk = true;
      c.strokeStyle = c.fillStyle = colour;
      const ex = Math.max(l, Math.min(ax, l + w)), ey = Math.max(top, Math.min(ay, top + h));
      if (n.kind !== 'end' && Math.hypot(ex - ax, ey - ay) > LEADER_GAPS * NAME_GAP * rem * dpr) {
        c.lineWidth = 0.6 * dpr; c.globalAlpha /= 2;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(ex, ey); c.stroke();
        c.globalAlpha *= 2;
      }
      if (n.kind === 'realm' && n.at === wave?.realm) {
        c.strokeStyle = colors.ground; c.lineWidth = 2 * HALO * dpr; c.lineJoin = 'round';
        c.strokeText(n.text, l, y);
        c.lineJoin = 'miter';
      } else if (paged.bend > 0) {
        const { canvas: soft, pad } = halo(n.text, n.kind, w, h), strength = c.globalAlpha;
        c.globalAlpha = strength * paged.bend; c.drawImage(soft, Math.round(l - pad), Math.round(y - soft.height / 2)); c.globalAlpha = strength;
      }
      c.fillText(n.text, l, y);
    }
    ctx.fontVariantCaps = rctx.fontVariantCaps = 'normal';
    ctx.globalAlpha = 1;
  }
  // A name's soft halo, drawn once a frame size: twenty-odd names stroked anew
  // each frame took Safari from 17 ms a frame to 24.
  function halo(text, kind, w, h) {
    if (halos.has(text)) return halos.get(text);
    const { dpr } = frame, pad = 2 * HALO * dpr, soft = Object.assign(document.createElement('canvas'), { width: Math.ceil(w + 2 * pad), height: Math.ceil(h + 2 * pad) }), c = soft.getContext('2d');
    type(c, kind); c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = c.shadowColor = colors.ground; c.lineWidth = c.shadowBlur = HALO * dpr;
    c.strokeText(text, pad, soft.height / 2);
    const made = { canvas: soft, pad };
    halos.set(text, made);
    return made;
  }
  // What's drawn so far fades out toward the window's edges, by `amount`.
  function fadeEdges(c, amount) {
    c.globalCompositeOperation = 'destination-out'; c.globalAlpha = amount;
    for (const [fill, ...at] of edges) { c.fillStyle = fill; c.fillRect(...at); }
    c.globalCompositeOperation = 'source-over';
  }
  // The lights on a road (projected in the scratch buffers), outward along it
  // by the motion's own clock, each larger the nearer it is.
  function lightRoad({ paces }, k, alpha) {
    const all = paces.at(-1), { dpr } = frame;
    for (let l = 0; l < LIGHTS; l++) {
      const u = (motion.seconds / LIGHT_S + k * LIGHT_APART + l / LIGHTS) % 1, far = u * all;
      // The point of the road that far along it, by halving.
      let lo = 0, hi = paces.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (paces[mid] <= far) lo = mid; else hi = mid; }
      const part = (far - paces[lo]) / (paces[hi] - paces[lo] || 1);
      for (let c = 0; c < 3; c++) eyed[c] = sight[3 * lo + c] + (sight[3 * hi + c] - sight[3 * lo + c]) * part;
      const [x, y, z] = eyed, c = against(x, y, z, paged.ball) === BEFORE ? rctx : ctx, r = (LIGHT_PX[0] + (LIGHT_PX[1] - LIGHT_PX[0]) * nearOf(z)) * dpr, was = c.globalAlpha;
      toPage(x, y, paged, reach, WHEEL_REALMS, spot);
      // One behind the world is under the globe already.
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * Math.min(1, u / LIGHT_FADE, (1 - u) / LIGHT_FADE) * (c === rctx ? dimmed() : 1);
      c.drawImage(roadLight, spot[0] - r, spot[1] - r, 2 * r, 2 * r);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = was;
      if (c === rctx) foreInk = true;
    }
  }
  // The wave sounding, about its realm's point: the samples being heard, left
  // across and right up, scaled by how loud they are. Held still, the ones
  // where the wave is widest. Says whether it inked the canvas over the globe.
  function drawWave({ anchors: [x, y] }, c, still) {
    const { left, right, rate, gain, began, widest } = wave;
    const from = Math.floor((still ? widest : (performance.now() - began) / 1000) * rate), to = Math.min(left.length, from + WAVE_SAMPLES);
    if (Number.isNaN(x) || from < 0) return false;
    let loud = 0;
    for (let i = from; i < to; i++) loud = Math.max(loud, Math.abs(left[i]), Math.abs(right[i]));
    loud *= gain;
    if (loud < WAVE_SILENT) return false;
    const z = WAVE_REM * frame.rem * frame.dpr * gain / Math.max(loud, WAVE_LOUD) * Math.min(1, 0.25 + loud * 3);
    curve.n = curve.count = 0;
    for (let i = from; i < to; i++) addPoint(curve, x + left[i] * z, y - right[i] * z, i === from);
    c.globalAlpha = 1; c.strokeStyle = colors.signal; c.lineWidth = WAVE_LINE * frame.dpr;
    fillOutline(c, curve);
    return c === rctx;
  }
  // The realms in small capitals where the theme's face has them, the roads
  // and their earth ends in italic, as the Wheel letters its small names, and
  // the rings upright, as it letters its spheres.
  const small = kind => kind === 'road' || kind === 'end';
  function type(c, kind) {
    const t = kind === 'ring' ? types.ring : small(kind) ? types.road : types.realm;
    c.font = t.font; c.fontVariantCaps = t.caps;
  }
  // The faces as the frame sets them, and each name's width in its face:
  // both change only with the frame, so they're worked out once for it.
  let types = null;
  const named = new Map();
  function setTypes() {
    const { rem, dpr, font, smallCaps } = frame;
    types = {
      ring: { font: `${WHEEL_SMALL_REM * rem * dpr}px ${font}`, caps: 'normal' },
      road: { font: `italic ${WHEEL_SMALL_REM * rem * dpr}px ${font}`, caps: 'normal' },
      realm: { font: `${WHEEL_REALM_REM * rem * dpr}px ${font}`, caps: smallCaps ? 'small-caps' : 'normal' },
    };
    named.clear();
  }
  function nameSize(n) {
    let size = named.get(n.text);
    if (!size) {
      type(ctx, n.kind);
      size = { w: ctx.measureText(n.text).width, h: (small(n.kind) ? WHEEL_SMALL_REM : WHEEL_REALM_REM) * frame.rem * frame.dpr * NAME_LINE };
      named.set(n.text, size);
    }
    return size;
  }

  // The rings' names (euphonia.plenum.js, setRings), in what's left by the
  // names already set. Their places are worked out again only when the rings
  // or the window change.
  let ringKey = '', ringsPlaced = [], ringsTurn = '';
  const ringStood = new Map(), ringColour = group => `rgb(${mix(colors[LAYER_COLOUR[group]] ?? colors.paper, colors.paper, 0.55).join(',')})`;
  function letterRings(set, ends, passed) {
    const { dpr, rem, foot } = frame, { view: { cx, cy, k }, ball } = paged, w = canvas.width, h = canvas.height - foot * dpr, key = `${cx}|${cy}|${k}|${ball}|${w}x${h}`;
    if (key !== ringKey) {
      ringKey = key;
      const inner = depthOf(nearest, ball, reach, WHEEL_REALMS), t = i => inner * (layers[i]?.share ?? 1);
      type(ctx, 'ring');
      ringsPlaced = ringPlaces(rings, { w, h, cx, cy }, i => [kx(t(i)), ky(t(i))], text => [...text].map(ch => ctx.measureText(ch).width), WHEEL_SMALL_REM * rem * dpr, dpr);
    }
    const mark = END_MARK * dpr, marks = ends.map(({ anchors: [x, y], fade }) => ({ box: { l: x - mark, t: y - mark, r: x + mark, b: y + mark }, alpha: fade }));
    const facing = `${globe.lon0}|${globe.lat0}`, turned = facing !== ringsTurn;
    ringsTurn = facing;
    return setRings(ringsPlaced, [...set, ...marks, ...taken.map(box => ({ box, alpha: 1 }))], ringStood, passed, turned);
  }
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const moving = () => !lessMotion.matches && !top.classList.contains('motion-paused');
  const settled = () => flat === target;
  function tick() {
    running = requestAnimationFrame(tick);
    const dt = clock.tick();
    if (!settled()) {
      flat = target > flat ? Math.min(target, flat + dt / FLAT_STAGE_S) : Math.max(target, flat - dt / FLAT_STAGE_S);
      flattened();
    }
    // It moves only while the Plenum is whole: it comes home as it flattens,
    // and goes back the same way to where it was.
    if (flat === 0) {
      motion.step(dt, reading()); pace(dt); watch(dt);
      for (const m of track.marks ?? []) m.lost = m.home = null;
    }
    else if (flat >= 1) putAway();
    // A frame the map is still to draw (a turn of the globe, a zoom) is left
    // to it: it sets the globe after this callback, and drawing here as well
    // would draw the Plenum twice, the first time where the globe was.
    if (rendering()) owed = true;
    else draw(clock.elapsed, false);
    if (!go()) stop();
  }
  // Where each mark was when the Plenum was last put away.
  let crossings = null;
  function putAway() { motion.away(); track.fine = motion.live; }
  // How far the marks may go in `dt` seconds.
  function pace(dt) {
    const { k } = paged.view;
    Object.assign(track, { most: MARK_SLIDE * k * dt * motion.surge, step: dt / MARK_S, fine: motion.live });
  }
  // The mesh's every other line, let go where the frames come slowly. Where
  // they come no faster for it, it wasn't the lines (a phone saving its
  // battery shows 30 a second whatever it draws), and they're back for good.
  let slow = 0, thin = false, helpless = false, fine = 1;
  function watch(dt) {
    slow = dt > SLOW_S ? slow + dt : 0;
    if (slow > WATCH_S + (thin ? THIN_S : 0) && !helpless) { helpless = thin; thin = !thin; slow = 0; }
    fine = clamp01(fine + (thin ? -dt : dt) / THIN_S);
  }
  // Seen, as far as it has flattened: the Wheel's drawing comes up over its
  // last stage.
  const visible = () => 1 - clamp01(flat - (FLAT_STAGES - 1));
  const flattened = () => {
    canvas.style.opacity = String(visible());
    for (const c of [fore, ...under]) c.style.opacity = String(visible());
    onFlat(flat);
  };
  // Running while there's something to see move, or a flattening under way
  // (one toward the Plenum starts from nothing seen).
  const go = () => seen && frame && !document.hidden && canvas.clientWidth > 0 && (!settled() || (moving() && visible() > 0));
  const stop = () => { if (running) { cancelAnimationFrame(running); running = 0; } };
  function sync() {
    if (!moving() && !settled()) { flat = target; if (flat >= 1) putAway(); flattened(); }
    // Held still by the reader's settings, or never yet moved, it stands at
    // home; paused, where it is, and a mark sliding then stops with it, to go
    // on a frame's worth each time the globe is turned.
    if (lessMotion.matches || (!moving() && motion.atRest)) motion.rest(true);
    if (!moving() && paged) pace(STILL_S);
    if (go() && !running) { clock.resync(); running = requestAnimationFrame(tick); }
    if (!go()) { stop(); if (visible() > 0) draw(clock.elapsed); }
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  lessMotion.addEventListener('change', sync);
  new MutationObserver(sync).observe(top, { attributes: true, attributeFilter: ['class'] });

  // The name at (x, y), in CSS pixels, or a realm's whose point it is.
  function nameAt(x, y) {
    if (!last || flat > 0) return null;
    const { dpr } = frame, px = x * dpr, py = y * dpr;
    return last.names.find(({ box: b, alpha, kind }) => alpha >= 0.5 && kind !== 'middle' && px >= b.l && px <= b.r && py >= b.t && py <= b.b)
      ?? last.names.find(n => n.kind === 'realm' && Math.hypot(n.anchors[0] - px, n.anchors[1] - py) <= ROAD_CATCH * dpr) ?? null;
  }
  return {
    setFrame: next => { setFrame(next); sync(); },
    setGlobe,
    sync,
    // The character in view, a Revelator's { road, walked } from the seer (or
    // null): its road by the pathway's name, its walked plane by the
    // plane's, whether or not "The" leads it.
    setOwn(seen) {
      const plane = n => n.replace(/^The /, '').toLowerCase();
      own = { road: geo.roads.find(r => r.name === seen?.road) ?? null, walked: seen?.walked ? geo.realms.findIndex(r => plane(r.name) === plane(seen.walked)) : -1 };
      follow();
    },
    // The road the reader lights, by name, or none.
    light(name) {
      const road = geo.roads.find(r => r.name === name) ?? null;
      if (road !== reader) { reader = road; follow(); }
    },
    // The realm sounding, its wave as heard (euphonia.sound.js), or none.
    sound(voice) {
      wave = voice && { ...voice, realm: geo.realms.findIndex(r => r.name === voice.name) };
      if (!running) draw(clock.elapsed);
    },
    // The boxes of the map's own names, in CSS pixels: the Plenum's give way.
    setTaken(boxes) {
      const key = boxes.map(b => [b.l, b.t, b.r, b.b].map(Math.round)).join(';');
      if (key === takenKey) return;
      takenKey = key; mapNames = boxes; scaleTaken();
      if (!running) draw(clock.elapsed);
    },
    nameAt,
    // What stands at (x, y), in CSS pixels: a name, then a realm's point, then
    // the nearest road within ROAD_CATCH. Under the glass a road before the
    // world leaves the map beneath it to the reader.
    at(x, y) {
      if (!last || flat > 0) return null;
      const { dpr } = frame, px = x * dpr, py = y * dpr, reachPx = ROAD_CATCH * dpr, name = nameAt(x, y);
      if (name) return name.kind === 'realm' ? { realm: name.text } : { road: name.road?.name ?? name.text };
      let best = null, least = reachPx;
      for (const road of geo.roads) {
        projectRoad(road.pts, last.rows, road.places);
        for (let i = 0; i + 1 < road.pts.length / 4; i++) {
          if (where[i] === HIDDEN || where[i + 1] === HIDDEN || (globe?.whole < 1 && where[i] === BEFORE)) continue;
          const x0 = scratch[4 * i], y0 = scratch[4 * i + 1], dx = scratch[4 * i + 4] - x0, dy = scratch[4 * i + 5] - y0;
          const s = clamp01(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1)), d = Math.hypot(x0 + s * dx - px, y0 + s * dy - py);
          if (d < least) { least = d; best = road.name; }
        }
      }
      return best && { road: best };
    },
    // Toward the Plenum (0) or the Wheel (FLAT_STAGES).
    show: (plenum, { instant = false } = {}) => {
      // Flattening can close the crossing a mark is at. It comes back by that
      // one: by another, its road can run clean across the globe.
      if (!plenum && flat === 0) crossings = track.marks?.map(m => m.at);
      else if (plenum && flat > 0 && crossings && track.marks) awaitCrossings(track.marks, crossings);
      target = plenum ? 0 : FLAT_STAGES;
      if (instant) { flat = target; putAway(); flattened(); }
      sync();
    },
    get flat() { return flat; },
    // What the page says of it, for those who can't see it.
    describe: () => ({ layers: found.boundary, realms: geo.realms.map(r => r.name), roads: geo.roads.map(r => ({ name: r.name, earthEnd: r.earthEnd, inner: r.inner, course: r.names })) }),
  };
}
