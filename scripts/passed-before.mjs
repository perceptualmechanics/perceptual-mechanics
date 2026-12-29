// Has every check already passed on this very commit, and on this very build?
// Then the deploy needn't run them again: a branch checked in full and merged
// as it stands is the same commit. Prints passed=true or passed=false for the
// workflow (.github/workflows/deploy.yml); any doubt, or any error, is false,
// and the checks run.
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

// Every job but the deploy, which only main runs, must have run and passed: a
// skipped one checked nothing.
const allPassed = run => {
  const jobs = api(`actions/runs/${run.id}/jobs?per_page=100`).jobs.filter(j => j.name !== 'deploy');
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

let passed = false;
try {
  const runs = api(`actions/runs?head_sha=${sha}&event=push&status=success&per_page=100`).workflow_runs
    .filter(r => r.head_sha === sha && r.path === WORKFLOW);
  const run = runs.find(r => allPassed(r) && sameBuild(r));
  passed = Boolean(run);
  console.error(run ? `Every check passed on this commit and this build: ${run.html_url}` : 'No earlier run passed every check on this commit and this build.');
} catch (e) {
  console.error(`Couldn't tell, so the checks run: ${e.message}`);
}
console.log(`passed=${passed}`);
