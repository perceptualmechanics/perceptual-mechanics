import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  bindOrbitDrag, bindWheelZoom, bindGuardedResize, prefersReducedMotion,
  mountClippedPreviewCanvas, parseHTML, claimContainer, manageRenderer,
  createFrameClock, trackTimers, sceneTemplate, sceneChromeRoot,
} from '../../utils/sceneKit.js';
import './beamline.css';
import beamlineHtml from './beamline.html?raw';
import { mulberry32, hashSeed } from '../../utils/prng.js';
import { SCENE_ACCENT, channels } from '../accents.js';

const ACCENT = SCENE_ACCENT.beamline; // canonical — rail core, station glow, vessel light, terrain grid
const ACCENT_HALO = 0x8ADAA4;   // lighter tint, same hue — rail halo, dust, shimmer
const ACCENT_DEEP = 0x309A54;   // darker tint, same hue — vessel/station chassis fill
const ACCENT_SHADOW = 0x1E6034; // darkest tint, same hue — the bottom stop of the terrain colour ramp (TERRAIN_COLOR_STOPS), i.e. the valleys

const accentCss = hex => `rgba(${channels(hex)},`;
const ACCENT_CSS = accentCss(ACCENT);
const ACCENT_HALO_CSS = accentCss(ACCENT_HALO);

const GOLD_ACCENT = SCENE_ACCENT.sphere; // Sphere's gold: the vessels' rims
const STATION_CORE_WARM = 0x7ccd78;

const HORIZON_COLOR = 0x1E6034;
const HORIZON_CSS = '#' + HORIZON_COLOR.toString(16).padStart(6, '0');



function organicWave(t, seed = 0) {
  const a = Math.sin(t * 0.9 + seed * 2.1);
  const b = Math.sin(t * 1.37 + seed * 4.7 + 1.3);
  const c = Math.sin(t * 0.53 + seed * 0.8 + 2.6);
  return (a * 0.5 + b * 0.3 + c * 0.2) * 0.5 + 0.5;
}

export const FLOOR_Y = -4;
const MOUNTAINS = [
  { cx: 90, cz: 35, radius: 48, height: 40, seed: 11 },
  { cx: 246, cz: -82, radius: 55, height: 55, seed: 47 },
  { cx: 372, cz: 90, radius: 42, height: 32, seed: 83 },
];
function smoothstep01(t) { return t * t * (3 - 2 * t); }

const FAR_PEAKS = [
  { cx: -649, cz: 356, radius: 180, height: 130, seed: 5 },
  { cx: -352, cz: -698, radius: 150, height: 95, seed: 19 },
  { cx: 90, cz: 954, radius: 220, height: 150, seed: 31 },
  { cx: 763, cz: -740, radius: 190, height: 110, seed: 44 },
  { cx: 1089, cz: 459, radius: 260, height: 175, seed: 58 },
  { cx: 1081, cz: -227, radius: 170, height: 90, seed: 67 },
  { cx: -119, cz: 885, radius: 200, height: 120, seed: 79 },
  { cx: 704, cz: 734, radius: 150, height: 85, seed: 91 },
  { cx: -744, cz: -105, radius: 210, height: 140, seed: 103 },
  { cx: 1168, cz: 68, radius: 230, height: 160, seed: 121 },
];
const VALLEYS = [
  { cx: -758, cz: 59, radius: 220, depth: 22, seed: 137 },
  { cx: 1236, cz: -89, radius: 300, depth: 18, seed: 149 },
];

const CAM_TARGET_POS = { x: 199.944150, y: 25.345350, z: 0.531666 };
const SAFE_RADIUS = 700; // CAM_MAX (620) + 80 margin — STRUCTURAL, tied to the camera's own max distance elsewhere in this file; shrinking it risks wilderness terrain poking up inside the camera's actual safe zone
const SAFE_FADE = 260; // TUNABLE — how many world units the wilderness layer takes to fade from 0 to full strength, moving outward past SAFE_RADIUS. Shorter = wilderness appears more abruptly right at the boundary; longer = a more gradual, harder-to-notice transition.
function corridorFactor(x, z) {
  const dx = x - CAM_TARGET_POS.x, dz = z - CAM_TARGET_POS.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d <= SAFE_RADIUS) return 0;
  return smoothstep01(Math.min(1, (d - SAFE_RADIUS) / SAFE_FADE));
}

const TERRAIN_CENTER = { x: 200, z: 0 };
const PLANE_W = 8000, PLANE_H = 6400;
const PLANE_HALF_X = PLANE_W / 2, PLANE_HALF_Z = PLANE_H / 2;
const PREVIEW_PLANE_SCALE = 0.2;
const EDGE_FALLOFF_START = 0.55; // fraction of half-extent where the taper begins — FAR_PEAKS/VALLEYS all sit well inside this (rNorm ≤ ~0.4), so the hand-placed skyline is untouched; only the noise layer actually reaches this far out
function edgeFalloff(x, z) {
  const nx = (x - TERRAIN_CENTER.x) / PLANE_HALF_X;
  const nz = (z - TERRAIN_CENTER.z) / PLANE_HALF_Z;
  const rNorm = Math.sqrt(nx * nx + nz * nz);
  if (rNorm <= EDGE_FALLOFF_START) return 1;
  if (rNorm >= 1) return 0;
  return 1 - smoothstep01((rNorm - EDGE_FALLOFF_START) / (1 - EDGE_FALLOFF_START));
}

function hash2(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 2246822519) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}
function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = smoothstep01(fx), sz = smoothstep01(fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sz;
}
function fbm(x, z, seed, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2D(x * freq, z * freq, seed + o * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.15;
  }
  return sum / norm; // 0..1
}
function ridged(x, z, seed, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(valueNoise2D(x * freq, z * freq, seed + o * 101) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.15;
  }
  return sum / norm; // 0..1
}
const WILDERNESS_SCALE = 1 / 340; // broad, slow features — which areas are highlands vs lowlands
const RIDGE_SCALE = 1 / 130;      // finer ridged layer on top, for actual ridgelines
function wildernessHeight(x, z) {
  const base = (fbm(x * WILDERNESS_SCALE, z * WILDERNESS_SCALE, 5000) - 0.5) * 2 * 34; // ±34 broad relief
  const ridge = ridged(x * RIDGE_SCALE, z * RIDGE_SCALE, 9000) * 26; // 0..26 ridge detail on top
  return base + ridge;
}

export function terrainHeight(x, z) {
  let h = 0;
  for (const m of MOUNTAINS) {
    const dx = x - m.cx, dz = z - m.cz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= m.radius) continue;
    const t = 1 - d / m.radius;
    const s = smoothstep01(t);
    const angle = Math.atan2(dz, dx);
    const jag = 1 + 0.15 * Math.sin(angle * 7 + m.seed) + 0.08 * Math.sin(angle * 13 + m.seed * 2);
    h += m.height * s * jag;
  }

  let wild = 0;
  for (const p of FAR_PEAKS) {
    const dx = x - p.cx, dz = z - p.cz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= p.radius) continue;
    const t = 1 - d / p.radius;
    const s = smoothstep01(t);
    const angle = Math.atan2(dz, dx);
    const jag = 1 + 0.18 * Math.sin(angle * 5 + p.seed) + 0.10 * Math.sin(angle * 11 + p.seed * 2);
    wild += p.height * s * jag;
  }
  for (const v of VALLEYS) {
    const dx = x - v.cx, dz = z - v.cz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= v.radius) continue;
    const t = 1 - d / v.radius;
    wild -= v.depth * smoothstep01(t);
  }
  const cf = corridorFactor(x, z);
  if (cf > 0) wild += wildernessHeight(x, z) * cf;
  h += wild * edgeFalloff(x, z);

  return FLOOR_Y + h;
}

