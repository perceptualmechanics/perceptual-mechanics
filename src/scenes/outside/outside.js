import * as THREE from 'three';
import {
  bindOrbitDrag, bindWheelZoom, bindGuardedResize, bindTapVsDrag,
  prefersReducedMotion, onReducedMotionChange, breathePhase, parseHTML, mountClippedPreviewCanvas, createJumpList,
  bindPersistedSoundToggle, manageRenderer, createFrameClock, trackTimers, sceneTemplate,
  sceneChromeRoot, HIDDEN_LOOKAHEAD,
} from '../../utils/sceneKit.js';
import { POWER_SOURCES, CENTER_ORIGINS, NEWEST_ORIGINS } from './outside.text.js';
import outsideHtml from './outside.html?raw';
import './outside.css';


const TWO_PI = Math.PI * 2;

function makeDotTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const cx = c.getContext('2d');
  const g = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = g;
  cx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function makeSeamVeinTexture() {
  const w = 96, h = 320;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cx = c.getContext('2d');
  const baseR = 42, baseG = 18, baseB = 80; // the old flat emissive (0x2a1250), now baked in directly
  const goldR = 255, goldG = 205, goldB = 120;
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const goldT = Math.max(0, 1 - v / 0.32); // fully faded by v~0.32 — wide enough to cover the contact line at normal viewing distance, not just a thin rim
    const ease = goldT * goldT * (3 - 2 * goldT); // smoothstep
    const r = baseR + (goldR - baseR) * ease;
    const g = baseG + (goldG - baseG) * ease;
    const b = baseB + (goldB - baseB) * ease;
    cx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    cx.fillRect(0, y, w, 1);
  }
  cx.strokeStyle = 'rgba(255,255,255,0.10)';
  cx.lineWidth = 1.5;
  const veinCount = 6;
  for (let i = 0; i < veinCount; i++) {
    const x1 = w * (0.12 + (i / (veinCount - 1)) * 0.76);
    cx.beginPath();
    cx.moveTo(w * 0.5, 0);
    cx.quadraticCurveTo(w * 0.5, h * 0.35, x1, h);
    cx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSimplex2D(seed) {
  let s = (seed >>> 0) || 1;
  function rand() {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  }
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad2 = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return function noise2D(xin, yin) {
    const sk = (xin + yin) * F2;
    const i = Math.floor(xin + sk), j = Math.floor(yin + sk);
    const t = (i + j) * G2;
    const X0 = i - t, Y0 = j - t;
    const x0 = xin - X0, y0 = yin - Y0;
    let i1, j1;
    if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n0 = 0, n1 = 0, n2 = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) { t0 *= t0; const g = grad2[perm[ii + perm[jj]] % 8]; n0 = t0 * t0 * (g[0] * x0 + g[1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) { t1 *= t1; const g = grad2[perm[ii + i1 + perm[jj + j1]] % 8]; n1 = t1 * t1 * (g[0] * x1 + g[1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) { t2 *= t2; const g = grad2[perm[ii + 1 + perm[jj + 1]] % 8]; n2 = t2 * t2 * (g[0] * x2 + g[1] * y2); }
    return 70 * (n0 + n1 + n2); // roughly -1..1
  };
}

const U_SEGS = 16, W_SEGS = 9;
function buildPetalTopology() {
  const count = U_SEGS * W_SEGS;
  const uArr = new Float32Array(count), wArr = new Float32Array(count);
  const uvArr = new Float32Array(count * 2); // static per (u,w) — shared across every petal instance, same as indices
  for (let iu = 0; iu < U_SEGS; iu++) {
    const u = iu / (U_SEGS - 1);
    for (let iw = 0; iw < W_SEGS; iw++) {
      const w = (iw / (W_SEGS - 1)) * 2 - 1;
      const i = iu * W_SEGS + iw;
      uArr[i] = u; wArr[i] = w;
      uvArr[i * 2] = (w + 1) * 0.5; // texture U — petal width
      uvArr[i * 2 + 1] = u;         // texture V — 0 at root (pod seam), 1 at tip
    }
  }
  const idx = [];
  for (let iu = 0; iu < U_SEGS - 1; iu++) {
    for (let iw = 0; iw < W_SEGS - 1; iw++) {
      const a = iu * W_SEGS + iw, b = (iu + 1) * W_SEGS + iw;
      const c = (iu + 1) * W_SEGS + (iw + 1), d = iu * W_SEGS + (iw + 1);
      idx.push(a, b, d, b, c, d);
    }
  }
  return { uArr, wArr, uvArr, indices: new Uint16Array(idx), count };
}

function petalHalfWidth(u) {
  return Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.85);
}
function petalHeightProfile(u, w) {
  return Math.sin((Math.PI / 2) * Math.pow(u, 0.9)) * (1 - 0.05 * Math.abs(w));
}

export function createOutside(container, { preview = false, initialPieceId = null } = {}) {
  const w0 = container.clientWidth || window.innerWidth;
  const h0 = container.clientHeight || window.innerHeight;
  const SCALE = preview ? 90 : 150;
  const SCALE_FACTOR = SCALE / 150;

  let disposed = false;
  const timers = trackTimers();
  const clock = createFrameClock();

  const scene = new THREE.Scene();
  const BG_COLOR = 0x0d0518; // deep violet-black, not neutral — keeps the site's space-scene identity while staying this scene's own register
  scene.background = new THREE.Color(BG_COLOR);
  scene.fog = new THREE.FogExp2(BG_COLOR, 0.85 / (SCALE * 2.6));

  const CAM_DEFAULT = SCALE * 2.35;
  const CAM_MIN = SCALE * 1.25, CAM_MAX = SCALE * 4.2;
  const POLAR_MIN = 0.22, POLAR_MAX = 2.35; // radians from +Y — clamped short of either pole
  let azimuth = 0.35, polar = 1.08, camDist = CAM_DEFAULT; // ~28deg elevation by default
  const camera = new THREE.PerspectiveCamera(46, w0 / h0, 0.1, CAM_MAX * 3);
  function updateCameraPosition() {
    const sp = Math.sin(polar), cp = Math.cos(polar);
    camera.position.set(camDist * sp * Math.sin(azimuth), camDist * cp, camDist * sp * Math.cos(azimuth));
    camera.lookAt(0, 0, 0);
  }
  updateCameraPosition();

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const managedRenderer = manageRenderer(renderer, { preview });
  renderer.setSize(w0, h0);
  renderer.setClearColor(0x000000, 1);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const clippedPreview = preview ? mountClippedPreviewCanvas(container, renderer) : null;
  if (!preview) container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0x6a4fd8, 0x0a0510, 0.7));
  scene.add(new THREE.AmbientLight(0x2a1f45, 0.6));
  const keyLight = new THREE.DirectionalLight(0xffe6c2, 0.85);
  keyLight.position.set(SCALE * 0.8, SCALE * 1.4, SCALE * 1.2);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x8a6fff, 0.45);
  rimLight.position.set(-SCALE * 1.1, SCALE * 0.4, -SCALE * 1.3);
  scene.add(rimLight);

  const dotTex = makeDotTexture();

  const starCount = preview ? 220 : 650;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = SCALE * (3.4 + Math.random() * 2.2);
    const th = Math.random() * TWO_PI, ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
    starPos[i * 3 + 2] = r * Math.cos(ph);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0x9a8ccf, size: 0.75 * SCALE_FACTOR, transparent: true, opacity: 0.4, sizeAttenuation: true, fog: false });
  scene.add(new THREE.Points(starGeo, starMat));

  function buildNebula(rMin, rMax) {
    const count = preview ? 900 : 2400;
    const clusterCount = preview ? 5 : 10;
    const filamentFraction = 0.3;
    const coreColor = new THREE.Color(0xd268ff); // warm magenta-violet
    const armColor = new THREE.Color(0x4a35a8);  // cool deep violet-blue
    function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
    const clusters = [];
    for (let k = 0; k < clusterCount; k++) {
      const r = rMin + Math.random() * (rMax - rMin);
      const th = Math.random() * TWO_PI, ph = Math.acos(2 * Math.random() - 1);
      clusters.push({
        center: new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th) * 0.7, r * Math.cos(ph)),
        spread: (rMax - rMin) * (0.1 + Math.random() * 0.18),
        hueBias: Math.random(),
      });
    }
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      let x, y, z, blend;
      if (clusters.length >= 2 && Math.random() < filamentFraction) {
        const a = clusters[(Math.random() * clusters.length) | 0];
        let b = clusters[(Math.random() * clusters.length) | 0];
        for (let tries = 0; b === a && tries < 5; tries++) b = clusters[(Math.random() * clusters.length) | 0];
        const t = Math.random(), jitter = (rMax - rMin) * 0.04;
        x = THREE.MathUtils.lerp(a.center.x, b.center.x, t) + gauss() * jitter;
        y = THREE.MathUtils.lerp(a.center.y, b.center.y, t) + gauss() * jitter;
        z = THREE.MathUtils.lerp(a.center.z, b.center.z, t) + gauss() * jitter;
        blend = THREE.MathUtils.lerp(a.hueBias, b.hueBias, t);
      } else {
        const cl = clusters[(Math.random() * clusters.length) | 0];
        x = cl.center.x + gauss() * cl.spread;
        y = cl.center.y + gauss() * cl.spread;
        z = cl.center.z + gauss() * cl.spread;
        blend = THREE.MathUtils.clamp(cl.hueBias + gauss() * 0.15, 0, 1);
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      c.copy(armColor).lerp(coreColor, blend).multiplyScalar(0.55 + Math.random() * 0.3);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: (preview ? 1.6 : 2.1) * SCALE_FACTOR, vertexColors: true, transparent: true,
      opacity: 0.5, depthWrite: false, sizeAttenuation: true, fog: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.rotation.x = 0.25; points.rotation.z = 0.12;
    return { points, geo, mat };
  }
  const nebula = buildNebula(SCALE * 1.5, SCALE * 3.1);
  scene.add(nebula.points);

  function makeCurtainTexture(hue) {
    const s = 128;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const cx = c.getContext('2d');
    const col = new THREE.Color().setHSL(hue, 0.55, 0.6);
    const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
    const grad = cx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.85)`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},0.32)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    cx.fillStyle = grad;
    cx.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(c);
  }
  const CURTAIN_BACK_AZ = azimuth + Math.PI;
  const CURTAIN_CONFIGS = [
    { az: CURTAIN_BACK_AZ - 0.32, polar: 0.95, r: SCALE * 4.4, w: SCALE * 4.6, h: SCALE * 5.4, hue: 0.78, opacity: 0.65, seed: 11 },
    { az: CURTAIN_BACK_AZ + 0.18, polar: 1.15, r: SCALE * 4.9, w: SCALE * 4.8, h: SCALE * 5.6, hue: 0.71, opacity: 0.48, seed: 47 },
    { az: CURTAIN_BACK_AZ + 0.6, polar: 1.35, r: SCALE * 5.4, w: SCALE * 5.0, h: SCALE * 5.8, hue: 0.85, opacity: 0.38, seed: 83 },
  ];
  const curtainPlanes = CURTAIN_CONFIGS.map(cfg => {
    const geo = new THREE.PlaneGeometry(cfg.w, cfg.h, 7, 5);
    const base = geo.attributes.position.array.slice(); // undisturbed local positions — the noise displacement below is always relative to these, never cumulative
    const tex = makeCurtainTexture(cfg.hue);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: cfg.opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const sp = Math.sin(cfg.polar), cp = Math.cos(cfg.polar);
    mesh.position.set(cfg.r * sp * Math.sin(cfg.az), cfg.r * cp, cfg.r * sp * Math.cos(cfg.az));
    scene.add(mesh);
    return { mesh, geo, mat, tex, base, noise: makeSimplex2D(cfg.seed),
    driftSpeed: 0.28 + Math.random() * 0.14 };
  });

  const topo = buildPetalTopology();
  const BASE_LENGTH = SCALE * 0.95, BASE_WIDTH = SCALE * 0.30, BASE_HEIGHT = SCALE * 0.38;

  const PETAL_HUE = [0.803, 0.669, 0.869, 0.736]; // Gabriel, Michael, Raphael, Emmanuel
  const PETAL_SAT = [0.65, 0.42, 0.58, 0.78]; // Michael desaturated/cool ("glossy, tempered"); Emmanuel deepest/most saturated ("gravitational")
  const NATURE_SUB_HUE = [0.92, 0.94, 0.96]; // Nature's own three sub-lobes — its own richer plum/rose corner of the family, distinct from all four simple petals
  const NATURE_SUB_SAT = 0.6;
  const GOLD_HUE = 0.115;

  const BASE_FRESNEL_GLOW = 0.4, HOVER_FRESNEL_BOOST = 0.75, HOVER_LERP_RATE = 0.15;
  const seamVeinTex = makeSeamVeinTexture();
  function makePetalMaterial() {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.06,
      transparent: true, depthWrite: false,
      emissive: new THREE.Color(0xffd9a8), emissiveIntensity: 0.34, emissiveMap: seamVeinTex,
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.fresnelPower = { value: 2.3 };
      shader.uniforms.fresnelGlow = { value: BASE_FRESNEL_GLOW };
      shader.uniforms.faceAlpha = { value: 0.5 };
      shader.uniforms.edgeAlpha = { value: 1.0 };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `
          #include <common>
          uniform float fresnelPower;
          uniform float fresnelGlow;
          uniform float faceAlpha;
          uniform float edgeAlpha;
        `)
        .replace('#include <dithering_fragment>', `
          float pmFresnel = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), fresnelPower);
          gl_FragColor.rgb += pmFresnel * fresnelGlow;
          gl_FragColor.a = mix(faceAlpha, edgeAlpha, pmFresnel);
          #include <dithering_fragment>
        `);
      mat.userData.shader = shader;
    };
    return mat;
  }

  function makePetalInstance({ angle, length, halfWidth, height, hue, sat, swayIndex, psIndex }) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(topo.count * 3);
    const col = new Float32Array(topo.count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(topo.uvArr, 2)); // static, shared read-only across every instance — same reasoning as topo.indices
    geo.setIndex(new THREE.BufferAttribute(topo.indices, 1));

    const uColor = new Float32Array(U_SEGS * 3);
    const seed = new THREE.Color();
    for (let iu = 0; iu < U_SEGS; iu++) {
      seed.setHSL(hue, sat, THREE.MathUtils.lerp(0.32, 0.66, iu / (U_SEGS - 1)));
      uColor[iu * 3] = seed.r; uColor[iu * 3 + 1] = seed.g; uColor[iu * 3 + 2] = seed.b;
    }
    const baseCol = new Float32Array(topo.count * 3);
    for (let i = 0; i < topo.count; i++) {
      const src = ((i / W_SEGS) | 0) * 3; // topology lays vertices out as iu * W_SEGS + iw
      baseCol[i * 3] = uColor[src]; baseCol[i * 3 + 1] = uColor[src + 1]; baseCol[i * 3 + 2] = uColor[src + 2];
    }
    col.set(baseCol);
    geo.attributes.color.needsUpdate = true;

    const boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), Math.hypot(length, halfWidth, height));
    geo.boundingSphere = boundingSphere;

    const mat = makePetalMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);
    return {
      angle, cosA: Math.cos(angle), sinA: Math.sin(angle),
      length, halfWidth, height, hue, sat, swayIndex, psIndex, hoverGlow: 0,
      _curLength: length, _curHeight: height,
      geo, pos, col, baseCol, boundingSphere, mat, mesh,
    };
  }

  const petalInstances = [];
  POWER_SOURCES.forEach((_ps, pi) => {
    const angle = (TWO_PI * pi) / 5;
    if (pi < 4) {
      petalInstances.push(makePetalInstance({
        angle, length: BASE_LENGTH, halfWidth: BASE_WIDTH, height: BASE_HEIGHT,
        hue: PETAL_HUE[pi], sat: PETAL_SAT[pi], swayIndex: pi, psIndex: pi,
      }));
    } else {
      const spread = 0.255; // radians, ~14.6deg either side — comfortably inside the 72deg sector
      const subOffsets = [-spread, 0, spread];
      const subLenScale = [0.72, 0.82, 0.72];
      const subWidScale = [0.62, 0.72, 0.62];
      const subHeightScale = [0.85, 0.95, 0.85];
      subOffsets.forEach((off, si) => {
        petalInstances.push(makePetalInstance({
          angle: angle + off, length: BASE_LENGTH * subLenScale[si], halfWidth: BASE_WIDTH * subWidScale[si],
          height: BASE_HEIGHT * subHeightScale[si], hue: NATURE_SUB_HUE[si], sat: NATURE_SUB_SAT, swayIndex: 4 + si * 0.4, psIndex: 4,
        }));
      });
    }
  });
  const NATURE_CLUSTER_START = 4; // petalInstances[4..6] are Nature's three sub-lobes

  const podGeo = new THREE.SphereGeometry(SCALE * 0.15, 20, 14);
  podGeo.scale(1, 0.82, 1);
  const podMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(GOLD_HUE, 0.7, 0.52), roughness: 0.42, metalness: 0.18,
    emissive: new THREE.Color().setHSL(GOLD_HUE, 0.8, 0.18), emissiveIntensity: 0.55,
  });
  const podMesh = new THREE.Mesh(podGeo, podMat);
  podMesh.position.set(0, SCALE * 0.07, 0);
  scene.add(podMesh);

  const pickTargets = [...petalInstances.map(p => p.mesh), podMesh];

  function makePointGroup(count, size, haloSize, haloOpacity) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: size * SCALE_FACTOR, map: dotTex, vertexColors: true, transparent: true,
      opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    const haloMat = new THREE.PointsMaterial({
      size: haloSize * SCALE_FACTOR, map: dotTex, vertexColors: true, transparent: true,
      opacity: haloOpacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
    });
    const halo = new THREE.Points(geo, haloMat);
    scene.add(halo);
    return { geo, pos, col, mat, points, haloMat, halo };
  }

  const PS_ANCHORS = [
    { inst: 0, u: 1 }, { inst: 1, u: 1 }, { inst: 2, u: 1 }, { inst: 3, u: 1 },
    { inst: NATURE_CLUSTER_START + 1, u: 1 }, // Nature's own marker: center sub-lobe's tip
  ];
  const originEntries = [];
  POWER_SOURCES.forEach((ps, pi) => {
    ps.origins.forEach((name, oi) => {
      if (pi < 4) {
        originEntries.push({ name, inst: pi, u: 0.62, newest: NEWEST_ORIGINS.includes(name) });
      } else {
        const subI = NATURE_CLUSTER_START + oi;
        const u = oi === 1 ? 0.66 : 1;
        originEntries.push({ name, inst: subI, u, newest: NEWEST_ORIGINS.includes(name) });
      }
    });
  });

  const psPoints = makePointGroup(PS_ANCHORS.length, preview ? 3.4 : 4.0, preview ? 9 : 11, 0.34);
  const originPoints = makePointGroup(originEntries.length, preview ? 2.6 : 3.0, preview ? 7.5 : 9, 0.3);
  const centerPoints = makePointGroup(CENTER_ORIGINS.length, preview ? 3.0 : 3.5, preview ? 8 : 10, 0.36);

  const newestGlow = makePointGroup(NEWEST_ORIGINS.length, preview ? 4 : 5, preview ? 13 : 16, 0.28);

  let titleEl = null, hintEl = null, soundToggleEl = null, soundToggleLabelEl = null;
  let srLiveEl = null;
  if (!preview) {
    const frag = parseHTML(sceneTemplate('outside', outsideHtml));
    titleEl = frag.querySelector('.outside-title-row');
    hintEl = frag.querySelector('.outside-hint');
    sceneChromeRoot().appendChild(titleEl);
    sceneChromeRoot().appendChild(hintEl);
    soundToggleEl = frag.querySelector('.outside-sound-toggle');
    soundToggleLabelEl = soundToggleEl.querySelector('.outside-sound-toggle-label');
    sceneChromeRoot().appendChild(soundToggleEl);
    srLiveEl = frag.querySelector('.outside-sr-live');
    container.appendChild(srLiveEl);
  }

  const ORBIT_SPEED = 1.4;
  const orbitDrag = !preview ? bindOrbitDrag(container, {
    onDrag: (dx, dy) => {
      azimuth += dx * ORBIT_SPEED;
      polar = THREE.MathUtils.clamp(polar - dy * ORBIT_SPEED, POLAR_MIN, POLAR_MAX);
      updateCameraPosition();
    },
  }) : null;
  const wheelZoom = !preview ? bindWheelZoom(container, {
    onZoom: deltaY => {
      camDist = THREE.MathUtils.clamp(camDist + deltaY * 0.05 * SCALE_FACTOR, CAM_MIN, CAM_MAX);
      updateCameraPosition();
    },
  }) : null;
  const touchGuard = !preview ? bindTapVsDrag(container) : null;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const PULSE_SPEED = SCALE * 2.6, PULSE_WIDTH = 0.16, PULSE_DURATION = 1.6, PULSE_BOOST = 0.55;
  let pulseActive = false, pulseStart = 0;
  const pulseOrigin = new THREE.Vector3();
  const _pv = new THREE.Vector3();
  const PULSE_STATIC_RADIUS = PULSE_SPEED * PULSE_WIDTH;
  function triggerPulse(point) { pulseOrigin.copy(point); pulseStart = clock.elapsed; pulseActive = true; }
  function pulseWave(t, dist) {
    if (t < 0) return 0;
    const wf = t - dist / PULSE_SPEED;
    return Math.exp(-(wf * wf) / (2 * PULSE_WIDTH * PULSE_WIDTH));
  }
  function pulseBoostAt(x, y, z) {
    if (!pulseActive) return 0;
    _pv.set(x, y, z);
    const dist = pulseOrigin.distanceTo(_pv);
    if (reduceMotion) {
      return Math.exp(-(dist * dist) / (2 * PULSE_STATIC_RADIUS * PULSE_STATIC_RADIUS)) * PULSE_BOOST;
    }
    return pulseWave(clock.elapsed - pulseStart, dist) * PULSE_BOOST;
  }
  let onClick = null;
  if (!preview) {
    onClick = e => {
      if (touchGuard?.consume()) return;
      const rect = container.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (!hits.length) return;
      triggerPulse(hits[0].point);
      const hitInst = petalInstances.find(inst => inst.mesh === hits[0].object);
      if (hitInst) triggerChime(hitInst.psIndex);
    };
    container.addEventListener('click', onClick);
  }

  let jumpList = null;
  const _jumpAnchor = new THREE.Vector3();
  if (!preview) {
    jumpList = createJumpList(container, {
      label: 'Touch a petal to hear its chime',
      items: POWER_SOURCES,
      getLabel: (ps, i) => `${ps.angel}'s petal — ${ps.device}`,
      onSelect: (ps, i) => {
        const a = PS_ANCHORS[i];
        anchorWorldPos(petalInstances[a.inst], a.u, _jumpAnchor);
        triggerPulse(_jumpAnchor);
        triggerChime(i);
        if (srLiveEl) srLiveEl.textContent = `${ps.angel}'s petal — ${ps.device}`;
      },
    });
  }

  const petalMeshes = petalInstances.map(p => p.mesh);
  let hoveredInst = null;
  let pointerInside = false;
  let pointerNdcX = 0, pointerNdcY = 0;
  let onPointerMove = null, onPointerLeave = null;
  if (!preview) {
    onPointerMove = e => {
      const rect = container.getBoundingClientRect();
      pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;
    };
    onPointerLeave = () => { pointerInside = false; hoveredInst = null; };
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);
  }

  let audioCtx = null, muteGain = null;
  let reverbConvolver = null;
  let soundEnabled = false;
  let lastAmbientFreq = 0;
  const AMBIENT_FREQS = [
    440.00, 493.88, 523.25, 659.25, 739.99,    // A4 B4 C5 E5 F#5
    880.00, 987.77, 1046.50, 1318.51, 1479.98, // A5 B5 C6 E6 F#6
  ];
  const AMBIENT_GAIN = 0.075;
  const AMBIENT_RATE_MIN = 0.025, AMBIENT_RATE_MAX = 0.16; // notes/sec, breath-gated
  function makeImpulseResponse(ctx, duration, decay) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
    return impulse;
  }
  function buildAudioGraph() {
    if (disposed || audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    muteGain = audioCtx.createGain(); muteGain.gain.value = 0;
    muteGain.connect(audioCtx.destination);
    reverbConvolver = audioCtx.createConvolver();
    reverbConvolver.buffer = makeImpulseResponse(audioCtx, 3.4, 2.1);
    reverbConvolver.connect(muteGain);
  }
  function setSoundEnabled(on) {
    if (disposed) return;
    soundEnabled = on;
    if (on) buildAudioGraph();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (muteGain) {
      const now = audioCtx.currentTime;
      muteGain.gain.cancelScheduledValues(now);
      muteGain.gain.linearRampToValueAtTime(on ? 1 : 0, now + 0.6);
    }
    if (on) startAmbientScheduler(); else stopAmbientScheduler();
    if (soundToggleEl) {
      soundToggleEl.setAttribute('aria-pressed', String(on));
      if (soundToggleLabelEl) soundToggleLabelEl.textContent = on ? 'Sound on' : 'Sound off';
    }
  }
  const soundToggle = bindPersistedSoundToggle(container, soundToggleEl, setSoundEnabled, 'outside');

  function triggerAmbientChime(now, freq) {
    const osc1 = audioCtx.createOscillator(); osc1.type = 'sine';
    osc1.frequency.value = freq;
    const osc2 = audioCtx.createOscillator(); osc2.type = 'sine';
    osc2.frequency.value = freq * 2 + (Math.random() * 1.6 - 0.8); // detuned off a clean octave
    const osc3 = audioCtx.createOscillator(); osc3.type = 'sine';
    osc3.frequency.value = freq * 3 + (Math.random() * 3 - 1.5); // detuned off a clean 12th
    const g1 = audioCtx.createGain(); g1.gain.value = 1;
    const g2 = audioCtx.createGain(); g2.gain.value = 0.34;
    const g3 = audioCtx.createGain(); g3.gain.value = 0.16;
    const attack = 1.4 + Math.random() * 1.2; // 1.4-2.6s, per the brief's "long attack (1-3+s)"
    const release = 4 + Math.random() * 2; // 4-6s
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(AMBIENT_GAIN, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);
    osc1.connect(g1); osc2.connect(g2); osc3.connect(g3);
    g1.connect(env); g2.connect(env); g3.connect(env);
    const dry = audioCtx.createGain(); dry.gain.value = 0.22;
    const wet = audioCtx.createGain(); wet.gain.value = 0.85; // mostly wet — large, open space
    env.connect(dry); dry.connect(muteGain);
    env.connect(wet); wet.connect(reverbConvolver);
    const stopAt = now + attack + release + 0.3;
    [osc1, osc2, osc3].forEach(o => { o.start(now); o.stop(stopAt); });
  }

  const SCHEDULE_AHEAD = 1.2;    // seconds — how far past "now" to schedule notes each tick (HIDDEN_LOOKAHEAD while hidden)
  const SCHEDULE_INTERVAL = 250; // ms — comfortably under the browser's first (1s) background-throttle tier, so ordinary (non-intensive) backgrounding never even opens a gap
  let nextAmbientTime = 0;
  let ambientSchedulerId = null;

  function scheduleAmbientNotes() {
    if (!audioCtx || !soundEnabled) return;
    const now = audioCtx.currentTime;
    // Notes whose moment passed while the timers were held back are skipped,
    // not played all at once.
    if (nextAmbientTime < now) nextAmbientTime = now;
    const ahead = document.hidden ? HIDDEN_LOOKAHEAD : SCHEDULE_AHEAD;
    while (nextAmbientTime < now + ahead) {
      const bp = breathePhase(nextAmbientTime);
      const rate = THREE.MathUtils.lerp(AMBIENT_RATE_MIN, AMBIENT_RATE_MAX, bp); // notes/sec
      let idx = Math.floor(Math.random() * AMBIENT_FREQS.length);
      if (AMBIENT_FREQS[idx] === lastAmbientFreq) idx = (idx + 1 + Math.floor(Math.random() * (AMBIENT_FREQS.length - 1))) % AMBIENT_FREQS.length;
      lastAmbientFreq = AMBIENT_FREQS[idx];
      triggerAmbientChime(nextAmbientTime, lastAmbientFreq);
      const wait = -Math.log(1 - Math.random()) / Math.max(rate, 0.0001);
      nextAmbientTime += wait;
    }
  }

  function startAmbientScheduler() {
    if (ambientSchedulerId != null || !audioCtx || audioCtx.state === 'closed' || disposed) return;
    nextAmbientTime = audioCtx.currentTime + 0.3;
    scheduleAmbientNotes();
    ambientSchedulerId = setInterval(scheduleAmbientNotes, SCHEDULE_INTERVAL);
  }
  function stopAmbientScheduler() {
    if (ambientSchedulerId != null) { clearInterval(ambientSchedulerId); ambientSchedulerId = null; }
  }
  // The sound plays on in a hidden tab, on its own timer (with it off, the
  // context sleeps); coming back resyncs the picture's clock and wakes the
  // context.
  const onVisibilityChange = () => {
    if (disposed) return;
    if (document.hidden) {
      if (!soundEnabled && audioCtx && audioCtx.state === 'running') audioCtx.suspend();
      return;
    }
    clock.resync();
    if (soundEnabled && audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const CHIME_GAIN = 0.22;
  function chimeMichael(now) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = 660;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(CHIME_GAIN, now + 0.006); // struck — near-instant attack
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0); // short, controlled decay
    osc.connect(g); g.connect(muteGain); // dry — no reverb send, precise and contained
    osc.start(now); osc.stop(now + 1.1);
  }
  function chimeGabriel(now) {
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(164.81, now + 1.1);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(CHIME_GAIN, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
    osc.connect(g); g.connect(muteGain);
    osc.start(now); osc.stop(now + 1.4);
  }
  function chimeRaphael(now) {
    const oscA2 = audioCtx.createOscillator(), oscB2 = audioCtx.createOscillator();
    oscA2.type = 'sine'; oscB2.type = 'sine';
    oscA2.frequency.value = 440; oscB2.frequency.value = 443;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(CHIME_GAIN * 0.85, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);
    oscA2.connect(g); oscB2.connect(g); g.connect(muteGain);
    oscA2.start(now); oscB2.start(now);
    oscA2.stop(now + 3.1); oscB2.stop(now + 3.1);
  }
  function chimeEmmanuel(now) {
    const FUND = 130;
    const osc1 = audioCtx.createOscillator(); osc1.type = 'sine'; osc1.frequency.value = FUND;
    const osc2 = audioCtx.createOscillator(); osc2.type = 'sine'; osc2.frequency.value = FUND * 2;
    const osc3 = audioCtx.createOscillator(); osc3.type = 'sine'; osc3.frequency.value = FUND * 3;
    const gFund = audioCtx.createGain(); gFund.gain.value = 1;
    const g2nd = audioCtx.createGain(); g2nd.gain.value = 0.55; // real presence, not a token amount
    const g3rd = audioCtx.createGain(); g3rd.gain.value = 0.32;
    const g = audioCtx.createGain(); // shared swell/decay envelope for all three partials
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(CHIME_GAIN * 0.9, now + 1.1); // slow swell — arriving, not struck
    g.gain.exponentialRampToValueAtTime(0.0001, now + 5.6); // long decay
    osc1.connect(gFund); osc2.connect(g2nd); osc3.connect(g3rd);
    gFund.connect(g); g2nd.connect(g); g3rd.connect(g);
    const dry = audioCtx.createGain(); dry.gain.value = 0.35;
    const wet = audioCtx.createGain(); wet.gain.value = 1.0;
    g.connect(dry); dry.connect(muteGain);
    g.connect(wet); wet.connect(reverbConvolver);
    [osc1, osc2, osc3].forEach(o => { o.start(now); o.stop(now + 5.8); });
  }
  function chimeNature(now) {
    const r = 3.9;
    let x = 0.15 + Math.random() * 0.7;
    const steps = 6, stepDur = 0.11, baseFreq = 300;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    for (let i = 0; i < steps; i++) {
      x = r * x * (1 - x);
      osc.frequency.setValueAtTime(baseFreq * (0.7 + 0.9 * x), now + i * stepDur);
    }
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(CHIME_GAIN * 0.8, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + steps * stepDur + 0.6);
    osc.connect(g); g.connect(muteGain);
    osc.start(now); osc.stop(now + steps * stepDur + 0.7);
  }
  const CHIME_FNS = [chimeGabriel, chimeMichael, chimeRaphael, chimeEmmanuel, chimeNature]; // index matches POWER_SOURCES order
  function triggerChime(psIndex) {
    if (!soundEnabled || !audioCtx) return;
    CHIME_FNS[psIndex]?.(audioCtx.currentTime);
  }

  function petalSway(t, swayIndex) {
    return 1 + 0.03 * Math.sin(t * (0.07 + 0.011 * swayIndex) + swayIndex * 1.9);
  }

  let reduceMotion = prefersReducedMotion();
  let elapsed = 0;
  let animId = null;
  let paused = false;
  let petalsBuilt = false; // false until the first frame has written real vertices
  const tmpColor = new THREE.Color();
  const _anchor = new THREE.Vector3(); // reused scratch — every anchor read/write below happens immediately, no cross-frame state

  function updatePetal(inst, sway, globalScaleXY, globalScaleZ, writeGeometry, writeColor) {
    const length = inst.length * globalScaleXY * sway;
    const halfWidth = inst.halfWidth * globalScaleXY * sway;
    const height = inst.height * globalScaleZ * sway;
    for (let i = 0; i < topo.count; i++) {
      const u = topo.uArr[i], w = topo.wArr[i];
      const hw = halfWidth * petalHalfWidth(u);
      const localX = u * length, localY = w * hw;
      const y = height * petalHeightProfile(u, w);
      const x = localX * inst.cosA - localY * inst.sinA;
      const zPlane = localX * inst.sinA + localY * inst.cosA;
      if (writeGeometry) { inst.pos[i * 3] = x; inst.pos[i * 3 + 1] = y; inst.pos[i * 3 + 2] = zPlane; }

      if (writeColor) {
        const b = i * 3;
        const boost = pulseBoostAt(x, y, zPlane);
        inst.col[b] = Math.min(1, inst.baseCol[b] + boost);
        inst.col[b + 1] = Math.min(1, inst.baseCol[b + 1] + boost);
        inst.col[b + 2] = Math.min(1, inst.baseCol[b + 2] + boost);
      }
    }
    if (writeGeometry) {
      inst.geo.attributes.position.needsUpdate = true;
      inst.geo.computeVertexNormals();
      inst.boundingSphere.radius = Math.hypot(length, halfWidth, height);
    }
    if (writeColor) inst.geo.attributes.color.needsUpdate = true;
  }

  function updateHoverGlow(inst) {
    inst.hoverGlow = THREE.MathUtils.lerp(inst.hoverGlow, inst === hoveredInst ? 1 : 0, HOVER_LERP_RATE);
    const shader = inst.mat.userData.shader;
    if (shader) shader.uniforms.fresnelGlow.value = BASE_FRESNEL_GLOW + inst.hoverGlow * HOVER_FRESNEL_BOOST;
  }

  function anchorWorldPos(inst, u, out) {
    const hw = 0; // centerline (w=0)
    const length = inst._curLength, height = inst._curHeight;
    const localX = u * length, localY = hw;
    const y = height * petalHeightProfile(u, 0);
    const x = localX * inst.cosA - localY * inst.sinA;
    const zPlane = localX * inst.sinA + localY * inst.cosA;
    out.set(x, y, zPlane);
    return out;
  }

  function animate() {
    animId = requestAnimationFrame(animate);
    const dt = clock.tick();
    if (!reduceMotion) elapsed += dt;

    const pulseWasActive = pulseActive;
    if (pulseActive && clock.elapsed - pulseStart > PULSE_DURATION) pulseActive = false;

    if (pointerInside && !orbitDrag?.isDragging) {
      pointerNdc.set(pointerNdcX, pointerNdcY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(petalMeshes, false);
      hoveredInst = hits.length ? petalInstances.find(inst => inst.mesh === hits[0].object) : null;
    }

    const bp = reduceMotion ? 0.5 : breathePhase(elapsed);
    const globalScaleXY = 1 + 0.035 * (bp - 0.5) * 2;
    const globalScaleZ = 1 + 0.12 * (bp - 0.5) * 2;

    const writeGeometry = !reduceMotion || !petalsBuilt;
    const writeColor = writeGeometry || pulseActive || pulseWasActive;

    petalInstances.forEach(inst => {
      const sway = reduceMotion ? 1 : petalSway(elapsed, inst.swayIndex);
      inst._curLength = inst.length * globalScaleXY * sway;
      inst._curHeight = inst.height * globalScaleZ * sway;
      if (writeGeometry || writeColor) updatePetal(inst, sway, globalScaleXY, globalScaleZ, writeGeometry, writeColor);
      updateHoverGlow(inst);
    });
    petalsBuilt = true;

    if (writeGeometry || writeColor) {
      podMesh.scale.setScalar(1 + 0.02 * (bp - 0.5) * 2);
      {
        const boost = pulseBoostAt(podMesh.position.x, podMesh.position.y, podMesh.position.z);
        podMat.emissiveIntensity = 0.55 + boost * 0.8;
      }

      PS_ANCHORS.forEach((a, i) => {
        const inst = petalInstances[a.inst];
        anchorWorldPos(inst, a.u, _anchor);
        psPoints.pos[i * 3] = _anchor.x; psPoints.pos[i * 3 + 1] = _anchor.y; psPoints.pos[i * 3 + 2] = _anchor.z;
        tmpColor.setHSL(inst.hue, 0.55, 0.72);
        const boost = pulseBoostAt(_anchor.x, _anchor.y, _anchor.z);
        psPoints.col[i * 3] = Math.min(1, tmpColor.r + boost);
        psPoints.col[i * 3 + 1] = Math.min(1, tmpColor.g + boost);
        psPoints.col[i * 3 + 2] = Math.min(1, tmpColor.b + boost);
      });
      psPoints.geo.attributes.position.needsUpdate = true;
      psPoints.geo.attributes.color.needsUpdate = true;

      let newestIdx = 0;
      originEntries.forEach((e, i) => {
        const inst = petalInstances[e.inst];
        anchorWorldPos(inst, e.u, _anchor);
        originPoints.pos[i * 3] = _anchor.x; originPoints.pos[i * 3 + 1] = _anchor.y; originPoints.pos[i * 3 + 2] = _anchor.z;
        tmpColor.setHSL(inst.hue, 0.5, 0.8);
        const boost = pulseBoostAt(_anchor.x, _anchor.y, _anchor.z);
        originPoints.col[i * 3] = Math.min(1, tmpColor.r + boost);
        originPoints.col[i * 3 + 1] = Math.min(1, tmpColor.g + boost);
        originPoints.col[i * 3 + 2] = Math.min(1, tmpColor.b + boost);
        if (e.newest) {
          const j = newestIdx++;
          newestGlow.pos[j * 3] = _anchor.x; newestGlow.pos[j * 3 + 1] = _anchor.y; newestGlow.pos[j * 3 + 2] = _anchor.z;
          newestGlow.col[j * 3] = Math.min(1, tmpColor.r + boost);
          newestGlow.col[j * 3 + 1] = Math.min(1, tmpColor.g + boost);
          newestGlow.col[j * 3 + 2] = Math.min(1, tmpColor.b + boost);
        }
      });
      originPoints.geo.attributes.position.needsUpdate = true;
      originPoints.geo.attributes.color.needsUpdate = true;
      newestGlow.geo.attributes.position.needsUpdate = true;
      newestGlow.geo.attributes.color.needsUpdate = true;

      const podR = SCALE * 0.15;
      const magiPos = [-podR * 0.42, SCALE * 0.07 + podR * 0.68, podR * 0.22];
      const psiPos = [podR * 0.42, SCALE * 0.07 + podR * 0.68, -podR * 0.18];
      [magiPos, psiPos].forEach((p, i) => {
        centerPoints.pos[i * 3] = p[0]; centerPoints.pos[i * 3 + 1] = p[1]; centerPoints.pos[i * 3 + 2] = p[2];
        tmpColor.setHSL(GOLD_HUE, 0.65, 0.85);
        const boost = pulseBoostAt(p[0], p[1], p[2]);
        centerPoints.col[i * 3] = Math.min(1, tmpColor.r + boost);
        centerPoints.col[i * 3 + 1] = Math.min(1, tmpColor.g + boost);
        centerPoints.col[i * 3 + 2] = Math.min(1, tmpColor.b + boost);
      });
      centerPoints.geo.attributes.position.needsUpdate = true;
      centerPoints.geo.attributes.color.needsUpdate = true;
    }


    curtainPlanes.forEach(cp => {
      cp.mesh.quaternion.copy(camera.quaternion);
      if (reduceMotion) return;
      const arr = cp.geo.attributes.position.array;
      const t = elapsed * cp.driftSpeed;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = cp.base[i], by = cp.base[i + 1];
        const nx = cp.noise(bx * 0.006 + t, by * 0.006);
        const ny = cp.noise(bx * 0.006, by * 0.006 + t + 100);
        arr[i] = bx + nx * SCALE * 0.06;
        arr[i + 1] = by + ny * SCALE * 0.05;
      }
      cp.geo.attributes.position.needsUpdate = true;
    });

    renderer.render(scene, camera);
    clippedPreview?.blit();
  }
  animate();

  // Motion reduced while open: everything comes to rest as it starts when
  // reduced from the first, the petals rewritten once and the curtains
  // undisturbed.
  const reducedWatch = onReducedMotionChange(next => {
    reduceMotion = next;
    if (!next) return;
    petalsBuilt = false;
    for (const cp of curtainPlanes) { cp.geo.attributes.position.array.set(cp.base); cp.geo.attributes.position.needsUpdate = true; }
  });

  const resize = bindGuardedResize(container, () => {
    const nw = container.clientWidth || window.innerWidth;
    const nh = container.clientHeight || window.innerHeight;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
    managedRenderer.applyPixelRatio();
  });

  return {
    setPaused(next) {
      if (disposed || paused === next) return;
      paused = next;
      if (paused) {
        if (animId !== null) cancelAnimationFrame(animId);
        animId = null;
      } else {
        clock.resync();
        animId = requestAnimationFrame(animate);
      }
    },
    dispose() {
      disposed = true;
      if (animId !== null) cancelAnimationFrame(animId);
      timers.dispose();
      resize.dispose();
      reducedWatch.dispose();
      orbitDrag?.dispose();
      wheelZoom?.dispose();
      touchGuard?.dispose();
      if (onClick) container.removeEventListener('click', onClick);
      if (onPointerMove) container.removeEventListener('pointermove', onPointerMove);
      if (onPointerLeave) container.removeEventListener('pointerleave', onPointerLeave);
      soundToggle.dispose();
      managedRenderer.dispose();
      clippedPreview?.dispose();
      starGeo.dispose(); starMat.dispose();
      nebula.geo.dispose(); nebula.mat.dispose();
      curtainPlanes.forEach(cp => { cp.geo.dispose(); cp.mat.dispose(); cp.tex.dispose(); scene.remove(cp.mesh); });
      seamVeinTex.dispose();
      petalInstances.forEach(inst => { inst.geo.dispose(); inst.mat.dispose(); });
      podGeo.dispose(); podMat.dispose();
      psPoints.geo.dispose(); psPoints.mat.dispose(); psPoints.haloMat.dispose();
      originPoints.geo.dispose(); originPoints.mat.dispose(); originPoints.haloMat.dispose();
      centerPoints.geo.dispose(); centerPoints.mat.dispose(); centerPoints.haloMat.dispose();
      newestGlow.geo.dispose(); newestGlow.mat.dispose(); newestGlow.haloMat.dispose();
      dotTex.dispose();
      stopAmbientScheduler();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      muteGain?.disconnect();
      reverbConvolver?.disconnect();
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      muteGain = reverbConvolver = null;
      soundEnabled = false;
      titleEl?.remove(); hintEl?.remove(); soundToggleEl?.remove();
      jumpList?.dispose(); srLiveEl?.remove();
      container.innerHTML = '';
    },
  };
}
