import { createHash } from 'crypto';
import fs from 'fs';
import { resolve } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { Worker } from 'worker_threads';
import { defineConfig } from 'vite';
import { prerender, PAGE_STYLE_SHA256 } from './scripts/prerender.js';
import { verifyLinks } from './scripts/verify-links.mjs';
import { verifyResonances } from './scripts/verify-resonances.mjs';
import { verifyScrollMarks } from './scripts/verify-scroll-marks.mjs';
import { verifyLanding } from './scripts/verify-landing.mjs';
import { verifyAria } from './scripts/verify-aria.mjs';
import { verifyCssInvariants } from './scripts/verify-css-invariants.mjs';
import { verifyCounts } from './scripts/verify-counts.mjs';
import { injectLanding, landingProperties } from './scripts/landing.js';
import { injectWork, workProperties } from './scripts/work.js';
import { ESSAYS, essayFile, readEssay } from './scripts/essays.js';
import { verifyQuizWheel } from './scripts/quiz-wheel.mjs';
import { euphoniaFiles, verifyEuphonia, verifyEuphoniaPages } from './scripts/verify-euphonia.mjs';
import { wheelOf } from './src/euphonia/euphonia.wheel.js';
import { themeCss } from './src/euphonia/euphonia.themes.js';
import { accentProperties } from './src/scenes/accents.js';
import { verifyEuphoniaThemes } from './scripts/verify-euphonia-themes.mjs';
import { mapReport, plenumReport, placesData, SIZES } from './scripts/verify-euphonia-map.mjs';
import { verifyEuphoniaSrd } from './scripts/verify-euphonia-srd.mjs';
import { verifyEuphoniaRooftop } from './scripts/verify-euphonia-rooftop.mjs';
import { verifyEuphoniaReading } from './scripts/verify-euphonia-reading.mjs';
import { readingMap } from './scripts/euphonia-reading-map.mjs';
import { verifyEuphoniaTongues, verifyTongueRibbons } from './scripts/verify-euphonia-tongues.mjs';
import { injectEuphonia, classesHtml, euphoniaFooter } from './scripts/euphonia-page.js';
import { pictureLinks, workshopPages, workshopPaths } from './scripts/workshop.js';

const HERE = import.meta.dirname;

// Fills index.html's two markers from the registry, in dev and in build alike,
// so the shipped HTML is complete for a crawler and for a reader with
// scripting off. Doing it in main.js would leave both empty. The counts the
// stylesheet sizes the nav and the shelves by come from the same place, as
// custom properties (virtual:landing.css).
const LANDING_ID = 'virtual:landing.css';
function landingMarkupPlugin() {
  return {
    name: 'pm-landing-markup',
    resolveId: id => (id === LANDING_ID ? `\0${LANDING_ID}` : null),
    load: id => (id === `\0${LANDING_ID}` ? landingProperties() : null),
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { filename }) => filename === resolve(HERE, 'index.html') ? injectLanding(html) : html,
    },
  };
}

// The front door (/work/) from scripts/work.js, as the landing's markup is
// from the registry.
const WORK_ID = 'virtual:work.css';
function workMarkupPlugin() {
  return {
    name: 'pm-work-markup',
    resolveId: id => (id === WORK_ID ? `\0${WORK_ID}` : null),
    load: id => (id === `\0${WORK_ID}` ? workProperties() : null),
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { filename }) => filename === resolve(HERE, 'work/index.html') ? injectWork(html) : html,
    },
  };
}

function verifyLinksPlugin() {
  return {
    name: 'pm-verify-links',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyLinks();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-links: ${failures} check(s) failed — see above. Fix src/links.js or the scene .text.js file(s) it points at before building.`);
      } else {
        console.log(`  ✓ verify-links: all checks passed`);
      }
    },
  };
}

function verifyLandingPlugin() {
  return {
    name: 'pm-verify-landing',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyLanding();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-landing: ${failures} check(s) failed — see above. The shelves and the pieces on them disagree.`);
      } else {
        console.log(`  ✓ verify-landing: every piece on one shelf, every shelf known, the nav and the shelves in one order`);
      }
    },
  };
}


