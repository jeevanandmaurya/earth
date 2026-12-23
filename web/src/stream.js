// Streams real tiles (height, imagery, map) with a persistent on-device cache. Runs inside the chunk workers.
import { RAD, clamp } from './math.js';
export const mercX = lon => (lon + 180) / 360, mercY = lat => { const s = Math.sin(clamp(lat, -85.05, 85.05) * RAD); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const NAME = 'earth-tiles-1';
/** cache-first fetch. Returns a Response-like {ok, blob(), arrayBuffer()} or throws. */
export class Store {
  constructor(mb) { this.limit = mb * 1048576; this.puts = 0; this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(NAME).catch(() => null); this.hits = 0; this.miss = 0; this.line = []; this.busy = 0; this.took = 0; this.hosts = {}; }
  /** Network line, newest request first: what the camera needs now overtakes what it flew past. Old requests fall off the end. */
  net(url, ms) { return new Promise((ok, no) => { this.line.push([url, ms, ok, no]); if (this.line.length > 160) this.dropped = (this.dropped || 0) + 1, this.line.shift()[3](Object.assign(Error('dropped'), { dropped: true })); this.run(); }); }
  run() { while (this.busy < 14 && this.line.length) { const [url, ms, ok, no] = this.line.pop(); this.busy++; const t0 = performance.now(), H = this.hosts[url.split('/')[2]] ||= [0, 0, 0]; fetch(url, { signal: AbortSignal.timeout(ms), mode: 'cors', credentials: 'omit' }).then(r => { H[0]++; ok(r); }, e => { H[2]++; no(e); }).finally(() => { const d = performance.now() - t0; this.took += d; H[1] += Math.round(d); this.busy--; this.run(); }); } }
  async get(url, ms = 12000) {
    const c = await this.box; if (c) { const r = await c.match(url).catch(() => null); if (r) { this.hits++; return r; } }
    const r = await this.net(url, ms); if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); this.miss++;
    if (c) { c.put(url, r.clone()).catch(() => { this.box = this.trim(c, .5).then(() => c); }); if (++this.puts % 150 === 0) this.trim(c); } return r;
  }
  async trim(c, keep = .8) { try { const e = await navigator.storage?.estimate?.(); if (keep === .8 && (!e || e.usage < Math.min(this.limit, e.quota * .6))) return; const k = await c.keys(); for (const q of k.slice(0, Math.ceil(k.length * (1 - keep)))) await c.delete(q); } catch { /* private mode */ } }
}
const LN = Float32Array.from({ length: 256 }, (_, i) => Math.log(Math.max(i, 3) / 255));
/** in-place colour correction of an RGBA tile */
export function tone(d, t) {
  if (!t) return d; const [A, B, C] = t.fit, [k0, k1] = t.keep, s = t.saturation;
  for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], R = LN[r], G = LN[g], U = LN[b]; let q = clamp((Math.max(r, g, b) - k0) / (k1 - k0), 0, 1); q = q * q * (3 - 2 * q);
    const x = 255 * Math.exp(A[0] + A[1] * R + A[2] * G + A[3] * U), y = 255 * Math.exp(B[0] + B[1] * R + B[2] * G + B[3] * U), z = 255 * Math.exp(C[0] + C[1] * R + C[2] * G + C[3] * U), l = (x + y + z) / 3;
    d[i] = (l + (x - l) * s) * (1 - q) + r * q; d[i + 1] = (l + (y - l) * s) * (1 - q) + g * q; d[i + 2] = (l + (z - l) * s) * (1 - q) + b * q; } return d;
}
export class Stream {
  constructor(src) { this.src = src; this.store = new Store(src.cache_mb); this.mem = new Map(); this.done = new Map(); this.down = {}; this.cv = {}; this.areas = Object.values(src.imagery_regional || {}).map(r => ({ ...r, boxes: r.rings.map(q => [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]) })); }
  /** the national imagery that covers a point, if any */
  area(lon, lat) { for (const r of this.areas) for (let k = 0; k < r.rings.length; k++) { const b = r.boxes[k]; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue; const q = r.rings[k]; let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > lat) !== (q[j][1] > lat) && lon < (q[j][0] - q[i][0]) * (lat - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; if (c) return r; } return null; }
  /** best zoom to ask for: what is wanted, limited by what exists at this place */
  zooms(want, lon, lat, mx, my, late = []) {
    const s = this.src, f = s.terrain_fine, r = this.area(lon, lat); let height = Math.min(want, s.terrain.max_zoom);
    if (f && !this.off('fine')) { const g = f.global_zoom + 1; height = Math.min(want, g); if (want > g) { const n = 2 ** g, p = this.tile('fine', g, Math.floor(mx * n), Math.floor(my * n)), v = this.peek('fine', g, Math.floor(mx * n), Math.floor(my * n)); if (v === undefined) late.push(p); else if (v) height = Math.min(want, f.max_zoom + 1); } }
    return { height, image: Math.min(want + 1, r ? r.max_zoom : s.imagery.max_zoom), area: r && want + 1 >= r.min_zoom ? r : null };
  }
  off(kind) { const d = this.down[kind]; return !!(d && d.n >= 5 && performance.now() < d.until); }
  /** a tile that is already here: data, null (does not exist) or undefined (not here yet) */
  peek(kind, z, x, y) { const n = 2 ** z; return this.done.get(`${kind}/${z}/${((x % n) + n) % n}/${y}`); }
  forget(k) { this.mem.delete(k); this.done.delete(k); }
  async templates() { if (this.vec) return this.vec; return this.vec = (async () => { const key = 'earth-vector-url'; try { const r = await fetch(this.src.vector.tilejson, { signal: AbortSignal.timeout(9000) }), j = await r.json(); return j.tiles[0]; } catch { this.vec = null; return null; } })(); }
  /** decoded tile or null; remembers failures so a dead server does not stall the planet */
  tile(kind, z, x, y) {
    const n = 2 ** z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return Promise.resolve(null); const k = `${kind}/${z}/${x}/${y}`; let t = this.mem.get(k); if (t) { this.mem.delete(k); this.mem.set(k, t); return t; }
    if (this.off(kind)) return Promise.resolve(null);
    t = this.load(kind, z, x, y)
      .then(v => { this.down[kind] = null; return v; }, e => { if (e.status === 404 || e.status === 403) return null; if (e.dropped) { this.mem.delete(k); return undefined; } const f = this.down[kind] ||= { n: 0 }; f.n++; f.why = String(e.message).slice(0, 60); f.until = performance.now() + 15000; this.mem.delete(k); this.failed = (this.failed || 0) + 1; return undefined; }).then(v => { if (v !== undefined && this.mem.has(k)) this.done.set(k, v); return v; });
    this.mem.set(k, t); if (this.mem.size > 190) this.forget(this.mem.keys().next().value); if (kind === 'vector' || kind === 'fine') { const v = [...this.mem.keys()].filter(q => q[0] === kind[0]); if (v.length > (kind === 'fine' ? 24 : 16)) this.forget(v[0]); } return t;
  }
  async pixels(url, size = 256) { const r = await this.store.get(url), im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), g = (this.cv[size] ||= new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })); g.clearRect(0, 0, size, size); g.drawImage(im, 0, 0, size, size); im.close(); return g.getImageData(0, 0, size, size).data; }
  /** a quarter (or smaller part) of an ancestor tile, enlarged */
  async enlarge(kind, z, x, y, top) { const k = z - top, t = await this.tile(kind, top, x >> k, y >> k); return t && this.zoomIn(t, x, y, k); }
  zoomIn(t, x, y, k) { const m = 1 << k; const ch = t.length / 65536, o = new t.constructor(t.length), ox = (x & (m - 1)) * 256 / m, oy = (y & (m - 1)) * 256 / m; for (let j = 0, i = 0; j < 256; j++) { const Y = Math.min(254.999, Math.max(0, oy + (j + .5) / m - .5)), b = Y | 0, v = Y - b; for (let q = 0; q < 256; q++) { const X = Math.min(254.999, Math.max(0, ox + (q + .5) / m - .5)), a = X | 0, u = X - a, p = (b * 256 + a) * ch; for (let c = 0; c < ch; c++, i++) o[i] = (t[p + c] * (1 - u) + t[p + ch + c] * u) * (1 - v) + (t[p + 256 * ch + c] * (1 - u) + t[p + 257 * ch + c] * u) * v; } } return o; }
  /** the global satellite mosaic, brought to the brightness and colour of survey photos (sources.yaml: imagery.tone) */
  async satellite(z, x, y) { const s = this.src.imagery; if (z > s.max_zoom) return this.enlarge('satellite', z, x, y, s.max_zoom); return tone(await this.pixels(s.url.replace('{z}', z).replace('{x}', x).replace('{y}', y)), s.tone); }
  async image(z, x, y) {
    const n = 2 ** z, lon = (x + .5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / n))) / RAD, r = z >= 13 && this.area(lon, lat), base = () => this.satellite(z, x, y);
    if (!r || z < r.min_zoom || (this.down[r.id]?.n >= 6 && performance.now() < this.down[r.id].until)) return base(); if (z > r.max_zoom) return this.enlarge('imagery', z, x, y, r.max_zoom);
    let p; try { p = await this.pixels(r.url.replace('{z}', z).replace('{x}', x).replace('{-y}', n - 1 - y).replace('{y}', y)); this.down[r.id] = null; } catch (e) { if (!e.status || e.status >= 500 || e.status === 429) { const f = this.down[r.id] ||= { n: 0 }; f.n++; f.until = performance.now() + 60000; } return base(); }
    let blank = 0; const void_ = i => p[i + 3] < 128 || (p[i] > 252 && p[i + 1] > 252 && p[i + 2] > 252) || p[i] + p[i + 1] + p[i + 2] < 3; for (let i = 0; i < p.length; i += 64) if (void_(i)) blank++; if (blank < 60) return p; // national maps stop at the border: fill the rest from the global mosaic
    const b = await base(); if (b) for (let i = 0; i < p.length; i += 4) if (void_(i)) { p[i] = b[i]; p[i + 1] = b[i + 1]; p[i + 2] = b[i + 2]; p[i + 3] = 255; } return p;
  }
  async height(z, x, y) {
    const f = this.src.terrain_fine, dec = (p, n) => { const h = new Float32Array(n * n); for (let i = 0; i < h.length; i++) h[i] = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768; return h; };
    if (f && z > 0) { const t = z - 1 <= f.max_zoom ? await this.tile('fine', z - 1, x >> 1, y >> 1) : null; if (t) { const o = new Float32Array(65536), ox = (x & 1) * 256, oy = (y & 1) * 256; for (let j = 0; j < 256; j++) o.set(t.subarray((oy + j) * 512 + ox, (oy + j) * 512 + ox + 256), j * 256); return o; } if (z - 1 > f.global_zoom) return this.enlarge('terrain', z, x, y, z - 1); }
    if (z > this.src.terrain.max_zoom) return this.enlarge('terrain', z, x, y, this.src.terrain.max_zoom); return dec(await this.pixels(this.src.terrain.url.replace('{z}', z).replace('{x}', x).replace('{y}', y)), 256);
  }
  async load(kind, z, x, y) {
    if (kind === 'imagery') return this.image(z, x, y); if (kind === 'satellite') return this.satellite(z, x, y); if (kind === 'terrain') return this.height(z, x, y);
    if (kind === 'fine') { const p = await this.pixels(this.src.terrain_fine.url.replace('{z}', z).replace('{x}', x).replace('{y}', y), 512), h = new Float32Array(262144); for (let i = 0; i < h.length; i++) h[i] = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768; return h; }
    const u = await this.templates(); if (!u) throw Error('no source'); const r = await this.store.get(u.replace('{z}', z).replace('{x}', x).replace('{y}', y)); const { MapTile } = await import('./mapdata.js'); return new MapTile(new Uint8Array(await r.arrayBuffer()), z, x, y);
  }
  /** stitch every tile under a mercator box into one raster. Missing tiles make it null. */
  async mosaic(kind, z, x0, y0, x1, y1, late = []) {
    const n = 2 ** z, a = Math.floor(x0 * n - .02), b = Math.floor(y0 * n - .02), c = Math.floor(x1 * n + .02), d = Math.floor(y1 * n + .02), w = c - a + 1, h = d - b + 1; if (w * h > 20) return null; const N = n, ts = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = this.tile(kind, z, a + i, b + j); let v = this.peek(kind, z, a + i, b + j);
      if (v === undefined && !this.off(kind)) { late.push(p); if (kind === 'vector') return null; const X = (((a + i) % N) + N) % N, Y = b + j; if (Y >= 0 && Y < N) for (let k = 1; k <= 7 && z - k >= 6 && !v; k++) { const u = this.peek(kind, z - k, X >> k, Y >> k); if (u) v = this.zoomIn(u, X, Y, k); } if (v === undefined) v = null; }
      ts.push(v ?? null); }
    const T = ts; if (T.some(t => !t)) return null;
    if (kind === 'vector') return T; const W = w * 256, H = h * 256, ch = kind === 'imagery' ? 4 : 1, o = ch === 4 ? new Uint8ClampedArray(W * H * 4) : new Float32Array(W * H); T.forEach((t, k) => { const ox = (k % w) * 256, oy = (k / w | 0) * 256; for (let r = 0; r < 256; r++) o.set(t.subarray(r * 256 * ch, (r + 1) * 256 * ch), ((oy + r) * W + ox) * ch); }); return { d: o, w: W, h: H, a, b, s: n * 256, z };
  }
}
