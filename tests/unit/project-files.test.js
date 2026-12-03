// Unit tests for scripts/project-files.mjs, the folder listing the gates read.
// A gate that listed a folder with readdirSync also read iCloud's "name 2.ext"
// conflict copies and failed the build on a file nobody shipped (2026-11-30,
// and again 2026-12-03 with two stale copies of styles/euphonia.css). The
// listing must hold to what git holds: tracked or new, never ignored.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { projectFiles } from '../../scripts/project-files.mjs';

let dir, root;
const put = (rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
const git = (...args) => execFileSync('git', args, { cwd: dir });

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'project-files-'));
  root = pathToFileURL(dir + '/');
  git('init', '-q');
  // The site keeps this pattern in .git/info/exclude; any ignore source counts.
  put('.git/info/exclude', '* [0-9].*\n');
  put('styles/main.css');
  put('styles/deep/panel.css');
  put('styles/gone.css');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
  put('styles/new.css');        // not yet committed: still the project's
  put('styles/main 2.css');     // an iCloud conflict copy
  rmSync(join(dir, 'styles/gone.css'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('projectFiles', () => {
  test('lists tracked and new files, never an ignored copy or a deleted file', () => {
    expect(projectFiles(root, 'styles/')).toEqual(['main.css', 'new.css']);
  });
  test('goes into subfolders only when asked, with names relative to the folder', () => {
    expect(projectFiles(root, 'styles/', { recursive: true })).toEqual(['deep/panel.css', 'main.css', 'new.css']);
  });
});
