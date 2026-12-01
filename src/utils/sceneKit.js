
import { crossLinkPlan, applyCrossLinkPlan } from './crossLinkMatch.js';
import { SCENES } from '../scenes/registry.js';

export function bindOrbitDrag(container, { onDragStart, onDrag, onDragEnd, sensitivity = 0.004 } = {}) {
  let dragging = false;
  let prev = { x: 0, y: 0 };

  function start(x, y) {
    dragging = true;
    prev = { x, y };
    onDragStart?.();
  }
  function move(x, y) {
    if (!dragging) return;
    const dx = (x - prev.x) * sensitivity;
    const dy = (y - prev.y) * sensitivity;
    prev = { x, y };
    onDrag?.(dx, dy);
  }
  function end() {
    if (!dragging) return;
    dragging = false;
    onDragEnd?.();
  }

  const onMouseDown  = e => start(e.clientX, e.clientY);
  const onMouseMove  = e => move(e.clientX, e.clientY);
  const onMouseUp    = () => end();
  const onTouchStart = e => { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY); };
  const onTouchMove  = e => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY); };
  const onTouchEnd   = () => end();

  container.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  container.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });

  return {
    get isDragging() { return dragging; },
    dispose() {
      container.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      container.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    },
  };
}

export function bindWheelZoom(container, { onZoom, isBlocked } = {}) {
  const handler = e => {
    if (isBlocked?.(e)) return;
    onZoom?.(e.deltaY);
  };
  container.addEventListener('wheel', handler, { passive: true });
  return { dispose() { container.removeEventListener('wheel', handler); } };
}

