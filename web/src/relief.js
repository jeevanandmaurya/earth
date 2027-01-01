// Ground finer than the known heights (460 m), in two stages: down to 29 m, and near the camera from there to 1.8 m, where the same water runs on that it brought together before.
// Ground finer than the known heights (460 m): water cuts it, slopes slide, hard beds stand, while every known height stays nearly what it is (pipeline/erode). Made in blocks of 40 x 40 known cells, each with a rim of 8, so that neighbours come to the same shapes; where two meet they are blended over two cells.
export const PER = 240, BLOCK = 40, RIM = 8, EDGE = 3, SIDE = BLOCK + 2 * RIM, KEPT = BLOCK + 2 * EDGE, FAR = 4, NEAR = PER << FAR; // steps over FAR are made from the ground of 29 m: NEAR of its cells a degree. // known cells a degree; EDGE: cells of the rim that are kept
export class Relief {
  constructor(code) { this.x = new WebAssembly.Instance(code instanceof WebAssembly.Module ? code : new WebAssembly.Module(code), {}).exports; }
  /** block (bx, by), counted from 180 W and the north pole, steps times twice as fine. at(i, j): known height of a cell of the Earth; may(i, j): how much water shapes it, 0..1, -1 for the sea; rivers(f): calls f(x, y, width, begins, level of the water) for every point near by, in known cells. [dry, ice]: see causes() of Blocks. { lo, unit, h } */
  make(...o) { return this.run(Relief.order(...o)); }
  /** the same in two halves: what has to be known, and the carving, which a worker of its own can do (carve.js) */
  static order(bx, by, steps, at, may, rivers, [dry, ice], water = null) {
    const near = water ? 1 : 0, per = near ? NEAR : PER, D = 111195 / per, x0 = bx * BLOCK - RIM, y0 = by * BLOCK - RIM, squeeze = Math.max(.2, Math.cos((90 - (by + .5) * BLOCK / per) * Math.PI / 180)), r = []; rivers((x, y, w, begins, z) => { const u = x - x0, v = y - y0; if (begins) r.push(-1e9, 0, 0, 0); r.push(u * D * squeeze, v * D, w, z); }, x0, y0, SIDE);
    const n = SIDE * SIDE, k0 = (2 + near) * n, a = new Float32Array(k0 + r.length); /* filled first and handed over whole: asking for a height may have another block made */ for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) { a[k] = at(x0 + i, y0 + j); a[n + k] = may(x0 + i, y0 + j); if (near) a[2 * n + k] = water(x0 + i, y0 + j); } a.set(r, k0); return { a, steps, near, n: [SIDE, r.length / 4, D, squeeze, x0, y0, steps, RIM - EDGE, near, dry, ice] };
  }
  run({ a, steps, near, n }) {
    const p = this.x.room(a.length); new Float32Array(this.x.memory.buffer, p, a.length).set(a);
    const q = this.x.erode(...n), m = KEPT << steps, s = new Float32Array(this.x.memory.buffer, this.x.said(), 2); return { lo: s[0], unit: s[1], h: new Uint16Array(this.x.memory.buffer, q, m * m).slice(), flow: near || steps < FAR || !this.x.flow() ? null : new Uint8Array(this.x.memory.buffer, this.x.flow(), m * m).slice(), steps };
  }
}
/* the blocks asked for last: thousands of heights in a row come from the same one to four */
let HOW = null; const HA = new Int32Array(4).fill(-1), HB = new Int32Array(4), HS = new Int32Array(4), HT = [null, null, null, null];
function held(block, a, b, s) { if (HOW !== block) { HOW = block; HA.fill(-1); HT.fill(null); } const i = a & 1 | (b & 1) << 1; if (HA[i] === a && HB[i] === b && HS[i] === s && HT[i]) return HT[i]; const t = block(a, b, s); if (t && HOW === block) { HA[i] = a; HB[i] = b; HS[i] = s; HT[i] = t; } return t; }
/** the 4 x 4 heights from (i, j) on, row by row, into o from p on. False where a block is missing */
export function patch(i, j, steps, block, o, p) {
  const up = steps > FAR ? FAR : 0, s = steps - up, B = BLOCK << s, e = 1 << s, bx = Math.floor(i / B), by = Math.floor(j / B), u = i - bx * B, v = j - by * B;
  if (u >= e && v >= e && u + 3 < B - e && v + 3 < B - e) { const t = held(block, bx, by, steps); if (!t) return false; const m = KEPT << s, H = t.h, { lo, unit } = t; let k = (v + (EDGE << s)) * m + u + (EDGE << s); for (let b = 0; b < 4; b++, k += m) { o[p++] = lo + unit * H[k]; o[p++] = lo + unit * H[k + 1]; o[p++] = lo + unit * H[k + 2]; o[p++] = lo + unit * H[k + 3]; } return true; }
  for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) { const h = fine(i + c, j + b, steps, block); if (h !== h) return false; o[p++] = h; } return true;
}
/** height at fine cell (i, j) of the Earth from the blocks around; block(bx, by, steps) gives one or null. NaN where one is missing */
export function fine(i, j, steps, block, up = 0) {
  if (steps > FAR) { up = FAR; steps -= FAR; }
  const B = BLOCK << steps, e = 1 << steps, bx = Math.floor(i / B), by = Math.floor(j / B), u = i - bx * B, v = j - by * B, m = KEPT << steps, o = EDGE << steps, one = (a, b) => { const t = held(block, a, b, steps + up); return t ? t.lo + t.unit * t.h[(j - b * B + o) * m + i - a * B + o] : NaN; };
  const su = u < e ? -1 : u >= B - e ? 1 : 0, sv = v < e ? -1 : v >= B - e ? 1 : 0; if (!su && !sv) return one(bx, by);
  const ease = t => t * t * (3 - 2 * t), fu = su ? ease(.5 + (su < 0 ? u + .5 : B - u - .5) / (2 * e)) : 1, fv = sv ? ease(.5 + (sv < 0 ? v + .5 : B - v - .5) / (2 * e)) : 1, a = one(bx, by), b = su ? one(bx + su, by) : a, c = sv ? one(bx, by + sv) : a, d = su && sv ? one(bx + su, by + sv) : su ? b : c;
  return sv ? su ? (a * fu + b * (1 - fu)) * fv + (c * fu + d * (1 - fu)) * (1 - fv) : a * fv + c * (1 - fv) : a * fu + b * (1 - fu);
}
/** how many times twice as fine as the known heights the ground of a piece with such cells (metres) has to be */
export const depth = cell => cell <= 3.3 ? 8 : cell <= 6.5 ? 7 : cell <= 13 ? 6 : cell <= 26 ? 4 : cell <= 52 ? 3 : cell <= 210 ? 2 : 0;
/** the blocks a worker holds. code: erode.wasm */
export class Blocks {
  /** keep: bytes of blocks to hold */
  constructor(code, keep = 40e6) { this.code = code; this.keep = keep; this.held = 0; this.all = new Map(); this.block = (bx, by, s) => this.all.get(bx + '_' + by + '_' + s) || null; }
  put(k, t) { if (this.all.delete(k)) this.held -= t.h.byteLength; this.all.set(k, t); this.held += t.h.byteLength; while (this.held > this.keep && this.all.size > 1) { const [o, q] = this.all.entries().next().value; this.all.delete(o); this.held -= q.h.byteLength; } }
  /** the blocks that points as [lat, lon] need, with their neighbours where two are blended: [name, bx, by] */
  static names(P, steps) { const o = new Map(), per = steps > FAR ? NEAR : PER, W = 360 * per / BLOCK; for (const [la, lo] of P) for (const a of [-2, 2]) for (const b of [-2, 2]) { const x = (Math.floor(((lo + 180) * per + a) / BLOCK) + W) % W, y = Math.floor(((90 - la) * per + b) / BLOCK); if (y >= 0 && y < 180 * per / BLOCK) o.set(x + '_' + y + '_' + steps, [x, y]); } return o; }
  /** the blocks of 29 m that a near one is made from: [name, bx, by] */
  static under(bx, by) { const o = new Map(), W = 360 * PER / BLOCK, q = v => Math.floor(v / (BLOCK << FAR)), a = 2 << FAR; for (const y of [by * BLOCK - RIM - a, by * BLOCK + BLOCK + RIM + a]) for (const x of [bx * BLOCK - RIM - a, bx * BLOCK + BLOCK + RIM + a]) { const i = (q(x) + W) % W, j = q(y); if (j >= 0 && j < 180 * PER / BLOCK) o.set(i + '_' + j + '_' + FAR, [i, j]); } return o; }
  /** the known cells (460 m) that have to be there for a block: first and last column, first and last row */
  static reach(bx, by, steps) { const s = steps > FAR ? FAR : 0, a = RIM + 2; return [bx * BLOCK - a >> s, bx * BLOCK + BLOCK + a >> s, by * BLOCK - a >> s, by * BLOCK + BLOCK + a >> s]; }
  /** what the maps know, by cells of 460 m. tileAt(tx, ty): a Tile or null. base: the map of the Earth. sand: how sandy each climate is, by its number. at(i, j): height; may(i, j): how much water shapes it, 0..1, -1 for the sea; rivers(f, x0, y0, n): see make() of Relief */
  static facts(tileAt, base, sand) {
    const G = 1800, seen = new Map(), tile = (a, b) => { const k = a * 99 + b; if (!seen.has(k)) seen.set(k, b < 0 || b > 23 ? null : tileAt((a + 48) % 48, b) || null); return seen.get(k); };
    const own = (i, j) => tile(Math.floor(i / G), Math.floor(j / G)), at = (i, j) => { const t = own(i, j), x = (i % G + G) % G, y = (j % G + G) % G; return t ? t.fine ? t.half(x, y) / 2 : t.h[((y >> 2) + 2) * 454 + (x >> 2) + 2] : 0; };
    const may = (i, j) => { const t = own(i, j); if (!t || !t.fine) return 0; const la = 90 - (j + .5) / PER, lo = ((i + .5) / PER + 360) % 360 - 180, h = at(i, j), v = Math.max(0, Math.min(226, t.hy(la) + .5 | 0)), u = Math.max(0, Math.min(226, t.hx(lo) + .5 | 0)), l = t.level[v * 227 + u]; if (l !== -32000 && h <= l + .5) return l ? 0 : -1; const ice = base.glacier ? base.iceAt(la, lo) : 0; /* under a glacier and right beside it ice has ground the gullies away */ return Math.max(0, 1 - Math.max(Math.min(1, ice * 6), sand ? sand[t.kg[v * 227 + u]] : 0)); };
    const rivers = (f, x0, y0, n) => { for (let b = Math.floor(y0 / G); b <= Math.floor((y0 + n) / G); b++) for (let a = Math.floor(x0 / G); a <= Math.floor((x0 + n) / G); a++) { const t = tile(a, b); if (!t) continue; for (const r of t.rivers) { let on = false; for (let k = 0; k < r.p.length; k += 2) { const x = (a + r.p[k]) * G, y = (b + r.p[k + 1]) * G; if (x < x0 - 9 || y < y0 - 9 || x > x0 + n + 9 || y > y0 + n + 9) { on = false; continue; } f(x, y, r.W ? r.W[k / 2] : r.w, !on, r.Z ? r.Z[k / 2] : -1e9); on = true; } } } };
    return { at, may, rivers };
  }
  /** what decides how the ground around a place is carved, 0..1 each, from the maps of the whole Earth, which every worker holds: dry, by its climates, and ice: how far the last ice age shaped it. Under the great ice sheets the map of rock says so; in mountains it was where the warmest month is colder than about 12 C today, and glaciers hung down from there. Means over 20 km, so that neighbours differ little. arid: how dry each climate is, by its number */
  static causes(base, arid, la, lo) {
    let dry = 0, warm = 0, iced = 0; const e = 1 / 24, c = Math.max(.2, Math.cos(la * Math.PI / 180)); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = Math.max(-89.9, Math.min(89.9, la + j * e)), b = ((lo + i * e / c + 540) % 360 + 360) % 360 - 180, k = base.idx(a, b); dry += arid[base.kg.get(k)] / 25; warm += base.warmest(a, b, base.height(a, b)) / 25; iced += (base.rock.get(k) >> 4 & 1) / 25; }
    return [Math.min(1, dry), Math.max(Math.min(1, iced), Math.min(1, Math.max(0, (14 - warm) / 4)))];
  }
  /** makes a block out of the facts() of its place and keeps it */
  make(bx, by, steps, tileAt, base, sand, arid) { const o = this.order(bx, by, steps, tileAt, base, sand, arid), t = (this.engine ||= new Relief(this.code)).run(o); this.put(bx + '_' + by + '_' + steps, t); return t; }
  order(bx, by, steps, tileAt, base, sand, arid) {
    const W = 360 * PER, { at, may, rivers } = Blocks.facts(tileAt, base, sand), per = steps > FAR ? NEAR : PER, why = Blocks.causes(base, arid, 90 - (by + .5) * BLOCK / per, (bx + .5) * BLOCK / per - 180);
    if (steps > FAR) { // the ground of 29 m is the known one now, and its water runs in from outside. Only where it slopes: on flat land there is nothing to cut, towns and fields keep their ground
      const under = this.under || this.block, X = W << FAR, B = BLOCK << FAR, m = KEPT << FAR, o = EDGE << FAR, H = new Map(), high = (i, j) => { const k = (i + 9e6) * 4e6 + j; let h = H.get(k); if (h === undefined) { h = fine((i + X) % X, j, FAR, under); H.set(k, h); } return h; }, e = 111195 / NEAR, sq = Math.max(.2, Math.cos((90 - (by + .5) * BLOCK / NEAR) * Math.PI / 180));
      const steep = (i, j) => { const w = may(i >> FAR, j >> FAR); if (w <= 0) return w; const a = (high(i + 1, j) - high(i - 1, j)) / (2 * e * sq), b = (high(i, j + 1) - high(i, j - 1)) / (2 * e), s = Math.min(1, Math.max(0, (Math.sqrt(a * a + b * b) - .07) / .15)); return w * s * s * (3 - 2 * s); };
      const water = (i, j) => { const x = (i + X) % X, a = Math.floor(x / B), b = Math.floor(j / B), t = under(a, b, FAR); return t && t.flow ? 2 ** (t.flow[(j - b * B + o) * m + x - a * B + o] / 6.5) : 0; }, f = 1 << FAR;
      return Relief.order(bx, by, steps - FAR, high, steep, (put, x0, y0, n) => rivers((x, y, w, begins, z) => put(x * f, y * f, w, begins, z), x0 / f, y0 / f, n / f), why, water); }
    return Relief.order(bx, by, steps, at, may, rivers, why);
  }
}
