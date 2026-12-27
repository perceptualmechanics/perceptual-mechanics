// The Plenum's surface drawn by WebGL2: some 13,600 hairlines, every one of
// which moves every frame. The 2D canvas drew the same (and still does where
// WebGL2 isn't there: euphonia.plenum.ambient.js), but Safari paints them on
// one thread, 43 ms a frame on an iPhone; here the GPU projects the static
// geometry itself, and a frame costs the script only its uniforms.
//
// It is the 2D drawing's picture, rule for rule: euphonia.plenum.js's
// projection (toPage), each line cut where it meets the world (against,
// crossing), and four bands by depth, nearer brighter. A canvas strokes a
// band's lines as one path, painted once where they cross, and lays the
// bands over one another in turn; so each band's coverage is gathered in a
// channel of its own, the most any line covers, and the four are laid
// together at the end.
//
// It draws on a canvas of its own that the page shows as it is, one for each
// side of the world: copied into the 2D canvas over it, Firefox read it back
// from the GPU every frame (p95 25 to 41 ms at 2×).
import { linkProgram, rgba, SQUARE } from './euphonia.gl.js';
import { BESIDE, BEFORE, HIDDEN } from './euphonia.plenum.js';

// A line's four corners, from the ends of what's left of it on the side of
// the world asked for: beside it, or before it.
const LINE = `#version 300 es
layout(location = 0) in vec4 a;
layout(location = 1) in vec4 b;
// The projection's rows: page x and y, depth in 4-D, and toward the reader.
uniform vec4 rows[4];
// The world's ball and the reach; the ring the reach is set at, and the
// disc the ball fills on the page (toPage's frame.origin).
uniform float ball, reach, ring, origin;
uniform vec2 centre, rim, size;
uniform float k, width;
uniform int side, bands;
flat out vec4 band;
flat out vec2 from, to;
out vec2 at;
vec3 seen(vec4 p) { return vec3(dot(rows[0], p), dot(rows[1], p), dot(rows[3], p)); }
int against(vec3 p) {
  float r2 = dot(p.xy, p.xy), b2 = ball * ball;
  return r2 >= b2 ? ${BESIDE} : p.z > 0.0 && r2 + p.z * p.z >= b2 ? ${BEFORE} : ${HIDDEN};
}
vec2 page(vec2 p) {
  float r = length(p);
  if (r < ball) return centre + k * origin * vec2(p.x, -p.y) / ball;
  float t = ring * (r - ball) / (reach - ball);
  vec2 u = r > 1e-12 ? p / r : vec2(0.0);
  return centre + k * vec2(u.x, -u.y) * (origin + (rim - origin) * t);
}
// Where the line from p, the more in view, to q first meets the world: its
// outline, or its surface.
vec3 meets(vec3 p, vec3 q, bool outline) {
  vec3 d = q - p, m = vec3(1.0, 1.0, outline ? 0.0 : 1.0);
  float A = dot(d * d, m), B = 2.0 * dot(p * d, m), C = dot(p * p, m) - ball * ball;
  return mix(p, q, clamp((-B - sqrt(max(0.0, B * B - 4.0 * A * C))) / (2.0 * A), 0.0, 1.0));
}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  band = vec4(0.0); from = to = at = vec2(0.0);
  vec3 p = seen(a), q = seen(b);
  int wp = against(p), wq = against(q);
  if (wp != wq) {
    if (wp > wq) { vec3 s = p; p = q; q = s; int w = wp; wp = wq; wq = w; }
    vec3 cut = meets(p, q, wp == ${BESIDE});
    if (wp == side) q = cut;
    // A line from beside the world to before it goes on over the globe.
    else if (wp == ${BESIDE} && wq == ${BEFORE} && side == ${BEFORE}) p = cut;
    else return;
  } else if (wp != side) return;
  float deep = (dot(rows[2], a) + dot(rows[2], b)) / 2.0 / reach;
  int n = clamp(int(floor((deep + 1.0) / 2.0 * float(bands))), 0, bands - 1);
  band[side == ${BEFORE} ? 0 : n] = 1.0;
  from = page(p.xy); to = page(q.xy);
  // Wide enough for the line and its soft edge, all round.
  float w = width / 2.0 + 1.0, l = length(to - from);
  vec2 u = l > 0.0 ? (to - from) / l : vec2(1.0, 0.0);
  at = ((gl_VertexID & 1) == 0 ? from - u * w : to + u * w) + vec2(-u.y, u.x) * (gl_VertexID < 2 ? -w : w);
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`;
// How much of the pixel the line covers, in its band's channel.
const COVER = `#version 300 es
precision highp float;
flat in vec4 band;
flat in vec2 from, to;
in vec2 at;
uniform float width;
out vec4 cover;
void main() {
  vec2 d = to - from;
  float s = clamp(dot(at - from, d) / max(dot(d, d), 1e-12), 0.0, 1.0);
  cover = band * clamp(width / 2.0 + 0.5 - length(at - from - s * d), 0.0, min(1.0, width));
}`;
// The bands laid one over another, each at its strength, in the one colour.
const LAY = `#version 300 es
precision highp float;
uniform sampler2D covers;
uniform vec4 alphas, tint;
out vec4 colour;
void main() {
  vec4 clear = 1.0 - alphas * tint.a * texelFetch(covers, ivec2(gl_FragCoord.xy), 0);
  float a = 1.0 - clear.x * clear.y * clear.z * clear.w;
  colour = vec4(tint.rgb * a, a);
}`;

