// First, so that in capture mode the clock and the seed are in place before
// anything else reads them.
import { CAPTURE } from './utils/capture.js';
import { initColophon }    from './components/colophon/colophon.js';
import { anyPanelOpen, prefersReducedMotion } from './utils/sceneKit.js';
import { SCENES, sceneAria } from './scenes/registry.js';
// Every scene's accent, for the scenes' stylesheets; here, so it is on the
// page before any scene loads.
import 'virtual:scene-accents.css';
// The counts the nav and the shelves are sized by, from the registry.
import 'virtual:landing.css';

// iCloud's conflict copies ("sphere 2.js") sit beside the scenes in a synced
// checkout; built, a stale one breaks the build or ships as a stray chunk.
const sceneModules = import.meta.glob([
  './scenes/*/*.js',
  '!./scenes/*/*.worklet.js',
  '!./scenes/*/* [0-9]*.js',
]);
function loadSceneModule(name) {
  const id = `./scenes/${name}/${name}.js`;
  const loader = sceneModules[id];
  if (!loader) {
    return Promise.reject(new Error(
      `scene "${name}" is in the registry but ${id} does not exist — a scene's folder and entry file must both be named after its registry key`));
  }
  return loader();
}

const sceneModulePromises = {};
function loadSceneCreate(name) {
  const entry = SCENES[name];
  sceneModulePromises[name] ??= loadSceneModule(name).catch(err => {
    delete sceneModulePromises[name];
    throw err;
  });
  return sceneModulePromises[name].then(mod => mod[entry.exportName]);
}
function prefetchScene(name) {
  if (Object.hasOwn(SCENES, name)) loadSceneCreate(name).catch(() => {});
}

let activeScene  = null;
let fullInstance = null;
let lastTrigger  = null;
let sceneLoadFailed = false;
let pendingFocusFrame = 0;

const previews = {};
const previewOnScreen = {};
let previewsSuspended = false;

function syncPreviewPlayback() {
  previewsSuspended = Boolean(activeScene) || document.hidden;
  for (const [name, instance] of Object.entries(previews)) {
    instance?.setPaused?.(previewsSuspended || previewOnScreen[name] === false);
  }
}

// The hash this page last pushed, until its hashchange arrives. That event is
// queued as a task, so a flag set and cleared around the push would already be
// clear when it fires; matching the hash itself is what tells our own push
// from a visitor's Back or Forward.
let pushedHash = null;

// Each open scene is its own page to a visitor, so it gets its own title.
const SITE_TITLE = document.title;
let pageTitle = SITE_TITLE;
let pmGlimpseTimer = null;
function setPageTitle(title) {
  pageTitle = title;
  clearTimeout(pmGlimpseTimer);
  document.title = title;
}

function navIconFor(sceneName) {
  return document.querySelector(`.nav-icon[data-scene="${sceneName}"]`);
}


