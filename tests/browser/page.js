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
//
// Each page opens in its own browser context, which is like a fresh private
// window: no saved characters, no remembered theme, nothing left over from
// another test. Closing the page throws the whole context away. `storage`
// puts entries in localStorage before the page's own scripts run, on every
// load of the tab, as if an earlier visit had left them.
//
// It waits only for the load event: the page's own scripts have run by then,
// and every test then waits for the state it checks. (Waiting for the network
// to go quiet as well cost at least half a second an open.)
//
// Each test's connection attaches only to its own context's targets. By
// default a connection attaches to every page in the browser, and when it
// detaches Chrome clears the emulation it may have touched there: under a
// full run, other tests' comings and goings reset a page's emulated print
// medium mid-test. `before` is a function run in the page ahead of its own
// scripts, on every load.
export async function open(path, size, { media = [], storage = {}, before } = {}) {
  let mine;
  const chrome = await puppeteer.connect({ browserWSEndpoint: inject('chrome'), targetFilter: t => t.type() === 'browser' || (mine !== undefined && t.browserContext()?.id === mine) });
  const context = await chrome.createBrowserContext();
  mine = context.id;
  const page = await context.newPage();
  // Media features to pretend, e.g. [{ name: 'prefers-reduced-motion', value: 'reduce' }].
  if (media.length) await page.emulateMediaFeatures(media);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ deviceScaleFactor: 1, ...size });
  // A click scrolls to what is off the screen, but not to what lies under a
  // phone's tabs, where it would press a tab; a reader scrolls it clear first.
  // It is aimed before it is pressed, and on a slow machine what it was aimed
  // at can slide away between (a panel coming in), so that comes to rest first.
  const click = page.click.bind(page);
  page.click = async (selector, options) => {
    await page.waitForFunction(atRest, {}, selector, true);
    await page.$eval(selector, el => {
      const bar = document.querySelector('.euphonia-tabs');
      if (!bar || bar.contains(el) || getComputedStyle(bar).position !== 'fixed') return;
      if (el.getBoundingClientRect().bottom > bar.getBoundingClientRect().top) el.scrollIntoView({ block: 'center' });
    });
    return click(selector, options);
  };
  if (Object.keys(storage).length) await page.evaluateOnNewDocument(entries => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storage);
  if (before) await page.evaluateOnNewDocument(before);
  await page.goto(inject('origin') + path, { waitUntil: 'load' });
  return { page, errors, close: async () => { await context.close(); await chrome.disconnect(); } };
}

// Run axe on everything inside `selector` and return its violations as short
// strings ("rule-id: how many: where"), so a failure says what and where.
export async function axe(page, selector) {
  await page.evaluate(AXE);
  return page.evaluate(sel => window.axe.run(document.querySelector(sel), { resultTypes: ['violations'] })
    .then(r => r.violations.map(v => `${v.id}: ${v.nodes.length}: ${v.nodes[0].target.join(' ')}`)), selector);
}

// Run in the page: whether `selector` and what it stands in (`around`), or
// everything inside it, has stopped moving. Endless animations never finish, so
// they're left to run.
const atRest = (selector, around) => {
  const el = document.querySelector(selector), moves = around ? [] : el.getAnimations({ subtree: true });
  if (around) for (let e = el; e; e = e.parentElement) moves.push(...e.getAnimations());
  return moves.every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity);
};

// Wait until nothing inside `selector` is moving: axe reads colours as they
// are drawn, so a panel still sliding in or a page still fading would be
// measured half see-through.
export const still = (page, selector) => page.waitForFunction(atRest, {}, selector, false);
