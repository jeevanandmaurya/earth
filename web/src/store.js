// The app's own map files, kept on the device after the first visit. Nothing is ever fetched from another site.
const NAME = 'earth-maps-1';
export class Store {
  constructor() { this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(NAME).catch(() => null); }
  /** cache-first fetch of a file on this site; throws when it is missing */
  async get(url, ms = 60000) {
    const c = await this.box; if (c) { const r = await c.match(url).catch(() => null); if (r) return r; }
    const r = await fetch(url, { signal: AbortSignal.timeout(ms), mode: 'same-origin' }); if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status });
    if (c) c.put(url, r.clone()).catch(() => { /* full or private mode */ }); return r;
  }
}
/** earlier versions streamed map tiles and kept up to 800 MB of them: give that space back */
export const tidy = async build => { if (typeof caches === 'undefined') return; try { await caches.delete('earth-tiles-1'); const c = await caches.open(NAME); for (const k of await c.keys()) if (!k.url.endsWith('v=' + build)) await c.delete(k); } catch { /* private mode */ } }; // and the files of older builds
