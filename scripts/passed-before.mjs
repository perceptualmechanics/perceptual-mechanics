// Has every check already passed on this very commit, and on this very build?
// Then the deploy needn't run them again: a branch checked in full and merged
// as it stands is the same commit. And if not, is it only stylesheets away from
// a commit that did pass? Then it goes live ahead of its checks. Prints
// passed=true|false and styles=true|false for the workflow
// (.github/workflows/deploy.yml); any doubt, or any error, is false, and the
// checks come first.
//
//   Run:  GITHUB_REPOSITORY=owner/repo GITHUB_SHA=<commit> node scripts/passed-before.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha } = process.env;
const WORKFLOW = '.github/workflows/deploy.yml';
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const api = path => JSON.parse(gh('api', `repos/${repo}/${path}`));

// Every job but the deploys, which only main runs, must have run and passed: a
// skipped one checked nothing.
const allPassed = run => {
  const jobs = api(`actions/runs/${run.id}/jobs?per_page=100`).jobs.filter(j => !j.name.startsWith('deploy'));
  return ['build', 'browser-tests', 'a11y'].every(name => jobs.some(j => j.name.split(' ')[0] === name))
    && jobs.every(j => j.conclusion === 'success');
};

// The checksum of every file that run built and checked, against this build's.
const sameBuild = run => {
  const dir = mkdtempSync(join(tmpdir(), 'passed-'));
  try {
    gh('run', 'download', String(run.id), '--repo', repo, '--name', 'dist', '--dir', dir);
    return readFileSync(join(dir, 'dist.sha256')).equals(readFileSync('dist.sha256'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

// Everything since the latest commit under this one to pass every check, whoever
// pushed it, so a stylesheet can't carry out code that is still being checked.
const onlyStyles = () => {
  const runs = api('actions/runs?event=push&status=success&per_page=30').workflow_runs.filter(r => r.head_sha !== sha && r.path === WORKFLOW);
  for (const run of runs) {
    if (!allPassed(run)) continue;
    const { status, files } = api(`compare/${run.head_sha}...${sha}`);
    if (status !== 'ahead') continue;
    console.error(`Since ${run.head_sha.slice(0, 8)}, which passed every check: ${files.map(f => f.filename).join(', ')}`);
    return files.length > 0 && files.every(f => f.status === 'modified' && f.filename.endsWith('.css'));
  }
  return false;
};

let passed = false, styles = false;
try {
  const runs = api(`actions/runs?head_sha=${sha}&event=push&status=success&per_page=100`).workflow_runs
    .filter(r => r.head_sha === sha && r.path === WORKFLOW);
  const run = runs.find(r => allPassed(r) && sameBuild(r));
  passed = Boolean(run);
  console.error(run ? `Every check passed on this commit and this build: ${run.html_url}` : 'No earlier run passed every check on this commit and this build.');
  styles = !passed && onlyStyles();
} catch (e) {
  console.error(`Couldn't tell, so the checks run: ${e.message}`);
}
console.log(`passed=${passed}\nstyles=${styles}`);
