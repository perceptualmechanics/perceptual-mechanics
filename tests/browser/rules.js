// The site's own data and engine, loaded in Node, for the browser tests to
// compare the page against. A test asks the engine what a build comes to
// (rules(state)), opens the same build in Chrome (link(state)), and checks the
// page shows it. Numbers never get typed into a test; they come from here.
import { readFileSync } from 'node:fs';
import { rulebook, character } from '../../src/euphonia/euphonia.character.js';
import { builderLink, decode } from '../../src/euphonia/euphonia.build.js';
import { openSaves } from '../../src/euphonia/euphonia.saves.js';

// Any of the site's data files by its short name: data('reading') reads
// src/euphonia/euphonia.reading.json.
export const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8'));

// The rulebook the builder builds from: the SRD, the classes, the setting, the
// subclasses and the items, exactly as the page loads them.
export const book = rulebook(data('srd'), data('classes'), data('characters'), data('subclasses'), data('items').data);

// What the engine works out for a build: scores, attacks, gear, choices …
export const rules = state => character(book, state);

// The builder's address for a build: /euphonia/?c=<encoded>#builder
export const link = builderLink;

// A build read back out of a builder link (e.g. a fixture file).
export const stateOf = address => decode(new URLSearchParams(address.split('?')[1].split('#')[0]).get('c'));

// The build on the builder's screen, as the page keeps it on the device: read
// from a copy of the page's storage through the page's own saves.
export async function shownIn(page) {
  const copy = new Map(Object.entries(await page.evaluate(() => ({ ...localStorage }))));
  const store = { getItem: k => copy.get(k) ?? null, setItem: (k, v) => copy.set(k, v), removeItem: k => copy.delete(k) };
  return decode(openSaves(store).shown() ?? '');
}

// Every theme the page offers (The Republic of Letters, Mutapa, …), by id.
export const THEMES = data('themes').themes.map(t => t.id);
