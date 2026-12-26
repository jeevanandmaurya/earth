// WebAssembly kernels for the terrain function: whole grids per call, two points at a time in double precision (the same bits as the
// JavaScript) or four in single precision. Source: land.cpp, made by build.sh. Without SIMD open() gives null and the caller stays in JavaScript.
import { A } from '../math.js';
import { P, L0, L1, OCT, LAM } from '../landform.js';
const GB = 131, NN = GB * GB, OUT = ['h', 'relief', 'sand', 'paint', 'r', 'g', 'b', 'tr', 'tg', 'tb', 'lake'];
const NS = 133, PAGES = 512, SLOTS = 8, WIN = 96; // 32 MB, of which 13 are touched only by levels 6 and 7, where every sample is a node

/** bytes of kernels.wasm -> Fast, or null where the browser cannot run them */
export function open(bytes, single = false) { try { return new Fast(new WebAssembly.Module(bytes), single); } catch { return null; } }

export class Fast {
  constructor(module, single = false) {
    this.single = single; const mem = this.mem = new WebAssembly.Memory({ initial: PAGES, maximum: PAGES }), M = Math; this.x = new WebAssembly.Instance(module, { env: { memory: mem }, m: { pow: M.pow, sin: M.sin, cos: M.cos, atan2: M.atan2 } }).exports; this.top = this.x.heap() + 15 & ~15; this.F = null;
    const D = n => this.take(Float64Array, n); this.P = D(NN * 3); this.base = this.take(Float32Array, NN + 4); this.H = this.take(Float32Array, NN + 4); this.level = D(NN); this.fine = D(NN); this.damp = D(NN); this.own = D(NN); this.tmp = [D(NN + 4), D(NN + 4), D(NN + 4), D(NN + 4)]; this.outs = D((NN + 4) * OUT.length); this.cols = this.take(Int32Array, 160);
    this.t0 = this.take(Uint8Array, 129 * 129 * 4 + 16); this.t1s = this.take(Uint8Array, 129 * 129 * 4 + 16); this.t1 = this.take(Uint8Array, 257 * 257 * 4 + 16); OUT.forEach((k, i) => this[k + '_'] = i * (NN + 4)); this.names = OUT;
  }
  /** a typed array inside the kernels' memory, kept for ever. The memory never grows, so views stay good; pages nobody touches cost nothing. */
  take(T, n) { const at = this.top, end = at + n * T.BYTES_PER_ELEMENT + 15 & ~15; if (end > this.mem.buffer.byteLength) throw new Error('fast: memory is full'); this.top = end; return new T(this.mem.buffer, at, n); }
  /** result k of land() as an array over the grid */
  out(k) { return this.outs.subarray(this[k + '_'], this[k + '_'] + NN); }
  /** value(p * mul / div + o) for the first n directions in this.P -> scratch array to (0..3) */
  values(mul, div, ox = 0, oy = 0, oz = 0, to = 0, n = NN) { (this.single ? this.x.values32 : this.x.values)(this.P.byteOffset, n, mul, div, ox, oy, oz, this.tmp[to].byteOffset); return this.tmp[to]; }
  /** the same for noise() */
  noises(mul, div, ox = 0, oy = 0, oz = 0, to = 0, n = NN) { (this.single ? this.x.noises32 : this.x.noises)(this.P.byteOffset, n, mul, div, ox, oy, oz, this.tmp[to].byteOffset); return this.tmp[to]; }

