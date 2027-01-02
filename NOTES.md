# perceptual mechanics — notes & punch list

This file is solely about the perceptualmechanics site — the live code, deployment, and content
sourcing that feeds into it. Reorganized 2026-07-16: everything about the two other writing
projects (The Secret World, A Manual of Perceptual Mechanics) moved into their own Scrivener
files, which are now the source of truth for that material going forward. See "project map"
below for where things live.

Coding standards (centering technique, vendor-prefix policy, `!important`
policy, mobile-first convention, and the reasoning behind each) lived in
`STANDARDS.md`, deleted in d984c35 — `git show d984c35^:STANDARDS.md` to
read it before any future "modernize the code" pass. This file stays a dated changelog of what
shipped when.

**Split at 5.0.** This file had reached 17,500 lines, which put the standing
sections below — the part that is actually read before doing work — under
sixteen thousand lines of dated entries. Everything from 1.0 through 4.8.9
moved to `NOTES.archive.md`, deleted in d984c35 (`git show
d984c35^:NOTES.archive.md`); the standing sections and 4.9.0 onward stay here.
When this gets long again, the next block moves across the same way.

## Whose choice it was

A comment or a note names Scott only for what Scott said or picked. Scott's yes
to how something looks or moves isn't a choice of its numbers. Everything else
is "Chat's choice" or "Code's choice", and can be changed freely. Where nobody
can tell, it says so.

Scott's own messages are on record from October 2026, and every credit since was
checked against them on 2 January 2027. Before that there are only these notes:
where an older entry quotes Scott, that's Scott; where it only says "Scott's
call" or "at Scott's request", it's what was noted at the time, and can't be
checked.

## Standing process — periodic best-practices review

Added 2026-08-25, at Scott's explicit request, as its own standing habit
rather than a one-off: periodically check this project against *current*
outside best practices (security headers, dependency support windows,
performance/Core Web Vitals guidance, accessibility standards), not just
against its own accumulated internal conventions. The two are different
failure modes — everything below this line can be internally consistent
and still be quietly behind what the wider web now considers baseline,
the same way "no console errors" doesn't mean "no accessibility gap" (see
the 2026-08-25 Outside `createJumpList` entry). Search for current
guidance rather than trusting stale training-era defaults — recommended
practice in this space (security headers, LTS windows, framework
versions) shifts on a timescale of months, not years.

**First pass, 2026-08-25 — findings, most not yet acted on:**
- ~~CI pins `node-version: 20`~~ **Fixed (3.9.4).** Node 20's security
  support window ended 2026-04-30 (confirmed via endoflife.date) — the
  live deploy pipeline had been running on an unsupported Node release
  for months. Bumped `deploy.yml` to Node 24 (current Active LTS; vite
  6's own `engines` range, `^18||^20||>=22`, already covers it) and added
  a real `engines.node: ">=22.0.0"` field to `package.json` documenting
  the actual floor, rather than leaving it undocumented.
- `.htaccess` handles canonical-host redirects only — no HSTS,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, or
  `frame-ancestors`/`X-Frame-Options`. None of these are in place today.
- No CSP. Real complication if one gets added later: the nav icons and
  preview tiles use inline `onmouseover`/`onfocus`/`onclick` attributes
  site-wide (the `pmGlimpse` easter egg, scene-opening) — a naive
  `script-src` lockdown breaks all of them without either a refactor to
  `addEventListener` or a CSP3 `'unsafe-hashes'`/nonce approach. Worth
  scoping deliberately, not bolting on as an afterthought.
- Google Fonts loaded from `fonts.googleapis.com`/`fonts.gstatic.com` at
  request time rather than self-hosted — an extra DNS/TLS hop against LCP,
  and (independent of that) sends visitor IPs to Google on every load.
- `vite` is on 6.4.3; latest is 8.2.2 — two majors behind. `npm audit`
  is clean (0 vulnerabilities) as of this check, but nothing in CI gates
  future regressions the way `verify-links`/`verify-resonances` gate
  content regressions.
- ~~The `(!) Some chunks are larger than 500 kB` Rollup warning~~ **Fixed
  (3.10.0).** All ten scenes moved behind dynamic `import()` — see the
  3.10.0 entry below. The warning is gone (`chunkSizeWarningLimit` raised
  to 600 for the one legitimate large chunk left, three.js's own vendor
  chunk, documented in `vite.config.js`). Note the honest caveat in that
  entry: this doesn't shrink first-visit bytes yet, since every scene's
  preview thumbnail still needs its full module — that's tracked
  separately as an open follow-up, not silently dropped.
- **Preview/full split — done, 2026-08-31 (3.10.3).** Five of ten scenes
  changed: Harmonics (3.10.1), Orrery (3.10.2, partial — audio only),
  Sphere/Scroll/Theater (3.10.3). Beamline and Library assessed and
  skipped for real architectural reasons, not shortcuts (Beamline has no
  self-contained full-mode-only code; Library's preview needs the real
  catalog to lay out the shelf's own geometry, not just to texture it).
  Orbiter/Butterfly/Outside not touched — see the Tier 2 call below.
  Pattern that held across the whole arc: every "sphere-pattern" scene (all but
  theater.js/scroll.js) builds its `animate()`/`dispose()` as ONE unified
  function where genuinely shared per-frame work (orbital motion, ambient
  particles, cellular automata, physics sims) is interleaved with
  full-mode-only interaction in the same function body — splitting that
  safely means restructuring `animate()` itself across a module boundary,
  real risk for what the survey already showed is often a small payoff
  (shared geometry/physics dominates most scenes' size either way). The
  one reliable win-shape: a self-contained full-mode-only subsystem with
  no closures over scene/camera/renderer state (Harmonics' cross-scene
  text resolution, Orrery's poster audio, Sphere/Scroll/Theater's own
  `.text.js` content). **Checkpoint, computed from real build output:**
  first-visit gzip is roughly 306kB, of which three.js's own vendor chunk
  is 142.5kB (46.6%, not prunable — genuinely needed by the 3D preview
  thumbnails). This arc keeps about 82kB gzip of content out of that
  number entirely, deferred to click-time. Tier 2 (Orbiter/Butterfly/
  Outside) was explicitly not pursued: the remaining eager `.text.js`
  content across all three sums to under 2.5% of the total even in the
  best case, and Orrery/Beamline already set real precedent that this
  scene shape (continuous, interleaved physics/animation loops) usually
  has nothing safe to extract. Full detail, exact byte breakdown, and
  reasoning per scene in the 3.10.1/3.10.2/3.10.3 entries above.

This section should get revisited on its own cadence going forward —
next time, check whether the items above got resolved, and run the same
"what's actually current now" search again rather than assuming this list
is still accurate.

## Standing notes — build tooling, generated output, SEO

Rules that earned their place by being learned the hard way. They apply to any
future build-step or search-visibility work, not just the entry that produced
them. Read these before adding anything that runs at build time.

- **Hook the command people actually run, not the one the docs say to run.**
  Verification around here is almost always a bare `npx vite build`, not
  `npm run build`. Anything that must happen on every build belongs in a vite
  plugin, not chained into the npm script — otherwise it silently no-ops during
  exactly the step meant to catch problems, and the build "passes" while
  producing incomplete output. This is why `scripts/prerender.js` runs from a
  `closeBundle` hook (1.7.0). Corollary: read the resolved `outDir` from config
  rather than hardcoding `dist`, or a `--outDir` build writes to the wrong place.
- **Derived artifacts get generated, never hand-maintained.** `sitemap.xml` sat
  stale at one URL for months because it was a file someone had to remember to
  edit. If a file's correct contents are a function of something else in the
  repo, generate it from that thing. The same goes for anything that has to
  agree with a list of scenes, pages, or routes.
- **Published copies import; they never copy.** Content lives in a `.text.js`
  module colocated with the scene that shows it (`src/scenes/<name>/<name>.text.js`
  — see the "Per-scene folder structure" convention below; `src/text/` doesn't
  exist as of 2.1.0), with no rendering attached, and anything that republishes
  it — a page, a feed, an export — imports that same module. Two copies of the
  same paragraph will drift, and the drift is invisible until someone notices
  the site and the archive disagree. When moving content to make this true,
  deep-compare the moved constants against `HEAD` and confirm lossless before
  shipping.
- **Client-rendered content is invisible content.** Anything built inside a
  click handler is unreachable to crawlers, which run JavaScript but don't
  click. Any new scene that carries real writing needs a `/text/` page in the
  same pass, or it ships unfindable — and the whole point of 1.7.0 was that this
  had quietly been true of everything for as long as the site existed.
- **A field the scene doesn't render was withheld on purpose.** Before
  republishing any data-module field, grep the scene for what it actually
  displays — not what the module contains. library.js keeps its `note`
  assignment commented out with Scott's reason attached ("I'm not sure I want
  it there yet", 2026-07-23), and 1.7.0 published all 97 of them anyway,
  editorial TODOs included, on the reasoning that they were the best writing in
  the file. That reasoning was true and irrelevant. "Is this good?" is the wrong
  question; "does the site show this?" is the right one. Same discipline as the
  copyright call on `excerpt`, and it's the one that got missed — a guard you
  chose to build doesn't cover the case you never thought to check.
- **Verify a deploy through a cache-buster.** The first fetch of the homepage
  after the 1.7.0 deploy served a stale copy missing the new link; `?cb=1`
  returned the current one immediately. Hashed asset filenames make JS/CSS
  self-busting, but `index.html` itself is cached at the edge, so a
  freshly-deployed page can look unchanged for a while. Don't diagnose a
  deploy from an uncache-busted request.
- **A filter that matches nothing looks exactly like a category that's empty.**
  1.7.1 verified the library page by checking that the bad thing was absent, and
  the bad thing was absent — but nobody checked that everything present was
  accounted for. A `type === 'box'` filter against data that says
  `divination_box` dropped two entries silently for a day while the page's own
  description advertised them. Any code that routes records into buckets should
  assert that the buckets sum to the input, and fail the build if they don't.
  Absence-checks and completeness-checks are different checks; the first one
  passing tells you nothing about the second.
- **Report a measurement with its method.** Word counts, ratios, and "N checks
  passed" are all method-dependent, and quoting a number from an earlier run
  after changing the method produces a real error (caught in 1.7.0: 40,267 vs
  39,930, same build, different counter). State the ruler alongside the number.
- **Keep two different kinds of unverified separate.** "Not verified live" means
  no browser route existed. "Not independently verifiable" means it was checked
  by a script whose output only ever existed in-session, so the person reading
  the note can't confirm it without the same artifacts. Both deserve saying;
  conflating them makes the second one sound stronger than it is. Give the
  reader a concrete spot-check they can run themselves.
- **Scope untestable server config narrowly.** Apache rewrite rules can't be
  tested from here. When extending them, add a new rule scoped to the new path
  rather than generalizing a proven one — a bad regex confined to `/text/` costs
  a few pages, the same mistake in the root rule can loop the homepage (1.7.0,
  following 1.2.3).
- **A script only wired as an npm pre-lifecycle hook ("prebuild" etc.) doesn't
  actually run.** Verification around here is almost always a bare
  `npx vite build`, which skips npm's own script lifecycle entirely — the same
  reason `scripts/prerender.js` runs from a `closeBundle` vite plugin hook
  (1.7.0) is why `scripts/verify-links.mjs` runs from a `buildStart` plugin hook
  (2.3.0) instead of a `"prebuild": "npm run verify-links"` line, which was
  the first draft and would have silently never fired. Anything that must
  gate every build belongs in `vite.config.js`, not `package.json`'s
  `scripts` block.
- **Linking & addressing: one scheme, one store.** Every scene's pieces carry
  a stable, unique-*within-that-scene* `id` (a real field on the piece, e.g.
  `sphere.text.js`'s fragments, never derived from a title or any other
  mutable text) — library's items were the original model for this; every
  other scene migrated onto it in 2.3.0. A link between two pieces —
  same-scene or, once anything actually does that, cross-scene — is one row
  in `src/links.js`, addressed by `{ scene, id }` pairs, not a value
  hand-authored into two different scenes' own files. `getOutboundLinks`/
  `getInboundLinks` (`src/links.js`) are how a scene reads its own links back
  out, including ones where it's only the target — see that file's own header
  for the full model and scripts/verify-links.mjs for how it's kept honest.
  Any future scene that wants clickable cross-piece links reads and writes
  `src/links.js`; it does not grow its own local link table the way sphere/
  orbiter/scroll/library each independently did before this.

## Per-scene folder structure & markup conventions

Established across 2.1.0 (folder restructure) and applied consistently to
every scene since. Read this before touching any scene's markup, styles, or
adding a new scene.

- **One self-contained folder per scene.** `src/scenes/<name>/<name>.{js,css,
  html}`, plus `<name>.text.js` (or `<name>.<thing>.js` for a scene with more
  than one data module, e.g. library's `library.text.js` +
  `library.cdRack.js`, or scroll's `scroll.text.js` + `scroll.bodies.js` +
  `scroll.ogham.js`) for anything that's real writing/content rather than
  scene logic. Components that aren't scenes (colophon) follow the same
  pattern one level up: `src/components/<name>/<name>.{js,css,html,text.js}`.
  Nothing about a scene should live outside its own folder except the shared
  `src/utils/sceneKit.js` grab-bag and the one-line registration in
  `src/main.js`.
- **Static shell markup lives in `<name>.html`, imported as a raw string.**
  `import fooHtml from './foo.html?raw'` at the top of `foo.js`, parsed via
  `parseHTML()` (`src/utils/sceneKit.js`) — a `<template>` element under the
  hood, so the string becomes a real, safely-queryable `DocumentFragment`
  before anything touches the live DOM. The dividing line for what goes in
  the `.html` file vs. stays JS-built: genuinely static structure (a panel's
  skeleton, a hint paragraph's fixed wording, a button) goes in the file;
  genuinely per-instance/data-driven content (a library spine's title, an
  orrery placard's found text pulled from `.text.js`, per-item DOM built in
  a loop) gets set via `textContent`/`innerHTML` on the parsed elements
  after mount, same as it would if hand-built. A scene with real preview-vs-
  full-mode branching (theater, library) keeps both mutually-exclusive
  fragments in the one `.html` file, since only one is ever mounted per call
  — see theater.html's own header comment for the reasoning.
- **Classes for styling; ids only where something genuinely needs one.** A
  real id is justified by exactly two things: it's the target of an ARIA
  idref (`aria-labelledby`, `aria-describedby`, `aria-controls` all require
  a real id per spec — every scene's panel title is the recurring example,
  e.g. `library-panel-title`), or the code needs `document.getElementById`
  / global DOM uniqueness (scroll's `scroll-svg-defs` guards against double-
  injecting its SVG filter defs across repeat scene visits; its three
  `<filter id="...">` elements are ids because CSS `filter: url(#id)`
  requires one). Everything else — a local `panel.querySelector(...)` scoped
  to one scene instance, a button a closure already holds a reference to —
  converts to a class with no functional difference, and should. When an
  element keeps its id for one of the two reasons above, give it a class
  too if it also needs styling (e.g. `id="library-panel-title"
  class="library-panel-title"`) — the id is there for the ARIA relationship
  alone, not doing double duty as a style hook.
- **Semantic HTML, fewer divs.** Reach for `<section>`, `<aside>`, `<nav>`,
  `<h1>`–`<h6>`, `<blockquote>`, `<figure>` before a bare `<div>`/`<span>`
  wherever a native element's meaning actually fits — a panel's title is a
  real heading (`<h2>`, still `tabindex="-1"` and focusable the same as a
  div was), a non-modal in-scene read-more panel is `<aside role="dialog"
  aria-modal="false">`, the site's one true modal (colophon) is `role=
  "dialog" aria-modal="true"`. A `<section>` with its own `aria-label` or
  `aria-labelledby` already implies an accessible landmark region — no need
  for an explicit `role="region"` alongside it. Converting a `<div>` to a
  heading/paragraph tag changes its user-agent default margins (headings
  carry top margin, paragraphs carry top+bottom) — reset them explicitly in
  CSS (`margin: 0 0 <old-bottom-value>`) so layout stays pixel-identical;
  every conversion this round called this out in a comment at the site of
  the change. Don't force semantics that don't fit just to avoid a div —
  scroll.js's excerpt text stays a plain `<p>`, not a `<blockquote>`, per
  Scott's own explicit call (see library.js's populatePanel comment) that
  quoted excerpts read better as plain text there.
- **Text data is real content, not scene logic — colocate it, but keep
  scene and prerender importing the same module.** Every `.text.js` (or
  `.<thing>.js`) module a scene imports must also be the exact module
  `scripts/prerender.js` imports for that scene's `/text/<name>/` pages —
  moving one without the other breaks the build (prerender.js's imports are
  live code, not just documentation) or silently forks the content into two
  copies that drift. `src/text/` as a shared top-level folder is gone as of
  2.1.0 — every module that used to live there moved into the scene folder
  that actually uses it.
- **Any new WebGL scene must wire its preview tile into
  `mountClippedPreviewCanvas` (sceneKit.js).** The landing page's
  `.preview-container` tiles are meant to be circular (`border-radius:50%`
  + `clip-path:circle(50%)`), but a sufficiently heavy WebGL canvas gets
  promoted to its own GPU compositing layer in Firefox and ignores that
  clip entirely — the tile renders as a plain square. First hit and fixed
  for leaf/orrery around 1.0.36-1.0.41 (full diagnostic history in this
  file); the fix itself lives in `sceneKit.js` and is opt-in per scene, not
  automatic, so it does nothing for a scene that never calls it. Harmonics
  and Outside were both built after the fix already existed and both
  shipped with the bug anyway (fixed in 3.9.2) because neither one was
  wired in — they just used the older, naive `container.appendChild
  (renderer.domElement)` pattern that predates the fix. Any scene with a
  `THREE.WebGLRenderer` needs, in its `preview` branch: skip the direct
  `appendChild`, call `mountClippedPreviewCanvas(container, renderer)`
  instead, add `clippedPreview?.blit()` right after `renderer.render(...)`
  in the animate loop, and `clippedPreview?.dispose()` in `dispose()` — see
  orrery.js, beamline.js, harmonics.js, or outside.js for the exact
  four-point pattern. Lighter scenes (sphere, butterfly, scroll) haven't
  hit this and clip fine via plain CSS, but there's no reliable weight
  threshold to predict which will — the safe default for any new WebGL
  scene is to wire the fix in from the start rather than wait for a Firefox
  screenshot to catch it.
- **Any new scene needs a secret word for the status-bar easter egg —
  abstract/thematic, never a literal noun for what's on screen.**
  `PM_GLIMPSE_WORDS` in `main.js` (see "Status-bar easter egg" comment
  there) keys every scene's `pmGlimpse('<key>')` hover trigger to a word
  that flickers into the browser tab title for ~1.1s on a 1-in-100
  hover/focus chance. Look at the existing set as a whole and the pattern
  is consistent: sphere → "zen archery", butterfly → "complexity", scroll →
  "savagery", orbiter → "atmosphere", orrery → "will", library → "medium",
  beamline → "emergence", harmonics → "vibe", outside → "bloom". None of
  these name the rendered object (no "sphere," "wings," "star field," or
  "flower") — every one names the *idea underneath* it: a mood, a theme, an
  abstract concept the scene is really about. That's the actual bar for a
  good word here, not just "Scott's own call, ask first" (though it is
  that too) — a proposed word should be judged against this pattern before
  it ships.
  Case in point, 2026-08-25: a brief (drafted externally, on Scott's
  behalf, by another assistant) called for changing Outside's word from
  "bloom" to "lotus." Made the change as asked, no pushback — but "lotus"
  is exactly the kind of literal, on-the-nose choice the existing set
  avoids (it just names the flower Outside already renders); "bloom" is
  the abstract-verb version of the same image, matching "will" and
  "atmosphere" and "emergence" in register. Scott reverted it back to
  "bloom" unprompted and called it out as the better call. Lesson: when a
  future brief — from Scott directly, or drafted on his behalf by another
  assistant — proposes a literal word for this slot, that's worth a
  flagged second look before implementing verbatim, not just a compliant
  edit. A new scene missing an entry fails silently either way
  (`pmGlimpse` no-ops on an unknown key rather than showing "undefined"),
  so there's no runtime signal forcing the question — it has to be asked.
- **A mobile viewport check and a keyboard/a11y check are part of shipping
  any scene or feature change, not a separate occasional pass.** Both were
  previously treated as their own standalone QA rounds (see the 2.x-era
  "Mobile QA pass" / "Accessibility audit" entries); as of 2026-08-25
  they're folded into the normal verification step for any visual or
  interactive change, the same way a `npx vite build` and a live check
  already are. Concrete case that prompted this: Outside's petal-touch
  interaction (pulse + chime) had had zero keyboard equivalent since the
  v3.5.0 pivot removed its old panel — every other click/touch-driven
  WebGL scene on the site (harmonics, library, orbiter, sphere, orrery,
  beamline) has a `createJumpList` (sceneKit.js) wired in as the keyboard/
  screen-reader path, but Outside's own touch system was raycast-only, and
  the gap went unnoticed for months because verification here has
  defaulted to a desktop-mouse Chrome run. Fixed in the same pass (a
  `createJumpList` over the five petals + an `aria-live` region announcing
  which one fired, reusing the exact same `triggerPulse`/`triggerChime`
  calls the mouse path uses — see outside.js's own comment at the jump-
  list call site).
  Going forward, before shipping: (1) any new click/touch-driven
  interaction on a WebGL canvas needs a `createJumpList` equivalent unless
  the scene is genuinely passive/non-interactive (butterfly, the nebula
  backdrops); (2) any new persistent DOM control (toggle, button) gets a
  real keyboard-focus-and-activate check, not just a glance at its aria
  attributes — an `aria-pressed` that's never actually reachable by Tab is
  no better than one that's missing; (3) resize the browser to ≤600px
  width (this project's own existing mobile breakpoint, see main.css) and
  confirm no layout collision before shipping a visual change, the same
  spirit as the 1.0.11/1.0.40 mobile bugs caught this way. One honest
  limitation of this sandbox, noted rather than glossed over: the
  browser-automation environment used for live verification caps window
  width around 500px and can't dispatch genuine touch events, so a mobile
  check here confirms responsive CSS at a narrow-but-not-true-phone width
  and confirms touch-adjacent code paths exist, not a literal on-device
  touch test.
- **A genuinely site-wide, persistent control belongs at the shared
  index.html/main.js level, not duplicated into each scene's own
  body-level chrome.** The distinction that matters: `#pm-nav` and
  `#site-title` are the actual shared layer — one implementation, present
  identically on the landing page and every scene, wired once in main.js.
  Each scene's own title/hint/sound-toggle (e.g. `outside.html`/
  `outside.js`) is a *different* thing that looks similar — scene-owned
  markup, appended/removed on that scene's own mount/dispose, tinted to
  that scene's own palette, and (for the sound toggle specifically) only
  present on the 2 of 10 scenes that actually have sound. A brief asking
  to "match the sound toggle" for something that needs to appear
  everywhere is really asking to match the site's pill-button/icon-button
  *grammar*, not to literally clone an element that doesn't exist on 8 of
  the 10 scenes it needs to appear on. Case in point, 2026-08-25: the
  fullscreen toggle (see 3.9.5 below) is genuinely site-wide, so it's one
  `<button id="fullscreen-toggle">` in `index.html`, wired once in
  `main.js`, sharing `#site-title`'s neutral white/black scrim treatment
  and z-index tier (400) rather than any one scene's accent color — not
  ten copies. Placed at `top:4.5rem; left:1.2rem` specifically because
  every scene's own `-hint` rule already owns `top:4.5rem; right:1.2rem`
  (confirmed by checking every scene's CSS, not assumed) — the opposite
  corner, same "clears `#pm-nav`" distance, so it can never collide with
  per-scene chrome on any of the ten.
  One real gotcha hit while building it, worth remembering: a `hidden`
  attribute (used to withhold the button entirely on platforms without
  the Fullscreen API, e.g. iOS Safari) only actually hides an element if
  nothing with higher CSS specificity than the UA stylesheet's plain
  `[hidden] { display: none }` sets its own `display`. An id selector
  (`#fullscreen-toggle { display: flex; ... }`) beats that attribute
  selector, so without an explicit `#fullscreen-toggle[hidden] { display:
  none; }` override, `hidden` would silently stop hiding anything the
  moment the element also has an id-level `display` rule — checked
  against the actual cascade, not assumed to just work.
- **Continuous or generative audio triggering must be scheduled off
  `AudioContext.currentTime`, never decided inside the render loop.** A
  real, already-encountered failure mode, not a hypothetical: Outside's
  ambient chime bed used to decide "should a note fire" once per
  `requestAnimationFrame` frame (`Math.random() < rate*dt`) — but rAF
  throttles hard in a backgrounded tab (first caught during the
  curtain-motion verification pass, see the Firefox-preview-tile entry's
  neighbor in memory: this sandbox reports itself backgrounded even while
  focused, and the render loop stalls). Anything gating audio on that loop
  goes silent exactly when backgrounding happens, the opposite of
  "persistent background audio." Fixed in 3.9.5 with the standard
  lookahead-scheduler pattern (Chris Wilson, "A Tale of Two Clocks"): a
  `setInterval` tick, independent of rAF, looks a short window ahead of
  `audioCtx.currentTime` (the audio hardware's own real-time clock, which
  keeps advancing in a hidden tab even when rAF and ordinary timers slow
  down) and schedules every note due inside that window via its own
  oscillator's `.start(exactTime)` — see `scheduleAmbientNotes()` /
  `startAmbientScheduler()` in `outside.js`. Any future scene with its own
  generative/ambient (not purely one-shot-on-click) audio should use the
  same pattern from the start rather than wiring a fresh instance of this
  bug.
- **A scene's bottom-center title/subtitle anchors to `--title-block-bottom`
  (main.css `:root`), never a separately-eyeballed offset.** Established in
  the 2026-08-25 site-wide title consistency pass: every scene converged on
  uppercase/tracked/bottom-center for its title, with an optional subtitle
  in a visually secondary treatment directly beneath (never replacing the
  title). Markup pattern: a wrapper (`position:fixed; bottom:
  var(--title-block-bottom); left:50%; transform:translateX(-50%)`,
  `display:flex; flex-direction:column`) containing the title span first,
  subtitle span(s) after — this grows the block *upward* as lines are
  added, so its bottom edge (the point closest to `#site-title`'s footer
  pill) never moves regardless of line count. Mobile gets its own
  `--title-block-bottom-mobile` on the same wrapper.
  Real bug, caught live rather than assumed safe: the shared var shipped
  this pass at `3rem`, sized against a single-line title and never actually
  measured against `#site-title`'s real footprint. `getBoundingClientRect()`
  on Beamline's block (the one scene with three lines — title + two-line
  epigraph-as-subtitle) showed only ~3px of true clearance between the
  block's bottom edge and the pill's top edge — invisible on a short,
  narrow subtitle (Orbiter, Library) but a real visible overlap once a
  subtitle's text happened to sit entirely within the pill's horizontal
  footprint, made worse by every title's own text-shadow blur (12–20px)
  bleeding straight through a 3px gap. This wasn't Beamline-specific — the
  block's bottom edge sits at the same distance from the pill on every
  scene regardless of line count, so all nine scenes referencing the var
  had the same razor-thin margin; it just hadn't been *visibly* triggered
  yet. Fixed by raising `--title-block-bottom` to `4.5rem` (~27px real
  clearance) rather than patching Beamline in isolation. Lesson: a shared
  CSS-var safe-zone still needs a live `getBoundingClientRect()` check
  against the thing it's meant to clear, not just an eyeballed value that
  happens to look fine on the first scene it's tried against.
  Scroll is the one exception to the "just use the shared var" rule,
  because it's the one scene whose own body content actually scrolls
  underneath this same bottom band — see `--footer-safe-zone` below.
- **`--footer-safe-zone` (main.css `:root`) is for an actual SCROLLABLE
  content region sharing the footer's bottom band, not fixed decorative
  title text — Scroll is currently the only scene that needs it.** Padding
  at the end of scrollable content only protects the last few lines; the
  scrollable viewport's own box has to stop short of the reserved band
  instead (`height: calc(100% - var(--footer-safe-zone))`), so real
  paragraph text can never render underneath fixed chrome at *any* scroll
  position, not just the start/end — see `scroll.css`'s `.scroll-viewport`
  rule and its inline comment for the full diagnosis. Two real collisions
  found and fixed here in the same pass, not one: first, `#site-title`'s
  footer pill was rendering directly over Scroll's own body text
  mid-paragraph (fixed by introducing this var at `4.5rem`); second, once
  Scroll gained its own bottom-center `.scroll-title` in this same pass,
  *that* title — also `position:fixed` chrome in the same band, sitting
  above the footer — started colliding with scrolling body text the exact
  same way, since `4.5rem` only cleared the footer, not the title now
  floating above it. Caught live by scrolling through multiple depths, not
  just checking the top of the scene. Raised to `7.5rem` to clear both.
  General lesson for any future scene with genuinely full-width scrolling
  body content (unlike every other scene's narrow side panel, which
  structurally never reaches the horizontally-centered footer): the
  reserved band has to clear *every* piece of fixed chrome stacked in it,
  not just the outermost one — check what's actually anchored in that
  space before picking a value, and verify by scrolling through the whole
  range live.
- **A site-wide webfont swap does not automatically extend to
  Canvas-drawn text (`ctx.font = '...'`) — it needs an explicit
  font-load guard, not a plain find-and-replace.** Real scope boundary
  hit in the 3.9.7 Arapey swap, then closed in 3.9.8: the shared
  editorial serif (`'Times New Roman', serif`, CSS-declared, DOM text)
  converted cleanly everywhere it appeared in 3.9.7, because DOM text
  automatically reflows once a `@font-face` finishes loading — no race
  to worry about there. `beamline.js`'s station-placard body text and
  `butterfly.js`'s axis-label sprites are drawn onto an offscreen
  `<canvas>` and baked into a static `THREE.CanvasTexture`/bitmap;
  if that draw call runs before a webfont has finished loading, the
  canvas silently falls back to the next generic in the stack and —
  unlike DOM text — never gets a chance to redraw once the real font
  arrives on its own. 3.9.7 left both on `"Times New Roman", serif`
  rather than risk that; 3.9.8 added a real guard to each and switched
  them to Arapey:
  - `beamline.js`: `labelFontsReady` (a `document.fonts.load(...)`
    promise) is kicked off once at scene setup — as early as possible,
    maximizing the time it has to resolve before a user's first click —
    and `showLabel()` (now `async`) awaits it before generating each
    station's texture. Every click regenerates the texture anyway (a
    pre-existing pattern, not new), so this only matters for whichever
    station happens to be the very first one clicked.
  - `butterfly.js`: draws its ~30 unique symbol textures once,
    synchronously, at scene mount — so a stale bake here would be
    permanent for the scene's whole lifetime, not just one label.
    Each texture keeps its own `redraw()` closure over its canvas/ctx;
    the scene renders immediately with whatever's available (same
    synchronous-mount contract every other scene follows), and a
    `document.fonts.load(...).then(...)` fires each texture's
    `redraw()` + `needsUpdate = true` once Arapey actually resolves —
    updates every sprite sharing that texture object at once, no need
    to walk and reassign 220 sprite materials individually. A
    `symbolsDisposed` flag (set in `dispose()`) guards the callback
    from touching an already-disposed texture if the scene unmounts
    before the font finishes loading.
  Verified the guard actually does something, not just that it compiles
  clean: `canvas.measureText()` with `'22px "Arapey", serif'` measures
  narrower than the same string in a knowingly-bogus font name (which
  the browser measures identically to the plain generic fallback) —
  confirms Arapey is the font actually in use, not silently falling
  back, more reliable than eyeballing tiny italic canvas glyphs in a
  screenshot.
  `library.js`'s `BOOK_TREATMENTS`/`DISC_TREATMENTS`/`CD_TREATMENTS`
  remain a separate, unrelated case, untouched by either pass: those
  intentionally cycle through *several* different system serif/sans
  fonts (Georgia, Times New Roman, Palatino, Verdana, ...) as a variety
  mechanism so shelf spines don't look uniform — see that file's own
  comment at `BOOK_TREATMENTS` — not an instance of "the site's shared
  serif" at all. `layoutSmallCaps`'s Orbitron usage in `beamline.js`
  (the "STATION N OF M" line, same texture) also has no font-load
  guard — a pre-existing gap, out of scope for this pass, flagged rather
  than silently left for a future reader to rediscover.

## Annotated math — where to start tuning

Comments-only pass (2026-08-06): the real math in each scene now has
line/block-level comments in the source explaining what it implements, why
each term is shaped the way it is, and which constants are safe to play with
vs. structural. No logic changed — this section is just a map of where to
look first.

(File paths below updated 2.1.0 to the current per-scene-folder locations —
see "Per-scene folder structure" under Standing notes. The math and constants
described are unchanged.)

- **`src/scenes/orbiter/orbiter.js`** — a p-orbital electron wavefunction (rejection
  sampling of `r²·e^(-r/a0)·cos²θ`) plus a small tetrahedral "quark shimmer"
  nucleus. Start with `A0` (lobe size), `R_MAX`/`F_MAX` (sampling envelope —
  raise `F_MAX` if the render looks sparse), and the nucleus's isotropic
  radial-sampling constants. Also documents a real, verified bias in
  `buildSatellites()`'s random-unit-vector construction (biased toward cube
  corners, not fixed by the 1.3.0 note's octant check) — left as a comment
  per scope, not corrected.
- **`src/scenes/beamline/beamline.js`** — three independent systems worth knowing
  apart: a real Conway's Game of Life (B3/S23) driving the `caPoints` growth
  lattice (`CA_COLS`/`CA_ROWS`/`CA_STEP_INTERVAL`/`CA_SEED_DENSITY` are the
  tunables; the birth/survival thresholds 2/3/3 are structural — they define
  the rule), a Lévy-flight (Pareto power-law) step distribution for vessel
  movement (`LEVY_MU`/`LEVY_L_MIN`/`LEVY_L_MAX`/`LEVY_FORWARD_BIAS`), and an
  elliptical radial edge-falloff applied twice — once to the terrain height
  field, once (more recently) to the point lattice's density/jitter/
  brightness (`EDGE_FALLOFF_START`/`CA_EDGE_START` are the tunable band
  widths; the plane-half and center constants are structural anchors).
  fBm/ridged-multifractal terrain noise is also annotated (`persistence`/
  `lacunarity`/octave count).
- **`src/scenes/butterfly/butterfly.js`** — the actual Lorenz attractor (not a
  stylized approximation): `SIGMA`/`RHO`/`BETA` are the classic chaotic
  parameters (structural — `RHO` below ~24.74 collapses the chaos into a
  fixed point), `DT` is the Euler-integration step size (tunable for
  smoothness vs. speed). `TRAJECTORIES`' near-identical starting points are
  there specifically to show sensitive dependence on initial conditions.
- **`src/scenes/orrery/orrery.js`** — real solar-system data (`au`, `relDiameter`
  in `PLANET_DATA`) compressed with `Math.sqrt` to fit a ~100x real ratio
  into a small room while preserving order — genuine data, deliberately
  non-linear display scaling. The orbital `speed` in `orbits.push()` is
  explicitly NOT Kepler's third law (that would freeze the outer planets
  for any human viewing session) — it's a linear-by-index legibility
  simplification, documented as such. `innerR`/`outerR`/`minSize`/`maxSize`
  are the tunable screen-space bands.
- **`src/scenes/sphere/sphere.js`** — genuine geodesic sphere subdivision, though
  the subdivision algorithm itself is `THREE.IcosahedronGeometry`'s built-
  in (not custom code); `detail` is the tunable face-count/smoothness knob.
  Also documents the label system's real vector math: a normal·view-
  direction dot product for backface visibility/fade, and an `atan2`-based
  screen-space angle recovery for keeping label text upright as the sphere
  rotates.
- ~~`src/scenes/leaf.js`~~ — Leaf (and its `buildFoliageClump()` per-vertex
  outward-jitter technique) was retired and deleted 2026-08-07 rather than
  picked back up; its one piece of writing lives on in the scroll now (see
  2.1.0 below). Removed from this map since the file no longer exists.

## Watching (no action needed yet)

- **Scene file size.** orrery.js (~2,320 lines) and library.js (~1,800) are now
  the two largest scene files by a wide margin. theater.js came off this list
  in 1.7.0 — moving its script content to src/text/theaterScript.js took it
  from ~1,580 lines to ~710, which is the same split this note suggested and a
  fair illustration of how cheap it is when the extracted part is self-contained.
  Not a current problem — each is genuinely self-contained scene-specific
  complexity (procedural textures, a first-person rig, generative content
  variety), not copy-paste bloat; sceneKit.js already owns the cross-scene
  duplication that would otherwise cause this. Flagging so it doesn't sneak up
  unnoticed if any of the three needs another big feature pass. If it ever is
  worth trimming, orrery.js's texture generators and first-person rig are the
  two most self-contained chunks to split out first.

