// OpenStreetMap vector tiles: a small MVT reader, canvas painter for roads and water, and building meshes.
import earcut from './vendor/earcut.js'; import { hash, RAD, clamp } from './math.js';
const dec = new TextDecoder();
export function readMVT(b, want) {
  let p = 0; const vi = () => { let r = 0, s = 1, c; do { c = b[p++]; r += (c & 127) * s; s *= 128; } while (c & 128); return r; }, skip = w => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const n = vi(); p += n; } else if (w === 5) p += 4; }; const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = {};
  while (p < b.length) { const k = vi(); if (k !== 26) { skip(k & 7); continue; } const end = vi() + p, L = { extent: 4096, keys: [], vals: [], f: [] }; let name = ''; const feats = [];
    while (p < end) { const q = vi(), f = q >> 3; if (f === 1) { const n = vi(); name = dec.decode(b.subarray(p, p + n)); p += n; } else if (f === 5) L.extent = vi(); else if (f === 2) { const n = vi(); feats.push(p, p + n); p += n; } else if (f === 3) { const n = vi(); L.keys.push(dec.decode(b.subarray(p, p + n))); p += n; } else if (f === 4) { const e = vi() + p; let v = null; while (p < e) { const t = vi(), g = t >> 3; if (g === 1) { const n = vi(); v = dec.decode(b.subarray(p, p + n)); p += n; } else if (g === 2) { v = dv.getFloat32(p, true); p += 4; } else if (g === 3) { v = dv.getFloat64(p, true); p += 8; } else if (g === 6) { const z = vi(); v = z % 2 ? -(z + 1) / 2 : z / 2; } else if (g === 7) v = !!vi(); else v = vi(); } L.vals.push(v); } else skip(q & 7); }
    if (want.has(name)) { const back = p; for (let i = 0; i < feats.length; i += 2) { p = feats[i]; const e = feats[i + 1], F = { type: 0, rings: [] }, pr = F.p = {}; while (p < e) { const q = vi(), f = q >> 3; if (f === 2) { const z = vi() + p; while (p < z) { const a = vi(), c = vi(); pr[L.keys[a]] = L.vals[c]; } } else if (f === 3) F.type = vi(); else if (f === 4) { const z = vi() + p; let x = 0, y = 0, r = null; while (p < z) { const c = vi(), id = c & 7; let n = c >> 3; if (id === 7) { continue; } while (n--) { const dx = vi(), dy = vi(); x += dx % 2 ? -(dx + 1) / 2 : dx / 2; y += dy % 2 ? -(dy + 1) / 2 : dy / 2; if (id === 1) F.rings.push(r = [x, y]); else r.push(x, y); } } } else skip(q & 7); } L.f.push(F); } p = back; out[name] = L; }
    p = end; }
  return out;
}
const ROAD = { motorway: [11.5, 5], trunk: [10.5, 5], primary: [10, 4], secondary: [8.5, 3], tertiary: [7.5, 2], minor: [5.8, 1], busway: [6, 1], service: [3.8, 0], raceway: [9, 1], track: [2.8, -1], path: [1.7, -2], pier: [3, -2] };
const WANT = new Set(['water', 'waterway', 'transportation', 'building', 'landcover', 'landuse', 'aeroway']);
export class MapTile {
  constructor(b, z, x, y) { this.z = z; this.x = x; this.y = y; const L = readMVT(b, WANT); this.ext = 4096; this.L = L; this.n = 2 ** z; }
  /** metres per tile unit at a latitude */
  mpu(lat) { return 40075016.7 * Math.cos(lat * RAD) / (this.n * 4096); }
  poly(name, keep) { const P = new Path2D(); let any = false; for (const f of this.L[name]?.f || []) if (f.type === 3 && keep(f.p)) { any = true; for (const r of f.rings) { P.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) P.lineTo(r[i], r[i + 1]); P.closePath(); } } return any ? P : null; }
  get water() { return this._w === undefined ? this._w = this.poly('water', p => p.class !== 'swimming_pool' && !p.intermittent) : this._w; }
  get sea() { return this._s === undefined ? this._s = this.poly('water', p => p.class === 'ocean') : this._s; }
  get wood() { return this._t === undefined ? this._t = this.poly('landcover', p => p.class === 'wood' || p.subclass === 'forest') : this._t; }
  get farm() { return this._f === undefined ? this._f = this.poly('landcover', p => p.class === 'farmland') : this._f; }
  get apron() { return this._a === undefined ? this._a = this.poly('aeroway', () => true) : this._a; }
  get lines() { // roads merged by width and rank
    if (this._l) return this._l; const G = new Map(), add = (key, w, rank, f) => { let g = G.get(key); if (!g) G.set(key, g = { w, rank, path: new Path2D(), key }); for (const r of f.rings) { g.path.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) g.path.lineTo(r[i], r[i + 1]); } };
    for (const f of this.L.transportation?.f || []) { if (f.type !== 2 || f.p.brunnel === 'tunnel') continue; const c = f.p.class; if (c === 'rail' || c === 'transit') { if (c === 'rail') add('rail', 3, -3, f); continue; } const q = ROAD[(c || '').replace('_construction', '')]; if (!q) continue; const dirt = f.p.surface === 'unpaved' && q[1] < 3; add(c + (f.p.ramp ? 'r' : '') + (dirt ? 'd' : ''), f.p.ramp ? 6 : q[0], dirt ? -1 : q[1], f); }
    for (const f of this.L.aeroway?.f || []) if (f.type === 2) add('aw' + f.p.class, f.p.class === 'runway' ? 45 : 18, 6, f);
    const S = this.streams = []; const R = { river: 14, canal: 9, stream: 2.5, ditch: 1.6, drain: 1.6 }; const W = new Map(); for (const f of this.L.waterway?.f || []) { if (f.type !== 2 || f.p.intermittent || f.p.brunnel === 'tunnel') continue; const w = R[f.p.class]; if (!w) continue; let g = W.get(w); if (!g) { W.set(w, g = { w, path: new Path2D() }); S.push(g); } for (const r of f.rings) { g.path.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) g.path.lineTo(r[i], r[i + 1]); } }
    return this._l = [...G.values()].sort((a, b) => a.rank - b.rank);
  }
}
const N = 257;
/** Paints one chunk. aff(tile) -> [a,b,c,d,e,f] tile units to texels. Returns ink (roads, colours) and mask (r paved, g water, b wood) */
export function paint(tiles, aff, texel, lat) {
  const ink = new OffscreenCanvas(N, N), mk = new OffscreenCanvas(N, N), I = ink.getContext('2d', { willReadFrequently: true }), K = mk.getContext('2d', { willReadFrequently: true }); K.fillStyle = '#000'; K.fillRect(0, 0, N, N); I.lineCap = K.lineCap = 'round'; I.lineJoin = K.lineJoin = 'round';
  for (const t of tiles) { const m = aff(t); I.setTransform(...m); K.setTransform(...m); // stay inside this tile, neighbours paint their own share
    for (const g of [I, K]) { g.save(); g.beginPath(); g.rect(-2, -2, 4100, 4100); g.clip(); }
    const u = 1 / t.mpu(lat), px = texel * u; // tile units per metre, per texel
    if (t.wood) { K.fillStyle = '#00f'; K.fill(t.wood, 'evenodd'); } if (t.farm) { K.fillStyle = '#004'; K.fill(t.farm, 'evenodd'); }
    if (t.water) { K.fillStyle = '#0f0'; K.fill(t.water, 'nonzero'); } const L = t.lines; if (texel < 40) for (const s of t.streams) { if (s.w < texel * .3) continue; K.strokeStyle = '#0f0'; K.lineWidth = s.w * u; K.stroke(s.path); }
    if (texel < 14) { const sty = r => r === 6 ? '#6d6c6a' : r >= 4 ? '#5b5b5c' : r >= 1 ? '#626160' : r === 0 ? '#74716c' : r === -1 ? '#93805f' : r === -2 ? '#978b74' : '#6b5f55';
      if (t.apron) { I.fillStyle = '#7b7a77'; I.fill(t.apron, 'evenodd'); K.fillStyle = '#f00'; K.fill(t.apron, 'evenodd'); }
      if (texel < 2.6) for (const g of L) if (g.rank >= 1 && g.rank < 5) { I.strokeStyle = '#8d8981'; I.lineWidth = (g.w + 4.4) * u; I.stroke(g.path); K.strokeStyle = '#f00'; K.lineWidth = (g.w + 4.4) * u; K.stroke(g.path); } // pavements
      for (const g of L) { const w = Math.max(g.w * u, g.rank >= 1 ? px * .9 : 0); if (w < px * .4) continue; I.globalAlpha = Math.min(1, g.w / texel * .9 + .1); I.strokeStyle = sty(g.rank); I.lineWidth = w; I.stroke(g.path); I.globalAlpha = 1; K.strokeStyle = g.rank < -1 ? '#a00' : '#f00'; K.lineWidth = w; K.stroke(g.path); }
      if (texel < 1.3) for (const g of L) { if (g.rank === -3) { I.strokeStyle = '#a7a29b'; I.lineWidth = 1.75 * u; I.stroke(g.path); I.strokeStyle = '#5f554c'; I.lineWidth = 1.35 * u; I.stroke(g.path); } if (g.rank >= 2) { I.lineCap = 'butt'; I.strokeStyle = 'rgba(225,223,214,.8)'; I.lineWidth = Math.max(.28 * u, px * .55); I.setLineDash([(g.rank === 6 ? 30 : 4) * u, (g.rank === 6 ? 20 : 7) * u]); I.stroke(g.path); I.setLineDash([]); I.lineCap = 'round'; } } }
    I.restore(); K.restore(); }
  return { ink: I.getImageData(0, 0, N, N).data, mask: K.getImageData(0, 0, N, N).data };
}
const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; const v = parseInt(m[1], 16); return [v >> 16, v >> 8 & 255, v & 255]; };
/** Real footprints -> one mesh. place(tile, x, y) -> [e, n] metres in a local plane, or null when outside the chunk's own share.
 *  ground(e, n) -> [x, y, z] chunk-relative position. up: local up. Vertex: pos f32x3, normal i8x4, colour u8x4 (a: 0 wall, 255 roof), uv f32x2 */
