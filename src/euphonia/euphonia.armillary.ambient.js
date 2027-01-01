// The inner planes drawn about the world (euphonia.armillary.js has where each
// stands), on the Plenum's two canvases (euphonia.plenum.ambient.js).
import { ORBITS, FLAT, PLANE_COLOUR, DARK, TURN, GLOW_PX, GLOW_NEAR, CORE, clamp01, nameAngle, framesOf, momentOf, placeOf, sideOf, fitOf, trailOf } from './euphonia.armillary.js';
import { sprite, rgb } from './euphonia.ambient.js';
import { newRuns, addPoint, traceOutline } from './euphonia.outline.js';
import { BEFORE, HIDDEN } from './euphonia.plenum.js';

// The flat rings' strength and width (CSS px).
const FLAT_ALPHA = 0.3, FLAT_PX = 1;
// A trail's strength where the next plane is and how much more at its own,
// coming up as the FADE power of the way; that at the world's own depth, and
// how much more as far nearer as its orbit is large. Its width (CSS px) at the
// one end and how much more at the other, and that again nearer.
const TRAIL_LEAST = 0.16, TRAIL_ALPHA = 0.84, FADE = 1.4, DEEP = 0.66, NEAR = 0.34, TRAIL_PX = 0.9, HEAD_PX = 2.3, NEAR_PX = 0.45;
// A light is white within and its own colour from CORE of its glow out; the dark
// one is wider, a disc to DISC of it and the rim's colour from RIM, and its
// trail is the rim's, dimmed.
const DARK_WIDE = 1.7, DISC = 0.42, RIM = 0.5, RIM_ALPHA = 0.85, LIGHT = 0.95, DIM = 0.81;
// The widest any plane's glow is drawn.
const WIDEST_PX = Math.max(...ORBITS.map(({ stretch, swell }) => (GLOW_PX + GLOW_NEAR * (1 + stretch)) * (1 + swell)));
// Every so many of a trail's points its gradient has a stop.
const STOP_EVERY = 3;
const byWidth = w => w;