// The surface on one side of the world, BESIDE or BEFORE, drawn on `canvas`,
// or null without WebGL2. `patches` and `mesh` are the geometry's
// (plenumGeometry), `reach` its reach, `ring` where that's set.
export function createMesh(canvas, side, { patches, mesh }, reach, ring) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  // Every line of every patch, its two ends.
  const n = mesh + 1, ends = [];
  for (const p of patches) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const o = (i * n + j) * 4, end = (from, to) => { for (const at of [from, to]) for (let c = 0; c < 4; c++) ends.push(p[at + c]); };
    if (i + 1 < n) end(o, o + n * 4);
    if (j + 1 < n) end(o, o + 4);
  }
  const lines = new Float32Array(ends), count = lines.length / 8;

  let ready = null;
  function raise() {
    const buffer = data => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); };
    const line = linkProgram(gl, LINE, COVER), lay = linkProgram(gl, SQUARE, LAY);
    const lineVao = gl.createVertexArray();
    gl.bindVertexArray(lineVao);
    buffer(lines);
    for (const at of [0, 1]) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 32, 16 * at); gl.vertexAttribDivisor(at, 1); }
    const squareVao = gl.createVertexArray();
    gl.bindVertexArray(squareVao);
    buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const covers = gl.createTexture(), gather = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, covers);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    return { line, lay, lineVao, squareVao, covers, gather, w: 0, h: 0 };
  }
  const attempt = () => { try { ready = raise(); } catch (err) { ready = null; console.warn(`The Plenum's surface falls back to 2D: ${err.message}`); } };
  attempt();
  // A graphics reset takes the context; the 2D drawing stands in until the
  // browser gives it back, which it does only where the loss was prevented.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = null; });
  canvas.addEventListener('webglcontextrestored', attempt);

  return {
    // Whether it can draw: not while the context is lost.
    get ready() { return ready !== null; },
    clear() {
      if (!ready) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    },
    // `page` is toPage's frame, `alphas` each band's strength (before the
    // world, all one band, the first), `width` a line's in device pixels.
    draw({ w, h, rows, page, alphas, width, colour }) {
      const { line, lay, lineVao, squareVao, covers, gather } = ready;
      if (ready.w !== w || ready.h !== h) {
        canvas.width = ready.w = w; canvas.height = ready.h = h;
        gl.bindTexture(gl.TEXTURE_2D, covers);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, gather);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, covers, 0);
        gl.viewport(0, 0, w, h);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, gather);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
      gl.useProgram(line.p);
      gl.uniform4fv(line.u('rows'), rows.flat());
      for (const [name, value] of [['ball', page.ball], ['reach', reach], ['ring', ring], ['origin', page.origin], ['k', page.view.k], ['width', width]]) gl.uniform1f(line.u(name), value);
      gl.uniform2f(line.u('centre'), page.view.cx, page.view.cy); gl.uniform2f(line.u('rim'), page.rim.x, page.rim.y); gl.uniform2f(line.u('size'), w, h);
      gl.uniform1i(line.u('side'), side); gl.uniform1i(line.u('bands'), alphas.length);
      gl.bindVertexArray(lineVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(lay.p);
      gl.uniform1i(lay.u('covers'), 0);
      gl.uniform4fv(lay.u('alphas'), alphas); gl.uniform4fv(lay.u('tint'), rgba(colour));
      gl.bindVertexArray(squareVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