## 6.0 (2026-09-06)

**The audit that had to run rather than read.** Scott: *"go through the code
and challenge every claim the comments make. if they're wrong, delete 'em. I'm
sick of this."*

5.0 had already done this — ninety-four findings — and had recorded its own
weakness afterwards: it was right about every case where a comment ASSERTED
something checkable by reading, and wrong about all seven where the answer
needed a MEASUREMENT. So 6.0 was designed against that. Ten parallel agents,
each with a browser, a freeze recipe and one instruction: execute it, do not
reason about it. Findings marked VERIFIED or HYPOTHESIS; almost all VERIFIED.
Roughly 130 of them, in `PUNCH-LIST-6.0.md`.

### The rule the whole release exists to produce

`STANDARDS.md` now carries it as non-negotiable:

> **A measurement in a comment must be re-runnable, or it must not be there.**
> A committed script prints it and the comment cites the script; or a build gate
> derives and enforces it; or the comment states the MECHANISM instead of the
> magnitude. If none applies, delete the number.

Two corollaries, both of which had been violated the day before it was written:
a measurement taken with a scratch harness is not one anyone else has, and
*"measured live"* is decoration rather than evidence — the audit found three
claims carrying exactly those words that were false.

### The most useful section is the one about the same day's work

Five of the worst findings were in code written hours earlier, by the same
process that produced the list. Scroll's "swinging" edge shadow did not
measurably swing (peak 7/255, zero pixels over threshold) and its sliding patch
wash did not slide; both were removed rather than amplified, because a 12px band
at 0.2 alpha cannot swing visibly without the excursion reading as a strobe —
the thing the candle rewrite existed to remove. The smoke's "emergence from
behind the pill" was zero pixels inside the pill for 92% of its cycle. The
Orrery's man-door opening rendered zero pixels, sealed inside its own frame box.
And turning round at the Orrery spawn showed only brick, both doors off-frame,
under a comment saying the first thing a visitor sees on turning round is how
they got in.

Worst, and exactly the sin: `medium.text.js` carried a table of measured numbers
as the evidence for 5.0's geometry change, quoted as though it came from
`scripts/medium-spell.mjs`. It came from an uncommitted scratch harness and does
not reproduce. The bench now BUILDS the old equal-angle board and runs both
through the same session, so the comparison is re-runnable — and it contradicts
the claim: vowel share 33.6% to 34.0%, not 31.1% to 34.6%, and the
plausibility-off control moves further than the on condition does, which breaks
the "the lexicon getting a fairer board rather than the board being tilted"
argument outright. What survives is the letter rate, up 13%.

### And the audit demonstrated its own subject, in the other direction

Four Harmonics findings are false. Searching for the strings they quote returns
nothing: each of those comments had already been corrected, in this codebase's
usual form — *"an earlier version of this note claimed something the mapping
cannot deliver. It said..."* — and an agent reading for drift quoted the
retracted claim without the sentence retracting it. **The audit mistook a
correction for the error it corrects.**

That is the mirror of the punch-list-as-record warning in the document's own
header. There, past tense read as a present claim; here, a quoted-and-retracted
claim read as a live one. Both are prose ABOUT a claim being taken FOR the
claim — and it is a caution about the house style itself, because a comment that
scrupulously documents having been wrong contains its own false claim as a
quotation.

The countermeasure already in `WORKING-PROTOCOL.md` kills both: *comments should
explain what the code is, not the history of how it got there.* A comment with
no history in it has no retracted claim to be misread. The knowledge survives if
stated forward — not "it used to say the clusters land on different harmonics",
but "locking pulls every component's rate into the middle of the window, so the
steady state is a broad unison".

### The gates that could not fail

The worst tier, because a passing gate that cannot fail is indistinguishable
from no gate.

- **`verify-landing`'s headline assertion** compared `tileLayoutHeight(fit)`
  against the budget inside `tileLayout` — two expressions built from the same
  three terms in one module. Largest measured overshoot across the whole matrix:
  **-0.025px** against a +0.5 threshold. The 4.11.0 bug it was written for passes
  silently whenever the omission is shared, which it always is when one module
  owns both sides. `TILE_GAP` and `LIST_PAD` are constants DESCRIBING CSS, so the
  stylesheet is a second source that is not itself: it reads `#scene-previews`'
  gap and padding out of `main.css`, asserts the constants match, and accounts
  from the CSS values. Four break tests now fire where three previously did
  nothing — including the shared-omission case that used to pass.
- **Four verifiers** used `` `file://${process.argv[1]}` ``, which does not
  percent-encode, so from any path containing a space the CLI branch never ran
  and the script exited 0 having verified nothing. Two other verifiers in the
  same directory carry a paragraph forbidding exactly that.
- **`verify-counts`** matched one physical line at a time, so any claim that
  wrapped was invisible; the `multiline` escape hatch existed for it and was set
  on one row of eleven. Every claim now also gets a joined-comment view. It
  immediately found four stale counts that had been hiding, one of which no audit
  had reported. Checked counts went from 27 to 51.

### Tier 1, in one paragraph each

**The tile focus ring had never rendered** — a box-shadow paints below in-flow
descendants and an opaque canvas fills the button; the 334 surviving pixels were
a sub-pixel leak at the mask's rim. Redrawn on a positioned pseudo-element:
149/255 across 4,066 pixels. **Library's focus trap** collected 265 unfocusable
elements of 283, so Shift+Tab from the skip link called `focus()` on a dead node
and went nowhere; `getClientRects()` does not catch a button inside a closed
`<details>` (it reports a box and refuses focus) — `checkVisibility()` does.
**Harmonics' 76 jump-list buttons** all read "Piece N" because the relabeller
queried the scene container and the list mounts on `document.body`. **Theater**
never announced scene changes. **Butterfly** ignored reduced motion for 26% of
the viewport; **Sphere's** three orbiting lights swept the shading across a
stopped sphere.

Contrast: five failures, every one with correct arithmetic against a background
the text does not sit on. The landing link measured **1.09:1** in a 400px band
of viewports where the fade had switched off at a width while the grid kept
scrolling; the nav icons **2.93:1** over the tile grid; Beamline's title
**1.00:1** where the rail crosses it; Library's ink backwards on 17 spines
because `THREE.Color`'s channels are linear-sRGB and were compared against a
perceptual threshold. Library's ink is now chosen by comparing the two candidate
inks, so there is no constant left to be wrong.

Effects painted and never seen: Beamline's deliberately blue sky motes cancelled
by a green material colour (the same file names and fixes that bug twenty lines
earlier for the dust); Orbiter's rim glow twenty times under the visibility
floor; its nucleus texture in the wrong colour space; its "kept faint so they do
not dilute the cloud" orbit rings writing depth and erasing it outright;
Outside's per-petal saturation collapsed to a tenth by a white emissive map
added after the palette work; and Outside's curtain billow — *"that distinction
is the entire effect"* — advancing its noise input by less than 1.0 in
thirty-five seconds.

### The wordmark's smoke, third attempt

Scott: *"I just wanted an emerging background to the letters that looked like
smoke but then retreated on mouseoff."*

Two mechanics. It is a **transition, not an animation**: a keyframe animation
bound to `:hover` does not reverse, it stops existing when the cursor leaves, so
the previous version vanished on a frame. A transition runs backwards for free
and the directions can be timed apart — ~0.6s ease-out in, ~1.2s ease-in out,
and that asymmetry is most of why it reads as retreating. And it sits **between
the pill and the letters**: `isolation: isolate` makes `#site-title` a stacking
context, so a `z-index: -1` pseudo-element paints after the element's background
and before its inline content. Without it the negative z-index resolves against
an ancestor and the haze goes behind the whole pill, which is where the previous
two versions lived.

Measured: blooms to 103/255 across 12,653 pixels, and returns to exactly the
rest pixels about 1.7s after mouseoff.

## 5.0.3 (2026-09-05)

**Smoke that emerges and curls.** Scott, once 5.0.2 made it visible enough to
see what it actually was: *"make it less two puffs and more background
emergence and curling."* Correct — the size fix exposed the real shape of it.
Two discs, rising in straight lines, appearing out of nowhere just above the
pill. Smoke does none of those three things.

- **Emerges rather than appears.** `z-index: -1` puts each wisp behind
  `#site-title`'s own background, which is `rgba(0,0,0,0.65)` and not opaque —
  so it reads at about a third of strength while still behind the pill and at
  full strength once it clears the top edge. No moment where it switches on.
  The mask fades the bottom out too, so it has no lower edge of its own.
- **A volume rather than a disc.** Five offset ellipses at falling alphas, so
  the blur has internal structure to work on. One radial gradient blurred is a
  dot at any size; five staggered ones is a column with filaments in it.
- **Curls.** Lateral drift that reverses — out, back across, out again — with
  small rotations, and blur growing 4px to 13px on the way up because smoke
  disperses as it cools. The two wisps curl opposite ways half a cycle apart
  on a 5.2s loop, so one is always mid-rise and the pair never reads as a pair.

Measured the same way as 5.0.2: 58 of 255 across 776 pixels, against 21 of 255
across 50 originally. Roughly three times the brightness and fifteen times the
area. Reduced motion still removes it outright.

## 5.0.2 (2026-09-05)

**Title centering, and smoke nobody could see.** Both from Scott looking at the
site rather than at a check.

### Centering: nothing to fix, and a standard that credits the wrong mechanism

Every bottom-anchored title measured by its GLYPH INK — screenshot with the
title, screenshot with the glyphs set transparent, diff the two — rather than
by its box, because the box is exactly what lies here. Offsets from viewport
centre at 1440x900: site-title +0.0, orbiter +0.0, outside +0.0, orrery -0.5,
medium -0.5, beamline -0.5, psyshell -0.5, harmonics -1.0, apollo -1.5. At
390x844: +0.0, -0.5, -1.0. The sub-pixel residue is glyph side-bearing, not
layout. Nothing needed touching.

The footer pill is exact and its mechanism is now demonstrated rather than
asserted: tracking 3.36px, glyphs sitting 1.68px inside their own box (half the
tracking, the invisible trailing letter-space), landing at 720.0.

**But STANDARDS.md credits the wrong mechanism.** It says flexbox "centers by
margin box without ever needing to know the element's own width, which
sidesteps the whole problem" — the problem being the trailing gap. It does not.
Flexbox centres the margin box and that box still contains the gap, so flexbox
alone lands exactly where `transform` did. Tested rather than argued: flexbox
left untouched, Apollo's negative `margin-right` removed, and the title moved
from -1.5px to -7.0px. Half the 10.24px tracking. The margin does all of that
work. Dangerous in a specific way — someone applying the standard to a new
title would use flexbox, skip the margin, and be 5px out with a document
telling them they are fine.

### The smoke was rendering and invisible, which are different things

`#site-title::before/::after` are a hover flourish: two puffs curling up off
the wordmark. Scott: *"I'm not seeing any smoke at all."*

The first answer given was that it renders, with a measurement behind it. The
measurement was wrong twice — a preview tile animating in the corner of the
crop, counted as smoke, at 125 of 255 and then at 36. Fixed by freezing the
world (rAF stubbed, every animation paused, hover colour pinned) and stepping
the smoke by hand through its own cycle, which leaves the puff as the only
thing that can differ between two frames.

**True peak: 21 of 255, 8% brightness, on a blob ten pixels across, for a few
hundred milliseconds.** Present in the DOM, present in the compositor, and
under the threshold for a person to notice — the same distinction as 5.0.1's
0.74/255, arrived at from the other side. "It renders" is not the claim worth
making; "it can be seen" is.

The cause is arithmetic and neither value is wrong alone. `blur(2px)` is a
sensible smoke blur; `10px` is a sensible puff. Together they are not: the
gradient faded to transparent at 70% of a 5px radius, leaving a bright core
about three pixels wide, and a 2px blur across a 3px core flattens it.
Measured by removing only the blur, that cost 2.7x of the peak.

| variant | peak | px >= 8/255 | blob |
|---|---|---|---|
| as shipped | 19/255 (7.5%) | 24 | 41x27 |
| blur removed | 51/255 (20%) | 32 | 7x7 |
| 24px, blur unchanged | 41/255 (16%) | 206 | 19x19 |
| shipped in 5.0.2 | 77/255 (30%) | 308 | 23x22 |

Size before brightness, because size is what the blur was eating: 26px, a
denser three-stop gradient, `blur(3px)`. It is scaled 0.7 at the moment it is
brightest, so what is actually seen is about 18px — a visible wisp that is
still a wisp. Reduced motion still removes it outright.

## 5.0.1 (2026-09-05)

**A gate that models the thing instead of calling it, and a candle that was a
dimmer.** Both came out of Scott reading the 5.0 punch list rather than the
site — the first from a finding he named as one of its nastiest, the second
from looking at the scene the release had supposedly fixed.

### The checker could not see the class of failure it existed to catch

The 5.0 finding: `wireCrossLinks` escaped a link's phrase and then matched it
against decoded text, so any phrase containing `&`, `<` or `>` silently failed
to link — and `verify-links` compared the raw pair, so it passed. Scott's read
of it: *"a checker that can't see the class of failure it exists to catch."*

Checking it turned up the same shape one level down, which is the actual entry
here. The bug is dead — there is no escaping left, the matcher walked text
nodes and compared raw phrase to decoded data. But:

- **Zero of the 65 phrases contain any of those characters.** The corpus never
  exercised the fix. Nothing would have failed if the escaping came back.
- **`verify-links` still did not call `wireCrossLinks`.** It re-implemented a
  *model* of it, in `indexOf` and `countOccurrences` over raw text.
- **The model had drifted.** Its comment described `wireCrossLinks` as doing
  "a plain first-occurrence String.replace over HTML", which had not been true
  since the rewrite, and one of the two failure modes it carefully guarded
  against had become structurally impossible in the meantime. Nothing failed,
  because nothing compared the description to the code.

Scott named the category: *"those were comments describing code, and this is
code describing code, which reads as verification."* It is worse than a stale
comment for exactly that reason, and worse again because the drift is invisible
by construction — there is no observer.

**The fix is `derive, don't type` pointed at a checker: it should not describe
an algorithm, it should run it.** `src/utils/crossLinkMatch.js` now holds the
matching, DOM-free so a node build step can execute the real thing;
`wireCrossLinks` is a thin wrapper over it. Two options were on the table and
the extraction beat a DOM shim without much argument — a shim adds a dependency
and *preserves* the possibility of divergence, where the extraction removes it.

Three properties worth recording:

- **Proven equivalent, not asserted.** The old TreeWalker implementation and
  the new one were run side by side in a real browser over all 43 render groups
  and 65 links. Byte-identical output, every group. That comparison is what
  licensed the swap; it is not in the build (it needs both implementations) and
  it is not meant to be.
- **The output is the input plus two tags.** Matched text is emitted as the
  *original raw slice*, never a re-encoding of the phrase, so nothing outside
  the inserted `<a>`/`</a>` changes by a byte. The rule the original bug was
  about, stated as a design: decode before matching, and never re-encode what
  you did not decode.
- **The narrow scopes are enforced rather than assumed.** The matcher decodes a
  short list of entity forms and tokenizes for this corpus's markup (`p`, `em`,
  `i`, `br`). Both are safe while enforced and are the next finding the moment
  they are merely assumed, so `verify-links` fails the build on an entity or a
  tag outside those sets.

**And the gate can now fail.** A fixture exercises phrases containing `&` and
`< >` through the shipping matcher. Put the escaping back and five assertions
fire; break the entity table and three do. A fixture rather than corpus content
because the alternative is authoring an ampersand into a piece of Scott's
writing to satisfy a checker. Same family as the CSP audit that never opened a
page outside the SPA: a passing gate that cannot fail is indistinguishable from
no gate.

`verify-links` is now seven checks. The one that matters most is the plainest:
run the real matcher over the real text and fail if any row finds nowhere to
land — including for reasons nobody has thought of yet, which is the entire
point of running code instead of describing it.

*(The counts gate then caught a number in a comment written for this entry —
"all 65 rows", which collides with the phrasing `verify-counts` uses for
resonance rows. It wanted "65 link rows". Working as intended.)*

### The candle was a dimmer

Scott, on the 5.0 rebuild: *"the candle is just reading as a strobe. I think
part of the problem is that I feel like we should be seeing the light on the
walls, with some shadows, and the light itself would shift. Imagine the candle
being on the desk of the person reading this scroll."*

Right, and the diagnosis is exact. 5.0 replaced a periodic keyframe list with a
noise process, which fixed the repetition and left the real problem untouched:
it modelled the flame's **luminance** and applied it as a uniform multiplier to
one static layer. Two things follow, and both of them are the strobe.

**Uniform is the wrong axis.** What you see in a room lit by a candle is not
the room getting brighter and darker together — it is the light *moving*. The
flame leans, the highlight slides, the shadows swing. Brightness is the
secondary channel and it was the only one being driven. Position is now the
primary output: `at(t)` returns a lean as well as a brightness, the two are
**coupled** (a flame pushed sideways is stretched, and a stretched flame is
dimmer) rather than being two independent noises laid over each other, which is
one of the reliable tells of an animation. Measured, the inversion is undone —
0.43 units of lean travel per second against 0.17 of brightness.

**One layer carried the light and the room together**, so dimming it lifted the
shadows. A frame where the highlights fall and the dark corners rise at the
same instant is a flash. `.scroll-root::before` is now the candle's light and
moves; `::after` is the room's own darkness and its weave, and does neither.

The rest follows the light: each patch's warm wash slides with the same lean
(one candle, one direction, rather than twelve sheets brightening in place),
and the shading under each curled edge swings side to side with it — the two
side gradients answer to `--flame-x` in opposite directions, measured at 0.16
to 0.28 alpha against 0.055 to 0.17, a constant sum.

**The first amounts were arithmetically defensible and invisible.** At
1.5%/1.1% of the overscanned box, two frames 1.2s apart differed by a mean of
0.74 of 255 — well under what anyone notices in a scene this dark. A gradient
with no edges in it has to move a long way before the movement reads, which is
a fact about smooth gradients rather than about candles. At 4.5%/3% it is about
80px on a laptop. There is also a deliberately small high-frequency band in the
sway now, around 3px: a candle's fast motion is at the tip, so what it does to
a pool of light on a desk is shimmer its edge, not translate the pool, and a
large amplitude there reads as the page vibrating.

Everything still rides one `requestAnimationFrame` writing three custom
properties on one element; median frame 25ms in a headless 960x600 capture with
the whole scene painting.

## 5.0 (2026-09-05)

**The audit, and four things Scott saw that it didn't.** 5.0 is two halves. The
first is `PUNCH-LIST-5.0.md` — ninety-four findings from eight parallel audits of
the whole tree, worked through in four tiers and landed across nine commits
(`5f9e567` through `251ca71`). That file is the record; it is not repeated here.
The second half is this entry: four things Scott noticed by looking at the site,
after an audit that had read every line of it.

**They are worth keeping together, because they have a shape.** Every one of them
is a thing that is *there*, that renders, that no check could fail — a flicker
that flickers, a title that is a title, letters that are letters, a warehouse
that is a warehouse. The audit's whole method was reading assertions and testing
them, and none of these four is an assertion. This is the class of defect that
survives an audit by not being a claim.

### The candle was a loop

Scott: *"the candlelight in scroll seems more pulsey than candle flicker"*, and
then, when the first repair was not enough: *"make sure the scroll's flicker
actually has the random movement of an actual candle or flame, it looks too clean
and synthetic right now."*

The first repair was the wrong kind. The old keyframe was six evenly spaced stops
eased across 4.2s dipping to 0.60 — a 0.24Hz breathe. Replacing it with fifteen
irregular stops across 1.7s plus a 4.1s brightness wander at a coprime period
measured much better (7.4 direction changes per second against 1.4) and still
looked synthetic, for a reason no measurement of *rate* can catch: 1.7s is inside
the window the eye reads as rhythm, and the whole flicker gesture was replaying
identically inside it. The coprime second animation moves the envelope, not the
gesture. **Any keyframe list is periodic. That is what a keyframe list is.**

So the candle is a signal now — `src/scenes/scroll/scroll.flame.js`, sampled at
absolute elapsed time, with no period at all. What it models:

- **The buoyancy flicker.** A candle-scale diffusion flame oscillates because hot
  gas off the wick outruns the cold air feeding it; the frequency scales as
  roughly 1/sqrt(wick width) and lands near 10-12Hz. Hence the deliberately
  larger amplitude on the 11.3Hz octave. It is a noisy oscillator and not a tone,
  which is what an octave of value noise gives and a sine does not.
- **The room** — draught and convection, the lower octaves, amplitudes falling
  off roughly as 1/f.
- **Guttering** — its own slow channel, thresholded near the top so only a few
  percent of it does anything, because a gutter that arrives on a schedule is
  just another wobble. The flame flickers harder while it is down.

Bounded above and not below, which is the asymmetry that makes it read as fire
rather than as tremble: fuel rate caps how bright it can burn, nothing caps how
far a draught pushes it down. Measured over ten minutes: mean 0.947, median
0.963, 1% of frames below 0.789, deepest gutter 0.609, ~12 direction changes per
second, and the closest recurrence of any 3-second window is 0.0275 mean absolute
difference away — a repeat would be zero.

**It also got cheaper.** One `requestAnimationFrame` writing one custom property
replaced thirteen infinite CSS animations. Every consumer — the root glow, the
twelve patch glows, the intense passages' text shadow — is `var(--flame)` in
`scroll.css` and follows for free. The `IntersectionObserver` that existed to
pause off-screen patch animations is gone with the animations it was pausing, and
so is `--glow-delay`: twelve patches were flickering out of phase with each other
to look "not in unison", which is twelve light sources in a room lit by one
candle. They duck together now, by different amounts (`--flame-gain` per patch),
which is what actually differs between two surfaces catching the same flame.
Under `prefers-reduced-motion` the loop never starts and every `var(--flame, 1)`
falls back to a steady flame, so that block needs no resets at all.

### The title band had a top, and nothing knew it

Scott: *"check the title on apollo."* The word APOLLO was rendering across the
bottom edge of the fader console.

`--title-block-bottom` says where the title block *starts*. It says nothing about
the ~28px of title sitting on top of it — so Apollo's rail, anchored at 5.5rem,
cleared `#site-title`'s footer pill perfectly and ran straight through the title
text above it. The hazard was already reasoned through in `main.css` for Scroll,
where the fix at the time was a hand-picked 7.5rem that had to be revisited by
hand when Scroll's title came and went.

`--title-block-clear` / `-mobile` is that value with a name, and the rail anchors
to it. Two related corrections came out of measuring rather than assuming:

- A sweep of all thirteen scenes at two viewports found Apollo was the **only**
  real collision. Harmonics and Outside looked like collisions against the title
  *row*, which is full-width; against the title *text*, which is centred, they are
  clear. The corner-anchored sound toggles sit beside the title, not under it.
- The short-screen rule dropped the rail to 7.5rem to reclaim height, which on a
  320x568 phone left **one pixel** between the panel and the title. That override
  is gone; the panel gets its height back from the four declarations that are
  actually about height. 9px of clearance there now.

`scripts/verify-css-invariants.mjs` gained a fourth check for it: anything both
bottom-anchored **and horizontally centred** must anchor to the variable. Centred
is the whole qualifier and it is what keeps the check from crying wolf — only
chrome sharing the title's horizontal middle can collide with it. Two false
positives on the first run taught it two real things: a pseudo-element's `bottom`
is measured against its originating element, not the viewport (Theater's
`.tab-seat.occupied::after` is a dot under a seat), and an unregistered scene
renders no title to collide with (Spectra is shelved).

### The letters were evenly spaced in the wrong variable

Scott: *"the spacing on the letters is a little odd, so just balance everything
out."*

`ARC` stepped through equal **angle**. On a circle that is equal spacing; these
arcs are flattened, ry/radius about 0.28, and on a flattened ellipse an equal
step of angle covers a distance of `dt * sqrt(r^2 cos^2 t + ry^2 sin^2 t)` —
largest in the middle, smallest at the ends. So the letters bunched towards A and
M and spread out around G: a 1.47x variation inside the first arc, 1.40x inside
the second, and the two arcs 0.0633 against 0.0538 as each other. The digit and
punctuation rows are straight lines stepped evenly and were exactly even the whole
time, which is precisely why the letters were the rows that looked wrong.

`ARC` now takes a **gap**, solves for the spread that makes the arc that many gaps
long, and walks the curve placing each letter at equal arc length. `MARK_GAP` is
0.069 and every mark on the board — letters, digits, punctuation — is now that far
from its neighbour. Measured: 0.0685 to 0.0690 across the whole board, a ratio of
1.008 against 1.47.

**It bought back most of a cost the widening pass had recorded and misattributed.**
Spreading the arcs was known to cost about two and a half points of vowel share.
Most of that was not the width; it was the placement. The cup spends its time in
the middle of the arcs, and equal-angle steps had thinned the letters exactly
there — while the file, two paragraphs above, stated that the arc shape exists so
no letter is cheaper to reach than any other. Ten seeds x 300s with a hand resting
on the board:

|                    | letters/s | vowel share |
|--------------------|-----------|-------------|
| equal angle        | 0.140     | 31.1%       |
| equal arc length   | 0.139     | 34.6%       |
| English            | —         | 38.1%       |

With plausibility switched off: 24.2% and 24.6%, unchanged. That control is what
says this is the lexicon getting a fairer board rather than the board being
tilted. `medium-feel.mjs`'s two must-pass questions still hold — the sentence is
not stored anywhere, and the visitor always wins outright.

One guard added while sweeping radii for a possible inset on the second arc: the
bisection that solves for spread runs on [0, pi], and asking for a gap that
cannot fit at a given radius returned pi with a straight face. It throws now. The
inset was not taken — matching arc lengths with a smaller radius means more
curvature, and N and Z sag visibly for a 1.5% gain.

### There was no way in

Scott: *"just realized: there's no door in the orrery :D how do people get in and
out?? :D"*

Four brick walls, a ceiling with a skylight, a concrete floor, and a thirty-foot
machine inside. The visitor spawns 1.2 units inside the front wall facing the
mast, so the first thing they see if they turn round was, until now, brick.

A **roll-up bay door** is the honest answer, and it answers the bigger question
rather than the smaller one: a machine assembled by a crew with a hoist and a
warehouse ceiling arrived in pieces on a truck, and a truck needs a bay. Slats
drawn at the panel's own aspect and not tiled (same reasoning as
`makeBrickTexture`), rust crowded up from the sill where a door actually rots,
two dents, a half-worn stencilled bay number, track rails, a roll housing, and a
strip of paler concrete at the threshold where the apron was cut out and
repoured. Beside it a **steel man door, standing ajar** — how a person comes and
goes once the bay is shut, and the easiest thing in the world to read across a
dark room.

**The light took two goes and the failure is the interesting part.** A PointLight
at the threshold lit the brick all around the doorway in a large orange halo:
nothing in this scene casts shadows, so light "arriving from outside" happily
illuminated the inside face of the wall it had supposedly just come through. A
`SpotLight` has a cone, and a cone aimed away from the wall cannot light it. So
it sits in the opening pointing into the room and slightly down, and the sodium
light falls on the floor and on the swung leaf and nowhere else.

Scott, seeing the first render: *"feel free to expand the warehouse if necessary,
like that might even be more atmospheric."* It was. `wallDist` 8.5 to 12.5 — 17m
square to 25m. The orrery's outermost ring reaches about 5.4, so the machine had
been taking up most of the floor and a visitor was never more than a few steps
from it. At 25m it stands alone in a room, the far corners fall past
`scene.fog`'s near distance into real darkness, and the sodium wedge reads as a
distant warm thing rather than as something you are standing in. Every piece of
clutter in the warehouse is positioned relative to `wallDist` rather than in
absolute coordinates, so the benches, boxes, ladder, flyers and light fixtures
moved out with the walls for free; the orrery is anchored to the room's centre
and its own scale constants, so it did not change size.

### Gates

Seven build gates, all passing: `verify-links`, `verify-resonances`,
`verify-scroll-marks`, `verify-landing`, `verify-aria`, `verify-css-invariants`
(now four checks), `verify-counts`. 20/20 bardjs tests. Both Medium benches. All
thirteen scenes mount with no console errors at 1280x800.

## 4.11.4 (2026-09-04)

**Medium — a Ouija board that can actually spell.** The physics only. Nothing is
drawn, nothing is registered, no scene ships: `medium.physics.js` is pure and
imported by nothing yet, and `scripts/medium-feel.mjs` measures it. Built in that
order because the brief calls the resistance the whole experience and says a
mimicked one "will feel wrong in a way nobody can name" — so it is named first,
as numbers, before a pixel argues for it.

**The second hand went through two complete designs in one sitting, and the
first one is worth recording because it was good and still wrong.**

*Version one: the partner was the visitor's own hand, delayed.* An echo. It gave
withdrawal-mirroring for free — Scott's "if the user stops clicking and pulls
back, the other hand mirrors" needs no exit logic, because that is what an echo
does when the thing it echoes leaves — and it made "the visitor cannot tell who
produced it" true rather than staged, since one of the two forces genuinely was
them at a different time. It measured well and it was elegant.

**It could not spell, by construction.** An echo has no intention, so nothing
chooses a letter. Scott: *"our method here is 'do it the hard way', so let's do
it the hard way. I don't want a mirroring, I want the board to be able to
spell."* Right call — bolting a letter queue onto an echo would have been
exactly the lie the brief warns about.

*Version two, which is what exists:* **the partner wants to say something and
leans toward the next letter.** Three rules make that honest instead of a puppet
show, and all three are measured below:

1. **It leans; it never shoves.** Its force is capped well below what a pushing
   hand produces. A visitor who wants to go elsewhere goes there, every time.
   Not a usability concession — a real board is trivially overridden, and one
   that fights back is a puppet show.
2. **So it only makes progress when the visitor is not pushing** — during the
   hesitation and aimless drift that is what people actually do at a board.
   Which is the ideomotor account exactly: the message emerges when nobody
   believes they are doing anything.
3. **A letter is taken by DWELL, not by contact.** The cup must settle near a
   letter and stay under a speed threshold before it counts, so passing over a
   letter spells nothing and the visitor's own pauses are what spell.

### What the bench says

```
spell    passive visitor: spelled "HELLO" in 12.95s — 2.59s per letter
override visitor holds at 0.860, partner pulls toward A at 0.248
         cup ends at 0.821 — visitor wins outright
driving  20s of sweeping the cup around: spelled ""   (motion alone does not spell)
cup      hand lands, breaks away 0.183s later; coasts 0.367s after the hand stops
         30 / 60 / 144Hz agree to 0.0017 board units
```

`PARTNER_FORCE` 1.9 comes from a sweep of force against both outcomes at once:
below it the board is too slow to say anything, above it the partner starts
dragging the cup out of a holding visitor's hand — 0.039 board units of drift at
1.9, 0.079 at 3.0. It is the one constant the whole scene balances on.

### Two bugs, and the second one is the good one

**Doubled letters were impossible.** A cup at rest on a letter cannot take that
letter again without leaving — otherwise a settled cup spells one character
forever — and with the partner aiming at the same letter it never left. HELLO
stalled at HEL, permanently. Fixed the way a real sitter does it: for a repeat,
move off and come back. `createSpeller` owns that retreat, and the cup really
does travel away and return rather than the second L being waved through.

**And the retreat did not work either, for a reason worth keeping.** It aimed at
`DWELL_RADIUS * 2.6` and ended at `* 2.2` — the same threshold that re-arms the
letter. The cup stopped **0.1210** board units from the letter and the threshold
**was 0.1210**, so a strict `>` never fired: a standoff exact to four decimal
places. Friction is why, and it generalises — **the cup never arrives at an aim
point, it stops short of one**, so any test placed exactly at an aim distance
will sit on its own boundary forever. The three distances are now separated and
each is labelled with what it is for.

Found by instrumenting the run rather than by reading the code, which had looked
correct twice.

**Files:** `src/scenes/medium/medium.physics.js` (new, pure, imported by nothing
yet), `scripts/medium-feel.mjs` (new, not part of the build).

## 4.11.3 (2026-09-04)

**Two tie-break bugs in the landing layout, found by measuring a thirteenth
scene before building one.** Scott's brief for *Medium* names two layout costs
and says both must be **measured rather than assumed** before the scene starts.
Doing that surfaced a regression 4.11.0 had introduced and twelve scenes had
hidden.

**How it was measured.** A scratch thirteenth scene — registry entry, nav icon,
landing tile, a stub module — built into the working copy and never committed,
so the numbers come from the real arithmetic rather than from a re-implementation
of it. Worth recording because it also exercised the build gates: the 4.8.9
`ABSENT` gate fired immediately, correctly, because Psyshell's `/text/` page
names the scenes that publish no writing in prose and a thirteenth silent scene
makes that sentence wrong. **A new non-publishing scene is a two-file change,
and the gate says so before anything ships.**

**The orphan row came back.** The scoring function 4.11.0 replaced refused a
last row of one outright — "a single tile under two full rows reads as an
afterthought rather than as the newest scene". The rewrite optimises tile size
and dropped that rule, which cost nothing at twelve because twelve divides
evenly into every column count worth choosing. At thirteen it appears
immediately: 1600×900 and 1440×900 both produced **6/6/1**, when 5/5/3 was
available at an identical 214px tile.

Restored as a tie-break rather than as a rule, which is the honest shape: tile
size decides first and nothing can overrule it, and among arrangements the
requirement has already declared equally good, prefer no orphan last row, then
fewer rows. Free by construction.

**And it did nothing at first, because of a second bug underneath it.** The
candidate's tile size was stored as `Math.floor(tile)` and the next candidate's
raw float compared against that stored integer — so 214.67 beat a stored 214 by
"more than half a pixel" and **every tie was being scored as an improvement.**
Not just the orphan rule: the "fewer rows" tie-break had never fired either. The
comparison and the stored value have to be the same quantity; the floor moves to
the caller.

That is why the first fix measured as no change at all, which is the useful
signal — a tie-break that changes nothing is either unnecessary or unreachable,
and it is worth finding out which.

**Measured after, at thirteen tiles**, every desktop width fitting above the
fold with zero overflow: 1920×1080 5/5/3 at 272px, 1920×800 7/6 at 249, 1600×900
and 1440×900 5/5/3 at 214 (was 6/6/1), 1440×820 5/5/3 at 188, 1440×700 7/6 at
180, 1280×800 and 1160×800 5/5/3 at 181, 1024×768 5/5/3 at 170. 768×1024 and the
phones fall back to scrolling, as the requirement says they should.

**And at twelve**, unchanged everywhere except 1024×768, which moves from 5/5/2
to **4/4/4** at the same 170px tile — the tie-break doing its job, since both
are orphan-free at equal size and 4/4/4 is the more regular of the two.

**The nav, which the brief flagged as the harder ceiling, has already been
resolved and this confirms it.** The brief's figures — twelve icons at 25.3 ×
44px on a 320px phone, clearing WCAG AA by 1.3px, with a thirteenth giving
23.4px and failing — describe the row as it was **before 4.9.0 made it
scrollable**. Measured now with thirteen icons: **44 × 44 at every width from
320px up**, scrolling below 768px, with the last icon reachable at each. The
ceiling the brief was written against no longer exists.

**Files:** `src/main.js`.

## 4.11.2 (2026-09-04)

**No behaviour change: an answer, written where the question gets asked.**
Scott, after 4.11.1: *do we still need that `!important` CSS? There was a
reason they didn't get purged, but does that still apply?*

`.preview-container canvas` carried **no comment at all**, in a file where
everything else is argued — which is the actual defect, and why the question had
to be asked rather than read. It also turns out to hold two unrelated things
under one selector.

**The sizing `!important`s: still needed, and checked rather than assumed.**
three.js's `setSize()` writes the size INLINE on the canvas — the live attribute
reads `display: block; width: 188px; height: 188px` — and an inline declaration
can only be beaten by `!important`. Deleting the rule at runtime and re-reading
the computed style returns `188px`, the inline value. So without it the canvas is
sized by whatever three.js last believed the container to be, rather than by the
container.

**And that is what kept 4.11.1's bug survivable**, which is the part worth
recording. While `bindGuardedResize` watched only the window, a tile that gained
its size without a window resize left three.js holding a stale, wrong-aspect
number indefinitely — and `width: 100% !important` kept the canvas BOX correct
regardless, so the symptom was a squashed picture filling its tile rather than
an oversized canvas hanging out of one. A wrong-resolution image is a much
better failure than a wrong-sized element. The box is right by construction and
only the pixels can lag, which is the property to keep.