function verifyAriaPlugin() {
  return {
    name: 'pm-verify-aria',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyAria();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-aria: ${failures} check(s) failed — see above. A scene is described differently to a screen-reader visitor than to a sighted one.`);
      } else {
        console.log(`  ✓ verify-aria: every scene describes itself the same way three times`);
      }
    },
  };
}


function verifyCssInvariantsPlugin() {
  return {
    name: 'pm-verify-css-invariants',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyCssInvariants();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-css-invariants: ${failures} problem(s) — see above.`);
      } else {
        console.log(`  ✓ verify-css-invariants: every sheet holds its invariants (see above)`);
      }
    },
  };
}


function verifyQuizWheelPlugin() {
  return {
    name: 'pm-verify-quiz-wheel',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyQuizWheel();
      if (!ok) {
        log.forEach(line => console.log(line));
        this.error(`quiz-wheel: ${failures} check(s) failed — see above. The Wheel, the instrument or the scoring disagrees with A Vision.`);
      } else {
        console.log(`  \u2713 verify-quiz-wheel: the Wheel derives A Vision's own groups, and the scoring reaches the twenty-six cradles`);
      }
    },
  };
}

function verifyCountsPlugin() {
  return {
    name: 'pm-verify-counts',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyCounts();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-counts: ${failures} stated count(s) the data disagrees with — see above.`);
      } else {
        console.log(`  ✓ verify-counts: every stated count matches the data`);
      }
    },
  };
}

// Fills euphonia/index.html from the vendored export, as landingMarkupPlugin
// fills the landing.
function euphoniaMarkupPlugin() {
  return {
    name: 'pm-euphonia-markup',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { filename }) => filename === resolve(HERE, 'euphonia/index.html') ? injectEuphonia(html) : html,
    },
  };
}

// From the Workshop's pages (scripts/workshop.js), which have no file of their
// own: the build takes each as an entry by the file it would be, and the dev
// server makes one when it's asked for.
function workshopPlugin() {
  // Asked of every module in the build, so the folder is looked at first.
  const DIR = resolve(HERE, 'euphonia/workshop');
  const at = id => id.startsWith(DIR) && workshopPages().get(id.slice(HERE.length + 1));
  return {
    name: 'pm-workshop',
    enforce: 'pre',
    resolveId: id => (at(id) ? id : null),
    load: id => at(id) || null,
    transformIndexHtml: { order: 'post', handler: (html, { filename }) => (filename.startsWith(DIR) ? pictureLinks(html) : html) },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url, 'http://x').pathname, html = workshopPages().get(`${path.slice(1)}index.html`);
        if (!html) return next();
        res.setHeader('Content-Type', 'text/html');
        res.end(await server.transformIndexHtml(path, html));
      });
    },
  };
}

// The People page's character sheets are the book's pages, copied in as the
// sheet generator wrote them (public/euphonia/sheets). Each carries SRD rules,
// so each owes the footer every Euphonia page carries: the built copy gets the
// same one, from the same export, before verify-euphonia reads the pages.
function euphoniaSheetsPlugin() {
  let outDir = resolve(HERE, 'dist');
  return {
    name: 'pm-euphonia-sheets',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      const dir = resolve(outDir, 'euphonia', 'sheets');
      if (!fs.existsSync(dir)) return;
      const footer = euphoniaFooter(euphoniaFiles().legal.data);
      for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.html'))) {
        const html = fs.readFileSync(resolve(dir, f), 'utf8');
        if (!html.includes('</body>')) this.error(`euphonia/sheets/${f}: no </body> to set the footer before`);
        fs.writeFileSync(resolve(dir, f), html.replace('</body>', `${footer}\n</body>`));
      }
    },
  };
}

// The release the site carries, served at /euphonia/release.json (its tag
// and master, from the pin) so the book's end check can ask the live site
// which release it holds: the data itself ships under hashed names.
function euphoniaReleasePlugin() {
  return {
    name: 'pm-euphonia-release',
    apply: 'build',
    generateBundle() {
      const { tag, sha256 } = euphoniaFiles().release ?? {};
      if (!tag || !sha256) this.error('euphonia.release.json pins no release (tag and master); run node scripts/euphonia-release.mjs');
      this.emitFile({ type: 'asset', fileName: 'euphonia/release.json', source: `${JSON.stringify({ tag, sha256 })}\n` });
    },
  };
}

function verifyEuphoniaPlugin() {
  let outDir = resolve(HERE, 'dist');
  let failed = false;
  return {
    name: 'pm-verify-euphonia',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    // Rolldown closes a failed build too, with nothing written; its own error
    // is the one to see.
    buildEnd(error) {
      failed = Boolean(error);
    },
    // A build can also fail later, while its chunks are rendered (an import
    // that names an export no module has); that error is the one to see too.
    renderError() {
      failed = true;
    },
    closeBundle() {
      if (failed) return;
      const { ok, failures, log } = verifyEuphoniaPages(outDir);
      log.forEach(line => console.log(line));
      if (!ok) this.error(`verify-euphonia: ${failures} page problem(s) — see above. Every Euphonia page owes its footer the copyright line, the ORC Notice and the SRD 5.2.1 attribution.`);
    },
    buildStart() {
      const { ok, failures, log, warnings } = verifyEuphonia();
      log.forEach(line => console.log(line));
      warnings.forEach(w => this.warn(w));
      if (!ok) {
        this.error(`verify-euphonia: ${failures} problem(s) — see above. Euphonia's vendored text carries something that must not be published; re-export from the master with npm run euphonia:refresh.`);
      } else {
        console.log('  ✓ verify-euphonia: one clean export of the master, under the site\'s rules');
      }
    },
  };
}

