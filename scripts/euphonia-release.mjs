// Which master the site may ship: the one the book's last release was built
// from, pinned in src/euphonia/euphonia.release.json so a deploy, which
// can't see the master, can still hold every export to it. A deliberate
// step at release (the book's PROCESS.md section 6, step 4), never part of the build:
//   node scripts/euphonia-release.mjs
// It reads the book's stamps (build-stamps.json), where every generator
// records the master it read, and where the book's tools/tag.py names the
// release (2026-12-09): the tag and its master, which every stamp must name.
// It runs in the book's checkout on the commit that holds the release and
// its Drive stamps, and pins that commit, which every later read goes
// through (bookFile): the checkout's own files move on with every edit.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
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

const bookGit = (master, ...args) => {
  const dir = master && dirname(master.replace(/^~(?=\/)/, homedir()));
  if (!dir || !existsSync(dir)) return null;
  try { return execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }); } catch { return null; }
};

// A file of the book as `commit` holds it, read in the checkout the master
// is in (the folder beside the master is the book's); null where this
// machine hasn't the checkout or the commit, as on the deploy.
export const bookFile = (master, commit, file) => commit ? bookGit(master, 'show', `${commit}:./${file}`) : null;

// The stamps of the commit a pin names, or of another commit of the book.
export function stampsAt(master, commit) {
  const file = bookFile(master, commit, STAMPS);
  return file && JSON.parse(file);
}

const sha256 = buf => createHash('sha256').update(buf).digest('hex');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const master = JSON.parse(readFileSync(new URL('../src/euphonia/euphonia.classes.json', import.meta.url), 'utf8')).provenance.master;
  const commit = bookGit(master, 'rev-parse', 'HEAD')?.toString().trim();
  if (!commit) throw new Error(`${master} isn't in a checkout of the book on this machine; the release step runs where the book is`);
  const stamps = stampsAt(master, commit);
  if (!stamps) throw new Error(`no ${STAMPS} at ${commit.slice(0, 12)}; the release step runs on the commit that holds the release`);
  const released = releasedMaster(stamps);
  if (released.error) throw new Error(released.error);
  // The export read the checkout's master, and the pin holds the export to
  // the commit's: both must be the released one.
  const committed = sha256(bookFile(master, commit, 'Euphonia.md')), exported = sha256(readFileSync(master.replace(/^~(?=\/)/, homedir())));
  if (committed !== released.sha256 || exported !== released.sha256) throw new Error(`the master at ${commit.slice(0, 12)} (${committed.slice(0, 12)}…) or in the checkout (${exported.slice(0, 12)}…) isn't ${released.tag}'s (${released.sha256.slice(0, 12)}…); check out the release first`);
  writeFileSync(RELEASE, `${JSON.stringify({ master, commit, sha256: released.sha256, tag: released.tag, released: released.at, from: `${STAMPS} at ${commit.slice(0, 12)}` }, null, 2)}\n`);
  console.log(`euphonia.release.json: ${released.tag}, master ${released.sha256.slice(0, 12)}…, commit ${commit.slice(0, 12)}`);
}