**The way to retire them, named so it does not have to be rediscovered:**
`renderer.setSize(w, h, false)` — the third argument stops three.js writing
inline styles, after which plain CSS wins with no `!important` anywhere. Not
taken. It is a change to twelve scenes' resize paths to remove two correct
declarations, and it would hand the canvas's size entirely to CSS at exactly the
moment — mount, before layout — when the missing CSS is the whole problem.

**The `border-radius: 50%` is the vestigial one, and it is the one Scott was
remembering.** It was the third of three attempts to clip the canvas into a
circle (1.0.39); Firefox ignored all three, and `.preview-container::after`
solved it by painting an opaque ring on top instead. All three were kept as
"harmless, and each is still the technically correct fix for some other engine."
That reason is thinner now than it was — it is insurance against a hypothetical
engine rather than a fix for a real one — but it costs nothing and is the
correct property, so it stays, now labelled as insurance rather than looking
like part of the mechanism.

**Files:** `styles/main.css`, comment only.

## 4.11.1 (2026-09-04)

**The stretched preview thumbnail, found and fixed.** Scott photographed it on
an iPhone two days ago — Sphere drawn as a tall narrow ellipse, which is not a
sphere's silhouette at any camera angle. 4.9.1 recorded it as **not reproduced**
rather than guessed at. It reproduces now, and the answer to Scott's question —
*was that a consequence of the preview tile work?* — is **no**: both halves of
the mechanism predate all of it.

**The mechanism.** Every scene's constructor opens with

    const w = container.clientWidth  || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

so a preview that mounts **before its stylesheet has applied** measures an
unstyled empty `<button>` — near-zero width, non-zero height from the user
agent's own padding — and falls back to the WINDOW's dimensions for one or both
axes. The renderer's buffer and the camera are built at the phone's aspect. CSS
arrives a moment later, the tile becomes a 171px square, and
`.preview-container canvas { width:100% !important; height:100% !important }`
squashes that portrait render into a square box.

**And nothing ever corrected it**, which is the half that made it visible rather
than a single bad frame: `bindGuardedResize` listened to `window.resize` and
`orientationchange` only, and **an element can change size without the window
changing at all.** The tile gaining its real size was not a signal anything
watched.

That also explains every way it behaved. Rotating the phone fixed it. Opening a
scene and coming back fixed it, because `returnToGallery` dispatches a synthetic
resize. And it would not reproduce on a fast local machine, where CSS is always
applied before the module graph runs — which is why it took forcing the
condition rather than waiting for it.

**Measured, on a 390×844 phone profile**, mounting Sphere into containers that
measure zero at mount:

| container at mount | buffer | render aspect | shown in a 171px square |
|---|---|---|---|
| 0 × 171 | 780 × 342 | 2.281 | **0.44 — a tall narrow ellipse** |
| 171 × 0 | 342 × 1688 | 0.203 | 4.94 — a wide flat one |
| 0 × 0 | 780 × 1688 | 0.462 | 2.16 — wide |
| 171 × 171 | 342 × 342 | 1.000 | correct |

The first row is the photograph, and it is the case an unstyled `<button>`
produces: no width, a little height. Giving the container its real size
afterwards left the buffer at 2.281. Dispatching a window resize fixed it.

**The fix is a ResizeObserver in `bindGuardedResize`**, which is one place and
covers **all twelve scenes** that use it — the element gaining its size IS the
signal, so the wrong aspect now self-corrects within a frame of layout instead
of persisting until something unrelated happens. The window listeners stay: a
`devicePixelRatio` change on a display swap moves nothing about the element's
box, and scenes re-apply pixel ratio from this same callback.

The eleven `clientWidth || window.innerWidth` fallbacks are left alone
deliberately. They are still wrong for one frame, and now they are only wrong
for one frame; changing eleven constructors to invent a square fallback would be
eleven edits to paper over a race the observer already ends.

**Verified:** the 0-width mount now goes 780×342 → 342×342 the moment the
element is sized, and holds — checked for a settle loop, since the callback
resizes a renderer whose canvas is inside the observed element (there is none;
the `!important` CSS means the canvas box never changes and the container is
never touched). Every live preview on the landing page reports a buffer aspect
of exactly 1, no console errors, and the 4.11.0 above-the-fold measurements are
unchanged across all seventeen viewport sizes.

**Files:** `src/utils/sceneKit.js`.

## 4.11.0 (2026-09-04)

**The landing page gets a requirement, and the layout becomes a consequence of
it.** Scott: *all twelve tiles visible without scrolling on desktop, at a
legible size — the layout is whatever satisfies that.*

**Why that is better than the two rows it replaces, stated because the
difference is the point.** "Two rows" was a preference, and 4.10.2 reached it by
widening a scoring loop until 6/6 won — picking an answer and then justifying
it. The requirement is measurable, so the row count stops being chosen at all.
The available band is the viewport minus the chrome that is always there; inside
it, for each candidate column count, the tile is capped by width one way and by
height the other, and the arrangement that makes the tile largest wins:

    rows      = ceil(n / cols)
    by width  = (W - (cols-1)*gap - padding) / cols
    by height = (H - (2*rows-2)*gap - padding) / rows
    tile      = min(both, 272px cap);  reject below the 168px floor

**The row count now moves with the window's SHAPE, not just its width**, which
is the visible proof that it is derived: 1440×820 gives six columns in two rows
at 214px, and 1160×800 gives four columns in three rows at 181px, because three
rows beats two once the window is narrow enough. Neither was chosen. None of it
could stay in CSS — no media query can express "twelve of these fit above the
fold" — which is why the arithmetic is in JS and the stylesheet only spends the
number it is handed.

**The floor is sourced rather than picked.** 168px, because the phone layout has
shipped 136px tiles since 4.9.1 and the previews are recognisable there, and a
desktop is viewed from further away than a phone.

**When the requirement cannot be met, the page stops claiming it can.** No
arrangement above the floor means `.rows-forced` does not go on and the grid
falls back to scrolling — the phone layout, and now also a short or narrow
desktop window. That is the honest answer rather than shrinking tiles into
decoration. **It is also the scaling threshold, and it announces itself**:
twelve fit, sixteen probably fit smaller, twenty-four will not, and the moment
they do not is a measurable event rather than a judgement call. That is when the
index has to stop being a grid, which is what `sceneField.js` is shelved for.

**The first version claimed a fit it did not have, and measuring caught it.**
The page reported all twelve above the fold while `#landing` scrolled by 80px.
Two terms missing from the vertical budget, neither obvious from reading the
code:

- the list's own vertical padding, which is not part of any tile; and
- **`.preview-row-break` is a flex item**, so it occupies its own line and takes
  a row-gap on *both* sides. Three rows of tiles is five flex lines and four
  row-gaps, not three and two.

Found by comparing the real `scrollHeight` against the layout that produced it,
rather than by trusting the arithmetic to describe its own output. Worth keeping
as the shape of the error: a formula that decides a layout cannot also be the
thing that verifies it.

**Measured after, seventeen viewport sizes.** Every case where the grid claims
the requirement now satisfies it — `allVisible` true and zero vertical overflow
at 1920×1080, 1920×800, 1600×900, 1440×900, 1440×820, 1440×700, 1440×600,
1280×800, 1280×720, 1160×800, 1024×768 and 768×1024, with tiles from 170 to
272px and arrangements of 6/6, 5/5/2, 4/4/4 and 3/3/3/3 chosen by the
arithmetic. The four that fall back — 900×700, 601×800, 390×844, 320×720 —
genuinely cannot hold twelve legible tiles above the fold, and scroll.

**One behaviour change worth knowing**: the 601–900px desktop band now scrolls
where it used to show 3/3/3/3, because at those sizes it cannot meet the
requirement. That is the requirement working, not a regression, but it is a
visible difference on a small laptop window.

**`SITE.md` states the requirement** as the thing every future layout decision
has to satisfy, which is where Scott asked for it and where a future session
will look first.

**Files:** `src/main.js` (the derivation replaces `tileColumns()` and the
width-only media-query threshold; re-derived on resize, since the answer now
depends on height), `styles/main.css` (the forced-row rules spend `--tile`
instead of recomputing a percentage), `SITE.md`.

## 4.10.4 (2026-09-04)

**A semantic HTML sweep, at Scott's request — "I'm always on the lookout for
too many unnecessary DIVs."** Audited `index.html`, all eleven scene modules,
the colophon, and `prerender.js` (which generates the ten crawlable `/text/`
pages), reading each generated element against what it actually contains and
does rather than against its class name.

**The headline is that the div count was already lean and the real defects were
elsewhere.** `index.html` has seven divs and every one has an id and a written
reason. The 2026-07-22 pass — which converted `role="list"`/`"listitem"`/
`"button"` divs into real `ul`/`li`/`button` — held: **no `role=` attribute is
set anywhere in the eleven scene JS files.** So most of this pass is not about
divs.

### The three real defects

- **Sphere published 320 sentence fragments to screen readers.** The CSS2D
  label layer holds one text node per face, each a *random 60-character window
  cut mid-word* out of a fragment — texture, not reading. The WebGL canvas
  beside it was hidden from the start; the label layer never was, only because
  three.js creates it rather than `sphere.js`. A screen reader walked 320
  truncated fragments before reaching anything the scene offers. One attribute.
- **The skip link on all ten `/text/` pages went nowhere.** `<main>` is not
  focusable on its own, so `Skip to the text` moved the scroll position and left
  focus on the link — the next Tab went straight back into the header the reader
  had just asked to skip. `index.html` fixed exactly this in 2026-07-22 and **the
  fix was never carried across to the generated pages**, which are the ones a
  reader actually arrives at from a search result.
- **Theater put an `<h1>` inside a `<button>`.** Three problems in one line: a
  `button`'s content model is *phrasing* content and `h1`/`pre`/`p` are all
  flow, so the end card was three violations; `#experience-heading` is already
  the page's `h1` while a scene is open, so this was a second one competing with
  it; and the button carries an `aria-label`, which overrides the whole subtree,
  so the heading was never announced at all. It contributed a phantom outline
  entry and nothing else. All three children are spans now, with the stylesheet
  supplying the `white-space` and monospace family the user-agent used to give
  `<pre>` for free. Verified by building the card live and looking at it: byte
  for byte the same picture, and zero flow descendants inside the button.

### Divs that had a native element

- **`scroll.js`: `div` + `role="region"` → `<section>`.** `NOTES.md` states the
  rule outright — a `section` with its own `aria-label` already implies the
  landmark — and Theater has complied since that pass. This was the holdout, and
  it is exactly the shape Scott's question is about: a div wearing the role of an
  element that exists.
- **`colophon.js`: `<br><br>` faking list separation.** Each scene's sources
  were one `<dd>` with entries joined by double breaks, so Orbiter's two distinct
  bibliographic sources published as one run-on definition whose separation
  existed only as whitespace. One `<dd>` per entry now (a `<dt>` is allowed any
  number), with the blank line moved to `dd + dd` in CSS, where a gap between two
  things belongs.

### The crawlable pages, where semantics matter most

- **261 work titles → `<cite>`** on the Library page (books, films, decks,
  albums). The highest-density change on the site; `.t`'s weight-600 stays and
  picks up a `font-style: normal` to reset `cite`'s user-agent italic.
- **Apollo's four sources → a real `<ul>`.** A bibliography is the canonical
  list of peers and was four sibling paragraphs, with nothing saying how many
  there were or where one ended.
- **Beamline's two epigraphs and Psyshell's two manuscript passages →
  `<blockquote>`.** These are quoted from outside the document, which is the one
  case blockquote exists for. Note what did NOT change: `.note` also carries
  editorial caveats in the site's own voice, and those stay `<p class="note">` —
  the class was doing two jobs and now the markup says which is which, while the
  look stays identical.
- **`og:type` is derived rather than constant.** Every page emitted
  `article`, including the `/text/` index, whose own JSON-LD a few lines down
  correctly calls a `CollectionPage` — two machine-readable claims about one
  document, disagreeing. `website` for the index now.
- **Orrery's `<article>` got a label.** It is the one page whose piece carries
  no heading — a single untitled found text — so it appeared in an assistive
  tech's region list as an anonymous "article". `aria-labelledby` now points at
  the masthead `h1`.

### Deliberately not done, with reasons

Several audit findings would have traded one accessibility problem for another,
and are recorded so they are not re-proposed:

- **Psyshell's ordinal and Theater's progress counter → `<output>`.** `output`
  carries an implicit `role="status"` — a polite live region — and both scenes
  already run one (`.psyshell-sr-live`, `.tab-sr-live`) announcing the same
  information. The change buys correct semantics and costs a double
  announcement on every read.
- **Harmonics' quote attribution → `figure`/`figcaption`.** Correct per spec
  (attribution belongs outside the `blockquote`), but `figure`'s user-agent
  margin lands inside a tuned flex column. Worth doing in a pass that can
  re-verify that panel; not worth doing blind.
- **Library's video and caption → `figure`/`figcaption`.** Breaks two `:empty`
  selectors that hide the pair when a row has no video. The fix is real work,
  the gain is modest, and the audit itself ranked it last.
- **`<section>` per titled region on the Apollo and Psyshell pages.** The
  biggest remaining structural improvement — every `h2` there already carries an
  `id` because it is a deep-link target — but it is a restructure of the
  crawlable documents rather than an element swap, and it deserves its own pass
  and its own verification.
- **`#experience-container`'s `role="main"` → a real `<main hidden>`.** The one
  live case of a role doing a native element's job. The spec permits multiple
  `main` when all but one are `hidden`, but `#landing` is hidden with
  `display:none` from JS rather than the `hidden` attribute, so this needs the
  show/hide path changed too — in the most-exercised code on the site. Flagged,
  not attempted.

**Verified after:** every one of the ten generated pages has exactly one `h1`,
no heading-level skips, a focusable `main`, and balanced tags across sixteen
element types; the live scenes show `SECTION` with no role and twelve patches
for Scroll, an `aria-hidden` label layer for Sphere, zero `h1`s inside Theater,
and six `dt` / seven `dd` / zero `br` in the colophon, with no console errors.

**Two build gates fired during this and both were right.** The CSP style-hash
gate caught the stylesheet change three times, which is the gate doing exactly
its job — `PAGE_STYLE_SHA256` and `.htaccess`'s `style-src` are updated in
lockstep. And a tag-balance check found my own prose: explanatory comments I had
written into the emitted `<style>` and markup quoted tag names in angle
brackets, which is harmless to a parser but makes every "count the tags" audit
of the shipped page lie. Build-time reasoning now stays in the source; **zero
HTML comments ship on the ten pages.**

**Files:** `src/scenes/sphere/sphere.js`, `src/scenes/theater/theater.js` +
`.css`, `src/scenes/scroll/scroll.js`, `src/components/colophon/colophon.js` +
`.css`, `scripts/prerender.js`, `public/.htaccess`.

## 4.10.3 (2026-09-04)

**Apollo's light-source switch is named for the spectra, not the geometry.**
"Behind the gas" and "The gas itself" become **"Absorption"** and
**"Emission"** — Scott's call.

The right one, and worth saying why rather than just recording it: these are
the terms of art for exactly these two situations. Kirchhoff's laws — a
continuous source seen *through* a cooler gas gives dark lines in a lit band,
and the gas itself, excited and seen against the dark, gives bright lines in a
dark band. The scene's own values have always been `absorption` and `emission`:
in `setMode`, in the deep link's token, in every NOTES entry. This is the
visible text catching up with what the code has called them since 4.4.0.

**Nothing about state changed.** The radio values, the deep-link token
(`#apollo/h50,emission`), the mode guard and the fader behaviour are all
untouched — round-tripped after the change and the switch still comes up on
Emission from a link, which is the bug 4.5.0 fixed and the thing most likely to
break under a rename.

