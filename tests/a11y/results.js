// What a run leaves in a11y-results/: one JSON file of axe's findings a page,
// and summary.md, the whole run on one screen. CI keeps the folder and shows
// the summary on the run's page.
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DIR = resolve(import.meta.dirname, '../../a11y-results');
const PAGES_DIR = resolve(DIR, 'pages');

// The severities that fail a page; axe's others are reported.
export const FAILING = ['serious', 'critical'];

export function saveResult(result) {
  const name = result.page.replace(/[^\w-]+/g, '_');
  writeFileSync(resolve(PAGES_DIR, `${name}.json`), JSON.stringify(result, null, 2));
}

const list = (title, findings) => (findings.length
  ? `## ${title}\n\n${findings.map(({ page, v, reason }) => `- \`${page}\` **${v.id}** (${v.impact}): ${v.help}. ${reason ? `Excepted: ${reason}` : `[How to fix it](${v.helpUrl})`}\n${v.nodes.map(n => `  - \`${n.target.join(' ')}\``).join('\n')}`).join('\n')}\n`
  : '');

function summary() {
  const results = readdirSync(PAGES_DIR).map(f => JSON.parse(readFileSync(resolve(PAGES_DIR, f), 'utf8')));
  const all = results.flatMap(({ page, violations }) => violations.map(v => ({ page, v, reason: v.exception })));
  const fails = f => FAILING.includes(f.v.impact);
  const failing = all.filter(f => fails(f) && !f.reason), reported = all.filter(f => !fails(f)), excepted = all.filter(f => fails(f) && f.reason);
  const unsure = results.filter(r => r.incomplete.length).length;
  return [
    '# Accessibility checks\n',
    `axe scanned ${results.length} pages: ${failing.length} serious or critical, ${reported.length} moderate or minor, ${excepted.length} excepted.`,
    `On ${unsure} of them axe also met something it couldn't decide, most often whether some text has contrast enough; those are under \`incomplete\` in the page's JSON.\n`,
    list('Failing', failing),
    list('Reported, not failing', reported),
    list('Excepted in a11y-exceptions.json', excepted),
  ].join('\n');
}

// Playwright's global setup: clears the last run's results, and returns what
// to do once every page is scanned.
export default function setup() {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(PAGES_DIR, { recursive: true });
  return () => {
    const text = summary();
    writeFileSync(resolve(DIR, 'summary.md'), text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  };
}
