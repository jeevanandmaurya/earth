// Finished ground, kept on the device: going back to a place reads it instead of building it again, also after a reload.
// Every worker appends to its own private files (origin private file system), so there is no lock to wait for, and what
// is in them is known in memory: looking for a chunk that is not there costs nothing. Names start with the version of
// the app, so ground made by older code is never used. Two files take turns: when both are full the older is emptied.
const HOME = 'earth-ground', STEP = 4e7, MAGIC = 0x45415254, TYPES = { Uint8Array, Int8Array, Uint8ClampedArray, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
/** split a chunk into a JSON head and its arrays */
export function pack(o) { const parts = []; let at = 0; const walk = v => { if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) { const t = v instanceof ArrayBuffer ? 'ArrayBuffer' : v.constructor.name, b = t === 'ArrayBuffer' ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength); parts.push([b, at]); const r = { $: t, a: at, n: b.length }; at += b.length; return r; } if (Array.isArray(v)) return v.map(walk); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(e => e[1] !== undefined).map(([k, w]) => [k, walk(w)])); return v; }; return { head: walk(o), parts, size: at }; }
/** where a chunk lies and how high it is: the page knows this of all kept ground, and so can ask for what it needs at once */
export const facts = r => [r.center, r.radius, r.minH, r.maxH, r.minD];
/** put it together again; read(bytes, offset) fills one array */
export function unpack(v, read) { if (Array.isArray(v)) return v.map(w => unpack(w, read)); if (!v || typeof v !== 'object') return v; if (v.$) { const b = new Uint8Array(v.n); read(b, v.a); return v.$ === 'ArrayBuffer' ? b.buffer : new TYPES[v.$](b.buffer); } const o = {}; for (const k in v) o[k] = unpack(v[k], read); return o; }
/** a record as it is written: magic, two lengths, the head, the arrays. One block, so that it takes one write and one read */
export function record(k, r) { const { head, parts, size } = pack(r), j = new TextEncoder().encode(JSON.stringify({ k, r: head })), b = new Uint8Array(12 + j.length + size); new DataView(b.buffer).setUint32(0, MAGIC, true); new DataView(b.buffer).setUint32(4, j.length, true); new DataView(b.buffer).setUint32(8, size, true); b.set(j, 12); for (const [v, a] of parts) b.set(v, 12 + j.length + a); return [k, b, j.length]; }
/** bytes Earth may keep under one address. most: its own upper limit; quota and used: what the browser says. A browser that offers less than 10 GB more is on a disk that fills up: then half of that stays free. Every address of a test server is counted by itself, so there it is little */
const TESTS = /^(localhost$|127\.|\[?::1|0\.0\.0\.0)|\.localhost$/;
export const allow = (most, quota, used = 0, host = globalThis.location?.hostname || '') => { const room = Math.max(0, quota - used); return Math.min(most, TESTS.test(host) ? 2e9 : 1e10, quota ? Math.min(quota * .9, room >= 1e10 ? 1e10 : used + room / 2) : 8e8); };
export class Ground {
  /** the page is going away: no file is opened any more. Those opened in a page that goes keep the next one waiting for them */
  static gone = false;
  /** files: two sync access handles, or none when the browser has no private files (then nothing is kept) */
  constructor(files = [], limit = 8e7) { this.files = files; this.facts = []; this.limit = limit; this.at = new Map(); this.end = files.map((f, i) => this.scan(f, i)); this.cur = this.end.length > 1 && this.end[1] > 0 && this.end[1] < limit ? 1 : 0; this.room = files.map(f => f.getSize()); if (files.length) this.grow(0); }
  /** Files grow in big steps. Only growing has to ask the browser, and a page that is reloaded while a worker waits for that answer hangs */
  grow(n) { const i = this.cur, need = this.end[i] + n; if (need < this.room[i] || this.limit < STEP) return; try { const to = Math.min(this.limit, need + STEP); this.files[i].truncate(to); this.room[i] = to; } catch { /* no space for a big step: the write itself will tell */ } }
  /** most: bytes for all workers together, see allow(). Two workers mean a small device */
  static async open(version, i, n, most = n > 2 ? 1e10 : 2e9, home = HOME) {
    if (!version || !globalThis.navigator?.storage?.getDirectory) return null; const files = [];
    try { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(home, { create: true }); if (i === 0) await Ground.sweep(dir, k => k.startsWith(version + '-') && k.includes(`of${n}-`)); for (const h of [0, 1]) { const f = await dir.getFileHandle(`${version}-${i}of${n}-${h}`, { create: true }); if (Ground.gone) throw 0; files.push(await f.createSyncAccessHandle()); } const { quota = 0, usage = 0 } = await navigator.storage.estimate?.().catch(() => ({})) ?? {}; if (Ground.gone) throw 0; /* a new Ground lets its first file grow */ return new Ground(files, allow(most, quota, usage) / n / 2); } catch { for (const f of files) f.close(); return null; } // still held by the page that is closing, or by another tab
  }
  /** gives back the space of older versions, up to 10 GB each. What another tab still holds is tried again every half minute, for ten minutes */
  static async sweep(dir, mine, wait = 30000, tries = 20) { const old = []; let left = 0; for await (const k of dir.keys()) if (!mine(k)) old.push(k); /* first the names, then the work: a list that changes while it is read may skip some */ for (const k of old) await dir.removeEntry(k, { recursive: true }).catch(() => { left++; }); if (left && tries > 1) { const t = setTimeout(() => Ground.sweep(dir, mine, wait, tries - 1).catch(() => { /* the folder is gone */ }), wait); t.unref?.(); } return left; }
  /** calls back once the files are free: just after a reload the old page may hold them for a moment */
  static async when(ready, ...a) { for (let k = 0; k < 12 && !Ground.gone; k++) { const g = await Ground.open(...a); if (g) return ready(g); if (!a[0]) return; await new Promise(r => setTimeout(r, 400)); } }
  /** list what a file holds; stops at the first damaged record */
  scan(f, i) { const size = f.getSize(), h = new Uint32Array(3); let p = 0; while (p + 12 <= size) { if (f.read(h, { at: p }) < 12 || h[0] !== MAGIC || p + 12 + h[1] + h[2] > size) break; const j = new Uint8Array(h[1]); f.read(j, { at: p + 12 }); let e; try { e = JSON.parse(new TextDecoder().decode(j)); } catch { break; } this.at.set(e.k, [i, p, h[1], h[2]]); if (this.facts) this.facts.push([e.k, facts(e.r)]); p += 12 + h[1] + h[2]; } return p; }
  get(k) { const e = this.at.get(k); if (!e) return null; const [i, p, n, m] = e, f = this.files[i]; try { if (!(this.buf?.length >= n + m)) this.buf = new Uint8Array(Math.max(n + m, 1.5e6)); const d = this.buf.subarray(0, n + m); if (f.read(d, { at: p + 12 }) !== n + m) throw Error('short'); const o = JSON.parse(new TextDecoder().decode(d.subarray(0, n))); return o.k === k ? unpack(o.r, (b, a) => b.set(d.subarray(n + a, n + a + b.length))) : null; } catch { this.at.delete(k); return null; } }
  put(k, r) { if (this.files.length && !this.at.has(k)) this.write(...record(k, r)); }
  write(k, b, m) {
    const n = b.length; if (!this.files.length || this.at.has(k) || n > this.limit) return;
    try { if (this.end[this.cur] + n > this.limit) { this.empty(this.cur ^= 1); } this.grow(n); const i = this.cur, f = this.files[i], p = this.end[i]; if (f.write(b.subarray(12), { at: p + 12 }) !== n - 12) throw Error('short'); f.write(b.subarray(0, 12), { at: p }); /* last, so that a torn record is never read */ this.at.set(k, [i, p, m, n - 12 - m]); this.end[i] = p + n; this.failed = 0; } catch { this.full(); }
  }
  close() { for (const f of this.files) f.close?.(); this.files = []; this.at.clear(); }
  empty(i) { this.files[i].truncate(0); this.end[i] = this.room[i] = 0; for (const [k, e] of this.at) if (e[0] === i) this.at.delete(k); }
  /** no space on the disk: give back the older half and make do with what there was; if even that does not help, go on without */
  full() { try { const c = this.cur, o = c ^ 1; if (this.failed || !this.files[o]) throw 0; this.failed = 1; this.limit = Math.max(1, (this.end[0] + this.end[1]) / 2); this.files[c].truncate(this.end[c]); this.room[c] = this.end[c]; if (this.end[o]) this.empty(this.cur = o); else this.empty(c); } catch { this.files = []; this.at.clear(); } }
}