function parseHash() {
  let raw;
  // An address that isn't valid percent-encoding ("#%") names no scene.
  try { raw = decodeURIComponent(location.hash.replace(/^#/, '')); } catch { return { scene: null, pieceId: null, arg: null }; }
  const slash = raw.indexOf('/');
  const rawKey = slash === -1 ? raw : raw.slice(0, slash);
  const rest = slash === -1 ? undefined : raw.slice(slash + 1);
  const scene = Object.hasOwn(SCENES, rawKey) ? rawKey : null;
  const isPiece = rest !== undefined && /^\d+$/.test(rest);
  return {
    scene,
    pieceId: scene && isPiece ? Number(rest) : null,
    arg: scene && rest !== undefined && !isPiece && rest !== '' ? rest : null,
  };
}

function setHash(sceneName, pieceId, { push = true, arg = null } = {}) {
  const suffix = pieceId ? `/${pieceId}` : (arg ? `/${arg}` : '');
  const next = sceneName ? `${sceneName}${suffix}` : '';
  if (next) {
    if (push) {
      const before = location.hash;
      location.hash = next;
      // The same hash again fires no event, so there's nothing to expect.
      if (location.hash !== before) pushedHash = location.hash;
    } else {
      history.replaceState(null, '', `${location.pathname}${location.search}#${next}`);
    }
  } else if (location.hash) {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

const overlay      = document.getElementById('experience-overlay');
const expContainer = document.getElementById('experience-container');
const expHeading   = document.getElementById('experience-heading');
const expError     = document.getElementById('experience-error');
const expReload    = document.getElementById('experience-error-reload');
const landing      = document.getElementById('landing');
const siteTitle    = document.getElementById('site-title');
const titleRow     = document.getElementById('site-title-row');
const pmNav        = document.getElementById('pm-nav');
const fsToggle     = document.getElementById('fullscreen-toggle');
const skipLink     = document.querySelector('.skip-link');
const chromeRoot   = document.getElementById('scene-chrome');

const CROSSFADE_MS = (() => {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue('--scene-crossfade').trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 600;
  return raw.endsWith('ms') ? n : n * 1000;
})();

function setActiveIcon(sceneName) {
  document.querySelectorAll('.nav-icon').forEach(b => {
    b.classList.toggle('active', b.dataset.scene === sceneName);
  });
}


const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]';

const onScreen = (el) => {
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true });
  }
  if (el.getClientRects().length === 0) return false;
  if (getComputedStyle(el).visibility === 'hidden') return false;
  return !(el.closest('details:not([open])') && !el.closest('summary'));
};

function collect(root) {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(el =>
    el.tabIndex !== -1 &&
    !el.closest('[hidden]') &&
    !el.disabled &&
    onScreen(el)
  );
}
function overlayFocusables() {
  const sceneChrome = Array.from(document.querySelectorAll('.pm-scene-chrome'))
    .filter(el => !overlay.contains(el))
    .flatMap(el => (el.matches(FOCUSABLE) ? [el] : []).concat(collect(el)))
    .filter(el => el.tabIndex !== -1 && !el.closest('[hidden]') && !el.disabled && onScreen(el));
  const siteChrome = [skipLink, ...document.querySelectorAll('.nav-icon, .nav-tool'), siteTitle]
    .filter(el => el && !el.hidden && onScreen(el));
  return [...new Set([...collect(overlay), ...sceneChrome, ...siteChrome])]
    .sort((a, b) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
}

function showSceneLoadError() {
  overlay.classList.remove('pm-loading');
  overlay.classList.add('pm-load-error');
  if (expError) expError.hidden = false;
}
function clearSceneLoadError() {
  sceneLoadFailed = false;
  overlay.classList.remove('pm-load-error');
  if (expError) expError.hidden = true;
}
expReload?.addEventListener('click', () => location.reload());

// Opening a scene, and fading back to the gallery. A click during either is
// dropped, but the address has already moved by the time its Back or Forward
// is heard, so it's followed once the page is free.
let transitioning = false, returning = false;
let addressMoved = false;

function followAddress() {
  if (transitioning || returning) { addressMoved = true; return; }
  addressMoved = false;
  const { scene, pieceId, arg } = parseHash();
  if (scene) expandScene(scene, navIconFor(scene), pieceId, arg);
  else { returnToGallery(); dropUnknownHash(); }
}
const catchUp = () => { if (addressMoved) followAddress(); };

function expandScene(sceneName, triggerEl = null, pieceId = null, sceneArg = null) {
  if (transitioning) return;
  if (activeScene === sceneName && !returning && !sceneLoadFailed) {
    // Back and Forward within one crossfade come back to a scene already
    // faded out.
    overlay.classList.add('active');
    if (sceneArg) { fullInstance?.applyArg?.(sceneArg); setHash(sceneName, null, { push: false, arg: sceneArg }); return; }
    if (pieceId) fullInstance?.openPieceById?.(pieceId);
    else fullInstance?.closePiece?.();
    return;
  }
  lastTrigger = triggerEl;

  const swapping = activeScene !== null;

  function mountNext() {
    if (addressMoved) { transitioning = false; catchUp(); return; }
    if (fullInstance) {
      fullInstance.dispose();
      fullInstance = null;
      expContainer.innerHTML = '';
    }

    clearSceneLoadError();
    activeScene = sceneName;
    setActiveIcon(sceneName);
    setHash(sceneName, pieceId, { arg: sceneArg });
    setPageTitle(`${SCENES[sceneName]?.label ?? sceneName} — ${SITE_TITLE}`);

    landing.style.display = 'none';
    syncPreviewPlayback();
    overlay.classList.add('active');
    overlay.dataset.scene = sceneName;
    const overlayBg = SCENES[sceneName]?.overlayBg;
    if (overlayBg) overlay.style.setProperty('--overlay-bg', overlayBg);
    else overlay.style.removeProperty('--overlay-bg');
    overlay.setAttribute('aria-hidden', 'false');
    const spec = SCENES[sceneName];
    overlay.setAttribute('aria-label', spec ? sceneAria(spec) : 'Full screen experience.');
    if (expHeading) expHeading.textContent = SCENES[sceneName]?.label ?? 'Full screen experience.';
    chromeRoot?.setAttribute('aria-labelledby', 'experience-heading');

    let loadingShown = false;
    const loadingTimer = setTimeout(() => {
      loadingShown = true;
      overlay.classList.add('pm-loading');
    }, 150);

    loadSceneCreate(sceneName).then(create => {
      clearTimeout(loadingTimer);
      if (loadingShown) overlay.classList.remove('pm-loading');
      if (activeScene !== sceneName) return;

      fullInstance = create(expContainer, {
        preview: false,
        initialPieceId: pieceId,
        initialArg: sceneArg,
        onStateChange: str => setHash(sceneName, null, { push: false, arg: str || null }),
        onPieceChange: id => { setHash(sceneName, id, { push: false }); },
      });
      // Focusable by script so a keyboard starts inside the scene; in the tab
      // order only where the container is itself the control.
      expContainer.setAttribute('tabindex', SCENES[sceneName].keysOnContainer ? '0' : '-1');
      cancelAnimationFrame(pendingFocusFrame);
      pendingFocusFrame = requestAnimationFrame(() => {
        pendingFocusFrame = 0;
        if (activeScene === sceneName) expContainer.focus();
      });
      transitioning = false;
      catchUp();
    }).catch(() => {
      clearTimeout(loadingTimer);
      transitioning = false;
      if (activeScene !== sceneName) return;
      sceneLoadFailed = true;
      showSceneLoadError();
      catchUp();
    });
  }

  transitioning = true;

  if (swapping && !prefersReducedMotion()) {
    overlay.classList.remove('active');
    setTimeout(mountNext, CROSSFADE_MS);
  } else {
    mountNext();
  }
}

function returnToGallery() {
  if (transitioning || returning || !activeScene) return;
  returning = true;

  cancelAnimationFrame(pendingFocusFrame);
  pendingFocusFrame = 0;
  overlay.classList.remove('active');
  overlay.setAttribute('aria-hidden', 'true');
  clearSceneLoadError();
  setHash(null);
  setPageTitle(SITE_TITLE);

  function finish() {
    returning = false;
    if (fullInstance) { fullInstance.dispose(); fullInstance = null; expContainer.innerHTML = ''; }
    delete overlay.dataset.scene;
    overlay.style.removeProperty('--overlay-bg');
    if (expHeading) expHeading.textContent = '';
    chromeRoot?.removeAttribute('aria-labelledby');
    activeScene = null;
    setActiveIcon(null);
    landing.style.display = '';
    syncPreviewPlayback();
    window.dispatchEvent(new Event('resize'));
    lastTrigger?.focus();
    catchUp();
  }

  if (prefersReducedMotion()) finish();
  else setTimeout(finish, CROSSFADE_MS);
}

document.querySelectorAll('.nav-icon[data-scene]').forEach(btn => {
  const scene = btn.dataset.scene;
  btn.addEventListener('pointerenter', () => { prefetchScene(scene); pmGlimpse(scene); });
  btn.addEventListener('touchstart', () => prefetchScene(scene), { passive: true });
  btn.addEventListener('click', () => {
    if (activeScene === scene && !sceneLoadFailed) {
      returnToGallery();
    } else {
      expandScene(scene, btn);
    }
  });
});

siteTitle.addEventListener('click', returnToGallery);
siteTitle.addEventListener('pointerenter', () => pmGlimpse(siteTitle.dataset.glimpse));

document.addEventListener('keydown', e => {
  if (!activeScene) return;
  if (e.key === 'Escape') {
    if (anyPanelOpen()) return;
    returnToGallery();
    return;
  }
  if (e.key !== 'Tab') return;
  const els = overlayFocusables();
  const first = els[0] ?? expContainer;
  const last = els[els.length - 1] ?? expContainer;
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === expContainer)) {
    e.preventDefault(); last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault(); first.focus();
  }
});

