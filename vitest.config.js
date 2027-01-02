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
import { GPU } from './tests/browser/setup.js';
import Shares from './tests/browser/shares.js';

export default defineConfig({
  test: {
    // How --shard splits the browser tests between machines.
    sequence: { sequencer: Shares },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.js'],
          environment: 'node',
          // Some of these run the Plenum for minutes of its own time. That
          // takes 2 s here and up to 4.3 s on GitHub's shared machines, too near
          // vitest's own limit of 5 s: one went over and stopped a deploy.
          testTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'browser',
          include: ['tests/browser/**/*.test.js'],
          // Runs once before any browser test: starts the server and Chrome
          // (see tests/browser/setup.js), and shuts them down at the end.
          globalSetup: ['tests/browser/setup.js'],
          // Side by side where Chrome draws on the GPU (setup.js); one file
          // at a time where it draws WebGL in software, slow enough that two
          // pages at once can starve each other.
          fileParallelism: GPU,
          // A page can take several seconds to load and settle in headless
          // Chrome, so each test and each before/after step gets a minute.
          // On GitHub's shared machines a test can fail on timing alone, so there
          // a failed one gets a second go. The job's summary lists each that
          // needed it, as flaky; one listed twice has a cause to fix.
          retry: process.env.GITHUB_ACTIONS ? 1 : 0,
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
