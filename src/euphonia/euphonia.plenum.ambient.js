// The Plenum behind the globe when a Revelator is in view (euphonia.plenum.js
// has its geometry): on a canvas of its own under the globe, as the Wheel's
// ambient life is, and on two between the globe and the mount's front, where
// the boundary's planes are lettered on the world and the earth ends about
// its limb.
//
// - The surface, its realms, the Middle World as the axis rising from the
//   world's poles, and the Revelator's roads, the hidden plane turning once
//   in about 57 seconds with Outside's breath.
// - The world's surface is the boundary: the planes the Wheel leaves off lie
//   on it in bands of light, each as deep as the level it is learned at, and
//   each road leaves the world at its earth end.
// - Flattening into the Wheel is the eye rising to look straight down the
//   Middle World: the realms come to their Wheel bearings because those are
//   their shadows, then file out to the Wheel's ring, and the Wheel's own
//   drawing comes up over them.
//
// It draws only while it can be seen and motion is allowed: under reduced
// motion, or paused with the bar's button, it holds one still frame, turned
// as the Wheel is, and the flattening is a step, not a turn.
import { plenumGeometry, reachOf, layersOf, flattening, dot, toPage, plenumNames, placeNames, nameFrame, faceNames, faceFit, onGreatCircle, turnVector, withGlobe, FACING, LAYER_COLOUR, NAME_GAP } from './euphonia.plenum.js';
import { WHEEL_REALMS, WHEEL_REALM_REM, WHEEL_SMALL_REM, WHEEL_TYPE_ALPHA, WHEEL_ROAD_ALPHA, NAME_LINE } from './euphonia.draw.js';
import { BREATHE_FREQ, BREATH_DEPTH, sprite, mix } from './euphonia.ambient.js';
import { MERIDIAN } from './euphonia.mount.js';
import { createFrameClock } from '../utils/sceneKit.js';

const RAD = Math.PI / 180;
// The flattening runs in three stages, each of FLAT_STAGE_S: the turn into
// the Wheel's projection, the realms filing out to its ring, and the Wheel's
// drawing coming up as the Plenum's goes. `flat` runs 0 to 3 through them.
export const FLAT_STAGES = 3;
const FLAT_STAGE_S = 0.7;
// The boundary's bands: how bright, at the top of the breath, and their
// edges. They stay under the manifold, the shape the Revelator sees, rather
// than ringing the world in front of it.
const BAND_ALPHA = 0.07, BAND_EDGE_ALPHA = 0.25;
// A realm's glow, as the Wheel's are; the mesh's four depth bands, nearer
// brighter, the manifold leading the picture; the face's lettering, and its
// halo against the globe.
const GLOW_REM = 1, MESH_BANDS = 4, MESH_ALPHA = [0.12, 0.32], FACE_ALPHA = 0.8;
// An earth end's mark, its radius in CSS pixels.
const END_MARK = 3;
// A character in view leads: its road in the theme's accent, as wide as the
// Wheel's roads nearly twice over (1.4 CSS px theirs), over a soft glow (a
// wide faint stroke, cheaper than a canvas shadow's blur); every other road
// at a third of its strength; its course's realms and the plane its build
// names lit the more and lettered in the accent.
const OWN_ROAD = 2.4, OWN_ROAD_GLOW = 9, OWN_ROAD_GLOW_ALPHA = 0.22, OTHER_ROADS = 1 / 3, OWN_GLOW = 0.35;
const smooth = t => t * t * (3 - 2 * t), clamp01 = t => Math.max(0, Math.min(1, t));
// How long a turned globe stands still before the map draws it at full
// resolution again (euphonia.map.js), and the Plenum letters its face again.
export const SETTLE_MS = 150;

