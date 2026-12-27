// The realms, sounded (euphonia.tones.js): one plays when the reader clicks
// it, and never before. On the Wheel chimes ring over one another; in the
// Plenum a new wave fades the last one out. The room they're heard in, a
// limiter and a soft echo, is the sketch's.
//
// - Each sound is worked out in a worker, ahead of the click where there's
//   time, and kept. The audio context waits for the first click, as browsers
//   ask, and sleeps when nothing sounds.
// - The bar's Sound button turns it all off, and the choice is kept. Off, a
//   realm still says its line and draws its wave, unheard.
// - Everything stops when the page is hidden or the map leaves the screen.
import { REALMS, seconds, widest } from './euphonia.tones.js';

// Off is the choice worth keeping: the sound starts on.
const KEY = 'pm-sound-enabled:euphonia';
// The rate the sounds are worked out at, most devices' own; the browser
// resamples for the rest.
const RATE = 48000;
// The room: how loud, the limiter's threshold (dB) and ratio, and the echo's
// length and fall (seconds), softness and share.
const GAIN = 0.6 ** 2 * 1.6, LIMIT = { threshold: -14, ratio: 6 }, ECHO = { seconds: 2.6, fall: 0.7, soft: 0.35, share: 0.35 };
// The most chimes that ring at once; and how quickly a stopped sound fades (a
// time constant), and is gone, in seconds.
const CHIMES = 6, FADE = 0.12, GONE = 0.8;

// `button` is the bar's Sound button, `stage` the map. `onSound(voice)` says
// what is sounding, `voice` the realm's name, its samples and when it began,
// or null once the last one has ended or been stopped.
export function createSound({ button, stage, onSound }) {
  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch { /* on, for this page */ }
  const shown = () => button.setAttribute('aria-pressed', String(on));
  shown();
  button.addEventListener('click', () => {
    on = !on;
    shown();
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* it lasts as long as the page */ }
    if (on) ahead(); else hush();
  });

  // ---- Working them out ----
  // Each sound's samples, as a promise kept from when it's first asked for.
  const made = new Map(), waiting = new Map();
  let worker = null;
  function samples(name, plenum) {
    const key = `${plenum ? 'wave' : 'chime'} ${name}`;
    if (!made.has(key)) made.set(key, new Promise(resolve => {
      if (!worker) {
        worker = new Worker(new URL('./euphonia.tones.worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => { waiting.get(data.key)(data); waiting.delete(data.key); };
      }
      waiting.set(key, resolve);
      worker.postMessage({ key, name, plenum, rate: RATE });
    }));
    return made.get(key);
  }
  // The side showing, worked out one at a time while the page is idle, so a
  // realm that's clicked waits behind one other at most.
  let side = null, idling = false;
  const idle = window.requestIdleCallback ?? (f => setTimeout(f, 200));
  function ahead(plenum = side) {
    side = plenum;
    if (idling || side === null || !on) return;
    const next = REALMS.find(r => !made.has(`${side ? 'wave' : 'chime'} ${r.name}`));
    if (!next) return;
    idling = true;
    idle(async () => { await samples(next.name, side); idling = false; ahead(); });
  }

  // ---- Playing them ----
  let audio = null, out = null, playing = [], asked = 0, sleeping = 0, ending = 0;
  function wake() {
    clearTimeout(sleeping);
    if (audio) { audio.resume(); return; }
    audio = new (window.AudioContext ?? window.webkitAudioContext)();
    out = audio.createGain();
    out.gain.value = GAIN;
    const limiter = audio.createDynamicsCompressor(), echo = audio.createConvolver(), wet = audio.createGain();
    limiter.threshold.value = LIMIT.threshold; limiter.ratio.value = LIMIT.ratio;
    // The echo: noise, softened, dying away, each ear its own.
    const n = Math.floor(audio.sampleRate * ECHO.seconds), room = audio.createBuffer(2, n, audio.sampleRate);
    for (let ear = 0; ear < 2; ear++) {
      const d = room.getChannelData(ear);
      for (let i = 0, s = 0; i < n; i++) { s += ECHO.soft * (Math.random() * 2 - 1 - s); d[i] = s * Math.exp(-i / (audio.sampleRate * ECHO.fall)); }
    }
    echo.buffer = room; wet.gain.value = ECHO.share;
    out.connect(limiter); limiter.connect(audio.destination);
    out.connect(echo); echo.connect(wet); wet.connect(limiter);
  }
  // Asleep once the last echo has died, so an open page costs nothing.
  function sleep() {
    clearTimeout(sleeping);
    if (audio) sleeping = setTimeout(() => audio.suspend(), ECHO.seconds * 1000);
  }
  function fade() {
    for (const { source, level } of playing) {
      level.gain.setTargetAtTime(0, audio.currentTime, FADE);
      source.stop(audio.currentTime + GONE);
    }
    playing = [];
  }
  // Everything stopped, and nothing asked for still to come.
  function hush() {
    asked++;
    clearTimeout(ending);
    if (playing.length) fade();
    onSound(null);
  }
  // Sounds a realm, by its name. The context wakes in the click itself, as
  // Safari asks; a wave asked for after another takes its place, even one
  // still being worked out.
  async function play(name, plenum) {
    const turn = ++asked, realm = REALMS.find(r => r.name === name);
    if (on) wake();
    const { left, right } = await samples(name, plenum);
    if (turn !== asked) return;
    if (on) {
      if (plenum || playing.length >= CHIMES) fade();
      const heard = audio.createBuffer(2, left.length, RATE), source = audio.createBufferSource(), level = audio.createGain(), voice = { source, level };
      heard.copyToChannel(left, 0); heard.copyToChannel(right, 1);
      source.buffer = heard; source.connect(level); level.connect(out);
      source.onended = () => { playing = playing.filter(p => p !== voice); if (!playing.length) sleep(); };
      source.start();
      playing.push(voice);
    }
    onSound({ name, plenum, left, right, rate: RATE, gain: GAIN, began: performance.now(), widest: widest(realm) });
    clearTimeout(ending);
    ending = setTimeout(() => onSound(null), seconds(realm, plenum) * 1000);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) hush(); }).observe(stage);
  return { play, hush, ahead };
}
