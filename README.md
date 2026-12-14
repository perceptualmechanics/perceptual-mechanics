Ongoing web/video/code project at perceptualmechanics.com

## Accessibility

[![Accessibility checks on main](https://img.shields.io/github/check-runs/perceptualmechanics/perceptual-mechanics/main?nameFilter=a11y&label=accessibility%20checks)](https://github.com/perceptualmechanics/perceptual-mechanics/actions/workflows/deploy.yml?query=branch%3Amain)

Every page of the built site is checked with [axe](https://github.com/dequelabs/axe-core) against WCAG 2.0, 2.1 and 2.2, levels A and AA, on every push and pull request, and the site deploys only if they pass. [This pull request](https://github.com/perceptualmechanics/perceptual-mechanics/pull/2) takes the name off one button to show a failure. Automated checks find only part of what WCAG asks for. The rest, such as whether the reading order makes sense or a scene can be followed by ear, takes testing by hand and with a screen reader, and a pass here doesn't claim it.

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
