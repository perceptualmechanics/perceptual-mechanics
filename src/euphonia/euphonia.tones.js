// Every realm's sound: a chime on the Wheel, and in the Plenum the longer wave
// the chime is the shadow of. The wave is a point running round the Plenum's
// own surface, z1^N + z2^N = 1 (euphonia.plenum.js); the chime is that wave's
// Fourier transform, struck once and left to ring, so a change to the wave
// changes both. Chat's, as Scott heard it (27 December): the arithmetic is the
// sketch's, sample for sample, so don't retune it.
//
// Pure, so a worker can run it (euphonia.tones.worker.js) and the tests can
// hold it to the map.

// A realm: its name, its bearing in degrees (0 Chaos, 90 Good, 180 Law), its
// chime's strikes as [seconds, ratio, loudness], and its line. `law` marks
// the ordered side, its bearing given as the churning side's mirror.
const scale = (ratios, loud) => ratios.map((r, i) => [i * 0.13, r, loud(i)]);
const VOICES = [
  ['Elysium', 90, [[0, 1, 1], [0.02, 1.5, 0.5]], 'Two notes, and nothing left to want.'],
  ['Eden', 67.5, [[0, 1, 1]], 'One note. It was here first.'],
  ['Svarga', 45, [[0, 1, 0.8], [0.09, 1.25, 0.6], [0.18, 1.5, 0.6], [0.27, 2, 0.7], [0.36, 1.5, 0.5]], 'A festival, going past.'],
  ['Valhalla', 22.5, [[0, 0.5, 1], [0, 1, 0.7], [0.34, 0.5, 0.8]], 'Two blows on something large.'],
  ['Chaos', 0, [[0, 1, 0.7], [0.05, 1.335, 0.7], [0.17, 0.749, 0.7], [0.21, 1.68, 0.6]], 'Four elements, and none of them waiting for its turn.'],
  ['Pandemonium', -22.5, [[0, 1, 0.8], [0.03, 1.0595, 0.7]], 'Two notes a semitone apart. They have been arguing for a year.'],
  ['The Abyss', -45, [[0, 2, 0.6], [0.16, 1.782, 0.6], [0.32, 1.587, 0.6], [0.48, 1.414, 0.6], [0.64, 1.26, 0.6], [0.8, 1.122, 0.6], [0.96, 1, 0.9]], 'Seven gates, going down.'],
  ['Tartarus', -67.5, [[0, 1, 1], [0.28, 1, 0.5], [0.56, 1, 0.3]], 'Something pulling on a chain.'],
  ['Asphodel', -90, [[0, 1, 1]], 'One low, plain note. It isn\'t evil. It\'s only quiet.'],
  ['Gehenna', -67.5, [[0, 1, 0.9], [0.5, 1.5, 0.5], [1, 2, 0.35]], 'It gets cleaner as it burns.', 'law'],
  ['The Nine Circles', -45, scale([2, 1.875, 1.667, 1.5, 1.333, 1.25, 1.125, 1.05, 1], i => (i < 8 ? 0.45 : 0.9)), 'Nine steps down to the ice.', 'law'],
  ['Acheron', -22.5, [[0, 1, 0.9], [0.42, 1, 0.4], [0.84, 1, 0.18]], 'A note, and the far bank answering.', 'law'],
  ['The Celestial Bureaucracy', 180, [[0, 1, 0.8], [0.25, 1, 0.8], [0.5, 1, 0.8]], 'Stamped in triplicate.'],
  ['Arcadia', 22.5, [[0, 1, 0.8], [0.22, 1.2, 0.5], [0.44, 1.5, 0.5]], 'Three notes, in no hurry.', 'law'],
  ['The Seven Heavens', 45, scale([1, 1.125, 1.25, 1.333, 1.5, 1.667, 2], () => 0.55), 'Seven spheres, each in its place.', 'law'],
  ['The House of Song', 67.5, [[0, 1, 0.7], [0.02, 1.25, 0.6], [0.04, 1.5, 0.6], [0.06, 2, 0.4]], 'A chord. What did you expect?', 'law'],
];
// N is six, for the six roads, unless a realm has a number of its own; and
// what the Plenum's line says of it.
const ROADS = 6, DEEP = 'The same note, before it was flattened.';
const OWN = {
  'The Nine Circles': [9, 'Nine sides. The wave goes around nine times before it gets home.'],
  'The Seven Heavens': [7, 'Seven sides, one for each sphere.'],
  'The Abyss': [7, 'Seven sides, and a gate at every corner.'],
  Chaos: [4, 'Four elements, trying to be a square.'],
};
// Height picks the note: nine heights, nine notes of one scale. Bearing picks
// how steady it is.
const SCALE = [1, 1.2, 1.5, 1.8, 2, 2.4, 3, 3.6, 4], BASE = 110;
export const REALMS = VOICES.map(([name, bearing, hits, say, law]) => {
  const at = law ? 180 - bearing : bearing, a = at * Math.PI / 180, high = Math.sin(a), churn = Math.cos(a);
  const step = Math.round(Math.asin(Math.max(-1, Math.min(1, high))) / (Math.PI / 8)) + 4, [n, deep] = OWN[name] ?? [ROADS, DEEP];
  return { name, at, hits, say, high, churn, f: BASE * SCALE[step], n, deep };
});

// How long each lasts, in seconds: a chime, and a wave, longer where it is
// held so its sides can be heard.
const CHIME_S = 5.5, WAVE_S = 9, HELD_S = 11;
const held = r => r.n === 9 || r.n === 7;
export const seconds = (r, plenum) => (!plenum ? CHIME_S : held(r) ? HELD_S : WAVE_S);
// Where in its wave a realm's circle is widest: the middle of its swell,
// which ends a little before the sound does.
const SWELL = 1.06;
export const widest = r => seconds(r, true) / (2 * SWELL);