**The plain-language version did not disappear**, which is what makes the rename
safe rather than a loss. It moved to where a description belongs: the hint line
("move a fader to add an element to the gas") and the screen-reader
announcement ("The gas is the light now. The band is dark and the lines stand
bright in it"). A visitor who does not know the words gets an instrument that
shows what they mean, with the plain reading one line away.

**One string a rename forgets: the invisible legend.** The fieldset's legend is
`.sr-only` and read "The light source," which was right over two labels naming
light sources and is wrong over two naming spectra — "The light source:
absorption" is a category error, and one only a screen-reader user would ever
have heard. Now "Spectrum".

**Measured after:** labels fit on one rail row at 320, 390 and 1440 with no
horizontal overflow (they are shorter than what they replaced, so this only
ever loosened), radio state follows a click, the announcement still fires, and
the deep-link round trip lands on Emission.

**Files:** `src/scenes/apollo/apollo.js` (the two labels, the legend, and the
mode-switch comment, which had explained the naming that just changed),
`src/scenes/apollo/apollo.css` (the same explanation, quoted in its header).
Historical entries in this file keep the old names — they are a record of what
shipped when, not a description of the current scene.

## 4.10.2 (2026-09-04)

**Two rows.** Twelve tiles as 6/6 instead of 4/4/4, which is what Scott asked
for and what 4.10.1 failed to deliver — that release reverted the field, which
was implied, and stopped there, which was the actual instruction missed.

**It is one number in a loop bound, not a new rule.** `tileColumns()` already
preferred the fullest last row, and 6/6 wins that comparison outright against
4/4/4 (last row 6, score 54, against last row 4, score 36). Six was simply
unreachable because the search stopped at five. Extending it to six also moves
eleven from 4/4/3 to 6/5, which follows from the rule that was already there
rather than from a second decision.

**The cost is the tile, and it is the price of two rows.** Six across at 1440px
is a 215px tile where four across was 272. The trigger for revisiting is the one
Scott named — when the tiles get too small to read — and what happens then is
`sceneField.js`, shelved one release ago for exactly that moment.

**Two things had to change for the rows to actually appear, and both were found
by measuring rather than by reading.**

- *The threshold was computed from the biggest tile, not the smallest.* The
  width at which the deliberate rows switch on was `cols × 272px`, which is a
  reasonable 1,192px at four columns and an absurd 1,784px at six — so two rows
  would have appeared only on a very wide desktop while every laptop silently
  wrapped to 5/5/2. What the threshold has to guarantee is a FLOOR on the tile,
  not a specific tile: `cols × 168px`, which is 1,160px.
- *Two percentages had nothing definite to resolve against.* The forced-row
  column width started on `.preview-container`, whose parent `.preview-wrapper`
  shrink-wraps to its content, so `width: 100%` there was circular — six columns
  came out as **17px tiles, one per row, at 1440px**. Moving the column width up
  to `.preview-wrapper` (where a percentage resolves against `#scene-previews`)
  fixed the shape but not the size: the list itself is a flex item of a centring
  `#landing` and was therefore *also* shrink-to-fit, so at 1920px it sized
  itself to 1,012px instead of 1,888 and the tiles froze at 143px at every width
  from 1160 up. Neither of those errors, so both need `width: 100%` above them
  to be true. The list has it now.

This is the same class of bug as 4.9.1's `43vw` being four pixels too wide at
320px, and it is worth naming as a class: **a percentage is only as good as the
definite width above it, and a shrink-to-fit ancestor is not one.** Both were
caught by measuring tiles-per-row across a range of widths rather than by
looking at one screenshot — at 1440 alone the 143px version looked deliberate.

**Measured after** (twelve tiles, tile width in px, rows):

```
1920  272  [6,6]      1160  168  [6,6]      768  224  [3,3,3,3]
1600  241  [6,6]      1152  224  [4,4,4]    600  200  [2,2,2,2,2,2]
1440  215  [6,6]      1024  224  [4,4,4]    390  171  [2,2,2,2,2,2]
1280  188  [6,6]       900  224  [3,3,3,3]  320  136  [2,2,2,2,2,2]
```

Every width square, inside the viewport, no horizontal scroll. The 168px floor
lands exactly at the 1,160px threshold, which is the arithmetic agreeing with
itself. **One honest discontinuity:** crossing 1,160px going wider takes the
tile from 224 down to 168, because the row count changes at the same moment.
It is a narrow band and the same shape the old threshold always had, but it is a
place where a wider window gives smaller tiles, and that is worth knowing before
somebody reports it as a bug.

**Below 1,160px nothing changed**: 4/4/4 at 224px down to 1,024, 3/3/3/3 to 768,
and the phone's two columns from 4.9.1 are untouched.

**Files:** `src/main.js` (`tileColumns`'s loop bound, the threshold's
`MIN_TILE`), `styles/main.css` (`#scene-previews` width, `.preview-wrapper`'s
forced-row column, `.preview-container`'s forced-row fill and cap).

## 4.10.1 (2026-09-04)

**The field is reverted. The landing page is a grid again.** Not because it
failed — it shipped, it worked, and every check in 4.10.0's entry passed — but
because **the problem it solves is not here yet.** Twelve tiles in two rows is
fine. Twenty would be a problem, and there are not twenty; the last two days
established that the ceiling on scene count is the quality bar, not the layout.
Solve it when it hurts, which is also cheaper, because by then the actual
constraint is known.

**The revert cost almost nothing, and that is a fact about how 4.10.0 was
built.** The field was a layout applied over the existing list — absolute
positioning and a transform on the same `<ul>` of twelve `<li><button>` that has
always been there. So reverting is removing a transform rather than rebuilding a
page: one block out of `main.js`, two rule groups out of `main.css`, one import
and one gate out of `prerender.js`. `index.html` was never touched in either
direction.

**Shelved, not deleted.** `src/utils/sceneField.js` keeps the twelve measured
pairs, the log transform, the anchored relaxation and the whole argument for the
axes — with a header saying it is out of the build and why, the same status
`src/scenes/spectra/` has. Nothing imports it, so Vite never sees it; confirmed
absent from every bundle. Re-measuring costs about 54 minutes of harness time,
so the numbers are kept rather than re-derived.

**The condition for unshelving is a thing you can look at**, not a judgement
call: *when the tiles get too small to read.*

**The build gate came out with the feature.** A gate enforcing "every registered
scene has a measured position" for a layout nothing renders is dead weight that
looks load-bearing, which is precisely the failure mode `CORRECTED-FACTS.md`
exists to catch. It goes back in with the import.

**What the detour produced, and where it lives now** — the reason none of this
was wasted:

- **The word-count correlation.** Scenes with more writing are the stiller,
  smoother ones: r = −0.862 against visual complexity, −0.798 against motion,
  across the nine publishing scenes. A scene you read holds still. In `SITE.md`,
  in the corpus section, true regardless of what the index looks like.
- **A clean negative result on text entropy**, recorded so nobody tries it
  again: character-level spans 0.109 bits against a 0.1-bit noise threshold,
  every whole-scene ruler is word count in disguise (H₃ at +0.979 with log N),
  and corrected properly it can place only eight of twelve — Butterfly's six
  words being a coverage failure rather than a convention problem. In `SITE.md`
  under "The landing page", with the misquotable versions in
  `CORRECTED-FACTS.md`.
- **The harness rule.** Sample at scene-time, drive the clock, use a fixed
  number of boot frames, and report the invalid attempts. In `STANDARDS.md`
  under "Measuring a scene" — general enough to outlive the thing it was
  written for, which is the test for whether it belonged in STANDARDS at all.
- **The index is a real list with a layout on top.** Worth keeping as a
  property rather than an accident: it is what made the field's no-JS fallback
  free, and it is what made this revert a deletion.

**Verified after:** desktop 1440×820 back to 4/4/4 at 272px with `.rows-forced`
and both row breaks live; phone 390×844 back to two columns × six rows at 171px;
no field DOM, no console errors, `sceneField.js` in no bundle.

**Files:** `src/main.js`, `styles/main.css`, `scripts/prerender.js` (field code
removed; `.rows-forced`'s condition back to what it was),
`src/utils/sceneField.js` (shelved in place), `SITE.md`, `CORRECTED-FACTS.md`.
`STANDARDS.md` is untouched — the harness rule stands on its own.

## 4.10.0 (2026-09-04)

**The landing page becomes a field.** Twelve scenes on one plane, each at a
position measured from its own rendered frames. The grid asserted that all
twelve were the same kind of thing, equally weighted and equally sized; true at
five, already slightly false at twelve, and a wall of circles at twenty.

**Measured first, designed second, and the first axis died in the measuring.**
The full report is in the session artifact; the short version, because these are
the reasons that get re-proposed:

- Shannon entropy of the writing was the proposed x-axis. Character-level spans
  **0.109 bits** across the nine publishing scenes — the stated noise threshold
  was 0.1. Every whole-scene ruler turned out to be word count (conditional H₃
  correlates **+0.979** with log N). Corrected by rarefaction to a matched
  250-word sample it survives and then places **eight of twelve**: Harmonics,
  Outside and Psyshell publish no sentences, and Butterfly's six words carry no
  estimate under any correction.
- The gate the whole idea had to clear was whether the two axes disagree. They
  do: nothing between any text ruler and any visual ruler reaches significance,
  the strongest being ρ = −0.62 at p = 0.10.
- **The failure produced a better fact than the axis would have.** Word *count*
  predicts visual disorder at r = −0.862 (complexity) and −0.798 (motion). The
  scenes with more writing are the stiller, smoother ones. A scene you read
  holds still. In `SITE.md` now, true whether or not anything is built on it —
  and the reason the length correction was load-bearing rather than fastidious,
  since an uncorrected axis would have collapsed the field onto a diagonal and
  the diagonal would have looked like a finding.

**What shipped: spatial complexity × motion.** Both cover all twelve, both span
more than two orders of magnitude (hf 1.03–60.5 %, mad 0.00016–0.0432), and they
are independent of each other at ρ = +0.38, p = 0.23. Within each, the candidate
rulers agree and collapse to one — hf against spectral slope is −0.87, the three
motion measures agree at ≈ +0.90 — so there are two rulers here, not six. Both
axes are log-scaled, which is a property of the measurements and not a
presentational preference: on a linear scale nine of the twelve pile into one
corner.

**It is a layout over the list, not a replacement for it, and that is the whole
design.** `index.html` is untouched. The same `<ul>` of twelve `<li><button>`
gets `position: absolute` and a transform per tile, so JavaScript off, a
crawler, a screen reader and the moment before the field initialises all get the
grid — which is a correct index. Nothing about the no-JS fallback had to be
written because nothing was replaced. Verified: real `<ul>`, twelve tiles, DOM
order still the registry's, every tile named and focusable, the axis legend
`aria-hidden` because the list underneath is the real navigation.

**Sorted, then mixed.** The tiles start in a compact centred block — the grid,
near enough, which is the low-entropy configuration — and diffuse out to their
measured positions over 1.5s with a 260ms stagger. That is the two-gas
demonstration run in the honest direction: the grid IS the sorted state, twelve
things in rows ordered by nothing but the registry, and the measured plane is
the mixed one. Nobody sorted it.

**Three stated departures from true position.** All three are named in the code
rather than left to look like derivations:

1. *Repulsion.* One pair genuinely collides — Orbiter and Apollo at 0.063 of the
   diagonal, against a median pair distance of 0.403. `relax()` separates them
   with an anchored relaxation, and returns `maxShift` so the size of the lie is
   a number rather than a comment.
2. *The wander.* At rest the tiles keep a slow Lissajous drift of 3.5 % of a
   tile. Equilibrium is detailed balance, not stillness — and a static
   arrangement would make this a chart with a metaphor attached.
3. *Anisotropy.* The plane is stretched to the container rather than letterboxed
   square, so on a phone a step along x is worth fewer pixels than the same step
   along y. Letterboxing was tried and rejected: it threw away a third of the
   room on a laptop for a distance metric that was never metric — one axis is a
   share of spectral power and the other a grayscale difference per unit time,
   and no rate of exchange between them exists to preserve.

**Four things went wrong and each was caught by a measurement rather than by
reading the code.**

- *`.rows-forced` beat the field on the cascade.* Its `.preview-container {
  width: 272px }` has exactly the same specificity as the field's
  `width: var(--tile)`, so source order decides — and Vite's minifier reorders
  those two rules relative to the source. Desktop tiles came out 272px at 72 %
  coverage, overlapping badly. Fixed by not putting the class on at all in field
  mode, which is also what it means: there are no rows to force.
- *The relaxation settled short.* The anchor and the push reach a standoff a few
  pixels before the pair is actually separated — measured at 0–3px of clearance
  where `minDist` asks for 8. A short separation-only tail fixes it exactly.
- *Library sat behind the footer scrim on a phone.* The plane was sized from
  `#landing`'s padding-bottom (4.5rem) while `#landing-bottom-fade` is 10rem —
  the same mistake the scrim itself had fixed one release earlier. The field now
  asks the page how much room its chrome takes.
- *The calm was frame-counted, not timed.* The wander stops when a pointer
  enters or a tile takes focus, eased over 0.25s — except the first version
  eased by a fixed fraction per FRAME, which is 0.8s at 60fps and about fifteen
  seconds at the 3fps the measurement sandbox manages. On any slow device "stops
  when you point at it" would have quietly become "stops eventually." Caught
  because the harness kept reporting movement a second after the pointer
  arrived, with the pointer events provably firing.

**The wander stops when somebody is aiming at it,** and that came out of a
failure too: Playwright would not click a tile at all, because its actionability
check waits for an element to hold still for two consecutive frames and a
wandering tile never does. A human can hit a 155px circle drifting 5px, so this
is not the same as broken — but a target that is never at rest is a real cost
that falls hardest on whoever has the least steady hand, and an automated check
that cannot click the site's own navigation is worth listening to. Note the
ordering, which is why `page.click()` still cannot be used here and the harness
uses `mouse.move` then `down`/`up`: Playwright waits for stillness *before* it
moves the pointer, and the field stills *because* the pointer arrived.
`prefers-reduced-motion` remains the mechanism for switching the motion off
outright, and it arrives settled with no animation at all — verified.

**Build gate, made to fail before it was trusted.** `prerender.js` now checks
the registry against `sceneField.js` in both directions; removing Outside's row
fails the build with the scene named. What it cannot check is whether the
numbers are still *true* — they are measurements of frames, and a scene reworked
hard enough to change how busy it looks needs re-measuring. `SITE.md` says so.

**Measured after:** desktop 1440×820 — plane 1392×692, 155px tiles, 23.5 %
coverage, closest pair 2px apart, nothing scrolls. Phone 390×844 — plane
342×628, 78px tiles, 26.7 % coverage, every tile clear of the footer chrome.
Resize re-places and every tile lands inside.

**Files:** `src/utils/sceneField.js` (new — the measurements, their rulers, and
the placing arithmetic; pure, no DOM), `src/main.js` (`initField`,
`layoutField`, the settle loop, and `.rows-forced`'s new condition),
`styles/main.css` (`.is-field`, the axis legend), `scripts/prerender.js` (the
gate), `SITE.md` (the field, and the word-count correlation),
`STANDARDS.md` ("Measuring a scene" — sample at scene-time, drive the clock),
`CORRECTED-FACTS.md` (entropy figures need their ruler attached).

## 4.9.1 (2026-09-04)

**The landing page on a phone.** Scott sent two screenshots from an iPhone.
Three things in them, two fixed and one not reproduced.

**One tile per row.** The base tier stacked the grid into a single column, so
twelve scenes measured **2,856px of scrolling against an 844px viewport** —
three and a half screens to read an index. That is the wall-of-circles problem
the entropy-box brief describes, reached from the other direction: not too many
tiles per row, but one. The row is the base now and the same twelve come to
1,378px at 390px wide, and 1,168px at 320px. Under half, at every width.

The two columns are declared on `.preview-wrapper` as `flex: 0 0 calc(50% -
0.5rem)` — a share of the LIST — and not on the tile as a share of the
viewport. The first attempt did use the viewport (`min(43vw, 200px)`) and it
was wrong by four pixels at 320px: 43vw is 137.6, and two of those plus one
1rem gap and the list's 2rem of padding come to 324 against a 320px viewport,
so the narrowest phone silently fell back to one column while every other width
worked. Caught by measuring tiles-per-row at ten widths rather than by looking
at one. `calc(50% - 0.5rem)` is exact by construction — two of them plus the
gap is 100% of the list's content box — and it also sees a classic scrollbar,
which a vw unit cannot and which `#landing`'s own `overflow-y` can produce.

**The tile-size tier moved 481px → 601px.** With a fitted tile below and a
fixed 224px tile above, 481 was a cliff rather than a step: two 224px tiles
plus the gap and padding need 496px, so the grid would have dropped from two
columns back to one at exactly the width the tier began. 601 is where the two
agree on two columns, and it is also where `#landing-bottom-fade` and
`#landing-textlink` already change behaviour — the phone layout now ends at one
width instead of three.

**The footer scrim was a tint, not a scrim.** `#landing-bottom-fade` was 7rem
tall ramping 0.9 → transparent, but `#landing-textlink` sits at bottom 5.2rem —
74% of the way up that ramp, where the gradient has fallen to about 0.23. So
"READ THE WRITING ON ITS OWN" was being read against whatever tile happened to
be scrolled behind it, with nothing but a text-shadow in between, and over
Library's bookshelf it was illegible. Now 10rem with the ramp held near-opaque
through the band the chrome actually occupies (measured: the link occupies
52–60% of the ramp at 390×844, `#site-title` 12–29%) and released above it.

Verified by screenshotting the band twice, once with the scrim and once
without, with the chrome itself hidden so the two shots differ only by the
scrim — the first version of that measurement left the white text in both and
inflated the ratio. Under the link, residual brightness went from 0.44 of the
unscrimmed tile to **0.048**, and the brightest pixel behind the text from
248/255 (a white book spine) to 13/255.

**Not reproduced: the stretched preview.** In Scott's first screenshot the
Sphere thumbnail is a tall ellipse rather than a circle, which cannot be a
sphere's silhouette at any camera angle. Rendered at 320/360/375/390/414/480
and it is a circle every time, so this is iOS Safari or a transient state
during load, and it is recorded here rather than guessed at. What the numbers
DO explain is the softness in that screenshot and not the shape: the preview
renderers cap `devicePixelRatio` at 2 site-wide (a deliberate, documented
decision — twelve live WebGL canvases on a phone is exactly the wrong place to
spend fill rate), so on a DPR-3 iPhone a 200px tile is drawn at 400px and
scaled up. The tiles are smaller now, which narrows the gap without changing
the cap.

**Files:** `styles/main.css` only — `#scene-previews` (row base, bottom padding
that clears the scrim), `.preview-wrapper` (the two columns),
`.preview-container` (fitted width, `aspect-ratio`, tier moved to 601),
`#landing-bottom-fade` (height, stops, tier moved to 601).

## 4.9.0 (2026-09-04)

**The nav row scrolls, and the fullscreen control moves into it.** Two changes
that are really one: the second is only possible because of the first.

**The complaint.** Scott, looking at Sphere with a fragment open: the fullscreen
icon should go somewhere less obtrusive. It sat at top-left as a fixed 38/44px
circle, and the corner had been checked — it clears every scene's hint text,
which all sit top-right — but clearing the other chrome is not the same as
being out of the way. Sphere puts a reading panel down the left side, and the
circle landed on the panel's heading rule and clipped the first letter of
MATRICES. That is a floating control sitting on somebody's content, and the
four corners of this site are spoken for (hints top-right, sound toggles
bottom-left, titles bottom-centre, Psyshell's ordinal bottom-right), so there
was no fifth corner to move it to. It stops floating instead.

**Why it could not just move into the nav.** The row was already exactly full.
`--nav-slot` guaranteed a fit by shrinking the icons until they fit — icon =
min(44px, slot) — so at 375px twelve icons were 30px wide and consumed the
whole width with nothing left over. Reserving a thirteenth slot would have
pushed a scene off the screen, which is the bug that file has a five-entry log
about.

**Scott's solve: make the navbar scrollable.** The comment in `styles/main.css`
had weighed exactly two options for three releases — shrink the icons, or wrap
to two rows — and rejected the second because #pm-nav's 3.5rem height is
load-bearing well outside that file (#landing and #experience-overlay pad their
tops by it; every scene stylesheet clears it at top:4.5rem). Scrolling is the
third, and it costs none of that. The bar stays 3.5rem, so nothing downstream
moves. And it retires a debt the same comment had been carrying in the open:
"10 x 44px is 440px, so a single row of ten cannot give every icon a 44x44
target on a 375px phone — that's arithmetic, not a choice." The arithmetic was
right; the choice it defended wasn't the only one. Icons are now a full 44 x 44
at every width, up from 30.4px at 320px.

**What is derived now.** The formula's job changed from "guarantee a fit" to
"say where the fit ends":

    slot      = min(84px, (100vw - 2*padding - rule) / units)
    icon size = 44px                     fixed, no longer derived down
    gap       = max(0, slot - icon size)

    row fits           <=>  100vw >= units*44 + rule + 2*padding
    gap reaches 2.5rem <=>  100vw >= units*84 + rule + 2*padding

`units` is `--nav-count` plus `--nav-extra`, and `--nav-extra` is 1 exactly
when #fullscreen-toggle is showing — set by main.js from the same feature test
that reveals the button, because on a platform with no Fullscreen API (iOS
Safari) the row must not reserve a slot for a control that is display:none.
`rule` is the 1.5rem separation before the toggle, reserved in the formula so
it stays honest about the whole row.

**Measured, not trusted from the algebra.** With today's twelve scenes and the
toggle showing (units = 13) the two thresholds are 612px and 1132px, and both
land exactly there in a browser: at 612px the row's scrollWidth equals its
clientWidth, at 611px it overflows, and the gap reaches exactly 40px at 1132px.
Above 1132px the row is pixel-for-pixel what it always was. At 375px eight
icons show and the ninth is cut mid-glyph at the edge, which is the scroll
affordance; scrolling to the end puts the toggle's right edge at 367px in a
375px viewport, i.e. flush against its own 8px padding, so the last item is
fully reachable.

**Two things that had to be gotten right rather than eyeballed.**

- *Centring a row that may overflow.* `justify-content: center` is the wrong
  tool: scrollable overflow only extends toward the end side, so a centred row
  that overflows puts its first icons at negative offsets no scrolling can
  reach — which is the exact bug in that file's log, arrived at from a new
  direction. Fixed with two `flex: 1 0 0` pseudo-element spacers, which split
  free space while there is any and collapse to zero when there isn't. `safe
  center` would also work in current browsers; spacers work in all of them and
  need no feature query.
- *The spacers' negative margins.* `gap` applies between every pair of flex
  items, so two spacers add two gaps the fit arithmetic never reserved, and the
  row would have overflowed by exactly one gap at every width where a gap
  exists — that is, it would have scrolled on desktop. Caught as arithmetic
  before it was written, and the cancelling margins are checked in the same
  terms: row = 11*slot + 44 + rule against an available 12*slot + rule, which
  holds for every slot >= 44px.

**The toggle is now nav furniture, not a button.** No circle, no scrim, no
backdrop blur: a bare 20px glyph at opacity 0.5 rising to 1 on hover, matching
.nav-icon exactly. The 0.5 is reused rather than re-derived — it is the value
.nav-icon's own comment measured at 5.3:1 against the bar's ground, past WCAG
1.4.11's 3:1 for a non-text control, and this is the same white glyph on the
same ground. It is still not a scene, and the row is otherwise a scene
switcher, so a 1px hairline sits in the reserved space before it. The hairline
is drawn in CSS rather than marked up: it is a visual grouping cue, and a `<hr>`
or `role="separator"` would announce a division of the navigation that does not
exist.

**Nothing downstream needed changing, and that was checked rather than
assumed.** main.js's focus ring collects `.nav-icon`, `#site-title` and
`#fullscreen-toggle` separately and sorts by document order, so the toggle
simply lands after the icons where a keyboard visitor now expects it (and a
focused off-screen icon scrolls itself into view, which is better than the
row's previous behaviour of having no off-screen icons because they were all
squeezed). prerender.js's nav gate counts `.nav-icon` against the registry —
the toggle carries no `data-scene` and is not one — so moving it inside `<nav>`
changes nothing there.

**One stale number found on the way.** `--nav-count` in the stylesheet was 11
while index.html has carried 12 icons since Psyshell shipped. Both gates that
were supposed to catch that drift watch the markup against the registry, and
neither reads the stylesheet. Harmless as it turned out — and now more
harmless, because with a fixed icon size that fallback only sets the pre-script
gap, where before it also set the pre-script icon width and a stale count meant
a momentarily clipped row. Corrected to 12 and the changed failure mode
recorded at the declaration.

**Files:** `styles/main.css` (nav sizing, scroll, spacers, toggle restyled, the
z-index scale and the responsive note updated), `index.html` (the button moved
inside `<nav>`), `src/main.js` (`--nav-extra`), `psyshell.css` (a comment that
described the old top-left circle as a live constraint — the corner is free
now, the ordinal stays where it is anyway, and the note says why so the freed
corner doesn't read as an invitation).

---

## Older releases — 4.8.9 and back

Moved to **`NOTES.archive.md`** at 5.0: 1.0 (2026-07-17) through 4.8.9, sixteen
thousand lines of it. That file was deleted in d984c35 and survives in git
history (`git show d984c35^:NOTES.archive.md`). The standing sections above and every release from 4.9.0
on stay here.

That file is history and is worth reading for exactly one thing — why a decision
was made, and which alternative was already tried and rejected. It is not worth
reading for a fact: every count and every path in it was true on its own date.

### 6.0.1 — the landing's headroom, and a tie-break that compared two units

`tileLayout`'s tie-break ranked candidates by `base`, which is not a size
anything draws: the largest tile is `base * hi`, and `hi` belongs to the
candidate, because each one carries whatever variation it could afford. So two
candidates were compared in different units, and inside the half-pixel window
the "fewer rows" rule could hand back the arrangement with the *smaller* drawn
tile — the one thing the ordering says cannot happen. Comparing
`Math.floor(base) * hi` instead: 2,532 viewports of a 1.67M sweep get a larger
tile, none get a smaller one, none lose a fit.

`verify-landing.mjs` gained a headroom line. It is a forecast, not a gate — a
fourteenth scene failing to fit is not a defect in a thirteen-scene site — and
it exists because `tileLayout.js` had been guessing in a comment since 4.11:
"Twelve fit. Sixteen probably fit at a smaller tile. Twenty-four will not."
Nobody could re-run that. The build now prints the real answer every time, and
it found three cases a hand sweep had missed: at thirteen scenes the fourteenth
costs nothing anywhere real, and costs tile size only at 2560x400 and
3440x400/500 — windows wider than a desk and 400px tall.

The stale counts in that file went with it. "All thirteen visible without
scrolling" is now "every scene in the registry", because the count is `SCENES`
and writing it down a second time is how it drifts.

### 6.0.2 — the counts that could be derived, derived

Tier 3 of the 6.0 punch list was a list of stated counts to correct one at a
time. Most of them turned out to be already correct — harmonics' 76 nodes, 152
oscillators, 228 per frame, 2,850 pairs; library's 104 books, 44 films, 115 CDs,
58 artists, 8 cubbies; psyshell's 144; resonances' 64 — either fixed in an
earlier batch or never wrong, which is the false-positive class this audit
already knows it produces.

Three were real, and all three are now checked rather than corrected:

`links.js` labelled its library section `(85)` above four rows, and quoted that
85 back three paragraphs later as though it described the file. `verify-links`
now reads the `// ── scene (n) ──` headers out of the source and counts the
rows whose `from` names that scene.

`beamline.text.js` said "Six found passages (nine fragments total)" over seven
passages and ten fragments. The grouping only existed in the per-bounce
comments, so there was nothing to derive it from — it is a `passage` field now,
and verify-counts computes both numbers off `BOUNCES`.

`sceneField.js` named "medium, the thirteenth" as the one scene its field had
not measured, which is a sentence that needs rewriting every time a scene is
added. Its twelves are `FIELD.length` — a different quantity from the scene
count, and verify-counts now knows the difference.

verify-counts also learned `(?<n>…)`: "104 books, 44 films" is two claims in one
sentence, and a row can now say which slot it is about instead of always
reading group 1. 51 checked counts before this release, 64 now.

### 6.0.3 — Apollo's mixture table, deleted and replaced with a bench

`SOLAR_MIXTURE`'s comment carried five rows of peak optical depth and
transmission, introduced with "checked by computing the peak optical depth it
produces rather than by looking at it." All five were wrong. Recomputing them
through `buildBand()`'s own accumulation at 1400 columns gives Ca 8.50 (not
4.37), H 3.49 (3.91), Na 3.50 (3.68), Fe 2.69 (1.32), Mg 1.11 (1.07); calcium's
deepest feature is at 445.6nm, not at K.

Worse than the five numbers is what they implied. They were computed at one
width and read as a property of the model. `lineSigma()` has a floor at 0.35,
so above about 700 device columns sigma and every line separation scale
together and the profile keeps its shape, while below it sigma stops shrinking
and neighbouring lines pile in. The ordering changes: at 1400 it is
Ca > Na > H > Fe > Mg, at 1126 Ca > H > Fe > Na > Mg, at 686 — a 2x phone —
Ca > Na > Fe > H > Mg, hydrogen's peak having jumped from H-alpha at 656nm to
H-gamma at 434nm.

`scripts/apollo-mixture.mjs` prints the table at any width. The comment cites
it and states no figures of its own except the one it can defend: calcium is
deepest at every width the bench prints, which is what the Fraunhofer table
actually asks of the ordering.

That closes Tier 3 of the 6.0 punch list.

### 6.1.0 — Quiz, the fourteenth scene

Yeats's Wheel of the twenty-eight incarnations, sixteen questions, and a
verdict. Two halves with a deliberate join between them: the form is quiet,
sincere and plain, and then it is gone, the gyres whirl into the full frame and
the judgment lands in capitals. The system is treated as literally true and the
scene never winks.

**The data derives rather than lists.** Yeats fixes the four Faculties relative
to one another, so only the Will has to be found: Mask is Will + 14, Creative
Mind 30 − Will, Body of Fate 16 − Will, on a 28-phase circle. No phase carries
its own Faculty numbers. `scripts/quiz-wheel.mjs` checks that those three lines
reproduce the eight groups *A Vision* publishes — 1-15, 2-14-16-28, 3-13-17-27,
4-12-18-26, 5-11-19-25, 6-10-20-24, 7-9-21-23, 8-22 — which is the check worth
having, because a derivation is always self-consistent and consistency was
never the question.

**Two scales, eight items each, keyed four and four.** Six would have split
four and three and left an acquiescence drift in the result, invisible and
unarguable. The proof that the keying works is a live one: answering "strongly
agree" to all sixteen returns Phase 22, dead centre, because the reversed items
cancel the rest.

**Twenty-six reachable phases.** There is no human life at the full or at the
dark, so the scoring walks 2–14 on the waxing side and 16–28 on the waning, and
1 and 15 cannot be returned. Thirteen a side is twenty-six, which is the number
Yeats gives for the cradles a man must needs be rocked in. That was not
arranged; it is what excluding the two poles leaves. A visitor who ties on both
scales lands at Phase 22, the balance between ambition and contemplation, and
that too is arithmetic rather than a special case.

Three things were caught by rendering the page and by nothing else:

  * `display: flex` beats the user agent's `[hidden] { display: none }`, so the
    hidden verdict sat over the whole form as an invisible sheet and ate every
    click. Not one radio button could be pressed. Invisible in a screenshot,
    and a keyboard visitor would never have noticed.
  * The gyres' cone axis ran across the screen, which is a correct projection
    of a gyre and looks like a sine wave. The axis has to point at the viewer.
  * The scrims were left on the landing tile, where there is no text to
    protect, and took it down to a smudge — the curves all present, all
    correct, and nobody able to see them.

Quiz publishes two pieces into the corpus — the preamble and the instrument —
and not the Wheel, because the phase names and Faculties are Yeats's vocabulary
and the lens holds this site's writing. 3,244 filapixels to 3,268. Every count
that moved was found by `verify-counts`, and `scripts/corpus-figures.mjs` now
prints SITE.md's own figures rather than leaving them typed in by hand.

The eighth gate is `verify-quiz-wheel`. The headroom line now forecasts a
FIFTEENTH scene, and it says one would start costing tile size at 1440x500 and
several other real viewports — which is the release before the release that
would have found out the hard way.

### 6.1.1 — Quiz spent its own ending, in four places

The brief for this scene says *nothing signals what is coming* and *no
self-awareness anywhere*. 6.1.0 broke that rule four times before question one,
and the build and the review both passed it:

  * the preamble named Yeats, named the twenty-eight phases, named the Wheel,
    and said two of them could not be yours;
  * the items read as this site's prose — "What I want most, I had to invent.
    It was not waiting for me." is a good sentence and a tell, because nobody
    writes that on a personality quiz;
  * `registry.js` repeated the whole premise, which is the landing tile's
    aria-label, so a screen-reader visitor got the ending before opening the
    scene;
  * two interpenetrating cones and a rim of exactly twenty-eight marks turned
    behind the questions, which is the diagram in `A Vision` with the working
    shown.

Fixed: the preamble says how long it takes and to answer honestly; every item
is survey-flat and is meant to stay that way; the registry entry describes the
shape and withholds the subject; and the second gyre and the rim are held
behind a `revealed` flag until submit. The tile keeps both gyres, because a
tile is the scene's face and a visitor looking at one has not started anything.

Rewriting the items moved the corpus, 3,268 to 3,264.

**`WORKING-PROTOCOL.md` gains rule 7, Scott's:** re-read the governing brief
before assessing a build, item by item, and do it before praise as well as
before criticism. Two things underneath it are Cowork's and worse than the rule
assumes. A brief that lives only in chat has no path, so "consult the brief"
has no object — `BRIEF-quiz.md` is the first one written to the repo, after the
fact, which is the wrong order. And this session was compacted partway through:
the summary that replaced the transcript kept the brief's structural
requirements and dropped *nothing signals what is coming* entirely, with no
marker where it had been. At build time the sentence was not available to be
consulted. Not overlooked — absent. Which means the rule cannot be satisfied by
either instance recalling a conversation, and the enforcement has to be a file.

### 6.2.0 — Quiz measures Yeats's Faculties, not two axes invented here

The brief names the two scales. It quotes *A Vision* naming them: "Will and Mask
are the will and its object, or the Is and the Ought; Creative Mind and Body of
Fate are thought and its object, or the Knower and the Known." 6.1.0 measured
antithetical-against-primary and waxing-against-waning instead — a defensible
pair of axes, invented here, and not the ones the system supplies. The scene's
whole claim is that the mapping is honest, so this was not a detail.

**Now:** whichever pair you answer more strongly on decides which Faculty
dominates and so which quarter you are in — Will to the First, Mask to the
Second, Creative Mind to the Third, Body of Fate to the Fourth, which is Yeats's
own arrangement. The other scale places you inside that quarter, running from
the phase of crisis that opens it through its six phases. One Faculty is
measured and his geometry supplies the other three, which is the unearned
authority the scene is about, arrived at by his arithmetic.

**Phase 1 and Phase 15 are now reachable on purpose.** The instrument may land
on them and the report says so — *you came to rest at a phase where there is no
human life, and the wheel has set you down at the first one that can hold one* —
which the brief asked for and 6.1.0 did by silent exclusion. Still twenty-six
outcomes. Dead centre on both pairs returns Phase 22 with no dominant Faculty
named, because reporting a dominant Faculty for somebody who scored zero on
both scales would be the one lie in the instrument.

**The Triads are in, and Cowork had told Scott they were not a thing.** They
are: the Faculty rectangles (1-15, 2-14-16-28, …) and the Triads are two
different structures and both are Yeats's. AV B 92-93 — excluding the four
phases of crisis, each quarter is two sets of three running power, code, belief.
Derived from position, so nothing is written down, and the gate asserts the
eight triads cover the twenty-four habitable phases once each.

**The symbols are restated rather than transcribed**, which was the one place in
this scene where the brief's copyright rule bit: names, attributions and
structure are free, and a sentence out of an edited scholarly edition is not.
It also fixes what Scott caught — "SATYR (GOAT LEGGS)" is a manuscript spelling,
and an editorial query in square brackets is the sound of a footnote in a report
whose whole job is to sound certain. The image is Yeats's; the wording is ours;
where the manuscript is illegible the report says so rather than guessing.

**The landing tile draws a questionnaire.** Rows of statements with a row of
pips under each, one filled. The wheel was the obvious choice and the wrong one:
this scene's name is the plainest label available because a visitor has to see
*Quiz* and know exactly what a quiz is, and a tile of turning gyres promises
mystery — the one thing the scene must not promise.

Both gyres turn during the form again, and brighter. 6.1.1 held the second one
back, which was over-correction: the brief asks for them to be ambient and then
become the answer, and something that arrives at the end cannot have been what
you were looking at all along. Only the rim of twenty-eight marks waits, because
a count gives the system away. The first alpha was 0.30 — a value that rendered
and could not be seen through the scrim, which is the same "renders" against
"visible" confusion this project keeps paying for.

**`BRIEF-quiz.md` is now Scott's actual brief** rather than Cowork's
reconstruction of it. The reconstruction was written from a context that had
already lost the brief's most important line, and it read as authoritative.

### 6.3.0 — the verdict stands, and the way out is a citation

ANSWER AGAIN is gone. It was the scene arguing with itself: *it cannot be
refused*, followed by an invitation to refuse it. And the instrument is
deterministic, so the button was either a lie or a loop — same answers, same
phase. A visitor who wants to answer again leaves and comes back, and gets a
fresh instrument because state does not persist. The scene does not offer it.

In its place, a citation, deep-linked to the phase:

    W. B. Yeats, A Vision (1937) · Neil Mann, yeatsvision.com

Mann publishes a page per phase, so Phase Twenty links to `/Ph20.html`. It
costs nothing and it is the courtesy owed — the whole structure of this scene
is his organisation of the material. The `/text/` page carries the same link
under each of the twenty-eight phase sections.

Typographic and quiet, and the comment beside the rule says why: no border, no
uppercase, no hover that lifts. Anything reading as a call to action becomes
the new ANSWER AGAIN. It is a footnote — the line saying where the judgment
came from, under the judgment — and it is the only forward path the scene
offers. You have been told what you are; here is the man who decided it.

The closing line now breaks after its first sentence rather than wrapping
wherever the measure runs out. The first line is the statement, the second is
the sentence on it, and a line break is the only thing that makes a reader
pause between them.

### 6.4.0 — every outcome is checked, not the ones somebody happens to draw

Scott, on finding the collapsed-rectangle defect by taking the quiz: *"I
wouldn't even know how to do a thorough QA on every outcome."* Neither did the
build. Twenty-six reachable phases, and the only ones ever looked at were the
ones the test answers produced — the Cardinal branch shipped through four
releases unexamined.

Two things, and the second is the one that lasts.

**A browser sweep, run once.** Every reachable phase, driven through the real
form with real answers at 1512x733, 1440x900, 1280x720 and 390x844: 104
renders, checking the name against the registry, empty values, overflow, the
citation's deep link and the displacement message. All clean. It is not
committed, because it needs a browser harness this repo does not ship and a
check nobody runs is not a check.

**The report became data.** `report()` lives in quiz.text.js now, has no DOM,
and returns rows as segments; quiz.js turns them into markup and decides
nothing. Which means `scripts/quiz-wheel.mjs` builds all twenty-eight reports
on every build and walks them: every expected row present, no empty or
`undefined` values, no repeated labels, the collapse row at exactly the four
Cardinal Phases, the characteristic failure at exactly the twenty-six
habitable ones, the citation deep-linked to the right phase, the
screen-reader line opening correctly, and both displacement branches
reachable.

The renderer's own comment says why it decides nothing, because that is the
property worth protecting: a report assembled inside a DOM renderer can only
be inspected by rendering it, and then the outcomes that get inspected are the
outcomes somebody happens to draw.

### 6.5.0 — a phase has an address

Sharing, and it needed no share button. A phase is a PIECE — the same way a
fragment is a piece of Sphere and a bounce is a piece of Beamline — so it uses
the piece route the site has had since 3.x: the verdict lands and the address
bar reads `#quiz/22`. `onPieceChange` does it, `push: false`, so nothing goes
between the visitor and the Back button.

The report states the address as one more row, in the same voice as the symbol
beside it. Not a button, not a dialog, no "copied!" — the ANSWER AGAIN problem
would have come straight back if the scene asked anybody for a favour. It says
where you are and the visitor takes it or does not.

**A shared link is a different arrival and the scene says so.** Somebody
following `#quiz/13` was sent, not measured, so the report drops "You are", the
address row goes (they are already at it), and the closing line is about
whoever sent it: *This is somebody's place on the wheel. It was not chosen and
it could not be refused.* The screen-reader line drops "You are" with it.

Which is also the one place this scene may legitimately invite anybody to do
anything — they have been told nothing about themselves, and sixteen questions
are the only way to be — so that view, and only that view, carries a button.

Two things the round trip caught. Following a link to another phase is a
same-document navigation, so the form is never rebuilt: taking the quiz from a
shared view handed you a completed form with a live submit button until
`startQuiz` learned to clear `responses` as well as the view. And `#quiz/1`,
`#quiz/15`, `#quiz/99` and `#quiz/0` all fall through to the questions rather
than opening anything — there is no page for a phase nobody lives at.

### 7.0.0 — the landing is generated, not written

`index.html` no longer holds scene markup. The fourteen nav icons and fourteen
preview tiles are generated at build time from `SCENES`, injected at
`<!--scene-nav-->` and `<!--scene-tiles-->` by a `transformIndexHtml` plugin
that runs in dev and in build. 339 lines to 112.

The generated markup was proved byte-identical to the hand-written original
except in two places where the original was wrong: a trailing space in the nav,
and a seven-space indent on the library tile. Both had been there long enough
to look deliberate.

Each icon now lives in the registry as the whole `<svg>` element, and the hint
line with it. Twelve templates mark where their chrome goes with
`<!--chrome-->`; `sceneTemplate()` fills in the hint and, for the six that
declare `srLive`, the live region. The registry is in display order now, which
makes it the only place that order is written down — the landing, the previews
and the nav all read it from there.

**A gate had gone quiet.** `verify-aria`'s hint check scraped each scene's
template and `continue`d when it found nothing. The moment the templates
stopped carrying hints, that skipped all twelve scenes and the gate passed on
an empty loop — green, and checking nothing. It reads `spec.hint` now, and it
was made to fail before it was trusted again. Two other checks in the same pass
were tautologies against the file they were derived from; both now join against
a second copy of the data.

### 7.1.0 — the grid stops reading as ruled

Below the fit, the landing has always fallen back to fixed 200px tiles in a
scrolling column — four, four, four, two — and sat them in a centred block with
a hundred and ten pixels of dead margin either side. The rows reach the edges
now: `space-evenly` on `#scene-previews:not(.rows-forced)`. Four across puts
columns at .14, .38, .62 and .86 of the width; two across puts them at .30 and
.70, so the last pair lands *between* the columns above rather than under them.
That is the arrangement, not a rounding error.

**Every tile sits a little off its slot.** `tileDrift(key)` seeds `mulberry32`
with the scene's own key, picks an angle and a radius with a square root so the
disc fills evenly, and hands back a displacement of at most 6.7px. It is set as
a custom property and spent as a transform on the wrapper, so the slot does not
move, the fit does not change, and nothing has to be re-measured. Seeded on the
key means the same arrangement on every load and on every machine: a loose
hand, not motion.

The number that keeps it safe is `DRIFT`, a fraction of the gap. Two tiles in a
row close at most `2 × DRIFT × gap` of the 24px between them; two in a column
also carry the registry's nudge, whose span `nudgeScale` already holds to one
gap, against 48px of row spacing. At 0.28 both axes keep 10.6px. verify-landing
does that arithmetic rather than trusting this paragraph — raising DRIFT to 0.6
fails it on both axes, and a seed that is not the key fails it too.

### 7.1.1 — what the tracking owes back

`letter-spacing` is added after the last character as well as between them, so
a tracked run is one tracking wider than its glyphs and anything that centres
it sits half a tracking left of where it looks like it should.

The scene titles were already right. All twelve that carry tracking use
`--tracking` feeding both the spacing and a matching negative right margin, and
measured in a browser — first glyph's left edge to last glyph's right edge,
minus the trailing advance, against the margin box — every one of them comes
out at **0.00px**. Two instruments agreed: a static pass over the stylesheets
found the compensation present at all fifteen sites.

What was off was the four sound pills, where the tracking made the right
padding read a sixth of an em tighter than the left. They give it back through
the padding now, which is the right form for a box whose own padding is what
has to look even, rather than one a parent centres. Measured: 16.00px left,
15.99px right, on all four.

**And nothing was stopping the thirteenth title from skipping it.**
verify-css-invariants now requires that any rule tracking its text with
`var(--tracking)` gives the tracking back — by negative right margin or by
padding, since the two shapes need different forms. Dropping the margin from
`.medium-title` fails it; dropping the padding compensation from
`.apollo-sound-toggle` fails it too.

One correction worth recording, since the advice that prompted this was wrong
in a way that reads as right: combining `margin-left: +s` with
`margin-right: -s` does not balance a centred tracked run. Measured at 10px of
tracking in a real browser: uncompensated lands 5px left, that pair lands 5px
**right** — the same error, mirrored. `margin-right: -s` alone lands at 0, and
so do `text-indent: s` and `padding-left: s`.

### 7.1.2 — the rest of the tracking, and a gate that follows the selector

Everything centred and tracked now gives the trailing tracking back: the quiz
hint and submit, Apollo's ambient, copy, ruler and element strikes and its mode
labels, Orrery's lock prompt, Theater's slugline, the screenplay character
cues, Harmonics' endpoint link. Fifteen rules, all on `--tracking` so the
spacing and its compensation cannot drift apart. Measured across all fourteen
scenes: sixty-five centred tracked elements, **worst remaining offset 0.00px**.

Two forms, because the boxes differ. A box a parent centres takes
`margin-right: calc(-1 * var(--tracking))`. A pill whose own padding has to
look even takes the tracking off its right padding instead — measured, Apollo's
mode label now runs padding-left 8.800px against padding-right 7.456px, a
difference of 1.344px, which is exactly its letter-spacing.

**The gate took three tries, and the browser caught it out twice.** Asking
whether a rule compensated anywhere passed `.apollo-ambient`, whose own nested
`@media` sets `padding: 0.3rem 0.9rem` and puts the tracking straight back.
Asking per context inside the rule still passed it, because a third rule —
`@media (max-height: 760px) { .apollo-mode label, .apollo-ambient, .apollo-copy
{ padding: … } }` — reaches the same pills from elsewhere in the file. Both
times the gate was green and a measurement in a real browser said half a
tracking off.

So it follows the selector now, not the rule: every declaration anywhere in a
stylesheet that sets a horizontal padding or a right margin on a selector whose
text is tracked has to answer for itself. Four branches, each proved to fail
before being trusted — the base rule, a nested `@media`, a separate rule
elsewhere in the file, and a new centred rule that never adopts the idiom at
all. `.tab-curtain` is exempt with its reason recorded, and the exemption is
checked for going stale.

The lesson is the one this project keeps relearning. A check written against
the shape of the bug you just fixed passes the next instance of it. The browser
was the second instrument both times, and it was the one that was right.

### 7.2.0 — the landing stops paying for what it isn't showing

**The landing was downloading the whole site.** Every chunk loaded on first
paint: fourteen scenes, three.js, and every scene's text. Scroll, Theater and
Sphere had each been written to keep their text out of preview mode. Psyshell
undid all three, because `psyshell.js` imported `psyshell.text.js`, which
imports every other scene's text to build its corpus. The preview needs one
number from it: the 3264 sentences that set how many filapixels it lays out.

That number lives in `psyshell.count.js` now, and the base-e arithmetic, which
never touched text, lives in `psyshell.digits.js`. Full mode imports the corpus
when the scene opens. `psyshell.text.js` throws if the stated count and the
corpus disagree, and prerender imports it, so the build fails before the two
can drift. About 80 KB gzipped of text no longer loads with the landing.

**Previews start when they come within a screen of view.** On desktop every
tile is above the fold, so nothing changes there. On a phone the column below
the fold costs nothing until it is scrolled toward: 22 script requests on load
instead of 39. A deep link such as `#butterfly` no longer builds fourteen
previews behind the open scene; they start when the gallery comes back. Preview
renderers cap at 1.5× pixel ratio (`PREVIEW_MAX_PIXEL_RATIO` in sceneKit.js),
which takes about 44% of the pixels out of nine WebGL tiles drawing at once.

**Two panels were still there when closed.** Library and Harmonics hid their
panels with a transform alone, so a closed panel kept its close button and
links in the tab order and the accessibility tree. They take the delayed-
visibility pattern Orbiter, Orrery and Sphere already had.

**Scene chrome has a landmark.** Titles, hints, toggles and jump lists were
appended to `<body>`, outside every landmark, which is how Beamline's epigraph
went missing for anyone navigating by region. They go into `#scene-chrome`
now. main.js names it by the overlay's heading while a scene is open and
unnames it on the way out, so it is a landmark only while it has something in
it. The wrapper makes no stacking context, so nothing moved.

Smaller: the five panels were `<aside role="dialog">`, a role `aside` may not
take, and are `<div>`s. Each open scene sets its own `document.title`. The
landing's text link and Apollo's strikes, pills and ruler toggle reach 24px
targets. Library's links get the focus ring the rest of the site has. The
colophon said ten experiences, and `verify-counts` now holds "N small
experiences" to the registry. axe reports nothing on the landing, all fourteen
scenes or the `/text/` pages.

Housekeeping: the deploy pins DreamHost's ed25519 host key and refuses a
mismatch, instead of trusting whatever answers `ssh-keyscan` and then turning
host-key checking off. checkout and setup-node move to v7. The worklet
exclusion in `main.js`'s glob was missing its `/*/` and never matched, so the
worklet shipped twice. `_htaccess.txt` was a second, tracked copy of
`public/.htaccess` and is gone. The nav no longer blurs a live canvas every
frame for an effect its 78% background hid; it is 86% now. vite 8.3.4, three
0.186.1, and `.nvmrc` says 24.

### 7.3.0 — the workbench keeps the hours

The first piece of the workbench. Each nav icon now has an alchemical sigil
under it, brought forward on hover and focus. The scene whose planet rules the
current hour is lit in the nav and on the landing, and one line above the text
link says which hour it is and where it was reckoned from. The grid, the fit and
the previews are untouched.

**The hours are computed, not looked up.** `bench.sky.js` carries NOAA's solar
equations (after Meeus) and finds sunrise and sunset for any place and day. It is
held to the US Naval Observatory's published times at nine fixtures: Los Feliz at
both solstices and an equinox, Quito, Sydney, Reykjavík, London, and Tromsø in
polar night and polar day. Worst disagreement is 0.49 min, which is USNO's own
rounding to the minute, so the gate allows one. The planetary day starts at
sunrise. Daylight and night each take twelve unequal hours, the first hour goes
to the day's ruler, and each hour after to the next planet in Chaldean order. The
weekday is taken by local mean solar time at the place, so a visitor's device
clock cannot move it.

The hours follow the browser's clock. A timer is set for the exact end of each
hour, but that timer can fire late. Hidden tabs throttle it, and on macOS the
clock it runs on can stop while the machine sleeps, so a laptop woken with the
page showing would keep a stale hour. So the page also re-checks on focus, on a
back/forward-cache restore and once a minute while visible. Each check is one
comparison and re-renders only if the hour on screen is not the hour it is now,
which also catches a clock set back. Tested in headless Chrome:
- moving the clock within the hour changes nothing;
- moving it past the boundary with no event shows the next hour within 62s,
  through the minute check alone;
- the same after a focus event shows it at once;
- setting it back shows the previous hour.

**Location is asked for once, and only when pressed.** Nothing prompts on load.
If the browser already holds the permission, the position is read silently; if
it is still to be asked, the line offers "use your sky". Declined, or never
asked, the hours are reckoned over the principal city of the visitor's time zone,
from IANA's `zone.tab` (2026e, vendored). `backward` resolves the legacy names
browsers still report: Asia/Calcutta is Kolkata. Etc/UTC has no city and gets
equal hours from 06:00, and so does polar day or night, and the line says which.
Coordinates stay in memory and nothing touches the network.
Permissions-Policy moves from `geolocation=()` to `geolocation=(self)`.

**Ripley is read off the page.** The gates come from the Preface of the
*Compound* as Ashmole printed it in 1652, pp. 127–128, transcribed from the
Internet Archive scan's page images, not its OCR. The OCR had "Cjiatjon" and
"UHultypljcatpn"; the page has *Cybatyon* and *Multyplycatyon*. It also has
*Dyssolution* for the second gate, which the modernised transcriptions online
give as Solution. `parseGates()` takes each gate from the line carrying
Ripley's ordinal; "then *Recapytulatyon*" shares the twelfth line without one,
which is how he keeps it outside the twelve. The count is checked against his
own "In number Twelve" on p. 127. Modern spellings are derived, y for i and
nothing else, across all twelve. Phase 1 holds the gates and gates them; the
vessel that uses them is phase 2.

**The sigils.** The symbols are Unicode's, checked by code point and name
against a vendored excerpt of `UnicodeData.txt`, and drawn as SVG in the nav's
own line rather than set from a font, which iOS would turn into emoji. Each
drawing was compared against Unicode's code charts. That caught a moon facing
the wrong way: the first draft was U+263E, the last quarter. Which scene carries
which sigil is authored, not traditional, and the data and the generator mark
it as authored. The
seven planets go to orrery (Sun), quiz (Moon), medium (Mercury), harmonics
(Venus), apollo (Mars), orbiter (Jupiter) and library (Saturn). The other seven
take air, fire, earth, water, salt, sulphur and quintessence. Sphere was to have
carried antimony, until the chart showed Unicode's antimony-ore glyph is not the
globe and cross; that one is U+2641, EARTH. It carries quintessence instead, the
substance of Aristotle's celestial spheres.

`verify-bench` holds all of it. It checks:
- the week against the Chaldean order;
- the gates against both pages;
- the sigils against the registry and Unicode;
- the sky against USNO;
- that the 24 hours tile sunrise to sunrise;
- 28 renderings of the hour line;
- the zone fallback, including the legacy aliases;
- the policy.

Twenty-one corrupted copies of its data were each shown to fail first. One of
them crashed the gate instead of failing it, a polar fixture handed a sunrise,
and that was fixed before it was trusted. Two existing gates earned their keep
on the way in: verify-css-invariants refused the centred, tracked hour line
until it gave its tracking back.

The sigil drawings and Ripley's text are resolved at build time and never ship
in the page's script. The landing's main chunk grows by 3.5 KB gzipped, which is
the solar arithmetic it actually runs.

### 7.3.1 — the workbench is the hours and the sigils

The workbench stops here: the planetary hour on the landing, the ruling scene
lit, and each scene's alchemical sigil on hover. That is all it is meant to be.

Ripley's twelve gates came out of `bench.text.js`, and their checks out of
`verify-bench`. They were data no visitor ever saw, kept for a vessel that will
not be built. The Ripley vessel (7.4.0) stays unmerged on `release/7.4.0`.
Nothing on the page changes. The 17 remaining corrupted copies of the gate's
data each still fail.

### 7.3.2 — the title says what it shows

The title at the foot of the landing read "perceptual mechanics" and was named
"Return to gallery" to a screen reader. Someone who speaks the visible words to
press it, by voice control, got nothing: WCAG 2.5.3 asks that a control's name
contain its label. It is named "perceptual mechanics, return to gallery" now,
which says both. axe 4.14 runs this rule by default, which the 2026-10-11 pass
predated; it was the landing's one finding at 1440 and 390 wide, and the
landing is clean again.

### 7.5.0 — Euphonia

/euphonia/ is Scott's tabletop setting on the site: the world of 1668 as a globe
in a globe-maker's mount, and a character builder beside it. The text is the
book's, exported from the master by class-kit's exporter (v14) with its SHA-256
and the rules it was made under, and every page carries the copyright line, the
ORC Notice and the SRD 5.2.1 attribution. Refreshing is a deliberate step
(`npm run euphonia:refresh`), never a build step.

**The globe.** One orthographic globe (d3-geo 3.1.1) with Natural Earth's coasts
and ETOPO relief, in a brass meridian ring and a wooden horizon carrying the zodiac
and the year's calendar. North stays up: the axis stands upright, and the eye
rises or sinks to a latitude, as far as the stand fills one frame (±47.96°), so
each theme opens centred on its home. One lamp lights it, the relief's own, and
the sphere, the horizon's walls and the meridian ring's rims take their light from
their normals; the horizon carries a generated grain, in its own colour. The
regions of The State of the World glow round the book's 131 places and open their
chapters in a panel. Behind it the Wheel, the book's planes and the Revelator's
roads, painted as Cellarius painted the spheres, whole within the window and
receding as the glass closes. Ribbons above and below carry EUPHONIA in 62
languages of the cultures the book names, each from its dictionary.

**The builder.** The SRD's twelve classes and the setting's own, multiclass from
the start, with species, backgrounds, homelands, languages, scores, skills, feats,
armour and spells, and every choice a class's features ask: the Courtier's
accomplishments and Regard, Metamagic, Eldritch Invocations, the Orders, Weapon
Mastery, Mystic Arcanum, Pact of the Tome. Languages are named as the book says,
Common the character's own vernacular. The address holds the character, and the
sheet prints alone.
`euphonia.character.js` reads tables where the rules are tables and the book's
own sentences where they aren't. Walked through the UI: all 19 classes at levels
1, 3, 5, 11 and 20, every feature and spell count as the engine has it.

**Six themes**, each drawn from one of the setting's powers: the Republic of
Letters, Mutapa, Tawantinsuyu, the Ottomans, Hindustan and the Qing. A theme
changes the palette, the type, a generated ornament and the globe's materials,
never what the page says. Every colour is a role-named token, sourced to a real
object or labelled as authored. The type is real: EB Garamond, Alegreya, Gentium
Book Plus, Amiri, Noto Serif with Noto Nastaliq Urdu, Source Serif 4, subset from
the page's own text; Amiri has no small caps, so the Ottomans set plain case.
Tawantinsuyu draws the sheet's ability scores as a khipu. A first visit opens in a
theme at random; the choice is kept and carried in the address (`?theme=`).
Switching recolours the globe from the same geometry in 70 ms.

**Gates.** Six new ones: verify-euphonia (the export), -map (the projection to
d3, the coasts, the places, the mount from eleven eyes), -srd, -builder, -tongues
and -themes (colours only in the theme data, 46 text and mark pairs at WCAG AA in
every theme, every source named, every home within the eye's reach, the khipu
clear for every score). Each new check was shown failing on a planted fault.
QA in headless Chrome: the globe suite 53/53 in all six themes, layout 53/53,
the builder 22/22, the rest of the site 27/27, and all 19 classes through the
builder's own controls at levels 1, 3, 5, 11 and 20, each choice as the engine
has it; axe clean on the globe and the builder.

### 7.5.1 — the globe in WebGL, and names that keep their ground

**The globe draws in WebGL.** Firefox dragged the 2D globe at a 95th-percentile
frame of 858 ms, 116 frames over 33 ms in one drag. `euphonia.gl.js` draws it
on the GPU: the relief, the water-lining by a jump-flood, the land by stencil,
the lines as instanced capsules, the marks, glows and limb. The same drag now
runs at a p95 of 25–33 ms in Firefox and 16.8 ms in Chrome. The mount stays a
canvas on either side of it, and the 2D path is kept as the fallback.

**Names stand where they can be read.** A region's name now tries its places'
mean, then each of its places from the most central, centred on it or touching it
from a side or corner. Circle names try six points along their line. A name's
whole outline is tested against the stand, every 0.0335 globe radii, the stand's
narrowest (`NARROWEST`, the meridian ring foreshortened by the steepest eye);
testing the corners alone had let "The Americas" print across the meridian ring.
verify-euphonia-map measures every run of the stand's cover and holds
`NARROWEST` to it; it fails at 10% wide or narrow. Names hidden at the six homes
went from 6, 7, 9, 5, 4 and 7 to 1, 1, 3, 2, 1 and 2. All but one of those are
on the far side. The Ottomans' Americas is the exception: its visible places lie
in a sliver between the ring and the limb, narrower than its name.

**Names hold still while the globe turns.** With more spots to try, the first a
name fitted changed from frame to frame, and names leapt between them: 113–125
hops in a measured drag. A name now keeps its spot while it fits. Crowded, it
takes the open spot nearest where it stood. Any step the turning ground doesn't
account for glides over 0.25 s, eased in and out (`--name-glide`), and with
reduced motion it steps at once. The same drag now flags 2–16 frames, all of them
glides; a wheel zoom flags 0–1.

**The glass and the Revelator.** A glide to a place brings the eye to its
latitude, as far as the eye reaches, and the mount recedes as the glass closes.
Zooming to Oceania in the Qing's theme had landed on the horizon's wall; it now
shows the islands. The Revelator's two cantrips come from Planar Adept, not a
column, so the builder had counted none while offering 19. Features' cantrip
grants now count, and verify-euphonia-builder fails any caster offered cantrips
it can't take.

**The export of 12 November.** The setting's text is exported again, now read from
`~/mnt/euphonia`. Preparations moves to level 1, and Danae's Crossing features at
levels 3 and 6 are flagged as placeholders. QA: the globe suite 53/53, layout
53/53, the builder 22/22, the site 27/27, and all 19 classes at five levels
walked through the UI.

### 7.5.2 — the horizon comes off the globe

**The horizon ring is gone.** It crossed the globe's middle and hid the region
names behind it. 7.5.1 worked around it: names tried every place in their region
and every side of each, held their spot while the globe turned, and glided when
crowded out. Holding a spot left names off their regions once the globe came to
rest (India over Tibet, the Steppe over the Caspian). The ring now goes, with its
zodiac, its 1668 calendar, its grain and its lit walls, and the workaround goes
with it. The brass meridian ring stays. About 400 lines are gone: 496 removed, 90
added.

**Names stand at their regions,** as they did before 7.5.1: at the mean of their
places, nudged past another name or hidden, and free to cross the thin ring. Names
hidden at the six homes now number 4, 5, 9, 3, 4 and 7, against 7.5.0's 6, 7, 9,
5, 4 and 7. In the views checked, each sits near the limb or on the far side.

**The eye reaches the poles.** The 48° limit was the horizon's, set so it filled
one frame. The meridian ring alone fills the same frame from any eye, and from a
pole it is edge-on and covers nothing. The frame is now the ring's.

**Gates.** verify-euphonia-map casts the eye's line against the ring alone; with
the ring's far half planted in its place, it reports 21,688 points wrong. It
holds the frame's size from 10 eyes, level among them. Three checks went with
what they checked: the horizon's narrowest width, its calendar, and every home
within the eye's reach, which can no longer fail.

**The export of 13 November.** Danae's level 9 and 17 features are now
placeholders, so by the rule of 9 November the builder holds the class back until
they're written. QA: the globe suite 53/53 in four themes, layout 53/53, the
builder 22/22, the site 27/27, and the 18 offered classes at five levels walked
through the UI.

### 7.5.3 — the books' subclasses, first in the builder

**Sixteen subclasses for the SRD's classes.** *The Classes* and *Life on the
Border* add subclasses to the core classes:
- the Circle of Shapers;
- six Sorcerer origins (Earth, Fire, Frost, Kinetic, Light and Storm);
- the Envoy and Dreamlord patrons;
- the Geomancer;
- the Paths of the Bordermarch and the Faebreaker;
- the Hidden Bard and the Hidden Domain;
- Hidden Killer and Mortal Hunter.

The exporter had held them back pending Scott's go-ahead. class-kit's exporter
(v15) now writes them to `euphonia.subclasses.json`, each unit checked as the
classes' are. 13 carry their spell tables. The Envoy's and Dreamlord's
introductions are withheld because each names a placeholder; the origins'
openings are still bracketed draft flavour. The exporter's tests plant every
forbidden kind in a Hidden Killer feature: all 13 are caught, and all 13 leak
with the checks switched off.

**Offered first.** In an SRD class's subclass picker, Euphonia's subclasses come
first, each named with its book, and the SRD's follow. The sheet cites the book.
The class picker sets apart the eight SRD classes Euphonia adds subclasses to
(Barbarian, Bard, Cleric, Druid, Ranger, Sorcerer, Warlock, Wizard) from the
four it doesn't; the split is read from the data. Each SRD class finds the
feature that grants its subclass from its own subclasses, then adds the books'.
A tool offered inline (the Geomancer's Shop Talk) is text, as a background's
tool is, not a pick.

**Gates.** verify-euphonia holds each subclass to an SRD class, a name that
class doesn't already use, the class's subclass level, and its book.
verify-euphonia-builder holds every one offered, none after an SRD subclass,
and each built to level 20 with all its features. Each new check was seen
failing on a planted fault.

**The export of 13 November, 06:38.** Danae's features are written, so the
builder offers Danae again. QA: the builder 22/22; 19 classes at five levels
and all 68 subclasses at level 20 walked through the UI, each showing what the
engine says; axe clean with a book subclass chosen. Then the export of 07:00:
the Kinetic Origin's Shove is renamed Impressed Force ("It isn't a Shove");
the builder 22/22 and all 68 subclasses walked again.

### 7.5.4 — every choice in the builder, and gear for the level

**Every lasting choice, offered.** The builder now asks every choice the rules
leave the player, across all 19 classes and 68 subclasses:
- the Revelator's Revelations, from the Cosmography class-kit v18 exports;
- The Monster Within, with the Monster Form card and its swapped scores;
- subclass and feature spells kept always prepared, and spellbooks;
- tools, with one already had disabled where offered;
- Wild Shape's forms, from the SRD's 85 Beasts;
- every Fighting Style wording, the warrior options, and named choices such as
  a patron's court.

verify-euphonia-builder fails the build on any feature that asks a lasting
choice the engine doesn't read. Choices made in play ("When you cast…") don't
count. The SRD export adds its 25 tools, 85 Beasts and 338 spells, each with
its casting time and the damage it deals.

**Gear for the level, not an armour menu.** The builder sets the character up
as the rules do:
- it takes the class's and the background's kits (package A, which carries
  the weapons and tools);
- past level 1 it adds the higher-level table's fixed money (500, 5,000 or
  20,000 GP), and the sheet says what to roll for the rest;
- it picks the best armour among none, the kit's, and any it can buy that the
  character is trained in and strong enough for. Ties go to armour without
  Disadvantage on Stealth, then to the cheapest.

A level 1 Fighter wears the kit's Chain Mail (AC 16, 18 GP left). At level 5 it
buys Splint (AC 17, 318 GP left). At Strength 13 it takes the Breastplate over
Chain Mail, the same AC without the Disadvantage. The armour select, the Shield
checkbox and the warnings they fed are gone.

**Euphonia's items.** class-kit's exporter (v19) writes the books' 51 items and
7 period weapons to `euphonia.items.json`. An item is any heading whose first
line is its type, so a new one anywhere in the master comes through; Orna's
Sister waits on a placeholder. Magic items fill the table's slots, rarest
first, from items the character can use, in this order:
- what's made for its subclass (a Factor Counsellor gets the House Ledger);
- then its classes' items;
- then the setting's own.

The DM's four Physician items are never handed out, and a rarity nothing fits
is left to the DM. A Gunner's Master's Piece is the Rare Spare Barrel, and a
level 17 Mhizha gets the Tuned Arc Gun at +3. The books' gear is listed to buy:
the setting's, the character's own class's, and the period weapons that count
as one it's proficient with.

**Gates.** Eight engine mutations each trip verify-euphonia-builder: Strength,
Stealth, the Dexterity cap, the Shield, rarest first, members first, the DM's
items and class-only gear. The exporter's tests plant every forbidden kind in
an item, and every plant leaks with the checks switched off. verify-euphonia
holds each item to a book and each period weapon to an SRD weapon.
verify-euphonia-themes read `${gear.gold}` as the colour gold; it now reads
only a string's literal text, and still catches a planted colour.

**Also.** The ✦ that marks where Euphonia departs from history now has a face:
Noto Sans Symbols 2 (OFL 1.1), cut to the one character, 2.5 kB, last in every
theme's stack. The Wheel's road names stand where each pathway rises, so two
sit on the right instead of four. QA in a GPU Chrome: the builder 22/22, the
globe 53/53, layout 53/53, and axe clean with the Equipment block open.

### 7.6.0 — the people of 1668, their borders, and a full character sheet

**The people, every one with a sheet.** class-kit's exporter (v20–v24) writes
each region's People and Running Euphonia's Notable People: 129 people in
the regions and the notables, on one People page with a region list and a
search.
Each carries a hidden @at place, so a name turns the globe to them and rings
the spot; a chapter's @places and @names lines do the same for 132 titles,
rulers and powers. Each person's character sheet is shown once its text
passes the site's rules (125 shown, none waiting), in a dialog dressed as
the builder's sheet,
from the People page and from their chapter. The 2024 rules' own names keep
"Fey" (Fey Ancestry, Conjure Fey); elsewhere it reads "fae".

**Borders for 1668.** The globe draws each power's outline from Cliopatria
v0.2.1 (CC BY 4.0): firm lines where the record is sure, dashed reaches
where it isn't, and the book's departures marked as the book's. An @ground
line ends firm ground: Siberia is a zone from 60E to the Pacific (8.7
million km²). The book's 37 @peoples are lettered at their region's zoom.
The gate holds every shape to its chapter's @borders line.

**A front door.** A first visit opens on Welcome to Euphonia, in the book's
words: its opening line, the Pitch, the lamp in the kitchen, and the games
ready to run. Gear follows the homeland: a living tradition (the khipu, fu
papers, talismanic shirts) goes only to a character of its homeland, and a
Mutapan curiosity costs five times as much at a Road port as in Sofala.

**The UX pass.** Euphonia's data is gzipped and cached (3.1 MB to 1.04 MB).
The landing's first-visit layout shift goes from 0.69 to none. On a phone
Euphonia's chrome folds to one row, so the globe starts at 118 px of an 844
px screen, not 220. Every scene's hint is 12 px (ten were 8.8 px). Theater's
controls flank the title in a short landscape window, and upright on a phone
the speech is a 15 px caption. Butterfly and Beamline hold still under
reduced motion. The landing's scene captions came and went (Scott's call).

**Only the released master ships.** scripts/euphonia-release.mjs pins the
master the book released in euphonia.release.json; verify-euphonia fails an
export from any other, and verify-euphonia-map borders drawn from another.
The deploy checks the same on GitHub. The map's Tide follows the book's rule
by hemisphere; the old model fails 22 of the new checks. The deploy's audit
excepts picomatch's unpatched advisory by name, and fails again once a patch
exists. A legal file inlined as a data: URL had stopped the builder loading
live; the build now inlines only what the CSP allows. Exports of 15, 16 and
17 November, the last from master 162b58ed.

**The builder, to D&D Beyond's measure.** The sheet now shows:
- attacks: each weapon carried, the Unarmed Strike, the Arc Gun, Planar
  Strike, the Breath Weapon, and every cantrip and prepared spell that
  attacks or forces a save, with its higher slot in the SRD's words. A
  Fighter 11's Greatsword reads +7, 2d6 + 3, three attacks; a Wizard 5's
  Fire Bolt +6, 2d10;
- what adds now and then, noted: Rage, Sneak Attack, Telling Cut,
  Calculated Shot, Exploit, Great Weapon and Two-Weapon Fighting, Eldritch
  Spear's range, a Heavy weapon's Disadvantage below 13;
- each class's spell save DC and attack, its own table columns (Rages,
  Focus Points, Favors), senses, every speed, defenses and save advantages;
- weight carried against capacity (a Fighter's kits, 148 lb. of 240), and
  hit points rolled or fixed, from the SRD's tables by Hit Die;
- starting equipment as chosen, A, B or the gold, the kit naming the tools
  picked;
- magic items on the numbers, attuned to three, rarest first: the Atlas of
  Roads and the Inked Wheel take a Revelator 17 to DC 23. Each class's own
  gear comes a rarity
  ahead of the SRD's table: a Chirurgeon's Bonesaw and the Ward from 11,
  the Doctor's Coat at 17; a shield only for the Shield-trained, and no Rod
  for the Chirurgeon. Scott asked for the staggering, the early Bonesaw, the
  shields and no Rod; the rarity ahead and the levels are Code's choice, and can
  be changed freely.

Choices that stand until a rest are offered: the Lionskin's Infiltrator or
Guardian, Fiendish Resilience, and the spellcasting ability a Tiefling's
legacy or Magic Initiate asks. Of 425 choice sentences in 794 class and
subclass features, three a character keeps were missing; one, the
Revelator's First Voyage, had vanished when the book reworded it. The gate
now fails a choice that stands until a rest unless it's offered as its
feature's own. The SRD export adds what the sheet reads: damage types, the
attack rules and spell DC formula, each spell's attack, save, dice, growth
and higher slot, weights, carrying capacity and the attunement limit. Three
soft hyphens from the PDF had kept a Rogue's Shortsword from counting.

**Gates.** Each new builder check was seen failing on the engine before it.
223 class and subclass builds, compared before and after each change, moved
only where intended. QA in headless Chrome: each stage's sheet read on the
local build and live; the attack table and the new form sections at 375 px,
with no horizontal scroll; no errors.

### 7.7.0 — The Reading, Euphonia's front door

**A reading in three acts.** A first visit to /euphonia/ now opens at the
crossroads: four symbols, five dilemmas and a place on the map lead to three
people of 1668, each of a different class, and one of them to a first-session
sheet with Hit Points, a signature trick and what to do on a turn. The rule is
the book's. Across all 180,000 paths every reveal shows three classes, and none
of the 146 people goes unshown.

**Every door on one screen.** Play tonight, Explore the world and I know what I
want stand under the first screen at 1280 and 375 px in all six themes. A return
visit opens where the visitor was, and a reading under way can be picked up.
Links that name something still open it. Back walks all 13 steps.

**Full builds from the book.** All 146 people are level 3 builds the engine reads
with no rule broken, no choice open and no spell short. Underworld and Card Sharp
now reach the builder.

**32 spells back.** The SRD exporter stopped where a class's spell list turned a
page, so Bards, Wizards, Paladins and Clerics were missing 12, 8, 7 and 5. A gate
now holds each list to the spells' own headings, and names the SRD's four
omissions. The eleven Latin faces take ư and ờ for Mường.

### 7.8.0 — Honed: less at once

**The builder starts with four choices.** Name, class, species and background
come first, and the rest opens once those three are made: 53 words where 325
stood, and 745 px of form where there were 2,500. Explanations fold behind Why?.

**Skills and Tools, each option once.** A finished grant folds to its picks,
what the character has isn't offered again, and a long list of tools is a
grouped menu. A full level 3 character's two sections go from 4,408 px to 919 at
1280, and from 8,496 to 1,263 on a phone.

**Chapters open on At a Glance.** Europe opens on 234 words, not 6,068, with each
later section folded under its heading; a place on the map opens the fold that
names it. A reveal card folds its scene and reasons under More (536 words to
229), and the colophon is one paragraph, the rest moved to the Welcome.

**People open the level 3 build.** A person's Character sheet opens the build the
Reading plays, and the book's full-level sheet follows as At full strength. The
placeholder notice moves to the foot of each page. Master b117dd86.

### 7.9.0 — Tuned

**The Butterfly's stray line is gone.** Each trail is a ring of points drawn as
one line, and once it wrapped (1.25 s for the glow, 42 s for the trail, 7.5 s in
the landing preview) the line joined its newest point straight to its oldest,
a chord across the attractor. Each point is now kept twice, so the newest lie
in one unbroken run, and only the slots just written go to the GPU.

**Walker's Strides counts.** The book words one rule two ways, "spell attack
bonus" and "spell attack modifier", and the builder read only the first, so a
Revelator from level 17 lost the Strides' +2 to spell attacks and save DCs that
the PDF sheets give. The builder gate's own expected DC had left it out too.

**Motion reduced means still.** The Quiz's verdict was drawn partway through its
spin, 0.115 of the way, not at its 0.42 rest, and every resize drew another
picture; it is now one still picture. Outside and the Scroll now follow reduced
motion turned on mid-visit, as the other scenes already did.

**No faked small capitals.** The Ottomans theme has none, and its override named
selectors by hand and missed five, the globe's book names among them. One
inherited rule now covers every one, present and future.

**Sharp on any display.** A new pixel ratio at the same window size (a window
taken to a Retina screen) fired nothing, so a scene kept its old resolution: in
Firefox, 1x to 2x now takes Sphere from 1,200 to 2,400 device px. A resize resets
each canvas once, not four times (52 resets to 21 on the landing).

**The globe turns lighter.** The Plenum was drawn on every turn of the globe while
faded out to nothing, 6,240 strokes in an 8 s drag. Script during that drag in
Chrome falls from 76 to 47 ms a second at 1440x900@2 and from 73 to 40 at
390x844@3; frame rates hold at 60 in Chrome and Firefox.

**A 10-second build.** `npm run build` falls from 52 s to 10 s with every gate as
strict: land lookups 8× faster with the same answers at 317,709 points, the
builder's choices settled once, and the two long gates in worker threads. The
browser suite runs files side by side on a Mac, 167 s to 57 s, and in halves on
two machines in CI, 703 s to 278 s for the slower half.

**Gates that can't pass by checking nothing.** The CSS gate fails if it can't read
the title band, and on a rule that says the same thing twice; the counts gate
fails on a file it was told to check that's gone. The builder's level sweep now
asserts every completed build leaves no choice open. And the cleanup the audit
found: dead code, stale comments, duplicates, the deleted STANDARDS.md cited
twelve times, one source for the site's breath.

### 7.9.1 — Tuned, the rest

**The Plenum holds its frame in Firefox.** Its roads, wider than a device pixel,
went through Firefox's slow general stroker and held the p95 frame at 25 ms at
1440x900@2. A wide line is now filled as the outline its stroke covers, which
matches the stroke to the eye (in Chrome 0.04-0.24% of pixels differ, by at most
a quarter step). Firefox's p95 frame falls to 16.7 ms; names' faces and widths,
now worked out once per frame, keep Chrome's script level with before.

**One accent per scene.** Harmonics drew each piece in its scene's accent from a
table of eight hand-copied colours. Each accent now lives once, in
src/scenes/accents.js, read by its scene's code, its stylesheet (as a custom
property) and Harmonics alike; 842 colour declarations measured the same before
and after. The Butterfly's is now its trails' colour as shown, #ffce61.

**The Library ships its books, not its cataloguing.** Edition notes nothing on the
page read, nine flagged for Scott, move to docs/library-catalog.json: 5,775 bytes
off every visit to the Library.

**bard.js** comes from its own repo, pinned to the engine both copies merged into.

### 7.9.2 — The listen pieces play on

**Sound keeps going in a background tab.** Outside and Harmonics suspended their
audio the moment their tab was hidden, so opening a new tab silenced them while a
window laid over them didn't; Apollo played on for ten minutes, and only with
Sunlight on. Scott's call: all three play on, uncapped. Outside's notes were
already timed off the audio clock; Harmonics' oscillators stepped only in the
render loop, which a hidden page doesn't run, so while hidden a timer now steps
them ahead of the audio clock and ramps each voice to where it will be, the
frames taking back over when those ramps have played. One lookahead,
`HIDDEN_LOOKAHEAD` (3 s, two late ticks past a hidden page's once-a-second
timers), serves all three; notes a held-back timer missed are skipped, not played
at once. With the sound off, the context still sleeps in a hidden tab. Orrery's
only sound is a poster's two-second riff, which plays out either way.

**Measured in a hidden tab,** sound on, through an analyser at each output, 40 s
behind a new foreground tab in headless Chrome and a real Firefox window: before,
Outside's and Harmonics' audio clocks stopped at 12.8 s; after, all three ran
to 53 s, Harmonics' level moving through its 0.2 Hz pulse (20 distinct levels in
20 samples) rather than holding a chord. Apollo, hidden for 11.7 minutes, now
sounds at the end as at the start. Harmonics still holds 60 fps in GPU Chrome
and the display's 120 Hz in Firefox, dragged with its sound on, at 1440x900@2
and 390x844@3: script 0.4 ms a frame median in Chrome, as before.

### 7.10.0 — Shelves

**Four shelves, named for what a visitor does.** The landing's grid of fourteen
becomes read, listen, watch and play, each a row of one-size tiles under a
lowercase heading and a hairline. A piece stands on one shelf, by its main way
in: each scene carries a `shelf` in the registry, the shelves and their order
live in one list beside it, and the nav and the tiles both read `shelved()`, so
the nav runs in shelf order too. Every tile has its name under it, which opens
it as the tile does.

**Euphonia gets a tile**, at the head of play, and a place in the nav's play
group in place of its tool slot. It's a link, not a scene: a separate `LINKS`
entry, no overlay. The tile is the globe itself, made by
`scripts/euphonia-tile.mjs` from the built page in a GPU Chrome, cropped to the
mount where a transparent pass measures it (1534px square, brought to 640). "Read
the writing on its own" moves under read; the bottom-left links are gone.

**Rows by CSS alone.** The fit that sized tiles from the window in script, the
per-tile scale and nudge, the seeded drift and their gate are gone. One grid rule
gives every shelf the same columns: the widest shelf's six in a row from 968px
(136px tiles) up to 13rem at 1440, never fewer than two on a phone; measured at
13 widths from 320 to 2560, one row per shelf from 968, no sideways scroll at any.
The counts it needs (15 nav slots, a widest shelf of 6) come from the registry as
custom properties. Butterfly's tile, drawn on bare black, gets a faint disc like
every tile, so it no longer reads as a gap.

**The workbench comes off.** The hour line, "use your sky", the sigils and their
drift, the zone table, Unicode excerpt and verify-bench go; the landing's script
falls from 27,193 to 21,308 bytes (10,218 to 7,807 gzipped), and
`Permissions-Policy` denies geolocation again. What Euphonia used stays and
moves to it: the sun's position and risings (`euphonia.sun.js`), held by
verify-euphonia-map to Horizons and now to the USNO's nine risings and settings
(worst 0.49 min, as before); the Chaldean order, in the Wheel.

**Held.** verify-landing fails on a scene with no shelf, a shelf misspelled or
removed, an empty shelf, a piece twice and a link with no picture, each tried. The
USNO check fails on a sunrise two minutes late, one invented in polar night, one
removed and no file. axe is clean at 1440 and 390. Frames hold 60 in Chrome and a
real Firefox window at 1440x900@2 and 390x844@3, idle and under wheel scrolling:
median gaps 16.7 ms in Chrome (8.3 in Firefox's 120 Hz window), p95 within
16.8 and 9.2, script per frame 1.2-3.0 ms median against 2.0-3.1 before.

### 7.10.1 — Shelves, ready before they're seen

**A correction to 7.10.0.** On the live site the play shelf's quiz and medium
sat empty on a desktop until scrolled to, though 7.10.0 said every preview
starts at once. The tiles scroll inside `#landing`, and the observers measured
their look-ahead from the window, which `#landing`'s edge clips; the old grid
fitted one screen on a desktop, so it never showed there. 7.10.0's desktop
figures were taken with those two never made, 12 of 14 running.

**Both observers now measure in `#landing`.** A preview is made a screen ahead
of its tile, so it is drawn when it scrolls in, and plays only while in view.
All 14 are made on load at 1440x900; a phone makes 13 and leaves medium, two
screens down, until it's near. A browser test holds both and failed on
7.10.0's code at phone and desktop.

**Frames, remeasured with all 14 made.** 60 in Chrome and a real Firefox window
at 1440x900@2 and 390x844@3, idle and under wheel scrolling: script per frame
3.1 ms median on a desktop in Chrome and 2.3 on a phone, against 3.1 and 2.6
for 7.9.1; Firefox 3.0 and 2.0, as before.

### 7.11.0 — Beamline becomes a thing to watch

**The text goes, from the whole project.** Scott: the lines were always the
weakest. The ten station passages and two epigraphs, their labels, reading
panel, jump list and live region leave the scene, and `beamline.text.js` is
deleted. Out of the graph with them: 10 of Harmonics' 64 resonances (all 7
verbatim rows were Beamline pairs, so 54 connotative remain; the rest keep
their ids, so every "row N" a rationale cites still points where it did), the
corpus (3264 to 3244 sentences), the colophon, verify-links, -resonances and
-counts, and `/text/beamline/` (eleven reading pages now; Beamline joins
`TEXT_EXEMPT`). The psyshell page's absent scenes said "two" while `ABSENT`
listed three; it names all four now.

**The rail becomes a network.** The original line, waypoints untouched, is the
trunk; three loops of way-stations branch off it at their own heights, and four
lines climb to summits on the far peaks: 22 nodes, 24 edges, 4,584 units of
rail against the trunk's 788. Branches are laid, not placed: control points
every 42 units (the trunk's own spacing) are lifted until every sample clears
the ground by the trunk's closest pass, 6.48, computed from it. Seating the
summits found a terrain fault: a peak's jag depends on direction all the way
to its centre, so the apex reads 97.9 at the exact centre and 156.9 a hair
west. Each gate now sits above the highest ground under its footprint.

**Traffic.** Seven vessels, each on its own Lévy flight through the graph: a
step crosses junctions, picks a way at random, and ends at a station a third
of the time it passes one, where the vessel rests 2 to 6 seconds while the
station lights. Summits always hold a vessel before it turns back. Each vessel
seeds Life in the cells it passes over, near tier and far, and the ground
grows from where traffic has been. Vessels glow white-hot so they read on
emerald rail.

**Slow change.** A 12-minute cycle, placed by the wall clock so a second visit
lands elsewhere in it, sets Life's pace (0.6x to 1.5x), how long vessels rest
(up to 3x when quiet), and the grid's and sky light's strength (0.8x to 1.2x).
Left alone, the camera climbs 0.3 rad above the opening's ground-level view
and settles back every 150 s, and drifts back to that path over about a
minute after a drag. Under reduced motion the camera holds, vessels arrive by
hops, and the cycle, which moves only light, still runs.

**Cheaper per rail, and the light flows.** All lines are one tube per layer,
three draw calls for the network. The core's liquid-light texture was mapped
around the tube, so its "flow" turned in place; it now runs along the rail.
Stations share their geometry, vessels share theirs, and one glow texture
serves every halo sprite and point cloud, where each made its own.

**Held.** Every gate the text touched failed first and was answered: the
corpus count, psyshell's ABSENT, the text-page exemption, the page style's CSP
hash, the stated page count. The line layer throws if a branch can't clear the
ground, and did, on the summit fault above. axe is clean at 1440 and 390; four
close-and-reopen cycles leave the same canvases and contexts as 7.10.1.
Frames hold 60 at 1440x900@2 and 390x844@3, idle, orbiting and zooming: Chrome
16.7 ms median gaps, p95 within 16.8, script 1.0-1.1 ms median against
0.5-1.0 before; Firefox's 120 Hz window 8.3 ms median, p95 within 9.8 against
9.0. On the landing, with Firefox timers at full precision, the new tile costs
nothing measurable (idle 5.4-5.7 ms against 5.3-5.6). Scrolling is 0.5 ms
dearer, and the old scene moved to the watch shelf alone is as dear: the tile's
new row, not the scene.

### 7.11.1 — Beamline, grown from the original

**A correction to 7.11.0.** Its network went live before Scott had seen it,
and it wasn't Beamline: loops crossing at random, four summit lines jabbing
at the sky, a camera that rose until the fog turned the ground into an even
green, and vessels that were hard to find. Scott: "this ain't it." 7.11.1
starts again from the original scene with only the text taken out (a pure
deletion: 318 lines out, 7 changed, nothing added), and grows it in the
original's own language. 7.11.0's removal of the text from the rest of the
site stands.

**Two spurs, and no more.** Each leaves a trunk station along the trunk's own
heading for 40 units, so it branches at a shallow angle, then sweeps wide at
the trunk's low heights to a gate of its own: one off the mountain station S3
to the southeast (295 units), one off S5 to the north around the ridge
(315). Each turns no tighter than 1.6° per unit (the trunk's sharpest is
6.9), clears the ground by at least 8.7 (the trunk's own closest pass is
6.48), and reaches no farther from the orbit's centre than the trunk does
(240), so the camera, fitted to the trunk, never flies through one. A third
line inside that reach could only hook, so there isn't one.

**Traffic.** Five vessels, each on its own Lévy flight: a way chosen at random
at a junction, back along the rail from a gate. A vessel passing a station
calls a third of the time and rests 2 to 6 seconds while the station lights;
over 30 seconds they rested 24% of the time, on all three lines. Each seeds
Life in the cells it passes over, and the ground grows from there.

**A slow cycle.** Twelve minutes, placed by the wall clock, so a second visit
lands elsewhere in it: quiet stretches hold vessels up to three times longer
and run Life at 0.4x the busiest pace. It moves no light; the night is the
original's.

**The same cost as the original.** The additions first measured about 0.5 ms
more script per frame in Chrome, and splitting the frame showed it was draw
calls (41 to 76-80), not the scene's logic (0.1-0.2 ms) and not the five
vessel lights (one light or five measured the same). All sixteen stations now
draw as two instanced meshes, each instance carrying its own glow into the
emissive exactly as `emissiveIntensity` did; each gate's three crystals are
one mesh; and every line's rail is one mesh per layer, the liquid light's
per-line repeat baked into its UVs. 38-42 draw calls against the original's
41, and 2x crops match the original's.

**Held.** Every build gate, the unit tests, axe clean at 1440 and 390, the
same canvases and contexts across four close-and-reopen cycles. Frames hold 60
at 1440x900@2 and 390x844@3, idle, orbiting and zooming: Chrome 16.7 ms median
gaps, p95 within 16.8, script 1.2-1.8 ms median against the original's 1.3-1.6
in the same runs; Firefox's 120 Hz window 8.3 ms, p95 within 10.2, the same as
the original.

### 7.11.2 — The builder keeps up

**A subclass leaves with its level.** Taking a College of Lore Bard below level
3 left the subclass on the sheet and in its (disabled) menu, with a complaint
under it. The engine now gives a class no subclass below the level that grants
one; the pick waits in the form and comes back with the level.

**Retyping a level no longer stops the builder.** Clearing the level field
(level 0 for a moment) or typing past 20 read a class table row that isn't
there, and every later edit threw until reload. The engine still says what's
wrong, then builds at the nearest level the class has.

**A full choice greys out the rest.** Skills, tools, Expertise, Beast forms,
spellbooks and spells now disable their unticked boxes once the count is met,
as weapon masteries did; cantrips and spells each to their own count. One
helper, `capped`, does it for all of them, mastery included.

**Held.** A browser test types a Bard 3 down to 2 and back as a person does,
and fails without either fix (the subclass stays; the `Cantrips` error
returns); another ticks a Rogue's fourth skill and fills a Bard's cantrips, and
fails with the helper switched off.

### 7.11.3 — The sheet on paper

**The builder prints as a character sheet.** In print, the sheet is set the way
the book's own pregen sheets are: who they are, the six abilities in boxes
(modifier large, score and save under it), the fight's numbers in boxes with
the attacks, the skills in three columns, then every section in two columns at
9 pt, folds open without their markers, short sections kept whole. It is the
screen sheet's own markup restyled for paper, so the two can't drift. A level
20 Revelator prints on 12 pages, from 26 in Chrome and 31 in Firefox.

**No blank first page in Firefox.** The page around the builder is a grid on
screen; Firefox moved the whole sheet, a grid item it couldn't split, to page
2. In print it is a plain block.

**Held.** A print test checks that no ancestor of the sheet is a grid or flex
box, the page-one order, open folds without markers, and text at the sheet's
size; four of its checks fail against the old print styles. The browser tests'
connections now attach only to their own context's pages: a connection
attached to every page cleared other tests' emulated media when it detached,
which reset this test's print medium in two of two full runs, and none of two
since.

### 7.12.0 — An essay

**"AI, Creativity, and Artistic Discernment" is at
`/text/ai-creativity-discernment/`.** Scott's essay, title, byline and twelve
paragraphs, built by `prerender` into the reading pages' own document: one
h1, the byline under it, the 40rem column (48 characters a line at 390 wide,
78 at 1440), then links to "How Euphonia Is Made" and to Euphonia. The
colophon links to it under Essays; the landing and the shelves don't.

**The markdown is the source.** `src/essays/ai-creativity-discernment.md` is
the approved file byte for byte (sha256 `5ce47530…`). `scripts/essays.js`
reads its exact shape (a title, an italic byline, plain paragraphs) and throws
on any other markup, so nothing reaches the page half-converted. The page and
the colophon's link both take the title from it, the colophon through
`virtual:essays`. The count gate now counts essays among the prerendered
pages, and caught `.htaccess` still saying eleven.

**Held.** A browser test puts the markdown back together from the rendered
page and compares it byte for byte, then runs axe on the whole document at 390
and 1440, preferring light and dark (the reading pages have one theme, so both
must pass). The colophon test finds the link by its title. Each check failed
when broken: a dropped "?", a second h1, a missing `lang`, the link pointed
elsewhere.

### 7.12.1 — Euphonia's second build

**The book's 2026-12-01 fix pass and the 2026-12-02 releases are on the site**
(master `fdcfb3f3`): about 1,570 edits across every book, the sim queue's 61,
the College of Grace's The Cut Direct, the Mesoamerica section, the Orang Laut
back in Mutapa's new-border hook, and the four Reading builds the new Courtier
rules asked for.

**The builder reads what the fix pass reworded.** An attunement that lists a
class's subclasses ("a Sorcerer of the Earth, Fire, Frost, Kinetic, Light or
Storm Origin"), class gear that "arrives one step early", Soul's Journey's "one
Revelation you know, of your choice, counts as walked", and a defense said
with "you also" (Miasma's Poison resistance; the Counsellor's 18th-level
Charmed immunity, in the book all along and missed until now). The Cordon's
"unless you have the Incapacitated condition, each Friendly creature … has
Advantage" no longer gives the Plague Doctor that Advantage. Each new reading
refuses a wording it can't place, tried with a wrong Origin and a gear line
that names no step. The effects ledger took 14 changes, each checked against
the book: the seven Counsellors' immunity, two renamed Courtier features, and
Verse's The Boards giving The Stage.

**The ribbon's Georgian is კეთილხმოვანება**, euphony, cited from the Margaliti
English–Georgian dictionary, in place of Chubinov's მეხმეობა (harmony): Scott's
choice or Chat's, the record doesn't say which, noted on the entry, as the
file's rule now allows. The faces were cut again for its six new letters and the
fix pass's text.

### 7.12.2 — The Danae's fifth warp

**The book's release 2026-12-02d is on the site** (master `f6653812`), the
second built on the Mac. The Danae's Warps column reads 5 at 3rd and 4th
level (it was 4), where the sims put the class 17–20% weak, so the builder's
table and Tilde Zorzut's Venice sheet carry the fifth warp. The Circle of
Shapers' What Stands now protects the Druid too while a shaping stands; that's
a condition, not a standing defense, so the builder's effects ledger is
unchanged, and its gate agrees. The Adder Stone's flavor line is italic on
Hywel Bowen's sheet, as the book sets it.

### 7.13.0 — Shallow waters

**Scott's site pass (2026-12-02), all but the Reading's own character**,
which waits on the recipe Chat is writing into the book. Scott asked for more
polish on the builder; the design is Code's choice, from Chat's suggestions, and
can be changed freely.

**The builder reads as chapters.** Each step is a numbered card, the one in
hand framed in the theme's colour under its ornament band; class and species
are cards with the book's own line and their facts (primary ability, Hit
Point Die, subclasses; creature type, size, speed); a rail of chapters, each
marked done or to do, stands beside the build from 1200 px; the sheet draws
the theme's rule under what a choice changed (CSS only, never under reduced
motion or paused motion). A skeleton of the opening chapters replaces
"Loading the rules…". Print is unchanged: every element's box identical in
all six themes, before and after. 60 fps in Chrome and Firefox at
1440x900@2 and 390x844@3, with no script per frame.

**The Books tab is a shelf of the real books**: each one's cover, its PDF's
first page drawn by `scripts/euphonia-covers.mjs`, over its line, its page
count and size (read from the PDF on Drive, held by verify-euphonia) and
where to read it. Seven covers, 76 kB of AVIF.

**A region's chapter opens on its story**: At a Glance, with the one thing to
remember, then Playing Here. Its places, already on the map, fold last under
"Places on the map (N)"; India's used to open the panel with 19 links.

**The globe's names give way.** A lesser name that would cover a greater one
steps out of sight until there's room, instead of stacking over it; one comes
back only with half an em clear, and among equals the one standing keeps its
place. On the whole globe the Cape's and Mutapa's names no longer pile up.
Quick toggles while dragging fell from 43 to 1 in Firefox on the desktop
globe; frame rates are main's.

**The Plenum for everyone**, not only once a Revelator is in view. **The bar
speaks in one voice**, its buttons in the links' small capitals, a pressed
one ruled under. **The licences fold behind a Licence line**, opened by
their address and by a print; the sheets carry them open.

### 7.14.0 — A character of your own

**The Reading's reveal leads with your own level 1 character**, built from
your answers by the book's five steps (Your Own Character, release
2026-12-02f): class, background, people, scores, then every choice the
builder's engine still asks, answered from the book's defaults until it asks
nothing more. "Make it yours" opens it in the builder; the book's three
people follow under "Others on your road." All 19 classes x 9 Hearts x
every species, and every people, build with nothing open and no proficiency
from two sources; the book's samples (Alvise, Tendai, Chuqui) are held.

