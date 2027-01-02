// The five pieces the capture renders: which scene, at what size, how long a
// loop, how the camera frames it, and what happens in it. `events` run in the
// page at a time (seconds) into the loop.
export const SIZES = {
  vertical:   { width: 540, height: 960, scale: 2 },  // 1080x1920
  // 3840x2160: the Mac draws a 4K frame in 127 ms against 81 ms at 1920x1080.
  uhd:        { width: 1920, height: 1080, scale: 2 },
};

import { BUTTERFLY } from '../../src/scenes/butterfly/butterfly.text.js';

// Each Short's words on screen, Chat's choice, approved by Scott (2026-12-16),
// casing and all: the butterfly's is its own placard title.

// Runs in the page, installed by the driver as the capture's framing once the
// warmup is done: it takes the scene's subject, the union of the bounding
// spheres of the objects `subject` picks out of the scene graph, and circles
// it at the distance that fits `margin` times its radius across the frame's
// narrower side. It starts where the scene's own camera was looking from,
// moves `azimuth` round from there and sets `elevation` (radians above the
// subject's centre), aims `lift` radii above the centre (below it, raising
// the subject in frame, when negative), and over every `loop` seconds sways `sway` radians
// either way and turns `turns` whole turns: so the camera at the loop's end
// is the camera at its start. Its `subject()` says where the subject's centre
// last fell in the frame, as fractions of the width and height, for a crop
// of the frame to centre on. Stand-alone: the page has none of this file.
export function orbitFraming({ subject, margin, azimuth = 0, elevation = null, sway = 0, turns = 0, lift = 0 }, loop) {
  let base = null;
  const sphereOf = o => {
    if (o.isInstancedMesh) o.computeBoundingSphere(); else o.geometry.computeBoundingSphere();
    const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere;
    const c = s.center.clone().applyMatrix4(o.matrixWorld);
    return { x: c.x, y: c.y, z: c.z, r: s.radius * o.matrixWorld.getMaxScaleOnAxis() };
  };
  const enclose = (a, b) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (d + b.r <= a.r) return a;
    if (d + a.r <= b.r) return b;
    const r = (d + a.r + b.r) / 2, k = (r - a.r) / d;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, r };
  };
  let seen = null;
  const frame = (camera, scene, t) => {
    seen = camera;
    if (!base) {
      scene.updateMatrixWorld(true);
      let s = null;
      scene.traverse(o => { if (o.geometry && subject(o)) s = s ? enclose(s, sphereOf(o)) : sphereOf(o); });
      if (!s) throw new Error('capture framing: the subject matched nothing in the scene');
      const dx = camera.position.x - s.x, dy = camera.position.y - s.y, dz = camera.position.z - s.z;
      base = { ...s, az: Math.atan2(dx, dz), el: Math.atan2(dy, Math.hypot(dx, dz)) };
    }
    const vHalf = camera.fov * Math.PI / 360;
    const half = Math.min(vHalf, Math.atan(Math.tan(vHalf) * camera.aspect));
    const dist = base.r * margin / Math.sin(half);
    const phase = 2 * Math.PI * t / loop;
    const az = base.az + azimuth + sway * Math.sin(phase) + turns * phase;
    const el = elevation ?? base.el;
    camera.position.set(
      base.x + dist * Math.cos(el) * Math.sin(az),
      base.y + dist * Math.sin(el),
      base.z + dist * Math.cos(el) * Math.cos(az));
    camera.lookAt(base.x, base.y + lift * base.r, base.z);
  };
  frame.subject = () => {
    seen.updateMatrixWorld();
    const p = seen.position.clone().set(base.x, base.y, base.z).project(seen);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  };
  return frame;
}

// Presses entry `i` of the scene's own jump list, the keyboard's way to what a
// pointer would touch: in psyshell the lightpen reads a filapixel, in outside
// a petal is touched and chimes.
const press = i => `document.querySelectorAll('.pm-jumplist button')[${i}].click()`;

// An hour to leave on: the level the published hour of Outside plays at.
const AMBIENT_LOUDNESS = { integrated: -26, truePeak: -14 };

// `framing` takes the camera; without one the scene keeps its own. `setup`
// runs in the page once the scene is open. `loudness` stands in for the
// Shorts' level. `fadeOut` is the seconds an hour's picture and sound take to
// leave at its end; the loop itself never fades.
export const PIECES = {
  butterfly: {
    scene: 'butterfly', size: 'vertical', fps: 30, seconds: 20, seam: 1.5, warmup: 60,
    caption: BUTTERFLY.title,
    // The seven trails.
    framing: { subject: o => o.type === 'Line' && o.geometry.attributes.position.count > 1000, margin: 0.8, lift: -0.35, sway: 0.18 },
  },
  beamline: {
    scene: 'beamline', size: 'vertical', fps: 30, seconds: 20, seam: 1.5, warmup: 30,
    caption: 'nobody is steering.',
    // The rails: the three tubes of the trunk and its spurs.
    framing: { subject: o => o.isMesh && o.material.type === 'MeshBasicMaterial' && o.geometry.boundingSphere?.radius > 150 && o.geometry.boundingSphere.radius < 400, margin: 0.4, azimuth: -Math.PI / 2, elevation: 0.1, sway: 0.12 },
  },
  psyshell: {
    scene: 'psyshell', size: 'vertical', fps: 30, seconds: 20, seam: 1.5, warmup: 20,
    // Two lines, so its end clears the buttons YouTube stacks on a Short's right.
    caption: 'every sentence on this site,\ngrown into one glass tree.',
    // The crystal: its stems, nubs and the web inside them.
    framing: { subject: o => o.parent?.type === 'Group', margin: 0.8, sway: 0.25 },
    events: [{ at: 0, run: press(0) }, { at: 10, run: press(5) }],
  },
  outside: {
    scene: 'outside', size: 'vertical', fps: 30, seconds: 24, seam: 2, warmup: 30, sound: true,
    caption: 'sound on.',
    // The petals and the pod.
    framing: { subject: o => o.isMesh && o.material.type === 'MeshStandardMaterial', margin: 0.8, elevation: 0.5, sway: 0.2 },
    // Michael's petal, the one nearest the camera, struck; later Emmanuel's swells.
    events: [{ at: 0, run: press(1) }, { at: 12, run: press(3) }],
    // The petal's chime opens the loop on both sides of the seam: one sound, faded straight.
    seamCurve: 'linear',
  },
  'outside-ambient': {
    scene: 'outside', size: 'uhd', fps: 30, seconds: 600, seam: 8, warmup: 30, sound: true,
    repeat: 6,
    framing: { subject: o => o.isMesh && o.material.type === 'MeshStandardMaterial', margin: 0.68, turns: 1 },
  },
  'harmonics-ambient': {
    scene: 'harmonics', size: 'uhd', fps: 30, seconds: 3600, seam: 0, warmup: 1, sound: true,
    fadeOut: 10, loudness: AMBIENT_LOUDNESS,
  },
  'apollo-sunlight-ambient': {
    scene: 'apollo', size: 'uhd', fps: 30, seconds: 600, seam: 8, warmup: 30, sound: true,
    repeat: 6, fadeOut: 10, loudness: AMBIENT_LOUDNESS,
    setup: `document.querySelector('.apollo-ambient').click()`,
  },
};
