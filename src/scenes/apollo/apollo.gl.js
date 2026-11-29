// Apollo's light, drawn by WebGL2 on a canvas under the scene's 2D one: the
// dark, the corona's strands, the band and the struck lines' flashes, in the
// order and with the blending apollo.js paint() gives them on a 2D canvas, so
// the 2D canvas over this carries only what it draws after them. Firefox draws
// a 2D canvas on the CPU, and the corona's 260 strands cost it 13 ms a frame
// at 2x however they were drawn there; here they are one draw.
//
// Colours are premultiplied, as a canvas keeps them. A canvas's 'lighter' is
// blending ONE, ONE; source-over is ONE, ONE_MINUS_SRC_ALPHA; both clamp
// each write to 1, as an 8-bit framebuffer does.

// A strand's ribbon, its vertices from apollo.js (strandVertices): a point on
// the page, the signed distance across from the strand's line (out to a pixel
// past its edge, for the antialiased edge), its half width, where it falls in
// its gradient, and its colour and strength.
const STRAND = `#version 300 es
layout(location = 0) in vec2 at;
layout(location = 1) in vec3 across;     // distance across, half width, gradient t
layout(location = 2) in vec4 ink;        // rgb 0..1, alpha
uniform vec2 size;
out vec3 a;
out vec4 c;
void main() {
  a = across; c = ink;
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`;
// Coverage as a canvas's stroke gives it: how much of the pixel's width
// across the line lies inside the stroke. The gradient is the 2D drawing's,
// its stops (apollo.js STRAND_STOPS) interpolated along x, and held at the
// end stops beyond them, as a canvas gradient pads.
const strandFragment = stops => `#version 300 es
precision highp float;
in vec3 a;
in vec4 c;
out vec4 colour;
float along(float t) {
  ${stops.slice(1).map(([at, share], i) => { const [at0, share0] = stops[i]; return `if (t <= ${at.toFixed(6)}) return ${share0.toFixed(6)} + ${(share - share0).toFixed(6)} * (t - ${at0.toFixed(6)}) / ${(at - at0).toFixed(6)};`; }).join('\n  ')}
  return ${stops.at(-1)[1].toFixed(6)};
}
void main() {
  float d = abs(a.x), half_ = a.y;
  float cover = max(0.0, min(d + 0.5, half_) - max(d - 0.5, -half_));
  float alpha = c.a * along(clamp(a.z, ${stops[0][0].toFixed(6)}, ${stops.at(-1)[0].toFixed(6)})) * cover;
  colour = vec4(c.rgb * alpha, alpha);
}`;

