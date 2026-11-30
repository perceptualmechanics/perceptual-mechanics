// Vitest's settings. Vitest is Vite's test runner: it reads this file instead
// of vite.config.js, which matters here, because vite.config.js runs every
// build gate (verify-euphonia, -builder, -map …) as a plugin, and we don't want
// all of those to run each time a test starts.
//
// The tests come in two kinds, which Vitest calls "projects":
//
//   unit     Plain Node, no browser. Each test imports a module from src/
//            and checks what one function does. Milliseconds each.
//            Run:  npm test          (bardjs's tests, then these)
//
//   browser  Real Chrome, driven by puppeteer-core, against the built site in
//            dist/, served with the same Content-Security-Policy the live site
//            sends. Slower (seconds), and it needs a build first.
//            Run:  npm run build && npm run test:browser
//
// Add  --watch  (npx vitest --project unit) to re-run tests as you save files.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.js'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'browser',
          include: ['tests/browser/**/*.test.js'],
          // Runs once before any browser test: starts the server and Chrome
          // (see tests/browser/setup.js), and shuts them down at the end.
          globalSetup: ['tests/browser/setup.js'],
          // In CI, one file at a time: there Chrome draws WebGL in software,
          // slow enough that two pages at once can starve each other. On a
          // Mac it draws on the GPU (see setup.js), and the files share the
          // one Chrome side by side.
          fileParallelism: !process.env.CI,
          // A page can take several seconds to load and settle in headless
          // Chrome, so each test and each before/after step gets a minute.
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
