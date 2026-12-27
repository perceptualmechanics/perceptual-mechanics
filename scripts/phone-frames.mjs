// Frame times from a real phone. Serves the built site (dist/) to the local
// network under the live site's Content-Security-Policy, with a timer added
// to every page, and prints a line a second for each way it was used: a
// finger down (drag) or up (rest). Safari paints a canvas its own way, so
// timing Chrome and Firefox says nothing about an iPhone.
//
//   npm run build && node scripts/phone-frames.mjs [port]
//
// Then open the address it prints on a phone on the same Wi-Fi. It answers
// anyone on the network while it runs: stop it when done (Ctrl-C).
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = realpathSync(fileURLToPath(new URL('../dist', import.meta.url))), PORT = Number(process.argv[2] ?? 4187);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf' };
// The live policy, less the one line that would send a phone to https here.
const POLICY = readFileSync(join(ROOT, '.htaccess'), 'utf8').match(/Header (?:always )?set Content-Security-Policy "([^"]+)"/)[1].replace(/;? *upgrade-insecure-requests/, '');

// Runs in the page, before its own scripts: each frame's gap, and the time
// its animation callbacks took, sent home once a second.
function timer() {
  const own = requestAnimationFrame.bind(window), seen = { drag: [], rest: [] };
  let down = false, last = 0, script = 0;
  for (const [types, is] of [[['pointerdown', 'touchstart'], true], [['pointerup', 'touchend', 'touchcancel'], false]]) for (const type of types) addEventListener(type, () => { down = is; }, { capture: true, passive: true });
  window.requestAnimationFrame = f => own(t => { const began = performance.now(); f(t); script += performance.now() - began; });
  own(function frame(t) {
    if (last) seen[down ? 'drag' : 'rest'].push({ gap: t - last, script });
    script = 0; last = t; own(frame);
  });
  const at = (list, key, share) => list.map(x => x[key]).sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))].toFixed(1);
  setInterval(() => {
    for (const [how, list] of Object.entries(seen)) {
      // A handful of frames either side of a touch say nothing.
      if (list.length > 5) navigator.sendBeacon(`/frames?${new URLSearchParams({ how, page: location.pathname + location.hash, pressed: [...document.querySelectorAll('[aria-pressed=true]')].map(b => b.textContent.trim()).join(', '), frames: list.length, median: at(list, 'gap', 0.5), p95: at(list, 'gap', 0.95), worst: at(list, 'gap', 1), script: at(list, 'script', 0.5), 'script p95': at(list, 'script', 0.95), window: `${innerWidth}x${innerHeight}@${devicePixelRatio}` })}`);
      list.length = 0;
    }
  }, 1000);
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://phone'), none = () => { res.writeHead(404); res.end('Not here'); };
  if (url.pathname === '/frames') {
    console.log([...url.searchParams].map(([k, v]) => `${k} ${v}`).join(' · '));
    res.writeHead(204); res.end();
    return;
  }
  const headers = type => ({ 'content-type': type, 'content-security-policy': POLICY, 'cache-control': 'no-store' });
  if (url.pathname === '/frames.js') { res.writeHead(200, headers(TYPES['.js'])); res.end(`(${timer})();`); return; }
  let file;
  try {
    file = join(ROOT, normalize(`/${decodeURIComponent(url.pathname)}`));
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    file = realpathSync(file);
  } catch { none(); return; }
  if (!file.startsWith(ROOT + sep) || file.split(sep).pop().startsWith('.')) { none(); return; }
  res.writeHead(200, headers(TYPES[extname(file)] ?? 'application/octet-stream'));
  if (extname(file) === '.html') res.end(readFileSync(file, 'utf8').replace('<head>', '<head><script src="/frames.js"></script>'));
  else createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`http://${hostname()}:${PORT}/`));
