// Every page the site ships, from what makes them: the HTML files in the
// build (Vite's entries, and the /text/ pages and character sheets its plugins
// write) and the scenes, which have no file of their own but open on the
// landing by address.
import { globSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import config from '../../vite.config.js';
import { SCENES } from '../../src/scenes/registry.js';

const ROOT = resolve(import.meta.dirname, '../..');
const address = file => `/${file.replace(/(^|\/)index\.html$/, '$1')}`;

const built = globSync('**/*.html', { cwd: resolve(ROOT, 'dist') }).map(address).sort();

// The build has to hold at least what the config says goes into it, so an
// empty or half-made dist/ stops the run rather than passing it.
const entries = Object.values(config.build.rollupOptions.input).map(file => address(relative(ROOT, file)));
const missing = entries.filter(page => !built.includes(page));
if (missing.length) throw new Error(`dist/ is missing ${missing.join(', ')}: run \`npm run build\` first.`);

export const PAGES = [...built, ...Object.keys(SCENES).map(scene => `/#${scene}`)];
