// The WebGL drawing behind a three.js scene: its own renderer and canvas when
// the scene is open, a share of one renderer when it is a landing preview.
import * as THREE from 'three';
import { CAPTURE, captureFrame } from './capture.js';

// An open scene draws at up to 2x; a landing tile is under 450 CSS pixels,
// and on desktop every tile draws at once.
const SCENE_MAX_PIXEL_RATIO = 2;
const PREVIEW_MAX_PIXEL_RATIO = 1.5;

// Every three.js preview on the landing draws through this one WebGL context. Safari allows a
// page 16 live contexts and goes on counting a released one until it is
// collected, so with a context per preview the landing's ten left room for
// about six scene visits before Safari began dropping the oldest, and tiles
// came back blank (7.14.6, Playwright's WebKit at phone size: 3 runs in 5).
// Each preview draws in the corner of the shared buffer its size needs, then
// copies that, clipped to the tile's circle, onto its own 2D canvas: a 2D
// canvas also keeps to the tile where Firefox let a WebGL canvas spill past
// its rounded corners (1.0.42). Apollo's preview, drawn in raw WebGL2 rather
// than three.js, keeps a context of its own: drawn in 2D instead, it cost
// Firefox 0.9 ms more a frame (7.14.6), and lost, it falls back to 2D.
let shared = null;

function sharedPreviewRenderer() {
  if (shared) return shared;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setScissorTest(true);
  // Lost (a GPU reset, or Safari's limit even so), it is replaced at the next
  // draw: a three.js renderer keeps its uploads to itself, so the new one
  // uploads each preview's geometry and textures afresh.
  renderer.domElement.addEventListener('webglcontextlost', () => {
    if (shared?.renderer === renderer) shared = null;
    renderer.dispose();
  }, { once: true });
  shared = { renderer, width: 0, height: 0 };
  return shared;
}

function mountPreview(container, { clearColor, clearAlpha }) {
  const display = document.createElement('canvas');
  display.setAttribute('aria-hidden', 'true');
  display.style.width = '100%';
  display.style.height = '100%';
  display.style.display = 'block';
  container.appendChild(display);
  const ctx = display.getContext('2d');
  let width = 0, height = 0;

  return {
    canvas: display,
    setSize(w, h) {
      // Floored, as three.js sizes a renderer's own canvas.
      const ratio = Math.min(PREVIEW_MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
      width = Math.floor(w * ratio);
      height = Math.floor(h * ratio);
    },
    render(scene, camera) {
      if (!width || !height) return;
      const gl = sharedPreviewRenderer();
      // The buffer only grows: resizing it reallocates, and the tiles differ in size.
      if (width > gl.width || height > gl.height) {
        gl.width = Math.max(gl.width, width);
        gl.height = Math.max(gl.height, height);
        gl.renderer.setSize(gl.width, gl.height, false);
      }
      gl.renderer.setViewport(0, 0, width, height);
      gl.renderer.setScissor(0, 0, width, height);
      gl.renderer.setClearColor(clearColor, clearAlpha);
      gl.renderer.render(scene, camera);

      // Resizing a canvas clears it, so only here, just before it is drawn again.
      if (display.width !== width) display.width = width;
      if (display.height !== height) display.height = height;
      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.beginPath();
      ctx.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
      ctx.clip();
      // WebGL's viewport counts up from the bottom of the buffer.
      ctx.drawImage(gl.renderer.domElement, 0, gl.height - height, width, height, 0, 0, width, height);
      ctx.restore();
    },
    dispose() { display.remove(); },
  };
}

function mountOwn(container, { alpha, clearColor, clearAlpha, onLost }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha });
  const canvas = renderer.domElement;
  renderer.setClearColor(clearColor, clearAlpha);
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);
  const onContextLost = e => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    canvas,
    setSize(w, h) {
      // Setting the ratio resizes the drawing buffer, so only when it changes.
      const ratio = Math.min(SCENE_MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
      if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
      renderer.setSize(w, h);
    },
    render(scene, camera) {
      if (CAPTURE) captureFrame(camera, scene);
      renderer.render(scene, camera);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

// Mounts a scene's drawing in `container` and returns { canvas, setSize(w, h),
// render(scene, camera), dispose() }; `canvas` is the element on the page.
// Size it before the first render, and again whenever the container or the
// device pixel ratio changes. `alpha: false` is an opaque canvas; a preview,
// which draws through a shared transparent one, clears opaque instead.
// `onLost` hears of an open scene's lost context; a preview recovers its own.
export function mountSceneRenderer(container, { preview = false, alpha = true, clearColor = 0x000000, clearAlpha = 0, onLost } = {}) {
  return preview
    ? mountPreview(container, { clearColor, clearAlpha: alpha ? clearAlpha : 1 })
    : mountOwn(container, { alpha, clearColor, clearAlpha, onLost });
}