const TERRAIN_COLOR_RANGE = 70; // TUNABLE — height (in world units above FLOOR_Y) the ramp spans before clamping to ACCENT_HALO. Set from MOUNTAINS' own tallest peak (55) plus headroom, not guessed: the three hand-placed near mountains — the ones actually confirmed flat during live testing — span nearly the full ramp this way. FAR_PEAKS (up to 175) simply clip to the top stop past this, same practical-range clipping real hypsometric maps use; they're deep enough in fog by then that the clip is never visible as a hard line.
const TERRAIN_COLOR_STOPS = [ACCENT_SHADOW, ACCENT_DEEP, ACCENT, ACCENT_HALO].map(hex => ({
  r: ((hex >> 16) & 255) / 255, g: ((hex >> 8) & 255) / 255, b: (hex & 255) / 255,
}));
function hypsometricColor(h) {
  const t = Math.max(0, Math.min(1, (h - FLOOR_Y) / TERRAIN_COLOR_RANGE));
  const seg = t * (TERRAIN_COLOR_STOPS.length - 1); // 0..3 across 4 stops
  const i = Math.min(TERRAIN_COLOR_STOPS.length - 2, Math.floor(seg));
  const localT = seg - i;
  const a = TERRAIN_COLOR_STOPS[i], b = TERRAIN_COLOR_STOPS[i + 1];
  return { r: a.r + (b.r - a.r) * localT, g: a.g + (b.g - a.g) * localT, b: a.b + (b.b - a.b) * localT };
}
const TERRAIN_NOISE_SCALE = 1 / 22; // TUNABLE — spatial frequency of the surface texture noise; smaller denominator = finer/busier mottling
const TERRAIN_NOISE_STRENGTH = 0.22; // TUNABLE — ±22% brightness variation; enough to visibly break up hypsometric banding without reading as static/noisy
const TERRAIN_NOISE_SEED = 13500; // distinct from terrainHeight's own noise seeds (5000, 9000) so this texture doesn't correlate 1:1 with the height field's own broad shape
function terrainVertexColor(wx, wz, h) {
  const base = hypsometricColor(h);
  const n = fbm(wx * TERRAIN_NOISE_SCALE, wz * TERRAIN_NOISE_SCALE, TERRAIN_NOISE_SEED, 3);
  const shade = 1 + (n - 0.5) * 2 * TERRAIN_NOISE_STRENGTH;
  return { r: base.r * shade, g: base.g * shade, b: base.b * shade };
}

function makeGlowTexture(hue = 'rgba(200,225,255,') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const cx = c.getContext('2d');
  const grad = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, hue + '1)');
  grad.addColorStop(0.35, hue + '0.55)');
  grad.addColorStop(1, hue + '0)');
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeGridTexture(repeat = 20) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const cx = c.getContext('2d');
  cx.fillStyle = '#02040a';
  cx.fillRect(0, 0, 512, 512);
  cx.strokeStyle = ACCENT_CSS + '0.85)'; // canonical ACCENT, derived — this line used to read rgba(0,102,255,0.85) with a comment calling it "canonical ACCENT (0x0066ff)", a constant this file deleted in the emerald pass
  cx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const p = (512 / 16) * i;
    cx.beginPath(); cx.moveTo(p, 0); cx.lineTo(p, 512); cx.stroke();
    cx.beginPath(); cx.moveTo(0, p); cx.lineTo(512, p); cx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function makeShimmerTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const cx = c.getContext('2d');
  let seed = 4471;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 3; i++) {
    const x = rand() * 256, y = rand() * 256, r = 26 + rand() * 30;
    const grad = cx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, ACCENT_HALO_CSS + '0.22)');
    grad.addColorStop(1, ACCENT_HALO_CSS + '0)');
    cx.fillStyle = grad;
    cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeRingPulseTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 16;
  const cx = c.getContext('2d');
  cx.fillStyle = '#1c1c1c';
  cx.fillRect(0, 0, 256, 16);
  const grad = cx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(255,255,255,1)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 256, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSkyboxTexture() {
  const w = 2048, h = 1024;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cx = c.getContext('2d');

  const horizonY = h * 0.58;
  const sky = cx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#00030c');
  sky.addColorStop(0.5, '#020d22');
  sky.addColorStop(0.82, '#042140');
  sky.addColorStop(0.95, '#0a6978');
  sky.addColorStop(1, HORIZON_CSS); // = scene.fog's color, see HORIZON_COLOR above
  cx.fillStyle = sky;
  cx.fillRect(0, 0, w, horizonY);

  const glow = cx.createLinearGradient(0, horizonY - 55, 0, horizonY + 8);
  glow.addColorStop(0, ACCENT_CSS + '0)');
  glow.addColorStop(0.72, ACCENT_CSS + '0.4)');
  glow.addColorStop(1, 'rgba(205,245,220,0.65)');
  cx.fillStyle = glow;
  cx.fillRect(0, horizonY - 55, w, 63);

  cx.fillStyle = '#010103';
  cx.fillRect(0, horizonY, w, h - horizonY);

  let seed = 771;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 260; i++) {
    const x = rand() * w, y = rand() * horizonY * 0.75;
    const b = rand();
    cx.fillStyle = `rgba(210,235,255,${(0.15 + b * 0.5).toFixed(2)})`;
    cx.fillRect(x, y, 1.4, 1.4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLiquidLightTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const cx = c.getContext('2d');
  cx.clearRect(0, 0, 8, 256);
  const grad = cx.createLinearGradient(0, 0, 0, 256);
  const stops = [
    [0.00, 0.35], [0.06, 0.95], [0.10, 0.55], [0.18, 0.20], [0.24, 0.85],
    [0.30, 0.30], [0.38, 0.70], [0.46, 0.15], [0.52, 1.00], [0.58, 0.40],
    [0.66, 0.75], [0.72, 0.25], [0.80, 0.90], [0.87, 0.35], [0.93, 0.65],
    [1.00, 0.30],
  ];
  stops.forEach(([pos, a]) => grad.addColorStop(pos, `rgba(255,255,255,${a})`));
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ─── The network ────────────────────────────────────────────────────────────
// The original line, its waypoints untouched, is the trunk. Way-stations (W)
// branch off it at their own heights, and four lines climb to summits on the
// far peaks. Each LINE is one centripetal Catmull-Rom through its nodes, so a
// vessel runs smoothly through a station and only chooses at a junction,
// where lines meet.
const NODES = {
  P_START: { x: -40, y: 6, z: 10 },
  S1: { x: 0, y: 4, z: -15 },
  S2: { x: 42, y: 22, z: -35 },
  S3: { x: 85, y: 46, z: 45 },
  S4: { x: 128, y: 16, z: 65 },
  S5: { x: 168, y: 5, z: 20 },
  S6: { x: 208, y: 30, z: -50 },
  S7: { x: 250, y: 68, z: -95 },
  S8: { x: 292, y: 18, z: -50 },
  S9: { x: 330, y: 6, z: 10 },
  S10: { x: 372, y: 42, z: 92 },
  P_END: { x: 410, y: 14, z: 60 },
  W1: { x: 40, y: 14, z: -140 },
  W2: { x: 150, y: 40, z: -170 },
  W3: { x: 170, y: 10, z: 160 },
  W4: { x: 300, y: 26, z: 175 },
  W5: { x: 470, y: 18, z: -20 },
  W6: { x: -100, y: 22, z: -90 },
};
const SUMMITS = { PEAK_W: FAR_PEAKS[8], PEAK_NW: FAR_PEAKS[1], PEAK_E: FAR_PEAKS[5], PEAK_SE: FAR_PEAKS[7] };
const LINES = [
  ['P_START', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10', 'P_END'],
  ['S2', 'W1', 'W2', 'S6'],
  ['S4', 'W3', 'W4', 'S10'],
  ['S9', 'W5'],
  ['P_END', 'W5', 'PEAK_E'],
  ['W4', 'PEAK_SE'],
  ['S1', 'W6', 'PEAK_W'], // leaves from S1, not P_START, to stay out of the opening view on every screen
  ['W1', 'PEAK_NW'],
];
// Where a vessel stops and a terminus gate stands rather than a station ring.
const TERMINI = new Set(['P_END', ...Object.keys(SUMMITS)]);

const TERMINUS_GATE_RADIUS = 11, TERMINUS_GATE_TUBE = 0.7;
const ARC_DIVISIONS_PER_SPAN = 64; // arc-length table resolution per control span; also puts every control point exactly on a table entry
const LIFT_SAMPLES_PER_SPAN = 48;
const MAX_LIFT_PASSES = 24;

function lowestClearance(curve) {
  const p = new THREE.Vector3();
  const n = Math.ceil(curve.getLength());
  let min = Infinity;
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p);
    min = Math.min(min, p.y - terrainHeight(p.x, p.z));
  }
  return min;
}

const FOOTPRINT_RINGS = 4, FOOTPRINT_SPOKES = 64;
// The highest ground within `radius` of (x, z), sampled on rings out from a
// hair off the centre.
function groundUnder(x, z, radius) {
  let max = -Infinity;
  for (let r = 1; r <= FOOTPRINT_RINGS; r++) {
    const d = radius * r / FOOTPRINT_RINGS;
    for (let a = 0; a < FOOTPRINT_SPOKES; a++) {
      const th = 2 * Math.PI * a / FOOTPRINT_SPOKES;
      max = Math.max(max, terrainHeight(x + d * Math.cos(th), z + d * Math.sin(th)));
    }
  }
  for (let a = 0; a < FOOTPRINT_SPOKES; a++) {
    const th = 2 * Math.PI * a / FOOTPRINT_SPOKES;
    max = Math.max(max, terrainHeight(x + 1e-6 * Math.cos(th), z + 1e-6 * Math.sin(th)));
  }
  return max;
}

function catmullRom(points) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = (points.length - 1) * ARC_DIVISIONS_PER_SPAN;
  return curve;
}

