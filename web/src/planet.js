// Quadtree of terrain chunks: decides what to load, keeps it in a fixed GPU pool, draws all of it in one instanced call.
import { faceDir, dirFace, place, sub, len, dot, norm, clamp, A, toGeo, hash } from './math.js';
import { texture, buffer } from './gl.js';
import { SCATTER } from './terrain.js';
import { anchor } from './farm.js';
export const mod = (v, m) => v - m * Math.floor(v / m);
/** 33x33 copy of a chunk's 257x257 colours, so that grass can match the ground it stands on */
const thumb = t => { const o = new Uint8Array(33 * 33 * 3); for (let j = 0, k = 0; j < 33; j++) for (let i = 0; i < 33; i++) { const p = (j * 8 * 257 + i * 8) * 4; o[k++] = t[p]; o[k++] = t[p + 1]; o[k++] = t[p + 2]; } return o; };
class Node { constructor(f, l, x, y, up) { this.f = f; this.l = l; this.x = x; this.y = y; this.up = up; const S = 2 / (1 << l), d = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S); this.c = place(d); this.dir = d; this.hgt = null; this.size = A * Math.PI / 2 / (1 << l); this.r = this.size * .78 + (l < 5 ? 0 : 0); this.state = 0; this.used = 0; this.kids = null; this.born = 0; } }
export class Planet {
  constructor(gl, o) {
    this.gl = gl; this.maxLevel = o.maxLevel; const L = this.layers = Math.min(o.pool, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)); this.free = [...Array(L).keys()].reverse();
    this.pos = texture(gl, { w: 65, h: 65, layers: L, fmt: 'rgba32f', filter: 'nearest' }); this.t = [129, 257, 129].map(w => texture(gl, { w, h: w, layers: L }));
    this.roots = [0, 1, 2, 3, 4, 5].map(f => new Node(f, 0, 0, 0, null)); this.ready = new Set(); this.jobs = new Map(); this.pending = []; this.frame = 0; this.stats = { chunks: 0, made: 0, ms: 0, waiting: 0 }; this.nid = 1; this.queries = new Map(); this.scatter = new Map(); this.onScatter = null; this.onDrop = null;
    this.mesh(o.stride); this.workers = []; this.inst = new Float32Array(L * 18); this.ib = gl.createBuffer(); this.vao(); this.errors = 0;
  }
  mesh(s) { // 65x65 grid (or every s-th vertex) with a skirt
    const n = 64 / s, v = [], ix = [], id = (i, j) => j * (n + 1) + i; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i * s, j * s, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = id(i, j), b = a + 1, c = a + n + 1, d = c + 1; (i + j) & 1 ? ix.push(a, b, c, b, d, c) : ix.push(a, b, d, a, d, c); }
    const edge = (f) => { let p = -1; for (let i = 0; i <= n; i++) { const [a, b] = f(i), k = v.length / 3; v.push(a * s, b * s, 1); const t = id(a, b); if (i) ix.push(p[0], t, p[1], t, k, p[1]); p = [t, k]; } }; edge(i => [n - i, 0]); edge(i => [i, n]); edge(i => [0, i]); edge(i => [n, n - i]);
    const gl = this.gl; this.vb = buffer(gl, new Float32Array(v)); this.eb = buffer(gl, new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER); this.count = ix.length;
  }
  vao() { const gl = this.gl; this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.eb); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW); let o = 0; [4, 4, 3, 3, 4].forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, 72, o); gl.vertexAttribDivisor(i + 1, 1); o += n * 4; }); gl.bindVertexArray(null); }
  start(n, init) { return Promise.all([...Array(n)].map(() => new Promise((ok, no) => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.load = 0; w.onerror = e => no(Error('worker: ' + (e.message || 'failed to start'))); w.onmessage = e => { if (e.data.ready) { this.workers.push(w); ok(); } else this.receive(w, e.data); }; w.postMessage(init); }))); }
  receive(w, m) { if ('info' in m) { w.info?.(m.info); return; } if (m.again) { const [f, l, x, y] = m.again; let n = this.roots[f]; for (let k = l - 1; k >= 0 && n; k--) n = n.kids?.[(x >> k & 1) + (y >> k & 1) * 2]; if (n && n.state > 0) n.again = performance.now() + (m.failed ? 4000 : 0); if (n?.state === 2) n.stale = n.again; return; } const j = this.jobs.get(m.id); this.jobs.delete(m.id); w.load--; if (!j) return; if (j.ok) { m.error ? j.no(Error(m.error)) : j.ok(m.point); return; } if (m.error) { this.errors++; this.lastError = m.error; j.state = j.redo ? 2 : 0; j.redo = 0; j.retry = performance.now() + 3000; return; } this.stats.ms += (m.chunk.ms - this.stats.ms) * .1; this.stats.made++; if (j.redo) { j.redo = 0; if (j.state !== 2) return; j.state = 3; } j.texel = m.chunk.texel; this.pending.push([j, m.chunk]); }
  query(lat, lon, cell = 1.2, road = false) { return new Promise((ok, no) => { const w = this.workers[0], id = this.nid++; this.jobs.set(id, { ok, no }); w.load++; w.postMessage({ id, query: { lat, lon, cell, road } }); }); }
  upload(n, r) { // into a free pool layer, evicting the least recently used chunk
    const gl = this.gl; if (n.state !== 3 && !this.free.length) { let o = null; for (const k of this.ready) if (k.l > 0 && (!o || k.used < o.used)) o = k; if (!o || o.used >= this.frame - 2) { n.state = 0; n.retry = performance.now() + 500; this.bias = Math.min(3, this.bias * 1.04); return; } this.drop(o); }
    if (n.state === 3) { this.onDrop?.(n); } const L = n.layer = n.state === 3 ? n.layer : this.free.pop(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pos.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, 65, 65, 1, gl.RGBA, gl.FLOAT, r.pos); [r.t0, r.t1, r.t2].forEach((d, i) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.t[i].tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, this.t[i].w, this.t[i].w, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); });
    n.fresh = n.state !== 3; n.state = 2; n.live = r.live; n.src = r.src || []; n.stale = r.partial ? n.again || performance.now() + 15000 : 0; n.again = 0; n.build = r.build || null; n.c = r.center; n.r = r.radius; n.wet = r.minD < 0; n.pos = r.pos; n.t2 = r.t2; n.bare = r.bare; n.gc = n.l >= 14 ? thumb(r.t1) : null; n.maxH = r.maxH; n.minH = r.minH; n.hgt = [(r.minH + r.maxH) / 2, (r.maxH - r.minH) / 2]; this.lift(n); if (n.fresh) n.born = performance.now(); n.org = r.center.map(v => mod(v, 1024)); n.orb = r.center.map(v => mod(v, 262144)); n.used = this.frame; n.gen = this.stats.made; this.ready.add(n); if (r.scatter || r.build || r.street) { n.scatter = r.scatter; n.fit = r.props; n.street = r.street; n.kit = r.kit; this.onScatter?.(n); }
  }
  drop(n) { this.ready.delete(n); this.free.push(n.layer); if (n.scatter || n.road) { this.onDrop?.(n); n.scatter = null; } n.state = 0; n.pos = n.t2 = n.bare = n.gc = null; }
  kids(n) { return n.kids || (n.kids = [0, 1, 2, 3].map(i => new Node(n.f, n.l + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1), n)), this.lift(n), n.kids); }
  /** until a chunk is loaded, expect it at its parent's height: at sea level it would be culled from under a camera on a high plateau */
  lift(n) { if (n.maxH === undefined || !n.kids) return; const S = 2 / (1 << (n.l + 1)), h = (n.minH + n.maxH) / 2; for (const k of n.kids) if (k.state < 2) k.c = place(faceDir(k.f, -1 + (k.x + .5) * S, -1 + (k.y + .5) * S), h); }
  /** cam: {pos, planes, focal (px), height}, returns draw list */
  update(cam, q) {
    this.frame++; let t = performance.now(), k = 0; while (this.pending.length && k++ < q.uploads && performance.now() - t < 6) this.upload(...this.pending.shift());
    const list = [], want = [], C = cam.pos, H0 = Math.max(cam.alt, 2), hz = Math.sqrt(H0 * (H0 + 2 * A)) + 340000, detail = q.detail * (this.bias ||= 1), F = this.frame;
    const vis = (n, d) => { if (d - n.r > hz) return 0; for (const p of cam.planes) if (dot(p, sub(n.c, C)) < -n.r * 1.05 - 50) return d - n.r < q.shadow ? 1 : 0; return 2; };
    const visit = (n, draw, deep) => {
      if (n.state < 2 && n.up && n.up.hgt !== n.hgt) { n.hgt = n.up.hgt; n.c = place(n.dir, n.hgt[0]); n.r = n.size * .78 + n.hgt[1]; } // not loaded yet: assume the parent's height
      const d = len(sub(n.c, C)), v = vis(n, d); n.used = F; if (!v && n.l > 0) return; const e = Math.max(d - n.r * .6, cam.height * .25, 1), px = n.size * cam.focal / e;
      const split = n.l < this.maxLevel && (px > detail * (v === 1 ? 2.6 : 1) || n.l < 1 || (n.l < SCATTER && e < q.trees * (v === 1 ? .3 : 1)));
      if (n.state === 0 && !(n.retry > t)) want.push([n, n.l * 1e4 + e / n.size]); else if (n.state === 2 && n.stale && n.stale < t && !n.redo) want.push([n, 5e5 + e / n.size]);
      if (split && (n.state > 1 || deep < 3)) { const K = this.kids(n), all = K.every(c => c.state > 1 || (!vis(c, len(sub(c.c, C))))); const go = draw && all; if (n.state > 1 && draw && !all) list.push([n, d, v]); for (const c of K) visit(c, go, n.state > 1 ? 0 : deep + 1); }
      else if (draw && n.state > 1) list.push([n, d, v]);
    };
    for (const r of this.roots) visit(r, true, 0);
    want.sort((a, b) => a[1] - b[1]); let full = 0; for (const [n] of want) { const home = this.workers[hash(n.f, n.l, n.x >> 2, n.y >> 2) % this.workers.length]; let w = home.load < 7 ? home : null; if (this.pending.length > 60) break; if (!w) { if (++full > 12) break; continue; } if (!this.free.length && n.l > 3 && !this.stale()) { this.bias = Math.min(3, this.bias * 1.01); break; } if (n.state === 2) { n.redo = 1; n.stale = 0; } else n.state = 1; const id = this.nid++; this.jobs.set(id, n); w.load++; w.postMessage({ id, f: n.f, l: n.l, x: n.x, y: n.y }); }
    if (this.free.length > 40 && this.bias > 1) this.bias = Math.max(1, this.bias * .995); if (F % 240 === 0) this.prune(this.roots); this.stats.waiting = want.length + this.jobs.size; this.stats.chunks = list.length; list.sort((a, b) => a[1] - b[1]); this.list = list; return list;
  }
  stale() { for (const k of this.ready) if (k.l > 0 && k.used < this.frame - 2) return true; return false; }
  prune(ns) { for (const n of ns) if (n.kids) { this.prune(n.kids); if (n.kids.every(k => k.state === 0 && !k.kids && k.used < this.frame - 200)) n.kids = null; } }
  draw(C, pick) { const gl = this.gl, I = this.inst; let k = 0; const now = performance.now(); for (const [n, d, v] of this.list) { if (!pick(n, d, v)) continue; const o = k++ * 18, c = sub(n.c, C), ax = n.f < 4 ? n.f & 1 : 2; I[o] = c[0]; I[o + 1] = c[1]; I[o + 2] = c[2]; I[o + 3] = n.layer; I[o + 4] = n.size / 128; I[o + 5] = clamp((now - n.born) / 350, 0, 1); I[o + 6] = ax; I[o + 7] = n.live ? 10 + Math.log2(n.texel || 10) : // 10 + log2(photo texel, m)
        n.l >= 4 ? 1 : 0; for (let i = 0; i < 3; i++) { I[o + 8 + i] = n.org[i]; I[o + 11 + i] = n.orb[i]; } for (let i = 0; i < 4; i++) I[o + 14 + i] = (n.anc ||= anchor(n.c))[i]; }
    if (!k) return 0; gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I, 0, k * 18); gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, k); gl.bindVertexArray(null); return k; }
  /** deepest loaded chunk under a direction */
  leaf(n) { const [f, u, v] = dirFace(n); let k = this.roots[f], best = k.state > 1 ? k : null; while (k.kids) { const s = 1 << (k.l + 1), x = clamp((u + 1) / 2 * s | 0, 0, s - 1), y = clamp((v + 1) / 2 * s | 0, 0, s - 1); k = k.kids[(y & 1) * 2 + (x & 1)]; if (k.state > 1) best = k; } return best && [best, u, v]; }
  /** surface point on the loaded mesh: absolute position and height above local water */
  surface(n) { const q = this.leaf(n); if (!q) return null; const [k, u, v] = q, s = 1 << k.l, gx = clamp(((u + 1) / 2 * s - k.x) * 64, 0, 63.999), gy = clamp(((v + 1) / 2 * s - k.y) * 64, 0, 63.999), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, o = (b * 65 + a) * 4, P = k.pos, e = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) e[i] = (P[o + i] * (1 - fx) + P[o + 4 + i] * fx) * (1 - fy) + (P[o + 260 + i] * (1 - fx) + P[o + 264 + i] * fx) * fy; return { p: [k.c[0] + e[0], k.c[1] + e[1], k.c[2] + e[2]], water: e[3], node: k, gx, gy }; }
  height(lat, lon, n) { const s = this.surface(n); return s ? { ground: toGeo(s.p).h, above: s.water } : null; }
}
