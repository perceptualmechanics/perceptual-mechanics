// A headless Chrome on the GPU, driven over the DevTools protocol: just what
// the capture needs, a page to load, evaluate in and photograph.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'pm-capture-'));
  const proc = spawn(CHROME, [
    // Port 0: Chrome picks a free one and names it in the profile, so captures
    // can run side by side.
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--use-angle=metal', '--hide-scrollbars', '--mute-audio', '--no-first-run',
    // A capture runs for hours unseen: nothing of it may be throttled.
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', 'about:blank',
  ], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(100);
    let port;
    try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { continue; }
    target = await fetch(`http://127.0.0.1:${port}/json/new`, { method: 'PUT' }).then(r => r.json()).catch(() => null);
  }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const pending = new Map();
  const listeners = new Set();
  let nextId = 1;
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data ?? ''}`)); else resolve(msg.result);
    } else if (msg.method) for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  // Evaluates `expression` in the page and returns its value, awaiting a promise.
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  };
  const errors = [];
  listeners.add(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  return {
    send, evaluate, errors, sleep,
    async navigate(url) {
      const loaded = new Promise(resolve => {
        const fn = m => { if (m.method === 'Page.loadEventFired') { listeners.delete(fn); resolve(); } };
        listeners.add(fn);
      });
      await send('Page.navigate', { url });
      await loaded;
    },
    async close() {
      ws.close();
      proc.kill();
      await new Promise(r => proc.once('exit', r));
      rmSync(profile, { recursive: true, force: true });
    },
  };
}
