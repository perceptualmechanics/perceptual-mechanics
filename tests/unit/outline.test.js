// Unit tests for a wide line filled as its stroke's outline
// (src/euphonia/euphonia.outline.js). The outline must be the canvas's own
// stroke: half the width either side, square ends, mitred turns.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { describe, test, expect } from 'vitest';
import { newRuns, addPoint, fillOutline } from '../../src/euphonia/euphonia.outline.js';

// A canvas that records the outline it is given, one list of points per
// subpath, and what it filled with.
function recorder(lineWidth) {
  const paths = [];
  return {
    paths, lineWidth, strokeStyle: 'ink', fillStyle: 'paper', filledWith: null,
    beginPath() {}, closePath() {},
    moveTo(x, y) { paths.push([[x, y]]); },
    lineTo(x, y) { paths.at(-1).push([x, y]); },
    fill() { this.filledWith = this.fillStyle; },
  };
}
const outlineOf = (points, width) => {
  const r = newRuns(), c = recorder(width);
  points.forEach(([x, y], i) => addPoint(r, x, y, i === 0));
  fillOutline(c, r);
  return c;
};
const near = (got, want) => got.forEach(([x, y], i) => { expect(x).toBeCloseTo(want[i][0], 9); expect(y).toBeCloseTo(want[i][1], 9); });

describe('a wide line, filled as its outline', () => {
  test('a straight line is the rectangle its stroke covers, square at the ends', () => {
    const c = outlineOf([[0, 0], [10, 0], [20, 0]], 4);
    near(c.paths[0], [[0, 2], [10, 2], [20, 2], [20, -2], [10, -2], [0, -2]]);
  });

  test('a right-angle turn is mitred: the outer corner a half-width out on both sides', () => {
    const c = outlineOf([[0, 0], [10, 0], [10, 10]], 2);
    near(c.paths[0], [[0, 1], [9, 1], [9, 10], [11, 10], [11, -1], [0, -1]]);
  });

  test('it fills in the stroke\'s colour and leaves the fill colour as it was', () => {
    const c = outlineOf([[0, 0], [5, 5]], 3);
    expect([c.filledWith, c.fillStyle]).toEqual(['ink', 'paper']);
  });

  test('a point repeated adds no turn', () => {
    const c = outlineOf([[0, 0], [10, 0], [10, 0], [20, 0]], 2);
    expect(c.paths[0]).toHaveLength(6);
  });
});