export function createArmillary(colors) {
  const runs = newRuns(), lefts = [], spot = [0, 0, 0];
  let lights = null, inks = null;
  // What is made once for a theme and a density: each plane's glow and its trail's colour.
  function fit(dpr) {
    const widest = WIDEST_PX * dpr, rim = rgb(colors['plane-rim']), dark = rgb(colors['plane-dark']), planes = ORBITS.flatMap(o => o.planes);
    const light = name => {
      const own = rgb(colors[PLANE_COLOUR[name]]);
      return name === DARK ? sprite(widest * DARK_WIDE, rim, [[0, dark, 1], [DISC, dark, 1], [RIM, rim, RIM_ALPHA], [1, rim, 0]])
        : sprite(widest, own, [[0, rgb(colors['plane-core']), LIGHT], [CORE, own, LIGHT], [1, own, 0]]);
    };
    lights = new Map(planes.map(({ name }) => [name, light(name)]));
    inks = new Map(planes.map(({ name }) => [name, (name === DARK ? rim.map(v => Math.round(v * DIM)) : rgb(colors[PLANE_COLOUR[name]])).join(',')]));
  }
  // The part of a trail laid out in `runs`, `lefts` the strength at each point.
  // It's filled in pieces, none turning a right angle on the page: along one of
  // those every point is farther on than the last toward its end, so a straight
  // gradient holds the trail's strength at each, edge on or not. (One that
  // went round, createConicGradient, took Firefox from 3 ms a frame to 11.) They're added to
  // each other ('lighter'), so where two meet no seam shows.
  const piece = newRuns();
  function fillPart(c, ink, dpr) {
    const { xy, near, n } = runs;
    for (let a = 0; a < n - 1;) {
      const fx = xy[2 * a + 2] - xy[2 * a], fy = xy[2 * a + 3] - xy[2 * a + 1];
      let b = a + 1;
      while (b < n - 1 && fx * (xy[2 * b + 2] - xy[2 * b]) + fy * (xy[2 * b + 3] - xy[2 * b + 1]) > 0) b++;
      const x = xy[2 * a], y = xy[2 * a + 1], dx = xy[2 * b] - x, dy = xy[2 * b + 1] - y, long = dx * dx + dy * dy, fill = c.createLinearGradient(x, y, x + dx, y + dy);
      piece.n = piece.count = 0;
      for (let v = a; v <= b; v++) {
        addPoint(piece, xy[2 * v], xy[2 * v + 1], v === a, near[v]);
        if ((v - a) % STOP_EVERY === 0 || v === b) fill.addColorStop(clamp01(((xy[2 * v] - x) * dx + (xy[2 * v + 1] - y) * dy) / long), `rgba(${ink},${lefts[v].toFixed(3)})`);
      }
      traceOutline(c, piece, dpr / 2, byWidth);
      c.fillStyle = fill; c.fill();
      a = b;
    }
  }
  return {
    // Made again for a new theme or density.
    refit() { lights = null; },
    // Draws them about (cx, cy), the world's disc `disc` in radius and the
    // window's nearest edge `room` from its middle, at `alpha`: what lies behind
    // or beside the world on `back`, what lies before it on `fore`, at `dim` of
    // its strength a radius nearer. `rows` is the orbits' own projection
    // (euphonia.plenum.motion.js) and `axes(layer)` a flat ring's half-widths.
    // Returns their names, as setNames takes them: a plane's over every other,
    // a flat ring's under.
    draw(back, fore, { cx, cy, disc, room, rows, axes, dpr, seconds, open, alpha, dim, reach }) {
      if (!lights) fit(dpr);
      const names = [];
      back.globalAlpha = alpha * FLAT_ALPHA; back.strokeStyle = colors['plane-quiet']; back.lineWidth = FLAT_PX * dpr;
      for (const flat of FLAT) {
        const { name, layer } = flat, [rx, ry] = axes(layer), a = nameAngle(flat, seconds);
        back.beginPath(); back.ellipse(cx, cy, rx, ry, 0, 0, TURN); back.stroke();
        names.push({ text: name, kind: 'ring', where: BEFORE, near: -2 * reach, mark: 0, colour: 'plane-quiet', anchors: Float64Array.of(cx + rx * Math.cos(a), cy - ry * Math.sin(a)) });
      }
      const frames = framesOf(rows, open), moments = ORBITS.map(orbit => momentOf(orbit, seconds)), share = fitOf(disc, room, dpr);
      const dimmed = z => 1 + (dim - 1) * clamp01(z);
      for (const c of [back, fore]) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha; }
      ORBITS.forEach((orbit, i) => {
        for (const plane of orbit.planes) {
          const ink = inks.get(plane.name);
          let c = null;
          const end = () => { if (c) fillPart(c, ink, dpr); };
          trailOf(orbit, frames[i], moments[i], plane, share, side => {
            end();
            c = side === BEFORE ? fore : back; runs.n = runs.count = 0;
          }, (x, y, z, left) => {
            const near = z / share / orbit.size, at = runs.n;
            addPoint(runs, cx + disc * x, cy - disc * y, at === 0, (TRAIL_PX + HEAD_PX * left) * (1 + NEAR_PX * Math.max(0, near)));
            lefts[at] = clamp01((TRAIL_LEAST + TRAIL_ALPHA * left ** FADE) * (DEEP + NEAR * near)) * dimmed(z);
          });
          end();
        }
      });
      for (const c of [back, fore]) c.globalCompositeOperation = 'source-over';
      ORBITS.forEach((orbit, i) => {
        const { far } = moments[i], ebb = (1 + far) / 2;
        for (const plane of orbit.planes) {
          const [x, y, z] = placeOf(orbit, frames[i], moments[i], plane, moments[i].past, spot).map(v => v * share), side = sideOf(x, y, z), dark = plane.name === DARK;
          // One going behind the world is under the globe already.
          const c = side === BEFORE ? fore : back, near = z / share / orbit.size, px = cx + disc * x, py = cy - disc * y, glow = (GLOW_PX + GLOW_NEAR * near) * (1 - orbit.swell * far) * (dark ? DARK_WIDE : 1) * dpr;
          // A light dims as it goes far from the world; the dark one has none to dim.
          c.globalAlpha = alpha * dimmed(z) * (dark ? 1 : 1 - orbit.swell * ebb);
          c.drawImage(lights.get(plane.name), px - glow, py - glow, 2 * glow, 2 * glow);
          if (side !== HIDDEN) names.push({ text: plane.name, kind: 'plane', where: BEFORE, near: (2 + near) * reach, mark: glow * (dark ? DISC : CORE), colour: PLANE_COLOUR[plane.name], anchors: Float64Array.of(px, py) });
        }
      });
      back.globalAlpha = fore.globalAlpha = 1;
      return names;
    },
  };
}
