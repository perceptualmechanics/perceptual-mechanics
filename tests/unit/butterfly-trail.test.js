// Unit tests for the Butterfly's trails (src/scenes/butterfly/butterfly.trail.js).
// A trail keeps its newest points in a ring and is drawn as one line strip,
// so what's drawn must be the points in the order they came, with no step
// from the newest back to the oldest, however often the ring has wrapped.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { ringTrail, pushPoint, trailWindow, trailWrites } from '../../src/scenes/butterfly/butterfly.trail.js';

// A ring of 10 fed points along the x axis, one unit apart: x is the
// point's number, so a drawn strip must read k, k+1, k+2, … to its newest.
const N = 10;
const fed = total => {
  const t = ringTrail(N);
  for (let k = 0; k < total; k++) pushPoint(t, k, 0, 0, 1, 1, 1);
  return t;
};
const drawn = t => {
  const [start, count] = trailWindow(t);
  return Array.from({ length: count }, (_, i) => t.posArray[(start + i) * 3]);
};
const run = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);

describe('the Butterfly\'s trail', () => {
  test('before the ring fills, it draws every point in order', () => {
    expect(drawn(fed(7))).toEqual(run(0, 7));
  });

  test('once it wraps, it draws the newest n in order, never joining newest to oldest', () => {
    for (const total of [N, N + 1, N + 6, 2 * N, 3 * N + 4]) expect(drawn(fed(total))).toEqual(run(total - N, total));
  });

  test('it sends only the slots just written, in both copies', () => {
    const t = fed(N + 6);
    for (let k = 0; k < 5; k++) pushPoint(t, N + 6 + k, 0, 0, 1, 1, 1);
    // Five points from slot 6 run 6–9, then wrap to 0: the same in the copy at 10.
    expect(trailWrites(t, 5)).toEqual([[18, 12], [0, 3], [48, 12], [30, 3]]);
    expect(trailWrites(t, N)).toEqual([]);
  });
});
