import * as THREE from 'three';

export function solveEccentricAnomaly(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

export function semiMinor(a, e) { return a * Math.sqrt(1 - e * e); }

// The orbit's point at eccentric anomaly E, in its own plane: the Sun at the
// origin (a focus, not the centre), perihelion along +x. The planets and their
// rings both read it, which is what keeps the one on the other.
export function orbitPoint(a, e, E, out) {
  return out.set(a * (Math.cos(E) - e), semiMinor(a, e) * Math.sin(E), 0);
}

class OrbitCurve extends THREE.Curve {
  constructor(a, e) { super(); this.a = a; this.e = e; }
  getPoint(t, out = new THREE.Vector3()) { return orbitPoint(this.a, this.e, t * Math.PI * 2, out); }
}

// A ring bent to its orbit. Its straight segments stray furthest where the
// ellipse curves hardest, at the apsides (radius b²/a): a chord of length s
// bows s²/8r off the curve. There are enough of them to keep that within half
// the tube's own radius, so a planet never leaves the metal.
export function orbitRing(a, e, tubeRadius) {
  const curve = new OrbitCurve(a, e);
  const tightest = semiMinor(a, e) ** 2 / a;
  const segments = Math.ceil(curve.getLength() / Math.sqrt(8 * tightest * tubeRadius / 2));
  return { curve, geometry: new THREE.TubeGeometry(curve, segments, tubeRadius, 6, true) };
}