// `rendering()` says whether the map has a frame of its own waiting, in which
// it will set the globe.
export function createPlenum(canvas, face, rim, { wheel, found, colors, top, onFlat, rendering }) {
  const ctx = canvas.getContext('2d'), fctx = face.getContext('2d'), rctx = rim.getContext('2d');
  const geo = plenumGeometry(wheel, found), reach = reachOf(geo);
  const layers = layersOf(geo, found, reach, WHEEL_REALMS);
  let faceLists = null, faceLat = null;
  const clock = createFrameClock();
  let frame = null, globe = null, running = 0, seen = true, shown = 1, flat = FLAT_STAGES, target = FLAT_STAGES, turn = 0, fit = null;
  const kept = new Map();
  let lights = [], scratch = new Float32Array(4);
  // The character in view: its road, the realms on that road's course, and
  // the realm its first voyage walked (setOwn).
  let own = { road: null, course: new Set(), walked: -1 };
  const ownsRealm = i => own.course.has(geo.realms[i].name) || i === own.walked;
  // The whole mesh projected once a frame, into a buffer made once.
  const meshLength = geo.patches.reduce((s, p) => s + p.length, 0), mesh = new Float32Array(meshLength);

  // The page's frame and where depth is measured from (euphonia.plenum.js,
  // toPage): the mount's edge in the Plenum, coming back to the globe's limb
  // as it flattens into the Wheel. A layer's ring at depth t, and points
  // projected into `scratch` (page x, y, depth from the world, depth in 4-D),
  // grown, never reallocated per frame.
  let paged = null;
  const kx = t => paged.view.k * (paged.origin + (paged.rim.x - paged.origin) * t), ky = t => paged.view.k * (paged.origin + (paged.rim.y - paged.origin) * t);
  function project(pts, rows) {
    const [rx, ry, rz] = rows;
    if (scratch.length < pts.length) scratch = new Float32Array(pts.length);
    for (let i = 0; i < pts.length; i += 4) {
      const a = pts[i], b = pts[i + 1], c = pts[i + 2], d = pts[i + 3];
      toPage(rx[0] * a + rx[1] * b + rx[2] * c + rx[3] * d, ry[0] * a + ry[1] * b + ry[2] * c + ry[3] * d, paged, reach, WHEEL_REALMS, scratch, i);
      scratch[i + 3] = rz[0] * a + rz[1] * b + rz[2] * c + rz[3] * d;
    }
  }
  const path = (pts, from = 0) => { ctx.beginPath(); for (let i = from * 4; i < pts.length; i += 4) ctx[i > from * 4 ? 'lineTo' : 'moveTo'](scratch[i], scratch[i + 1]); };

  // Everything that depends on the window: the frame, the realms' lights.
  function setFrame(next) {
    frame = next;
    const { dpr, rem } = frame, glow = GLOW_REM * rem * dpr;
    lights = geo.realms.map(r => {
      const height = Math.sin(r.at * RAD), color = height < 0 ? mix(colors['wheel-low'], colors.paper, 1 + height) : mix(colors.paper, colors.sun, height);
      return { color: `rgb(${color.join(',')})`, light: sprite(glow, color) };
    });
    kept.clear();
    // The type or the theme may have changed with the frame: fit the face again.
    fit = null; faceKey = '';
    draw(clock.elapsed);
  }
  // The globe as it is drawn: centre and radius in device pixels, the
  // meridian and latitude it faces, and the theme's home meridian and eye,
  // where the Plenum is set on the earth. The Plenum turns and zooms with
  // it; the face's lettering is fitted to each new size of the world.
  let globeMoved = 0, owed = false;
  function setGlobe(v) {
    const moved = !globe || ['cx', 'cy', 'k', 'lon0', 'lat0', 'homeLon', 'homeLat'].some(key => v[key] !== globe[key]);
    if (moved) {
      globe = v; globeMoved = performance.now();
      if (fit?.k !== v.k) fit = null;
      if (faceLat !== v.homeLat) { faceLists = faceNames(found, v.homeLat); faceLat = v.homeLat; fit = null; }
    }
    if (moved || owed) { owed = false; draw(clock.elapsed); }
  }

  function draw(t, still = !moving()) {
    if (!frame) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const turning = clamp01(flat), filing = clamp01(flat - 1), boundary = 1 - turning;
    // About the globe as drawn, as it zooms and moves, on the Wheel's own
    // ellipse: a fixed map of the page, under which the spheres about the
    // world keep their shape however the globe turns. Flattening, it comes
    // back to the Wheel's frame, fixed at home.
    const s = smooth(turning), lerp = (a, b) => a + (b - a) * s, home = frame.view, earth = globe ?? { ...home, lon0: 0, lat0: 0, homeLon: 0, homeLat: 0 };
    paged = { view: { cx: lerp(earth.cx, home.cx), cy: lerp(earth.cy, home.cy), k: lerp(earth.k, home.k) }, rim: frame.rim, origin: lerp(MERIDIAN.outer, 1) };
    const { spin, eye } = withGlobe(earth, earth.homeLon, earth.homeLat), rows = flattening(turn + spin, eye, s), { dpr, rem } = frame;
    const breath = still ? 1 : 1 + BREATH_DEPTH * Math.sin(t * BREATHE_FREQ);
    // The surface, nearer brighter, in depth bands.
    let at = 0;
    for (const p of geo.patches) { project(p, rows); mesh.set(scratch.subarray(0, p.length), at); at += p.length; }
    // Never wider than a device pixel, the rest carried as alpha: the same
    // ink, as a hairline. Firefox strokes thousands of segments wider than a
    // pixel through its general stroker, about 16× slower (95 ms against 6
    // for a mesh this size at 2×).
    const width = 0.6 * dpr, ink = Math.max(1, width);
    ctx.lineWidth = Math.min(1, width); ctx.strokeStyle = colors.rim;
    const n = geo.mesh + 1, patch = n * n * 4, bandOf = (o, q) => Math.max(0, Math.min(MESH_BANDS - 1, Math.floor(((mesh[o + 3] + mesh[q + 3]) / 2 / reach + 1) / 2 * MESH_BANDS)));
    for (let band = 0; band < MESH_BANDS; band++) {
      ctx.globalAlpha = ink * (MESH_ALPHA[0] + (MESH_ALPHA[1] - MESH_ALPHA[0]) * band / (MESH_BANDS - 1)) * (1 - turning / 2);
      ctx.beginPath();
      for (let base = 0; base < meshLength; base += patch) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const o = base + (i * n + j) * 4;
        if (i + 1 < n && bandOf(o, o + n * 4) === band) { ctx.moveTo(mesh[o], mesh[o + 1]); ctx.lineTo(mesh[o + n * 4], mesh[o + n * 4 + 1]); }
        if (j + 1 < n && bandOf(o, o + 4) === band) { ctx.moveTo(mesh[o], mesh[o + 1]); ctx.lineTo(mesh[o + 4], mesh[o + 5]); }
      }
      ctx.stroke();
    }
    // The boundary's bands, each from its own depth out to the next.
    const { cx, cy } = paged.view;
    layers.forEach((L, i) => {
      const out = layers[i + 1]?.t ?? 2 * L.t - layers[i - 1].t, colour = colors[LAYER_COLOUR[L.name]] ?? colors.paper;
      ctx.globalAlpha = boundary * BAND_ALPHA * breath / (1 + BREATH_DEPTH) * (1 - i / layers.length / 2);
      ctx.fillStyle = ctx.strokeStyle = colour;
      ctx.beginPath(); ctx.ellipse(cx, cy, kx(out), ky(out), 0, 0, 2 * Math.PI); ctx.ellipse(cx, cy, kx(L.t), ky(L.t), 0, 0, 2 * Math.PI, true); ctx.fill();
      ctx.globalAlpha = boundary * BAND_EDGE_ALPHA; ctx.lineWidth = 0.8 * dpr;
      ctx.beginPath(); ctx.ellipse(cx, cy, kx(L.t), ky(L.t), 0, 0, 2 * Math.PI); ctx.stroke();
    });
    // The Middle World, the still axis.
    project(geo.axis, rows);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = colors.historic; ctx.lineWidth = 1.6 * dpr;
    path(geo.axis); ctx.stroke();
    // The roads, and where each leaves the world: the first point, coming out
    // along its way in, as deep as the Earth Ends' layer.
    const endsAt = layers.find(L => geo.roads.some(r => L.planes.includes(r.earthEnd)))?.t ?? 0, ends = [];
    ctx.strokeStyle = colors.signal;
    // The character's own road drawn last, over the rest, wider and whole:
    // the roads in turn, then (one past the last) its own.
    for (let i = 0; i <= geo.roads.length; i++) {
      const road = i < geo.roads.length ? geo.roads[i] : own.road, mine = i === geo.roads.length;
      if (!road || (!mine && road === own.road)) continue;
      project(road.pts, rows);
      const dim = own.road && !mine ? OTHER_ROADS : 1;
      if (mine) {
        ctx.strokeStyle = colors['accent-bright'];
        ctx.lineWidth = OWN_ROAD_GLOW * dpr; ctx.globalAlpha = OWN_ROAD_GLOW_ALPHA * boundary;
        path(road.pts); ctx.stroke();
      }
      ctx.lineWidth = (mine ? OWN_ROAD : 1.4) * dpr;
      ctx.globalAlpha = mine ? 1 : dim * (WHEEL_ROAD_ALPHA + (0.85 - WHEEL_ROAD_ALPHA) * boundary);
      path(road.pts); ctx.stroke();
      project(road.inward, rows);
      let e = 0;
      while (e < road.inward.length / 4 - 1 && scratch[e * 4 + 2] < endsAt) e++;
      if (road.spur) { ctx.globalAlpha = (mine ? 1 : 0.85 * dim) * boundary; path(road.inward, e); ctx.stroke(); }
      ctx.strokeStyle = colors.signal;
      ends.push({ text: road.earthEnd, x: scratch[e * 4], y: scratch[e * 4 + 1] });
    }
    ctx.globalAlpha = boundary; ctx.fillStyle = colors['heaven-far']; ctx.strokeStyle = colors['signal-text']; ctx.lineWidth = 1.2 * dpr;
    for (const e of ends) { ctx.beginPath(); ctx.arc(e.x, e.y, END_MARK * dpr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
    // The realms at their points, then filed out to the Wheel's ring; their
    // names first, since they stand by one point, then the Middle World's and
    // the roads', which may stand anywhere along theirs.
    const names = plenumNames(geo, found, rows, paged, reach, WHEEL_REALMS, smooth(filing));
    ctx.globalCompositeOperation = 'lighter';
    geo.realms.forEach((r, i) => {
      const [x, y] = names[i].anchors[0], depth = dot(rows[2], r.p) / reach, { light } = lights[i];
      ctx.globalAlpha = Math.min(1, 0.45 + 0.35 * Math.max(-1, Math.min(1, depth)) * boundary + (ownsRealm(i) ? OWN_GLOW : 0));
      ctx.drawImage(light, x - light.width / 2, y - light.height / 2);
    });
    ctx.globalCompositeOperation = 'source-over';
    const placed = placeNames(names, nameFrame(canvas.width, canvas.height, paged.view, rem, dpr), n => {
      type(ctx, n.kind);
      return { w: ctx.measureText(n.text).width, h: (n.kind === 'road' ? WHEEL_SMALL_REM : WHEEL_REALM_REM) * rem * dpr * NAME_LINE };
    }, kept);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (const n of placed.values()) {
      type(ctx, n.kind);
      const lead = n.kind === 'realm' ? ownsRealm(n.at) : n.kind === 'road' && n.text === own.road?.name;
      const colour = lead ? colors['accent-bright'] : n.kind === 'road' ? colors['signal-text'] : n.kind === 'middle' ? colors.historic : colors.paper;
      if (n.kind === 'realm') { ctx.globalAlpha = 1; ctx.fillStyle = lead ? colour : lights[n.at].color; ctx.beginPath(); ctx.arc(n.anchors[0][0], n.anchors[0][1], 2 * dpr, 0, 2 * Math.PI); ctx.fill(); }
      ctx.globalAlpha = WHEEL_TYPE_ALPHA + (1 - WHEEL_TYPE_ALPHA) * boundary;
      ctx.strokeStyle = ctx.fillStyle = colour;
      if (n.far) {
        const { l, r, t: top, b, ax, ay } = n.box;
        ctx.lineWidth = 0.6 * dpr; ctx.globalAlpha /= 2;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(Math.max(l, Math.min(ax, r)), Math.max(top, Math.min(ay, b))); ctx.stroke();
        ctx.globalAlpha *= 2;
      }
      ctx.fillText(n.text, n.box.l, (n.box.t + n.box.b) / 2);
    }
    ctx.fontVariantCaps = 'normal';
    // Lettered on the whole world only: under the glass the Plenum recedes,
    // and the face would have to be printed again at every step of the zoom.
    if (globe && boundary > 0 && shown === 1) { letterFace(); letterEnds(ends); }
    else bare();
    ctx.globalAlpha = 1;
  }
  // The realms in small capitals where the theme's face has them, the roads
  // in italic, as the Wheel letters them.
  function type(c, kind) {
    const { rem, dpr, font, smallCaps } = frame;
    c.font = `${kind === 'road' ? 'italic ' : ''}${(kind === 'road' ? WHEEL_SMALL_REM : WHEEL_REALM_REM) * rem * dpr}px ${font}`;
    c.fontVariantCaps = kind === 'road' || !smallCaps ? 'normal' : 'small-caps';
  }

  // The boundary's planes on the world. They stand still on the world, so
  // they are printed once on the face's canvas for each size of the world,
  // its place, its type and its colours, and left there: copying a window's
  // worth of them each frame cost Firefox 38% of its main thread at 2×.
  // Glyphs set at an angle are costly to raster; this sets none per frame.
  //
  // The earth ends move with the Plenum, so they are lettered each frame on a
  // canvas of their own over the face, upright as the roads' names are, each
  // just beyond its mark and away from the world, whatever lies under it: a
  // name that stepped round another would jump as the Plenum turns. Both
  // canvases fade with the boundary by their opacity.
  const widths = new Map();
  let faceKey = '', settling = 0, rimDrawn = false;
  // Each canvas cleared only if something is on it.
  function bare() {
    clearFace();
    if (rimDrawn) { rctx.clearRect(0, 0, rim.width, rim.height); rimDrawn = false; }
  }
  function clearFace() { if (faceKey) { fctx.clearRect(0, 0, face.width, face.height); faceKey = ''; } }
  function glyphWidths(text, px, italic = false) {
    const key = `${italic}|${px}|${frame.font}|${frame.smallCaps}|${text}`;
    if (!widths.has(key)) {
      fctx.font = `${italic ? 'italic ' : ''}${px}px ${frame.font}`; fctx.fontVariantCaps = italic || !frame.smallCaps ? 'normal' : 'small-caps';
      widths.set(key, [...text].map(ch => fctx.measureText(ch).width));
    }
    return widths.get(key);
  }
  // Each glyph on the sphere of radius k about (cx, cy), printed by an affine
  // that sets it there as an orthographic view sees it, fainter toward the
  // limb.
  // `on(widths)` sets the glyphs on the unit sphere (euphonia.plenum.js).
  function print(c, { k, cx, cy }, text, on, px, italic, colour) {
    c.font = `${italic ? 'italic ' : ''}${px}px ${frame.font}`; c.fontVariantCaps = italic || !frame.smallCaps ? 'normal' : 'small-caps';
    c.fillStyle = colour; c.strokeStyle = colors.sea; c.lineWidth = 0.25 * px; c.lineJoin = 'round';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    on(glyphWidths(text, px, italic).map(w => w / k)).forEach((g, i) => {
      if (g.p[2] < FACING) return;
      c.globalAlpha = FACE_ALPHA * Math.min(1, g.p[2] / 0.35);
      c.setTransform(g.T[0], -g.T[1], g.N[0], -g.N[1], cx + k * g.p[0], cy - k * g.p[1]);
      c.strokeText(text[i], 0, 0); c.fillText(text[i], 0, 0);
    });
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  function letterFace() {
    const { k, cx, cy } = globe;
    fit ??= { k, ...faceFit(faceLists, k, frame.dpr, glyphWidths) };
    const key = `${face.width}x${face.height}|${k}|${cx}|${cy}|${globe.lon0}|${globe.lat0}|${globe.homeLon}|${frame.font}|${frame.smallCaps}|${colors.paper}|${colors.sea}`;
    if (key === faceKey) return;
    // Printed again only once the globe has stood still for SETTLE_MS, as the
    // map draws it at full resolution then; while it turns, the face is bare.
    const waited = performance.now() - globeMoved;
    if (waited < SETTLE_MS) {
      clearFace();
      // Running, the next frame letters it; held still, this does.
      clearTimeout(settling); settling = setTimeout(() => { if (!running) draw(clock.elapsed); }, SETTLE_MS - waited);
      return;
    }
    fctx.clearRect(0, 0, face.width, face.height);
    for (const n of fit.list) {
      const centre = turnVector(n.c, globe, globe.homeLon), along = turnVector(n.t, globe, globe.homeLon);
      print(fctx, globe, n.text, w => onGreatCircle(centre, along, w), fit.size, false, `rgb(${mix(colors[LAYER_COLOUR[n.group]] ?? colors.paper, colors.paper, 0.55).join(',')})`);
    }
    faceKey = key;
  }
  // Each name's box centred out from the world through its mark, as far as
  // clears the mark by the names' gap: along a unit u, a box w × h reaches
  // (w|ux| + h|uy|) / 2 from its centre.
  function letterEnds(ends) {
    const { dpr, rem } = frame, { cx, cy } = paged.view, clear = (END_MARK + NAME_GAP * rem) * dpr;
    rctx.clearRect(0, 0, rim.width, rim.height);
    rimDrawn = true;
    type(rctx, 'road');
    rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
    rctx.fillStyle = colors['signal-text'];
    const h = WHEEL_SMALL_REM * rem * dpr;
    for (const e of ends) {
      const d = Math.hypot(e.x - cx, e.y - cy) || 1, ux = (e.x - cx) / d, uy = (e.y - cy) / d, w = rctx.measureText(e.text).width;
      const out = clear + (w * Math.abs(ux) + h * Math.abs(uy)) / 2;
      rctx.fillText(e.text, e.x + ux * out, e.y + uy * out);
    }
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
    // The hidden plane turns only while the Plenum is whole (it comes home as
    // it flattens), and from home again once it is the Wheel.
    if (flat === 0) turn += BREATHE_FREQ * dt;
    else if (flat >= 1) turn = 0;
    // A frame the map is still to draw (a turn of the globe, a zoom) is left
    // to it: it sets the globe after this callback, and drawing here as well
    // would draw the Plenum twice, the first time where the globe was.
    if (rendering()) owed = true;
    else draw(clock.elapsed, false);
    if (!go()) stop();
  }
  // Seen, as the glass leaves it and as far as it has flattened: the Wheel's
  // drawing comes up over its last stage.
  const visible = () => shown * (1 - clamp01(flat - (FLAT_STAGES - 1)));
  const flattened = () => {
    canvas.style.opacity = String(visible());
    face.style.opacity = rim.style.opacity = String(visible() * (1 - clamp01(flat)));
    onFlat(flat);
  };
  // Running while there's something to see move, or a flattening under way
  // (one toward the Plenum starts from nothing seen).
  const go = () => seen && shown > 0 && frame && !document.hidden && canvas.clientWidth > 0 && (!settled() || (moving() && visible() > 0));
  const stop = () => { if (running) { cancelAnimationFrame(running); running = 0; } };
  function sync() {
    if (!moving() && !settled()) { flat = target; flattened(); }
    if (!moving()) turn = 0;
    if (go() && !running) { clock.resync(); running = requestAnimationFrame(tick); }
    if (!go()) { stop(); if (visible() > 0) draw(clock.elapsed); }
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  lessMotion.addEventListener('change', sync);
  new MutationObserver(sync).observe(top, { attributes: true, attributeFilter: ['class'] });

  return {
    setFrame: next => { setFrame(next); sync(); },
    setGlobe,
    sync,
    // The character in view, a Revelator's { road, walked } from the seer (or
    // null): its road by the pathway's name, its walked plane by the
    // plane's, whether or not "The" leads it.
    setOwn(seen) {
      const plane = n => n.replace(/^The /, '').toLowerCase();
      const road = geo.roads.find(r => r.name === seen?.road) ?? null;
      own = { road, course: new Set(road?.names ?? []), walked: seen?.walked ? geo.realms.findIndex(r => plane(r.name) === plane(seen.walked)) : -1 };
      if (frame) draw(clock.elapsed);
    },
    // How much of the Plenum shows, 0 to 1, as the glass closes on the earth.
    fade: a => { if (a === shown) return; shown = a; flattened(); sync(); },
    // Toward the Plenum (0) or the Wheel (FLAT_STAGES).
    show: (plenum, { instant = false } = {}) => {
      target = plenum ? 0 : FLAT_STAGES;
      if (instant) { flat = target; turn = 0; flattened(); }
      sync();
    },
    get flat() { return flat; },
    // What the page says of it, for those who can't see it.
    describe: () => ({ layers: found.boundary, realms: geo.realms.map(r => r.name), roads: geo.roads.map(r => ({ name: r.name, earthEnd: r.earthEnd, inner: r.inner, course: r.names })) }),
  };
}
