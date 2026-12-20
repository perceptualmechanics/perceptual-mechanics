// The measures a Mhizha's Sealed Art hands over set, "with properties of your
// choice": a dropdown for each, offering the feature's own table, and the
// choice on the sheet. The build is the Revelator fixture made a level 20
// Mhizha, its measures not yet chosen; the engine in Node says what the page
// should offer.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { open, axe, DESKTOP } from './page.js';
import { rules as rulesFor, stateOf, link, shownIn } from './rules.js';

const fixture = stateOf(readFileSync(new URL('../fixtures/revelator-20.url', import.meta.url), 'utf8').trim());
const state = { ...fixture, classes: [{ class: 'Mhizha', level: 20, subclass: 'Gunner' }], measures: {} };
const choice = rulesFor(state).measureChoices[0];

describe('the Sealed Art\'s measures', () => {
  let page, close;
  beforeAll(async () => {
    ({ page, close } = await open(link(state), DESKTOP));
    await page.waitForSelector('select[data-key^="measures-"]');
  });
  afterAll(() => close());
  const inPage = (fn, ...args) => page.evaluate(fn, ...args);

  test('the engine finds the choice in the book: two measures, eight properties', () => {
    expect(choice).toBeDefined();
    expect(choice.count).toBe(2);
    expect(choice.offered.length).toBe(8);
  });

  test('a dropdown for each measure, offering every property, and the choice asked for', async () => {
    const got = await inPage(() => [...document.querySelectorAll('select[data-key^="measures-"]')].map(s => [...s.options].slice(1).map(o => o.value)));
    expect(got).toEqual(Array.from({ length: choice.count }, () => choice.offered.map(p => p.name)));
    expect(await inPage(() => document.querySelector('select[data-key^="measures-"]').closest('fieldset').textContent)).toContain('Choose the property of each');
  });

  test('two measures can share a property, and the sheet and the saved build keep both', async () => {
    const [first, second] = await page.$$('select[data-key^="measures-"]');
    await first.select(choice.offered[0].name);
    await second.select(choice.offered[0].name);
    await page.waitForFunction(label => [...document.querySelectorAll('.sheet li')].some(li => li.textContent.startsWith(label)), {}, choice.label);
    const line = await inPage(label => [...document.querySelectorAll('.sheet li')].find(li => li.textContent.startsWith(label)).textContent, choice.label);
    expect(line).toBe(`${choice.label}: measures of ${choice.offered[0].name} and ${choice.offered[0].name}`);
    expect((await shownIn(page)).measures[choice.key]).toEqual([choice.offered[0].name, choice.offered[0].name]);
    expect(await inPage(() => document.querySelector('select[data-key^="measures-"]').closest('fieldset').textContent)).not.toContain('Choose the property of each');
  });

  test('the form has no accessibility violations', async () => {
    expect(await axe(page, '.builder')).toEqual([]);
  });
});
