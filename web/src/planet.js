// Quadtree of terrain chunks: decides what to load, keeps it in a fixed GPU pool, draws all of it in one instanced call.
import { faceDir, dirFace, place, sub, len, dot, clamp, A, toGeo, hash } from './math.js';
import { texture, buffer } from './gl.js';
import { SCATTER } from './terrain.js';
import { anchor } from './farm.js';
import { facts } from './ground.js';
export const mod = (v, m) => v - m * Math.floor(v / m);
/** 33x33 copy of a chunk's 257x257 colours, so that grass can match the ground it stands on */
const thumb = t => { const o = new Uint8Array(33 * 33 * 3); for (let j = 0, k = 0; j < 33; j++) for (let i = 0; i < 33; i++) { const p = (j * 8 * 257 + i * 8) * 4; o[k++] = t[p]; o[k++] = t[p + 1]; o[k++] = t[p + 2]; } return o; };
let NODES = 0;
class Node { constructor(f, l, x, y, up) { this.id = ++NODES; this.f = f; this.l = l; this.x = x; this.y = y; this.up = up; const S = 2 / (1 << l), d = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S); this.c = place(d); this.dir = d; this.hgt = null; this.size = A * Math.PI / 2 / (1 << l); this.r = this.size * .78 + (l < 5 ? 0 : 0); this.state = 0; this.used = 0; this.soon = 0; this.seen = 0; this.view = 0; this.off = 0; this.vis = 0; /* its distance and whether it shows, in the view asked for last */ this.kids = null; this.born = 0; } }
export const MOST = 4096, DEEP = 2; // parts drawn at once; chunks a worker is given ahead of time: few, so that the camera's newest wish waits for little
/** numbers a drawn piece takes */
export const SIZE = 41;
const SOFT = 500, STAGES = [[10, 6], [14, 10]] /* sharp, and the blurred level that stands in for it */, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** how far a point of a piece is bent, 0..1: 1 at a blurred cell, 0 half a cell away from it. The same sum stands in shaders/terrain.js. Two pieces side by side get the same number on their common edge */
export function soft({ w, c, x, y }, gx, gy) { const a = x + gx * c, b = y + gy * c, L = d => Math.max(0, 1 - 2 * d), D = Math.hypot; return Math.max(w[0], w[1] * L(a), w[2] * L(1 - a), w[3] * L(b), w[4] * L(1 - b), w[5] * L(D(a, b)), w[6] * L(D(1 - a, b)), w[7] * L(D(a, 1 - b)), w[8] * L(D(1 - a, 1 - b))); }
export class Planet {
  constructor(gl, o) {
    this.gl = gl; this.maxLevel = o.maxLevel; const L = this.layers = Math.min(o.pool, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)); this.free = [...Array(L).keys()].reverse();
    this.pos = texture(gl, { w: 65, h: 65, layers: L, fmt: 'rgba32f', filter: 'nearest' }); this.t = [129, 257, 129].map(w => texture(gl, { w, h: w, layers: L })); this.lamp = texture(gl, { w: 129, h: 129, layers: L, fmt: 'r8' }); this.white = new Float32Array(L); this.glow = new Float32Array(L); /* light of lamps on the ground (lamps.js); 0: none, 1..2: colour of the lamps, -1: seen from space only */
    this.roots = [0, 1, 2, 3, 4, 5].map(f => new Node(f, 0, 0, 0, null)); this.ready = new Set(); this.jobs = new Map(); this.pending = []; this.frame = 0; this.stats = { chunks: 0, made: 0, fresh: 0, ms: 0, waiting: 0 }; this.nid = 1; this.queries = new Map(); this.where = new Map(); this.scatter = new Map(); this.onScatter = null; this.onDrop = null;
    this.hands = 2; this.queue = []; this.later = []; this.room = true; this.spare = 0; this.mesh(o.stride); this.workers = []; this.inst = new Float32Array(MOST * SIZE); this.ib = gl.createBuffer(); this.vao(); this.errors = 0;
  }
  mesh(s) { // 65x65 grid (or every s-th vertex) with a skirt
    const n = 64 / s, v = [], ix = [], id = (i, j) => j * (n + 1) + i; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i * s, j * s, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = id(i, j), b = a + 1, c = a + n + 1, d = c + 1; (i + j) & 1 ? ix.push(a, b, c, b, d, c) : ix.push(a, b, d, a, d, c); }
    const edge = (f) => { let p = -1; for (let i = 0; i <= n; i++) { const [a, b] = f(i), k = v.length / 3; v.push(a * s, b * s, 1); const t = id(a, b); if (i) ix.push(p[0], t, p[1], t, k, p[1]); p = [t, k]; } }; edge(i => [n - i, 0]); edge(i => [i, n]); edge(i => [0, i]); edge(i => [n, n - i]);
    const gl = this.gl; this.vb = buffer(gl, new Float32Array(v)); this.eb = buffer(gl, new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER); this.count = ix.length;
  }
  vao() { const gl = this.gl; this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.eb); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW); let o = 0; [4, 4, 3, 3, 4, 3, 4, 4, 4, 4, 4].forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, SIZE * 4, o); gl.vertexAttribDivisor(i + 1, 1); o += n * 4; }); gl.bindVertexArray(null); }
  /** Two workers make the first picture, or all of them would unpack the maps at the same time as everything else a start has to do. Then the others join, one after another */
  join() { if (this.hands >= this.workers.length) return; this.workers[this.hands++].postMessage({ make: 1 }); setTimeout(() => this.join(), 250); }
  /** init: a promise, so that the workers can start before what they are told is there */
  async start(n, init, places) { if (new URLSearchParams(globalThis.location?.search).get('gpu') === '1') { const G = await import('./gpuground.js'); if (G.wanted(this.gl)) { this.gpu = new G.GpuGround(this.gl, this); init = Promise.resolve(init).then(q => ({ ...q, card: 1 })); } } /* see gpuground.js */ globalThis.addEventListener?.('pagehide', () => { for (const w of this.workers) w.postMessage({ bye: 1 }); const t = performance.now(); while (performance.now() - t < 60); /* time to finish a write that has begun, see worker.js */ }); return Promise.all([...Array(n)].map((_, i) => new Promise((ok, no) => { const begin = left => { let up = false; const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.load = 0; w.onerror = e => { if (!up && !e.message && left) { console.warn('a worker did not start, trying again'); w.terminate(); setTimeout(begin, 400, left - 1); } else no(Error('worker: ' + (e.message || 'failed to start'))); }; w.onmessage = e => { if (e.data.ready) { up = true; this.workers.push(w); ok(); } else if (e.data.keys) for (const [k, m] of e.data.keys) this.where.set(k, [w, m]); else if (e.data.lost) { w.hurt = true; this.lost = e.data.lost; this.stats.lost = (this.stats.lost || 0) + 1; console.warn('towns could not be read, trying again:', e.data.lost); } else if (e.data.healed) { w.hurt = false; this.mend(); } else this.receive(w, e.data); }; const c = places && new MessageChannel(); if (c) places.postMessage({ port: c.port1 }, [c.port1]); init.then(q => w.postMessage({ ...q, i, n, towns: c && c.port2 }, c ? [c.port2] : [])); }; begin(2); }))); }
  /** towns can be read again: order anew every piece that was built without them, also those still under way */
  mend() { this.stats.healed = (this.stats.healed || 0) + 1; for (const n of [...this.ready]) if (n.lacks && n.l > 0) this.drop(n); this.pending = this.pending.filter(([n]) => !n.lacks || (n.state = 0)); }
  receive(w, m) { const j = this.jobs.get(m.id); this.jobs.delete(m.id); w.load--; if (j && !j.ok && m.chunk) { j.lacks = !!m.chunk.lacks; if (j.lacks && !w.hurt) setTimeout(() => this.mend(), 1000); /* it was on its way when the towns came back */ } if (m.chunk?.gpu) return this.gpu.add(w, j, m); if (!j) return; if (j.ok) { m.error ? j.no(Error(m.error)) : j.ok(m.chunk ?? m.point); return; } if (m.error) { this.errors++; this.lastError = m.error; j.state = 0; j.retry = performance.now() + 3000; return; } this.stats.ms += (m.chunk.ms - this.stats.ms) * .1; this.stats.made++; if (m.chunk.old) this.stats.kept = (this.stats.kept || 0) + 1; this.pending.push([j, m.chunk]); this.feed(); }
  /** hands the most wanted chunks to workers that have room; also between two pictures, whenever one is done */
  feed() { const Q = this.queue; let k = 0; for (let i = 0; i < Q.length; i++) { const n = Q[i][0]; if (n.state) continue; if (this.pending.length > 120 || n.l > 3 && !this.room) return; const w = this.home(n); if (!w) { if (this.workers.every((w, i) => i >= this.hands || w.load >= DEEP)) { this.queue = Q.slice(i); return; } Q[k++] = Q[i]; continue; } this.send(n, w); } Q.length = k; if (k || this.pending.length > 24) return; /* or they would come faster than they are taken, be thrown away and asked for again */
    const L = this.later; while (L.length && this.spare > 0) { const n = L[0][0]; if (!n.state) { const w = this.home(n); if (!w) return; this.spare--; this.send(n, w); } L.shift(); } } // nothing is missing now: what may be needed soon
  send(n, w) { n.state = 1; const id = this.nid++; this.jobs.set(id, n); w.load++; w.postMessage({ id, f: n.f, l: n.l, x: n.x, y: n.y }); }
  query(lat, lon, cell = 1.2, road = false) { return new Promise((ok, no) => { const w = this.workers[0], id = this.nid++; this.jobs.set(id, { ok, no }); w.load++; w.postMessage({ id, query: { lat, lon, cell, road } }); }); }
  upload(n, r) { // into a free pool layer, evicting the least recently used chunk
    const gl = this.gl; if (!this.free.length) { let o = null; const F = this.frame - 2, S = this.frame - 7, rank = k => k.used + (k.soon >= S ? 1e9 : 0); for (const k of this.ready) if (k.l > 0 && k.used < F && (!o || rank(k) < rank(o))) o = k; if (!o || (o.soon >= S && n.used < F)) { n.state = 0; n.retry = performance.now() + 500; if (n.used >= F) this.bias = Math.min(3, this.bias * 1.04); return; } this.drop(o); }
    const L = n.layer = this.free.pop(); if (r.gpu) this.gpu.put(r, L); else { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pos.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, 65, 65, 1, gl.RGBA, gl.FLOAT, r.pos); [r.t0, r.t1, r.t2].forEach((d, i) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.t[i].tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, this.t[i].w, this.t[i].w, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); }); }
    if (r.lamp) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.lamp.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, 129, 129, 1, gl.RED, gl.UNSIGNED_BYTE, r.lamp); } this.white[L] = r.lamp ? r.white : n.l < 7 ? -1 : 0; { let s = 0; if (r.lamp) for (let i = 0; i < r.lamp.length; i += 7) s += r.lamp[i] ** 2; this.glow[L] = r.lamp ? s / 65025 / r.lamp.length * 7 : 0; }
    n.state = 2; n.build = r.build || null; this.learn(n, facts(r)); n.wet = r.minD < 0; n.pos = r.pos; n.t2 = r.t2; n.bare = r.bare; n.gc = n.l >= 14 ? thumb(r.t1) : null; n.born = performance.now(); n.org = r.center.map(v => mod(v, 1024)); n.orb = r.center.map(v => mod(v, 262144)); if (n.used >= this.frame - 2) { n.used = this.frame; this.stats.fresh++; } n.gen = this.stats.made; n.card = !!r.gpu; this.ready.add(n); if (r.far) this.far?.add(n, r.far); if (r.scatter || r.build || r.street) { n.scatter = r.scatter; n.fit = r.props; n.street = r.street; n.kit = r.kit; this.onScatter?.(n); }
  }
  /** where a chunk truly lies. This outlives it: guessing again would ask again for a chunk that proved to be hidden */
  learn(n, [c, r, lo, hi, wet]) { n.known = true; n.c = c; n.r = r; n.minH = lo; n.maxH = hi; n.hgt = [(lo + hi) / 2, (hi - lo) / 2]; n.lo = lo; n.hi = wet < 0 ? Math.max(hi, lo - wet) : hi; n.box = null; }
  drop(n) { this.ready.delete(n); this.free.push(n.layer); this.far?.drop(n); if (n.scatter || n.road) { this.onDrop?.(n); n.scatter = null; } n.state = 0; n.pos = n.t2 = n.bare = n.gc = null; }
  kids(n) { return n.kids || (n.kids = [0, 1, 2, 3].map(i => new Node(n.f, n.l + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1), n)), n.kids); }
  /** cam: {pos, planes, focal (px), height}, returns draw list */
  update(cam, q, ahead) { // ahead: cameras that will be needed soon; their chunks load after this one's and only into room that is free
    this.frame++; this.gpu?.step(); let t = performance.now(); const now = [], wait = []; for (const p of this.pending) (p[0].used >= this.frame - 2 ? now : wait).push(p); const most = clamp(3 + now.length * .5, 6, 18); /* ms: the more is waiting, the less a smooth picture matters */
    let k = 0; while (k < now.length && performance.now() - t < most) this.upload(...now[k++]); if (k === now.length) do { if (!wait.length) break; this.upload(...wait.shift()); } while (performance.now() - t < 2); while (wait.length > 150) wait.shift()[0].state = 0; this.pending = now.slice(k).concat(wait); // what is on screen first, then one a frame of what may be next
    const list = [], want = [], later = [], F = this.frame; this.views ||= 0; let coming = 0, rank = 0; const scan = (cam, want, show) => { const C = cam.pos, view = ++this.views, base = cam.alt < cam.height ? -450 : 0, reach = h => Math.sqrt(h * (h + 2 * A)), hz = reach(Math.max(cam.alt - base, 2)), detail = q.detail * (this.bias ||= 1), shadow = q.shadow(cam), at = cam.planes.map(p => dot(p, C)); // each view has its own reach
    // 2: may be seen, 1: may throw a shadow into the picture, 0: neither. Beyond the horizon only what is high enough shows; sideways the chunk's own corners count, not a sphere around it
    const vis = (n, d) => {
      const big = n.l < 5, m = big ? 9000 : Math.min(n.size / (n.known ? 400 : 200), 700), hi = Math.max(big ? 0 : n.hi, 0) + m + (n.l > 11 ? 150 : 0); if (d - n.r > (hz + reach(hi - base)) * 1.04 + 2000) return 0; const P = cam.planes, R = n.r * 1.05 + 50 + (big ? 11000 : Math.max(0, hi - n.hgt[0] - n.hgt[1])); let edge = false;
      for (let i = 0; i < P.length; i++) { const p = P[i], c = n.c, s = p[0] * c[0] + p[1] * c[1] + p[2] * c[2] - at[i]; if (s < -R) return d - n.r < shadow ? 1 : 0; if (s < R) edge = true; } if (!edge || big) return 2;
      if (!n.box) { const S = 2 / (1 << n.l), up = hi + n.size * n.size / A / 4, lo = n.lo - m; n.box = []; for (let i = 0; i < 4; i++) { const e = faceDir(n.f, -1 + (n.x + (i & 1)) * S, -1 + (n.y + (i >> 1)) * S); n.box.push(place(e, lo), place(e, up)); } }
      for (let i = 0; i < P.length; i++) { let k = 0; while (k < 8 && dot(P[i], n.box[k]) < at[i]) k++; if (k === 8) return d - n.r < shadow ? 1 : 0; } return 2; };
    // What is not there yet is shown as a part of the nearest loaded piece above it, so every piece appears the moment it is ready. To have something
    // to stand in, every fourth level is built as well (14 is one of them: trees and houses hang on it)
    const look = n => { if (n.view === view) return n; n.view = view; if (n.state < 2 && !n.known) this.guess(n); const c = n.c, x = c[0] - C[0], y = c[1] - C[1], z = c[2] - C[2]; n.off = Math.sqrt(x * x + y * y + z * z); n.vis = vis(n, n.off); return n; }, put = (n, d, v) => { if (show) { list.push([n, d, v]); n.used = F; } };
    const part = (n, a, d, v) => { if (!show || !a) return; if (a === n) return put(n, d, v); const k = 1 / (1 << (n.l - a.l)); list.push([a, d, v, [(n.x * k - a.x) * 64, (n.y * k - a.y) * 64, k]]); a.used = F; };
    const finer = n => { if (!n.kids) return false; const m = list.length; for (const c of n.kids) { const { off: d, vis: v } = look(c); if (!v) continue; if (c.state > 1) put(c, d, v); else if (!finer(c)) { list.length = m; return false; } } return true; };
    const visit = (n, deep, up) => { // up: the nearest loaded piece above. Returns true when all of n that can be seen is shown by it
      const { off: d, vis: v } = look(n), e = Math.max(d - n.r * .6, cam.height * .25, 1), px = n.size * (cam.aim || cam.focal) / e, split = n.l < this.maxLevel && (px > detail * (v === 1 ? 2.6 : 1) || n.l < 1 || (n.l < SCATTER && e < q.trees * (v === 1 ? .3 : 1))), need = !split || n.l < 2 || n.l % 4 === 2, there = n.state > 1, a = there ? n : up;
      if (need && (v || n.l < 5 || d < n.size * 1.5)) { if (show) n.used = F; else n.soon = F; } if (!v && n.l > 0) return true; /* out of sight and not underfoot: may make room */
      if (need) { if (!show && n.state === 1) coming++; if (n.state === 0 && !(n.retry > t)) want.push([n, (Math.round(Math.log2(e / (up ? up.size : 4e7)) * 2) + (v === 1 ? 8 : 0)) * 1e4 + n.l * 100 + Math.min(99, e / n.size) + rank]); } // the blurriest ground on the screen first
      if (!split) { if (there) return put(n, d, v), false; if (finer(n)) return false; part(n, up, d, v); return true; }
      if (there || n.known || deep < 4) {
        const m = list.length, K = this.kids(n); let same = true; for (const c of K) if (!visit(c, there || n.known ? 0 : deep + 1, a)) same = false;
        if (a && a.l > SCATTER && list.length > m && K.some(c => c.state < 2 && look(c).vis)) same = true; // streets belong to whole pieces
        if (!same) return false; list.length = m;
      }
      part(n, a, d, v); return !there;
    };
    for (const r of this.roots) visit(r, 0, null); }; scan(cam, want, true); const peek = ahead && F % 4 === 0; if (peek) this.stats.due = want.length < 6 ? ahead.map((c, i) => { const k = later.length; coming = 0; rank = i ? 2e6 : 0; /* the view that comes first goes first */ scan(c, later, false); return later.length - k + coming; }) : null; // chunks each of those views still lacks; null: not looked
    want.sort((a, b) => a[1] - b[1]); this.queue = want.slice(); this.room = this.free.length > 0 || this.stale(); if (want.length && !this.room) this.bias = Math.min(3, this.bias * 1.01);
    if (peek) { let room = this.free.length - this.jobs.size - this.pending.length - 12; for (const n of this.ready) if (n.l > 0 && n.used < F - 2 && n.soon < F - 7) room++; this.stats.ahead = want.length < 6 ? later.length : 1; this.stats.full = room <= 0; this.spare = room; later.sort((a, b) => a[1] - b[1]); this.later = later; } this.feed();
    if (this.free.length > 40 && this.bias > 1) this.bias = Math.max(1, this.bias * .995); if (F % 240 === 0) this.prune(this.roots); this.stats.waiting = want.length + this.jobs.size; this.stats.missing = want.length; this.stats.chunks = list.length; list.sort((a, b) => a[1] - b[1]); this.hems(list); this.list = list; return list;
  }
  /** Where sharp ground meets ground that is still blurred (level 6 or 10 standing in for more), the sharp one is bent onto the blurred one, or a cliff of hundreds of metres would stand there until the rest has come.
   *  Counted in cells of level 10 and 14, the same for every piece in them: 1 = blurred, and it sinks to 0 in half a second when the cell has become sharp, so the ground rises into place and never jumps */
  fronts(list, R) {
    const now = performance.now(); this.softAt = now; this.bends = false; this.soft ||= [new Map(), new Map()];
    STAGES.forEach(([M, B], q) => {
      const old = this.soft[q], S = this.soft[q] = new Map(); list.forEach((e, i) => { const [f, l, x, y] = R[i], n = e[0]; if (n.l > B || n.l < 2 || l <= B || M - l > 3) return; const at = (f * 65536 + (l >= M ? x >> l - M : 0)) * 65536; if (l >= M) S.set(at + (y >> l - M), now); else { const k = M - l, w = 1 << k; for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) S.set((f * 65536 + (x << k) + a) * 65536 + (y << k) + b, now); } });
      for (const [c, t] of old) if (now - t < SOFT && !S.has(c)) S.set(c, t); if (S.size) this.bends = true;
    });
  }
  /** how a piece is bent, or null: the blurred piece a; w: value of its own cell, of the cells W E S N, of the corners SW SE NW NE. The coarser stage goes first, its faults are larger */
  bend(n) {
    if (!this.bends || n.l < 10) return null; if (n.bentAt === this.softAt) return n.bent; n.bentAt = this.softAt; n.bent = null;
    for (let q = 0; q < 2; q++) {
      const [M, B] = STAGES[q], S = this.soft[q]; if (n.l < M || !S.size) continue; const k = n.l - M, N = 1 << M, X = n.x >> k, Y = n.y >> k, v = (i, j) => { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= N || y >= N) return 0; const t = S.get((n.f * 65536 + x) * 65536 + y); return t === undefined ? 0 : clamp(1 - (this.softAt - t) / SOFT, 0, 1); };
      const w = [v(0, 0), v(-1, 0), v(1, 0), v(0, -1), v(0, 1), v(-1, -1), v(1, -1), v(-1, 1), v(1, 1)]; if (!w.some(Boolean)) continue; let a = n.up; while (a && (a.l > B || a.state < 2)) a = a.up; if (!a?.pos) continue;
      return n.bent = { a, w, k: 1 / (1 << n.l - a.l), c: 1 / (64 << k), x: (n.x - (X << k)) / (1 << k), y: (n.y - (Y << k)) / (1 << k) };
    } return null;
  }
  /** the numbers of a drawn piece that the shader bends it by (20, from o on) */
  bent(n, I, o) {
    const b = this.bend(n); if (!b) { I.fill(0, o, o + 20); return; } const a = b.a; I[o] = a.layer; I[o + 1] = (n.x * b.k - a.x) * 64; I[o + 2] = (n.y * b.k - a.y) * 64; I[o + 3] = b.k; for (let i = 0; i < 3; i++) I[o + 4 + i] = a.c[i] - n.c[i]; I[o + 7] = b.w[0]; I[o + 8] = b.x; I[o + 9] = b.y; I[o + 10] = b.c; I[o + 11] = 0; for (let i = 0; i < 8; i++) I[o + 12 + i] = b.w[i + 1];
  }
  /** how deep the hem of a piece hangs (n.hem or the 5th number of a part): as far as the coarsest piece beside it may be wrong, but not beyond what the land there rises and falls */
  hems(list) {
    const at = new Map(), R = list.map(e => { const [n, , , w] = e, k = w ? Math.round(-Math.log2(w[2])) : 0, q = 1 << k, r = [n.f, n.l + k, n.x * q + (w ? Math.round(w[0] * q / 64) : 0), n.y * q + (w ? Math.round(w[1] * q / 64) : 0)]; at.set(r[0] * 32 + r[1] + ',' + r[2] + ',' + r[3], n); return r; });
    this.at = at; this.fronts(list, R); list.forEach((e, i) => { const [f, l, x, y] = R[i], n = e[0]; let hem = n.size * 7 / 128; if (l > 6) for (const [a, b] of SIDES) { let X = x + a, Y = y + b, L = l, o; while (L > 2 && !(o = at.get(f * 32 + L + ',' + X + ',' + Y))) { L--; X >>= 1; Y >>= 1; } if (o && o.size > n.size) hem = Math.max(hem, Math.min(o.size / 64 * .7, (o.hi - o.lo || 0) + 60)); } e[4] = Math.min(hem, 9e5); });
  }
  /** not loaded yet: what the disk's list says of it, else that part of the nearest loaded piece above it, with room for peaks and pits its grid has missed */
  guess(n) {
    if (n.asked !== this.where.size && (n.asked === undefined || (this.frame + n.id & 15) === 0)) { /* the list grows with every piece made: not all at once ask again */ n.asked = this.where.size; const q = this.where.get(`${n.f}/${n.l}/${n.x}/${n.y}`); if (q) return this.learn(n, q[1]); }
let a = n.up, k = 1; while (a && a.state < 2) { a = a.up; k++; } if (!a) { if (!n.hgt) { n.hgt = [0, 9000]; n.lo = -11000; n.hi = 9000; n.r = n.size * .78 + 9000; } return; } if (n.from === a) return; n.from = a;
    const w = 64 / (1 << k), s = Math.max(1, w >> 2), x = (n.x - (a.x << k)) * w, y = (n.y - (a.y << k)) * w, p = a.pos, L = []; let lo = 1e9, hi = -1e9, top = -1e9; for (let j = 0; j <= w; j += s) for (let i = 0; i <= w; i += s) { const o = (Math.min(64, Math.floor(y + j)) * 65 + Math.min(64, Math.floor(x + i))) * 4, q = [a.c[0] + p[o], a.c[1] + p[o + 1], a.c[2] + p[o + 2]], h = toGeo(q).h; L.push(q); lo = Math.min(lo, h); hi = Math.max(hi, h); top = Math.max(top, h, h - p[o + 3]); }
    const m = Math.min(a.size / 150, 600); n.hgt = [(lo + hi) / 2, (hi - lo) / 2]; n.c = place(n.dir, n.hgt[0]); n.r = n.size * .1 + Math.max(...L.map(q => len(sub(q, n.c)))); n.lo = lo - m; n.hi = top + m; n.box = null;
  }
  /** who makes a chunk: the worker that has it on the device; otherwise its neighbours' worker, which has the map tile open, unless another has less to do. null when all are busy */
  home(n) {
    const W = this.workers.slice(0, this.hands), k = this.where.get(`${n.f}/${n.l}/${n.x}/${n.y}`); if (k) return k[0].load < 12 ? k[0] : null; const h = W[hash(n.f, n.l, n.x >> 2, n.y >> 2) % W.length]; let b = h; const stay = n.l > 11 ? 1 : 0 /* it has the streets of this part of town already */; for (const w of W) if (w.load < (b === h ? b.load - stay : b.load)) b = w; return b.load < DEEP ? b : null;
  }
  stale() { for (const k of this.ready) if (k.l > 0 && k.used < this.frame - 2) return true; return false; }
  prune(ns) { for (const n of ns) if (n.kids) { this.prune(n.kids); if (n.kids.every(k => k.state === 0 && !k.kids && Math.max(k.used, k.soon) < this.frame - 200)) n.kids = null; } }
  draw(C, pick) { const gl = this.gl, I = this.inst; let k = 0; const now = performance.now(); for (const [n, d, v, w, h] of this.list) { if (k === MOST) break; if (n.seen < this.frame - 1) { let a = n.up; while (a && a.state < 2) a = a.up; if (a?.seen >= this.frame - 2) n.born = now; } n.seen = this.frame; if (!pick(n, d, v, w)) continue; const o = k++ * SIZE, c = sub(n.c, C), ax = n.f < 4 ? n.f & 1 : 2; I[o] = c[0]; I[o + 1] = c[1]; I[o + 2] = c[2]; I[o + 3] = n.layer; I[o + 4] = n.size / 128; I[o + 5] = clamp((now - n.born) / 350, 0, 1); I[o + 6] = ax + (h || 0) * 1e-6; I[o + 7] = n.l >= 4 ? 1 : 0; for (let i = 0; i < 3; i++) { I[o + 8 + i] = n.org[i]; I[o + 11 + i] = n.orb[i]; } for (let i = 0; i < 4; i++) I[o + 14 + i] = (n.anc ||= anchor(n.c))[i]; I[o + 18] = w ? w[0] : 0; I[o + 19] = w ? w[1] : 0; I[o + 20] = w ? w[2] : 1; this.bent(n, I, o + 21); }
    if (!k) return 0; gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I, 0, k * SIZE); gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, k); gl.bindVertexArray(null); return k; }
  /** how much lamps light the surroundings of a place, 0..1: for things that stand there */
  lampsAt(n) { const b = this.leaf(n); return b ? Math.min(1, this.glow[b[0].layer] * 8) : 0; }
  /** the piece that is drawn under a direction, or null when that place is not in the picture */
  shown(n) { if (!this.at) return null; const [f, u, v] = dirFace(n); for (let l = this.maxLevel; l >= 0; l--) { const s = 1 << l, k = this.at.get(f * 32 + l + ',' + clamp((u + 1) / 2 * s | 0, 0, s - 1) + ',' + clamp((v + 1) / 2 * s | 0, 0, s - 1)); if (k?.pos) return [k, u, v]; } return null; }
  /** deepest loaded chunk under a direction */
  leaf(n) { const [f, u, v] = dirFace(n); let k = this.roots[f], best = k.state > 1 ? k : null; while (k.kids) { const s = 1 << (k.l + 1), x = clamp((u + 1) / 2 * s | 0, 0, s - 1), y = clamp((v + 1) / 2 * s | 0, 0, s - 1); k = k.kids[(y & 1) * 2 + (x & 1)]; if (k.state > 1) best = k; } return best && [best, u, v]; }
  /** surface point on the loaded mesh: absolute position and height above local water */
  /** the ground at a place. drawn: as it is on the screen now, else the finest there is. The eye goes by what is drawn, or it would stand inside a hill that has not become sharp yet */
  surface(n, drawn) { const q = drawn && this.shown(n) || this.leaf(n); if (!q) return null; const [k, u, v] = q, s = 1 << k.l, gx = clamp(((u + 1) / 2 * s - k.x) * 64, 0, 63.999), gy = clamp(((v + 1) / 2 * s - k.y) * 64, 0, 63.999), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, o = (b * 65 + a) * 4, P = k.pos, e = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) e[i] = (P[o + i] * (1 - fx) + P[o + 4 + i] * fx) * (1 - fy) + (P[o + 260 + i] * (1 - fx) + P[o + 264 + i] * fx) * fy; const r = { p: [k.c[0] + e[0], k.c[1] + e[1], k.c[2] + e[2]], water: e[3], node: k, gx, gy }, m = drawn && this.bend(k); if (m) { const z = soft(m, gx, gy); if (z > 0) { const h = this.on(m.a, u, v); r.p = r.p.map((x, i) => x + (h[i] - x) * z); r.water += (h[3] - r.water) * z; } } return r; }
  /** a point of the ground of one piece: x, y, z, height above water */
  on(k, u, v) { const s = 1 << k.l, gx = clamp(((u + 1) / 2 * s - k.x) * 64, 0, 63.999), gy = clamp(((v + 1) / 2 * s - k.y) * 64, 0, 63.999), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, o = (b * 65 + a) * 4, P = k.pos; return [0, 1, 2, 3].map(i => (P[o + i] * (1 - fx) + P[o + 4 + i] * fx) * (1 - fy) + (P[o + 260 + i] * (1 - fx) + P[o + 264 + i] * fx) * fy + (i < 3 ? k.c[i] : 0)); }
  height(lat, lon, n) { const s = this.surface(n); return s ? { ground: toGeo(s.p).h, above: s.water } : null; }
}