// A branch line through its nodes, with control points added every `span`
// and raised until every sample along the curve clears the ground by
// `clearance`. Nodes never move; only the added points do.
function layLine(keys, pos, clearance, span) {
  const ctrl = [];
  keys.forEach((k, i) => {
    const p = pos[k];
    if (i > 0) {
      const q = pos[keys[i - 1]];
      const n = Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / span);
      for (let j = 1; j < n; j++) {
        const f = j / n;
        const x = q.x + (p.x - q.x) * f, z = q.z + (p.z - q.z) * f;
        ctrl.push({ p: new THREE.Vector3(x, Math.max(q.y + (p.y - q.y) * f, terrainHeight(x, z) + clearance), z), key: null });
      }
    }
    ctrl.push({ p: p.clone(), key: k });
  });
  const tmp = new THREE.Vector3();
  const lift = new Float64Array(ctrl.length);
  for (let pass = 0; pass < MAX_LIFT_PASSES; pass++) {
    const curve = catmullRom(ctrl.map(c => c.p));
    const spans = ctrl.length - 1, samples = spans * LIFT_SAMPLES_PER_SPAN;
    lift.fill(0);
    let stuck = false;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      curve.getPoint(t, tmp);
      const deficit = terrainHeight(tmp.x, tmp.z) + clearance - tmp.y;
      if (deficit <= 0) continue;
      const k = Math.min(spans - 1, Math.floor(t * spans));
      const near = t * spans - k < 0.5 ? [k, k + 1] : [k + 1, k];
      const j = near.find(c => ctrl[c].key === null);
      if (j === undefined) { stuck = true; continue; }
      lift[j] = Math.max(lift[j], deficit);
    }
    if (stuck) throw new Error(`beamline: line ${keys.join('-')} dips below the ground between two nodes`);
    if (lift.every(v => v === 0)) return { curve, ctrlKeys: ctrl.map(c => c.key) };
    ctrl.forEach((c, j) => { c.p.y += lift[j]; });
  }
  throw new Error(`beamline: line ${keys.join('-')} still meets the ground after ${MAX_LIFT_PASSES} passes`);
}

// Built once and shared: the landing tile and the full scene ride the same rails.
let network = null;
function getNetwork() {
  if (network) return network;
  const pos = {};
  for (const [k, p] of Object.entries(NODES)) pos[k] = new THREE.Vector3(p.x, p.y, p.z);

  const trunkKeys = LINES[0];
  const trunk = catmullRom(trunkKeys.map(k => pos[k]));
  // The trunk sets the standard: no branch rides lower over the ground than
  // the trunk's own closest pass, and branches are drawn at its spacing.
  const clearance = lowestClearance(trunk);
  let spacing = 0;
  for (let i = 1; i < trunkKeys.length; i++) {
    const a = pos[trunkKeys[i - 1]], b = pos[trunkKeys[i]];
    spacing += Math.hypot(b.x - a.x, b.z - a.z);
  }
  spacing /= trunkKeys.length - 1;
  for (const [k, peak] of Object.entries(SUMMITS)) {
    // High enough that the gate's lower rim clears the highest ground under
    // it. Not the centre's height: a peak's jag depends on direction all the
    // way in, so its apex is a different height from every side and the
    // exact centre reads lowest of all.
    const reach = TERMINUS_GATE_RADIUS + TERMINUS_GATE_TUBE + clearance;
    pos[k] = new THREE.Vector3(peak.cx, groundUnder(peak.cx, peak.cz, TERMINUS_GATE_RADIUS) + reach, peak.cz);
  }

  const nodes = Object.fromEntries(Object.keys(pos).map(k => [k, { key: k, point: pos[k], edges: [], tangent: null }]));
  const edges = [];
  const lines = LINES.map((keys, li) => {
    const { curve, ctrlKeys } = li === 0 ? { curve: trunk, ctrlKeys: trunkKeys } : layLine(keys, pos, clearance, spacing);
    const lengths = curve.getLengths();
    const length = lengths[lengths.length - 1];
    const line = { curve, length };
    let prev = null;
    ctrlKeys.forEach((key, j) => {
      if (key === null) return;
      const s = lengths[j * ARC_DIVISIONS_PER_SPAN];
      const node = nodes[key];
      node.tangent ??= curve.getTangentAt(s / length).normalize();
      if (prev) {
        const edge = { line, sA: prev.s, sB: s, length: s - prev.s, a: prev.node, b: node };
        edges.push(edge);
        prev.node.edges.push({ edge, atA: true });
        node.edges.push({ edge, atA: false });
      }
      prev = { node, s };
    });
    return line;
  });
  network = { nodes: Object.values(nodes), edges, lines, trunk };
  return network;
}

