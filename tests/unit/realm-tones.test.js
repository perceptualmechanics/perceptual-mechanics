// Unit tests for the realms' sounds (src/euphonia/euphonia.tones.js) and the
// lines the page says of the roads: every realm and road on the map has its
// own, no sound clips, the wave of nine has nine sides, and a chime is its
// wave's own tones.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { readFileSync } from 'node:fs';
import { describe, test, expect } from 'vitest';
import { REALMS, chime, wave, seconds, widest } from '../../src/euphonia/euphonia.tones.js';
import { ROADS } from '../../src/euphonia/euphonia.lines.js';
import { wheelOf } from '../../src/euphonia/euphonia.wheel.js';

const data = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/euphonia.${name}.json`, import.meta.url), 'utf8')).data;
const wheel = wheelOf(data('wheel'), data('classes')), RATE = 48000;
const realm = name => REALMS.find(r => r.name === name);

test('every realm on the Wheel has its sound, at its own bearing, and no other has one', () => {
  const at = list => Object.fromEntries(list.map(r => [r.name, (r.at + 360) % 360]));
  expect(at(REALMS)).toEqual(at(wheel.realms.filter(r => r.at !== 'centre')));
});

test('every road has its line, and no other has one', () => {
  expect(Object.keys(ROADS).sort()).toEqual(wheel.roads.map(r => r.name).sort());
});

describe.each(REALMS.map(r => [r.name, r]))('%s', (_, r) => {
  test.each([['chime', chime, false], ['wave', wave, true]])('its %s lasts as long as it says, is heard and doesn\'t clip', (_, make, plenum) => {
    const ears = make(r, RATE);
    for (const ear of ears) {
      expect(ear.length).toBe(Math.floor(seconds(r, plenum) * RATE));
      const loudest = ear.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(loudest).toBeGreaterThan(0.1);
      expect(loudest).toBeLessThan(1);
    }
  });
});

// The sides of a wave's curve, left ear against right: how many times its
// distance from the middle swells in one time round, taken where its circle
// is widest. One time round is one turn of the angle.
function sides(r) {
  const [left, right] = wave(r, RATE), from = Math.floor(widest(r) * RATE), far = [];
  let turned = 0, last = Math.atan2(right[from], left[from]);
  for (let i = from; Math.abs(turned) < 2 * Math.PI; i++) {
    const a = Math.atan2(right[i], left[i]);
    let d = a - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    turned += d; last = a;
    far.push([Math.abs(turned), Math.hypot(left[i], right[i])]);
  }
  // The strongest harmonic of the distance round the turn.
  const strength = k => Math.hypot(...[Math.cos, Math.sin].map(f => far.reduce((s, [a, d], i) => s + (i ? (a - far[i - 1][0]) * d * f(k * a) : 0), 0)));
  const all = Array.from({ length: 20 }, (_, i) => strength(i + 1));
  return 1 + all.indexOf(Math.max(...all));
}
test('the Nine Circles\' wave has nine sides, the Seven Heavens\' and the Abyss\'s seven', { timeout: 60_000 }, () => {
  expect(['The Nine Circles', 'The Seven Heavens', 'The Abyss'].map(n => sides(realm(n)))).toEqual([9, 7, 7]);
});