// A rectangle of the page, (x, y, w, h) in pixels, its texture read pixel for
// pixel across (u along its width, the image's columns) and, for the
// continuum, down.
const RECT = `#version 300 es
uniform vec4 rect;
uniform vec2 size;
out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = corner;
  vec2 px = rect.xy + corner * rect.zw;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.0, 1.0);
}`;
// An image drawn as drawImage draws it, smoothing off, by globalAlpha.
const IMAGE = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform float strength;
in vec2 uv;
out vec4 colour;
void main() { colour = texture(image, uv) * strength; }`;
// A struck line's flash: its colour fading in to its middle and out again
// down the band, over a column 2r wide, its edges covered as fillRect covers
// a pixel it only partly takes (the quad is drawn a pixel wider each side, so
// those pixels are reached).
const FLASH = `#version 300 es
precision highp float;
uniform vec2 column;    // its left and right edges, in pixels
uniform vec4 tint;      // rgb 0..1, alpha at the middle
in vec2 uv;
out vec4 colour;
void main() {
  float x = gl_FragCoord.x;
  float cover = max(0.0, min(x + 0.5, column.y) - max(x - 0.5, column.x));
  float alpha = tint.a * (1.0 - abs(uv.y * 2.0 - 1.0)) * min(cover, 1.0);
  colour = vec4(tint.rgb * alpha, alpha);
}`;

// The renderer, or null without WebGL2 (apollo.js then paints it all in 2D).
export function createApolloGL(canvas, stops) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: false });
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const link = (vertex, fragment) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = new Map();
    return { p, u: name => (at.has(name) ? at.get(name) : at.set(name, gl.getUniformLocation(p, name)).get(name)) };
  };
  const strand = link(STRAND, strandFragment(stops)), image = link(RECT, IMAGE), flash = link(RECT, FLASH);

  // The strands' vertices, nine floats each, rewritten every frame; their
  // triangles, two to each segment of each strand, fixed once the strands
  // and their segments are known.
  const strandVao = gl.createVertexArray();
  gl.bindVertexArray(strandVao);
  const strandBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, strandBuffer);
  for (const [loc, n, offset] of [[0, 2, 0], [1, 3, 2], [2, 4, 5]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 36, offset * 4); }
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  let indexCount = 0;
  const bareVao = gl.createVertexArray();
  gl.bindVertexArray(null);

  const texture = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const continuum = texture(), mask = texture(), emit = texture();
  const upload = (t, source) => {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };

  const rect = (prog, x, y, w, h) => {
    gl.uniform4f(prog.u('rect'), x, y, w, h);
    gl.bindVertexArray(bareVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const drawImage = (t, strength, x, y, w, h) => {
    gl.useProgram(image.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(image.u('image'), 0);
    gl.uniform1f(image.u('strength'), strength);
    rect(image, x, y, w, h);
  };
  const sourceOver = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), lighter = () => gl.blendFunc(gl.ONE, gl.ONE);

  return {
    // Each segment of each strand, two triangles across its ribbon: a strand
    // is 2 (segments + 1) vertices, its left side then its right.
    strands(count, segments) {
      const per = 2 * (segments + 1), out = new Uint16Array(count * segments * 6);
      let o = 0;
      for (let s = 0; s < count; s++) for (let k = 0; k < segments; k++) {
        const a = s * per + k, b = a + 1, c = a + segments + 1, d = c + 1;
        out[o++] = a; out[o++] = b; out[o++] = c; out[o++] = b; out[o++] = d; out[o++] = c;
      }
      // The index buffer is the strands' vertex array's own binding.
      gl.bindVertexArray(strandVao);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, out, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      indexCount = out.length;
    },
    continuum: source => upload(continuum, source),
    band(maskSource, emitSource) { upload(mask, maskSource); upload(emit, emitSource); },
    // A frame: the dark; the strands; the band as drawBand() lays it, the
    // continuum and its absorption by 1 − mix, the emission and its glow by
    // mix; the flashes, each { x, r, rgb, alpha }.
    draw({ W, H, dark, vertices, band, mix, glow, glowStrength, flashes }) {
      gl.viewport(0, 0, W, H);
      gl.clearColor(dark[0], dark[1], dark[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      lighter();
      gl.useProgram(strand.p);
      gl.uniform2f(strand.u('size'), W, H);
      gl.bindVertexArray(strandVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, strandBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
      for (const prog of [image, flash]) { gl.useProgram(prog.p); gl.uniform2f(prog.u('size'), W, H); }
      const { x, y, w, h } = band;
      if (mix < 1) {
        sourceOver();
        drawImage(continuum, 1 - mix, x, y, w, h);
        drawImage(mask, 1 - mix, x, y, w, h);
      }
      if (mix > 0) {
        lighter();
        drawImage(emit, mix * glowStrength, x, y - glow, w, h + glow * 2);
        drawImage(emit, mix, x, y, w, h);
      }
      lighter();
      gl.useProgram(flash.p);
      for (const f of flashes) {
        gl.uniform4f(flash.u('tint'), f.rgb[0] / 255, f.rgb[1] / 255, f.rgb[2] / 255, f.alpha);
        gl.uniform2f(flash.u('column'), f.x - f.r, f.x + f.r);
        rect(flash, f.x - f.r - 1, y, 2 * f.r + 2, h);
      }
      gl.disable(gl.BLEND);
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
