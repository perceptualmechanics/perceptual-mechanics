// A tiny web server for the browser tests: it serves the built site (dist/) the
// way DreamHost serves it live, including the Content-Security-Policy header.
//
// Why bother? `vite preview` sends no CSP, so a page can work there and break
// live (it happened on 2026-11-15). Here the policies are read from the same
// .htaccess files the live server uses, so the tests see what visitors see:
//   public/.htaccess                  the site's policy
//   public/euphonia/sheets/.htaccess  the character sheets' own policy
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Pull the policy string out of a line like:  Header set Content-Security-Policy "default-src 'self'; …"
const policy = file => {
  const m = readFileSync(join(ROOT, file), 'utf8').match(/^\s*Header set Content-Security-Policy "([^"]+)"/m);
  if (!m) throw new Error(`${file} has no Content-Security-Policy line`);
  return m[1];
};

// The file types the site ships, so the browser knows what each one is.
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.xml': 'application/xml', '.txt': 'text/plain', '.pdf': 'application/pdf',
};

// Start serving. Port 0 means "any free port", so two runs never collide.
// Resolves to { origin, close }, e.g. origin = 'http://127.0.0.1:53124'.
export function serve(port = 0) {
  const SITE = policy('public/.htaccess'), SHEETS = policy('public/euphonia/sheets/.htaccess');
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    let file = join(ROOT, 'dist', path);
    try {
      if (statSync(file).isDirectory()) file = join(file, 'index.html'); // /euphonia/ → /euphonia/index.html
      statSync(file);
    } catch {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Content-Security-Policy': path.startsWith('/euphonia/sheets/') ? SHEETS : SITE,
      'Cache-Control': 'no-store',
    });
    res.end(readFileSync(file));
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise(done => server.close(done)),
  })));
}
