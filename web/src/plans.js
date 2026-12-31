// Grown squares of a town, handed from worker to worker. Growing 1.2 km of streets takes 3 to 10 ms and 600 m of houses about as long, and after a jump every worker needs the same ones.
// So whoever begins a square says so, the others take another meanwhile, and what is ready goes to all as one small block of numbers; it is also kept on the device (ground.js), by the worker that grew it.
// Nobody depends on an answer: a square that somebody began and that does not come is grown again after a quarter of a second, and a square that nobody prepared is grown on the spot.
const LATE = 250, KEPT = 300;   // milliseconds; blocks in memory that were not looked at yet (about 40 kB each). What does not fit is asked for again from the worker that has it on the device
export class Plans {
  constructor() { this.port = null; this.disk = null; this.mail = new Map(); this.begun = new Map(); this.held = new Set(); this.mine = new Set(); this.me = 0; this.ears = []; this.grew = this.got = this.idle = 0; }
  /** port: a BroadcastChannel, or anything like it, that reaches the other workers; me: the number of this one */
  join(port, me = 0) { this.port = port; this.me = me; port.onmessage = e => this.hear(e.data); port.postMessage({ hello: 1 }); }
  hear(d) {
    if (d.hello) { if (this.disk?.at.size) this.port?.postMessage({ have: [...this.disk.at.keys()].map(Number) }); return; } if (d.have) { for (const k of d.have) this.held.add(k); return; }
    if (d.ask) { const p = this.disk?.at.has(d.ask + '') && this.disk.get(d.ask + ''); if (p) this.port?.postMessage({ k: d.ask, p, kept: 1 }); return; }
    if (!d.p) { if (!(this.mine.has(d.k) && this.me < d.me)) this.begun.set(d.k, performance.now()); /* two at once: the lower number goes on */ return; } this.begun.delete(d.k); this.store(d.k, d.p, d.kept); this.tell();
  }
  tell() { const E = this.ears; this.ears = []; for (const f of E) f(); }
  store(k, p, kept) { this.mail.delete(k); this.mail.set(k, p); if (kept) this.held.add(k); if (this.mail.size > KEPT) this.mail.delete(this.mail.keys().next().value); }
  /** squares of an earlier visit: a Ground of ground.js */
  open(disk) { this.disk = disk; this.hear({ hello: 1 }); }
  /** is it here? */
  has(k) { return this.mail.has(k) || !!this.disk?.at.has(k + ''); }
  /** the block of a square, or undefined */
  take(k) { let p = this.mail.get(k); if (p) this.mail.delete(k); else if (this.disk?.at.has(k + '')) p = this.disk.get(k + '') || undefined; if (p) this.got++; return p; }
  /** does another worker, or another piece in this one, grow it or fetch it just now? */
  coming(k) { if (this.mine.has(k)) return true; const t = this.begun.get(k); if (t !== undefined && performance.now() - t < LATE) return true; if (t !== undefined) this.begun.delete(k); if (!this.port || !this.held.delete(k)) return false; this.begun.set(k, performance.now()); this.port.postMessage({ ask: k }); return true; }
  /** says that this worker is about to grow a square */
  claim(k) { this.mine.add(k); this.port?.postMessage({ k, me: this.me }); }
  begin(k) { this.grew++; if (!this.mine.has(k)) this.port?.postMessage({ k, me: this.me }); }
  done(k) { this.mine.delete(k); this.tell(); }
  /** make() -> the block, only asked for if somebody wants it */
  give(k, make) { if (!this.port && !this.save) return; const p = make(); this.port?.postMessage({ k, p, kept: this.save ? 1 : 0 }); this.save?.(k, p); }
  /** until something arrives, or ms have gone by */
  news(ms) { const t = performance.now(); return new Promise(r => { this.ears.push(r); setTimeout(r, ms); }).then(() => { this.idle += performance.now() - t; }); }
  close() { this.port?.close?.(); this.port = null; this.save = null; this.disk?.close(); this.disk = null; }
}
// One block of memory: numbers of 8, 4 and 1 bytes one after another, n: how many things there are. Building types come as text: there are only a few in a square.
const list = (n, m) => { const b = new ArrayBuffer(n[0] * 8 + n[1] * 4 + n[2]); return { n: m, b, ...views(b, n), size: n }; }, views = (b, n) => ({ F: new Float64Array(b, 0, n[0]), I: new Uint32Array(b, n[0] * 8, n[1]), U: new Uint8Array(b, n[0] * 8 + n[1] * 4, n[2]) });
const kinds = () => { const T = [], at = new Map(); return { T, of(t) { if (!t) return 0; let i = at.get(t); if (!i) { T.push(t); at.set(t, i = T.length); } return i; } }; };
/** streets of a square (`raw` of city.js, every line known() by townplan.js); own: how many of them, the first ones, belong to the pattern */
export function packStreets(raw, own) {
  const n = raw.length, K = kinds(); let m = 0; for (const l of raw) m += l.p.length; const o = list([m + n * 2, n * 2, n * 5], [n, own]), { F, I, U } = o; let f = n * 2;
  raw.forEach((l, i) => { F[i * 2] = l.u; F[i * 2 + 1] = l.w; I[i * 2] = l.key; I[i * 2 + 1] = l.id; U.set([l.p.length >> 1, l.cl, l.fa, l.fb, K.of(l.t)], i * 5); F.set(l.p, f); f += l.p.length; }); return { b: o.b, n: o.n, size: o.size, t: JSON.stringify(K.T) };
}
export function openStreets(q) {
  const [n, own] = q.n, { F, I, U } = views(q.b, q.size), T = JSON.parse(q.t), raw = new Array(n); let f = n * 2;
  for (let i = 0; i < n; i++) { const c = U[i * 5] * 2, p = F.subarray(f, f += c), bb = [1e9, 1e9, -1e9, -1e9]; for (let k = 0; k < c; k += 2) { const x = p[k], y = p[k + 1]; if (x < bb[0]) bb[0] = x; if (x > bb[2]) bb[2] = x; if (y < bb[1]) bb[1] = y; if (y > bb[3]) bb[3] = y; } raw[i] = { p, cl: U[i * 5 + 1], u: F[i * 2], w: F[i * 2 + 1], id: I[i * 2 + 1], hw: undefined, t: T[U[i * 5 + 4] - 1], bb, key: I[i * 2], fa: U[i * 5 + 2], fb: U[i * 5 + 3] }; }
  return { raw, own };
}
/** houses of a field (what plots() of townplan.js gives) */
export function packHouses(H) {
  const n = H.length, K = kinds(), o = list([n * 6, n, n * 4], [n]), { F, I, U } = o; for (let i = 0; i < n; i++) { const h = H[i], f = i * 6, u = i * 4; F[f] = h.x; F[f + 1] = h.y; F[f + 2] = h.a; F[f + 3] = h.w; F[f + 4] = h.d; F[f + 5] = h.sb; I[i] = h.h; U[u] = h.row; U[u + 1] = h.cl; U[u + 2] = h.side + 1 | (h.on ? 4 : 0); U[u + 3] = K.of(h.t); } return { b: o.b, n: o.n, size: o.size, t: JSON.stringify(K.T) };
}
export function openHouses(q) { const { F, I, U } = views(q.b, q.size), T = JSON.parse(q.t), o = new Array(q.n[0]); for (let i = 0; i < o.length; i++) { const f = i * 6, u = i * 4; o[i] = { x: F[f], y: F[f + 1], a: F[f + 2], w: F[f + 3], d: F[f + 4], h: I[i], row: U[u], cl: U[u + 1], side: (U[u + 2] & 3) - 1, on: U[u + 2] > 3, sb: F[f + 5], t: T[U[u + 3] - 1] }; } return o; }