document.querySelectorAll('.preview-wrapper[data-scene]').forEach(w => {
  const container = w.querySelector('.preview-container');
  const scene = w.dataset.scene;
  container.addEventListener('pointerenter', () => { prefetchScene(scene); pmGlimpse(scene); });
  container.addEventListener('touchstart', () => prefetchScene(scene), { passive: true });
  container.addEventListener('click', () => expandScene(scene, container));
});

// The tiles scroll inside #landing, which clips them, so both observers
// measure in #landing's box: with the viewport as root, a margin stops at
// #landing's edge. A preview plays while its tile is in view, and is made a
// screen ahead of it, so it is drawn and ready when it scrolls in.
const PREVIEW_SEEN = { root: landing };
const PREVIEW_NEAR = { root: landing, rootMargin: '100% 0px' };

const previewVisibility = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => {
      if (activeScene) return;
      for (const entry of entries) {
        const name = entry.target.closest('.preview-wrapper')?.dataset.scene;
        if (name) previewOnScreen[name] = entry.isIntersecting;
      }
      syncPreviewPlayback();
    }, PREVIEW_SEEN)
  : null;

// A preview is created the first time its tile comes within a screen of view.
// On desktop the shelves end within a screen of the fold, so all of them are
// due at once; on a phone a shelf further down costs nothing until it is
// scrolled toward.
async function createPreview(name, el) {
  try {
    const create = await loadSceneCreate(name);
    previews[name] = create(el, { preview: true });
    previewVisibility?.observe(el);
  } catch (err) {
    console.warn(`preview "${name}" did not load`, err);
  }
  syncPreviewPlayback();
}