// The ribbons' words: each from a dictionary named, its culture one the book
// names, every character in a face the page ships, and all of them set.
function verifyEuphoniaTonguesPlugin() {
  let outDir = resolve(HERE, 'dist');
  let failed = false;
  return {
    name: 'pm-verify-euphonia-tongues',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    buildEnd(error) {
      failed = Boolean(error);
    },
    renderError() {
      failed = true;
    },
    buildStart() {
      const { failures, words, unexported, master } = verifyEuphoniaTongues();
      if (failures) this.error(`verify-euphonia-tongues: ${failures} problem(s) — see above. A word on the ribbons isn't held to its dictionary, the book or a face the page ships.`);
      if (!master && unexported) this.warn(`verify-euphonia-tongues: ${unexported} culture(s) are named only in chapters the site doesn't carry; the master isn't here to check them.`);
      console.log(`  ✓ verify-euphonia-tongues: ${words} words, each from its dictionary, every culture in the book, every character in a face`);
    },
    closeBundle() {
      if (failed) return;
      const { failures, apart } = verifyTongueRibbons(fs.readFileSync(resolve(outDir, 'euphonia/index.html'), 'utf8'));
      if (failures) this.error(`verify-euphonia-tongues: ${failures} problem(s) with the built ribbons — see above. A word is missing, or look-alikes are bunched.`);
      console.log(`  ✓ verify-euphonia-tongues: every word on the built ribbons, ${apart === null ? 'no two alike' : `look-alikes at least ${apart} apart`}`);
    },
  };
}

// The map's places, looked up in the vendored gazetteer at build time, so the
// page carries coordinates for its seats, regions and people, and never the
// gazetteer.
const PLACES_ID = 'virtual:euphonia-places';
function euphoniaPlacesPlugin() {
  return {
    name: 'pm-euphonia-places',
    resolveId: id => (id === PLACES_ID ? `\0${PLACES_ID}` : null),
    load(id) {
      if (id !== `\0${PLACES_ID}`) return null;
      const { seats, regions, people, errors } = placesData();
      if (errors.length) this.error(`euphonia places: ${errors.join('; ')}`);
      return `export default ${JSON.stringify({ seats, regions, people })};`;
    },
  };
}

// The classes' pages (scripts/euphonia-classes.js), as a module the books tab
// fetches when it first opens.
const CLASSES_ID = 'virtual:euphonia-classes';
function euphoniaClassesPlugin() {
  return {
    name: 'pm-euphonia-classes',
    resolveId: id => (id === CLASSES_ID ? `\0${CLASSES_ID}` : null),
    load: id => (id === `\0${CLASSES_ID}` ? `export default ${JSON.stringify(classesHtml())};` : null),
  };
}

