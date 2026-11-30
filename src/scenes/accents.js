// Each scene's accent: the colour the scene marks its own things with, and
// the colour Harmonics draws its pieces in. One source for both. Pure, so
// the build can hand the stylesheets the same values as custom properties
// (virtual:scene-accents.css): --scene-accent-<scene> holds "r, g, b", read
// as rgba(var(--scene-accent-sphere), .95).
import { Color } from 'three';
import { TRAJECTORIES } from './butterfly/butterfly.trajectories.js';

const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
// three.js takes the trails' components as linear and shows them in sRGB;
// its own Color does that conversion, so the accent is the colour seen.
const shown = rgb => new Color(...rgb).getHex();

export const SCENE_ACCENT = {
  sphere:    0xffdc78, // the gold of a fragment link under the pointer
  orbiter:   0x78ffb4, // the "+" phase of the orbital cloud, and the titles' glow
  library:   0xe6b45f, // a spine's glow under the pointer, and the panel's gold
  scroll:    0xc17a3d, // the drop-cap and rubric ink
  theater:   0xe8b84b, // the marquee bulbs and bumpers
  orrery:    0xffaa55, // the work light by the machine
  beamline:  0x50c878, // rail core, station glow, vessel light, terrain grid
  butterfly: shown([0, 1, 2].map(i => median(TRAJECTORIES.map(t => t.rgb[i])))), // the trails' median colour, as shown
};

export const channels = hex => `${hex >> 16 & 0xff}, ${hex >> 8 & 0xff}, ${hex & 0xff}`;

export const accentProperties = () =>
  `:root { ${Object.entries(SCENE_ACCENT).map(([scene, hex]) => `--scene-accent-${scene}: ${channels(hex)};`).join(' ')} }`;