// Due previews are made one at a time, the nearest tile first, each after the
// page has painted the last: made together, a desktop's ten WebGL previews held
// Safari's tiles black for over two seconds (7.14.4, Safari's Timelines: load
// at 3.1 s, the CPU at 92%). Their modules still load in parallel as they fall
// due; only the making waits its turn.
const duePreviews = [];
let makingPreviews = false;
const afterNextPaint = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));

function previewDue(name, el) {
  prefetchScene(name);
  duePreviews.push([name, el]);
  if (!makingPreviews) makeDuePreviews();
}

async function makeDuePreviews() {
  makingPreviews = true;
  while (duePreviews.length) {
    await afterNextPaint();
    const top = ([, el]) => el.getBoundingClientRect().top;
    duePreviews.sort((a, b) => top(a) - top(b));
    await createPreview(...duePreviews.shift());
  }
  makingPreviews = false;
}

function initPreviews() {
  const entries = Object.keys(SCENES)
    .map(name => [name, document.getElementById(`preview-${name}`)])
    .filter(([, el]) => el);

  if (!('IntersectionObserver' in window)) {
    for (const [name, el] of entries) previewDue(name, el);
    return;
  }
  const nameOf = new Map(entries.map(([name, el]) => [el, name]));
  const creator = new IntersectionObserver(observed => {
    for (const entry of observed) {
      if (!entry.isIntersecting) continue;
      creator.unobserve(entry.target);
      previewDue(nameOf.get(entry.target), entry.target);
    }
  }, PREVIEW_NEAR);
  for (const [, el] of entries) creator.observe(el);
}

// A capture draws one scene; the landing's tiles would only take its time.
if (!CAPTURE) initPreviews();

document.addEventListener('visibilitychange', () => {
  fullInstance?.setPaused?.(document.hidden);
  syncPreviewPlayback();
});

window.addEventListener('pagehide', () => {
  try { fullInstance?.dispose?.(); } catch {  }
  fullInstance = null;
  for (const instance of Object.values(previews)) {
    try { instance?.setPaused?.(true); } catch {  }
  }
});

