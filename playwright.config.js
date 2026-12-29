// Playwright's settings, for the accessibility checks alone (tests/a11y): axe
// on every page of the built site, served by `vite preview`. The site's other
// browser tests are Vitest's (vitest.config.js).
//
//   Run:  npm run build && npm run test:a11y
import { defineConfig } from '@playwright/test';
import { CHROME, GPU, LAUNCH_ARGS } from './tests/browser/setup.js';

// A port of its own, so a preview left running on 4173 is never what's checked.
const PORT = 4174;

export default defineConfig({
  testDir: 'tests/a11y',
  outputDir: 'a11y-results/playwright',
  globalSetup: './tests/a11y/results.js',
  // Each page stands alone, so --shard can split them between machines.
  fullyParallel: true,
  // Software WebGL (setup.js) is slow enough that two scenes drawing at once
  // can starve each other.
  workers: GPU ? undefined : 1,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  // In CI each failure is also noted on the run and the pull request.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 900 },
    launchOptions: { executablePath: CHROME, args: LAUNCH_ARGS },
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
});
