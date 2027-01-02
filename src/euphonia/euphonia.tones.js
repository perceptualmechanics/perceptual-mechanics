// Every realm's sound: a chime on the Wheel, and in the Plenum the longer wave
// the chime is the shadow of. The wave is a point running round the Plenum's
// own surface, z1^N + z2^N = 1 (euphonia.plenum.js); the chime is that wave's
// Fourier transform, struck once and left to ring, so a change to the wave
// changes both. The sounds and every number in them are Chat's choice, the
// arithmetic its sketch's, sample for sample. They can be changed freely, but
// Scott approved how they sound (the chimes 27 December, the waves 28
// December), so a change is one for him to hear.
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
// Where in its wave a realm's circle is widest, for a still picture of it:
// the middle of its swell, which ends a little before the sound does, unless
// its move (MOVES) is widest somewhere else.
const SWELL = 1.06, WIDEST = { Valhalla: 0.1, Tartarus: 1.8, Gehenna: 1.2, Acheron: 1.2, Arcadia: 2.3, 'The Celestial Bureaucracy': 0.4, 'The Abyss': 8.75, 'The Nine Circles': 0.7, 'The Seven Heavens': 3.8 };
export const widest = r => WIDEST[r.name] ?? seconds(r, true) / (2 * SWELL);

