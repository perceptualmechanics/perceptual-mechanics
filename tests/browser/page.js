// Shared helpers for the browser tests: open a page at a phone or desktop
// size, collect any script errors it throws, and run axe (the accessibility
// checker) on part of it.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { inject } from 'vitest';
import puppeteer from 'puppeteer-core';

// The two widths every page is checked at: a phone and a laptop.
export const PHONE = { width: 375, height: 812, isMobile: true, hasTouch: true };
export const DESKTOP = { width: 1280, height: 900 };

// axe-core's browser script, read from node_modules so it's the pinned version.
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

// Open `path` (e.g. '/euphonia/?c=…#builder') on the test server at `size`.
// Returns { page, errors, close }: `errors` fills with any uncaught script
// error, so a test can end with expect(errors).toEqual([]).
export async function open(path, size) {
  const chrome = await puppeteer.connect({ browserWSEndpoint: inject('chrome') });
  const page = await chrome.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ deviceScaleFactor: 1, ...size });
  await page.goto(inject('origin') + path, { waitUntil: 'networkidle0' });
  return { page, errors, close: async () => { await page.close(); await chrome.disconnect(); } };
}

// Run axe on everything inside `selector` and return its violations as short
// strings ("rule-id: how many: where"), so a failure says what and where.
export async function axe(page, selector) {
  await page.evaluate(AXE);
  return page.evaluate(sel => window.axe.run(document.querySelector(sel), { resultTypes: ['violations'] })
    .then(r => r.violations.map(v => `${v.id}: ${v.nodes.length}: ${v.nodes[0].target.join(' ')}`)), selector);
}
