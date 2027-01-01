// The inner planes drawn about the world (euphonia.armillary.js has where each
// stands), on the Plenum's two canvases (euphonia.plenum.ambient.js).
import { LEANING, FLAT, PLANE_COLOUR, DARK, TURN, clamp01, nameAngle, pose, onRing, planeAt, behind, arcs } from './euphonia.armillary.js';
import { sprite, rgb } from './euphonia.ambient.js';
import { newRuns, addPoint, traceOutline } from './euphonia.outline.js';
import { BEFORE } from './euphonia.plenum.js';

// The flat rings' strength and width (CSS px); the leaning ones', at the world's
// own depth and as much again at one radius nearer; and how a ring's colour goes
// from plane to plane: each by the square of the cosine from it, and a little of
// it everywhere.
const FLAT_ALPHA = 0.3, FLAT_PX = 1, RING_ALPHA = 0.62, RING_NEAR = 0.38, RING_PX = 1.8, WASH = 0.02;
// A plane's glow, its radius in CSS px at the world's depth and how much more a
// ring's radius nearer. A light is white within and its own colour from CORE out;
// the dark one is wider, a disc to DISC of it and the rim's colour from RIM, and
// its side of the ring is the rim's, dimmed.
const GLOW_PX = 21.6, GLOW_NEAR = 16.8, DARK_WIDE = 1.7, CORE = 0.18, DISC = 0.42, RIM = 0.5, RIM_ALPHA = 0.85, LIGHT = 0.95, DIM = 0.64;
// The steps round a ring, and its colour's.
const STEPS = 120, STOPS = 48;
// A colour as [r, g, b] and a strength, in a gradient.
const shade = ([r, g, b], a) => `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;

export function createArmillary(colors) {
  const runs = newRuns(), spot = [0, 0, 0];
  let lights = null, tints = null;
  // What is made once for a theme and a density: each plane's glow, and each
  // ring's colour, as far round from its first plane as each stop stands.
  function fit(dpr) {
    const widest = (GLOW_PX + GLOW_NEAR) * dpr;
    const light = name => {
      const own = rgb(colors[PLANE_COLOUR[name]]), rim = rgb(colors['plane-rim']), dark = rgb(colors['plane-dark']);
      return name === DARK ? sprite(widest * DARK_WIDE, rim, [[0, dark, 1], [DISC, dark, 1], [RIM, rim, RIM_ALPHA], [1, rim, 0]])
        : sprite(widest, own, [[0, rgb(colors['plane-core']), LIGHT], [CORE, own, LIGHT], [1, own, 0]]);
    };
    lights = new Map(LEANING.flatMap(r => r.planes).map(({ name }) => [name, light(name)]));
    const own = ({ name }) => (name === DARK ? rgb(colors['plane-rim']).map(v => v * DIM) : rgb(colors[PLANE_COLOUR[name]]));
    tints = LEANING.map(({ planes }) => {
      const each = planes.map(own);
      return a => {
        const share = planes.map(({ at }) => Math.max(0, Math.cos(a - at)) ** 2 + WASH), all = share.reduce((s, v) => s + v);
        return [0, 1, 2].map(c => each.reduce((s, colour, i) => s + colour[c] * share[i], 0) / all);
      };
    });
  }
  // The colour round a ring from angle a to b, no more than half of it,
  // strongest where nearest; `dim` is what's left of its strength a radius
  // before the world. Along so short an arc the way round it and the way across
  // its chord go together, so a straight gradient holds it exactly; one that
  // went round (createConicGradient) took Firefox from 3 ms a frame to 11.
  function colourOf(c, tint, p, dim, a, b) {
    const fill = c.createLinearGradient(Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)), half = (b - a) / 2, stops = Math.ceil((b - a) / TURN * STOPS);
    for (let i = 0; i <= stops; i++) {
      const off = half * (2 * i / stops - 1), from = a + half + off, z = Math.sin(from) * p.sl;
      fill.addColorStop(clamp01((1 + Math.sin(off) / Math.sin(half)) / 2), shade(tint(from + p.way - p.turned), (RING_ALPHA + RING_NEAR * z) * (1 + (dim - 1) * Math.max(0, z))));
    }
    return fill;
  }
  return {
    // Made again for a new theme or density.
    refit() { lights = null; },
    // Draws them about (cx, cy), the world's disc `disc` in radius, at `alpha`:
    // what lies behind or beside the world on `back`, what lies before it on
    // `fore`. `axes(layer)` is a flat ring's half-widths. Returns their names,
    // as setNames takes them: a plane's over every other, a flat ring's under.
    draw(back, fore, { cx, cy, disc, axes, dpr, seconds, open, still, alpha, dim, reach }) {
      if (!lights) fit(dpr);
      const names = [];
      back.globalAlpha = alpha * FLAT_ALPHA; back.strokeStyle = colors['plane-quiet']; back.lineWidth = FLAT_PX * dpr;
      for (const flat of FLAT) {
        const { name, layer } = flat, [rx, ry] = axes(layer), a = nameAngle(flat, seconds);
        back.beginPath(); back.ellipse(cx, cy, rx, ry, 0, 0, TURN); back.stroke();
        names.push({ text: name, kind: 'ring', where: BEFORE, near: -2 * reach, mark: 0, colour: 'plane-quiet', anchors: Float64Array.of(cx + rx * Math.cos(a), cy - ry * Math.sin(a)) });
      }
      const poses = LEANING.map(ring => pose(ring, seconds, open, still));
      LEANING.forEach((ring, i) => {
        const p = poses[i], r = ring.radius * disc, { near, far } = arcs(p, ring.radius);
        // Parted under the planes' lights, where no join shows.
        const at = ring.planes.map(plane => (((plane.at + p.turned - p.way) % TURN) + TURN) % TURN).sort((x, y) => x - y);
        for (const [c, parts] of [[back, far], [fore, near]]) for (const [start, end] of parts) {
          const joins = [start, ...at.filter(x => x > start && x < end), end];
          for (let k = 0; k + 1 < joins.length; k++) {
            const from = joins[k], to = joins[k + 1], steps = Math.ceil((to - from) / TURN * STEPS);
            if (steps === 0) continue;
            runs.n = runs.count = 0;
            for (let s = 0; s <= steps; s++) { const [x, y, z] = onRing(p, from + (to - from) * s / steps, spot); addPoint(runs, cx + r * x, cy - r * y, s === 0, Math.max(0, z)); }
            traceOutline(c, runs, RING_PX * dpr / 2, z => 1 + z);
            // Coloured by the ring's own plane, as it lies leaned.
            c.setTransform(r * p.cw, -r * p.sw, -r * p.sw * p.cl, -r * p.cw * p.cl, cx, cy);
            c.globalAlpha = alpha; c.fillStyle = colourOf(c, tints[i], p, dim, from, to);
            c.fill();
            c.setTransform(1, 0, 0, 1, 0, 0);
          }
        }
      });
      LEANING.forEach((ring, i) => {
        for (const plane of ring.planes) {
          const [x, y, z] = planeAt(poses[i], plane, spot), c = z > 0 ? fore : back, dark = plane.name === DARK;
          const px = cx + ring.radius * disc * x, py = cy - ring.radius * disc * y, glow = (GLOW_PX + GLOW_NEAR * z) * (dark ? DARK_WIDE : 1) * dpr;
          // One going behind the world is under the globe already.
          c.globalAlpha = alpha * (1 + (dim - 1) * Math.max(0, z));
          c.drawImage(lights.get(plane.name), px - glow, py - glow, 2 * glow, 2 * glow);
          if (!behind(spot, ring.radius)) names.push({ text: plane.name, kind: 'plane', where: BEFORE, near: (2 + z) * reach, mark: glow * (dark ? DISC : CORE), colour: PLANE_COLOUR[plane.name], anchors: Float64Array.of(px, py) });
        }
      });
      back.globalAlpha = 1;
      return names;
    },
  };
}
