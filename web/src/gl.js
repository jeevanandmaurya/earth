// Thin WebGL2 layer: programs, textures, targets.
/** after a crash of the graphics a browser says no for a moment: asked again a few times before giving up */
export async function context(canvas) {
  if (!globalThis.WebGL2RenderingContext) throw Object.assign(Error('no WebGL2'), { why: 'old' }); let gl = null; for (let k = 0; k < 5 && !gl; k++) { if (k) await new Promise(r => setTimeout(r, 500 * k)); gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); }
  if (!gl) throw Object.assign(Error('no graphics'), { why: 'busy' }); gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); gl.clip = gl.getExtension('EXT_clip_control'); gl.multi = gl.getExtension('WEBGL_multi_draw'); return gl;
}
/** How depth is kept. on: the picture itself: near / distance, 1 at the eye and 0 at infinity, which is exact in the middle of a triangle of any size. (A logarithm worked out at the corners is not:
 *  a wall that begins behind the eye was cut off metres before one reached it.) Off, or where the browser cannot do it: the usual 0..1, nearest first */
export function deep(gl, on) {
  const X = gl.clip; on = on && !!X; gl.front = on ? gl.GEQUAL : gl.LEQUAL; gl.depthFunc(gl.front); gl.clearDepth(on ? 0 : 1); X?.clipControlEXT(X.LOWER_LEFT_EXT, on ? X.ZERO_TO_ONE_EXT : X.NEGATIVE_ONE_TO_ONE_EXT); const was = gl.isDeep; gl.isDeep = on; return !!was;
}
const HEAD = '#version 300 es\n', EXACTLY = 'precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DArray;precision highp sampler2DShadow;\n';
/** first: a simpler program that draws in place of this one until the driver has finished it (and as long as `hold` is set), so that nothing has to wait */
export function program(gl, vs, fs, defs = '', first = null) {
  const p = gl.createProgram(), sh = [];
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, HEAD + (t === gl.VERTEX_SHADER && gl.multi ? '#extension GL_ANGLE_multi_draw : require\n#define DRAWS\n' : '') + EXACTLY + (gl.clip ? '#define EXACT\n' : '') + defs + s); gl.compileShader(o); gl.attachShader(p, o); sh.push(o); }
  gl.linkProgram(p); let u = null, o; const X = gl.getExtension('KHR_parallel_shader_compile'), ready = () => !o.hold && (!!u || !X || gl.isContextLost() || gl.getProgramParameter(p, X.COMPLETION_STATUS_KHR));
  const done = () => { if (u) return u; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const e = sh.map(o => gl.getShaderInfoLog(o)).join('\n') + gl.getProgramInfoLog(p); throw Error('shader: ' + e); }
    u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { l: gl.getUniformLocation(p, a.name), t: a.type, n: a.size }; } return u; };
  return o = { p, done, ready, use(v) { if (first) { if (!ready()) return first.use(v); first = null; } const U = done(); gl.useProgram(p); let unit = 0; for (const k in U) { const { l, t } = U[k], x = v[k]; if (SAMP.has(t)) { gl.activeTexture(gl.TEXTURE0 + unit); const d = x || dummy(gl, t); gl.bindTexture(d.target, d.tex); if (!sent(U[k], unit)) gl.uniform1i(l, unit); unit++; } else if (x !== undefined && x !== null && !sent(U[k], x)) give(gl, l, t, x); } } };
}
/** Has a program this value already? It keeps what it was given, and every call saved is work saved for the page and for the browser's graphics process */
export function sent(q, x) {
  if (typeof x !== 'object') { if (q.v === x) return true; q.v = x; return false; } const n = x.length, v = q.v; if (v?.length !== n) { q.v = Array.from(x); return false; }
  let i = 0; while (i < n && v[i] === x[i]) i++; if (i === n) return true; for (; i < n; i++) v[i] = x[i]; return false;
}
export function give(gl, l, t, x) { switch (t) { case gl.FLOAT: x.length ? gl.uniform1fv(l, x) : gl.uniform1f(l, x); break; case gl.FLOAT_VEC2: gl.uniform2fv(l, x); break; case gl.FLOAT_VEC3: gl.uniform3fv(l, x); break; case gl.FLOAT_VEC4: gl.uniform4fv(l, x); break; case gl.INT: gl.uniform1i(l, x); break; case gl.UNSIGNED_INT_VEC4: gl.uniform4uiv(l, x); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, x); } }
/** waits, without holding up the page, until the driver has finished these programs */
export const linked = async P => { while (!P.every(p => p.ready())) await new Promise(r => setTimeout(r, 8)); for (const p of P) p.done(); };
export const SAMP = new Set([0x8B5E, 0x8B5F, 0x8DC1, 0x8B62, 0x8DD2]); const dummies = new WeakMap(); // sampler2D, 3D, 2DArray, 2DShadow, usampler2D: a sampler left unset still needs a texture of its own kind
function dummy(gl, t) { let d = dummies.get(gl); if (!d) dummies.set(gl, d = {}); return d[t] ||= t === 0x8B62 ? texture(gl, { w: 1, h: 1, fmt: 'depth24', compare: true }) : t === 0x8DD2 ? texture(gl, { w: 1, h: 1, fmt: 'rgba32ui', filter: 'nearest' }) : texture(gl, { w: 1, h: 1, data: new Uint8Array(4), ...(t === 0x8B5F ? { depth3: 1 } : t === 0x8DC1 ? { layers: 1 } : {}) }); }
const FMT = gl => ({ rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], srgb8: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rgba32ui: [gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT], r32ui: [gl.R32UI, gl.RED_INTEGER, gl.UNSIGNED_INT], rg32ui: [gl.RG32UI, gl.RG_INTEGER, gl.UNSIGNED_INT], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], depth: [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT], depth24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] });
export function texture(gl, { w, h, layers = 0, depth3 = 0, fmt = 'rgba8', data = null, filter = 'linear', wrap = 'clamp', wrapT, mip = false, compare = false, levels }) {
  const target = depth3 ? gl.TEXTURE_3D : layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex = gl.createTexture(), [i, f, t] = FMT(gl)[fmt], W = { clamp: gl.CLAMP_TO_EDGE, repeat: gl.REPEAT }; gl.bindTexture(target, tex);
  const n = mip ? levels || Math.floor(Math.log2(Math.max(w, h))) + 1 : 1; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (target === gl.TEXTURE_2D) { gl.texStorage2D(target, n, i, w, h); if (data) data.width ? gl.texSubImage2D(target, 0, 0, 0, f, t, data) : gl.texSubImage2D(target, 0, 0, 0, w, h, f, t, data); }
  else { gl.texStorage3D(target, n, i, w, h, layers || depth3); if (data) gl.texSubImage3D(target, 0, 0, 0, 0, w, h, layers || depth3, f, t, data); }
  const L = filter === 'linear'; gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, L ? gl.LINEAR : gl.NEAREST); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : L ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, W[wrap]); gl.texParameteri(target, gl.TEXTURE_WRAP_T, W[wrapT || wrap]); if (depth3) gl.texParameteri(target, gl.TEXTURE_WRAP_R, W[wrap]);
  if (compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (mip && data) { gl.generateMipmap(target); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(target, a.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  return { target, tex, w, h, layers, name: fmt, filter, fmt: f, type: t };
}
/** has the graphics card memory of its own? Built-in ones share the main memory */
export function ownMemory(gl) { const x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); return /nvidia|geforce|quadro|radeon (rx|pro)|intel.* arc.* [ab]\d/i.test(n); }
/** wipes the first layer of a new texture of many layers. Otherwise browsers write zeros into all of them before the first other use, which holds them up for up to a fifth of a second (measured: 160 -> 65 ms for 220 MB). Every layer has to be filled before it is read */
export function wipe(gl, t) { const back = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.tex, 0, 0); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, back); gl.deleteFramebuffer(fb); return t; }
/** a texture of layers gets room for more of them. list: the layers that hold something. The object stays the same, so whoever uses it need not know. Levels made from others (mip) have to be made again */
export function widen(gl, t, layers, list, o = {}) { const w = widening(gl, t, layers, o); w.copy(list); w.done(); }
/** the same in portions, for textures that take the card too long at once: makes the larger one; copy(list) as often as wanted, done() puts it in its place. What is written into t meanwhile has to be copied after that */
export function widening(gl, t, layers, o = {}) {
  const T = t.target, old = t.tex, was = t.layers, n = texture(gl, { w: t.w, h: t.h, layers, fmt: t.name, filter: t.filter, ...o }); wipe(gl, n);
  return {
    copy(list) { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindTexture(T, n.tex); for (const L of list) if (L < was) { gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, old, 0, L); gl.copyTexSubImage3D(T, 0, 0, 0, L, 0, 0, t.w, t.h); } gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.deleteFramebuffer(fb); },
    done() { gl.deleteTexture(old); t.tex = n.tex; t.layers = layers; },
  };
}
/** measures how long the graphics card works on each picture; null where the browser does not tell */
export function clock(gl) {
  const X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), Q = [], old = []; if (!X) return null; let on = null;
  return { begin() { if (Q.length > 7) return; gl.beginQuery(X.TIME_ELAPSED_EXT, on = old.pop() || gl.createQuery()); }, end(...a) { if (on) { gl.endQuery(X.TIME_ELAPSED_EXT); Q.push([on, a]); on = null; } },
    /** ms of the pictures finished since, and what end() was given */ read() { const l = []; while (Q.length && gl.getQueryParameter(Q[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, a] = Q.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; old.push(q); if (ms > 0 && !gl.getParameter(X.GPU_DISJOINT_EXT)) l.push([ms, ...a]); } return l; } };
}
const GOOD = new Set();
export function target(gl, colors, depth) { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0); gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
  const kind = [...colors, depth].map(c => c ? [c.fmt, c.type] : 0).join(); if (!GOOD.has(kind)) { /* asked once for each kind: the page has to wait for the graphics card until it answers */ const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw Error('framebuffer 0x' + s.toString(16)); GOOD.add(kind); } const o = colors[0] || depth; return { fb, w: o.w, h: o.h, colors, depth, free() { gl.deleteFramebuffer(fb); colors.forEach(c => gl.deleteTexture(c.tex)); if (depth) gl.deleteTexture(depth.tex); } }; }