export function bindGuardedResize(container, onResize) {
  // A window resize reaches here twice, as the window's event and the
  // container's observer: the second, at the same size and pixel ratio,
  // would only redo the first. `trigger` always runs.
  let last = '';
  const run = force => {
    const w = container.clientWidth, h = container.clientHeight, at = `${w}x${h}@${window.devicePixelRatio}`;
    if (!w || !h || (!force && at === last)) return;
    last = at;
    onResize(w, h);
  };
  const handler = () => run(false);
  const orientationHandler = () => setTimeout(handler, 100);
  window.addEventListener('resize', handler);
  window.addEventListener('orientationchange', orientationHandler);
  // A new pixel ratio at the same size (the window taken to another display,
  // or zoomed) fires neither of those: a query for the present ratio, made
  // again at each new one, does.
  let ratio = null;
  const onRatio = () => { watchRatio(); handler(); };
  const watchRatio = () => {
    ratio?.removeEventListener('change', onRatio);
    ratio = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`) ?? null;
    ratio?.addEventListener('change', onRatio);
  };
  watchRatio();
  let observer = null;
  if (typeof ResizeObserver !== 'undefined' && container instanceof Element) {
    observer = new ResizeObserver(handler);
    observer.observe(container);
  }
  return {
    trigger: () => run(true),
    dispose() {
      window.removeEventListener('resize', handler);
      window.removeEventListener('orientationchange', orientationHandler);
      ratio?.removeEventListener('change', onRatio);
      observer?.disconnect();
    },
  };
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function mountClippedPreviewCanvas(container, renderer) {
  const display = document.createElement('canvas');
  display.setAttribute('aria-hidden', 'true');
  display.style.width = '100%';
  display.style.height = '100%';
  display.style.display = 'block';
  display.dataset.blits = '0';
  container.appendChild(display);
  const ctx = display.getContext('2d');

  let blits = 0;

  return {
    blit() {
      const src = renderer.domElement;
      const w = src.width, h = src.height;
      if (!w || !h) return;
      if (display.width !== w) display.width = w;
      if (display.height !== h) display.height = h;
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(src, 0, 0, w, h);
      ctx.restore();
      blits++;
      if ((blits & (blits - 1)) === 0) display.dataset.blits = String(blits);
    },
    get blits() { return blits; },
    dispose() { display.remove(); },
  };
}

export function bindTapVsDrag(container) {
  let moved = false;
  const onTouchStart = () => { moved = false; };
  const onTouchMove = () => { moved = true; };
  container.addEventListener('touchstart', onTouchStart, { passive: true });
  container.addEventListener('touchmove', onTouchMove, { passive: true });
  return {
    consume() { const m = moved; moved = false; return m; },
    dispose() {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
    },
  };
}

// How far ahead a scene's sound is scheduled while its page is hidden. The
// listen pieces play on in a hidden tab (Scott, 2026-12-01), and browsers run
// a hidden page's timers at most once a second (Chrome's standard tier, which
// a page that has sounded in the last 30 seconds never drops below; Firefox's
// background minimum), so three seconds rides out two late ticks.
export const HIDDEN_LOOKAHEAD = 3;

export function bindPersistedSoundToggle(container, toggleEl, setSoundEnabled, sceneKey) {
  if (!toggleEl) return { dispose() {} };
  const KEY = `pm-sound-enabled:${sceneKey}`;
  let storedOn = false;
  try { storedOn = localStorage.getItem(KEY) === '1'; } catch {  }

  let overridden = false; // set once the user explicitly clicks the toggle, so a later fallback activation can't undo their choice

  function activateStoredSound() {
    if (overridden) return;
    setSoundEnabled(true);
  }
  function onToggleClick() {
    overridden = true;
    const nowOn = toggleEl.getAttribute('aria-pressed') !== 'true';
    setSoundEnabled(nowOn);
    try { localStorage.setItem(KEY, nowOn ? '1' : '0'); } catch {  }
  }

  if (storedOn) {
    toggleEl.setAttribute('aria-pressed', 'true');
    const label = toggleEl.querySelector('span:last-child');
    if (label) label.textContent = 'Sound on';

    Promise.resolve().then(() => setSoundEnabled(true));

    container.addEventListener('pointerdown', activateStoredSound, { once: true });
  }

  toggleEl.addEventListener('click', onToggleClick);

  return {
    dispose() {
      container.removeEventListener('pointerdown', activateStoredSound);
      toggleEl.removeEventListener('click', onToggleClick);
    },
  };
}

export function bindEscapeClose(onEscape) {
  const handler = e => { if (e.key === 'Escape') onEscape(); };
  document.addEventListener('keydown', handler);
  return { dispose() { document.removeEventListener('keydown', handler); } };
}

const openPanels = new Set();

const transientOverlays = new Set();

export function registerTransientOverlay(isOpen) {
  transientOverlays.add(isOpen);
  return { dispose() { transientOverlays.delete(isOpen); } };
}

export function anyPanelOpen() {
  for (const panel of openPanels) {
    if (panel.isConnected && panel.classList.contains('open')) return true;
  }
  for (const isOpen of transientOverlays) {
    if (isOpen()) return true;
  }
  return false;
}

export function createPanelCloser(panel, container, { closeBtn, onClose, returnToOrigin = true } = {}) {
  openPanels.add(panel);
  // Where the focus came from when it entered the panel (a jump list's item,
  // say), so closing puts the reader back there rather than at the top of a
  // 265-item list. A panel opened by pointer never takes the focus from
  // anywhere, and closes to the container as before. A caller whose container
  // decides where the focus goes itself (Euphonia's globe) turns this off.
  let cameFrom = null;
  const onFocusIn = e => { if (returnToOrigin && e.relatedTarget && !panel.contains(e.relatedTarget)) cameFrom = e.relatedTarget; };
  panel.addEventListener('focusin', onFocusIn);
  function close() {
    if (!panel || !panel.classList.contains('open')) return;
    panel.classList.remove('open');
    onClose?.();
    const back = cameFrom?.isConnected ? cameFrom : container;
    cameFrom = null;
    back.focus();
  }

  const onPanelClick = e => e.stopPropagation();
  panel.addEventListener('click', onPanelClick);
  const onCloseBtnClick = e => { e.stopPropagation(); close(); };
  closeBtn?.addEventListener('click', onCloseBtnClick);
  const escape = bindEscapeClose(close);

  return {
    close,
    dispose() {
      openPanels.delete(panel);
      panel.removeEventListener('click', onPanelClick);
      panel.removeEventListener('focusin', onFocusIn);
      closeBtn?.removeEventListener('click', onCloseBtnClick);
      escape.dispose();
    },
  };
}

// Titles, hints, toggles and jump lists a scene pins over itself. main.js names
// it by the overlay's heading while a scene is open, which makes it a landmark.
export function sceneChromeRoot() {
  return document.getElementById('scene-chrome') ?? document.body;
}

export function createJumpList(container, { label, items, getLabel, onSelect }) {
  const list = document.createElement('ul');
  list.className = 'pm-jumplist pm-scene-chrome';
  list.setAttribute('aria-label', label);
  items.forEach((item, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = getLabel(item, i);
    btn.addEventListener('click', () => onSelect(item, i));
    li.appendChild(btn);
    list.appendChild(li);
  });

  list.addEventListener('click', e => e.stopPropagation());

  sceneChromeRoot().appendChild(list);
  return { dispose() { list.remove(); } };
}

export function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

export function wireCrossLinks(html, links, linkClass) {
  if (!links?.length) return html;
  const plan = crossLinkPlan(html, links.map(l => l.phrase), linkClass);
  return applyCrossLinkPlan(html, links, linkClass, plan);
}

export function formatInboundNote(titles) {
  const names = titles.filter(Boolean);
  if (!names.length) return null;
  if (names.length === 1) return `Referenced from ${names[0]}`;
  if (names.length === 2) return `Referenced from ${names[0]} and ${names[1]}`;
  return `Referenced from ${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

export function setPanelSide(panel, fromLeft) {
  panel.classList.add('no-transition');
  panel.classList.toggle('from-left', fromLeft);
  void panel.offsetWidth; // force reflow before re-enabling the transition
  panel.classList.remove('no-transition');
}

export function clickedLeftHalf(e, rect) {
  return (e.clientX - rect.left) < rect.width / 2;
}

// The scene chrome that is identical wherever it appears: a hint line, and a
// live region for the scenes that declare `srLive`. The hint text lives in the
// registry beside `controls`, which verify-aria cross-checks it against.
//
// Not the title or the sound toggle: those look repeated and are not. Four
// title shapes and two toggle shapes across the nine scenes that have them,
// each with CSS bound to its own children — generating those would mean
// normalising the nine first.
//
// A scene marks where its chrome goes with `<!--chrome-->`.
export function sceneTemplate(key, html) {
  const spec = SCENES[key];
  if (!spec) throw new Error(`sceneTemplate: "${key}" is not a registered scene`);
  if (!html.includes('<!--chrome-->')) return html;
  const parts = [];
  if (spec.hint) parts.push(`<p class="${key}-hint" aria-hidden="true">${spec.hint}</p>`);
  if (spec.srLive) parts.push(`<div class="${key}-sr-live" aria-live="polite"></div>`);
  return html.replace('<!--chrome-->', parts.join('\n'));
}

export function parseHTML(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content;
}


export function onReducedMotionChange(onChange) {
  const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (!mq) return { dispose() {} };
  const handler = e => onChange(e.matches);
  mq.addEventListener('change', handler);
  return { dispose() { mq.removeEventListener('change', handler); } };
}

// The site's slow breath, first Outside's and shared by the Wheel's glows:
// 0.11 radians a second, a cycle of about 57 seconds. The phase runs 0 to 1.
export const BREATHE_FREQ = 0.11;
export const breathePhase = t => 0.5 + 0.5 * Math.sin(t * BREATHE_FREQ);

export function createFrameClock({ maxDelta = 0.05 } = {}) {
  let last = performance.now();
  let elapsed = 0;
  return {
    tick() {
      const now = performance.now();
      const dt = Math.min(maxDelta, (now - last) / 1000);
      last = now;
      elapsed += dt;
      return dt;
    },
    get elapsed() { return elapsed; },
    resync() { last = performance.now(); },
  };
}

export function trackTimers() {
  const timeouts = new Set();
  const frames = new Set();
  return {
    after(ms, fn) {
      const id = setTimeout(() => { timeouts.delete(id); fn(); }, ms);
      timeouts.add(id);
      return id;
    },
    nextFrame(fn) {
      const id = requestAnimationFrame(() => { frames.delete(id); fn(); });
      frames.add(id);
      return id;
    },
    cancel(id) {
      if (timeouts.delete(id)) { clearTimeout(id); return; }
      if (frames.delete(id)) cancelAnimationFrame(id);
    },
    dispose() {
      for (const id of timeouts) clearTimeout(id);
      for (const id of frames) cancelAnimationFrame(id);
      timeouts.clear();
      frames.clear();
    },
  };
}

export function claimContainer(container, { position = 'relative', overflow = 'hidden', cursor, tabIndex } = {}) {
  const prev = {
    position: container.style.position,
    overflow: container.style.overflow,
    cursor: container.style.cursor,
    tabIndex: container.hasAttribute('tabindex') ? container.getAttribute('tabindex') : null,
  };
  container.style.position = position;
  container.style.overflow = overflow;
  if (cursor !== undefined) container.style.cursor = cursor;
  if (tabIndex !== undefined) container.tabIndex = tabIndex;

  return {
    setCursor(value) { container.style.cursor = value; },
    restore() {
      container.style.position = prev.position;
      container.style.overflow = prev.overflow;
      container.style.cursor = prev.cursor;
      if (prev.tabIndex === null) container.removeAttribute('tabindex');
      else container.setAttribute('tabindex', prev.tabIndex);
    },
  };
}

const TEXTURE_SLOTS = [
  'map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap',
  'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
  'specularMap', 'gradientMap', 'clearcoatMap', 'clearcoatNormalMap',
  'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'transmissionMap', 'thicknessMap', 'iridescenceMap', 'matcap',
];

function disposeMaterial(material) {
  for (const slot of TEXTURE_SLOTS) material[slot]?.dispose?.();
  material.dispose();
}

export function disposeSceneGraph(root) {
  if (!root) return;
  root.traverse(obj => {
    obj.geometry?.dispose?.();
    const m = obj.material;
    if (!m) return;
    if (Array.isArray(m)) m.forEach(disposeMaterial);
    else disposeMaterial(m);
  });
  root.clear?.();
}

// A landing tile is under 450 CSS pixels and up to nine of them draw at once.
const PREVIEW_MAX_PIXEL_RATIO = 1.5;

export function manageRenderer(renderer, { maxPixelRatio = 2, preview = false, onLost } = {}) {
  const canvas = renderer.domElement;
  const cap = preview ? Math.min(maxPixelRatio, PREVIEW_MAX_PIXEL_RATIO) : maxPixelRatio;
  // Setting the ratio resizes the drawing buffer, so only when it changes.
  const applyPixelRatio = () => {
    const ratio = Math.min(cap, window.devicePixelRatio || 1);
    if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
  };
  applyPixelRatio();

  const onContextLost = e => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    applyPixelRatio,
    dispose() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove();
    },
  };
}