function fit(channels, peak) {
  let most = 0;
  for (const c of channels) for (const x of c) most = Math.max(most, Math.abs(x));
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= peak / (most || 1);
  return channels;
}
// The waves as loud as each other, as near as their peaks allow: a realm that
// sounds in short strokes would otherwise seem quieter than one that holds.
const EVEN = 0.14, PEAK = 0.6;
function even(channels) {
  let most = 0, sum = 0, count = 0;
  for (const c of channels) for (const x of c) { most = Math.max(most, Math.abs(x)); if (Math.abs(x) > 0.02) { sum += x * x; count++; } }
  const by = Math.min(EVEN / Math.sqrt(sum / (count || 1)), PEAK / (most || 1));
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= by;
  return channels;
}
// A point runs round a circle of z1 about C, out to `reach`, and the ear
// hears z2. The sheet it is on is kept, so the wave goes on round it. The
// same point is handed back each step: a wave takes a million of them.
const C = 0.72;
const reach = r => (held(r) ? 0.40 : 0.40 + 0.10 * (1 - Math.max(0, -r.churn)) + 0.04 * Math.max(0, r.churn));
function sheet(N) {
  const z = { x: 0, y: 0 };
  let last = null, turned = 0;
  return (rho, ph) => {
    const x = C + rho * Math.cos(ph), y = rho * Math.sin(ph), m = Math.pow(x * x + y * y, N / 2), a = Math.atan2(y, x) * N;
    const wx = 1 - m * Math.cos(a), wy = -m * Math.sin(a), w = Math.atan2(wy, wx);
    if (last === null) turned = w;
    else { let d = w - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); turned += d; }
    last = w;
    const q = Math.pow(Math.hypot(wx, wy), 1 / N);
    z.x = q * Math.cos(turned / N); z.y = q * Math.sin(turned / N);
    return z;
  };
}
// The Fourier transform of one whole period of that wave (N turns): which
// pure tones are in it, and how loud.
function shadow(r) {
  const N = r.n, M = N * 512, at = sheet(N), v = [], out = [];
  for (let i = 0; i < M; i++) v.push(at(reach(r), 2 * Math.PI * N * i / M).x);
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
// The same note in the Plenum, whole and moving. While a circle is small the
// wave comes home each time round. Once it takes in a branch point it is on
// another sheet when it returns, and needs N turns to come home, so the note
// falls through its own floor.
//
// How a realm's circle moves is the line it says, played: MOVES has one for
// each. Height and bearing alone made the realms across from each other sound
// alike. A move is one or more points running at once, each with
//   from     when it starts, in seconds
//   ratio    its pitch against the realm's note
//   loud     how loud
//   side     which ear it leans to, -1 to 1
//   hum      the plain note under its start, 1 unless it says
//   bite     how hard it is overdriven, 0 unless it says
//   tail     how long its last fade takes, 3 s unless it says
//   turns    how many times round in one period: N, unless it says
//   open(t)  how wide its circle is, 0 to 1 of the realm's reach
//   pitch(t) a slide or a step in its pitch
//   level(t) its loudness as it goes
// all from t, the seconds since it started.
const clamp = x => Math.max(0, Math.min(1, x)), ease = x => { const c = clamp(x); return c * c * (3 - 2 * c); };
const over = (t, T, p = 1.6) => (t <= 0 || t >= T ? 0 : Math.pow(Math.sin(Math.PI * t / T), p));
const struck = (t, up, fall) => (t <= 0 ? 0 : t < up ? t / up : Math.exp(-(t - up) / fall));
// Steps through a list, `each` seconds apiece, gliding between them.
const steps = (list, each, glide) => t => {
  const i = Math.min(list.length - 1, Math.floor(t / each)), was = list[Math.max(0, i - 1)];
  return was + (list[i] - was) * ease((t - i * each) / glide);
};
const ratios = r => r.hits.map(([, ratio]) => ratio);
const MOVES = {
  // Two notes, a fifth apart, and neither moves.
  Elysium: () => [{ ratio: 1, loud: 1, side: -0.25, open: t => over(t, 9) }, { ratio: 1.5, loud: 0.6, side: 0.25, open: t => 0.8 * over(t, 9) }],
  // Going past: from one ear to the other, falling as it goes, on a dance's beat.
  Svarga: () => [[0, 1, 0.8], [0.5, 1.25, 0.55], [1, 1.5, 0.5]].map(([from, ratio, loud]) => ({
    from, ratio, loud, side: t => -0.9 + 1.8 * ease((t + from) / 8), pitch: t => 1.05 - 0.1 * ease((t + from - 2) / 4),
    open: t => over(t, 8 - from, 1) * (0.35 + 0.65 * Math.pow(Math.abs(Math.sin(Math.PI * 1.25 * (t + from))), 3)), level: t => over(t, 8.4 - from, 0.8),
  })),
  // Two blows, and the second smaller.
  Valhalla: () => [[0, 1], [2.6, 0.75]].map(([from, loud]) => ({ from, ratio: 0.5, loud, open: t => struck(t, 0.03, 1.5), level: t => struck(t, 0.012, 1.9) })),
  // Four, each on its own clock.
  Chaos: r => ratios(r).map((ratio, i) => { const every = [1.7, 2.3, 1.1, 2.9][i]; return { from: [0, 0.4, 0.9, 1.5][i], ratio, loud: 0.65, side: [-0.8, 0.6, 0.9, -0.4][i], open: t => Math.pow(Math.abs(Math.sin(Math.PI * t / every)), 1.5), level: t => 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * t / every + i)) }; }),
  // An argument: a semitone apart, an ear each, and talking over each other more.
  Pandemonium: () => [0, 1].map(i => ({ ratio: i ? 1.0595 : 1, loud: 0.8, side: i ? 0.9 : -0.9, open: t => 0.3 + 0.7 * clamp(0.5 + (i ? -1 : 1) * Math.sin(2 * Math.PI * (0.32 * t + 0.045 * t * t)) * 1.4), level: t => 0.25 + 0.75 * clamp(0.5 + (i ? -1 : 1) * Math.sin(2 * Math.PI * (0.32 * t + 0.045 * t * t)) * 1.4 + 0.09 * t) })),
  // Seven gates, an octave down. Each sags as it shuts, and slams; behind each
  // one a second note, the tritone, stands a little nearer, and growls. The
  // last gate doesn't shut, and what was behind the others comes through it.
  'The Abyss': r => ratios(r).flatMap((ratio, i) => {
    const from = 1.36 * i, last = i === 6, near = i / 6, low = ratio / 2;
    const shut = t => (last ? 1 : 1 - ease((t - 0.9) / 0.2)), sag = t => (last ? 1 - 0.06 * ease((t - 1) / 1.8) : 1 - 0.3 * ease((t - 0.6) / 0.5));
    const growl = t => 0.6 + 0.4 * Math.sin(2 * Math.PI * (19 + 9 * near) * t), wait = last ? 0.85 : 0.12;
    return [
      { from, ratio: low, hum: 0, tail: 1.2, loud: 0.9, open: t => (0.74 + 0.26 * near) * ease(t / 0.12), pitch: sag, level: t => ease(t / 0.02) * shut(t) },
      { from: from + wait, ratio: low * Math.SQRT2, hum: 0, bite: 4, tail: 1.2, loud: 0.25 + 0.5 * near, side: i % 2 ? 0.8 : -0.8, open: t => (0.74 + 0.26 * near) * ease(t / 0.2), pitch: t => sag(t + wait), level: t => ease(t / 0.15) * shut(t + wait) * growl(t) },
      ...(last ? [{ from: from + 0.85, ratio: low * 1.0595, hum: 0, bite: 4, tail: 1.2, loud: 0.6, side: 0.8, open: t => ease(t / 0.4), pitch: sag, level: t => ease(t / 0.5) * growl(t * 1.13) }]
        : [{ from: from + 1.02, ratio: 0.42, turns: 1, hum: 0, loud: 0.8 + 0.5 * near, open: () => 0.3, pitch: t => 1 + 3 * Math.exp(-t / 0.035), level: t => struck(t, 0.004, 0.11) }]),
    ];
  }),
  // Three pulls on a chain: dragged wide, and let go.
  Tartarus: () => [[0, 1], [2.9, 0.7], [5.6, 0.5]].map(([from, loud]) => ({ from, loud, open: t => ease(t / 1.9) * (1 - ease((t - 1.9) / 0.09)), pitch: t => 1 - 0.16 * ease(t / 1.9) + 0.16 * ease((t - 1.9) / 0.06), level: t => ease(t / 0.3) * (1 - ease((t - 1.95) / 0.7)) })),
  // Low and plain: once round is home, and it never opens far enough to fall.
  Asphodel: () => [{ turns: 1, open: t => 0.42 * over(t, 9, 0.8) }],
  // It starts as wide as it goes, and closes until one clean note is left.
  Gehenna: r => r.hits.map(([, ratio, loud], i) => ({ from: 1.7 * i, ratio, loud, open: t => 1 - ease((t + 1.7 * i) / 6.2), pitch: t => 1 + 0.02 * (1 - ease((t + 1.7 * i) / 5)) * Math.sin(2 * Math.PI * 5.3 * t), level: t => ease(t / 0.35) })),
  // Nine steps down, an octave low, and not alone: from the second step on
  // something follows half a step behind, a semitone off, and gains on you. At
  // the bottom both circles freeze small, too close together, over a note that
  // stays in the ground.
  'The Nine Circles': r => {
    const down = steps([2, 1.888, 1.682, 1.587, 1.414, 1.26, 1.189, 1.0595, 1].map(x => x / 2), 0.92, 0.16), freeze = t => 1 - 0.95 * ease((t - 8.1) / 0.9);
    const behind = t => 0.5 - 0.42 * ease(t / 7);
    return [
      { hum: 0, tail: 1.2, pitch: down, open: t => ease(t / 0.4) * freeze(t), level: t => ease(t / 0.05) * (1 - 0.45 * ease((t - 8.1) / 0.9)) },
      { from: 1.1, hum: 0, bite: 4, tail: 1.2, side: -0.85, loud: 0.8, pitch: t => 1.0595 * down(Math.max(0, t + 1.1 - behind(t))), open: t => ease(t / 0.8) * freeze(t + 1), level: t => (0.25 + 0.6 * ease(t / 7)) * (1 - 0.5 * ease((t - 7) / 0.9)) },
      { from: 3.7, hum: 0, bite: 5, tail: 1.2, side: 0.85, loud: 0.55, pitch: t => 1.414 * down(t + 3.7), open: t => ease(t / 1) * freeze(t + 3.5), level: t => 0.7 * ease(t / 3) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 6.5 * t)) },
      { from: 7.3, hum: 0, bite: 5, tail: 1.2, ratio: 0.4719, loud: 0.8, open: t => ease(t / 0.8), level: t => ease(t / 0.9) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 3.1 * t)) },
    ];
  },
  // A note, and the far bank answering, twice, duller each time.
  Acheron: () => [[0, 1, -0.8, 1], [3.2, 0.45, 0.85, 0.7], [6, 0.24, 0.6, 0.5]].map(([from, loud, side, wide]) => ({ from, loud, side, open: t => wide * over(t, 2.4, 1.2), level: t => ease(t / 0.06) * over(t + 0.5, 3, 0.8) })),
  // The same stamp three times. Nothing about the third is different.
  'The Celestial Bureaucracy': () => [0.05, 2.45, 4.85].map(from => ({ from, loud: 1, open: t => 0.95 * ease(t / 0.02) * (1 - ease((t - 0.75) / 0.05)), level: t => ease(t / 0.01) * (t < 0.8 ? 1 : 0.35 * Math.exp(-(t - 0.8) / 0.35)) })),
  // Three notes, one after another, each let finish.
  Arcadia: r => r.hits.map(([, ratio, loud], i) => ({ from: 2.1 * i, ratio, loud, side: 0.4 * (i - 1), open: t => 0.82 * over(t, 4.6, 2), level: t => over(t, 4.8, 0.9) })),
  // Seven steps up, each held a moment, and the last one stays.
  'The Seven Heavens': r => [{ pitch: steps(ratios(r), 1.05, 0.06), open: t => ease(t / 0.6) }],
  // Four singers, coming in one by one, and holding the chord.
  'The House of Song': r => r.hits.map(([, ratio, loud], i) => ({ from: 0.9 * i, ratio, loud, side: [-0.6, 0.6, -0.2, 0.3][i], turns: 1, open: t => (0.47 + 0.03 * Math.sin(2 * Math.PI * (4.6 + 0.3 * i) * t)) * ease(t / 1.4), pitch: t => 1 + 0.004 * ease(t / 1.5) * Math.sin(2 * Math.PI * (4.6 + 0.3 * i) * t), level: t => ease(t / 0.5) })),
};
// One, and it was here first: a single swell, and nothing else.
const PLAIN = r => [{ open: held(r) ? t => Math.min(1, 1.9 * over(t * SWELL, seconds(r, true))) : t => over(t * SWELL, seconds(r, true)) }];
const num = (v, t, or) => (v === undefined ? or : typeof v === 'number' ? v : v(t));