// Euphonia's faces are recut under the names they have (euphonia-fonts.py)
// whenever the page's characters change, and fonts are cached for a year, so
// each one's address carries its content's hash: a recut is a new address.
// The site's other faces are never overwritten (public/.htaccess).
const FACE_URL = /\/fonts\/euphonia\/[\w-]+\.woff2/g;
function euphoniaFacesPlugin() {
  return {
    name: 'pm-euphonia-faces',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0] !== resolve(HERE, 'styles/euphonia.css')) return null;
      return code.replace(FACE_URL, url => {
        const file = resolve(HERE, `public${url}`);
        this.addWatchFile(file);
        return `${url}?v=${createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8)}`;
      });
    },
  };
}

// The scenes' accents, as custom properties their stylesheets read: one
// source for a scene's own accent and Harmonics' colour for it (accents.js).
const ACCENTS_ID = 'virtual:scene-accents.css';
function sceneAccentsPlugin() {
  return {
    name: 'pm-scene-accents',
    resolveId: id => (id === ACCENTS_ID ? `\0${ACCENTS_ID}` : null),
    load: id => (id === `\0${ACCENTS_ID}` ? accentProperties() : null),
  };
}

// The essays' links for the colophon, each title read from its markdown: the
// one source the essay's own page is built from (scripts/essays.js).
const ESSAYS_ID = 'virtual:essays';
function essaysPlugin() {
  return {
    name: 'pm-essays',
    resolveId: id => (id === ESSAYS_ID ? `\0${ESSAYS_ID}` : null),
    load(id) {
      if (id !== `\0${ESSAYS_ID}`) return null;
      ESSAYS.forEach(e => this.addWatchFile(fileURLToPath(essayFile(e.slug))));
      const links = ESSAYS.map(e => ({ href: `/text/${e.slug}/`, title: readEssay(e).title }));
      return `export const ESSAYS = ${JSON.stringify(links)};`;
    },
  };
}

// The themes' tokens, as custom properties the stylesheet imports: one source
// for the page's colours and type (euphonia.themes.json).
const THEMES_ID = 'virtual:euphonia-themes.css';
function euphoniaThemesPlugin() {
  return {
    name: 'pm-euphonia-themes',
    resolveId: id => (id === THEMES_ID ? `\0${THEMES_ID}` : null),
    load: id => (id === `\0${THEMES_ID}` ? themeCss() : null),
  };
}

// The themes hold: colours only in their data, every text and mark readable
// in every theme, and every theme's sources named.
function verifyEuphoniaThemesPlugin() {
  return {
    name: 'pm-verify-euphonia-themes',
    buildStart() {
      const { failures, themes, pairs } = verifyEuphoniaThemes();
      if (failures) this.error(`verify-euphonia-themes: ${failures} problem(s) — see above.`);
      console.log(`  ✓ verify-euphonia-themes: ${themes} theme(s), colours only in their data, ${pairs} pairs readable in each, every source named, the khipu clear for every score`);
    },
  };
}

// The Wheel behind the globe, worked out here from the export (its realms'
// places and the Revelator's roads) so the page needn't load the classes.
const WHEEL_ID = 'virtual:euphonia-wheel';
function euphoniaWheelPlugin() {
  return {
    name: 'pm-euphonia-wheel',
    resolveId: id => (id === WHEEL_ID ? `\0${WHEEL_ID}` : null),
    load(id) {
      if (id !== `\0${WHEEL_ID}`) return null;
      const d = euphoniaFiles();
      return `export default ${JSON.stringify(wheelOf(d.wheel.data, d.classes.data))};`;
    },
  };
}