**A reading asks five of the twelve dilemmas**, and a retake asks five the
last one didn't. A level 1 Sorcerer no longer asks for an option its class
gives only later.

**A phone's bar never runs past the screen.** With the Books tab, four tabs
and Menu outgrew a 375 px row: Menu ran 6 px over in Letters and 11 px in
Hindustan, and the page scrolled sideways. "The Reading" goes compact as the
other tabs do, and Menu takes a row of its own where a face is too wide; a
test holds all six themes at both widths. The Setting's cover is redrawn
from the new book.

### 7.14.1 — Where the axis meets

**The Middle World joins the Plenum.** The axis ends at two branch points,
where the real cores of the patches beside it in the table begin; the
Plenum drew those cores only as mesh lines, so the axis read as two bars
stopping in empty space. The four now carry the axis's ink as hairlines.
60 fps in Chrome and Firefox at 1440x900@2 and 390x844@3, frame gaps and
script work the same as 7.14.0.

**The bar's words share one baseline.** Its buttons, theme list and links
were centred as boxes of different heights, which set their words up to
5 px apart (Hindustan); a test holds all six themes.

### 7.14.2 — Anticipate

**Release 2026-12-02h.** The Counsellor's Anticipate no longer takes a
Reaction: the creature you Observe has your computation die taken from its
first hit before your next turn, and Sidestep keeps the Reaction. The
builder's Counsellor sheets and Bettina's pregen read it from the export.
The Classes' and A First Look's covers are redrawn from the new books.