export function wave(r, sr) {
  const N = r.n, still = held(r), T = seconds(r, true), n = Math.floor(sr * T), L = new Float32Array(n), R = new Float32Array(n);
  const ch = Math.max(0, r.churn), most = reach(r), OS = 2;
  const hp = Math.exp(-2 * Math.PI * 28 / sr), lp = still ? 1 : 1 - Math.exp(-2 * Math.PI * (2600 + 1600 * r.high) / sr);
  // What a move says is worked out this often, and drawn straight between.
  const EVERY = 32;
  for (const p of (MOVES[r.name] ?? PLAIN)(r)) {
    const first = Math.floor((p.from ?? 0) * sr), at = sheet(N), turns = p.turns ?? N, loud = p.loud ?? 1, ratio = p.ratio ?? 1, bite = p.bite ?? 0;
    let ph = 0, hx = 0, hy = 0, ox = 0, oy = 0, sx = 0, sy = 0, gone = 0;
    const read = t => {
      const all = t + (p.from ?? 0), u = all / T, side = num(p.side, t, 0);
      const rho = 0.04 + (most - 0.04) * num(p.open, t, 0) + (still ? 0 : 1) * ch * 0.05 * Math.sin(2 * Math.PI * 0.61 * all) * Math.sin(Math.PI * Math.min(1, u)) + (still ? 0.004 : 0.012) * Math.sin(2 * Math.PI * 0.23 * all + r.at);
      const slide = (1 + 0.004 * Math.sin(2 * Math.PI * 0.17 * all + r.at) + ch * 0.012 * Math.sin(2 * Math.PI * 0.37 * all)) * num(p.pitch, t, 1);
      const env = loud * num(p.level, t, 1) * Math.min(1, all / 0.5 + (p.level ? 1 : 0)) * Math.min(1, Math.max(0, T - all) / (p.tail ?? 3)) ** 1.5;
      const ghost = (p.hum ?? 1) * loud * 0.32 * Math.exp(-t / 1.6) * Math.min(1, t / 0.01) * num(p.level, t, 1);
      return [Math.max(0.01, rho), slide, env * Math.min(1, 1 - side), env * Math.min(1, 1 + side), ghost];
    };
    let a0, a1, a2, a3, a4, [b0, b1, b2, b3, b4] = read(0);
    for (let i = first; i < n; i++) {
      const j = i - first, k = j % EVERY, t = j / sr;
      if (!k) { a0 = b0; a1 = b1; a2 = b2; a3 = b3; a4 = b4; [b0, b1, b2, b3, b4] = read((j + EVERY) / sr); }
      const s = k / EVERY, rho = a0 + (b0 - a0) * s, slide = a1 + (b1 - a1) * s, el = a2 + (b2 - a2) * s, er = a3 + (b3 - a3) * s, gh = a4 + (b4 - a4) * s;
      // A point that has fallen silent for good is let go.
      if (el < 1e-4 && er < 1e-4 && gh < 1e-4 && t > 0.1) { if (++gone > sr / 2) break; } else gone = 0;
      let X = 0, Y = 0;
      for (let o = 0; o < OS; o++) { ph += 2 * Math.PI * r.f * ratio * turns * slide / sr / OS; const z = at(rho, ph); X += z.x / OS; Y += z.y / OS; }
      if (!j) { ox = X; oy = Y; }
      hx = hp * (hx + X - ox); hy = hp * (hy + Y - oy); ox = X; oy = Y; sx += lp * (hx - sx); sy += lp * (hy - sy);
      const ghost = gh * Math.sin(2 * Math.PI * r.f * ratio * t), x = bite ? Math.tanh(bite * sx) : sx, y = bite ? Math.tanh(bite * sy) : sy;
      L[i] += x * el + ghost; R[i] += y * er + ghost;
    }
  }
  return even([L, R]);
}
