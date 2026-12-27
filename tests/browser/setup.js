// Runs once before all the browser tests, and its returned function runs once
// after. Vitest calls this a "global setup" (see vitest.config.js).
//
// It does three things:
//   1. checks there's a build to test (dist/ comes from `npm run build`);
//   2. starts tests/serve.js, which serves dist/ with the live site's CSP;
//   3. starts one headless Chrome for every test file to share.
// Then it hands the server's address and Chrome's address to the tests with
// provide(); a test reads them back with inject('origin') and inject('chrome').
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { serve } from '../serve.js';

// puppeteer-core never downloads a browser; it drives one already installed.
// CHROME overrides the path (CI on Linux will need that).
export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// On a Mac, Chrome draws WebGL on the GPU (Metal); elsewhere (GitHub's Linux
// machines have no GPU) in software, SwiftShader, which it only does when
// told it may. The config reads this too: on the GPU, files run side by side.
export const GPU = process.platform === 'darwin';

// What every Chrome the tests start needs.
export const LAUNCH_ARGS = [
  // Software WebGL can fall to hundreds of milliseconds a frame and make
  // healthy timed checks fail, so the GPU wherever there is one.
  ...(GPU ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  // Chrome's sandbox needs a kernel feature GitHub's Ubuntu machines lock
  // away, so in CI it runs without one. That machine is thrown away after
  // the run and only ever loads this site's own pages.
  ...(process.env.CI ? ['--no-sandbox'] : []),
];

export default async function setup({ provide }) {
  if (!existsSync(fileURLToPath(new URL('../../dist/euphonia/index.html', import.meta.url))))
    throw new Error('No build to test: run `npm run build` first.');
  if (!existsSync(CHROME)) throw new Error(`No Chrome at ${CHROME}: set CHROME to its path.`);

  const server = await serve();
  const chrome = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      ...LAUNCH_ARGS,
      // Classic scrollbars take 15 px of width and throw off layout checks.
      '--hide-scrollbars',
      // A mouse, which can hover and point finely, on machines that have none
      // (the deploy's): a desktop page is laid out for one. A page opened as a
      // phone has touch instead (page.js).
      '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
    ],
  });

  provide('origin', server.origin);
  provide('chrome', chrome.wsEndpoint());

  return async () => {
    await chrome.close();
    await server.close();
  };
}