// Gate exports, each call in a worker thread of its own. Rolldown calls
// buildStart hooks one at a time, so the longest gates start there and are
// awaited at buildEnd, running beside the other gates and the bundling; a
// failure still stops the build before anything is written. The promise is
// handled at once, so one that fails early doesn't end the process first.
function inWorkers(file, calls) {
  const done = Promise.all(calls.map(([name, ...args]) => new Promise((settle, reject) => {
    const worker = new Worker(resolve(HERE, 'scripts/gate-worker.mjs'), { workerData: { file: pathToFileURL(resolve(HERE, file)).href, name, args } });
    worker.once('message', settle);
    worker.once('error', reject);
    worker.once('exit', code => reject(new Error(`${file}: ${name}'s worker exited (${code}) without a result`)));
  })));
  done.catch(() => {});
  return done;
}

// The Plenum behind the globe when a Revelator is in view, its roads searched
// for here (some seconds' work, in a worker) so the page only lifts each again
// on the curve it was found on. What the page gets is what the gate checks.
const PLENUM_ID = 'virtual:euphonia-plenum';
let searching;
const plenumFound = () => (searching ??= inWorkers('scripts/euphonia-plenum.mjs', [['plenumFound']]).then(([found]) => found));
function euphoniaPlenumPlugin() {
  return {
    name: 'pm-euphonia-plenum',
    resolveId: id => (id === PLENUM_ID ? `\0${PLENUM_ID}` : null),
    load: async id => (id === `\0${PLENUM_ID}` ? `export default ${JSON.stringify(await plenumFound())};` : null),
  };
}

function verifyEuphoniaMapPlugin() {
  let parts;
  return {
    name: 'pm-verify-euphonia-map',
    apply: 'build',
    // The Plenum's names, framed at every window size, take longer than the
    // rest of the map, so each size has a worker of its own.
    buildStart() {
      const gate = 'scripts/verify-euphonia-map.mjs', geometry = inWorkers(gate, [['verifyMapGeometry']]), plenum = plenumFound().then(found => inWorkers(gate, SIZES.map((_, i) => ['verifyPlenum', i, i + 1, found])));
      parts = Promise.all([geometry, plenum]).then(both => both.flat());
      parts.catch(() => {});
    },
    // Where another gate has failed the build, its error is the one to see.
    async buildEnd(error) {
      if (error) return;
      const [geometry, ...plenum] = await parts;
      const { ok, failures, log } = mapReport(geometry, plenumReport(...plenum));
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-euphonia-map: ${failures} problem(s) — see above. The map of 1668 draws something its sources don't hold.`);
      } else {
        console.log('  ✓ verify-euphonia-map: the coasts name their Natural Earth sources, the globe holds to the sphere');
      }
    },
  };
}

function verifyEuphoniaSrdPlugin() {
  return {
    name: 'pm-verify-euphonia-srd',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyEuphoniaSrd();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-euphonia-srd: ${failures} problem(s) — see above. The builder's SRD export breaks its licence, the site's rules or its own tables; re-export with scripts/euphonia-srd.mjs.`);
      } else {
        console.log('  ✓ verify-euphonia-srd: the SRD export attributed, clean, and agreeing with itself');
      }
    },
  };
}

const READING_MAP_ID = 'virtual:euphonia-reading-map';
function euphoniaReadingMapPlugin() {
  return {
    name: 'pm-euphonia-reading-map',
    resolveId: id => (id === READING_MAP_ID ? `\0${READING_MAP_ID}` : null),
    load(id) { return id === `\0${READING_MAP_ID}` ? `export default ${JSON.stringify(readingMap(placesData().regions))};` : null; },
  };
}
function verifyEuphoniaReadingPlugin() {
  return {
    name: 'pm-verify-euphonia-reading',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyEuphoniaReading();
      log.forEach(line => console.log(line));
      if (!ok) this.error(`verify-euphonia-reading: ${failures} problem(s) — see above.`);
    },
  };
}

function verifyEuphoniaRooftopPlugin() {
  return {
    name: 'pm-verify-euphonia-rooftop',
    apply: 'build',
    buildStart() {
      const { failures, numbers, steps, count } = verifyEuphoniaRooftop();
      if (failures) this.error(`verify-euphonia-rooftop: ${failures} problem(s) — see above. The rooftop plays a number or offers a choice the book doesn't.`);
      console.log(`  ✓ verify-euphonia-rooftop: ${numbers} numbers from the book, ${steps} steps' choices, ${count} lines`);
    },
  };
}