export function buildings(tiles, own, toEN, at, basis, style, seedOf) {
  const V = [], I = []; let count = 0; const [E, Nn, U] = basis;
  for (const t of tiles) for (const f of t.L.building?.f || []) {
    if (f.type !== 3 || f.p.hide_3d) continue; let outer = null, holes = []; const flush = () => { if (outer) one(t, outer, holes, f.p); outer = null; holes = []; };
    for (const r of f.rings) { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += (r[j] - r[i]) * (r[i + 1] + r[j + 1]); if (a > 0 === true) { flush(); outer = r; } else if (outer) holes.push(r); else outer = r; } flush();
  }
  function one(t, ring, holes, pr) {
    let cx = 0, cy = 0; const n0 = ring.length / 2; for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cy += ring[i + 1]; } cx /= n0; cy /= n0; if (cx < 0 || cy < 0 || cx >= 4096 || cy >= 4096 || !own(t, cx, cy)) return; if (V.length > 9e6) return;
    const P = []; const rs = [ring, ...holes].map(r => { const o = []; for (let i = 0; i < r.length; i += 2) { const q = toEN(t, r[i], r[i + 1]), l = o[o.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > .25) o.push(q); } if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < .25) o.pop(); return o; }).filter(r => r.length > 2); if (!rs.length) return;
    const R = rs[0]; let area = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) area += R[j][0] * R[i][1] - R[i][0] * R[j][1]; if (area < 0) { R.reverse(); area = -area; } area /= 2; if (area < 6) return; for (const h of rs.slice(1)) { let a = 0; for (let i = 0, j = h.length - 1; i < h.length; j = i++) a += h[j][0] * h[i][1] - h[i][0] * h[j][1]; if (a > 0) h.reverse(); }
    const sd = hash(Math.round(cx), Math.round(cy), t.x, t.y), rn = k => (hash(sd, k) & 0xffff) / 65536; let H = +pr.render_height || 0, m = +pr.render_min_height || 0; if (!H || H === 5) H = area < 45 ? 2.8 : area < 260 ? 3.2 * Math.max(1, Math.round(style.storeys[0] + rn(1) * 1.2)) + .6 : 3.3 * Math.max(1, Math.round((style.storeys[0] + style.storeys[1]) / 2 + rn(1) * 2 - .6)); if (H - m < 1) H = m + 2.5;
    let lo = 1e9; const c0 = at(R[0][0], R[0][1]); const base = R.map(q => { const g = at(q[0], q[1]); const h = (g[0] - c0[0]) * U[0] + (g[1] - c0[1]) * U[1] + (g[2] - c0[2]) * U[2]; if (h < lo) lo = h; return g; }); const flat = (e, n) => { const g = at(e, n), h = (g[0] - c0[0]) * U[0] + (g[1] - c0[1]) * U[1] + (g[2] - c0[2]) * U[2]; return [g[0] - U[0] * (h - lo), g[1] - U[1] * (h - lo), g[2] - U[2] * (h - lo)]; };
    const lift = (g, z) => [g[0] + U[0] * z, g[1] + U[1] * z, g[2] + U[2] * z], toB = c => c.map(v => Math.pow(clamp(v, 0, 1), 1 / 2.2) * 255), wc = hex(pr.colour) || toB(style.walls[sd % style.walls.length]).map(v => v * (.88 + rn(2) * .2)), rc = toB(style.roofs[(sd >>> 8) % style.roofs.length]).map(v => v * (.85 + rn(3) * .25)), big = area > 420 || H > 14, fc = big ? toB([.34, .335, .32]).map(v => v * (.8 + .35 * rn(4))) : rc;
    const v = (p, e, n, z, c, a, u, w) => { V.push(p[0], p[1], p[2], E[0] * e + Nn[0] * n + U[0] * z, E[1] * e + Nn[1] * n + U[1] * z, E[2] * e + Nn[2] * n + U[2] * z, c[0], c[1], c[2], a, u, w); return V.length / 12 - 1; };
    const gable = !m && !big && R.length === 4 && rs.length === 1 && rn(5) < style.gable && H < 13, rise = gable ? Math.min(3.4, Math.sqrt(area) * .26) : 0, z0 = m ? m : -1.5, z1 = H - (gable ? rise * .8 : 0);
    for (const r of rs) { let run = 0; const g = r.map(q => flat(q[0], q[1])); for (let i = 0; i < r.length; i++) { const j = (i + 1) % r.length, dx = r[j][0] - r[i][0], dy = r[j][1] - r[i][1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, a = v(lift(g[i], z0), nx, ny, 0, wc, 0, run, z0), b = v(lift(g[j], z0), nx, ny, 0, wc, 0, run + l, z0), c = v(lift(g[j], z1), nx, ny, 0, wc, 0, run + l, z1), d = v(lift(g[i], z1), nx, ny, 0, wc, 0, run, z1); I.push(a, b, c, a, c, d); run += l; } }
    if (gable) { const L01 = Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]), L12 = Math.hypot(R[2][0] - R[1][0], R[2][1] - R[1][1]), k = L01 >= L12 ? 0 : 1, q = i => R[(i + k) % 4], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], M1 = mid(q(1), q(2)), M0 = mid(q(3), q(0)), T = z1 + rise, G = p => flat(p[0], p[1]); const slope = (a, b, c, d) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l * .5, ny = -dx / l * .5, i0 = v(lift(G(a), z1), nx, ny, .86, rc, 255, 0, 0), i1 = v(lift(G(b), z1), nx, ny, .86, rc, 255, l, 0), i2 = v(lift(G(c), T), nx, ny, .86, rc, 255, l, 4), i3 = v(lift(G(d), T), nx, ny, .86, rc, 255, 0, 4); I.push(i0, i1, i2, i0, i2, i3); }; slope(q(0), q(1), M1, M0); slope(q(2), q(3), M0, M1); const end = (a, b, c) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l; I.push(v(lift(G(a), z1), nx, ny, 0, wc, 0, 0, 100), v(lift(G(b), z1), nx, ny, 0, wc, 0, l, 100), v(lift(G(c), T), nx, ny, 0, wc, 0, l / 2, 100)); }; end(q(1), q(2), M1); end(q(3), q(0), M0); }
    else { const F = [], hs = []; rs.forEach((r, i) => { if (i) hs.push(F.length / 2); for (const q of r) F.push(q[0], q[1]); }); const tr = earcut(F, hs.length ? hs : null), b0 = V.length / 12; for (let i = 0; i < F.length; i += 2) v(lift(flat(F[i], F[i + 1]), H), 0, 0, 1, fc, 255, F[i], F[i + 1]); for (let i = 0; i < tr.length; i += 3) I.push(b0 + tr[i], b0 + tr[i + 2], b0 + tr[i + 1]); }
    count++;
  }
  if (!count) return null; const n = V.length / 12, buf = new ArrayBuffer(n * 28), F = new Float32Array(buf), B = new Int8Array(buf), C = new Uint8Array(buf); for (let i = 0; i < n; i++) { const s = i * 12, f = i * 7, b = i * 28; F[f] = V[s]; F[f + 1] = V[s + 1]; F[f + 2] = V[s + 2]; for (let k = 0; k < 3; k++) { B[b + 12 + k] = clamp(V[s + 3 + k], -1, 1) * 127; C[b + 16 + k] = clamp(V[s + 6 + k], 0, 255); } C[b + 19] = V[s + 9]; F[f + 5] = V[s + 10]; F[f + 6] = V[s + 11]; } return { v: buf, i: new Uint32Array(I), count };
}