function fit(channels, peak) {
  let most = 0;
  for (const c of channels) for (const x of c) most = Math.max(most, Math.abs(x));
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= peak / (most || 1);
  return channels;
}
// A point runs round a circle of z1 about C, out to `reach`, and the ear
// hears z2. The sheet it is on is kept, so the wave goes on round it.
const C = 0.72;
const reach = r => (held(r) ? 0.40 : 0.40 + 0.10 * (1 - Math.max(0, -r.churn)) + 0.04 * Math.max(0, r.churn));
function sheet(N) {
  let last = null, turned = 0;
  return (rho, ph) => {
    const x = C + rho * Math.cos(ph), y = rho * Math.sin(ph), m = Math.pow(x * x + y * y, N / 2), a = Math.atan2(y, x) * N;
    const wx = 1 - m * Math.cos(a), wy = -m * Math.sin(a), w = Math.atan2(wy, wx);
    if (last === null) turned = w;
    else { let d = w - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); turned += d; }
    last = w;
    const q = Math.pow(Math.hypot(wx, wy), 1 / N);
    return [q * Math.cos(turned / N), q * Math.sin(turned / N)];
  };
}
// The Fourier transform of one whole period of that wave (N turns): which
// pure tones are in it, and how loud.
function shadow(r) {
  const N = r.n, M = N * 512, at = sheet(N), v = [], out = [];
  for (let i = 0; i < M; i++) v.push(at(reach(r), 2 * Math.PI * N * i / M)[0]);
  for (let k = 1; k <= 25; k++) {
    let a = 0, b = 0;
    for (let i = 0; i < M; i++) { a += v[i] * Math.cos(2 * Math.PI * k * i / M); b += v[i] * Math.sin(2 * Math.PI * k * i / M); }
    const g = Math.hypot(a, b) * 2 / M;
    if (g > 0.002) out.push([k, g]);
  }
  return out;
}
// The chime is that transform with the motion thrown away: the same tones at
// the same loudness, struck once and left to ring. Both return the two ears'
// samples at `sr` a second.
export function chime(r, sr) {
  const n = Math.floor(sr * CHIME_S), L = new Float32Array(n), R = new Float32Array(n);
  const ch = Math.max(0, r.churn), long = 2.1 - 0.7 * r.high, parts = shadow(r);
  for (const [t, ratio, g] of r.hits) {
    const s0 = Math.floor(t * sr);
    for (const [k, a] of parts) {
      const f = r.f * ratio * k;
      if (f > 9000) continue;
      const tau = long * 0.7 / Math.pow(k, 0.62), cents = ch * 2.2;
      for (let i = s0; i < n; i++) {
        const u = (i - s0) / sr, e = g * a * Math.min(1, u / 0.004) * Math.exp(-u / tau) * Math.min(1, (n - i) / (sr * 0.4));
        if (e < 1e-5 && u > 0.1) break;
        const w = 2 * Math.PI * u;
        L[i] += e * Math.sin(w * (f - cents / 2)); R[i] += e * Math.sin(w * (f + cents / 2));
      }
    }
  }
  return fit([L, R], 0.5);
}
// The same note in the Plenum, whole and moving. While the circle is small
// the wave comes home each time round. Once it takes in a branch point it is
// on another sheet when it returns, and needs N turns to come home, so the
// note falls through its own floor.
export function wave(r, sr) {
  const N = r.n, still = held(r), T = seconds(r, true), n = Math.floor(sr * T), L = new Float32Array(n), R = new Float32Array(n);
  const ch = Math.max(0, r.churn), most = reach(r), at = sheet(N), OS = 2;
  const hp = Math.exp(-2 * Math.PI * 28 / sr), lp = still ? 1 : 1 - Math.exp(-2 * Math.PI * (2600 + 1600 * r.high) / sr);
  let ph = 0, hx = 0, hy = 0, ox = 0, oy = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / T, swell = Math.pow(Math.sin(Math.PI * Math.min(1, u * SWELL)), 1.6);
    const rho = 0.04 + (most - 0.04) * (still ? Math.min(1, 1.9 * swell) : swell)
      + (still ? 0 : 1) * ch * 0.05 * Math.sin(2 * Math.PI * 0.61 * t) * Math.sin(Math.PI * u) + (still ? 0.004 : 0.012) * Math.sin(2 * Math.PI * 0.23 * t + r.at);
    const slide = 1 + 0.004 * Math.sin(2 * Math.PI * 0.17 * t + r.at) + ch * 0.012 * Math.sin(2 * Math.PI * 0.37 * t);
    let X = 0, Y = 0;
    for (let o = 0; o < OS; o++) { ph += 2 * Math.PI * r.f * N * slide / sr / OS; const [x, y] = at(rho, ph); X += x / OS; Y += y / OS; }
    if (!i) { ox = X; oy = Y; }
    hx = hp * (hx + X - ox); hy = hp * (hy + Y - oy); ox = X; oy = Y; sx += lp * (hx - sx); sy += lp * (hy - sy);
    const env = Math.min(1, t / 0.5) * Math.min(1, (T - t) / 3) ** 1.5, ghost = 0.32 * Math.exp(-t / 1.6) * Math.min(1, t / 0.01) * Math.sin(2 * Math.PI * r.f * t);
    L[i] = sx * env + ghost; R[i] = sy * env + ghost;
  }
  return fit([L, R], 0.42);
}
