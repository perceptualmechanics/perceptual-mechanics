// The Orrery's planets ride their rings.

import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { orbitPoint, orbitRing, solveEccentricAnomaly } from '../../src/scenes/orrery/orrery.orbit.js';

// The scene's outermost and most eccentric ring, near enough, and a circle.
const TUBE = 0.02;
const RINGS = [['Pluto', 5.4, 0.2488], ['Mercury', 0.87, 0.2056], ['a circle', 5.4, 0]];

// The middle of the tube at each of its segments: the mean of a cross-section.
function centreline({ parameters, attributes: { position } }) {
  const { tubularSegments, radialSegments } = parameters, v = new THREE.Vector3();
  return Array.from({ length: tubularSegments + 1 }, (_, i) => {
    const c = new THREE.Vector3();
    for (let j = 0; j < radialSegments; j++) c.add(v.fromBufferAttribute(position, i * (radialSegments + 1) + j));
    return c.divideScalar(radialSegments);
  });
}

describe.each(RINGS)('%s', (_, a, e) => {
  test('the planet stays inside its ring\'s metal all the way round', () => {
    const line = centreline(orbitRing(a, e, TUBE).geometry);
    const planet = new THREE.Vector3(), near = new THREE.Vector3(), chord = new THREE.Line3();
    let worst = 0;
    for (let k = 0; k < 720; k++) {
      orbitPoint(a, e, solveEccentricAnomaly((k / 720) * Math.PI * 2, e), planet);
      let gap = Infinity;
      for (let i = 1; i < line.length; i++) gap = Math.min(gap, chord.set(line[i - 1], line[i]).closestPointToPoint(planet, true, near).distanceTo(planet));
      worst = Math.max(worst, gap);
    }
    expect(worst).toBeLessThan(TUBE / 2 * 1.01);
  });

  test('the Sun is at the focus', () => {
    const p = new THREE.Vector3();
    expect(orbitPoint(a, e, 0, p).length()).toBeCloseTo(a * (1 - e), 12);
    expect(orbitPoint(a, e, Math.PI, p).length()).toBeCloseTo(a * (1 + e), 12);
  });
});