/** The pictures that are as large as the screen, some fifteen, 100 to 250 MB. To make them all at once holds everything up for a tenth of a second. So those of the next size are made ahead, one a picture, and
 *  cleared, for only then does the graphics card find room for them; take() gives them out, and makes what was not foreseen */
export class Stock {
  constructor(gl) { this.gl = gl; this.has = new Map(); this.left = null; this.fb = null; }
  static key(w, h, fmt, o) { return [Math.max(1, w | 0), Math.max(1, h | 0), fmt, o?.filter || ''].join(); }
  take(w, h, fmt, o = {}) { return this.has.get(Stock.key(w, h, fmt, o))?.pop() || this.make(w, h, fmt, o); }
  make(w, h, fmt, o) { return texture(this.gl, { w: Math.max(1, w | 0), h: Math.max(1, h | 0), fmt, ...o }); }
  /** list: [w, h, fmt, options] of all of them. Makes one; true once all are there */
  ready(name, list) {
    if (this.name !== name) { this.drop(); this.name = name; this.left = list(); } const q = this.left.shift(); if (!q) return true; const gl = this.gl, [w, h, fmt, o] = q, t = this.make(w, h, fmt, o), k = Stock.key(w, h, fmt, o), deep = fmt.startsWith('depth'); (this.has.get(k) || this.has.set(k, []).get(k)).unshift(t);
    this.fb ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); const at = deep ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0; gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, t.tex, 0); gl.drawBuffers([deep ? gl.NONE : gl.COLOR_ATTACHMENT0]); if (deep) gl.clearBufferfv(gl.DEPTH, 0, [0]); else if (fmt.endsWith('ui')) gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]); else gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, null, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return false;
  }
  /** what nobody took */
  drop() { for (const L of this.has.values()) for (const t of L) this.gl.deleteTexture(t.tex); this.has.clear(); this.name = null; this.left = null; }
}
export const bindTarget = (gl, t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : w, t ? t.h : h); };
export const buffer = (gl, data, type = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, usage); return b; };
