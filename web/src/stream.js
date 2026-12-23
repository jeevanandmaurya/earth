// Streams real tiles (height, imagery, map) with a persistent on-device cache. Runs inside the chunk workers.
import { RAD, clamp } from './math.js';
export const mercX = lon => (lon + 180) / 360, mercY = lat => { const s = Math.sin(clamp(lat, -85.05, 85.05) * RAD); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const NAME = 'earth-tiles-1';
/** cache-first fetch. Returns a Response-like {ok, blob(), arrayBuffer()} or throws. */
export class Store {
  constructor(mb) { this.limit = mb * 1048576; this.puts = 0; this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(NAME).catch(() => null); this.hits = 0; this.miss = 0; }
  async get(url, ms = 12000) {
    const c = await this.box; if (c) { const r = await c.match(url).catch(() => null); if (r) { this.hits++; return r; } }
    const r = await fetch(url, { signal: AbortSignal.timeout(ms), mode: 'cors', credentials: 'omit' }); if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); this.miss++;
    if (c) { c.put(url, r.clone()).catch(() => { this.box = this.trim(c, .5).then(() => c); }); if (++this.puts % 150 === 0) this.trim(c); } return r;
  }
  async trim(c, keep = .8) { try { const e = await navigator.storage?.estimate?.(); if (keep === .8 && (!e || e.usage < Math.min(this.limit, e.quota * .6))) return; const k = await c.keys(); for (const q of k.slice(0, Math.ceil(k.length * (1 - keep)))) await c.delete(q); } catch { /* private mode */ } }
}
export class Stream {
  constructor(src) { this.src = src; this.store = new Store(src.cache_mb); this.mem = new Map(); this.down = {}; this.cv = {}; }
  async templates() { if (this.vec) return this.vec; return this.vec = (async () => { const key = 'earth-vector-url'; try { const r = await fetch(this.src.vector.tilejson, { signal: AbortSignal.timeout(9000) }), j = await r.json(); return j.tiles[0]; } catch { this.vec = null; return null; } })(); }
  /** decoded tile or null; remembers failures so a dead server does not stall the planet */
  tile(kind, z, x, y) {
    const n = 2 ** z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return Promise.resolve(null); const k = `${kind}/${z}/${x}/${y}`; let t = this.mem.get(k); if (t) { this.mem.delete(k); this.mem.set(k, t); return t; }
    const d = this.down[kind]; if (d && d.n >= 5 && performance.now() < d.until) return Promise.resolve(null);
    t = this.load(kind, z, x, y).then(v => { this.down[kind] = null; return v; }).catch(e => { if (e.status === 404 || e.status === 403) return null; const f = this.down[kind] ||= { n: 0 }; f.n++; f.until = performance.now() + 15000; this.mem.delete(k); this.failed = (this.failed || 0) + 1; return undefined; });
    this.mem.set(k, t); if (this.mem.size > 170) this.mem.delete(this.mem.keys().next().value); if (kind === 'vector') { const v = [...this.mem.keys()].filter(q => q[0] === 'v'); if (v.length > 12) this.mem.delete(v[0]); } return t;
  }
  async load(kind, z, x, y) {
    const u = kind === 'vector' ? await this.templates() : this.src[kind].url; if (!u) throw Error('no source'); const r = await this.store.get(u.replace('{z}', z).replace('{x}', x).replace('{y}', y));
    if (kind === 'vector') { const { MapTile } = await import('./mapdata.js'); return new MapTile(new Uint8Array(await r.arrayBuffer()), z, x, y); }
    const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), g = (this.cv[kind] ||= new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true })); g.clearRect(0, 0, 256, 256); g.drawImage(im, 0, 0, 256, 256); im.close(); const p = g.getImageData(0, 0, 256, 256).data; if (kind === 'imagery') return p;
    const h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768; return h;
  }
  /** stitch every tile under a mercator box into one raster. Missing tiles make it null. */
  async mosaic(kind, z, x0, y0, x1, y1) {
    const n = 2 ** z, a = Math.floor(x0 * n - .02), b = Math.floor(y0 * n - .02), c = Math.floor(x1 * n + .02), d = Math.floor(y1 * n + .02), w = c - a + 1, h = d - b + 1; if (w * h > 20) return null; const ts = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) ts.push(this.tile(kind, z, a + i, b + j)); const T = await Promise.all(ts); let miss = 0, gone = 0; for (const t of T) { if (!t) miss++; if (t === undefined) gone++; } if (miss) return gone ? undefined : null;
    if (kind === 'vector') return T; const W = w * 256, H = h * 256, ch = kind === 'imagery' ? 4 : 1, o = ch === 4 ? new Uint8ClampedArray(W * H * 4) : new Float32Array(W * H); T.forEach((t, k) => { const ox = (k % w) * 256, oy = (k / w | 0) * 256; for (let r = 0; r < 256; r++) o.set(t.subarray(r * 256 * ch, (r + 1) * 256 * ch), ((oy + r) * W + ox) * ch); }); return { d: o, w: W, h: H, a, b, s: n * 256, z };
  }
}
