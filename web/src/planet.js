// Quadtree of terrain chunks: decides what to load, keeps it in a fixed GPU pool, draws all of it in one instanced call.
import { faceDir, dirFace, place, sub, len, dot, norm, clamp, A, toGeo, hash } from './math.js';
import { texture, buffer } from './gl.js';
import { SCATTER } from './terrain.js';
import { anchor } from './farm.js';
import { facts } from './ground.js';
export const mod = (v, m) => v - m * Math.floor(v / m);
/** 33x33 copy of a chunk's 257x257 colours, so that grass can match the ground it stands on */
const thumb = t => { const o = new Uint8Array(33 * 33 * 3); for (let j = 0, k = 0; j < 33; j++) for (let i = 0; i < 33; i++) { const p = (j * 8 * 257 + i * 8) * 4; o[k++] = t[p]; o[k++] = t[p + 1]; o[k++] = t[p + 2]; } return o; };
class Node { constructor(f, l, x, y, up) { this.f = f; this.l = l; this.x = x; this.y = y; this.up = up; const S = 2 / (1 << l), d = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S); this.c = place(d); this.dir = d; this.hgt = null; this.size = A * Math.PI / 2 / (1 << l); this.r = this.size * .78 + (l < 5 ? 0 : 0); this.state = 0; this.used = 0; this.soon = 0; this.seen = 0; this.kids = null; this.born = 0; } }
const MOST = 4096, DEEP = 2; // parts drawn at once; chunks a worker is given ahead of time: few, so that the camera's newest wish waits for little
export class Planet {
  constructor(gl, o) {
    this.gl = gl; this.maxLevel = o.maxLevel; const L = this.layers = Math.min(o.pool, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)); this.free = [...Array(L).keys()].reverse();
    this.pos = texture(gl, { w: 65, h: 65, layers: L, fmt: 'rgba32f', filter: 'nearest' }); this.t = [129, 257, 129].map(w => texture(gl, { w, h: w, layers: L }));
    this.roots = [0, 1, 2, 3, 4, 5].map(f => new Node(f, 0, 0, 0, null)); this.ready = new Set(); this.jobs = new Map(); this.pending = []; this.frame = 0; this.stats = { chunks: 0, made: 0, fresh: 0, ms: 0, waiting: 0 }; this.nid = 1; this.queries = new Map(); this.where = new Map(); this.scatter = new Map(); this.onScatter = null; this.onDrop = null;
    this.hands = 2; this.queue = []; this.later = []; this.room = true; this.spare = 0; this.mesh(o.stride); this.workers = []; this.inst = new Float32Array(MOST * 21); this.ib = gl.createBuffer(); this.vao(); this.errors = 0;
  }
  mesh(s) { // 65x65 grid (or every s-th vertex) with a skirt
    const n = 64 / s, v = [], ix = [], id = (i, j) => j * (n + 1) + i; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i * s, j * s, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = id(i, j), b = a + 1, c = a + n + 1, d = c + 1; (i + j) & 1 ? ix.push(a, b, c, b, d, c) : ix.push(a, b, d, a, d, c); }
    const edge = (f) => { let p = -1; for (let i = 0; i <= n; i++) { const [a, b] = f(i), k = v.length / 3; v.push(a * s, b * s, 1); const t = id(a, b); if (i) ix.push(p[0], t, p[1], t, k, p[1]); p = [t, k]; } }; edge(i => [n - i, 0]); edge(i => [i, n]); edge(i => [0, i]); edge(i => [n, n - i]);
    const gl = this.gl; this.vb = buffer(gl, new Float32Array(v)); this.eb = buffer(gl, new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER); this.count = ix.length;
  }
  vao() { const gl = this.gl; this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.eb); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW); let o = 0; [4, 4, 3, 3, 4, 3].forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, 84, o); gl.vertexAttribDivisor(i + 1, 1); o += n * 4; }); gl.bindVertexArray(null); }
  /** Two workers make the first picture, or all of them would unpack the maps at the same time as everything else a start has to do. Then the others join, one after another */
  join() { if (this.hands >= this.workers.length) return; this.workers[this.hands++].postMessage({ make: 1 }); setTimeout(() => this.join(), 250); }
  /** init: a promise, so that the workers can start before what they are told is there */
  start(n, init, places) { globalThis.addEventListener?.('pagehide', () => { for (const w of this.workers) w.postMessage({ bye: 1 }); const t = performance.now(); while (performance.now() - t < 60); /* time to finish a write that has begun, see worker.js */ }); return Promise.all([...Array(n)].map((_, i) => new Promise((ok, no) => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.load = 0; w.onerror = e => no(Error('worker: ' + (e.message || 'failed to start'))); w.onmessage = e => { if (e.data.ready) { this.workers.push(w); ok(); } else if (e.data.keys) for (const [k, m] of e.data.keys) this.where.set(k, [w, m]); else this.receive(w, e.data); }; const c = places && new MessageChannel(); if (c) places.postMessage({ port: c.port1 }, [c.port1]); init.then(q => w.postMessage({ ...q, i, n, towns: c && c.port2 }, c ? [c.port2] : [])); }))); }
  receive(w, m) { const j = this.jobs.get(m.id); this.jobs.delete(m.id); w.load--; if (!j) return; if (j.ok) { m.error ? j.no(Error(m.error)) : j.ok(m.point); return; } if (m.error) { this.errors++; this.lastError = m.error; j.state = 0; j.retry = performance.now() + 3000; return; } this.stats.ms += (m.chunk.ms - this.stats.ms) * .1; this.stats.made++; if (m.chunk.old) this.stats.kept = (this.stats.kept || 0) + 1; this.pending.push([j, m.chunk]); this.feed(); }
  /** hands the most wanted chunks to workers that have room; also between two pictures, whenever one is done */
  feed() { const Q = this.queue; let k = 0; for (let i = 0; i < Q.length; i++) { const n = Q[i][0]; if (n.state) continue; if (this.pending.length > 120 || n.l > 3 && !this.room) return; const w = this.home(n); if (!w) { if (this.workers.every((w, i) => i >= this.hands || w.load >= DEEP)) { this.queue = Q.slice(i); return; } Q[k++] = Q[i]; continue; } this.send(n, w); } Q.length = k; if (k || this.pending.length > 60) return;
    const L = this.later; while (L.length && this.spare > 0) { const n = L[0][0]; if (!n.state) { const w = this.home(n); if (!w) return; this.spare--; this.send(n, w); } L.shift(); } } // nothing is missing now: what may be needed soon
  send(n, w) { n.state = 1; const id = this.nid++; this.jobs.set(id, n); w.load++; w.postMessage({ id, f: n.f, l: n.l, x: n.x, y: n.y }); }
  query(lat, lon, cell = 1.2, road = false) { return new Promise((ok, no) => { const w = this.workers[0], id = this.nid++; this.jobs.set(id, { ok, no }); w.load++; w.postMessage({ id, query: { lat, lon, cell, road } }); }); }
  upload(n, r) { // into a free pool layer, evicting the least recently used chunk
    const gl = this.gl; if (!this.free.length) { let o = null; const F = this.frame - 2, S = this.frame - 7, rank = k => k.used + (k.soon >= S ? 1e9 : 0); for (const k of this.ready) if (k.l > 0 && k.used < F && (!o || rank(k) < rank(o))) o = k; if (!o || (o.soon >= S && n.used < F)) { n.state = 0; n.retry = performance.now() + 500; if (n.used >= F) this.bias = Math.min(3, this.bias * 1.04); return; } this.drop(o); }
    const L = n.layer = this.free.pop(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pos.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, 65, 65, 1, gl.RGBA, gl.FLOAT, r.pos); [r.t0, r.t1, r.t2].forEach((d, i) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.t[i].tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, this.t[i].w, this.t[i].w, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); });
    n.state = 2; n.build = r.build || null; this.learn(n, facts(r)); n.wet = r.minD < 0; n.pos = r.pos; n.t2 = r.t2; n.bare = r.bare; n.gc = n.l >= 14 ? thumb(r.t1) : null; n.born = performance.now(); n.org = r.center.map(v => mod(v, 1024)); n.orb = r.center.map(v => mod(v, 262144)); if (n.used >= this.frame - 2) { n.used = this.frame; this.stats.fresh++; } n.gen = this.stats.made; this.ready.add(n); if (r.scatter || r.build || r.street) { n.scatter = r.scatter; n.fit = r.props; n.street = r.street; n.kit = r.kit; this.onScatter?.(n); }
  }
  /** where a chunk truly lies. This outlives it: guessing again would ask again for a chunk that proved to be hidden */
  learn(n, [c, r, lo, hi, wet]) { n.known = true; n.c = c; n.r = r; n.minH = lo; n.maxH = hi; n.hgt = [(lo + hi) / 2, (hi - lo) / 2]; n.lo = lo; n.hi = wet < 0 ? Math.max(hi, lo - wet) : hi; n.box = null; }
  drop(n) { this.ready.delete(n); this.free.push(n.layer); if (n.scatter || n.road) { this.onDrop?.(n); n.scatter = null; } n.state = 0; n.pos = n.t2 = n.bare = n.gc = null; }
  kids(n) { return n.kids || (n.kids = [0, 1, 2, 3].map(i => new Node(n.f, n.l + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1), n)), n.kids); }
  /** cam: {pos, planes, focal (px), height}, returns draw list */
  update(cam, q, ahead) { // ahead: cameras that will be needed soon; their chunks load after this one's and only into room that is free
    this.frame++; let t = performance.now(); const now = [], wait = []; for (const p of this.pending) (p[0].used >= this.frame - 2 ? now : wait).push(p); const most = clamp(3 + now.length * .5, 6, 18); /* ms: the more is waiting, the less a smooth picture matters */
    let k = 0; while (k < now.length && performance.now() - t < most) this.upload(...now[k++]); if (k === now.length && wait.length) this.upload(...wait.shift()); while (wait.length > 50) wait.shift()[0].state = 0; this.pending = now.slice(k).concat(wait); // what is on screen first, then one a frame of what may be next
    const list = [], want = [], later = [], F = this.frame; let coming = 0, rank = 0; const scan = (cam, want, show) => { const C = cam.pos, base = cam.alt < cam.height ? -450 : 0, reach = h => Math.sqrt(h * (h + 2 * A)), hz = reach(Math.max(cam.alt - base, 2)), detail = q.detail * (this.bias ||= 1), shadow = q.shadow(cam), at = cam.planes.map(p => dot(p, C)); // each view has its own reach
    // 2: may be seen, 1: may throw a shadow into the picture, 0: neither. Beyond the horizon only what is high enough shows; sideways the chunk's own corners count, not a sphere around it
    const vis = (n, d) => {
      const big = n.l < 5, m = big ? 9000 : Math.min(n.size / (n.known ? 400 : 200), 700), hi = Math.max(big ? 0 : n.hi, 0) + m + (n.l > 11 ? 150 : 0); if (d - n.r > (hz + reach(hi - base)) * 1.04 + 2000) return 0; const P = cam.planes, R = n.r * 1.05 + 50 + (big ? 11000 : Math.max(0, hi - n.hgt[0] - n.hgt[1])); let edge = false;
      for (let i = 0; i < P.length; i++) { const s = dot(P[i], n.c) - at[i]; if (s < -R) return d - n.r < shadow ? 1 : 0; if (s < R) edge = true; } if (!edge || big) return 2;
      if (!n.box) { const S = 2 / (1 << n.l), up = hi + n.size * n.size / A / 4, lo = n.lo - m; n.box = []; for (let i = 0; i < 4; i++) { const e = faceDir(n.f, -1 + (n.x + (i & 1)) * S, -1 + (n.y + (i >> 1)) * S); n.box.push(place(e, lo), place(e, up)); } }
      for (let i = 0; i < P.length; i++) { let k = 0; while (k < 8 && dot(P[i], n.box[k]) < at[i]) k++; if (k === 8) return d - n.r < shadow ? 1 : 0; } return 2; };
    // What is not there yet is shown as a part of the nearest loaded piece above it, so every piece appears the moment it is ready. To have something
    // to stand in, every fourth level is built as well (14 is one of them: trees and houses hang on it)
    const look = n => { if (n.state < 2 && !n.known) this.guess(n); const d = len(sub(n.c, C)); return [d, vis(n, d)]; }, put = (n, d, v) => { if (show) { list.push([n, d, v]); n.used = F; } };
    const part = (n, a, d, v) => { if (!show || !a) return; if (a === n) return put(n, d, v); const k = 1 / (1 << (n.l - a.l)); list.push([a, d, v, [(n.x * k - a.x) * 64, (n.y * k - a.y) * 64, k]]); a.used = F; };
    const finer = n => { if (!n.kids) return false; const m = list.length; for (const c of n.kids) { const [d, v] = look(c); if (!v) continue; if (c.state > 1) put(c, d, v); else if (!finer(c)) { list.length = m; return false; } } return true; };
    const visit = (n, deep, up) => { // up: the nearest loaded piece above. Returns true when all of n that can be seen is shown by it
      const [d, v] = look(n), e = Math.max(d - n.r * .6, cam.height * .25, 1), px = n.size * cam.focal / e, split = n.l < this.maxLevel && (px > detail * (v === 1 ? 2.6 : 1) || n.l < 1 || (n.l < SCATTER && e < q.trees * (v === 1 ? .3 : 1))), need = !split || n.l < 2 || n.l % 4 === 2, there = n.state > 1, a = there ? n : up;
      if (need && (v || n.l < 5 || d < n.size * 1.5)) { if (show) n.used = F; else n.soon = F; } if (!v && n.l > 0) return true; /* out of sight and not underfoot: may make room */
      if (need) { if (!show && n.state === 1) coming++; if (n.state === 0 && !(n.retry > t)) want.push([n, (Math.round(Math.log2(e / (up ? up.size : 4e7)) * 2) + (v === 1 ? 8 : 0)) * 1e4 + n.l * 100 + Math.min(99, e / n.size) + rank]); } // the blurriest ground on the screen first
      if (!split) { if (there) return put(n, d, v), false; if (finer(n)) return false; part(n, up, d, v); return true; }
      if (there || n.known || deep < 4) {
        const m = list.length, K = this.kids(n); let same = true; for (const c of K) if (!visit(c, there || n.known ? 0 : deep + 1, a)) same = false;
        if (a && a.l > SCATTER && list.length > m && K.some(c => c.state < 2 && look(c)[1])) same = true; // streets belong to whole pieces
        if (!same) return false; list.length = m;
      }
      part(n, a, d, v); return !there;
    };
    for (const r of this.roots) visit(r, 0, null); }; scan(cam, want, true); const peek = ahead && F % 4 === 0; if (peek) this.stats.due = want.length < 6 ? ahead.map((c, i) => { const k = later.length; coming = 0; rank = i ? 2e6 : 0; /* the view that comes first goes first */ scan(c, later, false); return later.length - k + coming; }) : null; // chunks each of those views still lacks; null: not looked
    want.sort((a, b) => a[1] - b[1]); this.queue = want.slice(); this.room = this.free.length > 0 || this.stale(); if (want.length && !this.room) this.bias = Math.min(3, this.bias * 1.01);
    if (peek) { let room = this.free.length - this.jobs.size - this.pending.length - 12; for (const n of this.ready) if (n.l > 0 && n.used < F - 2 && n.soon < F - 7) room++; this.stats.ahead = want.length < 6 ? later.length : 1; this.stats.full = room <= 0; this.spare = room; later.sort((a, b) => a[1] - b[1]); this.later = later; } this.feed();
    if (this.free.length > 40 && this.bias > 1) this.bias = Math.max(1, this.bias * .995); if (F % 240 === 0) this.prune(this.roots); this.stats.waiting = want.length + this.jobs.size; this.stats.missing = want.length; this.stats.chunks = list.length; list.sort((a, b) => a[1] - b[1]); this.list = list; return list;
  }
  /** not loaded yet: what the disk's list says of it, else that part of the nearest loaded piece above it, with room for peaks and pits its grid has missed */
  guess(n) {
    if (n.asked !== this.where.size) { n.asked = this.where.size; const q = this.where.get(`${n.f}/${n.l}/${n.x}/${n.y}`); if (q) return this.learn(n, q[1]); }
let a = n.up, k = 1; while (a && a.state < 2) { a = a.up; k++; } if (!a) { if (!n.hgt) { n.hgt = [0, 9000]; n.lo = -11000; n.hi = 9000; n.r = n.size * .78 + 9000; } return; } if (n.from === a) return; n.from = a;
    const w = 64 / (1 << k), s = Math.max(1, w >> 2), x = (n.x - (a.x << k)) * w, y = (n.y - (a.y << k)) * w, p = a.pos, L = []; let lo = 1e9, hi = -1e9, top = -1e9; for (let j = 0; j <= w; j += s) for (let i = 0; i <= w; i += s) { const o = (Math.min(64, Math.floor(y + j)) * 65 + Math.min(64, Math.floor(x + i))) * 4, q = [a.c[0] + p[o], a.c[1] + p[o + 1], a.c[2] + p[o + 2]], h = toGeo(q).h; L.push(q); lo = Math.min(lo, h); hi = Math.max(hi, h); top = Math.max(top, h, h - p[o + 3]); }
    const m = Math.min(a.size / 150, 600); n.hgt = [(lo + hi) / 2, (hi - lo) / 2]; n.c = place(n.dir, n.hgt[0]); n.r = n.size * .1 + Math.max(...L.map(q => len(sub(q, n.c)))); n.lo = lo - m; n.hi = top + m; n.box = null;
  }
  /** who makes a chunk: the worker that has it on the device; otherwise its neighbours' worker, which has the map tile open, unless another has less to do. null when all are busy */
  home(n) {
    const W = this.workers.slice(0, this.hands), k = this.where.get(`${n.f}/${n.l}/${n.x}/${n.y}`); if (k) return k[0].load < 12 ? k[0] : null; const h = W[hash(n.f, n.l, n.x >> 2, n.y >> 2) % W.length]; let b = h; for (const w of W) if (w.load < b.load) b = w; return b.load < DEEP ? b : null;
  }
  stale() { for (const k of this.ready) if (k.l > 0 && k.used < this.frame - 2) return true; return false; }
  prune(ns) { for (const n of ns) if (n.kids) { this.prune(n.kids); if (n.kids.every(k => k.state === 0 && !k.kids && Math.max(k.used, k.soon) < this.frame - 200)) n.kids = null; } }
  draw(C, pick) { const gl = this.gl, I = this.inst; let k = 0; const now = performance.now(); for (const [n, d, v, w] of this.list) { if (k === MOST) break; if (n.seen < this.frame - 1) { let a = n.up; while (a && a.state < 2) a = a.up; if (a?.seen >= this.frame - 2) n.born = now; } n.seen = this.frame; if (!pick(n, d, v)) continue; const o = k++ * 21, c = sub(n.c, C), ax = n.f < 4 ? n.f & 1 : 2; I[o] = c[0]; I[o + 1] = c[1]; I[o + 2] = c[2]; I[o + 3] = n.layer; I[o + 4] = n.size / 128; I[o + 5] = clamp((now - n.born) / 350, 0, 1); I[o + 6] = ax; I[o + 7] = n.l >= 4 ? 1 : 0; for (let i = 0; i < 3; i++) { I[o + 8 + i] = n.org[i]; I[o + 11 + i] = n.orb[i]; } for (let i = 0; i < 4; i++) I[o + 14 + i] = (n.anc ||= anchor(n.c))[i]; I[o + 18] = w ? w[0] : 0; I[o + 19] = w ? w[1] : 0; I[o + 20] = w ? w[2] : 1; }
    if (!k) return 0; gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I, 0, k * 21); gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, k); gl.bindVertexArray(null); return k; }
  /** deepest loaded chunk under a direction */
  leaf(n) { const [f, u, v] = dirFace(n); let k = this.roots[f], best = k.state > 1 ? k : null; while (k.kids) { const s = 1 << (k.l + 1), x = clamp((u + 1) / 2 * s | 0, 0, s - 1), y = clamp((v + 1) / 2 * s | 0, 0, s - 1); k = k.kids[(y & 1) * 2 + (x & 1)]; if (k.state > 1) best = k; } return best && [best, u, v]; }
  /** surface point on the loaded mesh: absolute position and height above local water */
  surface(n) { const q = this.leaf(n); if (!q) return null; const [k, u, v] = q, s = 1 << k.l, gx = clamp(((u + 1) / 2 * s - k.x) * 64, 0, 63.999), gy = clamp(((v + 1) / 2 * s - k.y) * 64, 0, 63.999), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, o = (b * 65 + a) * 4, P = k.pos, e = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) e[i] = (P[o + i] * (1 - fx) + P[o + 4 + i] * fx) * (1 - fy) + (P[o + 260 + i] * (1 - fx) + P[o + 264 + i] * fx) * fy; return { p: [k.c[0] + e[0], k.c[1] + e[1], k.c[2] + e[2]], water: e[3], node: k, gx, gy }; }
  height(lat, lon, n) { const s = this.surface(n); return s ? { ground: toGeo(s.p).h, above: s.water } : null; }
}
