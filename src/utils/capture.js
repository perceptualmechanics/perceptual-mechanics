// Capture mode (`?capture`): a scene drawn frame by frame for video, by
// scripts/capture. Time stands still until the driver steps it, every random
// draw comes from one seed, sound renders offline instead of to the speakers,
// and the page shows the scene alone. Without the flag nothing here runs.
import { mulberry32, hashSeed } from './prng.js';

export const CAPTURE = typeof location !== 'undefined'
  && new URLSearchParams(location.search).has('capture');

const SEED = 'perceptual mechanics';
const SAMPLE_RATE = 48000;
// Where the page's wall clock starts: fixed, so a scene that reads it
// (beamline's activity cycle) starts in the same place on every render.
const EPOCH = Date.UTC(2026, 0, 1);

let now = 0; // virtual milliseconds since the page loaded
const frames = new Map();
const timers = new Map();
let nextId = 1;
let sound = null, soundStart = 0, rendered = null;

const api = {
  // Seconds of sound the offline context holds; set before the scene starts.
  soundSeconds: 0,
  // The driver's framing, `(camera, scene, seconds) => void`, applied before each draw.
  frame: null,
  get seconds() { return now / 1000; },
  // When the sound's clock read zero, in seconds of the page's.
  get soundStart() { return soundStart / 1000; },
  step,
  renderSound,
  soundChunk,
};

function run(fn, ...args) {
  try { fn(...args); } catch (err) { reportError(err); }
}

// Moves the clock on by `ms`, firing the timers that fall due on the way in
// order, then runs one animation frame at the new time.
function step(ms) {
  const end = now + ms;
  for (;;) {
    let next = null;
    for (const [id, t] of timers) if (t.due <= end && (!next || t.due < next[1].due)) next = [id, t];
    if (!next) break;
    const [id, t] = next;
    now = Math.max(now, t.due);
    if (t.every === null) timers.delete(id);
    else t.due += Math.max(1, t.every);
    run(t.fn, ...t.args);
  }
  now = end;
  const due = [...frames.values()];
  frames.clear();
  for (const fn of due) run(fn, now);
}

function addTimer(fn, ms, args, every) {
  const id = nextId++;
  timers.set(id, { fn, args, due: now + Math.max(0, Number(ms) || 0), every });
  return id;
}

async function renderSound() {
  rendered = sound ? await sound.startRendering() : null;
  return rendered ? { channels: rendered.numberOfChannels, length: rendered.length, sampleRate: rendered.sampleRate } : null;
}

// Interleaved float32 samples [from, from + count), base64, for the driver
// to carry out of the page in pieces.
function soundChunk(from, count) {
  const n = Math.max(0, Math.min(count, rendered.length - from));
  const chans = Array.from({ length: rendered.numberOfChannels }, (_, c) => rendered.getChannelData(c));
  const out = new Float32Array(n * chans.length);
  for (let i = 0; i < n; i++) for (let c = 0; c < chans.length; c++) out[i * chans.length + c] = chans[c][from + i];
  const bytes = new Uint8Array(out.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function install() {
  Math.random = mulberry32(hashSeed(SEED));
  performance.now = () => now;
  Date.now = () => EPOCH + now;
  window.requestAnimationFrame = fn => { const id = nextId++; frames.set(id, fn); return id; };
  window.cancelAnimationFrame = id => { frames.delete(id); };
  window.setTimeout = (fn, ms, ...args) => addTimer(fn, ms, args, null);
  window.setInterval = (fn, ms, ...args) => addTimer(fn, ms, args, Number(ms) || 0);
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };

  // A scene's sound, scheduled against the virtual clock into one offline
  // render the driver collects at the end: the scene's own graph, rendered
  // sample-exact instead of recorded.
  class CaptureAudioContext extends OfflineAudioContext {
    constructor() {
      super({ numberOfChannels: 2, length: Math.max(1, Math.round(api.soundSeconds * SAMPLE_RATE)), sampleRate: SAMPLE_RATE });
      sound = this;
      soundStart = now;
    }
    get currentTime() { return (now - soundStart) / 1000; }
    // An offline context reads "suspended" until it renders; a scene that
    // plays its notes only while the sound runs (apollo's Sunlight) asks this.
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  window.AudioContext = window.webkitAudioContext = CaptureAudioContext;

  document.documentElement.classList.add('pm-capture');
  window.__pmCapture = api;
}

if (CAPTURE) install();

export function captureFrame(camera, scene) {
  api.frame?.(camera, scene, now / 1000);
}
