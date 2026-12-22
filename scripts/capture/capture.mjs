// Renders one piece of scripts/capture/pieces.mjs to video from the site's own
// render loop: capture mode (src/utils/capture.js) holds the clock, this steps
// it one frame at a time and photographs each, and ffmpeg makes the loop.
//
//   npm run build && npx vite preview --port 4173 --strictPort   (in the background)
//   node scripts/capture/capture.mjs <piece> [--workers N] [--stills 0,10,20 [--framing JSON]] [--caption "…"] [--out DIR] [--work DIR] [--encode-only] [--tile DIR] [--seam-preview] [--sound-only] [--resume]
//
// A piece renders warmup + seconds + seam: the last `seam` seconds are
// crossfaded over the first, so the loop's last frame runs on into its first.
// A piece with no seam is one continuous run, encoded as it is drawn.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, rmSync, renameSync, existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';
import { PIECES, SIZES, orbitFraming } from './pieces.mjs';

const ORIGIN = 'http://localhost:4173';
const SAMPLE_RATE = 48000;
const SHORTS_LOUDNESS = { integrated: -14, truePeak: -1 }; // LUFS (YouTube's reference) and dBTP

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: join(homedir(), 'Documents', 'pm-video') },
    // The lossless frames and raw sound, gigabytes a piece, kept off iCloud
    // Drive (which ~/Documents is): its uploads made writes there time out.
    work: { type: 'string', default: join(homedir(), 'Movies', 'pm-capture') },
    stills: { type: 'string' },
    caption: { type: 'string' },
    // JSON merged over the piece's framing, to try one before writing it down.
    framing: { type: 'string' },
    'encode-only': { type: 'boolean', default: false },
    // Chromes rendering the run side by side, each its own slice of it.
    workers: { type: 'string', default: '1' },
    // A folder to write the loop to as a square tile for a page, uncaptioned.
    tile: { type: 'string' },
    // Only the frames either side of the loop point, and the whole loop's sound.
    'seam-preview': { type: 'boolean', default: false },
    // A continuous run picked up where it stopped: its finished segments stay.
    resume: { type: 'boolean', default: false },
    // A continuous run's sound alone, mastered; --resume then draws the frames.
    'sound-only': { type: 'boolean', default: false },
  },
});
opts.workers = Number(opts.workers);
const name = positionals[0];
const piece = PIECES[name];
if (!piece) throw new Error(`no piece "${name}"; one of ${Object.keys(PIECES).join(', ')}`);
if (opts.framing) piece.framing = { ...piece.framing, ...JSON.parse(opts.framing) };
const size = SIZES[piece.size];
const { integrated: LOUDNESS_TARGET, truePeak: TRUE_PEAK_CEILING } = piece.loudness ?? SHORTS_LOUDNESS;
const W = size.width * size.scale, H = size.height * size.scale;
const work = join(opts.work, name);
// Everything for ~/Documents is made here first and moved over whole when the
// run is done: iCloud Drive can time out a file being written there.
const dir = join(work, 'finished');
const shelf = join(opts.out, name);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const ffmpeg = args => new Promise((resolve, reject) => {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  p.once('exit', code => code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${args.join(' ')}`)));
});
// ffmpeg's analysis filters report on stderr.
const ffmpegLog = args => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 30 }).stderr;
const shelved = file => join(shelf, basename(file));
function toShelf() {
  mkdirSync(shelf, { recursive: true });
  for (const f of readdirSync(dir)) renameSync(join(dir, f), join(shelf, f));
}
// Counted from the container, one packet a frame, rather than by decoding
// every frame: an hour at 4K took longer to count than to join.
const probeFrames = file => Number(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0',
  '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim());
const writeAll = (stream, buf) => new Promise(resolve => { if (stream.write(buf)) resolve(); else stream.once('drain', resolve); });

const fps = piece.fps;
const loopFrames = Math.round(piece.seconds * fps);
const seamFrames = Math.round(piece.seam * fps);
const renderFrames = loopFrames + seamFrames;
const report = { piece: name, scene: piece.scene, width: W, height: H, fps, seconds: piece.seconds, seam: piece.seam, warmup: piece.warmup };

async function openScene(page) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: false });
  await page.navigate(`${ORIGIN}/?capture`);
  const soundSeconds = piece.sound ? piece.warmup + piece.seconds + piece.seam + 1 : 0;
  await page.evaluate(`
    ${piece.sound ? `localStorage.setItem('pm-sound-enabled:${piece.scene}', '1');` : ''}
    __pmCapture.soundSeconds = ${soundSeconds};
    location.hash = ${JSON.stringify(piece.scene)};
  `);
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(`!!document.querySelector('#experience-container canvas')`)) break;
    await page.sleep(100);
  }
  await page.evaluate('document.fonts.ready.then(() => true)');
  if (piece.setup) await page.evaluate(piece.setup);
}

const frameStep = 1000 / fps;
async function step(page, n = 1) {
  await page.evaluate(`for (let i = 0; i < ${n}; i++) __pmCapture.step(${frameStep})`);
}

async function shot(page) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
  return Buffer.from(data, 'base64');
}

// The scene runs `warmup` seconds on its own camera, then the framing takes
// it, a frame before the first that is kept: a scene that turns something to
// face the camera (outside's curtains) reads the one it drew with last.
async function warmup(page) {
  await step(page, Math.round(piece.warmup * fps) - 1);
  if (piece.framing) {
    const config = Object.entries(piece.framing).map(([k, v]) => `${k}: ${typeof v === 'function' ? v : JSON.stringify(v)}`).join(', ');
    await page.evaluate(`__pmCapture.frame = (${orbitFraming})({ ${config} }, ${piece.seconds})`);
  }
  await step(page);
}

// An event in the seam's first seconds happens again a loop later, in the run
// faded over it, so that both sides of the crossfade carry it.
function eventsAt(frame) {
  return (piece.events ?? []).filter(e => Math.round(e.at * fps) === frame
    || (e.at < piece.seam && Math.round((e.at + piece.seconds) * fps) === frame));
}

async function renderStills(page, seconds) {
  await warmup(page);
  let at = 0;
  for (const s of seconds) {
    const target = Math.round(s * fps);
    for (; at < target; at++) {
      for (const e of eventsAt(at)) await page.evaluate(e.run);
      await step(page);
    }
    writeFileSync(join(dir, `still-${String(s).padStart(4, '0')}s.png`), await shot(page));
  }
}

// An ffmpeg taking photographed frames on its input, into `file`.
const LOSSLESS = ['-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast'];
function frameEncoder(file, codec = LOSSLESS) {
  const enc = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-',
    ...codec, file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const encoded = new Promise((resolve, reject) => enc.once('exit', c => c === 0 ? resolve() : reject(new Error(`frame encoder exited ${c}`))));
  return { stdin: enc.stdin, end() { enc.stdin.end(); return encoded; } };
}

// One Chrome's share of the run: frames [from, to) into `file`. A slice plays
// the run from its start, drawing the frames before its own without
// photographing them, so its clock, its seeded draws and the scene's state
// reach `from` exactly as a single Chrome's would, and the slices join frame
// for frame. Returns the moment its first frame shows.
async function renderSlice(page, from, to, file, shown = () => {}) {
  await openScene(page);
  await warmup(page);
  const enc = frameEncoder(file);
  let firstFrameAt = null;
  for (let k = 0; k < to; k++) {
    for (const e of eventsAt(k)) await page.evaluate(e.run);
    await step(page);
    if (k === 0) {
      firstFrameAt = await page.evaluate('__pmCapture.seconds');
      if (piece.framing) report.subject = await page.evaluate('__pmCapture.frame.subject()');
    }
    if (k >= from) {
      await writeAll(enc.stdin, await shot(page));
      shown();
    }
  }
  await enc.end();
  return firstFrameAt;
}

const progress = (total, started) => {
  let done = 0;
  return () => {
    if (++done % (fps * 10) === 0) process.stdout.write(`\r${name}: ${done}/${total} frames, ${((Date.now() - started) / done).toFixed(0)} ms a frame   `);
  };
};

// The run's sound out of a page that has played it all, a second of samples
// a second of frames, into sound.f32. Frame k shows the moment firstFrameAt +
// k / fps; its sound starts there.
async function collectSound(page, firstFrameAt) {
  const info = await page.evaluate('__pmCapture.renderSound()');
  const soundStart = await page.evaluate('__pmCapture.soundStart');
  const from = Math.round((firstFrameAt - soundStart) * SAMPLE_RATE);
  const count = Math.round(renderFrames / fps * SAMPLE_RATE);
  if (from < 0 || from + count > info.length) throw new Error(`sound ${from}+${count} outside the ${info.length} rendered`);
  const file = join(work, 'sound.f32'), CHUNK = 1 << 20;
  writeFileSync(file, '');
  for (let i = 0; i < count; i += CHUNK) appendFileSync(file, Buffer.from(await page.evaluate(`__pmCapture.soundChunk(${from + i}, ${Math.min(CHUNK, count - i)})`), 'base64'));
}

function notePageErrors(pages) {
  const errors = pages.flatMap(p => p.errors).filter(e => !/Failed to load resource/.test(e));
  if (errors.length) report.pageErrors = [...new Set(errors)];
}

async function renderFramesAndSound(pages) {
  const started = Date.now();
  const n = pages.length;
  const bounds = Array.from({ length: n + 1 }, (_, i) => Math.round(renderFrames * i / n));
  const parts = pages.map((_, i) => join(work, n === 1 ? 'frames.mkv' : `frames-${i}.mkv`));
  const shown = progress(renderFrames, started);
  const firstFrameAt = (await Promise.all(pages.map((page, i) => renderSlice(page, bounds[i], bounds[i + 1], parts[i], shown))))[0];
  process.stdout.write('\n');
  if (n > 1) {
    writeFileSync(join(work, 'frames.txt'), parts.map(f => `file '${f}'`).join('\n'));
    // Joined, each slice is shifted by its duration rounded to Matroska's
    // millisecond, and the run drifts from the timestamps one Chrome writes;
    // x264 reads those, so they are set again to frame k at k / fps.
    await ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(work, 'frames.txt'), '-c', 'copy',
      '-bsf:v', `setts=ts=round(N/(${fps}*TB))`, join(work, 'frames.mkv')]);
    parts.forEach(f => rmSync(f));
    rmSync(join(work, 'frames.txt'));
  }
  const frames = probeFrames(join(work, 'frames.mkv'));
  if (frames !== renderFrames) throw new Error(`the run has ${frames} frames, not ${renderFrames}`);
  report.workers = n;
  report.frameMs = (Date.now() - started) / renderFrames;
  report.renderMinutes = (Date.now() - started) / 60000;

  // The last slice played the whole run, so its offline context heard every note.
  if (piece.sound) await collectSound(pages.at(-1), firstFrameAt);
  notePageErrors(pages);
}

// The loop's sound: the rendered run's last `seam` seconds faded over its first.
// Across the seam the two runs carry unrelated notes, so the fade keeps their
// summed power level (equal power); where a piece plays the same event at
// both ends the two are one signal, and a straight (linear) fade keeps its level.
function loopSound() {
  const raw = readFileSync(join(work, 'sound.f32'));
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const loopN = Math.round(piece.seconds * SAMPLE_RATE), seamN = Math.round(piece.seam * SAMPLE_RATE);
  const out = new Float32Array(loopN * 2);
  out.set(all.subarray(seamN * 2, loopN * 2), seamN * 2);
  const linear = piece.seamCurve === 'linear';
  for (let i = 0; i < seamN; i++) {
    const w = (i + 0.5) / seamN;
    const gIn = linear ? w : Math.sin(w * Math.PI / 2), gOut = linear ? 1 - w : Math.cos(w * Math.PI / 2);
    for (let c = 0; c < 2; c++) out[i * 2 + c] = all[(loopN + i) * 2 + c] * gOut + all[i * 2 + c] * gIn;
  }
  writeFileSync(join(work, 'loop.f32'), Buffer.from(out.buffer));
  return out;
}

function loudness(file) {
  const log = ffmpegLog(['-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = log.slice(log.lastIndexOf('Summary:'));
  return {
    integrated: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)[1]),
    truePeak: Number(/Peak:\s+(-?[\d.inf]+) dBFS/.exec(summary.slice(summary.indexOf('True peak')))[1]),
  };
}

// A sound brought to the loudness target. One gain does it where the peaks
// allow; where the gain would carry them past the ceiling (sparse chimes
// stand far above their average), a lookahead limiter holds just those
// attacks under it, and the gain is trimmed until the limited sound measures
// on target. `apply(gain, limited)` writes the sound at that gain and
// returns the file to measure.
const LIMIT = 10 ** ((TRUE_PEAK_CEILING - 0.5) / 20); // sample peaks a half dB under the true-peak ceiling
const LIMITER = `alimiter=limit=${LIMIT}:attack=5:release=300:level=disabled`;
async function toLoudness(rendered, apply) {
  let gain = LOUDNESS_TARGET - rendered.integrated, limited = false, result = null;
  for (let pass = 0; pass < 4; pass++) {
    limited = rendered.truePeak + gain > TRUE_PEAK_CEILING;
    result = loudness(await apply(gain, limited));
    if (Math.abs(result.integrated - LOUDNESS_TARGET) <= 0.2) break;
    gain += LOUDNESS_TARGET - result.integrated;
  }
  if (result.truePeak > TRUE_PEAK_CEILING) throw new Error(`the mastered sound peaks at ${result.truePeak} dBTP`);
  return { rendered, gainDb: +gain.toFixed(2), limited, mastered: result };
}

const F32 = ['-f', 'f32le', '-ar', String(SAMPLE_RATE), '-ac', '2'];

// The loop's limiter runs over the loop three times end to end and the middle
// pass is kept, so its state where the loop ends is its state where it
// begins: the seam stays sample-continuous.
async function masterLoop() {
  const loop = loopSound();
  const raw = join(work, 'loop.f32'), wav = join(work, 'loop.wav'), norm = join(work, 'loop-norm.f32');
  const asWav = (from, to) => ffmpeg([...F32, '-i', from, '-c:a', 'pcm_f32le', to]);
  await asWav(raw, wav);
  return toLoudness(loudness(wav), async (gain, limited) => {
    const g = 10 ** (gain / 20);
    const out = new Float32Array(loop.length);
    for (let i = 0; i < loop.length; i++) out[i] = loop[i] * g;
    if (limited) {
      const triple = join(work, 'triple.f32'), held = join(work, 'triple-limited.f32');
      writeFileSync(triple, Buffer.concat([0, 1, 2].map(() => Buffer.from(out.buffer))));
      await ffmpeg([...F32, '-i', triple, '-af', LIMITER, '-f', 'f32le', held]);
      const all = readFileSync(held);
      const third = out.length * 4;
      writeFileSync(norm, all.subarray(third, 2 * third));
      rmSync(triple); rmSync(held);
    } else writeFileSync(norm, Buffer.from(out.buffer));
    await asWav(norm, wav);
    return wav;
  });
}

// A continuous run's sound has no seam to keep, and an hour of it is more
// than belongs in memory: ffmpeg masters it file to file.
async function masterRun() {
  const raw = join(work, 'sound.wav'), wav = join(work, 'sound-norm.wav');
  await ffmpeg([...F32, '-i', join(work, 'sound.f32'), '-c:a', 'pcm_f32le', raw]);
  const mastered = await toLoudness(loudness(raw), async (gain, limited) => {
    await ffmpeg(['-i', raw, '-af', `volume=${gain}dB:precision=float${limited ? `,${LIMITER}` : ''}`, '-c:a', 'pcm_f32le', wav]);
    return wav;
  });
  rmSync(raw);
  return mastered;
}

const CAPTION_PX = 19;        // CSS px at the frame's 540 px width
const CAPTION_WIDTH = 0.84;   // of the width; the rest is margin either side
async function renderCaption(page, text) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: false });
  await page.navigate(`${ORIGIN}/?capture`);
  await page.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  // The site's own face and tracking, from its stylesheet, in the line's own
  // casing, broken where the text breaks. A single line hangs from 68%, as
  // the approved Shorts were set; lines together are centred there (Chat,
  // 2026-12-16). A line too long for the frame's width at the set size is
  // set smaller until it fits.
  const loaded = await page.evaluate(`
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.replaceChildren();
    const line = document.createElement('p');
    line.textContent = ${JSON.stringify(text)};
    Object.assign(line.style, {
      position: 'fixed', left: '50%', top: '68%', margin: '0', whiteSpace: 'pre', textAlign: 'center',
      transform: ${JSON.stringify(text.includes('\n') ? 'translate(-50%, -50%)' : 'translateX(-50%)')},
      fontFamily: "'Electrolize', sans-serif", fontSize: '${CAPTION_PX}px', letterSpacing: 'var(--tracking)',
      color: 'rgba(255, 255, 255, 0.92)', textShadow: '0 0 10px rgba(0, 0, 0, 0.85), 0 0 2px rgba(0, 0, 0, 0.9)',
    });
    document.body.appendChild(line);
    document.fonts.load("${CAPTION_PX}px 'Electrolize'").then(() => {
      const room = innerWidth * ${CAPTION_WIDTH};
      if (line.offsetWidth > room) line.style.fontSize = (${CAPTION_PX} * room / line.offsetWidth) + 'px';
      return document.fonts.check("${CAPTION_PX}px 'Electrolize'");
    });
  `);
  if (!loaded) throw new Error('the caption\'s face did not load');
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(work, 'caption.png'), Buffer.from(data, 'base64'));
}

// The loop out of the rendered run: its last `seam` frames faded over its
// first, then the rest, so the loop's last frame leads into the run's next.
// The run is read three times, once for each part (seamInputs), rather than
// split once: a split holds every body frame in memory until the tail, read
// last, is reached, which at 4K is more memory than the Mac has.
const seamInputs = () => Array.from({ length: 3 }, () => ['-i', join(work, 'frames.mkv')]).flat();
function seamGraph(out) {
  const T = loopFrames, F = seamFrames;
  return [
    `[0:v]trim=start_frame=${T}:end_frame=${T + F},setpts=PTS-STARTPTS[tail]`,
    `[1:v]trim=end_frame=${F},setpts=PTS-STARTPTS[head]`,
    `[2:v]trim=start_frame=${F}:end_frame=${T},setpts=PTS-STARTPTS[body]`,
    `[tail][head]xfade=transition=fade:duration=${piece.seam}:offset=0[seam]`,
    `[seam][body]concat=n=2:v=1:a=0${out}`,
  ].join(';');
}
const TO_YUV = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p';
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];

const H264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-g', String(fps), '-r', String(fps), ...BT709];

async function encodeLoop() {
  const caption = piece.caption !== undefined;
  const graph = seamGraph(`${caption ? '[loop];[loop][3:v]overlay=0:0:format=auto' : ''},${TO_YUV}[v]`);
  const args = seamInputs();
  if (caption) args.push('-i', join(work, 'caption.png'));
  if (piece.sound) args.push(...F32, '-i', join(work, 'loop-norm.f32'));
  args.push('-filter_complex', graph, '-map', '[v]');
  if (piece.sound) args.push('-map', `${caption ? 4 : 3}:a`, '-c:a', 'aac', '-b:a', '320k');
  args.push(...H264, '-movflags', '+faststart', join(dir, `${name}.mp4`));
  await ffmpeg(args);
}

// The front door's tiles are at most 360 CSS px, so 720 px is a 2x screen's
// own pixels; a phone's single column (3x) scales it up 1.5 times. The
// butterfly's hairlines weigh: at crf 28 its 20 s are 3.5 MB at 720 px
// against 11.2 MB at 1080 (2026-12-16).
const TILE_PX = 720;
const TILE_CRF = 28;
// The loop as a square tile, cut from the frame across its narrower side and
// centred on the subject as far as the frame allows, with its first frame as
// the poster that stands in for it under reduced motion.
async function encodeTile(out) {
  if (!report.subject) throw new Error('no subject position in render.json: render the piece again');
  const side = Math.min(W, H);
  const at = (f, extent) => Math.round(Math.min(Math.max(f * extent - side / 2, 0), extent - side));
  const x = at(report.subject.x, W), y = at(report.subject.y, H);
  mkdirSync(out, { recursive: true });
  const graph = seamGraph(`,crop=${side}:${side}:${x}:${y},scale=${TILE_PX}:${TILE_PX}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,split=2[v][p]`);
  await ffmpeg([...seamInputs(), '-filter_complex', graph,
    '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(TILE_CRF), '-profile:v', 'high', '-g', String(fps * 2), ...BT709,
    '-movflags', '+faststart', join(out, `${name}.mp4`),
    '-map', '[p]', '-frames:v', '1', '-q:v', '3', join(out, `${name}.jpg`)]);
  return { crop: { x, y, side }, frames: probeFrames(join(out, `${name}.mp4`)) };
}

// Frame-to-frame change across the finished loop, wrap-around included: a
// frame that repeats its predecessor shows as a zero, and the seam (last to
// first) should change no more than any other step.
async function motion(file) {
  const w = 270, h = Math.round(270 * H / W / 2) * 2, px = w * h;
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const diff = (a, b) => { let s = 0; for (let i = 0; i < px; i++) s += Math.abs(a[i] - b[i]); return s / px; };
  const steps = [];
  let first = null, prev = null, pending = Buffer.alloc(0);
  for await (const chunk of p.stdout) {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= px) {
      const frame = Buffer.from(pending.subarray(0, px));
      pending = pending.subarray(px);
      if (prev) steps.push(diff(prev, frame)); else first = frame;
      prev = frame;
    }
  }
  const seamStep = diff(prev, first);
  const sorted = [...steps].sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  return { frames: steps.length + 1, medianStep: +median.toFixed(4), p99Step: +sorted[Math.floor(sorted.length * 0.99)].toFixed(4),
    maxStep: +sorted.at(-1).toFixed(4), seamStep: +seamStep.toFixed(4), repeatedFrames: steps.filter(s => s === 0).length };
}

// The first, middle and last frames side by side, each sought to rather than
// decoded up to. `n` is the frames before any fade, whose last is black.
async function contactSheet(file, n = probeFrames(file)) {
  const tile = piece.size === 'vertical' ? 'scale=360:-2' : 'scale=640:-2';
  await ffmpeg([...[0, n >> 1, n - 1].flatMap(k => ['-ss', String(k / fps), '-i', file]),
    '-filter_complex', `${[0, 1, 2].map(i => `[${i}:v]trim=end_frame=1,setpts=PTS-STARTPTS,${tile}[f${i}]`).join(';')};[f0][f1][f2]concat=n=3,tile=3x1:padding=8:color=0x202020`,
    '-frames:v', '1', join(dir, `${name}-contact.png`)]);
}

async function sheets() {
  const file = join(dir, `${name}.mp4`);
  await contactSheet(file);
  // Ten seconds across the seam: the loop's last five, then its first five.
  const half = Math.min(5, piece.seconds / 2);
  await ffmpeg(['-stream_loop', '1', '-i', file, '-ss', String(piece.seconds - half), '-t', String(half * 2),
    '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', ...BT709,
    ...(piece.sound ? ['-c:a', 'aac', '-b:a', '256k'] : []), '-movflags', '+faststart', join(dir, `${name}-seam-preview.mp4`)]);
}

// An hour's last `fadeOut` seconds, sound and picture together to silence and
// black: the filter for a sound `seconds` long, and for a picture whose
// fade starts at its frame `from`.
const fadeFrames = Math.round((piece.fadeOut ?? 0) * fps);
const soundFade = seconds => fadeFrames ? ['-af', `afade=t=out:st=${seconds - piece.fadeOut}:d=${piece.fadeOut}`] : [];
const pictureFade = from => `fade=t=out:start_frame=${from}:nb_frames=${fadeFrames}`;

async function longForm() {
  const loop = join(dir, `${name}.mp4`);
  const reps = piece.repeat;
  // The picture is the loop's own frames, joined without re-encoding; the
  // sound is joined as samples and encoded once, so no AAC priming lands at a join.
  const parts = Array.from({ length: reps }, () => loop);
  if (fadeFrames) {
    // The last pass gives up its end, cut at a keyframe (one a second, no
    // frame referring across it), to the same frames faded from the lossless run.
    if (fadeFrames % fps || loopFrames - fadeFrames < seamFrames) throw new Error('the fade must be whole seconds, clear of the seam');
    const body = join(work, 'last-body.mp4'), end = join(work, 'last-end.mp4');
    await ffmpeg(['-i', loop, '-map', '0:v', '-c', 'copy', '-frames:v', String(loopFrames - fadeFrames), body]);
    await ffmpeg(['-ss', String((loopFrames - fadeFrames) / fps), '-i', join(work, 'frames.mkv'), '-frames:v', String(fadeFrames),
      '-vf', `${pictureFade(0)},${TO_YUV}`, ...H264, end]);
    parts.splice(-1, 1, body, end);
  }
  writeFileSync(join(work, 'video.txt'), parts.map(f => `file '${f}'`).join('\n'));
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(work, 'video.txt'), '-map', '0:v', '-c', 'copy', join(work, 'long-video.mp4')]);
  const norm = readFileSync(join(work, 'loop-norm.f32'));
  writeFileSync(join(work, 'long.f32'), Buffer.concat(Array.from({ length: reps }, () => norm)));
  const out = join(dir, `${name}-${piece.seconds * reps / 60}min.mp4`);
  await ffmpeg(['-i', join(work, 'long-video.mp4'), ...F32, '-i', join(work, 'long.f32'),
    '-map', '0:v', '-map', '1:a', ...soundFade(piece.seconds * reps), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', out]);
  const joined = probeFrames(out);
  if (joined !== loopFrames * reps) throw new Error(`the hour has ${joined} frames, not ${loopFrames * reps}`);
  report.longForm = { file: shelved(out), frames: joined, fadeOut: piece.fadeOut, loudness: loudness(out) };
  rmSync(join(work, 'long.f32'));
  rmSync(join(work, 'long-video.mp4'));
}

// The seam as the finished loop will play it, before the loop is rendered:
// five seconds up to the loop point, the crossfade, and five seconds after,
// with the loop's own mastered sound. Two Chromes draw the two ends of the run.
async function seamPreview(pages) {
  const T = loopFrames, F = seamFrames, half = 5 * fps;
  const head = join(work, 'preview-head.mkv'), tail = join(work, 'preview-tail.mkv');
  const [firstFrameAt] = await Promise.all([renderSlice(pages[0], 0, F + half, head), renderSlice(pages[1], T - half, T + F, tail)]);
  await collectSound(pages[1], firstFrameAt);
  notePageErrors(pages);
  report.sound = await masterLoop();
  await ffmpeg(['-i', tail, '-i', head,
    ...F32, '-ss', String(piece.seconds - half / fps), '-i', join(work, 'loop-norm.f32'), ...F32, '-t', String(piece.seam + half / fps), '-i', join(work, 'loop-norm.f32'),
    '-filter_complex', [
      '[0:v]split[t0][t1]', '[1:v]split[h0][h1]',
      `[t0]trim=end_frame=${half},setpts=PTS-STARTPTS[before]`,
      `[t1]trim=start_frame=${half},setpts=PTS-STARTPTS[out]`,
      `[h0]trim=end_frame=${F},setpts=PTS-STARTPTS[in]`,
      `[h1]trim=start_frame=${F},setpts=PTS-STARTPTS[after]`,
      `[out][in]xfade=transition=fade:duration=${piece.seam}:offset=0[seam]`,
      `[before][seam][after]concat=n=3:v=1:a=0,${TO_YUV}[v]`, '[2:a][3:a]concat=n=2:v=0:a=1[a]',
    ].join(';'), '-map', '[v]', '-map', '[a]', ...H264, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', join(dir, `${name}-seam-preview.mp4`)]);
  rmSync(head); rmSync(tail);
  console.log(JSON.stringify(report, null, 2));
}

// A continuous run, too long to keep lossless: each Chrome encodes its slice
// as it draws, in segments that are whole files, so a run that stops loses at
// most the segment each was on. The sound comes first, from a Chrome that
// only plays, so nothing found wrong with it costs the hours of frames.
const SEGMENT_SECONDS = 300;
const VIDEO_TIMESCALE = String(fps * 512);
const segmentFile = i => join(work, `segment-${String(i).padStart(3, '0')}.mp4`);
async function renderRun(pages) {
  const perSegment = SEGMENT_SECONDS * fps, count = Math.ceil(renderFrames / perSegment);
  const segments = Array.from({ length: count }, (_, i) => ({ file: segmentFile(i), from: i * perSegment, to: Math.min(renderFrames, (i + 1) * perSegment) }));
  if (!opts.resume) {
    for (const s of segments) rmSync(s.file, { force: true });
    rmSync(join(work, 'sound.json'), { force: true });
  }
  if (piece.sound && !(opts.resume && existsSync(join(work, 'sound.json')))) {
    await openScene(pages[0]);
    await warmup(pages[0]);
    await step(pages[0]);
    const firstFrameAt = await pages[0].evaluate('__pmCapture.seconds');
    for (let k = 1; k < renderFrames; k += fps) await step(pages[0], Math.min(fps, renderFrames - k));
    await collectSound(pages[0], firstFrameAt);
    report.sound = await masterRun();
    writeFileSync(join(work, 'sound.json'), JSON.stringify(report.sound));
  } else if (piece.sound) report.sound = JSON.parse(readFileSync(join(work, 'sound.json'), 'utf8'));

  if (opts['sound-only']) return console.log(JSON.stringify(report, null, 2));

  const fadeFrom = renderFrames - fadeFrames;
  if (fadeFrames && fadeFrom < segments.at(-1).from) throw new Error('the fade must fall within the last segment');

  const todo = segments.filter(s => !existsSync(s.file));
  const started = Date.now();
  const shown = progress(todo.reduce((n, s) => n + s.to - s.from, 0), started);
  await Promise.all(pages.map(async (page, i) => {
    const own = todo.slice(Math.round(todo.length * i / pages.length), Math.round(todo.length * (i + 1) / pages.length));
    if (!own.length) return;
    await openScene(page);
    await warmup(page);
    let k = 0;
    for (const s of own) {
      for (; k < s.from; k++) await step(page);
      const part = s.file.replace('.mp4', '.part.mp4');
      const fades = fadeFrames && s.to > fadeFrom;
      const enc = frameEncoder(part, ['-vf', fades ? `${pictureFade(fadeFrom - s.from)},${TO_YUV}` : TO_YUV, ...H264, '-video_track_timescale', VIDEO_TIMESCALE]);
      for (; k < s.to; k++) {
        await step(page);
        await writeAll(enc.stdin, await shot(page));
        shown();
      }
      await enc.end();
      renameSync(part, s.file);
    }
  }));
  process.stdout.write('\n');
  notePageErrors(pages);
  report.workers = pages.length;
  report.renderMinutes = (Date.now() - started) / 60000;

  const out = join(dir, `${name}-${piece.seconds / 60}min.mp4`);
  writeFileSync(join(work, 'video.txt'), segments.map(s => `file '${s.file}'`).join('\n'));
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(work, 'video.txt'), ...(piece.sound ? ['-i', join(work, 'sound-norm.wav')] : []),
    '-map', '0:v', ...(piece.sound ? ['-map', '1:a', ...soundFade(piece.seconds), '-c:a', 'aac', '-b:a', '320k'] : []), '-c:v', 'copy', '-movflags', '+faststart', out]);
  const frames = probeFrames(out);
  if (frames !== renderFrames) throw new Error(`the run has ${frames} frames, not ${renderFrames}`);
  report.file = shelved(out);
  report.fadeOut = piece.fadeOut;
  if (piece.sound) report.sound.final = loudness(out);
  await contactSheet(out, renderFrames - fadeFrames);
  // From the last frame to the first is no step of a run that plays once.
  const { seamStep, ...steps } = await motion(out);
  report.run = steps;
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

async function render() {
  const pages = await Promise.all(Array.from({ length: opts.stills ? 1 : opts['seam-preview'] ? 2 : opts['sound-only'] ? 1 : opts.workers }, () => launch()));
  try {
    if (opts.stills) {
      await openScene(pages[0]);
      await renderStills(pages[0], opts.stills.split(',').map(Number));
      return;
    }
    if (opts['seam-preview']) return await seamPreview(pages);
    if (!piece.seam) return await renderRun(pages);
    if (!opts['encode-only']) {
      await renderFramesAndSound(pages);
      writeFileSync(join(work, 'render.json'), JSON.stringify(report));
    } else {
      Object.assign(report, JSON.parse(readFileSync(join(work, 'render.json'), 'utf8')));
    }
    if (piece.caption !== undefined) await renderCaption(pages[0], opts.caption ?? piece.caption);
  } finally {
    await Promise.all(pages.map(p => p.close()));
  }
  if (piece.sound) report.sound = await masterLoop();
  await encodeLoop();
  report.loop = await motion(join(dir, `${name}.mp4`));
  if (piece.sound) report.sound.final = loudness(join(dir, `${name}.mp4`));
  await sheets();
  if (piece.repeat) await longForm();
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

if (opts.tile) {
  Object.assign(report, JSON.parse(readFileSync(join(work, 'render.json'), 'utf8')));
  console.log(JSON.stringify(await encodeTile(opts.tile)));
} else {
  await render();
  toShelf();
  // An hour's frames and sound run to many gigabytes, and nothing is cut from
  // them once it is made. The Shorts keep theirs, for captions and tiles.
  if (report.longForm || report.file) rmSync(work, { recursive: true });
}