// pagehide disposed the open scene, so a page brought back from the
// back/forward cache shows its overlay empty. The URL still names the scene:
// mount it again from there. A scene still loading at pagehide mounts itself.
window.addEventListener('pageshow', e => {
  if (!e.persisted) return;
  if (activeScene && !fullInstance && !transitioning) {
    const scene = activeScene;
    const { pieceId, arg } = parseHash();
    activeScene = null; // or expandScene would take it as already open
    expandScene(scene, lastTrigger, pieceId, arg);
  }
  syncPreviewPlayback();
});

function dropUnknownHash() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

const initialHash = parseHash();
if (initialHash.scene) expandScene(initialHash.scene, navIconFor(initialHash.scene), initialHash.pieceId, initialHash.arg);
else dropUnknownHash();

window.addEventListener('hashchange', () => {
  const ours = location.hash === pushedHash;
  pushedHash = null;
  if (!ours) followAddress();
});

skipLink?.addEventListener('click', e => {
  e.preventDefault();
  (activeScene ? expContainer : landing).focus();
});

window.addEventListener('pm:navigate', e => {
  const { scene: targetScene, pieceId } = e.detail ?? {};
  if (targetScene && Object.hasOwn(SCENES, targetScene)) {
    expandScene(targetScene, navIconFor(targetScene), pieceId ?? null);
  }
});

initColophon();

const PM_GLIMPSE_WORDS = {
  sphere: 'zen archery',
  butterfly: 'complexity',
  scroll: 'savagery',
  theater: 'light entertainment',
  orbiter: 'atmosphere',
  orrery: 'will',
  library: 'medium',
  beamline: 'emergence',
  harmonics: 'vibe',
  outside: 'bloom',
  apollo: 'absorption',
  psyshell: 'residue',
  medium: 'deux',
  title: 'secrets',
};
function pmGlimpse(key) {
  if (!key) return;
  if (Math.random() >= 0.01) return;
  const word = PM_GLIMPSE_WORDS[key];
  if (!word) return;
  document.title = word;
  clearTimeout(pmGlimpseTimer);
  pmGlimpseTimer = setTimeout(() => { document.title = pageTitle; }, 1100);
}

function glimpseKeyFor(node) {
  const el = node instanceof Element
    ? node.closest('[data-glimpse], .nav-icon, .preview-container')
    : null;
  if (!el) return null;
  return el.dataset.glimpse
    ?? el.dataset.scene
    ?? el.closest('.preview-wrapper')?.dataset.scene
    ?? null;
}
document.addEventListener('focusin', e => pmGlimpse(glimpseKeyFor(e.target)));

// Asked before the first paint (public/landing-first.js), so the nav's slots
// were already sized for this button.
const fsEnabled = 'fullscreen' in document.documentElement.dataset;
if (fsToggle && fsEnabled) {
  fsToggle.hidden = false;
  pmNav?.style.setProperty('--nav-extra', String(pmNav.querySelectorAll('.nav-tool:not([hidden])').length));

  const FS_ICON_ENTER = '<path d="M8 3H4a1 1 0 0 0-1 1v4M16 3h4a1 1 0 0 1 1 1v4M8 21H4a1 1 0 0 1-1-1v-4M16 21h4a1 1 0 0 0 1-1v-4"/>';
  const FS_ICON_EXIT = '<path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/>';

  const isFullscreen = () => Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);

  function syncFsToggle() {
    const active = isFullscreen();
    fsToggle.setAttribute('aria-pressed', String(active));
    fsToggle.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    fsToggle.title = active ? 'Exit fullscreen' : 'Enter fullscreen';
    const svg = fsToggle.querySelector('svg');
    if (svg) svg.innerHTML = active ? FS_ICON_EXIT : FS_ICON_ENTER;
  }

  fsToggle.addEventListener('click', () => {
    if (isFullscreen()) {
      const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
      exit?.call(document);
    } else {
      const root = document.documentElement;
      const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
      request?.call(root)?.catch?.(() => {});
    }
  });

  document.addEventListener('fullscreenchange', syncFsToggle);
  document.addEventListener('webkitfullscreenchange', syncFsToggle);
  syncFsToggle();
}
