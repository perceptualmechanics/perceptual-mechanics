// Draws Euphonia's tile on the landing (public/euphonia/tile.jpg) from the
// globe itself: the built page in a GPU Chrome, its Globe tab in one theme,
// cropped to a square round the mounted globe. Where the globe stands is
// measured, not chosen: a first picture with the page's ground and the
// Wheel's halos left out is transparent everywhere but the globe and its
// mount, and the opaque pixels' box is the crop.
//   npm run build && node scripts/euphonia-tile.mjs
import { mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { serve } from '../tests/serve.js';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// The theme whose region the globe faces on the tile: Mutapa's turns it to
// Africa and the Indian Ocean, as the page's link preview (og.png) shows it.
const THEME = 'mutapa';
// Large enough that the names, which are sized in rem, come out as fine as
// the coastlines once the picture is brought down to the tile.
const VIEW = 1800;
// The largest the tile is drawn (13rem at 3x, styles/main.css) and the JPEG
// quality, judged by eye against the PNG at that size.
const OUT = 640, QUALITY = 82;

// The opaque pixels' box in an 8-bit RGBA PNG, as Chrome writes them.
function opaqueBox(png) {
  let pos = 8, width, height;
  const idat = [];
  while (pos < png.length) {
    const len = png.readUInt32BE(pos), type = png.toString('ascii', pos + 4, pos + 8);
    if (type === 'IHDR') {
      [width, height] = [png.readUInt32BE(pos + 8), png.readUInt32BE(pos + 12)];
      if (png[pos + 16] !== 8 || png[pos + 17] !== 6) throw new Error('euphonia-tile: expected an 8-bit RGBA PNG');
    }
    if (type === 'IDAT') idat.push(png.subarray(pos + 8, pos + 8 + len));
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * 4;
  const rows = [new Uint8Array(stride), new Uint8Array(stride)];
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = rows[(y + 1) % 2], cur = rows[y % 2];
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? cur[i - 4] : 0, b = prev[i], c = i >= 4 ? prev[i - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      cur[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
    for (let x = 0; x < width; x++) if (cur[x * 4 + 3] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (x1 < 0) throw new Error('euphonia-tile: the globe drew nothing');
  return { x0, y0, x1, y1 };
}

const { origin, close } = await serve();
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: VIEW, height: VIEW, deviceScaleFactor: 1 });
// Motion off, so the globe stands still at its home view and the picture
// doesn't catch the ambient light mid-drift.
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto(`${origin}/euphonia/?theme=${THEME}`, { waitUntil: 'load' });
await page.waitForFunction(() => document.fonts.status === 'loaded');
await new Promise(r => setTimeout(r, 4000));

// The picture first, as the page stands; then the measuring pass, which
// leaves the page half redrawn and so comes last.
const stage = await page.$('#map-figure');
const dir = mkdtempSync(join(tmpdir(), 'euphonia-tile-'));
await stage.screenshot({ path: join(dir, 'stage.png') });

// Through the CSSOM, which the page's Content-Security-Policy allows where a
// stylesheet added to it would be refused.
await page.evaluate(() => {
  const stage = document.getElementById('map-figure');
  for (let el = stage; el; el = el.parentElement) el.style.setProperty('background', 'transparent', 'important');
  // Everything in the stage but the canvases and what holds them, and of the
  // canvases the Wheel's.
  for (const el of stage.querySelectorAll('*')) {
    if (el.matches('.map-ambient') || (el.tagName !== 'CANVAS' && !el.querySelector('canvas'))) el.style.setProperty('visibility', 'hidden', 'important');
  }
});
const box = opaqueBox(await stage.screenshot({ omitBackground: true }));
await browser.close();
await close();

// A square on the globe's centre, as wide as the mount is at its widest.
const side = Math.max(box.x1 - box.x0, box.y1 - box.y0) + 1;
const x = Math.round((box.x0 + box.x1 + 1 - side) / 2), y = Math.round((box.y0 + box.y1 + 1 - side) / 2);
// Cut, scaled and encoded with macOS's own sips; nothing to install.
const sips = (...args) => execFileSync('sips', args, { stdio: 'ignore' });
sips('-c', String(side), String(side), '--cropOffset', String(y), String(x), join(dir, 'stage.png'), '--out', join(dir, 'tile.png'));
sips('-z', String(OUT), String(OUT), '-s', 'format', 'jpeg', '-s', 'formatOptions', String(QUALITY), join(dir, 'tile.png'), '--out', 'public/euphonia/tile.jpg');
rmSync(dir, { recursive: true });
console.log(`public/euphonia/tile.jpg: ${OUT}px, from a ${side}px square round the globe at (${x + side / 2}, ${y + side / 2}) of the stage, in a ${VIEW}px window, theme ${THEME}`);
