// A character kept, or a link shared, before the book renamed a subclass
// opens with the subclass under its name now.
import { test, expect } from 'vitest';
import { RENAMED, blank, decode, encode } from '../../src/euphonia/euphonia.build.js';
import { book } from '../browser/rules.js';

const pairs = Object.entries(RENAMED).flatMap(([cls, names]) => Object.entries(names).map(([was, now]) => [cls, was, now]));

test.each(pairs)('%s: %s is %s now', (cls, was, now) => {
  const names = book.classNamed(cls).subclasses.map(s => s.name);
  expect(names).toContain(now);
  expect(names).not.toContain(was);
  const kept = encode({ ...blank(), classes: [{ class: cls, level: 3, subclass: was }] });
  expect(decode(kept).classes).toEqual([{ class: cls, level: 3, subclass: now }]);
});

test('another class\'s subclass of the same name is left alone', () => {
  const classes = [{ class: 'Fighter', level: 3, subclass: 'Arms' }];
  expect(decode(encode({ ...blank(), classes })).classes).toEqual(classes);
});