  // ---- the map
  /** room for n places: lat, lon, who (which of the tiles, 0 for the map of the Earth), out */
  places(n) { return { n, lat: this.take(Float64Array, n), lon: this.take(Float64Array, n), who: this.take(Int32Array, n), out: this.take(Float64Array, n) }; }
  /** a copy of a map in the kernels' memory; the ones used last are kept */
  copy(id, a) { const S = this.slots ||= [...Array(SLOTS)].map(() => ({ id: -1, at: this.take(Uint8Array, 454 * 454 * 4).byteOffset })); let i = S.findIndex(s => s.id === id); if (i < 0) { i = SLOTS - 1; S[i].id = id; new a.constructor(this.mem.buffer, S[i].at, a.length).set(a); } const s = S.splice(i, 1)[0]; S.unshift(s); return s.at; }
  /** heights of the first n of the places q, as tiles[who - 1].height() or base.height() give them, into q.out */
  heights(q, n, tiles, base) {
    const { lat, lon, who, out } = q, x = this.x, L = lat.byteOffset, O = lon.byteOffset, W = who.byteOffset, R = out.byteOffset; out.fill(NaN, 0, n);
    tiles.forEach((t, k) => { if (!t.fine || t.far) return x.minute(this.copy(t.id + 'm', t.h), t.tx, t.ty, L, O, W, k + 1, n, R); const m = x.blocks(t.tx, t.ty, L, O, W, k + 1, n); for (let b = 0; b < 16; b++) if (m >> b & 1) x.fine(this.copy(t.id + b, t.block(b)), t.tx, t.ty, b & 3, b >> 2, L, O, W, k + 1, n, R); });
    tiles.forEach((t, k) => { // places whose samples belong to several blocks or tiles
      const fine = t.fine && !t.far ? 1 : 0, B = this.box ||= this.take(Int32Array, 4), few = x.seam(0, 0, 0, 0, fine, t.tx, t.ty, L, O, W, k + 1, n, R, B.byteOffset), [a, b, c, d] = B, w = c - a + 1; if (!few || w > WIN || d - b >= WIN || w * (d - b + 1) > few * 8) return;
      const M = this.edge ||= this.take(Float32Array, WIN * WIN); for (let j = b; j <= d; j++) for (let i = a, o = (j - b) * WIN; i <= c; i++) M[o++] = fine ? t.half(i, j) : t.minute(i, j); x.seam(M.byteOffset, WIN, a, b, fine, t.tx, t.ty, L, O, W, k + 1, n, R, 0); });
    if (this.window(q, n, base, 0)) x.earth(this.win.byteOffset, WIN, this.wx, this.wy, L, O, W, 0, n, R);
    for (let i = 0; i < n; i++) if (out[i] !== out[i]) out[i] = (who[i] ? tiles[who[i] - 1] : base).height(lat[i], lon[i]); return out;
  }
  /** base.height() at the first n of the places q, whatever tile they are on, into to */
  earth(q, n, base, to) { to.fill(NaN, 0, n); if (this.window(q, n, base, -1)) this.x.earth(this.win.byteOffset, WIN, this.wx, this.wy, q.lat.byteOffset, q.lon.byteOffset, q.who.byteOffset, -1, n, to.byteOffset); for (let i = 0; i < n; i++) if (to[i] !== to[i]) to[i] = base.height(q.lat[i], q.lon[i]); return to; }
  /** copies the part of the Earth's map around these places, unless it is there already */
  window({ lat, lon, who }, n, base, me) {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < n; i++) if (me < 0 || who[i] === me) { const x = lon[i], y = lat[i]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } if (c < a) return false;
    const x0 = Math.floor((a + 180) * 10 - .5) - 1, x1 = Math.floor((c + 180) * 10 - .5) + 2, y0 = Math.floor((90 - d) * 10 - .5) - 1, y1 = Math.floor((90 - b) * 10 - .5) + 2; if (x1 - x0 >= WIN || y1 - y0 >= WIN) return false; if (this.win && this.wb === base && x0 >= this.wx && y0 >= this.wy && x1 < this.wx + WIN && y1 < this.wy + WIN) return true;
    this.win ||= this.take(Float32Array, WIN * WIN); this.wb = base; const X = this.wx = (x0 + x1 - WIN >> 1) + 1, Y = this.wy = (y0 + y1 - WIN >> 1) + 1; for (let j = 0, o = 0; j < WIN; j++) { const r = Math.min(1799, Math.max(0, Y + j)) * 3600; for (let i = 0; i < WIN; i++) { const v = base.v[r + ((X + i) % 3600 + 3600) % 3600]; this.win[o++] = v < 0 ? -v * v / 64 : v * v / 64; } } return true;
  }

  // ---- landforms
  /** the numbers of every form, once */
  forms(land) {
    this.land = land; const n = this.x.formsize(), F = land.F, all = this.F = new Float64Array(F.length * n);
    F.forEach((o, i) => { const f = o.f, r = [], has = (t, ...v) => r.push(t ? 1 : 0, ...v.map(k => t ? +(t[k] || 0) : 0)), tint = (t, k = 'tint') => r.push(...(t ? t[k] || t : [0, 0, 0])), wind = (t, a) => { const w = t ? (t.wind + a) * (Math.PI / 180) : 0; r.push(Math.sin(w), Math.cos(w)); }; let t;
      r.push(P.W + i, o.seed); has(f.cirques, 'spacing_m', 'radius', 'share', 'depth_m'); has(f.bumps, 'spacing_m', 'radius', 'share', 'clump_m', 'rough', 'wall', 'talus', 'top', 'height_m'); tint(f.bumps); has(f.pits, 'spacing_m', 'radius', 'share', 'depth_m'); has(f.lava, 'share', 'lobe_m', 'hummock_m');
      has(f.cones, 'spacing_m', 'width_m', 'share'); tint(f.cones); has(f.drumlin, 'spacing_m', 'length_m', 'width_m', 'height_m', 'share'); has(t = f.ridges, 'spacing_m', 'height_m', 'stretch', 'along', 'stoss', 'lee', 'mottle', 'minor'); wind(t, t && t.along ? 90 : 0); has(t = f.barchan, 'spacing_m', 'height_m', 'share', 'reversed'); wind(t, 0);
      has(f.stars, 'spacing_m', 'height_m', 'share'); has(f.polygons, 'size_m', 'trough_m', 'tint'); has(f.paint); tint(f.paint);
      if (t = f.strata) { const B = this.table(o.beds, t.beds); r.push(1, t.slope[0], t.slope[1], o.beds.Z, ...B); } else r.push(0, 0, 0, 0, 0, 0, 0); if (t = f.terraces) r.push(1, t.step_m, t.slope[0], t.slope[1]); else r.push(0, 0, 0, 0); has(f.lakes, 'fill', 'max_slope');
      if (r.length !== n) throw new Error('fast: form has ' + r.length + ' numbers, not ' + n); all.set(r, i * n); });
    const G = land.ice.valley_glacier, S = land.ice.ice_sheet, c = G.crevasse, m = G.moraine; this.ice = [G.tongue, G.roughness, ...G.albedo, c.spacing_m, c.depth_m, ...c.slope, m.spacing_m, m.height_m, m.share, ...m.albedo, S.damping, S.sastrugi_m];
    this.K = new Float64Array(this.mem.buffer, this.x.consts(), OCT * 2 + 7); this.K.set(LAM); this.K.set(LAM.map(Math.log), OCT); this.K.set([Math.log(2.03), L0, L1], OCT * 2); this.chosen = this.take(Float64Array, F.length * n); this.J = new Float64Array(this.mem.buffer, this.x.job(), 17 + this.ice.length); this.J.set(this.ice, 17);
  }
  /** beds of rock: landform.js keeps them behind at(), so the same table is made here */
  table(T, beds) {
    const Z = T.Z, I = beds.reduce((a, b) => a + b[0] / b[1], 0), K = 512, B = [...beds].reverse(), y = this.take(Float32Array, K + 2), c = this.take(Uint8Array, K + 2), col = this.take(Float64Array, B.length * 3); let i = 0, inp = 0, outp = 0;
    for (let k = 0; k <= K; k++) { const t = k / K * Z; while (i < B.length - 1 && t > inp + B[i][0] / B[i][1] / I * Z) { inp += B[i][0] / B[i][1] / I * Z; outp += B[i][0]; i++; } y[k] = outp + (t - inp) * B[i][1] * I / Z; c[k] = i; } y[K + 1] = y[K]; c[K + 1] = c[K]; B.forEach((b, j) => col.set(b.slice(2, 5), j * 3)); return [y.byteOffset, c.byteOffset, col.byteOffset];
  }
  consts(cell, grid, i0, i1) { const K = this.K, o = OCT * 2 + 3; K[o] = cell; K[o + 1] = grid; K[o + 2] = i0; K[o + 3] = i1; }
  /** room for ns x ns nodes: O (numbers of node()), S (the seven of octaves()), np, ndamp, nfine */
  nodes(size) { if (!this.O || this.size !== size) { this.size = size; this.O = this.take(Float64Array, NS * NS * size); this.S = this.take(Float64Array, NS * NS * 7); this.np = this.take(Float64Array, NS * NS * 3); this.ndamp = this.take(Float64Array, NS * NS); this.nfine = this.take(Float64Array, NS * NS); } return this; }
  /** octaves(i0..i1) at the first n nodes, in place */
  octaves(n, i0, i1, cell, grid) { this.consts(cell, grid, i0, i1); (this.single ? this.x.nodes32 : this.x.nodes)(this.S.byteOffset, this.O.byteOffset, this.size, this.np.byteOffset, n, this.ndamp.byteOffset, this.nfine.byteOffset); }
  /** octaves(split..) and finish() for the whole grid. Before: P, base, level (NaN: none), fine (1 or 0), damp, own; the nodes O and S; all: the forms to look at. After: out('h') ... */
  grid(cell, split, step, ns, all) {
    const n = this.x.formsize(), J = this.J, cols = this.cols; let c = 0; for (let i = 0; i < P.W; i++) cols[c++] = i; all.forEach((i, k) => { cols[c++] = P.W + i; this.chosen.set(this.F.subarray(i * n, i * n + n), k * n); }); this.consts(cell, cell, split, OCT);
    J.set([GB, this.P.byteOffset, this.base.byteOffset, this.level.byteOffset, this.fine.byteOffset, this.damp.byteOffset, this.own.byteOffset, this.O.byteOffset, this.S.byteOffset, this.size, ns, step, cols.byteOffset, c, this.chosen.byteOffset, all.length, this.outs.byteOffset]); (this.single ? this.x.land32 : this.x.land)();
  }

  // ---- the finished grid
  /** P and H -> t0 (three of four bytes) and the slope of the 129 x 129 texels */
  normals(cell) { this.x.normals(this.P.byteOffset, this.H.byteOffset, cell, this.t0.byteOffset, this.tmp[0].byteOffset); return this.tmp[0]; }
  /** t1s (129) -> t1 (257) */
  twice() { this.x.twice(this.t1s.byteOffset, this.t1.byteOffset); return this.t1; }
}
