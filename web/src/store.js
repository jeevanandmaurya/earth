// The app's own map files, kept on the device after the first visit. Nothing is ever fetched from another site.
const NAME = 'earth-maps-1';
export class Store {
  constructor() { this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(NAME).catch(() => null); }
  /** cache-first fetch of a file on this site; throws when it is missing. fresh: what was kept proved to be unreadable, throw it away and fetch again */
  async get(url, ms = 60000, fresh = false) {
    const c = await this.box; if (c && fresh) await c.delete(url).catch(() => false); else if (c) { const r = await c.match(url).catch(() => null); if (r) return r; }
    const r = await fetch(url, { signal: AbortSignal.timeout(ms), mode: 'same-origin', ...(fresh ? { cache: 'reload' } : {}) }); if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status });
    if (c) c.put(url, r.clone()).catch(() => { /* full or private mode */ }); return r;
  }
}
/** One bundle of finished start-up work (paint.js), kept as it is in the browser's database. A key names the version of the app; anything older is thrown away */
const shelf = () => new Promise((ok, no) => { const r = indexedDB.open('earth-start', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), then = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const recall = async key => { try { return await Promise.race([shelf().then(async d => { try { return await then(d.transaction('a').objectStore('a').get(key)); } finally { d.close(); } }), new Promise(r => setTimeout(r, 1500))]) || null; } catch { return null; /* private mode */ } };
export const keep = async (key, v) => { try { const d = await shelf(), s = d.transaction('a', 'readwrite').objectStore('a'); s.clear(); await then(s.put(v, key)); d.close(); } catch { /* full or private mode: worked out again next time */ } };
/** earlier versions streamed map tiles and kept up to 800 MB of them: give that space back */
export const tidy = async build => { if (typeof caches === 'undefined') return; try { await caches.delete('earth-tiles-1'); const c = await caches.open(NAME); for (const k of await c.keys()) if (!k.url.endsWith('v=' + build)) await c.delete(k); } catch { /* private mode */ } }; // and the files of older builds
