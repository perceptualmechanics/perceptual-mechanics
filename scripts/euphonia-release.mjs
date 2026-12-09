// Which master the site may ship: the one the book's last release was built
// from, pinned in src/euphonia/euphonia.release.json so a deploy, which
// can't see the master, can still hold every export to it. A deliberate
// step at release (PROCESS.md section 6, step 9), never part of the build:
//   node scripts/euphonia-release.mjs
// It reads the book's stamps (build-stamps.json, beside the master), where
// every generator records the master it read, and where the book's
// tools/tag.py names the release (2026-12-09): the tag and its master, which
// every stamp must name and which is installed here.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MASTER = 'euphonia/Euphonia.md';
export const RELEASE = new URL('../src/euphonia/euphonia.release.json', import.meta.url);
export const STAMPS = 'build-stamps.json';

// The release the stamps name, and its master, which every stamp names; or
// why there isn't one.
export function releasedMaster(stamps) {
  const release = stamps.release;
  if (!release?.tag || !/^[0-9a-f]{64}$/.test(release.master ?? '')) return { error: "the book's stamps name no release; the book's tools/tag.py names one" };
  const named = new Set(Object.values(stamps).map(s => s.sources?.[MASTER]).filter(Boolean));
  if (named.size !== 1) return { error: `the book's stamps name ${named.size} masters, not one; its release isn't finished` };
  if (!named.has(release.master)) return { error: `the book was built from master ${[...named][0].slice(0, 12)}…, not ${release.tag}'s ${release.master.slice(0, 12)}…` };
  return { sha256: release.master, tag: release.tag, at: release.at };
}

// The stamps beside the master a pin or an export names, where this
// machine has them.
export function stampsBeside(master) {
  const path = master && join(dirname(master.replace(/^~(?=\/)/, homedir())), STAMPS);
  return path && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const master = JSON.parse(readFileSync(new URL('../src/euphonia/euphonia.classes.json', import.meta.url), 'utf8')).provenance.master;
  const stamps = stampsBeside(master);
  if (!stamps) throw new Error(`no ${STAMPS} beside ${master}; the release step runs where the book is`);
  const released = releasedMaster(stamps);
  if (released.error) throw new Error(released.error);
  const installed = createHash('sha256').update(readFileSync(master.replace(/^~(?=\/)/, homedir()))).digest('hex');
  if (installed !== released.sha256) throw new Error(`the installed master (${installed.slice(0, 12)}…) isn't the released one (${released.sha256.slice(0, 12)}…); sync the book first`);
  writeFileSync(RELEASE, `${JSON.stringify({ master, sha256: released.sha256, tag: released.tag, released: released.at, from: `${STAMPS}, beside the master` }, null, 2)}\n`);
  console.log(`euphonia.release.json: ${released.tag}, master ${released.sha256.slice(0, 12)}…`);
}
