// Unit tests for the globe's fills (src/euphonia/euphonia.gl.js). Which side
// of a coast the GPU fills turns on whether the point opposite the view lies
// inside it, asked every frame of a drag: the answer must be d3's own
// (geoContains, each ring by its smaller side), for every coast, lake and
// polity the globe draws.
//
// Run them with `npm test`. Each was seen failing once before it was trusted.
import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { geoArea, geoContains } from 'd3-geo';
import { fillOf, fliesOver } from '../../src/euphonia/euphonia.gl.js';
import { globeWorld } from '../../src/euphonia/euphonia.globe.js';

const read = name => JSON.parse(readFileSync(new URL(`../../src/euphonia/${name}`, import.meta.url), 'utf8'));
const RAD = Math.PI / 180;
// Points spread evenly over the sphere (a Fibonacci lattice), off its poles.
const spread = n => Array.from({ length: n }, (_, i) => [(i * 222.49223594996215) % 360 - 180, Math.asin(1 - (2 * i + 1) / n) / RAD]);
const onSphere = ([lon, lat]) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];

// d3 takes most of a second over it, and eight on a loaded machine.
test('the point opposite the view is inside a fill where d3 finds it, all round the world', { timeout: 60_000 }, () => {
  const world = globeWorld(read('euphonia.world.json'), [], read('euphonia.borders.json'));
  const points = spread(400);
  for (const shape of [world.land, world.lakes, world.historic, world.polityShapes]) {
    const rings = shape.coordinates.flat(), fill = fillOf(rings), polygons = rings.map(r => ({ type: 'Polygon', coordinates: [r] })), larger = polygons.map(p => geoArea(p) > 2 * Math.PI);
    const got = points.map(p => fliesOver(fill, onSphere(p)));
    expect(got).toEqual(points.map(p => polygons.reduce((odd, q, i) => odd !== (geoContains(q, p) !== larger[i]), false)));
  }
});
