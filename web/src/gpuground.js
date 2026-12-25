// Pieces of ground built by the graphics card (levels 5 to 13), switched on with ?gpu=1. The workers cut the maps and draw rivers, roads and
// towns on the grid (gpukit.js); here a batch of up to eight pieces goes through the shaders of shaders/gpuground.js side by side, and the
// finished layers are copied into the planet's texture arrays. The processor still needs heights (camera, plants, what hides what): they come
// back through a pixel buffer that is only opened once a fence says that the card is done, so nothing waits.
import { program } from './gl.js'; import { TAB, TABW, TABH, WIN, ROWS, FROWS, GB, NODES } from './gpukit.js'; import * as S from './shaders/gpuground.js';
const BATCH = 8, RINGS = 4, G1 = 129, N1 = 257, MESH = 65;
/** is it asked for, and can this card do it? */
export const wanted = (gl, search = globalThis.location?.search || '') => new URLSearchParams(search).get('gpu') === '1' && !!gl.getExtension('EXT_color_buffer_float') && gl.getParameter(gl.MAX_DRAW_BUFFERS) >= 6 && gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) >= 16;

export class GpuGround {
  constructor(gl, planet) {
    this.gl = gl; this.planet = planet; this.queue = []; this.rings = []; this.size = 1; this.stats = { made: 0, batches: 0, late: 0 }; this.P = null; this.empty = gl.createVertexArray();
  }
  /** textures and shaders, made when the first piece arrives */
  open(t) {
    const gl = this.gl, tex = (w, h, f, layers = 0) => { const target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, x = gl.createTexture(); gl.bindTexture(target, x); layers ? gl.texStorage3D(target, 1, f, w, h, layers) : gl.texStorage2D(target, 1, f, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(target, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(target, k, gl.CLAMP_TO_EDGE); return { tex: x, target, w, h }; };
    const fb = (...c) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); c.forEach((x, i) => x.layer === undefined ? gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x.tex, 0) : gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, x.tex, 0, x.layer)); gl.drawBuffers(c.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('ground: the card cannot draw into this'); return { f, w: c[0].w, h: c[0].h, c }; };
    const F = gl.RGBA32F, B = gl.RGBA8, many = (n, w, h, f) => [...Array(n)].map(() => tex(w * BATCH, h, f)), stack = (n, w) => { const t = tex(w * BATCH, w, F, n); return [...Array(n)].map((_, layer) => ({ ...t, layer })); }; /* layers of one texture: a shader may read from 16 textures only */ gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.tab = tex(TABW, TABH * BATCH, F); this.bytes = tex(WIN, ROWS, B, BATCH); this.floats = tex(WIN, FROWS * BATCH, gl.R32F); this.grid = tex(GB, GB, F, BATCH * 4);
    this.forms = tex(32, t.rows, F); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, t.rows, gl.RGBA, gl.FLOAT, t.forms); this.beds = tex(513, t.nbeds, F); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 513, t.nbeds, gl.RGBA, gl.FLOAT, t.beds); this.farm = tex(720, 360, gl.R8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 720, 360, gl.RED, gl.UNSIGNED_BYTE, t.farm);
    this.facts = fb(...stack(3, NODES)); this.nums = fb(...stack(6, NODES)); this.weights = fb(...stack(6, NODES)); this.waves = fb(...stack(2, NODES)); this.points = fb(...stack(4, GB)); this.level = fb(...many(1, GB, GB, F));
    for (let i = 0; i < RINGS; i++) { const buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, MESH * BATCH * (MESH + 1) * 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.rings.push({ mesh: fb(...many(1, MESH, MESH + 1, F)), skin: fb(...many(3, G1, G1, B)), color: fb(...many(1, N1, N1, B)), buf, sync: null, set: [], state: 0 }); }
    const p = f => program(gl, S.KIT_VS, f, t.defs); this.P = { facts: p(S.FACTS_FS), numbers: p(S.NUMBERS_FS), weights: p(S.WEIGHTS_FS), waves: p(S.WAVES_FS), points: p(S.POINTS_FS), roads: p(S.ROADS_FS), mesh: p(S.MESH_FS), skin: p(S.SKIN_FS), color: p(S.COLOR_FS) }; this.par = gl.getExtension('KHR_parallel_shader_compile');
  }
  /** shaders are compiled in the background where the browser can; until then pieces wait */
  ready() { if (this.linked) return true; if (this.par) for (const k in this.P) if (!this.gl.getProgramParameter(this.P[k].p, this.par.COMPLETION_STATUS_KHR)) return false; for (const k in this.P) this.P[k].done(); return this.linked = true; }
  /** a kit from a worker. Its worker counts as busy until the piece is done, so that no more is asked for than the card can take */
  add(w, n, m) { if (this.dead) { n.state = 0; return; } if (m.chunk.tables) this.tables ||= m.chunk.tables; w.load++; this.planet.jobs.set(m.id, n); this.queue.push({ w, n, id: m.id, k: m.chunk }); }
  done(e) { e.w.load--; this.planet.jobs.delete(e.id); }
  /** once a frame: fetch what the card has finished, give it the next batch */
  step() {
    const gl = this.gl, pl = this.planet; for (const r of this.rings) { if (r.state === 1 && gl.getSyncParameter(r.sync, gl.SYNC_STATUS) === gl.SIGNALED) this.fetch(r); if (r.state === 2 && !r.set.some(e => !e.used && pl.pending.some(p => p[1] === e.r))) r.state = 0; }
    if (!this.queue.length) return; const was = this.save(); try { if (!this.P) this.open(this.tables); const r = this.ready() && this.rings.find(r => r.state === 0); if (r) { const F = pl.frame - 2, late = e => (e.n.used >= F ? 0 : 1e6) + e.n.l; this.queue.sort((a, b) => late(a) - late(b)); this.build(r, this.queue.splice(0, this.size)); } } catch (e) { pl.errors++; pl.lastError = String(e.message || e); this.fail(); } finally { this.restore(was); }
  }
  /** something this card cannot do after all: the workers go on alone */
  fail() { this.dead = true; for (const e of this.queue.splice(0)) { this.done(e); e.n.state = 0; } this.P = null; for (const w of this.planet.workers) w.postMessage({ gpu: 0 }); }
  save() { const gl = this.gl; return [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST].map(k => { const on = gl.isEnabled(k); gl.disable(k); return on && k; }); }
  restore(on) { const gl = this.gl; for (const k of on) if (k) gl.enable(k); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); }
  /** all passes for a few pieces */
  build(r, set) {
    const gl = this.gl, n = set.length, P = this.P; this.send(set.map(e => e.k)); gl.bindVertexArray(this.empty);
    const U = { uTab: this.tab, uForms: this.forms, uBeds: this.beds, uFarm: this.farm, uFloats: this.floats, uBytes: this.bytes, uG: this.grid }, pass = (p, t, more) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); p.use({ ...U, ...more, uBox: [t.w / BATCH, t.h, t.w, t.h] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
    const uA = this.facts.c[0], uN = this.nums.c[0], uP = this.points.c[0], uH = this.level.c[0]; if (set.some(e => e.k.ns)) { pass(P.facts, this.facts); pass(P.numbers, this.nums, { uA }); pass(P.weights, this.weights, { uA }); pass(P.waves, this.waves, { uA, uN }); }
    pass(P.points, this.points, { uA, uN, uW: this.weights.c[0], uS: this.waves.c[0] }); pass(P.roads, this.level, { uP }); pass(P.mesh, r.mesh, { uH });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.buf); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, MESH * n, MESH + 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    pass(P.skin, r.skin, { uH, uP }); pass(P.color, r.color, { uC: r.skin.c[2] }); r.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); r.set = set; r.state = 1; r.at = performance.now(); this.stats.batches++;
  }
  send(kits) {
    const gl = this.gl; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); const flat = (t, y, w, d, f, ty, c) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, d.length / w / c, f, ty, d); }, deep = (t, z, w, d, ty) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, z, w, d.length / w / 4, 1, gl.RGBA, ty, d); };
    kits.forEach((k, i) => { flat(this.tab, i * TABH, TABW, k.tab, gl.RGBA, gl.FLOAT, 4); flat(this.floats, i * FROWS, WIN, k.floats, gl.RED, gl.FLOAT, 1); deep(this.bytes, i, WIN, k.bytes, gl.UNSIGNED_BYTE); [k.g0, k.g1, k.g2, k.town].forEach((g, j) => g && deep(this.grid, i * 4 + j, GB, g, gl.FLOAT)); });
  }
  /** heights are back: the pieces can be shown */
  fetch(r) {
    const gl = this.gl, n = r.set.length, w = MESH * n, d = new Float32Array(w * (MESH + 1) * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteSync(r.sync); r.sync = null; r.state = 2;
    const ms = performance.now() - r.at; if (ms < 24) this.size = Math.min(BATCH, this.size + 1); else if (ms > 60) { this.size = Math.max(1, this.size >> 1); this.stats.late++; } // as many at once as the card finishes in a frame or two
    r.set.forEach((e, i) => { this.done(e); const pos = new Float32Array(MESH * MESH * 4); let rad = 0; for (let j = 0; j < MESH; j++) pos.set(d.subarray((j * w + i * MESH) * 4, (j * w + i * MESH + MESH) * 4), j * MESH * 4); for (let o = 0; o < pos.length; o += 4) rad = Math.max(rad, pos[o] ** 2 + pos[o + 1] ** 2 + pos[o + 2] ** 2); let minH = 1e9, maxH = -1e9, minD = 1e9; for (let b = 0, o = (MESH * w + i * MESH) * 4; b < 64; b++, o += 4) { minH = Math.min(minH, d[o]); maxH = Math.max(maxH, d[o + 1]); minD = Math.min(minD, d[o + 2]); }
      e.r = { gpu: e, ring: r, slot: i, pos, center: e.k.center, radius: Math.sqrt(rad), minH, maxH, minD, kit: e.k.kit, bare: null, ms: e.k.ms, texel: 0 }; e.k = null; e.used = false; this.stats.made++; this.planet.pending.push([e.n, e.r]); });
  }
  /** copy a finished piece into layer L of the planet's textures */
  put(p, L) {
    const gl = this.gl, { ring: r, slot: i } = p, copy = (t, f, k, w) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.f); gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t.tex); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, i * w, 0, w, w); };
    copy(this.planet.pos, r.mesh, 0, MESH); copy(this.planet.t[0], r.skin, 0, G1); copy(this.planet.t[1], r.color, 0, N1); copy(this.planet.t[2], r.skin, 1, G1); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); p.gpu.used = true;
  }
}