function verifyEuphoniaBuilderPlugin() {
  let result;
  return {
    name: 'pm-verify-euphonia-builder',
    apply: 'build',
    buildStart() {
      result = inWorkers('scripts/verify-euphonia-builder.mjs', [['verifyEuphoniaBuilder']]);
    },
    async buildEnd(error) {
      if (error) return;
      const [{ ok, failures, log }] = await result;
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-euphonia-builder: ${failures} problem(s) — see above. The character builder's engine breaks a rule the SRD states, or can't read a class, species or feat.`);
      } else {
        console.log('  ✓ verify-euphonia-builder: the engine holds to the SRD\'s worked examples and reads every class');
      }
    },
  };
}

function verifyScrollMarksPlugin() {
  return {
    name: 'pm-verify-scroll-marks',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyScrollMarks();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-scroll-marks: ${failures} check(s) failed — see above. Fix src/scenes/scroll/scroll.marks.js or scroll.text.js before building.`);
      } else {
        console.log('  ✓ verify-scroll-marks: all checks passed');
      }
    },
  };
}

function verifyResonancesPlugin() {
  return {
    name: 'pm-verify-resonances',
    apply: 'build',
    buildStart() {
      const { ok, failures, log } = verifyResonances();
      log.forEach(line => console.log(line));
      if (!ok) {
        this.error(`verify-resonances: ${failures} check(s) failed — see above. Fix src/resonances.js or the scene .text.js file(s) it points at before building.`);
      } else {
        console.log(`  ✓ verify-resonances: all checks passed`);
      }
    },
  };
}

function prerenderTextPages() {
  let outDir = resolve(HERE, 'dist');
  let root = HERE, failed = false;
  return {
    name: 'pm-prerender-text',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    // A build that has failed is closed too, and what it wrote is not whole:
    // its own error is the one to show.
    buildEnd(error) { failed = Boolean(error); },
    renderError() { failed = true; },
    closeBundle() {
      if (failed) return;
      const n = prerender(outDir);
      console.log(`\n  ✓ prerendered ${n} text pages + sitemap.xml`);
      verifyStyleHash.call(this, outDir, root);
      verifyInlined.call(this, outDir);
    },
  };
}

// The site's Content-Security-Policy as public/.htaccess sends it: the one
// source for what the build may inline as a data: URL and for the gate that
// holds what ships to it. A data: URL is loaded under the directive of
// whatever loads it: an image's img-src, a font's font-src, and anything
// fetched (a JSON's ?url) connect-src, where 'self' alone blocks it.
const contentPolicy = () => Object.fromEntries(
  /Content-Security-Policy "([^"]+)"/.exec(fs.readFileSync(resolve(HERE, 'public/.htaccess'), 'utf8'))[1]
    .split(';').map(d => d.trim().split(/\s+/)).filter(([k]) => k).map(([k, ...v]) => [k, v]));
const directiveFor = mime => (mime.startsWith('image/') ? 'img-src' : mime.startsWith('font/') ? 'font-src' : 'connect-src');
const allowsData = (policy, mime) => (policy[directiveFor(mime)] ?? policy['default-src'] ?? []).includes('data:');
// The type an asset would be inlined as, by its name, as Vite types it.
const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf' };
function inlineUnderPolicy(file) {
  const mime = MIME_BY_EXT[/\.([a-z0-9]+)(?:\?.*)?$/i.exec(file)?.[1]?.toLowerCase()] ?? 'application/octet-stream';
  // undefined keeps Vite's own size limit; false keeps the file a file.
  return allowsData(contentPolicy(), mime) ? undefined : false;
}

