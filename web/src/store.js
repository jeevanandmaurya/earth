// The app's own map files, kept on the device after the first visit. Nothing is ever fetched from another site.
const NAME = 'earth-maps-1';
/** what has come of the files a first visit needs, for the bar on the start page (index.html): share 0..1 of file u */
export const seen = (u, part) => globalThis.earthStart?.got(u.replace(/^.*\/|\?.*$/g, ''), part);
/** a file as it comes in: told to the bar, and given up only when nothing has come for `ms`, however slow the line */
async function load(url, ms, more) {
  const stop = new AbortController(); let t = 0; const wait = () => { clearTimeout(t); t = setTimeout(() => stop.abort(Error('nothing came for ' + ms / 1000 + ' s')), ms); }; wait();
  try { const r = await fetch(url, { mode: 'same-origin', ...more, signal: stop.signal }); if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); const all = +r.headers.get('content-length') || 0, parts = []; let n = 0; if (!r.body) return r; for (const d = r.body.getReader(); ;) { const { done, value } = await d.read(); if (done) break; parts.push(value); n += value.length; wait(); if (all) seen(url, Math.min(.99, n / all)); } return new Response(new Blob(parts), { headers: { 'content-type': r.headers.get('content-type') || '' } }); } finally { clearTimeout(t); }
}
export class Store {
  constructor() { this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(NAME).catch(() => null); }
  /** cache-first fetch of a file on this site; throws when it is missing. fresh: what was kept proved to be unreadable, throw it away and fetch again */
  async get(url, ms = 60000, fresh = false) { if (this.extras) { const u = await this.extras.get(url.replace(/^.*\/assets\/|\?.*$/g, '').replace(/^assets\//, '')); if (u) { seen(url, 1); return new Response(u); } } const r = await this.find(url, Math.min(ms, 30000), fresh); seen(url, 1); return r; }
  async find(url, ms, fresh) {
    const c = await this.box; if (c && fresh) await c.delete(url).catch(() => false); else if (c) { const r = await c.match(url).catch(() => null); if (r) return r; }
    const r = await load(url, ms, fresh ? { cache: 'reload' } : {});
    if (c) c.put(url, r.clone()).catch(() => { /* full or private mode */ }); return r;
  }
}
/** One bundle of finished start-up work (paint.js), kept as it is in the browser's database. A key names the version of the app; anything older is thrown away */
const shelf = () => new Promise((ok, no) => { const r = indexedDB.open('earth-start', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), then = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const recall = async key => { try { return await Promise.race([shelf().then(async d => { try { return await then(d.transaction('a').objectStore('a').get(key)); } finally { d.close(); } }), new Promise(r => setTimeout(r, 1500))]) || null; } catch { return null; /* private mode */ } };
export const keep = async (key, v) => { try { const d = await shelf(), s = d.transaction('a', 'readwrite').objectStore('a'); s.clear(); await then(s.put(v, key)); d.close(); } catch { /* full or private mode: worked out again next time */ } };
/** earlier versions streamed map tiles and kept up to 800 MB of them: give that space back */
export const tidy = async build => { if (typeof caches === 'undefined') return; try { await caches.delete('earth-tiles-1'); const c = await caches.open(NAME); for (const k of await c.keys()) if (!k.url.endsWith('v=' + build)) await c.delete(k); } catch { /* private mode */ } }; // and the files of older builds