### 7.14.3 — Back again

**Back returns to the scene you left.** Leaving a scene for a /text/ page
disposed it, as it should, but a page restored from the back/forward cache
came back with its overlay open and empty: Orrery 6 children to 0, Quiz 8
to 0. The scene is now built again from the URL on restore; both measure
6 and 8 after Back in Chrome.

**A URL change of our own is recognised as ours.** The guard against
re-entering a scene on its own hash change was a flag cleared before the
event fired (measured in Chrome: false at the event), so each push ran the
scene's open logic twice. The guard now matches the hash pushed.

**Butterfly, Harmonics and Beamline follow reduced motion when it changes**,
as the other 11 scenes do, not only at load. Switched on mid-scene, Butterfly
and Harmonics now hold still, and Beamline changes 7 of 20 frames 50 ms
apart, as when reduced motion is on from the start, where it was 20.
60 fps in Chrome and Firefox at 1440x900@2 and 390x844@3 for all three,
frame gaps and script work the same as 7.14.2.

**The gates read only the project's files.** Five gates listed their
folders from disk and so checked iCloud's conflict copies, two of them a
stale styles/euphonia.css; they now list through git, tracked or new, never
ignored. A planted copy fails the old gate and passes the new; a new sheet
is still caught; a test holds it. A drag also ends on touchcancel, and the
orientation timer that could outlive its scene is gone.

### 7.14.4 — The Holy See

**Release 2026-12-06.** The Setting's Powers and Factions gains the Holy
See, Rome as a court among courts, and the State of the World's Rome line
now points to it. At the Table's excommunication closes every door that
church has licensed. The Venice Job's Holy Office remembers the 1606
interdict, and the book runs to 22 pages from 21. Both covers are redrawn
from the new books on Drive; the borders moved only their book hash.

### 7.14.5 — The landing starts lighter

**The landing's worst stall is a third of what it was.** Safari's Timelines
showed the tiles black for over two seconds on load, the page loaded at
3.1 s and the CPU reached 92%, while every preview was made at once. The
largest single cost was psyshell's web: each of its rounds joining the
web's 218 pieces searched every point's twelve nearest again, though the
points never move. They are found once now, and the web comes out byte for
byte the same (143 ms in Node, 42 now). Previews are also made one at a
time, nearest tile first, each after the page has painted the last. The
longest frame while the landing starts, in Chrome at 1440x900@2: 250 ms to
83 (733 to 250 with the CPU slowed fourfold); at 390x844@3, 183 to 83. In
Firefox: 517 to 108 and 318 to 100. Every tile is drawn sooner, and once
running the previews hold their frame rate as before (16.7 ms in Chrome,
8.3 ms in Firefox on this 120 Hz display).

### 7.14.6 — One context for the landing

**Safari no longer blanks landing tiles after a few scenes.** Safari allows a
page 16 WebGL contexts and goes on counting a released one until it is
collected, and the landing held ten, one per preview. After about six scene
visits Safari began dropping the oldest, and tiles came back blank: in
Playwright's WebKit at 390x844@3, 3 runs in 5 on the live site, and 8 in 8
against the old build locally (20 visits each), losing a tile every time.
Every three.js preview now draws through one shared renderer
(`src/utils/sceneRenderer.js`), each in its corner of the shared buffer,
copied clipped onto its own tile; Apollo keeps its own WebGL2 context, since
drawn in 2D its preview cost Firefox 0.9 ms more a frame. The landing holds
2 contexts, not 10, and the same runs came out clean 8 in 8 at 20 visits and
8 in 8 at 30. A lost shared context is replaced and the tiles draw on
(forced in Chrome). Psyshell, sphere and butterfly draw pixel for pixel as
before; the rest match by eye. The longest frame while the landing starts,
Chrome at 1440x900@2: 150 ms to 67. Once running, Chrome's script per frame
3.3 ms to 3.0, Firefox's 2.92 to 3.02; at 390x844@3 unchanged. All nine
scenes, dragged open, hold 16.7 ms in both, as before. A browser test counts
the landing's contexts and fails on the old build (9 where 1 is right).

### 7.14.7 — Conflict copies stay out of the build

**The scene loader skips iCloud's "name 2.js" copies.** Its glob took every
`.js` in a scene's folder, so a conflict copy was built too: while 7.14.6 was
measured, copies importing a module the checkout didn't yet hold failed the
build. A planted broken `sphere 2.js` fails the build without the guard and
passes with it. A backstop only: the copies come from the checkout living in
iCloud, and CI builds from git, which never has them.

**One correction to 7.14.6.** After the forced context loss all nine shared
previews drew on, 30 draws each in 500 ms, library among them; it only looked
still because its preview shelf doesn't move.

### 7.14.8 — Euphonia names its release

**The pin carries the book's release tag.** `euphonia.release.json` now
names `release-2026-12-09` beside its master (`27be55ca`), read from the
`release` stamp the book's `tools/tag.py` writes. The pin no longer depends
on the old `check:bookcheck` stamp. `verify-euphonia` compares the tag as
well as the master, and fails on an untagged pin.

**The live site says which release it holds.** The build emits
`/euphonia/release.json` (`{tag, sha256}`), so the book's `endcheck.py` can
fail when GitHub, Drive and the site disagree. Before this the data shipped
only under hashed names, and nothing outside could ask. The banned-names
rules now come from the book's `names.json` and say so in a `from` line. No
exported content changed: all 15 data files differ only in that provenance.

### 7.14.9 — Euphonia from the one checkout

**The book comes from one checkout.** Euphonia is no longer installed into
`~/Documents/euphonia` and `~/Documents/class-kit`. The site exports from the
book's checkout at `~/Code/euphonia` (`euphonia:refresh` finds class-kit
there), on the commit that holds the release and its Drive stamps. This pins
`release-2026-12-09b`, the first release built that way. Its master is
`27be55ca`, unchanged, so the export is too: only the pin moved.

**The pin names the book's commit, and the release is read through git.**
In a working checkout, the files beside the master change with every edit.
So `euphonia.release.json` now carries the commit as well as the tag, and
`verify-euphonia`, `euphonia-covers` and the tongues gate read that commit's
stamps, PDFs and master with `git show` (`bookFile` in
`scripts/euphonia-release.mjs`). A pin without a commit fails. The warning
that fired on any edit of the master now fires only when the book has
released past the pin. Seen failing first: pinning an older commit fails the
gate, and a corrupt working `build-stamps.json` doesn't touch it.

### 7.14.10 — Euphonia's pin asks first

**`/euphonia/release.json` is no longer cached for two days.** It is the one
JSON the build doesn't hash, and it fell to DreamHost's default
`max-age=172800`. A cache on the way served the previous release's tag after
the 7.14.9 deploy. `.htaccess` now gives unhashed JSON the scripts'
`max-age=0, must-revalidate`; hashed JSON keeps its year by the rule after.
The book's `endcheck.py` also fetches it with a query no cache has seen.

**This pins `release-2026-12-09c`.** The book's exporter (v46) no longer
writes the master's file time, so an unchanged book exports byte-identical
data. Its master is `27be55ca`, unchanged. All 15 data files differ only in
provenance: `modified` gone, `exporter_version` 46.

### 7.14.11 — Where a link lands, it stays

**A fold or a mention the panel jumps to stays put when the fonts arrive.**
The panel placed it once, measured in whatever face the text had then. The
page's faces swap in (`font-display: swap`), and one arriving after the
placing reflowed the text above it. On a phone the fold drifted from 118 px
under the bar (Letters) to 350 px down the panel (Hindustan), and a mention
from 12 to 530 px off the middle. `placeAndKeep` in `euphonia.map.js` places
again once the faces that layout asked for are in (`document.fonts.ready`),
unless the reader has taken the panel since. Two new tests hold the faces
back until the jump lands, in every theme at both sizes. On the old code they
failed 10 of 12 (folds) and 12 of 12 (mentions); now every case passes. This
is what `globe-people`'s `clearOfBar` check had caught, now and then, on a
slow run. Two other cures were tried and measured: waiting for the panel's
slide, and `overflow-anchor` on the bar. Neither held the fold.

**Three more tests wait for what they read.** The builder test reads the
address from the page, not Puppeteer's copy. Axe checks a panel page once the
panel is still. The Reading test waits for the clicked step to go.

**The site stores no path to the book.** The exports' `provenance.master`
and the pin's `master` held a machine path that changed with every release
worktree. The scripts now find the book from one setting, `EUPHONIA_REPO`
(default `~/Code/euphonia`), and read the pinned commit through git. The
exporter (v47) records the release instead: tag, commit and the master's
sha256. The gate requires them and fails an export from another commit than
the pin. Where the book is on this machine, it also fails a pin the book
doesn't hold.

**This pins `release-2026-12-10`.** The export ran from the release worktree,
and is byte-identical to one from the checkout at the same commit (16 data
files, 194 sheets). Master `27be55ca`, unchanged.

### 7.14.12 — A class's gear is its chapter's

**This pins `release-2026-12-10c`,** the book after the cold read of
2026-12-10: Chat's six rounds, and Stage 6, the repeated-prose pass, which cut
544 words. Master `f93ccde4`. Tseren Dorji is now Sodnom, and his sheet moves
to `people_sodnom.html`. The covers are redrawn (7 at 416 px, 76.3 kB). The
borders' geometry is unchanged, checked byte for byte against the last
drawing; only the master they name moved.

**Class gear is every magic item a class's chapter carries,** as The
Classes' introduction now words it. The rule used to give only the chapter's
items rarer than the table's, plus the ones under a heading "for the DM". The
cold read renamed that heading "Physician Magic Items", and the Ward then went
to three Physicians without Shield training while the Combat Medic lost it.
Now a subclass's item goes only to that subclass and a family's only to a
subclass it has a member for. Each comes one rarity ahead of the table, in the
rarest it comes in by then. The table's slots take nothing from the
character's own chapters. Class gear at level 20, one build per class: the
Revelator 3 → 8, the Counsellor 0 → 6, each SRD class 0 → 1 or 2. The Ward
is with the Combat Medic and the Chirurgeon again. The Physicians' Repeating
Crossbow is gone, because the Keepsake now takes the last Attunement.

**The builder reads the Lionskin's models as Lioness and Lion,** the book's
new names for Infiltrator and Guardian. Tonderai Shumba's Reading build names
the Lion. The gate's three model checks use the new names.

**A subclass named exactly is that subclass** (from 3de7230): "Doctor"
no longer matches "Plague Doctor".

### 7.14.13 — A finger on the globe turns it every way

**On a phone, one finger turns the globe up and down as well as across.**
Since f111968 the disc let the browser take any vertical swipe
(`touch-action: pan-y`), so the page could scroll past a globe that nearly
fills the screen. That left a finger only the sideways turn: any swipe
steeper than about 45° scrolled the page, after 2 or 3 moves of the globe.
Now a touch that lands on the globe is held there (`preventDefault` on
`touchstart`, where the globe's own hit test finds the globe), and one that
lands beside it, on the mount, the dark around it or the page below, still
scrolls. A region's name keeps its tap.

**The listener is on the disc, not the canvas.** Chrome's compositor can't see
a touch listener on the canvas through the layers drawn over it (the names,
a GL layer). It sends the touch uncancelable, so the hold silently fails. This
was reproduced on a bare page: the same canvas, hit-tested by the
compositor, holds only without composited layers over it.

**Measured at 390×844 at 3x in GPU Chrome, with real touch input**
(`Input.synthesizeScrollGesture`). On the live 7.14.12, swipes up, down, 30°
off vertical and at 45° scrolled the page 119 to 152 px. Now each holds the
page at 0 and turns the globe. Sideways, a pinch, and a swipe beside the globe
or on the text below behave as before.
A vertical drag runs at a median of 16.7 ms a frame, p95 16.7 ms, with
2.4 ms of script, the same as a sideways one.

**`globe-touch.test.js`** swipes up, down, aslant and across on the globe,
and up beside it, on a phone. It fails without the fix on the three
vertical-ish swipes. It swipes with touch events, not Chrome's synthesized
gesture: on CI's Linux, that gesture never scrolls the page, so a check that
the page held still would pass there without testing anything. The swipe
beside the globe is the control that proves the page can scroll.

### 7.14.14 — The crossroads comes with the page

**A first visit sees the crossroads with the page, not after the whole
Reading.** The door sends a first visit to the Reading, and its stage showed
"Opening the reading…" until all of `euphonia.reading.json` had arrived
(681 kB, 137 kB gzipped: the whole roster and every build). The first screen
uses about 1 kB of it. That file waited at the end of a chain: the entry, then
`euphonia.reading.ui.js` (44 kB), then a 124-byte chunk that held only the
file's address (the lazy `import.meta.glob`), then the file. The globe's
305 kB of world and borders downloaded beside it, all for a panel the visitor
can't see.

**Three changes.** The page now carries the crossroads, its title and its
line, drawn at build time from the same file and the same
`crossroadsSvg` that `start()` draws. The buttons arrive with the file. The
tabs fetch the file beside the Reading's code, not after it, and the address
is inlined (an eager glob), so the 124-byte chunk is gone. When the script
draws the start screen again it doesn't fade the crossroads in a second time
(`.r-stage.is-still`, cleared at the first step).

**Measured in a fresh headless Chrome profile, median of 3.** The
measurement is the first frame with the crossroads on screen, before → after.
On a slow phone (390×844 at 3x, 1.6 Mbps, 150 ms, CPU 4x) it fell from
5749 → 2096 ms. On a slow desktop (1440×900 at 2x, same line) it fell from
5887 → 2065 ms. Unthrottled, phone went 171 → 92 ms and desktop 278 → 92 ms.
The live 7.14.13 measured 6084 ms on the slow phone, against 5749 locally.
The crossroads now comes as soon as the page and its entry script have
arrived. On the slow line the buttons follow at 5.3 s, behind the Reading's
file and the hidden globe's downloads. The page grew 850 bytes gzipped.

**Two browser tests in `reading.test.js`, on a phone and a desktop.** One
holds the Reading's file back and expects the crossroads with its title, no
buttons, and nothing for axe. The other lets the file load and expects the script's crossroads,
title and line to match the page's, with no animation on the art. Both fail
on 7.14.13. The second also fails with only the CSS guard removed.

### 7.14.15 — The globe waits for the Reading

**On a visit that opens on the Reading, the globe starts once the Reading has
drawn.** Until now `euphonia.map.js` started itself as the page loaded, behind
a hidden tab. Its world and borders (305 kB) shared a slow line with the
Reading's file. On the slow phone, its 340 ms parse then landed 90 ms after
the buttons appeared. Now the tabs start the globe: at once for any other
tab, and for the Reading once its first screen is drawn, or as soon as the
Globe tab is opened, whichever comes first.

**One who skipped the stranger meets the plain questions from the first
paint.** The page carries both openings. Before the Reading's panel first
shows, the tabs read the Reading's own memory (`framed()` in
`euphonia.door.js`, beside `KEPT`, now its one source) and show that reader's
opening. On 7.14.14 the stranger was on screen for every frame until the
file arrived. The page grew 113 bytes (gzip -9), all of it text, with nothing
added to the Reading's screen.

**Measured in a fresh headless Chrome profile, local build, median of 3, on
the slow line** (1.6 Mbps, 150 ms, CPU 4x), before → after:
- The Reading's buttons on the phone (390×844 at 3x): 5290 → 3856 ms.
- The buttons on the desktop (1440×900 at 2x): 5291 → 4122 ms. An
  interleaved rerun gave 5146 → 3951 ms.
- The plain questions' buttons on the phone: 5311 → 3759 ms, and frames
  showing the stranger first went from all of them to none.
- The crossroads is unchanged, about 2065 ms on both.
- Opening the Globe tab as soon as the crossroads shows, the click to a drawn
  globe took 3739 → 3663 ms on the phone and 3641 → 3653 ms on the desktop,
  no change. The globe was still downloading then either way.
- The globe's parse task is still 340 ms, and now runs about 1.7 s after the
  buttons appear.

**Four browser tests in `reading.test.js`, each on a phone and a desktop.**
- With the Reading's file held back, the globe's world isn't asked for once
  the Reading's code has come, and the Globe tab still draws it.
- Once the Reading has drawn, the world is asked for.
- A plain reader never sees the stranger: rAF counts the frames that show it,
  and none may.
- A plain reader sees the plain title, with the Reading's file held back.

All four fail on 7.14.14: the world is asked for at once, the stranger shows
for 4 frames, and its art stands 156 px tall.

### 7.14.16 — The address is the page and its tab

**The builder no longer writes the character into the address.** Every change
used to rewrite `?c=…`, a base64 trail of 1292 characters for a typical
Reading build, up to 2045, and 2783 for a level 20 Revelator. The build on the
screen is now kept on the device, beside the saved characters
(`shown` in `euphonia.saves.js`), so a reload, the map and the saved list all
find it there. The theme picker no longer adds `?theme=…`; it already kept the
choice in storage.

**Links still bring what they carry.** A character's link (`?c=`), a person's
from the People page (`?person=`) and a theme's (`?theme=`) open as before.
`euphonia.address.js` reads them once as the page opens, the builder and the
door read that copy, and the address goes back to `/euphonia/` and its tab.
A theme a link names becomes the reader's theme, so a reload keeps it.

**Sharing is a button,** "Copy a link to this character", in place of the note
saying the address held the character. It copies the same link the address
used to carry: the build, never its play. Where the clipboard refuses, it
shows the link to copy by hand. A browser that can't save is told to copy a
link, not to keep the address.

**`address.test.js`,** five browser tests:
- a character's link opens it, the address comes out `/euphonia/#builder`,
  and a reload keeps it;
- an edit keeps the build on the device and out of the address;
- a person's link opens their build;
- a theme's link opens in it and keeps it;
- the copied link opens the same build.

All five fail on 7.14.15. The builder's flow tests read the build from the
page's storage, through the page's own saves.

### 7.14.17 — Level 20, true orbits, and fonts that arrive

Seven faults a visitor could meet, from a review of the whole site.

**The builder reads the features that raise scores.** Primal Champion, Body
and Mind and the Counsellor's Checkmate say "Your … scores increase by N, to
a maximum of M", and the engine never read the sentence. The review's level 20
Barbarian goes from Strength 16, Constitution 14 and 185 Hit Points to 20, 18
and 225. The builder's gate expected the 185, so it agreed with the mistake;
it now counts hit points at the Constitution the character has. The recorded
effects changed for 13 builds, all of them those three classes.

**A recut font has a new address.** Fonts are cached for a year, and
Euphonia's are recut under the same names, so an earlier visitor kept the old
letters. The build now puts each one's content hash in its address
(`?v=0a19c582`), all 33 of them.

**Orbiter's satellites keep to their rings.** They turned about the wrong
axis, and the ring tumbled with them: over 500 simulated orbits the median
strayed 42° from its first plane, the worst 87°. Both are 0 now. The random
start around each orbit was about the wrong axis too.

**Apollo's Sunlight strikes its lines without sound.** It kept time by the
audio clock even when the browser held the audio suspended, as it does on a
direct link until the first click, and nothing was struck. It keeps that clock
only while it runs.

**An address that can't be decoded** (`/#%`) stopped the page's script partway:
no colophon, no Back, no skip link. It opens the landing now.

**Five character sheets say "Hit Point" where they mean one**: "+40 Hit Point
maximum", not "Hit Points". The book's sheet engine made every one plural; the
fix is there (euphonia 6c777560), and no other sheet on the site changed.

**The flaky globe test** was the test's fault. When the faces arrive, the text
carries a placed mention 6.5 px off and the panel glides it back, starting
three or four frames later; the test took ten still frames for arrival, which
a slow machine can pass before the glide begins. It now waits for the mention
to reach the middle and stay. With the glide taken out of the page, all 12
cases fail.

**Tests:** `score-increases.test.js` (four) and `scenes.test.js` (three: the
address on a phone and a desktop, and Sunlight). All seven fail on 7.14.16.

**Orbiter and Apollo, dragged or struck for 6 s,** before → after, at
1440×900 at 2x and 390×844 at 3x: Chrome holds a 16.7 ms median gap and at
most 16.8 ms at p95 in both. Firefox, on a 120 Hz screen, holds 8.3 ms; its
p95 went from 8.5 to 8.4 and 9.1 to 8.5 ms in Orbiter, and from 16.7 to 8.4
and 8.3 ms in Apollo. Script work stays at or under 2 ms a frame at p95.

### 7.14.18 — Quick Backs, a globe that survives a reset, and less motion

The rest of the 2026-12-12 review, all but the matters of taste.

**Back and Forward pressed faster than the crossfade all count.** Anything
during its 600 ms was dropped, so two Backs 150 ms apart left the first scene
open under the gallery's address. The page now follows the address once it is
free. A click during the fade is still ignored.

**The globe survives losing its graphics context.** A GPU reset left a white
page until a reload. It draws in 2D meanwhile, and in WebGL again, relief and
all, when the browser gives the context back.

**Reduced motion reaches four more places.** Sphere's and Orbiter's panels
slid for half a second. Changing sides, they, Harmonics' and Library's waited
out a slide that wasn't there: the wait is now read from the stylesheet when
it's needed, in one function, where three had typed 500 ms. Apollo's tile
keeps the sun's lines and leaves them unstruck.

**The Orrery's story opens by its address** (`/#orrery/1`), so Harmonics' link
to it arrives at the story. On a touch screen a tap is no longer spent asking
to lock a pointer, which an Android browser offers and a phone hasn't got.
Checked in Chrome's phone emulation, not on an Android phone.

**The builder:** a level of 2.5 froze it, and is built as 2 and questioned. A
class removed takes its Hit Die rolls out of the save and the link. A score's
modifier is one function, which the SRD gate holds to the table; the gate held
a copy of its own.

**The map's day is Greenwich's, as its hour was.** It mixed the reader's date
with the UT hour, so an evening in Los Angeles ran 24 hours behind. **The
Reading's tab** comes back to its step with the step's address.

**Butterfly drifts at one speed on any screen:** its turn and its jitter ran
by the frame, twice as fast at 120 Hz. Its jitter no longer starts again under
a hand still holding it. **Beamline's stations** stand on the route's own
waypoints, measured along it; a typed list had them up to 0.25 units off.

**The sheets are dark to the window's edge** in dark mode, where the page
outside the column stayed light, and a proficient save has the skills' ●, not
colour alone.

**Gates:** where one gate fails a build, its message is the last; a slower
gate's could replace it. The map gate says what it checks: that the coasts name
their Natural Earth sources, not that they hold to them.

**Frame loops** make fewer objects: the Orrery, Outside, Psyshell and Apollo
reuse theirs, and Sphere writes a label's opacity only when it changes.
Psyshell stops rewriting its levels once motion is reduced.

**Tests:** new `globe-sources.test.js` and `class-levels.test.js`, and more in
`scenes.test.js` and `reading.test.js`. Twelve of their cases fail on 7.14.17.
The module sheets' axe test found its sheet by an exact class attribute, which
the new save mark changed; it matches the class now.

**The globe and the ten scenes changed, under a moving pointer for 6 s,** at
1440×900 at 2x and 390×844 at 3x: Chrome holds a 16.7 ms median gap and at
most 16.8 ms at p95. Firefox, on a 120 Hz screen, holds 8.3 ms, and at most
16.7 ms at p95 on a Mac busy with other work. Scroll, not changed here, misses
in Firefox at 1440×900: 33 to 42 ms at p95 while it scrolls, on 7.14.17 too.

### 7.14.19 — The Orrery's rings are its orbits

**The planets stay on their rings.** They already moved on true ellipses, but
the rings were circles: Mercury ran from 0.69 to 1.05 on a ring of 0.87. Each
ring is now its planet's own ellipse with the mast, the Sun, at the focus, and
ring and planet read one function (`orrery.orbit.js`). Pluto's crosses
Neptune's, as it does. The bolts, the arms and what you bump into follow.

**The rings are rounder.** They had 20 flat sides, which alone left Pluto
0.068 off its path, over three times the tube's radius. The number of sides now
comes from the tube: never more than half its radius off the orbit.

**Tests:** `orrery-orbit.test.js` walks a planet round and measures its
distance from the metal. It fails on the 20-sided rings.

**Frame rates,** at 1440×900 at 2x and 390×844 at 3x: Chrome holds a 16.7 ms
median gap, 16.8 ms at p95; Firefox, on a 120 Hz screen, 8.3 and 9.0 ms.
Script time matches 7.14.18's.

### 7.14.20 — The Theater says its headings

**A screen reader hears where each scene is.** The heading was written to the
live region and overwritten in the same step by the intermission card, at 15
of the 16 scenes. A step's words are now written once, when it is done: the
card first, then the heading as the scene opens, ahead of any line. Stepping
about within a scene doesn't say it again.

**bard.js moves to 9983e9d.** Its fixes are to reading screenplays and to its
own renderers, and the Theater uses neither: played through both versions, its
773 events and the 3,327 calls they make are the same.

**Tests:** one in `scenes.test.js` listens from a first scene to the second and
back. It fails on 7.14.19.

**Frame rate,** stepping the play five times a second at 1440×900 at 2x and
390×844 at 3x: Chrome holds a 16.7 ms median gap, 16.8 ms at p95; Firefox, on a
120 Hz screen, 8.3 and 8.4 ms. A step costs what it did.

### 7.14.21 — The books call themselves scaffolding

**The site holds release-2026-12-12.** *The Setting* and *The Classes* now say
in print that they are scaffolding: the frame is set, and the prose inside it
is written to be replaced. *The Setting*'s Welcome no longer explains square
brackets, which the printed books don't show.

**One text changes in the site's data,** the Welcome's "Building on Euphonia".
The page shows that paragraph's first sentence, which is as it was, so nothing
on it reads differently. The covers are redrawn from the new PDFs, and the
borders redrawn with the same geometry.

### 7.14.22 — Scroll keeps pace, and stands centred

**Fast scrolling holds 60 fps in Firefox.** Each of the 289 paragraphs had a
size and a tilt of its own, so Firefox drew every letter anew for each, and
again for its shadows. They now share seven hands, a size and a tilt each,
across the same ranges. At 1440×900 at 2x, scrolling 30,000 px in 5 s, the gap
at p95 was 42 to 50 ms and is 8.5 to 9.0, on a 120 Hz screen. At 390×844 at 3x
it was 17 to 25 ms and is 8.4 to 9.0. Single frames of 25 to 58 ms remain.
Chrome holds 16.7 ms at the median and 16.8 at p95, as before.

**The column is centred beside a scrollbar.** One that takes room, as on a Mac
with a mouse, took 11 px from the right alone and left the column 5.5 px off.
Both edges now keep the same room. The carved letter at the top stood another
3.3 px left in its own box, and is centred there too, and on the landing's tile.

**Tests:** two in `scenes.test.js`, one beside a real scrollbar in a browser of
its own. Each fails without its fix.

### 7.14.23 — The Slope, reprinted

**The site holds release-2026-12-13.** In *Life on the Border*, nine of the 18
odds in The Slope move toward the defenders: one in 20 each, but 8th level on
ordinary ground, which moves two, from 8 to 6. A warded village at 14th is now
an even fight, and the text says so there and in *The Setting*.

**Nothing on the site reads differently.** The Slope isn't in its data, where
only the name of the release changes. Those two books' covers and sizes come
from the new PDFs, and *Life on the Border* is 88 pages, from 87. The borders
are redrawn with the same geometry.

### 7.14.24 — Every page through axe before it ships

**A page with a WCAG A or AA failure a machine can find no longer deploys.**
The new `a11y` job runs axe on the built site, all 222 pages: the 208 HTML
files, 194 of them character sheets, and the 14 scenes. Serious and critical
findings fail it, and the deploy waits on it.

**It found nothing to fix.** No violations of any severity, at 1280×900, and
none at 390×844 on the landing, Euphonia or the scenes, as they open or 12 s
later. On 28 pages axe couldn't decide something, nearly always a contrast:
text over a gradient or a pseudo-element on 16, a symbol's on 12.

**Seen to fail first:** the colophon's button without its name, Apollo's faders
without theirs, and pale text on a character sheet each failed its own page and
no other. `a11y-exceptions.json` is empty.

### 7.14.25 — Orcs and goliaths are hearthfolk

**The book's release-2026-12-14.** Orcs and goliaths come from the Hidden, as
elves and dwarves do, so the character builder gives both a new line about
where they come from, and the languages name Orc as a family tongue and Giant
as the goliaths' old one. No rule the builder reads changed.

**Five covers, sizes and page counts are new,** read from the PDFs on Drive:
*The Setting* is 308 pages, from 310, *The Classes* 214, from 213, and *Life
on the Border* 87, from 88. The borders are redrawn with the same geometry.

### 7.14.26 — Tables that turn the page

**The book's release-2026-12-14b.** Its text is the last release's; its pages
are set better. A long table now runs on under its header instead of moving
whole and leaving most of a page blank, and no line of a paragraph stands alone
at a page break. *The Setting* is 309 pages, from 308, and *The Classes* 215,
from 214. Five covers and sizes are new, read from the PDFs on Drive.

**Workshop notes are off the page.** Comments meant for the book's builders,
naming the people who have no character sheet, printed as text in eight places
on the Euphonia page. The export drops them, and the data gate refuses one:
it failed on the last release's data before this one's replaced it.

### 7.14.27 — Eight books on the shelf

**The book's release-2026-12-15, its version 0.1.0.** *The Setting* and *A
Player's Companion* are gone, and their chapters sit across eight books:
*The Player's Book* (109 pages), *The Classes* (254, from 215, with the
Companion's subclasses and the Font), *Life on the Border* (87), *The World*
(160), *The DM's Book* (37), *The Developer's Bible* (15) and the two
adventures. The Books tab shows all nine with *A First Look*, each cover, size
and page count read from the PDFs on Drive; four Drive links are new.

**Limbo is Chaos.** The Tree's 15th-level plane is renamed, the one change in
what the character builder's rules do (3,271 effects recorded).

**The Pressure Gauge names all six origins.** Its check had wanted some of
them in the Companion; it now holds the Gauge to every Sorcerer origin in the
item's own book. The class menus lose their Companion group, and the welcome's
moment drops whichever book it is quoted from, not only *The Setting*.

### 7.14.28 — The classes on one template

**The book's release-2026-12-16c, its version 0.1.3.** The eight class
chapters are trimmed to one template, so *The Classes* is 222 pages, from
254, and *The World* 191, from 160. *The DM's Book* is 42 pages, from 37,
*A First Look* 52, from 57, and *The Player's Book* 110, from 109. Six covers
and sizes are new, read from the PDFs on Drive. The borders are redrawn with
the same geometry.

**The Courtier keeps its accomplishments.** The template moved them out of
their feature into a section of their own, which the export dropped. The
builder would have offered no accomplishment at all. The export (v49) now
carries the section, and the builder reads all 19 from it. Four of the
Reading's Courtiers had their accomplishments changed without the picks the
new ones need. The book now has them, and Tetua carves her own drums.

**The Revelator's paths prepare their spells again.** Their tables gained a
Revelation column, and both the book's reader and the builder took only a
table whose last column was spells. The builder had also been dropping the
tables the export gives it, and getting by on the text. It now keeps them, so
it reads every table, the Revelation column too. One rule the builder reads
changed: Everything Is Next Door comes at level 7, not 3 (3,271 effects
recorded).

**Three more shapes from the template read right:** the Physician's subclass
feature naming only its own five, a Revelation named before "(Bridge Spells
table)", and Shop Talk's choice with "Off the field" after it. The builder
gate no longer checks the Pressure Gauge, which left the book, or the two
attunement forms only it used.

### 7.15.0 — Who made this