// Every data: URL the build ships, held to the policy that will load it.
function verifyInlined(outDir) {
  const policy = contentPolicy(), dir = resolve(outDir, 'assets'), found = [];
  for (const name of fs.readdirSync(dir).filter(n => /\.(js|css)$/.test(n))) {
    for (const [, mime] of fs.readFileSync(resolve(dir, name), 'utf8').matchAll(/data:([a-z]+\/[a-z0-9.+-]+)[;,]/gi)) found.push({ name, mime: mime.toLowerCase() });
  }
  const blocked = found.filter(f => !allowsData(policy, f.mime));
  if (blocked.length) this.error(`csp-inline: ${blocked.map(b => `${b.name} inlines ${b.mime} as a data: URL, which ${directiveFor(b.mime)} in public/.htaccess blocks`).join('; ')}`);
  console.log(`  ✓ csp-inline: ${found.length} data: URLs shipped, each a type the policy loads from data: (${[...new Set(found.map(f => f.mime))].join(', ')})`);
}

function verifyStyleHash(outDir, root) {
  const pagePath = resolve(outDir, 'text/index.html');
  const html = fs.readFileSync(pagePath, 'utf8');
  const m = html.match(/<style>([\s\S]*?)<\/style>/);
  if (!m) {
    this.error(`csp-style-hash: no inline <style> block found in ${pagePath}. If page() deliberately stopped emitting one, drop PAGE_STYLE_SHA256 and the 'sha256-...' from style-src in public/.htaccess in the same change.`);
  }
  const emitted = `sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}`;

  if (emitted !== PAGE_STYLE_SHA256) {
    this.error(
      `csp-style-hash: page()'s emitted <style> block no longer matches PAGE_STYLE_SHA256.\n` +
      `    emitted:  ${emitted}\n` +
      `    declared: ${PAGE_STYLE_SHA256}\n` +
      `    Fix: put the emitted value in PAGE_STYLE_SHA256 (scripts/prerender.js, right under PAGE_STYLE) ` +
      `and in style-src in public/.htaccess. Both, or the /text/ pages ship unstyled.`
    );
  }

  const htaccessPath = resolve(root, 'public/.htaccess');
  const htaccess = fs.readFileSync(htaccessPath, 'utf8');
  if (!htaccess.includes(`'${emitted}'`)) {
    this.error(
      `csp-style-hash: style-src in public/.htaccess does not allowlist the style block these pages actually emit.\n` +
      `    expected to find: '${emitted}'\n` +
      `    Without it the browser drops the only stylesheet these pages have, and every one of them renders unstyled.`
    );
  }

  console.log(`  ✓ csp-style-hash: ${emitted} matches the emitted page, PAGE_STYLE_SHA256 and .htaccess's style-src`);
}

export default defineConfig({
  // The gates that run in workers come first, so they start before the rest.
  plugins: [verifyEuphoniaMapPlugin(), verifyEuphoniaBuilderPlugin(), landingMarkupPlugin(), workMarkupPlugin(), euphoniaMarkupPlugin(), workshopPlugin(), euphoniaPlacesPlugin(), euphoniaClassesPlugin(), euphoniaReadingMapPlugin(), verifyEuphoniaReadingPlugin(), verifyEuphoniaRooftopPlugin(), euphoniaWheelPlugin(), euphoniaPlenumPlugin(), euphoniaThemesPlugin(), euphoniaFacesPlugin(), sceneAccentsPlugin(), essaysPlugin(), verifyLinksPlugin(), verifyResonancesPlugin(), verifyScrollMarksPlugin(), verifyLandingPlugin(), verifyAriaPlugin(), verifyCssInvariantsPlugin(), verifyCountsPlugin(), verifyQuizWheelPlugin(), euphoniaSheetsPlugin(), euphoniaReleasePlugin(), verifyEuphoniaPlugin(), verifyEuphoniaSrdPlugin(), verifyEuphoniaTonguesPlugin(), verifyEuphoniaThemesPlugin(), prerenderTextPages()],
  build: {
    assetsInlineLimit: inlineUnderPolicy,
    cssMinify: 'esbuild',
    cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14'],
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      input: {
        main:     resolve(HERE, 'index.html'),
        euphonia: resolve(HERE, 'euphonia/index.html'),
        work:     resolve(HERE, 'work/index.html'),
        ...Object.fromEntries(workshopPaths().map(p => [p.split('/').slice(1, -1).join('-'), resolve(HERE, p, 'index.html')])),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three';
        },
      },
    },
  },
});
