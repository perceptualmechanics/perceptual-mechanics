// How the Plenum moves (euphonia.plenum.ambient.js draws it): a turn in each
// of its four dimensions, not the one alone. Its spin about the Middle World
// is as it was. To that come a turn in the plane of UP and DEPTH, all the way
// round, so the surface passes through itself; a smaller swing between DEPTH
// and each hidden direction; and a lean that travels round as a top's does,
// deepening and easing as it goes, with a rock across it each way. Their
// periods share no beat, so it never visibly repeats. Scott chose it, and its
// numbers, from Chat's mock-up (31 December).
//
// It opens at rest, in the home view the build keeps clear (homeClashes,
// scripts/euphonia-plenum.mjs), holds there, and eases in, and with it
// perspective in the third dimension and, more gently, the fourth. What's
// nearer is brighter and heavier too, and the fourth dimension is colour:
// `look`, 0 to 1, which a Plenum held still has from the start, every point
// where the home view has it (moved by perspective, Elysium's name was lost
// on a phone).
//
// Pure, so the tests can run it for an hour in a moment.
import { plenumRows, HIDDEN_ACROSS, HIDDEN_UP, UP, DEPTH } from './euphonia.plenum.js';
import { BREATHE_FREQ } from '../utils/sceneKit.js';

const RAD = Math.PI / 180;
// Seconds held at rest, and then to come to full motion.
export const HOLD_S = 2, EASE_S = 4.5;
// While the reader is on a name, or reading in the panel, everything runs at
// SLOW of its pace, coming to it and from it in about PACE_S.
export const SLOW = 0.25, PACE_S = 0.4;
// The turn through the fourth, in radians a second (once round in 71 s), and
// how far the swings with it reach.
const FOLD = 0.088, SWING_ACROSS = 0.41, SWING_UP = 0.33;
// The lean, how fast it travels round (27 s), and how far the two rocks go.
const LEAN = 24 * RAD, LEAN_ROUND = 0.23, ROCK_ACROSS = 0.096, ROCK_UP = 0.078;
// How much nearer draws larger, in the third dimension and the fourth: a point
// the reach nearer stands 1 / (1 - THIRD) as far out.
const THIRD = 0.33, FOURTH = 0.18;

const smooth = t => t * t * (3 - 2 * t), clamp01 = t => Math.max(0, Math.min(1, t));
// The whole turns nearest an angle: home from it the short way.
const wholeTurns = a => 2 * Math.PI * Math.round(a / (2 * Math.PI));
// Turns rows i and j of `m` into each other by `a`.
function turn(m, i, j, a) {
  const c = Math.cos(a), s = Math.sin(a), p = m[i], q = m[j];
  m[i] = p.map((v, k) => c * v - s * q[k]); m[j] = p.map((v, k) => s * v + c * q[k]);
}

// `reach` is the geometry's (reachOf): nearness is measured against it.
export function createMotion(reach) {
  let held = 0, clock = 0, spun = 0, fold = 0, live = 0, look = 0, pace = 1, homes = null;
  return {
    // On by `dt` seconds.
    step(dt, slow = false) {
      held += dt;
      pace += ((slow ? SLOW : 1) - pace) * (1 - Math.exp(-dt / PACE_S));
      live = smooth(clamp01((held - HOLD_S) / EASE_S)); look = Math.max(look, live);
      const on = dt * pace * live;
      clock += on; spun += BREATHE_FREQ * on; fold += FOLD * on;
    },
    // Back to rest, as it opens; `still` if it's to stand there.
    rest(still = false) { held = clock = spun = fold = live = 0; pace = 1; homes = null; look = still ? 1 : 0; },
    // Whether it has never moved from rest.
    get atRest() { return held === 0; },
    get look() { return look; },
    get live() { return live; },
    get seconds() { return clock; },
    // The projection (plenumRows) as it stands, with the globe's own turn
    // `spin` and the eye, flattened into the Wheel by `s` (0 to 1): every
    // turn comes home by the short way as the eye rises to look straight down
    // the Middle World, and perspective goes with it. Which way is short is
    // settled as the flattening begins: the globe may still be turning, and
    // half-way round the other way would be a jump.
    rows(spin, eye, s = 0) {
      const m = [HIDDEN_ACROSS, HIDDEN_UP, UP, DEPTH], k = live * (1 - s), t = clock;
      if (s === 0 || !homes) homes = [wholeTurns(fold), wholeTurns(spun + spin)];
      turn(m, 2, 3, (fold - homes[0]) * (1 - s));
      turn(m, 0, 3, k * SWING_ACROSS * Math.sin(t * 0.113)); turn(m, 1, 3, k * SWING_UP * Math.sin(t * 0.0791 + 1.3));
      turn(m, 0, 1, (spun + spin - homes[1]) * (1 - s));
      const way = t * LEAN_ROUND, lean = k * LEAN * (1 + 0.24 * Math.sin(t * 0.37) + 0.12 * Math.sin(t * 0.611));
      turn(m, 0, 1, -way); turn(m, 0, 2, lean); turn(m, 0, 1, way);
      turn(m, 0, 2, k * ROCK_ACROSS * Math.sin(t * 0.291)); turn(m, 1, 2, k * ROCK_UP * Math.sin(t * 0.433 + 2));
      const near = k / reach;
      return plenumRows(0, eye + (Math.PI / 2 - eye) * s, m, [THIRD * near, FOURTH * near]);
    },
  };
}