**The site has a front door, `/work/`.** It has Scott's name, title and
statement, five pieces in order (Euphonia, the Chaos Butterfly, Beamline, the
Producer's Kit, and the essay on AI and discernment), and three ways to get in
touch: email, YouTube and Patreon. Each piece's title and link come from the
site's own registry and essays, not copies. A "who made this" line above the
first shelf leads there. The shelves are unchanged.

**The Butterfly and Beamline tiles are live loops,** cut square from the
Shorts' own frames (4.4 MB together). They play only while on screen and hold
still under reduced motion. The reel takes its place on the page the day its
file exists.

**Capture mode renders a scene to video from its own loop,** frame by frame
on a fixed clock and seed, with no faked motion. Ordinary visits never turn it
on, and the landing skips its tiles when it's on. The four Shorts and the hour
of Outside at 4K came from it. A browser test holds /work/ under the live
site's security policy; it failed on a broken copy before it was trusted.
Browser tests: 840 passed. Accessibility: 223 pages clean, /work/ included.

### 7.15.1 — The globe makes room smoothly

**Tapping the globe on a phone no longer stutters as the sheet rises.** The
globe moves up with the sheet, which re-frames the map every frame of the
half-second rise. Each re-frame resized the Plenum's three canvases and the
Wheel's two, drew every realm's light again, and ran d3's point-in-polygon
test for the land and the lakes. None of that changes unless the size or the
turn does. Now the canvases are resized only when their size changes, and
cleared otherwise. The lights are kept by radius and colour, and the polygon
test is kept until the globe turns. In Chrome at a phone's speed (4x CPU
throttle, 390x844 at 3x), a rise's script work fell from a median of 8.7 ms
(worst 43.8 ms) to 3.2 ms (worst 11.3 ms). p95 frame gaps fell from 33.3 to
16.7 ms. In Firefox, in a real window at 390x844 at 3x, p95 frame gaps fell
from 33.3 to 16.7 ms and script work from a p95 of 24 ms to 6 ms. At 1440x900
at 2x, both browsers held a 16.7 ms median before and after. The Plenum test
that nothing lies before the world caught the first version, which left ink
on a canvas that was no longer cleared; it fails without the clear. Browser
tests: 840 passed. Accessibility: 223 pages clean.

### 7.15.2 — The Wheel shows the realms; Euphonia 0.1.4

**The Revelator's five roads are the Plenum's alone.** The Wheel drew the
Mountain, the River of Life, the River of Death, the Tree and the Bridge as
crimson arcs with their names, and scarlet motes ran along them. Now it draws
the realms, the spheres and the planets, and the roads appear only when the
Plenum unfolds, as before. The code that only the Wheel's roads used went with
them, and the map gate now requires the Wheel to name every realm and nothing
else. Dragging the globe round with the Wheel behind it, before and after:
Chrome (GPU) at 1440x900 at 2x held a 16.7 ms median and p95 frame gap, with
script p95 3.2 ms before and 3.5 ms after; at 390x844 at 3x, 16.7 ms, script
p95 3.5 and 3.2 ms. Firefox, in a real window at 120 Hz, held an 8.3 ms
median at both sizes, p95 within 16.7 ms, script p95 6 to 7 ms both ways.

**Euphonia 0.1.4 (release-2026-12-16d).** Tarkhul, an orc Revelator of the
Tree, joins the Ili valley with her sheet. Kenzhe, Kichibei and Piero Neri
take their new species. The World puts Powers and Factions before The State
of the World, with the Great Game in eight tables by kind of power. The
classes' "Off the field" labels give way to each ribbon's own name.
Browser tests: 842 passed. Accessibility: 224 pages clean.

### 7.15.3 — Euphonia 0.1.5

**Euphonia 0.1.5 (release-2026-12-16e).** Papa-Manolis Vlastos, a married
Orthodox priest of besieged Candia and a Cleric of the Light Domain, joins
the city's Places beside Fra Bertrand, with his sheet: 152 people in 99
places, 187 sheets. Only The World's PDF changed on Drive. Browser tests:
844 passed. Accessibility: 225 pages clean.

### 7.15.4 — Euphonia 0.1.6

**Euphonia 0.1.6 (release-2026-12-16f): the structural map.** Each class's
lore now lives with its class. The Classes gains an appendix, The Classes in
the World (pp. 204–233): each class as the world sees it, with its scenes and
roll tables, moved out of The World, The DM's Book and the class chapters, and
each class chapter closes with a line pointing there. The Physician's new
spells print in New Physician Spells, in alphabetical order. The Developer's
Bible opens with Building on Euphonia and carries The Reading in Full. Iron
and Salt and Glamour are sections of Characters of their own. A pointer into another book's chapter now names the
book, and a gate holds it. Pages: The Classes 222 to 253, The World 192 to
159, Life on the Border 87 to 91, The Player's Book 110 to 104, The
Developer's Bible 15 to 20; every PDF changed on Drive. Browser tests: 844
passed. Accessibility: 225 pages clean.

### 7.15.5 — Euphonia 0.1.7

**Euphonia 0.1.7 (release-2026-12-17): the line read.** Eleven readers read
every line of the master, and 202 of their findings were fixed: pointers that
now name their book, contradictions settled, copy-edits. The Classes in the
World gives each Counsellor, Mhizha, Natural Philosopher and Physician
subclass its own heading, its lore and tables under it. The Glossary and the
Terms boxes agree on the tide. Seven findings that had come back after being
fixed now fail the book's build if they return. Pages: The Classes 253 to
255, The Player's Book 104 to 105, The DM's Book 41 to 40, Life on the Border
91 to 90, The Venice Job 23 to 22, The Night the Hunt Came 26 to 25, A First
Look 51 to 52; every PDF changed on Drive. Browser tests: 844 passed.

### 7.15.6 — Euphonia 0.1.8

**Euphonia 0.1.8 (release-2026-12-17b): the voice pass.** Every book's
bracketed placeholder flavor is now finished prose, in the books' own voice,
and the site, which withheld anything bracketed, now shows it. Italics
come only from what the master marks: the builder had set every opening
paragraph but the last in italics by position, which italicized ordinary
introductions once the vignettes became prose. The Welcome's tagline is italic
on the front door too. Two readers followed the new wording: the map's
Dutch-held ports in India, and the Physician's Conduit, whose chosen energy
lost its five resistances on the sheet when an italic line came to stand
before it (the builder gate caught it). Pages: The Classes 255 to 283, The
Player's Book 105 to 109, The World 159 to 163, Life on the Border 90 to 93,
The DM's Book 40 to 41, A First Look 52 to 56; every PDF changed on Drive.
Browser tests: 844 passed.

### 7.15.7 — Euphonia 0.1.9

**Euphonia 0.1.9 (release-2026-12-17c): Part IV and the proofread.** The
Classes in the World is now Part IV of The Classes, ahead of the appendices,
and no longer repeats the class chapters: 70 echoes of their sentences were cut
or rewritten. A proofread of all eight books made about 280 fixes, among them
four facts (Shango the third Alaafin, Bussy-Rabutin's sixteen-year exile, the
1520 smallpox, China's foundling halls) and cross-book contradictions; rule
sentences were brought into line with their features, with no mechanic
changed. The World no longer gives away the house stones. The site needed no
code change. Pages: The Classes 283 to 282, A First Look 56 to 55; every PDF
changed on Drive. Browser tests: 844 passed.

### 7.15.8 — The Plenum's surface again

**The Plenum draws its surface again.** Since a Firefox speed-up on 30
November (1124e312), each line's points went into the runs the wide lines
are filled from, while the mesh still stroked the canvas's own path, which was
empty: the Plenum showed its realms, roads and rings, but no surface. Each
depth band now strokes its runs. A browser test counts the points in the
mesh's strokes: 0 before, more than 0 after. Dragging the globe it holds 60
fps, script per frame unchanged (the points were computed all along): Chrome
16.7 ms median gap at 1440x900@2 and 390x844@3, 2.0 and 1.3 ms of script;
Firefox (120 Hz) 8.3 ms median, p95 16.7 and 8.4 ms.

### 7.15.9 — Euphonia 0.1.10

**Euphonia 0.1.10 (release-2026-12-17d): the Artificer and Mutapa's
artifice.** Artifice is older than Mutapa: artificers everywhere are the
Artificer class of *Eberron: Forge of the Artificer*, played as written, and
the Mhizha is Mutapa's branch of that craft, fast becoming its own. The
Player's Book says so in Magic and adds the Artificer to the core classes; The
Classes' two Mhizha openings and its What's Different table follow. The site
needed no code change. Pages: The Player's Book 109 to 110; two PDFs changed
on Drive. Browser tests: 845 passed.

### 7.15.10 — Euphonia 0.1.11

**Euphonia 0.1.11 (release-2026-12-17e): the House of Verdigris.** The
Children of the Emerald Tablet have artificers: the House of Verdigris,
seated in Nuremberg, named for the green on worked brass, and played as the
Artificer. The World gives the house its paragraph and a place among the
Children's people; the Player's Book's Artificer says most in Europe belong to
it, and the glossary says how to say it. The Player's Book's class lines now
name the Artificer too, and the Danae is a bullet in its list like the others.
The Reading's own character chooses from the classes the builder builds, not
from the table's lines, so a class the book only names is never chosen: a unit
test holds the pool to the builder's list. Pages: The World 163 to 166 (one
paragraph early in Powers and Factions reflows the chapter's boxes); two PDFs
changed on Drive. Browser tests: 845 passed.

### 7.15.11 — Euphonia 0.1.13

**Euphonia 0.1.13 (release-2026-12-17g): four people with two classes.** The
World's State of the World gains Judith Ashby (London, Crowner and
Spymaster), Sor Isabel de Torrellas (Candia, Paladin and Surgeon), Lieven
Haeck (Sofala, an Experimentalist becoming a Mhizha) and Dilaram Begum
(Delhi, Courtier and Danae), each with a sheet and a Reading build: the
Reading's roster goes from 184 to 188 people, and the people from 161 to 165.
The Mhizha's guild has its own name, Dare Remhizha, and Europe's joke one, the
Children of the Lightning; every book now names the Mhizha Guild at its first
mention. The Player's Book gives the Artificer its place where it discusses
magic. 0.1.12 (release-2026-12-17f) carried the books but never reached the
site: the Reading's gate built every roster person in the builder's own engine
and stopped on four steps the new builds hadn't chosen (a Skilled tool, a level
1 spell for A Secret, Reconstruction's skill, Apparatus's replacement tool).
0.1.13 fixes those four and changes no page. Pages changed since 0.1.11: The
World 66 (166 to 167 pages), the Player's Book 21, the Venice Job 6, and 7 more
across five books. Browser tests: 853 passed.

### 7.15.12 — Euphonia 0.1.14

