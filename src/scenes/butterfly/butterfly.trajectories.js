// The seven trajectories' starting points, six of them within two millionths
// of each other and one across the axis from them, and their colours as three.js components, warm gold to red-orange. Pure, so the
// scene's accent can be taken from these colours without loading the scene.
export const TRAJECTORIES = [
  { x:  0.1,       y: 0.0,      z: 20.0,      rgb: [1.0,  1.0,  0.95] },
  { x:  0.100001,  y: 0.0,      z: 20.0,      rgb: [1.0,  0.82, 0.28] },
  { x:  0.1,       y: 0.000001, z: 20.0,      rgb: [1.0,  0.45, 0.05] },
  { x:  0.1,       y: 0.0,      z: 20.000001, rgb: [1.0,  0.62, 0.12] },
  { x: -0.1,       y: 0.0,      z: 20.0,      rgb: [1.0,  0.38, 0.0]  },
  { x:  0.1,       y: 0.000002, z: 20.0,      rgb: [1.0,  0.28, 0.04] },
  { x:  0.100002,  y: 0.0,      z: 20.0,      rgb: [1.0,  0.88, 0.45] },
];
