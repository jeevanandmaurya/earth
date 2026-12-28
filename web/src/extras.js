// Extras: detail that has no room in the 100 MB of the app. The app never needs them: every map file is there in its rough form, and an extra only holds a finer version of some of them
// (or more of a kind the app can read). What an extra does not have, cannot send, or sends damaged comes from the app's own files. Only this site is asked, never another one.
// An extra is one long file, cut into parts of PART bytes (ID/0.bin, 1.bin ...): 'EXT1', u32 length of the gzip head { n: names, s: sizes, c: crc32 }, the head, then the named files one after the other.
// It travels and is kept in blocks of 256 KB. So streaming fetches only what a place needs, a download fetches the rest, and one can turn into the other without anything travelling twice.
export const BLOCK = 262144, PART = 256 * BLOCK, BOX = 'earth-extras-1'; const RUN = 16; // blocks in one request of a download
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n >>> 0; });
export const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
const pipe = async (b, how) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(how)).arrayBuffer()), wait = ms => new Promise(r => setTimeout(r, ms)), box = () => typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(BOX).catch(() => null);
/** files: { name: bytes } -> the parts of an extra. Used by tools/pack-extras.mjs and the tests */
export async function pack(files, part = PART) {
  const n = Object.keys(files).sort(), head = await pipe(new TextEncoder().encode(JSON.stringify({ n, s: n.map(k => files[k].length), c: n.map(k => crc32(files[k])) })), new CompressionStream('gzip')), all = new Uint8Array(n.reduce((a, k) => a + files[k].length, 8 + head.length)), d = new DataView(all.buffer);
  d.setUint32(0, 0x31545845, true); d.setUint32(4, head.length, true); all.set(head, 8); let o = 8 + head.length; for (const k of n) { all.set(files[k], o); o += files[k].length; } const out = []; for (let a = 0; a < all.length; a += part) out.push(all.subarray(a, a + part)); return out;
}
/** One extra. e: its row in the list, { id, version, bytes, ... }; root: the address of the folder with all extras */
export class Extra {
  constructor(e, root) { this.e = e; this.root = root; this.box = box(); this.busy = new Map(); this.near = new Map(); this.blocks = Math.ceil(e.bytes / BLOCK); }
  key(i) { return `${this.root}${this.e.id}/${this.e.version}/${i}`; }
  size(i) { return Math.min(BLOCK, this.e.bytes - i * BLOCK); }
  /** blocks a to b (without b) from the server, all of one part; they are kept, and given back in order. must: it is an error if they cannot be kept */
  async fetch(a, b, stop, must = false) {
    const p = Math.floor(a * BLOCK / PART), from = a * BLOCK - p * PART, len = Math.min(b * BLOCK, this.e.bytes) - a * BLOCK, url = `${this.root}${this.e.id}/${p}.bin?v=${this.e.version}`; let u, no;
    for (let k = 0; k < 3 && !u; k++) { if (k) await wait(600 * k); stop?.throwIfAborted(); try { const r = await fetch(url, { headers: { range: `bytes=${from}-${from + len - 1}` }, signal: stop ? AbortSignal.any([stop, AbortSignal.timeout(90000)]) : AbortSignal.timeout(must ? 90000 : 25000) }); if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { gone: r.status < 500 }); const w = new Uint8Array(await r.arrayBuffer()), v = r.status === 206 ? w : w.subarray(from, from + len); /* a server that knows no ranges sends it all */ if (v.length !== len) throw Error('cut short'); u = v; } catch (e) { no = e; if (stop?.aborted || e.gone) break; } }
    if (!u) throw no; const c = await this.box, out = []; for (let i = a; i < b; i++) { const v = u.slice((i - a) * BLOCK, (i - a) * BLOCK + this.size(i)); out.push(v); if (c) await c.put(this.key(i), new Response(v)).catch(e => { if (must) throw Object.assign(Error('no room left on this device'), { full: true, cause: e }); }); } return out;
  }
  /** one block, from the device if it is there */
  block(i) { let p = this.near.get(i); if (p) return p; p = (async () => { const c = await this.box, r = await c?.match(this.key(i)).catch(() => null); if (r) { const u = new Uint8Array(await r.arrayBuffer()); if (u.length === this.size(i)) return u; } return (await this.fetch(i, i + 1))[0]; })(); this.near.set(i, p); if (this.near.size > 12) this.near.delete(this.near.keys().next().value); p.catch(() => this.near.delete(i)); return p; }
  async read(a, b) { const i0 = Math.floor(a / BLOCK), i1 = Math.floor((b - 1) / BLOCK); if (b <= a) return new Uint8Array(0); const L = await Promise.all(Array.from({ length: i1 - i0 + 1 }, (_, k) => this.block(i0 + k))), o = new Uint8Array(b - a); L.forEach((u, k) => { const at = (i0 + k) * BLOCK, x = Math.max(a, at), y = Math.min(b, at + u.length); o.set(u.subarray(x - at, y - at), x - a); }); return o; }
  /** the table of what is in it: name -> [from, to, crc32] */
  head() { return this.list ||= (async () => { const h = await this.read(0, 8), d = new DataView(h.buffer); if (d.getUint32(0, true) !== 0x31545845) throw Error('not an extra'); const n = d.getUint32(4, true), j = JSON.parse(new TextDecoder().decode(await pipe(await this.read(8, 8 + n), new DecompressionStream('gzip')))), m = new Map(); let o = 8 + n; j.n.forEach((k, i) => { m.set(k, [o, o + j.s[i], j.c[i]]); o += j.s[i]; }); if (o !== this.e.bytes) throw Error('not the whole extra'); return m; })().catch(async e => { this.list = null; await this.drop(0, 1); throw e; }); }
  async drop(a, b) { const c = await this.box; for (let i = a; i < b; i++) { this.near.delete(i); await c?.delete(this.key(i)).catch(() => false); } }
  /** the bytes of a file in it, null if it has no such file; throws when it cannot be had */
  get(name) {
    let p = this.busy.get(name); if (p) return p; if (this.off > Date.now()) return Promise.reject(Error('no line a moment ago')); p = (async () => { const h = (await this.head()).get(name); if (!h) return null; const [a, b, crc] = h; for (let k = 0; ; k++) { const u = await this.read(a, b); if (crc32(u) === crc) return u; await this.drop(Math.floor(a / BLOCK), Math.ceil(b / BLOCK)); if (k) throw Object.assign(Error(name + ' is damaged'), { damaged: true }); } })();
    this.busy.set(name, p); const end = () => this.busy.delete(name); p.then(end, e => { end(); if (!e.damaged) this.off = Date.now() + 20000; /* do not hold up the ground with one vain try after the other */ }); return p;
  }
  /** numbers of the blocks that are on this device */
  async here() { const c = await this.box, pre = this.key(''), o = new Set(); if (c) for (const k of await c.keys()) if (k.url.startsWith(pre)) o.add(+k.url.slice(pre.length)); return o; }
  /** fetches all that is not here yet. tell(share 0..1); stop: an AbortSignal. What has come stays when it is stopped */
  async download(tell, stop) {
    if (!await this.box) throw Error('this browser keeps nothing for this page'); const had = await this.here(), jobs = []; let done = had.size; tell?.(done / this.blocks);
    const left = (this.blocks - done) * BLOCK, room = await globalThis.navigator?.storage?.estimate?.().catch(() => null); if (room?.quota && room.quota - room.usage < left * 1.05) throw Object.assign(Error('no room left on this device'), { full: true }); globalThis.navigator?.storage?.persist?.().catch(() => false); // so that the browser does not throw it away on its own
    for (let i = 0; i < this.blocks; i++) { if (had.has(i)) continue; let j = i + 1; while (j < this.blocks && j - i < RUN && !had.has(j) && j % (PART / BLOCK)) j++; jobs.push([i, j]); i = j - 1; }
    const line = async () => { for (let q; (q = jobs.shift());) { await this.fetch(q[0], q[1], stop, true); done += q[1] - q[0]; tell?.(done / this.blocks); } }; await Promise.all([line(), line(), line()].map(p => p.catch(e => { jobs.length = 0; throw e; })));
  }
  /** takes it off this device; old: only the blocks of earlier versions */
  async remove(old = false) { const c = await this.box, all = `${this.root}${this.e.id}/`, now = this.key(''); if (c) for (const k of await c.keys()) if (k.url.startsWith(all) && !(old && k.url.startsWith(now))) await c.delete(k); if (!old) { this.near.clear(); this.list = null; } }
}
/** the list of all extras of this site; the last one seen when there is no line */
export async function catalogue(root, ms = 8000) {
  const url = root + 'extras.json', c = await box(); try { const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(ms) }); if (r.status === 404) return []; if (!r.ok) throw Error('HTTP ' + r.status); const j = await r.clone().json(); c?.put(url, r).catch(() => { /* full */ }); return j.extras.filter(good); }
  catch { const r = await c?.match(url).catch(() => null); return r ? (await r.json()).extras.filter(good) : []; }
}
const good = e => /^[a-z][a-z0-9_]{0,30}$/.test(e?.id) && /^[a-z0-9]{1,20}$/.test(e.version) && e.bytes > 8;
/** The extras that are switched on, in the order of the list. on: rows of the list */
export class Extras {
  constructor(on, root) { this.on = on; this.root = root; this.all = on.map(e => new Extra(e, root)); this.missed = 0; }
  /** a few letters that stand for what is switched on: ground built with extras is kept apart from ground built without */
  get sign() { return this.on.length ? 'x' + crc32(new TextEncoder().encode(this.on.map(e => e.id + e.version).join())).toString(36) : ''; }
  /** the bytes of a file of a new kind, or null if no extra has it; throws when it cannot be had */
  async find(name) { let no = null; for (const x of this.all) try { const u = await x.get(name); if (u) return u; } catch (e) { no = e; } if (no) throw no; return null; }
  /** a finer version of a map file, or null: then the app's own is used. missed counts what should have come and did not */
  async get(name) { for (const x of this.all) try { const u = await x.get(name); if (u) return u; } catch (e) { this.missed++; if (this.missed < 4) console.warn(`extra ${x.e.id}: ${name}: ${e.message || e}`); } return null; }
}