**Euphonia 0.1.14 (release-2026-12-18): the seven houses and The casting.**
The Children of the Emerald Tablet are seven houses for the seven planets and
their metals, from Minium (Saturn's lead: the archives and the dead) to
Moon-silver; a Child joins the house whose work they do, and the Wizard's
schools answer to the planets, Conjuration to none. The casting binds every
student to a master by their nativities, and is the order's real politics. The
DM's Book's Behind the Emerald Tablet gains Apollo: two late fusions under the
correspondences, and they work anyway. A read of all 49 passages changed since
0.1.9 fixed three: Judith Ashby is a Fellow who, like most of them, never
casts; most artificers, not all, belong to the House of Verdigris; the house,
not the founder's heirs, puts the bench before the book. The book's release now
runs this site's Reading gate on its export before the tag (all 188 built).
Pages: The World 167 to 165 (the boxes pack tighter; 426 words more), the DM's
Book 9, the Player's Book 1. Browser tests: 853 passed.

### 7.15.13 — Euphonia 0.1.15

**Euphonia 0.1.15 (release-2026-12-18b): the Children, close-read.** The seven
houses are now a table in The World: house, planet and metal, what it keeps,
and its school. The House of Verdigris is Venus's house of the artificers and
the enchanters both. A new paragraph, The two roads, sets the climb to *Wish*
against the post, the patron and the king's ear. A close read of the whole
entry fixed six things, among them masters who may be women and Nuremberg named
once. The glossary follows. Pages: The World 165 to 168, the Player's Book 1.
Browser tests: 853 passed.

### 7.15.14 — Euphonia 0.1.16

**Euphonia 0.1.16 (release-2026-12-18c): Minium against Gilt.** The order's
real quarrel: Minium holds the precedence and casts every nativity, Gilt holds
the kings' ears, and the other five houses pick sides. The casting is
rebalanced, so most castings are good matches and the misses are the ones
everyone remembers. The House of Verdigris has its own joke, Vulcan's
marriage. Powers and Factions drops from 13 sentences opening "Every" to 11,
under its limit of 12, so the gate's report-only count falls from 166 to 153.
Pages: The World 168 to 167. Browser tests: 853 passed.

### 7.15.15 — Euphonia 0.1.17

**Euphonia 0.1.17 (release-2026-12-18d): the houses' names in bold.** The seven
houses' table in The World bolds each house's name, as the book's other tables
bold the name in their first column. No word changed, and that exposed a gap:
the book's changed-pages list compared words only, so it missed the page. It
now compares the fonts as well. On this release the old tool listed nothing
and the new one lists The World p. 20. Across the previous four releases its
list matches the old one line for line. Pages: The World p. 20. Browser tests:
853 passed.

### 7.15.16 — Euphonia 0.1.18

**Euphonia 0.1.18 (release-2026-12-18e): the Dare Remhizha's five branches.**
The Mhizha Guild is arranged by discipline: five branches for the Mhizha's five
subclasses, and each branch master sits in the Dare beside Nyarai Soko. Each
branch's patron comes from its subclass's opening in The Classes: the king's
gates, the garrisons, the borders and longitude, the deep mines, and for the
Chemists the Green Salt the granary depends on. Pages: The World 167 to 166.
Browser tests: 853 passed.

### 7.15.17 — Euphonia 0.1.19

**Euphonia 0.1.19 (release-2026-12-18f): schools are correspondences, not
membership.** A house's planet has a school, but its members can be anything:
a Pewter examiner may be an enchanter, and Crocus keeps diviners to read the
field. The table's last column is now The planet's school. The casting finds
the master who will prepare a student for their fated work, who may belong to
another house. The Children also now want Mutapa's calibration, before a
philosopher publishes it or a rival court buys it. Pages: The World 166 to
168. Browser tests: 853 passed.

### 7.15.18 — Euphonia 0.1.20

**Euphonia 0.1.20 (release-2026-12-18g): Lanternhall and the Children.**
Lanternhall's graduates are chemical physicians in Paracelsus's line, and
Paris lifting its antimony ban in 1666 counts as the Hall's first victory over
the faculties. A new paragraph sets Lanternhall beside the Children: who
licenses a Physician, their shared Hermetic roots, the house for healing the
Children never drew, and Regulus, the eighth house nobody wants. The Children
gain a hook, The casting. Pages: The World 168 to 169. Browser tests: 853
passed.

### 7.15.19 — Euphonia 0.2.0

**Euphonia 0.2.0 (release-2026-12-18h): the pre-0.2 tidy.** Ten readers went
through every book; 77 of their 97 findings went in: repeats cut, pointers
fixed, glossaries in order, platinum's Mutapa name (*ndarama chena*), and
levels written as the 2024 rules write them, "Level 3" for "3rd". The class
sheets follow: all 745 spell-list labels on 343 sheets read "Level 1." and a
sheet check refuses an ordinal label. Three guards came with it, each seen
failing on 0.1.20: glossary order (4 flags), a lowercase "Mhizha guild" (3)
and ordinal levels (31 in the books, 13 on sheets). The new level heads broke
two readers, both fixed: the Roll20 check found no rider sheets, and seven
coverage items changed fingerprint with no rule moved. Pages: every book
changed; The Classes 282 to 283. Browser tests: 853 passed.

### 7.15.20 — Euphonia 0.2.1

**Euphonia 0.2.1 (release-2026-12-18i): the full edit of every book.** Chat's
basket 3 rewrote prose, order and consistency in four passes, about 1,150
lines, without changing what any rule does. Powers and Factions follows the
Great Game tables, every faction has both Who hires and The work, and the
book is about 750 words shorter. Pages: 669 of 814 changed; The World 169 to
166, The Classes 283 to 281, The Player's Book 110 to 111. **The builder
follows the book on class gear.** The exporter used to hold back Orna's
Sister because its text carried a bracketed placeholder. Without the
brackets it reached the builder, which gave this Artifact to every Danae at
17–20, because all class gear arrived in the table's last row. The book's
rule is one rarity step early, and that row tops out at Very Rare, so no row
gives an Artifact. The clause is gone, and Orna's Sister is the DM's to
give. Its attack now reads the book's "its damage is Force damage" instead
of the staff's Bludgeoning. Browser tests: 853 passed. **The sheet dialog's
slow-connection test stopped racing the frame rate.** It used to look for
"Opening the sheet…" once per frame, starting only after the click. On CI's
software WebGL the globe can go seconds between frames, so the throttled sheet
could arrive first, and that failed the first deploy run. It now waits from
before the click and checks on every DOM change. With a 5 s main-thread stall
after the click, the old test fails as CI did and the new one passes.

### 7.15.21 — Euphonia 0.2.2

**Euphonia 0.2.2 (release-2026-12-18j): the contents.**
- **The World's contents** now list its 22 sections under Powers and Factions and The State of the World, all on one page.
- **Bookmarks:** every chapter book's go one level deeper.
- **Where the page numbers come from:** the outline Chromium writes as it prints each chapter.
- **The heading guard:** the build reads every heading back from the page it is credited to.
- **The Classes' lost row.** The contents page used to hide whatever ran past its foot, so 0.2.1's Classes lost its Magic Items row. Contents now run on to a second page instead, and The Classes takes two (281 to 282 pages).
- **Basket 4's chapter lines** bring Life on the Border back to one contents page.
- **Pages changed:** 6 of 815, the contents pages plus two Counsellor pages whose printed page numbers moved. Tests: 61 unit, 853 browser passed.

### 7.15.22 — The builder's level is a menu

**The level is a dropdown.** Each class row in the character builder now picks its level from a menu of 1–20, set like the subclass menu beside it. It used to be a number box. A screen reader names it "Level" (a combobox), and the same rule as before flags a multiclass total over 20. Tests: 61 unit and 853 browser tests passed; the subclass test now chooses its levels from the menu.

### 7.15.23 — Euphonia 0.2.3

**Euphonia 0.2.3 (release-2026-12-19): the Allure origin and the colleges' new names.**
- **The Allure origin** is in the builder, with its spells (*Geas* at 9th) and The Center of the Room's Resistance to Psychic. The Light origin moves into the Sorcerer chapter.
- **The Courtier's colleges:** Arms and Art are now Honor and Sight. Their effects are the same, line for line. The art is still called Arms. Psyche adds its spells: *Phantasmal Killer* is on its sheet at 13th.
- **A Secret reads its new rule.** It takes one level 1 or 2 spell from any class's list, of the Courtier's four schools, at a level the Courtier has slots for. The old reading of "the Courtier spell list" is gone. The builder gate checks the new one, and it fails when the school limit is taken out (119 spells offered).
- **The Reading's twelve Courtiers** choose Honor and Sight, so all 188 people keep a full build.
- **Pages changed:** 142 of 817. The Classes grows from 282 to 285 pages and The World shrinks from 166 to 165. Tests: 61 unit and 853 browser passed.

### 7.15.24 — Euphonia 0.2.5

**Euphonia 0.2.5 (release-2026-12-20b), the site's first since 0.2.3: it carries 0.2.4's basket as well.**
- **What 0.2.4 brought:** the Revelator's sixth pathway, the Forge, with its sheet. The Classes is now in three Parts, and The Classes in the World moved to The World as one contents row. Every new spell is in one Spells appendix, and A First Look prints its classes' spells again.
- **What 0.2.5 fixes:** the Hearth, the Forge's start, was missing from the earth ends in three places. The map gate caught one of them: the Wheel's planes table didn't list the Hearth.
- **The Plenum has six roads.** With six, the Tree's road missed its end by 1.0. The search now judges each road as it is drawn, at the fine step, and takes the shortest that arrives. All six now arrive (the Tree within 1.2e-14). On 0.2.3's data every road's legs come out as before.
- **The roads gate counts the book's pathways.** It no longer expects five; it fails only when the export has none, and a planted empty export fails it.
- **The Forge in the builder:** 48 effects, all in one new build. No other build gained or lost one.
- **60 fps held**, dragging the globe with the Plenum on (before, then after):
  - Chrome (GPU): median 16.7 ms at both sizes; p95 16.7 to 16.8 ms at 1440x900@2x, 16.7 ms at 390x844@3x. Script per frame 2.5 to 3.0 ms, and 2.4 to 2.8 ms on the phone size.
  - Firefox (a real window): median 8.3 ms at 120 Hz; p95 16.7 ms at 1440x900@2x, 8.4 ms at 390x844@3x. Script per frame 2 to 3 ms.
- **Pages changed since 0.2.3:** 243 of 830. 0.2.5 alone changed 42 pages of The Classes (232 to 233). Tests: 61 unit and 853 browser passed.

### 7.15.25 — Euphonia 0.3.0

**Euphonia 0.3.0 (release-2026-12-20c): the fixes from the 12-20 cold read, the Circle of Branches, and seventeen renames.**
- **Renames:** the builder's effects moved with them, line for line. For example, all 40 of the Neurologist's effects are now the Anatomist's. Two things are new:
  - the Circle of Branches, with 33 effects;
  - the Plague Doctor's Advantage on Constitution saves, because the book now says "you and each Friendly creature".
- **The Sealed Art's measures are a choice in the builder.** The book now hands a level 17 Mhizha "two measures already set, with properties of your choice". The builder gate failed on it as a choice the builder didn't offer.
  - There is now a dropdown for each measure. It offers the eight properties from the feature's own table, and two measures can share one.
  - The choice shows on the sheet and travels in the build's link.
  - A new browser test drives it against the built site. It fails when the form isn't drawn.
- **The Shield rule's check holds its meaning, not its opening words.** The book added "among a class's gear, such as the Physician's Ward". The check now passes both wordings and fails two planted wrong ones.
- **The ribbon's Yiddish keeps its place in Europe.** Europe's chapter shows its Jews (the ghetto, a Prague family's synagogue) without naming them, and the new Sabbatai Zevi entry names them in the Ottomans' chapter. So the tongues gate now accepts a `tie`: a quote that must stand in the region's chapter. It fails on a wrong quote, on no tie, and on a tie kept once the chapter names the people.
- **The borders are unchanged** apart from the master they cite.
- **Pages changed since 0.2.5:** 556 of 841. The Classes grows from 233 to 236 pages and The World from 228 to 233. Tests: 61 unit and 857 browser passed.

### 7.15.26 — Euphonia 0.3.1

**Euphonia 0.3.1 (release-2026-12-20d): basket 10, two lines.**
- **Europe's chapter names its Jews.** Venice's golem now walks "in the Jewish ghetto". The tongues gate failed on Yiddish's `tie` ("Europe's chapter names Jewish now; drop its tie"), so the tie came out, and with it the mechanism: no tongue needs one, and the gate is back, byte for byte, to its form before 7.15.25. It still fails Yiddish planted in India, naming Europe and the Ottomans as the chapters that name Jewish.
- **The Revelator's calling paragraph names the Forge,** the sixth pathway it had left out. The book's own check for that (stalelint C3) is in the Euphonia repo.
- **The builder's effects are unchanged.** So are the borders, apart from the master they cite. The World's cover was redrawn from the new PDF.
- **Pages changed since 0.3.0:** 2 of 841, both in The World (Revelator p. 41, Europe p. 127). Tests: 61 unit and 857 browser passed.

### 7.15.27 — Euphonia 0.3.2

**Euphonia 0.3.2 (release-2026-12-20e): basket 11.**
- **Four features renamed, carried everywhere the site shows them:** the Hedge Witch's level 3 feature is now The Cunning Trade (the Cunning Folk background keeps its name), the Kinetic Origin's level 14 is Where It Lands, Reach Beyond opens to the Far Heavens, and the Courtier's accomplishment is The Chase. The sheets, the people's builds and the builder follow the export; the builder's effects are unchanged.
- **New text:** Peach Blossom Spring in The Borderlands, Europe's Jewish communities in Who helps, and the Revelator's "Where a party finds one".
- **Rules said without numbers,** among them Called It once on each turn, the Turret silent in an Antimagic Field and the Night Turns held until sunrise; 24 sheet summaries were re-read against the book.
- **The borders are unchanged** apart from the master they cite. All nine covers were redrawn from the new PDFs.
- **Pages changed since 0.3.1:** 195 of 841, most in The World (91) and The Player's Book (39). Tests: 61 unit and 857 browser passed.

### 7.15.28 — Capture renders an hour in one take

**Nothing changes for a visitor;** all of this runs only in capture mode.
- **A piece with no seam is one continuous run.** Its sound is rendered and mastered first, then each Chrome encodes its share in five-minute segments, and `--resume` picks up after the last whole one. An hour of Harmonics at 4K took 106 minutes with two Chromes: 108,000 frames, none repeated, and the 11 joins change no more than the frames around them. In a 12-second trial, a segment deleted and drawn again came back bit for bit.
- **Harmonics never settles.** Over 60 simulated minutes the Kuramoto order parameter averages 0.43 and moves between 0.12 and 0.75, so it needs no loop.
- **Apollo can be filmed.** Its band stands centred, 80% of the width, with no controls or scale. Its Sunlight was silent in capture, because it sounds a line only while the audio context says it is running, and an offline one never did. A new browser test holds both; it fails without either fix.
- **Each piece can set its own loudness and fade.** The hours to leave on play at -26 LUFS with peaks under -14 dBTP, and leave over their last 10 seconds.
- **`--seam-preview`** shows and sounds a loop's seam before the loop is rendered.
- **Finished files are made off iCloud and moved over whole.** iCloud Drive had timed out a write and stopped a run. An hour's working files are deleted once it is made.
- Tests: 61 unit and 858 browser passed. Accessibility: 229 pages clean.

### 7.15.29 — The character sheets name the Handbook's features

**A feature or feat that only the *Player's Handbook* has is named, not explained.** Each sheet gives its name, this character's own numbers and "Rules: Player's Handbook": "Arcane Ward. 18 Hit Points." SRD features are summarized as before.
- **153 of the 200 sheets change,** in their features, feats, play notes or footer. Everything else on them, and all of the site's data, is Euphonia 0.3.2 as released.
- **Parry prints its roll** (1d8 + 5) on the Battle Masters' sheets, and a fighting style credits one book, not two.
- Tests: 61 unit and 858 browser passed. Accessibility: 229 pages clean.

### 7.15.30 — Euphonia 0.4.1

**Euphonia 0.4.1 (release-2026-12-24b),** with everything in 0.4.0, which the site never carried.
- **Four new Wizards:** the Conjurer, Enchanter, Necromancer and Transmuter, in the class pages, the Books tab and the character builder. That makes 22 subclasses for the SRD's classes. Three magic items come with them.
- **The world stands at May 1668.** Eight more people to meet (164), and Brussels, The Hague and Kyoto on the globe (173 places). Sheets that looked past the date were reworded.
- **The builder reads three rules it had missed,** each held by its check: a school's free spells in the new wording, "one other tool" or "skill" in place of a proficiency you have, and Advantage on Constitution saves only to keep Concentration. The four Wizards add their effects; no other build's change.
- **The borders are unchanged** apart from the master they cite. The covers were redrawn from the new PDFs.
- **Pages changed since 0.3.2:** 400 of 899, most in The World (241) and The Classes (71). Tests: 61 unit and 858 browser passed. Accessibility: 229 pages clean.

### 7.15.31 — Euphonia 0.4.2

**Euphonia 0.4.2 (release-2026-12-24c).**
- **Marguerite Vauquelin has her sheet,** and the Reading can choose her: 189 people from their full builds, 192 sheets on the site.
- **The Reaching Root's hold** ends past 30 feet from the root, on the class page and on four sheets that carry the spell.
- **Two new entries in Powers and Factions,** the Index (why spells have levels) and the ones who leave, and a paragraph for Wizards who aren't Children of the Emerald Tablet.
- **The borders are unchanged** apart from the master they cite. Three covers were redrawn from the new PDFs.
- **Pages changed since 0.4.1:** 71 of 898, 67 of them in The World. Tests: 61 unit and 860 browser passed. Accessibility: 230 pages clean.

### 7.15.32 — The books in two rows

**The Books tab is two rows of four.** *Start here* is A First Look, The Player's Book, The Classes and The Venice Job; *Go deeper* is The World, The DM's Book, Life on the Border and The Night the Hunt Came. Below both, a link in words to The Developer's Bible.
- **Four to a board from 971px, two from 621px, one below that,** in the same order, each row's name above its own four. A browser test measures both sides of each change.
- **The arrangement is the site's own** (`euphonia.shelf.json`), where it had followed the book's groups. The build fails unless every published book has exactly one place.
- **The rows stand 2.4rem apart.** The page's own space under a section had been adding 3rem more.
- Tests: 61 unit and 866 browser passed. Accessibility: 230 pages clean.

### 7.15.33 — The Books tab says what's in the books

**New words for all nine books,** kept by the site (`euphonia.shelf.json`) instead of read from the book's export. What Euphonia is now leads the tab, and leaves its foot there; the other tabs keep it.
- **"Browse the classes" opens the classes.** The link had opened a bare globe, or whatever page was last beside it, since the shelf was built: the classes' page had no address. A browser test now follows every link from the shelf into the globe.
- **The links are verbs:** See it on the globe, Browse the classes, Get the sheets.
- **"Level 3" and "License,"** as the books have them.
- Tests: 61 unit and 870 browser passed. Accessibility: 230 pages clean.

### 7.16.0 — Euphonia 0.5.0

**Euphonia 0.5.0 (release-2026-12-25),** the whole book reworded and no rule changed.
- **Each region reads as the book has it now:** an opening, Playing Here, then its realms, each a fold with the people to meet there. For the DM is one more fold, shut, with its warning on it. Nobody named only there shows anywhere else, and picking a place on the globe never opens it.
- **The directory lists 176 people,** up from 164.
- **The draft note says what this is:** the foul papers, a prototype of Scott Cohen's world on groundwork written by Claude, an AI.
- **The ribbon and the borders are unchanged.** All eight covers were redrawn from the new PDFs.
- **Pages changed since 0.4.2:** 759 of 842. The World is 201 pages, from 267.
- Tests: 61 unit and 876 browser passed. Accessibility: 230 pages clean.

### 7.16.1 — Euphonia 0.5.1

**Euphonia 0.5.1 (release-2026-12-26),** new rules for two classes, and two notes on the odds back in The Night the Hunt Came.
- **Courtier:** A Sharper Cut. Telling Cut rolls its die twice from level 11, three times from 17.
- **Danae:** Cantrip Damage adds Charisma at every level, and level 11 brings What They Made of You, with No More Hiding at 17.
- **The builder reads them:** a cut's dice at its level, and the modifier on every Danae cantrip that deals damage. It had been adding Charisma to two leveled spells that roll one die, Bestow Curse and Ice Knife; it doesn't now.
- **Save Advantages a rule states are listed,** whoever states them: Rooted's, with where it holds, and seven more the sheet had left out.
- **The borders and the ribbon are unchanged** apart from the master they cite. Four covers were redrawn from the new PDFs.
- **Pages changed since 0.5.0:** 55 of 842.
- Tests: 61 unit and 876 browser passed. Accessibility: 230 pages clean.

### 7.17.0 — Euphonia 0.6.0, and the rooftop

**Euphonia 0.6.0 (release-2026-12-26b).** A First Look is a whole small game now, and it opens on a roof in Venice.
- **The rooftop is a tab,** right after the Reading: the game's seven steps, one to a screen, in the book's own words. Each choice is a link, so Back takes it back, and a rule that calls for a die has one to roll.
- **Your First Fight** is in the builder, for the seven classes and the one origin that have it: open to level 4, folded after.
- **A line on every cover.** All eight on the shelf were redrawn from the new PDFs.
- **New rules on the sheets and in the builder:** the Lion's gate, and changes to Overcharge, Pocket, Specimens, the Master and Permanence.
- **Lists inside lists print as the book has them.** Seven places in the PDFs had run flat.
- **Five tabs fit a 320px phone,** in every theme. The fifth had run the bar 29px past the edge.
- **The borders and the ribbon are unchanged** apart from the master they cite.
- **Pages changed since 0.5.1:** 191 of 826.
- Tests: 61 unit and 890 browser passed. Accessibility: 230 pages clean.

### 7.17.1 — Euphonia 0.6.1

**Euphonia 0.6.1 (release-2026-12-27).** Two rules put right, and twelve sheets that had run ahead of their level.
- **The rules:** The Count, for the Counsellor, and Economy, for the Courtier.
- **Twelve sheets** gave a feature, a range or a number of uses their level doesn't have yet. Fifteen lines are fixed, and the book's own check now holds every sheet's round and How to Play to the features its class has by then.
- **Covers are drawn at the size they're shown.** A browser shrinking engraved lines makes them ripple, so each cover now comes at five widths, from 120 to 416 pixels, and the browser takes the one that fits. All eight were redrawn from the new PDFs.
- **The Reading's tracker** can say once a round.
- **The borders and the ribbon are unchanged** apart from the master they cite.
- **Pages changed since 0.6.0:** 11 of 826, nine of them covers.
- Tests: 62 unit and 894 browser passed. Accessibility: 230 pages clean.

### 7.18.0 — From the Workshop

**A developer's blog for Euphonia,** at /euphonia/workshop/: what we tried, what broke and what we found out.
- **The first entry:** what 75,000 adventuring days, played by an engine, had to say about D&D, with every fight drawn as one line. The picture opens at its full size.
- **An entry is one markdown file** in `src/workshop/`, with its pictures beside it. Its page, its line on the list, its place in the sitemap and its tests all come from the file. Markup the pages can't set as written stops the build.
- **In Euphonia's own themes and type,** and linked from its footer, nowhere louder.
- **Links with words** read in the site's one markdown reader, beside the bare addresses it had.
- Tests: 75 unit and 902 browser passed. Accessibility: 232 pages clean.

### 7.18.1 — The Grand Tournament

**The workshop's second entry:** all 63 of Euphonia's subclasses, and one guest, in a knockout cup played by the engine.
- **Its results were read against the tournament's own records:** all 63 matches, 676 days and 3,293 fights agree.
- **An entry's file starts with its number,** `02-grand-tournament.md`, so two entries of one day keep their order. The number isn't in the address, and no address changed.
- Tests: 76 unit and 905 browser passed. Accessibility: 233 pages clean.

### 7.19.0 — The rooftop is the front door

**The rooftop goes first, and it's a game now.** `/euphonia/` opens on it for anyone new, and on the tab they left for anyone who has been before. The tabs run Rooftop, Reading, Globe, Builder, Books.
- **It opens on you, already running:** the book's first two paragraphs and one button, "Run". Someone who has been before has "I know what I want" under it.
- **It ends at the Reading:** "Find out who you are" opens it, and "Be one of her friends" the five people.
- **The Globe has an address, `#globe`,** since the bare one is the front door's; a reload there stays there.
- **Venice at night across the top,** engraved like the covers, in the theme's colors. You're the runner from the cover of A First Look, and the die on the first jump sends you across the moon the way she goes there. The figures change pose with the story and the view follows them, all in the stylesheet.
- **The picture loads with the tab,** not the page: 258 KB, 90 KB gzipped.
- **Choices say what you do,** the die spins, lands and does the sum, and a fight passes back and forth with both sides' Hit Points on the screen. No dice, pencil or step numbers needed.
- **Every number is read out of the book's own sentences.** A new gate, `verify-euphonia-rooftop`, fails if the book says one two ways, stops saying it, or sends a reader somewhere the game doesn't; the game's own lines may not state a number at all.
- **Each scene keeps its address,** and how you got there is in it, so Back, a reload and a shared link find the same one.
- **Readers without scripts have the game** as the book prints it. The 7.17.0 notes put its words in the page, but in a hidden panel nobody without scripts could open.

**On a phone the five tabs are a bar along the bottom,** an icon over a word, 59px tall. The fifth tab had pushed Menu onto a line of its own and the words down to 11px.
- **It stays out of the way:** clear of an iPhone's home line, gone while a keyboard is up, and every page ends above it. The widest face leaves 10px to spare at 320px.
- **The rooftop's picture takes what the words leave it,** so "Run" shows without scrolling at 390 by 760 in every theme.
- **Fields on a phone are 16px,** so an iPhone doesn't zoom in on one and stay there.
- **Above 700px nothing moved:** 722 elements on four tabs measured the same as the live site.
- **60 frames a second** through the rooftop's scenes in Chrome and Firefox, at 1440x900 at 2x and 390x844 at 3x: 95% of frames within 16.7 ms.

**The Reading has pictures,** engraved like the covers: the crossroads on its first screen, and one for each of its twelve questions.
- **They take the theme's colors,** as the covers differ from book to book: the dark, the lines, what the lines turn to farther off, and the light, four values a theme in `euphonia.themes.json`. A test fails if a picture has a color the theme can't reach.
- **Each is tied to its question by title** in `euphonia.reading.pictures.json`, and the Reading's gate fails if the book renames one.
- **They come one ahead:** 258 to 547 KB, 93 to 184 KB gzipped, fetched only for the questions a sitting draws, the next while this one is answered. Their space is kept, so nothing moves when one lands, and given back if one never does.
- **A shared link shows the runner over Venice,** in place of the globe, at a new address (`link-card.png`), since some sites keep the picture they have for an old one.

**Fixed on the way:** arrowing along the tabs to the Reading lost the keyboard's place, because its first screen took the focus when it arrived.

Tests: 105 unit and 941 browser passed. Accessibility: 233 pages clean.

### 7.19.1 — The whole moon, and room on a phone

**The rooftop's moon keeps its top.** The picture lost as much above as below, which on a wide, short window cut into the moon. It now loses what it must from below: the whole disc shows, with sky over it, from 1024x768 to 2560x1440, and a phone's picture is as it was. On a very wide window the picture grows, so the runners keep their feet.

**A question's picture is as wide as its two answers,** 832px, and in line with them. At 1512x799 all twelve questions show their picture and both answers at once, in every theme; the crossroads stays full width.

**"Start over" says so.** Coming back to a sitting half done, the button that begins again said "Sit down".

**The top of the page on a phone is one row,** 60px where it was 107: the ribbon's words, three lines for Menu, and the theme's border under both from edge to edge.
- **No letter is cut** in any of the six themes, at 320 or 390px. What is centred in the row is the words' ink, measured in the theme's face, and measured again when the theme changes; it used to be measured once, for the theme you came in on.
- **A screen reader still hears "Menu",** and whether it's open. The button is 44px square.
- **Its three lines are level with the words,** in every theme; the words' tails had left them up to 4.5px apart.

**And its words have room:** 24px margins, looser lines, a full gap between paragraphs. A friend's long name lines up under itself, the builder's cards sit in two frames where they sat in four, and the books' links are far enough apart for a thumb.
- **"Run" shows at 390x676,** an iPhone with Firefox's own bars up, in every theme; it had been fitted to 760.
- **Above 700px nothing moved:** 10,469 elements across the five tabs measured the same before and after.

**The landing opens with play,** so Euphonia is the first thing on it; then read, listen and watch, and the icons along the top in the same order.

The rooftop still draws at 60 fps, a scene every half second: a median of 16.7 ms and a p95 of 16.8 or less, in Chrome and Firefox, at 1440x900 at 2x and 390x844 at 3x.

### 7.20.0 — This one is you

**The Reading ends on the player.** Their own card was a class, a background and two stock lines beside three people with whole lives. Now it opens on the picture of the question that did most to choose them, says back three things they did, and only then what that makes them.
- **The three are the answers that weighed most** toward the class, told in the order they were asked. One that swayed nothing fills a place where fewer did.
- **The picture agrees with what they did.** Three of the twelve show one answer being taken: staying with the beast, climbing onto Dejima, working the lock. Whoever gave the other answer gets the next question's, and the build fails if a picture names an answer the question doesn't have.
- **On a wide screen the picture stands beside the words,** so "This is me" is on the first screen at 1440x820.
- **"This is me" is on it too,** and opens the same sheet to play from as everybody's. Its signature move is lent by the book's person whose subclass they already share, so the sheet always has it; 41 of the book's lines about "her blade" are said to the player instead, and the build fails if one isn't.
- **Two people never share a name there.** One reading in twelve had put the player beside a namesake, by 20,000 readings at random; whoever goes by the player's name now stays home.
- **The sheet says what comes next:** two evenings with friends, a link to send, or one thing to change.

### 7.21.0 — The doors open where they say

**"Play tonight" asks who's there.** It had opened a list of adventures that began with a campaign. Now it's three choices: by yourself for ten minutes, with friends for two evenings, or one night with five characters ready. The whole list waits under them.

**"Explore the world" opens the globe itself,** turning, with nothing over it, until you take hold. It stays still for a reader who asked for less motion.
- **A first visit on a touch screen says what to do:** "Drag to turn. Tap a name." It fades once you've done either and never comes back.

**On a phone a page over the globe takes the screen,** from under a 104px strip of the globe to the tabs. It had 58% of the stage, inside a page that scrolled as well; now the text is the one thing that scrolls.

**A finished character arrives folded on a phone,** each chapter of the builder one 54px line with its name and what's chosen. A tap opens it, and a chapter a change leaves unfinished opens by itself. A wider window shows every chapter whole, as before.

**Smaller things:**
- **No answer in the Reading stays lit** from the last question's tap.
- **From the Workshop is in the phone's menu,** where it had only been in the foot.
- **"What is Euphonia?" isn't said twice** on the Welcome page, and the page's colors are spelled as the rest of the site spells.

The globe still draws at 60 fps, turning by itself, dragged, and with a page opening and closing over it: a median of 16.7 ms and a p95 of 16.8 or less in Chrome, at 1440x900 at 2x and 390x844 at 3x. In Firefox a page opens and closes over it with the p95 it had before, 16.7.

### 7.21.1 — Euphonia 0.6.2

**Euphonia 0.6.2 (release-2026-12-27b).** One new feature, and a picture for every region.
- **Think for Two,** the Counsellor's at 7th level: take the Help action and tell one friend "Now," "Behind you" or "Think." It's in the builder, and on the 26 sheets here of Counsellors who have it.
- **The World opens each of its nine regions with its picture,** the Reading's own engravings in the book's colors.
- **The books are a third the size,** 51 MB for all nine where they were 145, and a screen reader can follow their headings again. Putting the pages of each book together had dropped the tags that let it.
- **Nine answers in the Reading** say what they were about when the card says them back: "you kept your name from the Hidden," where it had been "you kept your name."

### 7.22.0 — It's wrong

**A line under the Wheel takes it apart.** "This is the map everyone knows. It's wrong." The last two words are a button, and the Plenum had been one small word in the menu. While it shows, the line reads "This is what's really there. Put the Wheel back."

**The six roads light.** Point at one and the rest dim; tap or click and it stays lit, with a line about it under the globe. They're a list of buttons too, for a keyboard or a screen reader.

**Every realm has a sound,** made in the browser as it plays, with its wave drawn at the realm's own point. Sound turns them off.

**The Plenum stays under the glass.** Zooming in had faded it with the Wheel. Now it keeps its strength behind and beside the world, and thins to a fifth in front of it, so the map stays readable.

**No two of its names print over each other:** the roads' earth ends go by the same rule as the realms, and the nearer name stays. The near planes are lettered along their own rings, once a ring has room for a line of type, and a covered name waits for a clear place instead of blinking.

**It moves on an iPhone.** Dragged, the Plenum had run at about 21 fps there, and nothing here had timed one: Safari paints a long 2D path on one thread, and the surface is some 27,000 points. The GPU draws it now, within half a level in 255 of the same picture. On the same phone each second of dragging now has a median of 17 to 20 ms, where it was 47 to 52.
- **A drag asks less of any phone.** Which side of each coast to fill was a tenth of a drag's work, and is 1.4% of it.
- **`scripts/phone-frames.mjs` times a real phone** against the built site.

In Chrome and Firefox it holds 60 fps turning, zoomed, with a road held and a realm sounding: a median of 16.7 ms or less and a p95 of 17.0 or less, at 1440x900 at 2x and 390x844 at 3x.

### 7.22.1 — Euphonia 0.6.3

**Euphonia 0.6.3 (release-2026-12-28).** Six new features for two classes, from 9th level on, all in the builder.
- **The Natural Philosopher** gets Second Causes and Duck! at 9th and Two Birds at 13th. Explosion, Eureka! and The System of the World each do one thing more, and from 9th a Navigator reads the currents without a Reaction.
- **The Mhizha** gets Concord at 9th, which sends a touch spell down the barrel, Corposant at 11th and Discord at 13th, the one thing that stops a Mutapan device.
- **The sheets:** six here have the new features. The 26 of Counsellors with Think for Two now say that "Now" can be a cantrip.

### 7.22.2 — Euphonia 0.6.4

**Euphonia 0.6.4 (release-2026-12-28b).** A small one, mostly on the sheets.
- **Six sheets here have new rounds,** worked out turn by turn: the Ottoman court astrologer, Sarongelug, Ammakka, Simbarashe Moyo, the Chemist and Tonderai Shumba. Three of the six run over two rounds, because what the Natural Philosopher sets off in the first leaves something for the second.
- **Discord, copper shot and The Arc Remembers** use the Mhizha's own save DC, not the one the Tuned Arc Gun gives their spells. For Moyo that's 19, where his sheet had said 22.
- **Every sheet names the book a thing comes from,** *The Player's Book* or *The Classes*, where some had named a file of ours that nobody else has.
- **In the books:** the Children of the Emerald Tablet stand with the crowns and the churches in *The World*, and *The DM's Book* has a page on what class the king is, which is under Notable People here too.

### 7.23.0 — Euphonia 0.6.5

**Euphonia 0.6.5 (release-2026-12-28c).** One new feature, and a price put right.
- **First Matter,** the Forge's at 15th level: take a thing back to what it was made of and forge it again, and once it does its work perfectly. It's in the builder.
- **A healing vista costs one Favor,** like any other. The book had said so since 15 December, and 13 of the sheets here still charged two.
- **Kudzai,** in *The Venice Job*, is the Lion and the Oar.
- **The Children of the Emerald Tablet** have their line back in *The World*'s contents.

**The rooftop knows a 20 when it sees one.** A 20 on the die is a Critical Hit, for you or for him, and rolls two dice for harm; a 1 always misses. Each has its own line, and the die takes a color for a check or a blow. Miss the jump and you hang from the edge of the terrace first, then climb up to find him gone.

**The people in the Reading's pictures are solid now,** in all eleven. A phone shows the middle two thirds of each, and in Chocó that had cut you out of your own picture; it keeps its right side now, and a test holds you inside the frame in every picture you're in.

**Each realm of the Plenum sounds more like itself.** By loudness over time in six bands of pitch, the closest old pair were 0.999 alike, and 15 pairs were over 0.975. Now none is. They take longer to work out, 0.85 s for the slowest in Safari's engine where it was 0.24, so it's done ahead, while the page is idle. That's the iPhone simulator's time, not a phone's.

**For the DM is off the globe.** Each region's chapter had ended with it, folded under a warning to players. It stays in *The World*, and a test fails if a line of it, or a person met only there, turns up on the page.

### 7.23.1 — Euphonia 0.6.6

**Euphonia 0.6.6 (release-2026-12-28d).** No rules changed; two pages of *The World* did.
- **Every power is in the contents:** all 40 in Powers and Factions, from the Children of the Emerald Tablet to the Condolers, with their pages. They're in the PDF's bookmarks too, and each name on the page is a link.
- **The Americas open on the burst channel,** below the Inca high country. The Chocó picture stays in the Reading.

**A realm's name reads over its own wave.** In the Plenum the wave had run through the letters of the House of Song and Chaos; the realm sounding has a halo about its name now, as the globe's names do.

### 7.23.2 — Spells isn't done until the spells are chosen

**The builder asks for the spells left to choose.** Its list of steps had marked Spells done with none chosen: a level 15 Revelator read "0 of 12 prepared spells" and "done" together. It says "to do" now until every cantrip and spell is picked, for each class and feat that has them.
- **It was the only step that did it.** The build takes all 75 subclasses at level 20 with every choice made, unmakes each of the 1,849 choices in turn, and fails if the builder doesn't ask for it. The old engine let 22 go by, every one a spell.

**The sheet's small print is a whole sentence again:** "Adapted in 9 passages."

### 7.23.3 — A click keeps your place

**Welcome to Euphonia stays where you were reading.** Any click in it, on "More about Euphonia" or on plain text, had sent it back to the top: it took the page you were on for a link to that page. Play tonight had the same fault.

**The builder holds still under the pointer.** Pressing something folds an open picker above it, and the page had moved by the picker's height, up to 2,156 px on a phone. What you press stays put now, and "Change" opens the cards where you pressed it. From the keyboard it still scrolls to the choice the focus lands on.

### 7.23.4 — One jump

**The man in the beak crosses the canal once,** in front of the elf. He had slid over it upright as The Tiles opened, and again at the ambush, so the story's one jump came second. He waits at the edge of his own roof through The Tiles now, and wherever else he changes sides he is simply there.
- **A test holds it by every path,** all 24 the choices allow and Back along each, a sixtieth of a second at a time: he is over the canal in the elf's scene and no other. The last release failed it 13 ways.

**In Hindustan's face, on a phone, the runner keeps her head.** It runs longest, and the page had scrolled 5 px past her to show the choice a made Jump leads to. She clears the top by 22 px now, and a test looks in all six themes.

**"Explore the world" turns the globe on a slow connection too.** Pressed before the globe's files had come, even 0.3 s before, it had opened on a globe that stood still.

### 7.23.5 — Euphonia 0.6.7

**Euphonia 0.6.7 (release-2026-12-29).** One line: the Cleric answers to "a temple, a church or a god", in the book's table of classes and on both of the Reading's cards, yours and the people's. No rules changed.
- **The table stays on its page.** The longer line missed fitting by 2 px and had pushed the last two classes on to the next one. Of the nine PDFs' 838 pages, one reads differently.

### 7.23.6 — Euphonia 0.6.8

**Euphonia 0.6.8 (release-2026-12-29b).** The whole book read through, with passages moved to where a reader meets them. No class, sheet or stat block changed its rules.
- **Whither Dragons?** is new in *The Player's Book*: they're real, and where they went depends on how they were treated. *The DM's Book* has a page for the night a party finds one.
- **The Revelator's Vistas opens with "In short",** in the book and in the builder: a door onto a plane, and what comes through it, in one paragraph before the detail.
- **The Danae open in Bhaktapur,** and The Monster Within says first what to tell the table before anyone chooses it.
- **Of the nine PDFs' 842 pages, 318 read differently,** many of them only because the text above them moved.

### 7.23.7 — Euphonia 0.6.9

**Euphonia 0.6.9 (release-2026-12-29c).** One new section in *The Player's Book*, Where Science Is: what the natural philosophers of 1668 know and don't, what can be done without magic, with a spell and in Mutapa, and a default for a player who asks whether a thing exists. No rules changed.
- **It takes pages 60 and 61,** with the table whole on one, so the book is 109 pages. *The Classes* gains one sentence that points to it; the other seven PDFs are the same files.

### 7.23.8 — Euphonia 0.6.10

**Euphonia 0.6.10 (release-2026-12-29d).** The people of the regions are spread across more of the classes, species and backgrounds: 26 sheets are rebuilt, and two people are new, Baltasara Ruiz of Seville and Mahliqa of Ayutthaya. No rules changed.
- **The newer subclasses are named where they belong:** in the Wizard's and other entries of Classes in 1668, in the regions' Natural fits and in the powers' own people. Each background says who comes out of it, in the book and in the builder.
- **The Reading follows the sheets,** with a new class, play line and turns for everyone in it whose class changed. A move borrowed from one of them is said to you: seven new lines on your card.
- **Of the nine PDFs' 846 pages, 165 read differently,** most of them only because the text above them moved. *The World* is 212 pages, two more, and *The Player's Book* 110.

### 7.24.0 — A new Contents, and classes that open

**Contents says what each thing is.** Five groups, from Start here to About this map, and every entry has a line under its name. Each region has its own, in the book's order, and the build stops if one is missing. `#regions` opens the list at the regions, and Back returns to the entry you left by.

**Every class opens.** The classes are on the books tab now: 20 cards, the seven new ones first, each with a line and its facts in words. A new class's page has its opening scene, At a Glance, the chapter's table for choosing a subclass as cards that open, a first fight, people who do it with their sheets, and a way into the builder with the class chosen. A class you know has its place in 1668, what Euphonia adds to it and the book that holds it.
- **They load with the tab that shows them.** In the page itself they had made it 41 KB heavier, compressed, for everyone; it is 1.4 KB heavier.
- **A test follows every entry and every card** to what it opens, on a phone and a desktop, and checks that there's more there than the card said and that Back lands on it.

**A character saved before a subclass was renamed keeps it.** Nine have new names since the builder opened, and a Courtier of Art came back with the subclass empty; it opens as Sight, and still as the one saved.

### 7.24.1 — Euphonia 0.6.11

**Euphonia 0.6.11 (release-2026-12-30).** Most of it is in *The DM's Book*, 55 pages now from 45: The Night Before, for a DM with an hour and nothing written; cities nobody had dug up by 1668, and what became of the Seven Wonders; and the Night Market. No class rules changed.
- **Players hear of the market** in one paragraph of Life in 1668, and a seventh case joins those a caster's license leaves open, the keyhole spell. A Revelator's blazes can lead to the market, in the book and in the builder.
- **The DM's sections stay in the DM's book.** The site has none of their text.
- **Wide tables have the same space beneath them as the others.** Every table of four or more columns in the books had 2 px where the rest have 12.

### 7.24.2 — Subclasses, A to Z

**Every list of subclasses runs A to Z,** past a leading "The": on the class pages and in the builder's menu. The class pages had put the one to start with first, so the Sorcerer opened with Earth and then Allure; it is still marked *Start here*, where it falls. The Counsellor's, the Revelator's and the Warlock's were in the book's order.

### 7.24.3 — Euphonia 0.6.12

**Euphonia 0.6.12 (release-2026-12-30b).** *The Classes* is set in two columns, and is 188 pages, from 286. Not a word changed, and the other eight PDFs are the same files.
- **Core Traits and each class table stay whole.** A table too wide for a column runs across the page, with its heading and introduction.

### 7.24.4 — Euphonia 0.6.13

**Euphonia 0.6.13 (release-2026-12-30c).** *The Classes* keeps its tables with the text around them, and is 189 pages, from 188. Not a word changed, and the other eight PDFs are the same files.
- **A section that opens with a wide table crosses the page with it.** A small table stays whole, with the paragraph that introduces it, and all but three of the roll tables stay whole.

### 7.24.5 — Euphonia 0.6.14, and the Rooftop says what this is

**Euphonia 0.6.14 (release-2026-12-31).** One line of *A First Look*: the lady on the terrace dries her hair by day, since it's near midnight. The Rooftop has it too, and the other eight PDFs are the same files.
- **The first screen says "A fantasy roleplaying setting for fifth edition"** over its title, and offers Play tonight, Make a character and Explore the world under "Run". The picture gives up the room, so "Run" is whole at 402 by 684, 390 by 664 and 1512 by 739 in every theme.
- **A sheet's attack table stands clear.** The number had no room on its right, and ran into the damage in the sheet that opens over the page ("+41d4 + 2"). It is under its heading now. In Hindustan's face two sheets ran 12 px off a phone; none does.
- **The Reading's Attack button knows a 20 and a 1:** a Critical Hit, with its dice doubled, and a miss.
- **"Book (charms and receipts)" is one item** in the builder's gear, not two.
- **A link into another tab opens it at the top.** On a computer the builder had opened 2,500 px down. Back returns to your place on the Rooftop; it had gone to the top of the panel.

### 7.24.6 — A Champion's 19

**In the Reading, a Champion's 19 is a Critical Hit if it lands,** with its dice doubled, and the help under the roll says so. The range is read from the rule's own words (Improved Critical's 19 at level 3, Superior Critical's 18 at 15) for weapons and Unarmed Strikes. Four of the Reading's people are Champions; everyone else's 19 is as it was.

### 7.25.0 — Sheets that roll

**The numbers on a sheet roll,** in the builder and on the 203 ready-made characters: ability modifiers, saves, skills, Initiative and attacks. An attack rolls to hit, then offers its damage, doubled for a Critical Hit; each beam of a cantrip rolls by itself, and a spell that forces a save shows its DC.
- **Advantage and Disadvantage last one roll,** with both dice shown. Where the sheet knows of a Disadvantage it is rolled, with its reason, and Advantage cancels it.
- **The result stays in view** at the foot of the sheet, with the last five rolls and what may add to the damage, named and not added. None of it prints.
- **Copy for Roll20** copies the roll as a line for its chat, "Stealth: [[1d20+5]]". The page throws the same formula it copies, and the Reading's dice are the same ones.
- **Nine ready-made sheets have an attacks table,** and theirs roll. The others give their attacks in prose, which is left as written.

**A new character starts with as many magic items as the rules' table gives, and no more:** 1 at level 3, 2 at level 5, 6 at level 11, 10 at level 17. The class's own gear had come on top, so a level 3 Revelator had four. It has the first of the table's places now, the rest is listed for the DM to give, and nobody starts with an item they can't attune to. A saved character shows the new count when it is opened.

**On the Rooftop, the leap always reaches the moon.** She turned to land on a timer, 650 ms after the die, so a phone that stalled for a second as she jumped never showed her cross it. She lands once she has arrived. On a computer she is before the moon for 800 ms, as she was; slowed twenty times, 567 ms, from none.

### 7.25.1 — A roll in view

**A number pressed at the top of the builder shows its result.** On a computer the sheet runs past the foot of the window until the page is scrolled, and the strip with it, so a roll at 1280 by 900 landed 131 px out of sight. The page now comes up by what is hidden.

### 7.26.0 — The dice tray

**A roll is a picture now.** The strip at a sheet's foot is a tray in the theme's own wood. The die falls in it, turns over nine times in half a second and lands, with what it was and how it adds up beside it, and the total large at the right. The words a screen reader hears are the ones it heard before, and so are the lines for Roll20.
- **Each die has its shape,** d4 to d20, drawn with a lit side, a shaded side and its edges. With Advantage both show, the one that doesn't count small and faded. A Critical Hit turns the total gold; a 1 turns the die gray and tips it over. More than ten dice are one die and a count.
- **Damage is one wide button** with its dice on it. The hit shrinks to a line above what it rolls.
- **A number that rolls sits in a thin box,** filled while its roll is in the tray. A skill's or an attack's whole row can be pressed, 44 px tall on a phone.
- **The Rooftop's die and the Reading's are the same die.** The Reading's buttons no longer move 6 px on a phone when a roll lands.
- **A ready-made sheet's "Weapon attack" box rolls to hit,** on the 32 that have one, with its note beside the result.
- **Every word on the tray holds 4.5 to 1 in all six themes,** the faded ones too. For a reader who wants no movement the dice are down at once.

**Back from another tab always returns to your place.** The Books page scrolled itself to the top, and the browser gave a place back while the shorter tab still showed, so which won was a race.

**The builder's sheet fits a phone 360 px wide.** Its abilities ran 12 to 38 px off the side in three themes.

### 7.26.1 — A proficient save's mark

**In the builder, a proficient save is marked by a ● before its ability,** as on the ready-made sheets, and a screen reader hears "proficient". The word had wrapped under the save's box on a phone and made its row 58 px tall; every row is 36 px now, in all six themes at 360 px.
- **Copy for Roll20 stays on the line of the Advantage buttons** at 390 px in every theme, and at 360 in four. Qing's and Hindustan's wider faces still wrap there.

### 7.27.0 — Contents on every tab

**Contents is in the bar on every tab,** not only over the globe: in the bar on a computer, under Menu on a phone. It opens in the globe's panel, where its pages are.
- **Put away with nothing chosen, it goes back** to the tab it was opened over, as far down as it was. A Rooftop fight stands as it stood.
- **The bar still takes one line on a laptop.** Its small capitals are set closer between 701 and 1850 px, so with the extra word the line holds in windows as narrow as before, in all six themes.
- **On a phone, closing Contents gives the keyboard back to Menu,** where it had been lost.

### 7.28.0 — The Plenum, from under the globe

**The Plenum's button is gone from the bar.** The line under the globe turns the Wheel to the Plenum and back, and a screen reader hears which way its button turns.
- **The globe's bar is about 100 px shorter,** so it takes one line in narrower windows: from 1404 to 1612 px by theme, where it was 1490 to 1707. The closer spacing now stops at 1750 px.

### 7.29.0 — A natural 1, a natural 20

**The die shows its two ends on any roll,** a check, a save or Initiative as well as an attack. A 1 goes gray and slumps, and a 20 flashes the tray once. The total keeps its color and nothing more is said: a check doesn't fail on a 1 or succeed on a 20.
- **Of two dice, only the one that counts moves.** The other stays small and still, but a 20 there keeps its full color with a bright edge, and a 1 goes gray, so neither is missed.
- **The Reading's die does the same,** and its gray is lighter: the number on it fell short of 4.5 to 1 against the sheet's own gray, and now holds it in all six themes.

### 7.30.0 — The earth ends, each in its own place

**The Plenum's six earth ends no longer pile up.** Every road set out from the same point of the Middle World, so the Maelstrom's mark and the Hearth's stood on each other in 99% of views. Now each road leaves from a point of its own, still on the Middle World inside the globe, and the worst pair crowds in 49%.
- **The build chooses them** (`scripts/euphonia-plenum.mjs`): of every way each road could take on the surface, the six that bend most gently in the opening view while keeping the marks apart. The sharpest turns 77° to 83° in 12 px, a round sweep and not a hook.
- **The opening view reads.** All six names stand whole there, on a computer and a phone, where two or three of them were hidden; Elysium's does too. Each earth end's name keeps one side of its mark, outward, left or right, however the globe turns. On a phone Acheron's name gives way: every set that kept it put a hook in a road.
- **The Wells and the Source Mists come out low,** as the book has them: at the Tree's roots and at the Lower World's edge. The mark by Elysium is the Foot of the Mountain's; no way in the build tries brings the Maelstrom's up there.
- **The realms stand about 4% farther out,** the drawing now being fitted to the roads' own courses.
- **The build fails if any two crowd in more than half the views,** or the opening view loses a name, has two marks touching or lets a low end rise. It sets the names by widths measured from the six themes' faces (`scripts/plenum-widths.mjs`), and a browser test holds those to the page.

### 7.31.0 — The Plenum moves

**The Plenum turns in all four of its dimensions,** where it used to spin in one plane. To its spin it adds a turn through the fourth dimension, all the way round in 71 seconds, so the surface passes through itself; two smaller swings beside that; and a lean of 24° that travels round as a top's does. No two share a beat, so it never visibly repeats (`euphonia.plenum.motion.js`).
- **It opens as it did.** The opening view holds for two seconds, the same as 7.30.0's to 1 part in 255 in three themes at both sizes, and the motion eases in over four and a half.
- **Nearer is larger, heavier and brighter, and the fourth dimension is color:** the theme's blue away from us, its gold toward us. At home the whole surface lies away, so it starts blue and the gold comes round. As the motion eases in the surface comes up to the mock-up's strength, its blue as bright as the gold in every theme (some themes' sea is nearly gray), and each name takes a soft halo of the ground, drawn once and kept (stroked anew each frame, they took Safari to 24 ms a frame). It goes back down as it flattens. Two small lights travel each road outward.
- **It always flattens into the Wheel.** Every turn comes home the short way, after any length of motion, to within rounding.
- **It waits for the reader.** On a name, or with a panel open, it slows to a quarter of its pace. Pause stops it where it is. Under reduced motion it's the opening view, still, with the color and the weight but not the larger and smaller: that hid Elysium's name and Arcadia's on a phone.
- **Nothing jumps.** At 1440 x 900 the fastest point goes 2.7 px a frame and a name 4. A road can come to cross the boundary in another place from one frame to the next, which threw its mark 282 px. The mark now fades out where it was and in at the new crossing, and stays within 4 px of its ring.
- **Lines curve where they used to snap.** The page's scale changed three times over at the globe's edge, up and down, so the Middle World's line broke there; in motion one scale eases into the other. A road's corners are rounded as it's drawn, its ends and its realms kept where they are.
- **It fades before it reaches the edge.** The surface and the roads go out over the last tenth of the window; the names stay whole.
- **60 frames a second held,** dragging, in Chrome, Firefox and the iPhone simulator's Safari, at 1 to 2 ms more script a frame. Where frames still come slowly for a second, the mesh gives up every other line before the motion gives up any, and takes them back if that didn't help.

### 7.31.1 — The Bridge's loose end

**A road never ends where there's no mark.** When the Bridgehead's crossing went and its mark came in at another, the Bridge's line ran there after it, off past the window's edge and back, with its tip loose for nearly two seconds (about 15 seconds in). Now the stretch between the two crossings fades in or out whole, in the 0.3 s the mark takes. A test holds every point of every road to that pace over forty stretches of an hour.

### 7.31.2 — A tab left open over a deploy

**The builder wouldn't open in a page loaded before 7.31.1 went out.** A tab's code loads when it's first opened, by a name only its own build has, and each deploy deleted the last build's files. Nothing on the page said so.
- **The deploy keeps them a week,** counted from when a build first leaves a file out, not from the file's age: after a quiet month the last build's files are still the ones open pages want. From 7.31.0 to 7.31.1 that is four files of 107 (`scripts/keep-assets.mjs`). Each deploy checks that one of them is still served.
- **After that the page loads itself again,** once, on the tab that was asked for, with the character that was on the builder's screen (`euphonia.newer.js`). It asks first whether the site has been replaced; a dropped line loads nothing again.

### 7.32.0 — The jump

**The Plenum goes all at once.** After its two seconds' hold it gathers as something nearing the speed of light does: half-way through the 2.2 seconds it has barely stirred, and then it's away. Its clock runs at 4.2 times its pace for a moment and settles by e every 0.9 s. It had eased in evenly over four and a half seconds.
- **Once a visit.** Put away for the Wheel and brought back, it goes straight on from where it was, with no hold and no second jump. Off Pause or off a name it eases in as before, and left in the middle of the jump it still lands on the Wheel to within rounding.
- **It comes back as it was left.** Flattening can close the crossing an earth end's mark stands at, and the road came back by another: the Bridge's, clean across the globe, its end 351 px away. Now a mark that loses its crossing on the way waits, unseen, until that one opens again, and comes back within a few pixels of where it was.
- **Fast, and nothing skips.** In the jump's quickest frame a point goes 32 px at 1440 x 900, where its settled pace is under 3. In frames a quarter as long everything goes less than half as far, and every name keeps to its point, so none has to fade. The marks' limit opens as the clock speeds up, and closes with it.
- **The earth ends' marks stay lit as it starts.** Each hopped from point to point along its road as the motion came up, and was taken for one that had leapt: on a 240 Hz display one mark in nine was out. Now each slides to its crossing, and 1 in 600 is.
- **Turning to the Wheel and back is smooth in Safari.** Every step of the way remade each name's halo and each realm's light, and drew the whole Plenum twice. In the iPhone simulator it took 50 to 78 ms a frame for 0.7 s; now it holds 17. The halos are made one a frame during the hold, where making them together cost a 65 ms frame as the motion began.
- **60 frames a second held** through the jump and dragging, in Chrome, Firefox and the simulator's Safari.

### 7.33.0 — The inner planes

**Zoom in on the Plenum and the inner planes stand about the world as an armillary sphere, each opposite the plane that answers it.** The Hidden faces the Ghostlands on the nearest ring, Fire, Air, Water and Earth go round the next in that order, and Positive Energy faces Negative on the widest. Each ring leans and turns in its own way, passing before the world and behind it.
- **Opposite by construction.** A ring's planes are spaced evenly round it and turn with it, so no moment of the motion can part a pair. The build holds the table (`euphonia.armillary.js`) to the book's planes.
- **Each ring's color runs from plane to plane,** the same in every theme: Fire is red-orange and Water blue in all six. Negative Energy is a dark disc with a thin violet rim. Every name is 4.6 to 1 or better on the ground, the sea and the land.
- **The planes that answer none keep a flat, quiet ring each:** the Border Ethereal, the Deep Ethereal and the Astral, with one name apiece. These replace the names that ran along the rings.
- **Said as well as shown.** The page's description of the Plenum names the three rings and who faces whom, from the same table.
- **They come in with the zoom,** from the whole globe to one and a half times it, and the mesh drops to about half its strength. The whole globe is as it was, pixel for pixel, and so is the Wheel, turned to from mid-motion or zoomed in. Flattening lays the rings flat and puts them away first. Pause stops them, and under reduced motion they stand leaning and still.
- **60 frames a second held** zoomed in and dragging, in Chrome, Firefox and the iPhone simulator's Safari. A gradient that goes round (`createConicGradient`) took Firefox from 3 ms of script a frame to 11; the same colors laid straight along each arc take 3.
- **A failed build says why.** The prerender step ran after a failure and covered the real error with its own.

### 7.33.1 — The realms' lights at the edge

**A realm's glow was cut off in a straight line where it met the edge of the globe's area.** The surface, the roads and the planes fade out over the last tenth of the window, but the glows were drawn after that fade. Now they're drawn before it, and each realm's own point fades with them. The names stay whole. Zoomed in on a phone, the outermost pixels stood as high as 255 of 255 as a realm crossed; now they reach 3 at most. It costs no more script a frame in Chrome, Firefox or the iPhone simulator's Safari.

### 7.34.0 — The inner planes in orbit

**Zoomed in on the Plenum, the inner planes now ride three tilted orbits about the world, by Kepler's laws.** They had gone round three leaning rings. Who faces whom, the names, the colors, the flat rings and the coming in with the zoom are as they were.
- **The tilts are the Plenum's own.** Put 0 for the 1 in its equation, z1^6 + z2^6 = 1, and it is six flat planes through the middle, three pairs of opposites: three orbits. Turned in four dimensions, each stands in three as an axis of its own, and the three axes are always 60 degrees apart. They turn as the surface does, at a quarter of its pace, and with the reader's drag in full.
- **Each pair is a double star,** two bodies of equal weight, each on its own ellipse with the world at its focus: straight across from each other at every moment, near together and far together. The elements are two such pairs, square to each other.
- **Equal areas in equal times,** and years that go as the 3/2 power of the size: 36, 45 and 51 seconds.
- **Each plane trails its own color** back to where the next on its orbit is, in place of the rings' blended color. It's larger and brighter the nearer it comes to the world, the Hidden and the Ghostlands most.
- **Held still, all eight are in sight,** clear of the world and of one another. The motion opens from that same moment, so nothing jumps when it starts.
- **None leaves the window as they come in.** The orbits draw in by up to a tenth where it's small for them, to stay inside the fade at its edge, but never so far that the nearest plane touches the world. Over an hour the least any light fell to was 0.35 of its strength at 1920 x 885, and 0.29 at 1920 x 960. Closer in they pass out of view, as the world's edge does.
- **The whole globe and the Wheel are pixel for pixel as they were,** the Wheel turned to from rest, in motion and zoomed in. Zoomed in and dragging, 60 frames a second held in Chrome, Firefox and the iPhone simulator's Safari, with no more script a frame than the rings took (2.9, 5.4 and 4 ms).

### 7.34.1 — The Negative, the others' size

- **Negative Energy's glow is the same size as any other plane's at the same distance.** It had been drawn 1.7 times as wide, and it took over the view when it came near: 144 pixels across at its nearest, now 85. The disc, the rim and the colors are as they were. At its farthest in sight the disc is 9 pixels across, and it still reads as a dark one.

### 7.34.2 — The Negative, drawn as the others are

- **Negative Energy is the same light as the other planes, black where they're white and purple for their color.** Its dot had filled 42% of its glow, with a bright ring round it. It's now drawn by the same lines as theirs, so its dot, its glow and its dimming with distance can't differ from them.
- **The test of the die's tumble watches it tumble.** It had looked for movement once the die was down, and on a busy machine the last of it could be over.

### 7.35.0 — What a reader meets first

- **Ice Knife and Arcane Hand are attacks.** Each showed a saving throw beside its attack's damage. Ice Knife now attacks for 1d10 Piercing, then, hit or miss, gives its Dexterity save against 2d6 Cold: the Cold can always be rolled, and a Critical Hit doubles only the Piercing. Arcane Hand shows its Clenched Fist. They're the only two spells that attack and force a save as well, and the build fails if a third appears.
- **Scorching Ray rolls its three rays,** each with its own attack and damage, as Eldritch Blast's beams did. The sheet says so the same way for both: "3 rays, 2d6 Fire each".
- **Armor the builder buys replaces the kit's,** which is sold for half its price as the SRD has it, and is never more than the character can carry. A level 5 Revelator with Strength 8 had a Breastplate and the kit's Scale Mail, 129.76 lb. of a possible 120. Over 760 characters, armor was bought for 436 and overloaded none. Where the player says to wear the kit's own, nothing is bought or sold.
- **A tab that doesn't load says so,** with a Try again button, which loads the page again on that tab. The globe had stayed blank, and the builder had waited for good. The message stands in the middle of the same room in every tab, the classes' included, with nothing drawn behind it.
- **Saved characters that can't be read are set aside, never written over,** and every one that can be is kept, even from a list cut off in the middle. One damaged list had stopped the builder from opening.
- **"Roll an Intelligence check",** for those who hear the page. It had said "a".

### 7.35.1 — Euphonia 0.6.15, and the planes' opposites from the book

**Euphonia 0.6.15 (release-2027-01-02).** Three of the nine PDFs are new: *The Classes*, *The Player's Book* and *Life on the Border*. The other six are the same files.
- **The Forge beats one thing into another.** Swords and Plowshares stands at level 11 in place of The Span, and *Animate Objects* at 17 in place of *Wall of Stone*, on the site, the sheets and in the builder. The Forge's Walker's Spear does the same with no fire.
- **The Plenum's opposites are the book's.** Who faces whom among the inner planes was the site's own table, because the book didn't say. It does now, and where the book is on the machine the build fails if the two differ. The pairs are as they were.
- **The Classes is 188 pages, from 189.** In the PDFs a line ending in a colon stays with the list after it, and a gap inside a chapter is closed.
