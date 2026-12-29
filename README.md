Ongoing web/video/code project at perceptualmechanics.com

## Accessibility

[![Accessibility checks on main](https://img.shields.io/github/check-runs/perceptualmechanics/perceptual-mechanics/main?nameFilter=a11y&label=accessibility%20checks)](https://github.com/perceptualmechanics/perceptual-mechanics/actions/workflows/deploy.yml?query=branch%3Amain)

Every page of the built site is checked with [axe](https://github.com/dequelabs/axe-core) against WCAG 2.0, 2.1 and 2.2, levels A and AA, on every push and pull request, and the site deploys only if they pass. A change to stylesheets alone goes live as soon as it's built and is checked straight after. [This pull request](https://github.com/perceptualmechanics/perceptual-mechanics/pull/2) takes the name off one button to show a failure. Automated checks find only part of what WCAG asks for. The rest, such as whether the reading order makes sense or a scene can be followed by ear, takes testing by hand and with a screen reader, and a pass here doesn't claim it.

### Accessibility checks

- **What runs:** `npm run test:a11y`, in the `a11y` job of [deploy.yml](.github/workflows/deploy.yml). It serves the build with `vite preview` and opens each page in Chrome, at a laptop's size, with Playwright. The pages are the HTML files in `dist/` and the scenes in [registry.js](src/scenes/registry.js), so a new one is checked without being listed. To run it here: `npm run build && npm run test:a11y`.
- **Tags:** `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.
- **What fails the build:** a violation axe rates serious or critical. Moderate and minor ones are reported.
- **Where the results are:** the summary is on the run's page, and the `a11y-results` artifact holds it with axe's full findings for each page. Run here, they're in `a11y-results/`.
- **What axe can't see:** anything drawn on a canvas, which is most of what a scene is. It checks the page around it: names, controls, landmarks and the contrast of text. Where it can't tell what is behind some text, as over many of the scenes, it calls the contrast undecided (`incomplete` in the results) and the check passes. Each page is checked as it opens, not with every panel and dialog open.
- **Adding an exception:** fix the page if it can be fixed. If not, add the rule, the page and a one-line reason to [a11y-exceptions.json](a11y-exceptions.json):

  ```json
  [{ "rule": "color-contrast", "page": "/text/poems/", "reason": "why it can't be fixed yet" }]
  ```

  An exception axe no longer needs fails the check until it's removed.

## Video capture

The site renders its own video frame by frame; nothing is screen-recorded. `?capture` in the address (`/?capture#outside`) turns on capture mode ([capture.js](src/utils/capture.js)), and [capture.mjs](scripts/capture/capture.mjs) drives it from a headless Chrome on the GPU. Without the flag none of it runs. [capture.test.js](tests/browser/capture.test.js) checks both cases.

- **What the flag does:**
  - Hides the nav, the title row, the skip link and every scene's chrome. Apollo, drawn without a camera, centres its band and leaves off its scale.
  - Puts time on a virtual clock: `performance.now`, `Date.now`, `requestAnimationFrame` and the timers move only when `__pmCapture.step(ms)` is called, one frame at a time.
  - Draws `Math.random` from one fixed seed.
  - Sends sound to an `OfflineAudioContext` on the same clock, so the scene's own audio graph renders sample-exact.
- **Framing:** each three.js scene draws through `mountSceneRenderer`. In capture mode that calls the driver's framing before every draw. `orbitFraming` ([pieces.mjs](scripts/capture/pieces.mjs)):
  - finds the scene's subject in its scene graph and fits its bounding sphere to the frame;
  - circles it, so the camera at the end of the loop is the camera at its start.

  The pieces, their sizes, framings and events are all in `pieces.mjs`.
- **Loops:** none of these scenes repeats on its own. Each piece renders a warmup, then its loop, then a seam, and its last `seam` seconds are crossfaded over its first. So the loop's last frame is followed by the frame the scene drew next. An event inside the seam's span plays again a loop later, so both sides of the fade carry it.
- **Sound:** an equal-power fade across the seam, or a straight one where the same chime opens both sides. Loudness is one gain to -14 LUFS, or to the piece's own `loudness` (the hours to leave on play at -26 LUFS, peaks under -14 dBTP). Where that would push peaks past the ceiling (-1 dBTP for the Shorts), a limiter holds just the attacks. It runs over the loop three times and keeps the middle pass, so the seam stays continuous.
- **One continuous run:** a piece whose `seam` is 0 (`harmonics-ambient`, an hour) isn't looped. Its sound is rendered and mastered first, then each Chrome encodes its share in five-minute segments, joined at the end. A run that stops picks up at its last whole segment with `--resume`. `--sound-only` stops after the sound.
- **Re-render:** build, serve, then render one piece (`butterfly`, `beamline`, `psyshell`, `outside`, `outside-ambient`, `harmonics-ambient`, `apollo-sunlight-ambient`). Pieces can render side by side.

  ```bash
  npm run build && npx vite preview --port 4173 --strictPort
  ```

  ```bash
  node scripts/capture/capture.mjs butterfly
  ```

  Each render writes `~/Documents/pm-video/<piece>/`:
  - `<piece>.mp4`;
  - a contact sheet of the first, middle and last frames;
  - a 10-second seam preview;
  - `report.json`, with timings, frame-to-frame change and loudness.

  The lossless frames and raw sound, several gigabytes a piece, go to `~/Movies/pm-capture/<piece>/` instead, off iCloud Drive; `--work DIR` moves them. The finished files are made there too, and moved over whole once the run is done. An hour's working files are then deleted; the Shorts keep theirs, for `--encode-only` and `--tile`.

  `outside-ambient` and `apollo-sunlight-ambient` also write a 60-minute file, the loop joined six times. A piece's `fadeOut` takes the picture and sound out together over the hour's last seconds; the loop never fades.
- **Other runs:**
  - See and hear a loop's seam before rendering the loop: `--seam-preview`.
  - A new caption without re-rendering: `--encode-only --caption "…"`.
  - Try a framing as stills: `--stills 0,10 --framing '{"margin":0.7}'`.
  - The front door's square loops: `--tile public/work`, cut from a render's own frames.
  - Faster renders: `--workers 4` splits the run across four Chromes. Each one plays the run from the start and photographs only its own slice, so the joined frames are the same as one Chrome's. The butterfly's frames and finished Short were bit-identical, and it rendered in 0.52 min instead of 1.4.
