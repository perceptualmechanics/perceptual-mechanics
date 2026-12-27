// The workshop's reader (scripts/workshop.js): an entry it can't set as
// written has to stop the build, not reach the page half-converted.
import { describe, test, expect } from 'vitest';
import { entryName, parseEntry, jpegSize } from '../../scripts/workshop.js';
import { inline, plain } from '../../src/euphonia/euphonia.markdown.js';

const entry = (...body) => ['# A title', 'By Scott Cohen · 1 January 2027', 'The opening line.', ...body].join('\n\n');

describe('an entry', () => {
  test('has its number and address from its file name', () => {
    expect(entryName('02-grand-tournament.md')).toEqual({ number: 2, slug: 'grand-tournament' });
    expect(() => entryName('grand-tournament.md')).toThrow(/is named/);
  });
  test('gives its title, date and opening line', () => {
    expect(parseEntry(entry(), 'x')).toMatchObject({ title: 'A title', by: 'By Scott Cohen · 1 January 2027', date: '1 January 2027', iso: '2027-01-01', opening: 'The opening line.' });
  });
  test('sets headings, rules, lists and tables', () => {
    const { html } = parseEntry(entry('## One', '- a\n- b', '| A | B |\n| --- | --- |\n| 1 | 2 |', '---'), 'x');
    for (const part of ['<h2>One</h2>', '<ul><li>a</li><li>b</li></ul>', '<td>1</td>', '<hr>']) expect(html).toContain(part);
  });
  test.each([
    ['no title', 'A title\n\nBy Scott Cohen · 1 January 2027\n\nWords.', /title line/],
    ['no date', '# A title\n\nBy Scott Cohen\n\nWords.', /byline/],
    ['a date that is none', '# A title\n\nBy Scott Cohen · 41 January 2027\n\nWords.', /byline/],
    ['nothing after the byline', '# A title\n\nBy Scott Cohen · 1 January 2027', /opening line/],
    ['a deeper heading', entry('### Three'), /don't render/],
    ['a numbered list', entry('1. One\n2. Two'), /don't render/],
    ['code', entry('Run `this`.'), /don't render/],
    ['a link that goes nowhere the pages can', entry('See [this](other.md).'), /don't render/],
    ['a picture that is not there', entry('![A cat](cat.jpg)'), /isn't a JPEG/],
  ])('with %s stops the build', (_, md, why) => expect(() => parseEntry(md, 'x')).toThrow(why));
});

test('a link with words keeps its address, and a bare one still works', () => {
  expect(inline('See [the duels](https://example.com/a) and https://example.com/b.'))
    .toBe('See <a href="https://example.com/a">the duels</a> and <a href="https://example.com/b">https://example.com/b</a>.');
  expect(plain('See [the *duels*](https://example.com/a).')).toBe('See the duels.');
});

test('a file that is not a JPEG has no size', () => expect(jpegSize(Buffer.from('not a picture'))).toBe(null));
