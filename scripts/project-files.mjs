import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The files in the folder `dir` (relative to `root`, ending in "/") that
// belong to the project, as git sees them: tracked, or new and not ignored.
// A gate that lists a folder this way checks what a fresh checkout holds,
// never iCloud's "name 2.ext" conflict copies (ignored by .git/info/exclude)
// or anything else the project doesn't own. Like readdirSync, names come back
// relative to `dir`, and only its own files unless `recursive`; unlike it,
// sorted, and only files present on disk (a tracked file deleted in the
// working tree is gone for the build too).
export function projectFiles(root, dir, { recursive = false } = {}) {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', '--', dir],
    { cwd: fileURLToPath(root), encoding: 'utf8' });
  return out.split('\0')
    .filter(rel => rel.startsWith(dir) && existsSync(new URL(rel, root)))
    .map(rel => rel.slice(dir.length))
    .filter(name => recursive || !name.includes('/'))
    .sort();
}
