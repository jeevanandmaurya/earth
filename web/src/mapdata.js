// OpenStreetMap vector tiles: a small MVT reader, canvas painter for roads and water, and building meshes.
import { hash, RAD, clamp } from './math.js'; import { Builder } from './house.js';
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
  /** single roads for street-level work: [{p: tile units, s: metres along, w, rank, oneway, dirt, bridge, id}] */
  get roads() {
    if (this._r) return this._r; const R = this._r = [], u = this.mpu(Math.atan(Math.sinh(Math.PI * (1 - 2 * (this.y + .5) / this.n))) / RAD); let k = 0;
    for (const f of this.L.transportation?.f || []) { k++; if (f.type !== 2 || f.p.brunnel === 'tunnel') continue; const c = (f.p.class || '').replace('_construction', ''), q = ROAD[c]; if (!q || c === 'pier') continue; const dirt = f.p.surface === 'unpaved' && q[1] < 3 || q[1] < 0;
      for (const p of f.rings) { if (p.length < 4) continue; const s = [0]; for (let i = 2; i < p.length; i += 2) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) * u); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } R.push({ p, s, box: [x0, y0, x1, y1], w: f.p.ramp ? 6 : q[0], rank: q[1], oneway: +f.p.oneway || 0, ramp: !!f.p.ramp, dirt, bridge: f.p.brunnel === 'bridge', id: hash(this.x, this.y, k, R.length) }); } }
    return R; }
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
export function paint(tiles, aff, texel, lat, kit) {
  const wide = kit?.road.wide || 1, pave = kit ? kit.pavement.width_m * 2 + .4 : 4.4, tone = kit?.road.tone || '#626160', dirt = kit?.road.dirt || '#93805f';
  const ink = new OffscreenCanvas(N, N), mk = new OffscreenCanvas(N, N), I = ink.getContext('2d', { willReadFrequently: true }), K = mk.getContext('2d', { willReadFrequently: true }); K.fillStyle = '#000'; K.fillRect(0, 0, N, N); I.lineCap = K.lineCap = 'round'; I.lineJoin = K.lineJoin = 'round';
  for (const t of tiles) { const m = aff(t); I.setTransform(...m); K.setTransform(...m); // stay inside this tile, neighbours paint their own share
    for (const g of [I, K]) { g.save(); g.beginPath(); g.rect(-2, -2, 4100, 4100); g.clip(); }
    const u = 1 / t.mpu(lat), px = texel * u; // tile units per metre, per texel
    if (t.wood) { K.fillStyle = '#00f'; K.fill(t.wood, 'evenodd'); } if (t.farm) { K.fillStyle = '#004'; K.fill(t.farm, 'evenodd'); }
    if (t.water) { K.fillStyle = '#0f0'; K.fill(t.water, 'nonzero'); } const L = t.lines; if (texel < 40) for (const s of t.streams) { if (s.w < texel * .3) continue; K.strokeStyle = '#0f0'; K.lineWidth = s.w * u; K.stroke(s.path); }
    if (texel < 14) { const sty = r => r === 6 ? '#6d6c6a' : r >= 0 ? tone : r === -1 || r === -2 ? dirt : '#6b5f55';
      if (t.apron) { I.fillStyle = '#7b7a77'; I.fill(t.apron, 'evenodd'); K.fillStyle = '#f00'; K.fill(t.apron, 'evenodd'); }
      if (texel < 2.6 && pave > 1) for (const g of L) if (g.rank >= 1 && g.rank < 5) { I.strokeStyle = kit?.pavement.tone || '#8d8981'; I.lineWidth = (g.w * wide + pave) * u; I.stroke(g.path); K.strokeStyle = '#f00'; K.lineWidth = (g.w * wide + pave) * u; K.stroke(g.path); } // pavements
      for (const g of L) { const w = Math.max(g.w * (g.rank >= 0 && g.rank < 6 ? wide : 1) * u, g.rank >= 1 ? px * .9 : 0); if (w < px * .4) continue; I.globalAlpha = Math.min(1, g.w / texel * .9 + .1); I.strokeStyle = sty(g.rank); I.lineWidth = w; I.stroke(g.path); I.globalAlpha = 1; K.strokeStyle = g.rank < -1 ? '#a00' : '#f00'; K.lineWidth = w; K.stroke(g.path); }
      if (texel < 1.3) for (const g of L) { if (g.rank === -3) { I.strokeStyle = '#a7a29b'; I.lineWidth = 1.75 * u; I.stroke(g.path); I.strokeStyle = '#5f554c'; I.lineWidth = 1.35 * u; I.stroke(g.path); } if (g.rank === 6) { I.lineCap = 'butt'; I.strokeStyle = 'rgba(225,223,214,.8)'; I.lineWidth = Math.max(.28 * u, px * .55); I.setLineDash([30 * u, 20 * u]); I.stroke(g.path); I.setLineDash([]); I.lineCap = 'round'; } } }
    I.restore(); K.restore(); }
  return { ink: I.getImageData(0, 0, N, N).data, mask: K.getImageData(0, 0, N, N).data };
}
const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; const v = parseInt(m[1], 16); return [v >> 16, v >> 8 & 255, v & 255]; };
/** outlines of the buildings in some tiles: calls f(tile, outer, holes, properties, x, y) with the centre in tile units */
export function outlines(tiles, f) {
  for (const t of tiles) for (const b of t.L.building?.f || []) { if (b.type !== 3 || b.p.hide_3d) continue; let outer = null, holes = []; const flush = () => { if (outer) { let x = 0, y = 0; const n = outer.length / 2; for (let i = 0; i < outer.length; i += 2) { x += outer[i]; y += outer[i + 1]; } f(t, outer, holes, b.p, x / n, y / n); } outer = null; holes = []; };
    for (const r of b.rings) { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += (r[j] - r[i]) * (r[i + 1] + r[j + 1]); if (a > 0) { flush(); outer = r; } else if (outer) holes.push(r); else outer = r; } flush(); }
}
/** Real footprints -> one mesh plus the props fixed to them. own(tile, x, y) says whether this chunk builds it; toEN -> metres in the chunk's plane;
 *  front(e, n) -> nearest street. Vertex, 32 bytes: position f32x3, normal i8x4, colour u8x4 (a: 0 wall, 255 roof), uv f32x2, style u8x4 */
export function buildings(tiles, own, toEN, at, basis, kit, props, front, south) {
  const B = new Builder(basis, at, kit, props); B.south = south; B.bays = kit.bays;
  outlines(tiles, (t, outer, holes, p, x, y) => {
    if (x < 0 || y < 0 || x >= 4096 || y >= 4096 || !own(t, x, y) || B.n > 9e5) return;
    const rs = [outer, ...holes].map(r => { const o = []; for (let i = 0; i < r.length; i += 2) { const q = toEN(t, r[i], r[i + 1]), l = o[o.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > .25) o.push(q); } if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < .25) o.pop(); return o; }).filter(r => r.length > 2); if (!rs.length) return;
    const turn = (r, s) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; if (a * s < 0) r.reverse(); }; turn(rs[0], 1); for (const h of rs.slice(1)) turn(h, -1);
    const H = +p.render_height || 0, c = toEN(t, x, y); B.add({ R: rs[0], holes: rs.slice(1), H: H === 5 ? 0 : H, m: +p.render_min_height || 0, sd: hash(Math.round(x), Math.round(y), t.x, t.y), colour: hex(p.colour), front: front?.(c[0], c[1]), core: 0 }); });
  return B.done();
}
