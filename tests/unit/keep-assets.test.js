// The files a deploy carries along for tabs open since before it
// (scripts/keep-assets.mjs).
import { test, expect, onTestFinished } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keepAssets } from '../../scripts/keep-assets.mjs';

const DAY = 24 * 60 * 60 * 1000, START = Date.UTC(2027, 0, 1);

test('the last build\'s files stay a week from when they were left out, and no longer', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kept-'));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  let live = null, n = 0;
  // A deploy on day `day` of a build that has `files`: what the site then serves.
  const deploy = (day, files, days = 7) => {
    const built = join(dir, `build-${n++}`);
    mkdirSync(built);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(built, name), text);
    if (live) keepAssets(live, built, days, START + day * DAY);
    live = built;
    return readdirSync(built).filter(f => f !== 'kept.json').sort();
  };
  deploy(0, { 'builder-old.js': 'old', 'three.js': 'same' });
  const made = new Date(START - DAY);
  utimesSync(join(live, 'builder-old.js'), made, made);
  // A month on, its last day was this one: the week starts now.
  expect(deploy(30, { 'builder-new.js': 'new', 'three.js': 'same' })).toEqual(['builder-new.js', 'builder-old.js', 'three.js']);
  expect(readFileSync(join(live, 'builder-old.js'), 'utf8')).toBe('old');
  expect(statSync(join(live, 'builder-old.js')).mtimeMs).toBe(made.getTime());
  expect(deploy(36, { 'builder-newer.js': 'newer', 'three.js': 'same' })).toEqual(['builder-new.js', 'builder-newer.js', 'builder-old.js', 'three.js']);
  expect(deploy(38, { 'builder-newer.js': 'newer', 'three.js': 'same' })).toEqual(['builder-new.js', 'builder-newer.js', 'three.js']);
  // One that comes back is the build's own again, and has its week afresh.
  expect(deploy(39, { 'builder-new.js': 'again', 'three.js': 'same' })).toEqual(['builder-new.js', 'builder-newer.js', 'three.js']);
  expect(readFileSync(join(live, 'builder-new.js'), 'utf8')).toBe('again');
  expect(deploy(45, { 'three.js': 'same' })).toEqual(['builder-new.js', 'builder-newer.js', 'three.js']);
  // None at all, where something has to come off the server at once.
  expect(deploy(46, { 'four.js': 'next' }, 0)).toEqual(['four.js']);
});
