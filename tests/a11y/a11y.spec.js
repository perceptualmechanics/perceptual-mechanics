// Does any page ship with a WCAG A or AA failure a machine can find? axe, on
// every page of the built site, once the page has settled. Serious and
// critical findings fail; the rest are reported (results.js). An exception is
// made only in a11y-exceptions.json, by rule and page, with its reason, and
// holds only while axe still finds what it excepts.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { PAGES } from './pages.js';
import { FAILING, saveResult } from './results.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const EXCEPTIONS = JSON.parse(readFileSync(new URL('../../a11y-exceptions.json', import.meta.url), 'utf8'));
for (const e of EXCEPTIONS) {
  if (!e.rule || !e.reason || !PAGES.includes(e.page)) throw new Error(`a11y-exceptions.json: ${JSON.stringify(e)} needs a rule, a reason and a page the site ships`);
}

// A scene animates forever, so nothing waits for the network or the canvas to
// go quiet. A scene is up when main.js makes its container focusable, the step
// after the scene builds its controls, and the landing when every tile holds
// its preview. Then a page has settled when its fonts are in and no animation
// with an end is still running, since axe reads colours as they are drawn and
// would measure a fading panel half see-through.
async function settle(page, scene) {
  if (scene) await page.waitForSelector(`#experience-overlay.active[data-scene="${scene}"] #experience-container[tabindex]`);
  else await page.waitForFunction(() => [...document.querySelectorAll('.preview-wrapper[data-scene] .preview-container')].every(tile => tile.childElementCount));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.getAnimations()
    .every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity));
}

// One finding, as a failure prints it: what is wrong, where, and the fix.
const describe = v => [
  `${v.impact}: ${v.help} (${v.id})`,
  ...v.nodes.map(n => `  ${n.target.join(' ')}\n    ${n.html}\n    ${n.failureSummary.replaceAll('\n', '\n    ')}`),
  `  ${v.helpUrl}`,
].join('\n');

for (const address of PAGES) {
  test(address, async ({ page }) => {
    await page.goto(address, { waitUntil: 'load' });
    await settle(page, address.split('#')[1]);
    const { violations, incomplete } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const excepted = EXCEPTIONS.filter(e => e.page === address);
    for (const v of violations) v.exception = excepted.find(e => e.rule === v.id)?.reason;
    saveResult({ page: address, violations, incomplete });
    const failing = violations.filter(v => FAILING.includes(v.impact) && !v.exception);
    expect(failing.length, `${address} has ${failing.length} serious or critical accessibility failure(s):\n\n${failing.map(describe).join('\n\n')}\n`).toBe(0);
    const stale = excepted.map(e => e.rule).filter(rule => !violations.some(v => v.id === rule));
    expect(stale, `a11y-exceptions.json excepts what ${address} no longer has; remove it`).toEqual([]);
  });
}