function buildStation(point, tangent, coreGeo, ringGeo) {
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d18, metalness: 0.75, roughness: 0.22,
    emissive: STATION_CORE_WARM, emissiveIntensity: 1.0,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.copy(point);

  const ringMat = new THREE.MeshStandardMaterial({
    color: ACCENT, emissive: ACCENT, emissiveIntensity: 1.3,
    metalness: 0.3, roughness: 0.3,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.copy(point);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);

  return { core, coreMat, ring, ringMat };
}

function buildTerminus(point, tangent, glowTex, preview) {
  const group = new THREE.Group();
  group.position.copy(point);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);

  const gateGeo = new THREE.TorusGeometry(TERMINUS_GATE_RADIUS, TERMINUS_GATE_TUBE, 10, 48);
  const gateMat = new THREE.MeshStandardMaterial({
    color: ACCENT, emissive: ACCENT, emissiveIntensity: 1.4, metalness: 0.35, roughness: 0.28,
  });
  const gate = new THREE.Mesh(gateGeo, gateMat);
  gate.quaternion.copy(q);

  const gate2Geo = new THREE.TorusGeometry(7.6, 0.42, 8, 40);
  const gate2Mat = new THREE.MeshStandardMaterial({
    color: ACCENT_HALO, emissive: ACCENT_HALO, emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.3,
  });
  const gate2 = new THREE.Mesh(gate2Geo, gate2Mat);
  const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5);
  gate2.quaternion.copy(q).multiply(tiltQ);

  const coreGeo = new THREE.IcosahedronGeometry(2.6, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d18, metalness: 0.7, roughness: 0.2, emissive: ACCENT, emissiveIntensity: 1.2,
  });
  const cores = [[0, 0, 0], [1.7, 1.1, 0.3], [-1.5, -1.2, -0.2]].map(([ox, oy, oz]) => {
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.copy(new THREE.Vector3(ox, oy, oz).applyQuaternion(q));
    return core;
  });

  const glowMat = new THREE.SpriteMaterial({
    map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(9);

  group.add(gate, gate2, ...cores, glow);
  // The landing tile is close in on the trunk; a terminus light there would
  // only cost the tile's shader a light it never shows.
  if (!preview) group.add(new THREE.PointLight(ACCENT, 2.4, 44, 2));

  return {
    group, coreMat, glowMat, point,
    dispose() { gateGeo.dispose(); gateMat.dispose(); gate2Geo.dispose(); gate2Mat.dispose(); coreGeo.dispose(); coreMat.dispose(); glowMat.dispose(); },
  };
}

const LIQUID_PERIOD = 2.4; // world units of rail per repeat of the liquid-light pattern

// All the lines as one tube per layer: three draw calls for the whole
// network. The core's texture runs along the rail (v = arc length), so its
// light flows down the line.
function buildRails(lines, radius, opacity, segmentLength, liquid = false) {
  const tubes = lines.map(({ curve, length }) => {
    const segments = Math.ceil(length / segmentLength);
    const geo = new THREE.TubeGeometry(curve, segments, radius, RAIL_RADIAL_SEGMENTS, false);
    if (liquid) {
      const uv = geo.attributes.uv;
      for (let i = 0; i <= segments; i++) {
        for (let j = 0; j <= RAIL_RADIAL_SEGMENTS; j++) {
          uv.setXY(i * (RAIL_RADIAL_SEGMENTS + 1) + j, j / RAIL_RADIAL_SEGMENTS, (i / segments) * length / LIQUID_PERIOD);
        }
      }
    }
    return geo;
  });
  const geo = mergeGeometries(tubes);
  tubes.forEach(t => t.dispose());
  let map = null;
  if (liquid) {
    map = makeLiquidLightTexture();
  }
  const mat = new THREE.MeshBasicMaterial({
    color: liquid ? ACCENT : ACCENT_HALO, map, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, geo, mat, map };
}
const RAIL_RADIAL_SEGMENTS = 8;
const TRUNK_RINGS = 400; // the trunk was drawn with this many rings; every line keeps its density

function buildVesselParts() {
  const hullGeo = new THREE.ConeGeometry(1.7, 4.6, 6);
  hullGeo.rotateX(Math.PI / 2); // apex now points local +Z (forward), not +Y
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d18, metalness: 0.85, roughness: 0.2,
    emissive: ACCENT_DEEP, emissiveIntensity: 0.8,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: GOLD_ACCENT, transparent: true, opacity: 0.3, side: THREE.BackSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const ringGeo = new THREE.TorusGeometry(1.5, 0.22, 8, 32);
  return { hullGeo, hullMat, rimMat, ringGeo };
}

// A white-hot core rather than the rails' emerald: on a network of emerald
// light a vessel has to read as the thing that moves.
const VESSEL_GLOW_COLOR = 0xebfaff;
const VESSEL_GLOW_HUE = accentCss(VESSEL_GLOW_COLOR);
const VESSEL_GLOW_SIZE = 5;

function buildVessel(parts, ringPulseTex, glowTex) {
  const hull = new THREE.Mesh(parts.hullGeo, parts.hullMat);
  const rim = new THREE.Mesh(parts.hullGeo, parts.rimMat);
  rim.scale.setScalar(1.14);

  const pulseMap = ringPulseTex.clone();
  pulseMap.needsUpdate = true;
  const ringMat = new THREE.MeshStandardMaterial({
    color: ACCENT, emissive: ACCENT, emissiveIntensity: 1.8, emissiveMap: pulseMap,
    metalness: 0.3, roughness: 0.25,
  });
  const ring = new THREE.Mesh(parts.ringGeo, ringMat);
  ring.position.set(0, 0, -1.9); // mounted at the hull's rear, facing back along the direction of travel

  const glowMat = new THREE.SpriteMaterial({
    map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(VESSEL_GLOW_SIZE);
  glow.position.set(0, 0, -2.2);

  const group = new THREE.Group();
  group.add(hull, rim, ring, glow);

  return { group, ringMat, pulseMap, glowMat };
}

// ─── Traffic ────────────────────────────────────────────────────────────────
const VESSEL_COUNT = 7;
const LEVY_MU = 2.0;
const LEVY_FORWARD_BIAS = 0.85; // most steps carry on the way the vessel faces; a minority double back
const STOP_CHANCE = 0.35; // a vessel passing a station ends its step there this often
const DWELL_MIN = 2, DWELL_MAX = 6; // seconds at a station, before the cycle's scaling
const MAX_ROUTE_LEGS = 16; // edges one step may cross; LEVY_L_MAX over the shortest edge is well under this
const STATION_GLOW_RADIUS = 20; // world units from a vessel within which a station counts as lit
const TERMINUS_GLOW_RADIUS = 36;

// The slow cycle: one long breath of the world's activity. A visit lands
// wherever the wall clock puts it, so a second visit isn't the first.
const CYCLE_SECONDS = 12 * 60;

export function createBeamline(container, { preview = false } = {}) {
  const w = container.clientWidth  || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  const FOG_DENSITY = preview ? 0.0035 : 0.0025;
  scene.fog = new THREE.FogExp2(HORIZON_COLOR, FOG_DENSITY);
  scene.background = new THREE.Color(0x00020a);

  const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 2500);

  const net = getNetwork();
  const curve = net.trunk;
  const trunkLength = net.lines[0].length;

  const CAM_TARGET = new THREE.Vector3(CAM_TARGET_POS.x, CAM_TARGET_POS.y, CAM_TARGET_POS.z);
  const CAM_MIN = 28, CAM_MAX = 620;

  const P_START = NODES.P_START;
  const THETA = Math.atan2(P_START.x - CAM_TARGET.x, P_START.z - CAM_TARGET.z);
  const GROUND_PHI_Y = -0.05;
  function fitRouteAtTheta(aspect) {
    const margin = 0.85; // NDC target — 15% padding on every side, so the trunk's own bookends aren't jammed against the frame edge
    const N = 120; // runtime curve-sample count — dense enough to catch the real shape; this samples for framing, not for terrain clearance
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const phi0 = Math.acos(THREE.MathUtils.clamp(GROUND_PHI_Y, -1, 1));
    const sinPhi = Math.sin(phi0), cosPhi = Math.cos(phi0);
    const vp = new THREE.Matrix4(), p = new THREE.Vector3(), v4 = new THREE.Vector4();
    function fitsAt(dist) {
      camera.position.set(
        CAM_TARGET.x + dist * sinPhi * Math.sin(THETA),
        CAM_TARGET.y + dist * cosPhi,
        CAM_TARGET.z + dist * sinPhi * Math.cos(THETA),
      );
      camera.lookAt(CAM_TARGET);
      camera.updateMatrixWorld(true);
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      for (let i = 0; i <= N; i++) {
        curve.getPointAt(i / N, p);
        v4.set(p.x, p.y, p.z, 1).applyMatrix4(vp);
        if (v4.w <= 0) return false;
        const ndcX = v4.x / v4.w, ndcY = v4.y / v4.w;
        if (Math.abs(ndcX) > margin || Math.abs(ndcY) > margin) return false;
      }
      return true;
    }
    let lo = CAM_MIN, hi = 3000;
    for (let iter = 0; iter < 40; iter++) {
      const mid = (lo + hi) / 2;
      if (fitsAt(mid)) hi = mid; else lo = mid;
    }
    return hi;
  }
  let camDist = preview ? 95 : Math.min(fitRouteAtTheta(w / h), CAM_MAX);
  let theta = THETA;
  const PHI_GROUND = Math.acos(THREE.MathUtils.clamp(GROUND_PHI_Y, -1, 1));
  let phi = PHI_GROUND;
  const PHI_EPS = 0.06;
  // Left alone, the camera climbs from the opening's ground-level view to
  // CAM_RISE above it and settles back, once per CAM_RISE_PERIOD, easing
  // toward that path from wherever a drag left it.
  const CAM_RISE = 0.3, CAM_RISE_PERIOD = 150, CAM_RISE_EASE = 0.05;
  const CAMERA_GROUND_CLEARANCE = 8;
  function updateCamera() {
    const sinPhi = Math.sin(phi);
    const x = CAM_TARGET.x + camDist * sinPhi * Math.sin(theta);
    const z = CAM_TARGET.z + camDist * sinPhi * Math.cos(theta);
    let y = CAM_TARGET.y + camDist * Math.cos(phi);
    const minY = terrainHeight(x, z) + CAMERA_GROUND_CLEARANCE;
    if (y < minY) y = minY;
    camera.position.set(x, y, z);
    camera.lookAt(CAM_TARGET);
  }
  updateCamera();

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const managedRenderer = manageRenderer(renderer, { preview });
  renderer.setSize(w, h);
  renderer.setClearColor(0x00020a, 1);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  if (!preview) container.appendChild(renderer.domElement);
  const clippedPreview = preview ? mountClippedPreviewCanvas(container, renderer) : null;

  const containerClaim = !preview ? claimContainer(container) : null;

  const timers = trackTimers();

  const root = new THREE.Group();
  scene.add(root);
  const reduceMotion = prefersReducedMotion();

  const skyTex = makeSkyboxTexture();
  const skyGeo = new THREE.SphereGeometry(1400, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);

  const HEMI_INTENSITY = 0.4;
  const hemi = new THREE.HemisphereLight(0x14468f, 0x020304, HEMI_INTENSITY);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0x6f9de8, 0.42);
  key.position.set(4, 6, 5);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x071230, 0.28));

  const GRID_GLOW = 0.5;
  let terrain = null, terrainGeo = null, terrainMat = null, terrainTex = null;
  {
    const W = preview ? PLANE_W * PREVIEW_PLANE_SCALE : PLANE_W;
    const H = preview ? PLANE_H * PREVIEW_PLANE_SCALE : PLANE_H;
    const SEGX = preview ? 60 : 640, SEGY = preview ? 48 : 512;
    terrainGeo = new THREE.PlaneGeometry(W, H, SEGX, SEGY);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + TERRAIN_CENTER.x;
      const wz = pos.getZ(i) + TERRAIN_CENTER.z;
      const y = terrainHeight(wx, wz);
      pos.setY(i, y);
      const c = terrainVertexColor(wx, wz, y);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    pos.needsUpdate = true;
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    terrainTex = makeGridTexture(); // repeat arg irrelevant — both axes overridden next line for whichever extent above
    terrainTex.repeat.x = preview ? 145 : 727; // plane isn't square — keeps each texture tile (16 cells) ~11 units on both axes (1600/145≈11.0, 8000/727≈11.0)
    terrainTex.repeat.y = preview ? 116 : 582; // 1280/116≈11.0, 6400/582≈11.0
    terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, emissive: 0xffffff, emissiveMap: terrainTex,
      emissiveIntensity: GRID_GLOW, roughness: 0.85, metalness: 0.05, fog: true,
      side: THREE.DoubleSide,
    });
    terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.set(TERRAIN_CENTER.x, 0, TERRAIN_CENTER.z);
    root.add(terrain);
  }

  const railSegment = trunkLength / TRUNK_RINGS;
  const railCore = buildRails(net.lines, 0.5, 0.95, railSegment, true);
  const railMid = buildRails(net.lines, 1.6, 0.35, railSegment);
  const railOuter = buildRails(net.lines, 3.2, 0.12, railSegment);
  root.add(railOuter.mesh, railMid.mesh, railCore.mesh);

  const glowTex = makeGlowTexture(ACCENT_HALO_CSS); // one texture for every halo-tinted sprite and point cloud
  const stationCoreGeo = new THREE.IcosahedronGeometry(3.2, 0);
  const stationRingGeo = new THREE.TorusGeometry(6.4, 0.24, 8, 40);
  const stations = [];
  const termini = [];
  net.nodes.forEach((node, i) => {
    if (TERMINI.has(node.key)) {
      const t = buildTerminus(node.point, node.tangent, glowTex, preview);
      root.add(t.group);
      termini.push({ ...t, node, seed: 12.3 + i * 1.9 });
      node.terminus = true;
      return;
    }
    const st = buildStation(node.point, node.tangent, stationCoreGeo, stationRingGeo);
    root.add(st.core, st.ring);
    stations.push({
      ...st, point: node.point, idleGlow: 0,
      pulseSeed: i * 1.732 + 0.6, pulseRate: 0.5 + ((i * 37) % 11) * 0.03,
    });
  });

  const ringPulseTex = makeRingPulseTexture();
  const vesselGlowTex = makeGlowTexture(VESSEL_GLOW_HUE);
  const vesselParts = buildVesselParts();
  const FORWARD_AXIS = new THREE.Vector3(0, 0, 1);
  const _tangent = new THREE.Vector3();

  const LEVY_L_MIN = trunkLength * 0.006;
  const LEVY_L_MAX = trunkLength * 0.4;
  const levyRng = mulberry32(hashSeed(`beamline-traffic-${Date.now()}`));
  function sampleLevyStep() {
    const u = Math.max(levyRng(), 1e-9); // clamped away from exactly 0 — u=0 would make the exponentiation below divide by zero / return Infinity
    const L = LEVY_L_MIN * Math.pow(u, -1 / (LEVY_MU - 1));
    return Math.min(L, LEVY_L_MAX); // the safety clamp described above — without it, an extremely small u (rare but possible) could sample a step far larger than the whole network
  }

  const cycleStart = (Date.now() / 1000) % CYCLE_SECONDS;
  const activityAt = t => 0.5 - 0.5 * Math.cos(2 * Math.PI * (cycleStart + t) / CYCLE_SECONDS);

  // A vessel rests at (edge, s, dir): s is its distance from the edge's `a`
  // end, dir +1 facing `b`. A step is a Lévy-length walk through the graph,
  // laid out as legs when it begins and eased along over its duration.
  const vessels = [];
  for (let i = 0; i < VESSEL_COUNT; i++) {
    const parts = buildVessel(vesselParts, ringPulseTex, vesselGlowTex);
    root.add(parts.group);
    const light = new THREE.PointLight(ACCENT, preview ? 1.8 : 2.9, 11, 2);
    scene.add(light);
    const edge = net.edges[Math.floor(levyRng() * net.edges.length)];
    vessels.push({
      ...parts, light, seed: i * 2.37,
      edge, s: levyRng() * edge.length, dir: levyRng() < 0.5 ? 1 : -1,
      legs: Array.from({ length: MAX_ROUTE_LEGS }, () => ({ edge: null, from: 0, dir: 1, length: 0 })),
      legCount: 0, stepLength: 0, stepStart: 0, stepDuration: 1, restUntil: 0,
      endNode: null, cellNear: -1, cellFar: -1,
      position: new THREE.Vector3(),
    });
  }

  function beginStep(v, now) {
    if (levyRng() >= LEVY_FORWARD_BIAS) v.dir = -v.dir;
    let remaining = sampleLevyStep();
    let edge = v.edge, s = v.s, dir = v.dir;
    v.legCount = 0; v.stepLength = 0; v.endNode = null;
    while (v.legCount < MAX_ROUTE_LEGS) {
      const toEnd = dir > 0 ? edge.length - s : s;
      const leg = v.legs[v.legCount++];
      leg.edge = edge; leg.from = s; leg.dir = dir;
      if (remaining <= toEnd) {
        leg.length = remaining;
        v.stepLength += remaining;
        break;
      }
      leg.length = toEnd;
      v.stepLength += toEnd;
      remaining -= toEnd;
      const node = dir > 0 ? edge.b : edge.a;
      const ways = onwardCount(node, edge);
      if (ways === 0 || (!node.terminus && levyRng() < STOP_CHANCE)) { v.endNode = node; break; } // a summit always holds a vessel before it heads back down
      const next = onwardEdge(node, edge, Math.floor(levyRng() * ways));
      edge = next.edge;
      dir = next.atA ? 1 : -1;
      s = next.atA ? 0 : edge.length;
    }
    v.stepStart = now;
    v.stepDuration = Math.min(3.2, 0.35 + v.stepLength / (trunkLength * 0.05));
  }

  function endStep(v, now) {
    const leg = v.legs[v.legCount - 1];
    v.edge = leg.edge;
    v.s = leg.from + leg.dir * leg.length;
    v.dir = leg.dir;
    if (v.endNode) {
      // Quiet stretches of the cycle hold vessels at stations longer, so the
      // rails empty out; busy ones send them on sooner.
      const dwell = (DWELL_MIN + levyRng() * (DWELL_MAX - DWELL_MIN)) * (1 + 2 * (1 - activityAt(now)));
      v.restUntil = now + dwell;
      if (onwardCount(v.endNode, v.edge) === 0) v.dir = -v.dir;
    }
  }
  function onwardCount(node, from) {
    let n = 0;
    for (const e of node.edges) if (e.edge !== from) n++;
    return n;
  }
  function onwardEdge(node, from, k) {
    for (const e of node.edges) if (e.edge !== from && k-- === 0) return e;
    return null;
  }

  // Places the vessel `d` along its current step.
  function placeVessel(v, d) {
    let i = 0;
    while (i < v.legCount - 1 && d > v.legs[i].length) { d -= v.legs[i].length; i++; }
    const leg = v.legs[i];
    const s = leg.from + leg.dir * Math.min(d, leg.length);
    const { line, sA } = leg.edge;
    const u = (sA + s) / line.length;
    line.curve.getPointAt(u, v.position);
    line.curve.getTangentAt(u, _tangent).multiplyScalar(leg.dir).normalize();
    v.group.position.copy(v.position);
    v.group.quaternion.setFromUnitVectors(FORWARD_AXIS, _tangent);
    v.light.position.copy(v.position);
  }
  for (const v of vessels) {
    beginStep(v, 0);
    placeVessel(v, 0);
  }

  let title = null, hint = null;
  if (!preview) {
    const shell = parseHTML(sceneTemplate('beamline', beamlineHtml));
    title = shell.querySelector('.beamline-title');
    sceneChromeRoot().appendChild(title);
    hint = shell.querySelector('.beamline-hint');
    sceneChromeRoot().appendChild(hint);
  }

  let autoRotate = true;
  const orbitDrag = !preview ? bindOrbitDrag(container, {
    onDragStart: () => { autoRotate = false; },
    onDrag: (dx, dy) => {
      theta -= dx;
      phi = Math.max(PHI_EPS, Math.min(Math.PI - PHI_EPS, phi - dy));
      updateCamera();
    },
    onDragEnd: () => { timers.after(2500, () => { autoRotate = true; }); },
  }) : null;
  const wheelZoom = !preview ? bindWheelZoom(container, {
    onZoom: deltaY => {
      camDist = Math.max(CAM_MIN, Math.min(CAM_MAX, camDist + deltaY * 0.02));
      updateCamera();
    },
  }) : null;

  let dust = null, dustGeo = null, dustMat = null;
  if (!preview) {
    const n = 160;
    const positions = new Float32Array(n * 3);
    const dustCenter = CAM_TARGET;
    for (let i = 0; i < n; i++) {
      positions[i * 3]     = dustCenter.x + (Math.random() - 0.5) * 500;
      positions[i * 3 + 1] = dustCenter.y + (Math.random() - 0.5) * 90;
      positions[i * 3 + 2] = dustCenter.z + (Math.random() - 0.5) * 220;
    }
    dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dustMat = new THREE.PointsMaterial({
      size: 0.46, map: glowTex, color: ACCENT_HALO, transparent: true, opacity: 0.4,
      depthWrite: false, sizeAttenuation: true,
    });
    dust = new THREE.Points(dustGeo, dustMat);
    root.add(dust);
  }


  let shimmer = null, shimmerGeo = null, shimmerMat = null, shimmerTex = null;
  if (!preview && terrainGeo) {
    shimmerTex = makeShimmerTexture();
    shimmerTex.repeat.set(46, 35);
    shimmerGeo = terrainGeo.clone();
    shimmerGeo.translate(0, 0.4, 0);
    shimmerMat = new THREE.MeshBasicMaterial({
      map: shimmerTex, transparent: true, opacity: 0.16, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: true, side: THREE.DoubleSide,
    });
    shimmer = new THREE.Mesh(shimmerGeo, shimmerMat);
    shimmer.position.set(TERRAIN_CENTER.x, 0, TERRAIN_CENTER.z);
    root.add(shimmer);
  }

  let gridBugs = null, gridBugsGeo = null, gridBugsMat = null;
  const gridBugState = [];
  if (!preview) {
    const N_BUGS = 14;
    const bugRng = mulberry32(hashSeed('beamline-grid-bugs'));
    const positions = new Float32Array(N_BUGS * 3);
    for (let i = 0; i < N_BUGS; i++) {
      const x = CAM_TARGET.x + (bugRng() - 0.5) * 420;
      const z = CAM_TARGET.z + (bugRng() - 0.5) * 220;
      gridBugState.push({
        x, z, heading: bugRng() * Math.PI * 2,
        speed: 1.4 + bugRng() * 1.8,
        seed: bugRng() * 1000,
        bob: bugRng() * Math.PI * 2,
      });
      positions[i * 3] = x;
      positions[i * 3 + 1] = terrainHeight(x, z) + 0.5;
      positions[i * 3 + 2] = z;
    }
    gridBugsGeo = new THREE.BufferGeometry();
    gridBugsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    gridBugsMat = new THREE.PointsMaterial({
      size: 0.9, map: glowTex, color: ACCENT_HALO, transparent: true, opacity: 0.8,
      depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending,
    });
    gridBugs = new THREE.Points(gridBugsGeo, gridBugsMat);
    root.add(gridBugs);
  }

  const SKY_MOTE_HALF_X = 700, SKY_MOTE_HALF_Z = 500; // wrap bounds — well past the grid bugs' own ~420×220 footprint
  const SKY_MOTE_Y_MIN = 130, SKY_MOTE_Y_MAX = 340;   // comfortably above the terrain's tallest mound (~68) and the grid bugs' near-ground band
  let skyMotes = null, skyMotesGeo = null, skyMotesMat = null, skyMotesTex = null;
  const skyMoteState = [];
  if (!preview) {
    skyMotesTex = makeGlowTexture('rgba(200,220,255,');
    const N_MOTES = 10;
    const moteRng = mulberry32(hashSeed('beamline-sky-motes'));
    const positions = new Float32Array(N_MOTES * 3);
    for (let i = 0; i < N_MOTES; i++) {
      const x = CAM_TARGET.x + (moteRng() - 0.5) * 2 * SKY_MOTE_HALF_X;
      const y = CAM_TARGET.y + SKY_MOTE_Y_MIN + moteRng() * (SKY_MOTE_Y_MAX - SKY_MOTE_Y_MIN);
      const z = CAM_TARGET.z + (moteRng() - 0.5) * 2 * SKY_MOTE_HALF_Z;
      skyMoteState.push({
        x, y, z,
        heading: moteRng() * Math.PI * 2,
        speed: 0.35 + moteRng() * 0.5, // well under gridBugs' own 1.4-3.2 — slow enough to read as distant, not local
        bob: moteRng() * Math.PI * 2,
        bobRate: 0.05 + moteRng() * 0.05,
      });
      positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
    }
    skyMotesGeo = new THREE.BufferGeometry();
    skyMotesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    skyMotesMat = new THREE.PointsMaterial({
      size: 5.5, map: skyMotesTex, color: 0xffffff, transparent: true, opacity: 0.5,
      depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending,
    });
    skyMotes = new THREE.Points(skyMotesGeo, skyMotesMat);
    root.add(skyMotes);
  }

  const GRID_CELL = 2600 / 236; // ≈11.02 — close to one terrain texture tile (8000/727 ≈ 11.0, each tile drawing 16 cells), so the lattice reads at the ground pattern's tile scale; it isn't locked to the tile (and points are scattered by CA_SCATTER), so it doesn't sit on grid intersections. FAR uses 3x this, keeping the same scale relation.
  const CA_EDGE_START = 0.8; // fraction of a tier's own half-extent where its perimeter falloff begins — matches EDGE_FALLOFF_START's role for the terrain — TUNABLE, same effect as that constant: smaller = falloff band starts closer to center (more of the lattice looks "eroded"), closer to 1 = only the very outer rim fades. FAR ONLY — NEAR is built with perimeter: false, so it has no edge to dissolve.
  const CA_SCATTER = 0.36;
  const CA_SEED_DENSITY = 0.28; // classic "random soup" density for interesting Life activity — TUNABLE, but not freely: Life is known to behave interestingly (a mix of die-off, stabilization, and sustained activity) around densities roughly in the 0.2-0.4 range; push it much lower and almost everything dies in a few generations, push it much higher and the grid tends to collapse into a static, over-crowded mess faster
  function stepGameOfLife(grid, next, cols, rows) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) n += grid[ny * cols + nx];
        }
        const alive = grid[y * cols + x] === 1;
        next[y * cols + x] = alive ? (n === 2 || n === 3 ? 1 : 0) : (n === 3 ? 1 : 0);
      }
    }
  }
  function createGrowthTier({ name, cols, rows, cellSize, stepInterval, ease, tex, colorRgb, perimeter }) {
    const rng = mulberry32(hashSeed(`beamline-growth-ca-${name}`));
    const traceRng = mulberry32(hashSeed(`beamline-trace-${name}`));
    const seedGrid = g => {
      for (let i = 0; i < g.length; i++) g[i] = rng() < CA_SEED_DENSITY ? 1 : 0;
      return g;
    };
    let grid = seedGrid(new Uint8Array(cols * rows));
    let gridNext = new Uint8Array(cols * rows);
    const positions = new Float32Array(cols * rows * 3);
    const colors = new Float32Array(cols * rows * 3);
    const edgeFactor = new Float32Array(cols * rows);
    const eligible = new Uint8Array(cols * rows);
    const brightness = new Float32Array(cols * rows);
    const baseX = CAM_TARGET.x - (cols / 2) * cellSize;
    const baseZ = CAM_TARGET.z - (rows / 2) * cellSize;
    const halfW = (cols / 2) * cellSize, halfH = (rows / 2) * cellSize;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const i = cy * cols + cx;
        const gx = baseX + cx * cellSize, gz = baseZ + cy * cellSize;
        const nx = (gx - CAM_TARGET.x) / halfW, nz = (gz - CAM_TARGET.z) / halfH;
        const rNorm = Math.sqrt(nx * nx + nz * nz);
        const edge = !perimeter ? 1
          : rNorm <= CA_EDGE_START ? 1
          : rNorm >= 1 ? 0
          : 1 - smoothstep01((rNorm - CA_EDGE_START) / (1 - CA_EDGE_START));
        edgeFactor[i] = edge;
        const rElig = rng(), rjx = rng(), rjz = rng();
        eligible[i] = rElig < edge ? 1 : 0;
        const wx = gx + (rjx - 0.5) * cellSize * 2.2 * CA_SCATTER;
        const wz = gz + (rjz - 0.5) * cellSize * 2.2 * CA_SCATTER;
        positions[i * 3] = wx;
        positions[i * 3 + 1] = terrainHeight(wx, wz) + 0.35;
        positions[i * 3 + 2] = wz;
        brightness[i] = grid[i]; // start already at the seed's own state, no fade-in from black on load
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 4.4, map: tex, vertexColors: true, transparent: true,
      depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    const [cr, cg, cb] = colorRgb.map(v => v / 255);
    function writeColors() {
      const colorAttr = geo.attributes.color;
      for (let i = 0; i < grid.length; i++) {
        const b = brightness[i] * edgeFactor[i];
        colorAttr.setXYZ(i, cr * b, cg * b, cb * b);
      }
      colorAttr.needsUpdate = true;
    }
    writeColors(); // paint the seeded state immediately, don't wait for the first step
    // What passes over the ground leaves life behind: the cell under a vessel
    // and TRACE_NEIGHBOURS of its eight neighbours are set alive, and Life
    // takes it from there.
    let traced = false;
    function cellAt(x, z) {
      const cx = Math.round((x - baseX) / cellSize), cy = Math.round((z - baseZ) / cellSize);
      return cx >= 0 && cx < cols && cy >= 0 && cy < rows ? cy * cols + cx : -1;
    }
    function trace(i) {
      const cx = i % cols, cy = (i - cx) / cols;
      grid[i] = 1;
      for (let k = 0; k < TRACE_NEIGHBOURS; k++) {
        const n = 2 * Math.floor(traceRng() * 8);
        const nx = cx + NEIGHBOUR_OFFSETS[n], ny = cy + NEIGHBOUR_OFFSETS[n + 1];
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) grid[ny * cols + nx] = 1;
      }
      traced = true;
    }
    let timer = 0;
    let easeSettled = false;
    const EASE_EPSILON = 1 / 255; // one step of an 8-bit colour channel — below this the upload cannot change a pixel
    function tick(dt, reduceMotion, tempo) {
      timer += dt * tempo;
      let stepped = traced;
      traced = false;
      if (timer >= stepInterval) {
        timer -= stepInterval;
        stepGameOfLife(grid, gridNext, cols, rows);
        const swap = grid; grid = gridNext; gridNext = swap;
        let alive = 0;
        for (let i = 0; i < grid.length; i++) alive += grid[i];
        if (alive === 0) seedGrid(grid);
        stepped = true;
      }
      if (ease) {
        if (stepped) easeSettled = false;
        if (easeSettled) return;
        const rate = reduceMotion ? 1 : Math.min(1, 0.1 * dt * 60);
        let maxGap = 0;
        for (let i = 0; i < grid.length; i++) {
          const target = eligible[i] ? grid[i] : 0;
          const gap = target - brightness[i];
          const mag = gap < 0 ? -gap : gap;
          if (mag > maxGap) maxGap = mag;
          if (mag <= EASE_EPSILON) brightness[i] = target;
          else brightness[i] += gap * rate;
        }
        writeColors();
        if (maxGap <= EASE_EPSILON) easeSettled = true;
      } else if (stepped) {
        for (let i = 0; i < grid.length; i++) brightness[i] = eligible[i] ? grid[i] : 0;
        writeColors();
      }
    }
    return { points, geo, mat, tick, cellAt, trace };
  }
  const TRACE_NEIGHBOURS = 2;
  const NEIGHBOUR_OFFSETS = [-1, -1, 0, -1, 1, -1, -1, 0, 1, 0, -1, 1, 0, 1, 1, 1];
  let caNear = null, caFar = null, caGlowTex = null;
  if (!preview) {
    caGlowTex = makeGlowTexture('rgba(120,220,190,'); // slightly green-shifted from ACCENT — reads as young growth, not more current. Shared by both tiers — one texture, not two.
    caNear = createGrowthTier({
      name: 'near', cols: 64, rows: 34, cellSize: GRID_CELL, stepInterval: 1.7,
      ease: true, tex: caGlowTex, colorRgb: [120, 220, 190], perimeter: false,
    });
    caFar = createGrowthTier({
      name: 'far', cols: 46, rows: 24, cellSize: GRID_CELL * 3, stepInterval: 1.7 * 4,
      ease: false, tex: caGlowTex, colorRgb: [120, 220, 190], perimeter: true,
    });
    root.add(caNear.points, caFar.points);
  }


  let animId = null, tSec = 0;
  const clock = createFrameClock();
  const STATION_GLOW_R2 = STATION_GLOW_RADIUS * STATION_GLOW_RADIUS;
  const TERMINUS_GLOW_R2 = TERMINUS_GLOW_RADIUS * TERMINUS_GLOW_RADIUS;
  // How lit a point is by the nearest vessel: 1 on top of it, 0 at `r2`'s radius.
  function vesselNearness(point, r2) {
    let best = 0;
    for (const v of vessels) {
      const d2 = v.position.distanceToSquared(point);
      if (d2 < r2) best = Math.max(best, 1 - Math.sqrt(d2 / r2));
    }
    return best;
  }

  function animate() {
    animId = requestAnimationFrame(animate);
    const dt = clock.tick();
    const frames = dt * 60; // 1.0 at 60fps, 0.5 at 120fps — the conversion factor for every hand-tuned per-frame rate below
    tSec += dt;

    // The cycle moves light, not anything that travels, so it runs under
    // reduced motion too.
    const activity = activityAt(tSec);
    terrainMat.emissiveIntensity = GRID_GLOW * (0.8 + 0.4 * activity);
    hemi.intensity = HEMI_INTENSITY * (0.8 + 0.4 * activity);

    if (!reduceMotion) {
      if (autoRotate && !(orbitDrag && orbitDrag.isDragging)) {
        theta += (preview ? 0.003 : 0.0009) * frames;
        if (!preview) {
          const phiPath = PHI_GROUND - CAM_RISE * (0.5 - 0.5 * Math.cos(2 * Math.PI * tSec / CAM_RISE_PERIOD));
          phi += (phiPath - phi) * Math.min(1, CAM_RISE_EASE * dt);
        }
        updateCamera();
      }
      if (dust) dust.rotation.y += 0.0006 * frames;
      railCore.map.offset.y -= dt * (preview ? 0.5 : 0.85);

      if (shimmerTex) {
        shimmerTex.offset.x = organicWave(tSec * 0.05, 0.3) * 1.4 - 0.7;
        shimmerTex.offset.y = organicWave(tSec * 0.037, 1.9) * 1.4 - 0.7;
      }
      if (gridBugs) {
        const posAttr = gridBugsGeo.attributes.position;
        gridBugState.forEach((b, i) => {
          b.heading += (organicWave(tSec * 0.15, b.seed) - 0.5) * 0.05 * frames;
          b.x += Math.cos(b.heading) * b.speed * dt;
          b.z += Math.sin(b.heading) * b.speed * dt;
          const dx = b.x - CAM_TARGET.x, dz = b.z - CAM_TARGET.z;
          if (Math.abs(dx) > 210 || Math.abs(dz) > 110) {
            const home = Math.atan2(-dz, -dx);
            b.heading += (home - b.heading) * 0.03 * frames;
          }
          const y = terrainHeight(b.x, b.z) + 0.5 + Math.sin(tSec * 0.4 + b.bob) * 0.15;
          posAttr.setXYZ(i, b.x, y, b.z);
        });
        posAttr.needsUpdate = true;
        gridBugsMat.opacity = 0.55 + organicWave(tSec * 0.6, 3.3) * 0.3;
      }
      if (skyMotes) {
        const posAttr = skyMotesGeo.attributes.position;
        skyMoteState.forEach((m, i) => {
          m.x += Math.cos(m.heading) * m.speed * dt;
          m.z += Math.sin(m.heading) * m.speed * dt;
          const dx = m.x - CAM_TARGET.x, dz = m.z - CAM_TARGET.z;
          if (dx > SKY_MOTE_HALF_X) m.x -= 2 * SKY_MOTE_HALF_X;
          else if (dx < -SKY_MOTE_HALF_X) m.x += 2 * SKY_MOTE_HALF_X;
          if (dz > SKY_MOTE_HALF_Z) m.z -= 2 * SKY_MOTE_HALF_Z;
          else if (dz < -SKY_MOTE_HALF_Z) m.z += 2 * SKY_MOTE_HALF_Z;
          const y = m.y + Math.sin(tSec * m.bobRate + m.bob) * 4;
          posAttr.setXYZ(i, m.x, y, m.z);
        });
        posAttr.needsUpdate = true;
      }
      for (const st of stations) {
        st.idleGlow = organicWave(tSec * (0.3 + st.pulseRate * 0.3), st.pulseSeed + 5) * 0.6;
      }
    }

    for (const v of vessels) {
      const rawT = tSec < v.restUntil ? 0 : (tSec - v.stepStart) / v.stepDuration;
      if (rawT >= 1) {
        placeVessel(v, v.stepLength);
        endStep(v, tSec);
        beginStep(v, Math.max(tSec, v.restUntil));
      } else if (!reduceMotion && rawT > 0) {
        placeVessel(v, v.stepLength * smoothstep01(rawT));
      }
      // Under reduced motion a vessel holds at rest through each step and
      // arrives at its end: the journeys, without the continuous travel.
      if (caNear) {
        const near = caNear.cellAt(v.position.x, v.position.z);
        if (near !== v.cellNear) { v.cellNear = near; if (near >= 0) caNear.trace(near); }
        const far = caFar.cellAt(v.position.x, v.position.z);
        if (far !== v.cellFar) { v.cellFar = far; if (far >= 0) caFar.trace(far); }
      }
      if (!reduceMotion) {
        const engineRate = 0.35 + organicWave(tSec * 0.04, 2.4 + v.seed) * 0.45;
        v.pulseMap.offset.x -= engineRate * dt;
        v.ringMat.emissiveIntensity = 1.4 + organicWave(tSec * 0.6, 7.1 + v.seed) * 1.2;
        v.glowMat.opacity = (0.9 + Math.sin(tSec * 17 + v.seed) * 0.1) * 0.85;
      }
    }

    const tempo = 0.6 + 0.9 * activity; // Life's pace across the cycle: about 0.4x the busiest at the quietest
    caNear?.tick(dt, reduceMotion, tempo);
    caFar?.tick(dt, reduceMotion, tempo);

    for (const st of stations) {
      const near = vesselNearness(st.point, STATION_GLOW_R2);
      st.coreMat.emissiveIntensity = 1.0 + st.idleGlow + near * 1.3;
      st.ringMat.emissiveIntensity = 1.3 + st.idleGlow * 0.5 + near * 1.0;
    }
    for (const t of termini) {
      const near = vesselNearness(t.point, TERMINUS_GLOW_R2);
      const breathe = reduceMotion ? 0.5 : organicWave(tSec * 0.35, t.seed);
      t.coreMat.emissiveIntensity = 1.0 + breathe * 0.7 + near * 0.8;
      t.glowMat.opacity = Math.min(1, 0.55 + breathe * 0.35 + near * 0.3);
    }

    renderer.render(scene, camera);
    clippedPreview?.blit();
  }

  animate();

  const resize = bindGuardedResize(container, (nw, nh) => {
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    managedRenderer.applyPixelRatio();
    renderer.setSize(nw, nh);
  });

  let paused = false;
  function setPaused(next) {
    const want = Boolean(next);
    if (want === paused) return;
    paused = want;
    if (paused) {
      cancelAnimationFrame(animId);
      animId = null;
    } else {
      clock.resync();
      animate();
    }
  }

  return {
    setPaused,
    dispose() {
      cancelAnimationFrame(animId);
      resize.dispose();
      orbitDrag?.dispose();
      wheelZoom?.dispose();
      timers.dispose();
      clippedPreview?.dispose();

      skyGeo.dispose(); skyMat.dispose(); skyTex.dispose();
      for (const rail of [railCore, railMid, railOuter]) { rail.geo.dispose(); rail.mat.dispose(); rail.map?.dispose(); }
      stations.forEach(st => { st.coreMat.dispose(); st.ringMat.dispose(); });
      stationCoreGeo.dispose(); stationRingGeo.dispose();
      termini.forEach(t => t.dispose());
      vessels.forEach(v => { v.ringMat.dispose(); v.pulseMap.dispose(); v.glowMat.dispose(); });
      vesselParts.hullGeo.dispose(); vesselParts.hullMat.dispose(); vesselParts.rimMat.dispose(); vesselParts.ringGeo.dispose();
      ringPulseTex.dispose();
      glowTex.dispose(); vesselGlowTex.dispose();
      terrainGeo?.dispose(); terrainMat?.dispose(); terrainTex?.dispose();
      dustGeo?.dispose(); dustMat?.dispose();
      shimmerGeo?.dispose(); shimmerMat?.dispose(); shimmerTex?.dispose();
      gridBugsGeo?.dispose(); gridBugsMat?.dispose();
      skyMotesGeo?.dispose(); skyMotesMat?.dispose(); skyMotesTex?.dispose();
      caNear?.geo.dispose(); caNear?.mat.dispose();
      caFar?.geo.dispose(); caFar?.mat.dispose();
      caGlowTex?.dispose(); // shared by both tiers, disposed once

      title?.remove();
      hint?.remove();
      managedRenderer.dispose();
      containerClaim?.restore();
    },
  };
}
