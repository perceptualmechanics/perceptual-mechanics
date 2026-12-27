// The engraved pictures as the page needs them: every colour in one is a class
// the theme sets, so none stays behind when the theme changes, and no two
// share an id, since the page may hold the rooftop's and a question's at once.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { projectFiles } from '../../scripts/project-files.mjs';
import { THEMES } from '../../src/euphonia/euphonia.themes.js';

const ROOT = new URL('../../', import.meta.url), DIR = 'src/euphonia/';
const files = ['euphonia.rooftop.svg', ...projectFiles(ROOT, `${DIR}reading/`).map(f => `reading/${f}`)];
const drawing = f => readFileSync(new URL(`${DIR}${f}`, ROOT), 'utf8');
// Each class, the property it sets and the token it sets it to, as the
// stylesheet has them.
const rules = [...readFileSync(new URL('styles/euphonia.css', ROOT), 'utf8').matchAll(/^\.(pic-[\w-]+) \{ ([\w-]+): var\(--(pic-\w+)\); \}$/gm)].map(([, name, property, token]) => ({ name, property, colour: THEMES[0].tokens[token] }));

test('there are thirteen, the rooftop aside, and eight rules to colour them', () => {
  expect([files.length, rules.length]).toEqual([14, 8]);
});

describe.each(files)('%s', f => {
  test('takes every colour from the theme', () => {
    const left = [];
    for (const [tag, attributes] of drawing(f).matchAll(/<\w+([^>]*)>/g)) {
      const classes = /class="([^"]*)"/.exec(attributes)?.[1].split(' ') ?? [];
      for (const [, property, colour] of attributes.matchAll(/\b(fill|stroke|stop-color)="(#\w+)"/g)) {
        if (!rules.some(r => classes.includes(r.name) && r.property === property && r.colour === colour)) left.push(tag.slice(0, 120));
      }
      if (/\bstyle=/.test(attributes)) left.push(tag.slice(0, 120));
    }
    expect(left).toEqual([]);
  });
});

test('no id is used twice, in one or across them', () => {
  const ids = files.flatMap(f => [...drawing(f).matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  expect(ids.length).toBeGreaterThan(14);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
});
