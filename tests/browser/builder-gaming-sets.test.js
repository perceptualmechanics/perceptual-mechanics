// The builder's Gaming Set menu: every kind of game in the book's Games of
// 1668 offered as a group, the kind first and the names it also goes by
// beneath it, each with its people; picking one puts that name on the sheet.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { data, rules, link } from './rules.js';

const games = data('characters').data.gaming_sets;
// One of the Reading's people whose build chooses a Gaming Set, and that
// choice as the engine labels it.
const person = data('reading').data.roster.find(p => Object.values(p.build.tools ?? {}).flat().some(t => t.startsWith('Gaming Set (')));
const choice = rules(person.build).toolChoices.find(c => c.chosen.some(t => t.startsWith('Gaming Set (')));
// A name a kind also goes by, with its people, to pick.
const kind = games.kinds.find(k => k.also.some(a => a.people)), also = kind.also.find(a => a.people);
// Found by its key: a class's skills and tools may share its label.
const FIELD = `document.querySelector(${JSON.stringify(`[data-key="tools-${choice.key}-change"]`)})?.closest('fieldset')`;

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the Gaming Set menu on a %s', (_, size) => {
  let page, errors, close;
  beforeAll(async () => {
    ({ page, errors, close } = await open(link(person.build), size));
    await page.waitForFunction(`Boolean(${FIELD})`);
    await page.evaluate(`${FIELD}.querySelector('.b-picked button').click()`);
  });
  afterAll(() => close());

  test('every kind of game is a group, with its other names under it', async () => {
    const menu = await page.evaluate(`[...${FIELD}.querySelectorAll('select optgroup')].map(g => [g.label, [...g.querySelectorAll('option')].map(o => o.textContent)])`);
    const groups = Object.fromEntries(menu);
    for (const k of games.kinds) expect(Object.keys(groups)).toContain(`Gaming Sets: ${k.name}`);
    expect(groups[`Gaming Sets: ${kind.name}`]).toContain(`${also.name} (${also.people})`);
  });

  test('picking a name puts it on the sheet as named', async () => {
    await page.select(`[data-key="tools-${choice.key}-0"]`, `Gaming Set (${also.name})`);
    await page.waitForFunction(name => document.querySelector('#character-builder .sheet').textContent.includes(name), {}, `Gaming Set (${also.name})`);
  });

  test('axe finds no problems', async () => expect(await axe(page, 'body')).toEqual([]));
  test('no script errors', () => expect(errors).toEqual([]));
});
