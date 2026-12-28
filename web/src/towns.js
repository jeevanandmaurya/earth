// Where people live: the settlements of places.bin turned into ground. One worker (places.js) reads the file for everybody; this asks it, remembers
// the last answers, and says how built-up any point is. Every settlement stands where it really is, as large as the buildings seen from space around it.
import { A, RAD, clamp, smooth, normal, faceDir, dot, FACES, DEG } from './math.js'; import { value as noise } from './noise.js'; import { Wave, MOST } from './wave.js'; import { UNIT, Places } from './places.js';
const CELL = 16 * UNIT, KM = 111.2, EDGE = .05;
/** people in the middle of each size class, and square metres of village per person: 60 of roof (the worldwide median), a quarter of the ground being roof */
const MID = [8, 30, 170, 550, 1700, 5500, 17000, 55000, 220000, 1e6], EACH = 240, ROOF = .25, WIDEST = 3000, MARGIN = (WIDEST * 1.3) / 1000 + 5;
/** asks the places worker, through a worker or a port, and keeps the newest answers */
export class Link {
  constructor(port, max = 12) { this.port = port; this.max = max; this.id = 0; this.jobs = new Map(); this.kept = new Map(); port.onmessage = e => { const d = e.data, j = this.jobs.get(d.id); if (!j) return; if (d.more) return j.more?.(d.more); this.jobs.delete(d.id); d.error ? j.no(Error(d.error)) : j.ok(d.r); }; }
  ask(q, more) { return new Promise((ok, no) => { const id = ++this.id; this.jobs.set(id, { ok, no, more }); this.port.postMessage({ ...q, id }); }); }
  keep(key, q) { let p = this.kept.get(key); this.kept.delete(key); if (!p) { p = this.ask(q); p.catch(() => this.kept.delete(key)); } this.kept.set(key, p); if (this.kept.size > this.max) this.kept.delete(this.kept.keys().next().value); return p; }
  info() { return this.head ||= this.ask({ info: 1 }).catch(e => { this.head = null; throw e; }); }
  area(i, names) { return this.keep((names ? 'n' : 'a') + i, { area: i, names }); }
  /** the names of an area will be wanted soon: the reader may learn them while the ground before that is built */
  warm(i) { this.warmed ||= new Set(); if (this.warmed.has(i)) return; this.warmed.add(i); if (this.warmed.size > 24) this.warmed.delete(this.warmed.keys().next().value); this.port.postMessage({ area: i, names: true, warm: 1, id: 0 }); }
  /** areas that touch a circle, nearest first */
  async areas(lat, lon, km) {
    const { boxes } = await this.info(), c = Math.max(.02, Math.cos(lat * RAD)), dy = km / KM, dx = Math.min(180, dy / c), o = []; for (let i = 0; i * 4 < boxes.length; i++) { const x = boxes[i * 4] * UNIT - 180, y = 90 - boxes[i * 4 + 1] * UNIT, w = boxes[i * 4 + 2] * UNIT, h = boxes[i * 4 + 3] * UNIT; let e = 1e9; for (const t of [-360, 0, 360]) e = Math.min(e, Math.max(x + t - lon, lon - x - w - t, 0)); const n = Math.max(lat - y, y - h - lat, 0); if (e <= dx && n <= dy) o.push([i, Math.hypot(e * c, n)]); }
    return o.sort((a, b) => a[1] - b[1]).map(v => v[0]);
  }
  /** everything needed to say how built-up the ground within km of a point is */
  async around(lat, lon, km, blobs = true, names = false, soon = false) {
    const info = await this.info(), r = km + (blobs ? MARGIN : 6), c = Math.max(.02, Math.cos(lat * RAD)), dx = r / KM / c, dy = r / KM, tiles = new Map(), jobs = [];
    for (let b = Math.max(0, Math.floor((90 - lat - dy) / CELL) >> 8), b1 = Math.min(31, Math.floor((90 - lat + dy) / CELL) >> 8); b <= b1; b++) for (let a = Math.floor((lon - dx + 180) / CELL) >> 8, a1 = Math.floor((lon + dx + 180) / CELL) >> 8; a <= a1; a++) { const k = b * 64 + (a & 63); if (info.has[k] && !tiles.has(k)) { tiles.set(k, null); jobs.push(this.keep('t' + k, { tile: k }).then(t => tiles.set(k, t))); } }
    const list = []; if (blobs) jobs.push(this.areas(lat, lon, r).then(async ids => { for (const a of await Promise.all(ids.map(i => this.area(i, names)))) list.push(a); if (soon) ids.forEach(i => this.warm(i)); })); await Promise.all(jobs); return new Ground(info.share, tiles, list, lat, lon, r, this.more);
  }
}
export class Ground {
  /** more: after a change of the facts, the factor of the ground under roofs at a point (model.js) */
  constructor(share, tiles, areas, lat, lon, km, more = null) {
    this.more = more; this.share = share; this.tiles = tiles; this.list = []; const c = Math.cos(lat * RAD), sum = new Map(), key = (x, y) => (y >> 4) * 16384 + (x >> 4); this.c = c; this.lon = lon;
    for (const a of areas) for (let i = 0; i < a.x.length; i++) { const la = Places.lat(a.y[i]), lo = Places.lon(a.x[i]); let e = lo - lon; if (e > 180) e -= 360; if (e < -180) e += 360; if (Math.abs(la - lat) * KM > km || Math.abs(e) * KM * c > km) continue; const s = a.size[i], k = key(a.x[i], a.y[i]); sum.set(k, (sum.get(k) || 0) + MID[s] * EACH); this.list.push({ lat: la, lon: lo, x: a.x[i] >> 4, y: a.y[i] >> 4, size: s, kind: a.kind[i], name: a.names?.[i], r: 0 }); }
    for (const p of this.list) { // the settlements of 3 x 3 cells share the ground that is really built on there
      let want = 0, have = 0; for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { want += sum.get((p.y + b) * 16384 + ((p.x + d) & 16383)) || 0; have += Math.min(1, this.cell(p.x + d, p.y + b) / ROOF); } have *= (CELL * KM * 1000) ** 2 * Math.cos(p.lat * RAD); p.r = clamp(Math.sqrt(MID[p.size] * EACH * clamp(have / want, .3, 2.5) / Math.PI), 50, WIDEST); }
  }
  cell(x, y) { x &= 16383; if (y < 0 || y > 8191) return 0; const t = this.tiles.get((y >> 8) * 64 + (x >> 8)); if (!t) return 0; const v = this.share[t.g[(y & 255) * 256 + (x & 255)]]; return v && this.more ? Math.min(.75, v * this.more(90 - (y + .5) * CELL, (x + .5) * CELL - 180)) : v; }
  /** share of the ground under buildings, smoothly from cell to cell */
  roofs(lat, lon) { const u = (lon + 180) / CELL - .5, v = (90 - lat) / CELL - .5, a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b; return (this.cell(a, b) * (1 - fx) + this.cell(a + 1, b) * fx) * (1 - fy) + (this.cell(a, b + 1) * (1 - fx) + this.cell(a + 1, b + 1) * fx) * fy; }
  /** where one town runs into the next there is no village edge left to draw */
  static full(roofs) { return .75 * smooth(.10, .24, roofs); }
  /** the map of roofs has cells of 2.4 km: where they are neither town nor country the edge of the town would run straight from corner to corner. It frays by some hundred metres instead */
  static fray(f, lat, lon) { if (f <= .02 || f >= .36) return f; const x = lon * Math.cos(lat * RAD); return f + (noise(lat * 110, x * 110, 5.5) * .15 + noise(lat * 420, x * 420, 6.5) * .07) * Math.min(1, (f - .02) * 20, (.36 - f) * 10); }
  /** share of the town at a point as the map of roofs sees it */
  ground(lat, lon) { return Ground.full(Ground.fray(this.roofs(lat, lon), lat, lon)); }
  /** 0..1 at a point; the same everywhere it is asked */
  at(lat, lon) { const n = normal(lat, lon); let v = this.ground(lat, lon); for (const p of this.list) { const d = Math.hypot((lat - p.lat) * KM, (lon - p.lon) * KM * Math.cos(p.lat * RAD)) * 1000; if (d < p.r * 1.6) v = Math.max(v, blob(p, d, p.r, n)); } return v; }
  /** is there any town within km of a point? */
  any(lat, lon, km) { const c = Math.max(.02, Math.cos(lat * RAD)), x0 = Math.floor((lon - km / KM / c + 180) / CELL) - 1, x1 = Math.floor((lon + km / KM / c + 180) / CELL) + 1; for (let y = Math.floor((90 - lat - km / KM) / CELL) - 1; y <= Math.floor((90 - lat + km / KM) / CELL) + 1; y++) for (let x = x0; x <= x1; x++) if (this.cell(x, y) > .1) return true; return this.list.some(p => { let e = p.lon - lon; if (e > 180) e -= 360; if (e < -180) e += 360; return Math.hypot((p.lat - lat) * KM, e * KM * c) < km + p.r * .0016; }); }
  /** do streets grow at a point? at() > .05, found quickly: settlements are looked up in squares of a kilometre and the noise only near an edge */
  town(lat, lon) {
    if (this.ground(lat, lon) > EDGE) return true; if (!this.list.length) return false; const G = 1 / KM, B = this.bins ||= new Map(), a = Math.floor(lat / G), b = Math.floor(lon / G), k = a * 65536 + b; let l = B.get(k); if (!l) { l = []; const la = (a + .5) * G, lo = (b + .5) * G; for (const p of this.list) { let e = p.lon - lo; if (e > 180) e -= 360; if (e < -180) e += 360; if (Math.hypot((p.lat - la) * KM, e * KM * Math.cos(p.lat * RAD)) < .8 + p.r * .0016) l.push(p); } B.set(k, l); }
    let n = null; for (const p of l) { const d = Math.hypot((lat - p.lat) * KM, (lon - p.lon) * KM * Math.cos(p.lat * RAD)) * 1000 / p.r; if (d >= 1.6) continue; if (d * (1 + .55 * MOST) < 1.16) return true; if (blob(p, d * p.r, p.r, n ||= normal(lat, lon)) > EDGE) return true; } return false;
  }
  /** the same for a grid of a chunk: w x w points at LA, LO, about `cell` metres apart, with find(lat, lon) giving a grid position or null */
  paint(LA, LO, w, cell, find) {
    const o = new Float32Array(w * w), share = [0, 0, 0, 0]; let A0 = NaN, B0 = NaN; // the grid is fine and the cells of the map are large: four of them serve long runs of points
    for (let i = 0; i < o.length; i++) { const u = (LO[i] + 180) / CELL - .5, v = (90 - LA[i]) / CELL - .5, a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b; if (a !== A0 || b !== B0) { A0 = a; B0 = b; share[0] = this.cell(a, b); share[1] = this.cell(a + 1, b); share[2] = this.cell(a, b + 1); share[3] = this.cell(a + 1, b + 1); } const f0 = (share[0] * (1 - fx) + share[1] * fx) * (1 - fy) + (share[2] * (1 - fx) + share[3] * fx) * fy, f = f0 <= .02 || f0 >= .36 ? f0 : Ground.fray(f0, LA[i], LO[i]), t = f <= .10 ? 0 : f >= .24 ? 1 : (f - .10) / (.24 - .10); o[i] = .75 * (t * t * (3 - 2 * t)); }
    if (this.list.length) { const NX = normals(w * w); for (const p of this.list) {
      const g = find(p.lat, p.lon); if (!g) continue; const r = Math.max(p.r, cell * .7), k = (p.r / r) ** 2, R = r * 1.6 / (cell * .68) + 1; if (g[0] < -R || g[1] < -R || g[0] > w + R || g[1] > w + R) continue; const cl = Math.cos(p.lat * RAD);
      // surely inside (the noise cannot reach it), surely outside, and between them the frayed edge; squares of kilometres with room for rounding
      const most = k * .75, near2 = (r * .72 / (1 + .55 * MOST) / 1000) ** 2 * .999999, far2 = (r * 1.6 / 1000) ** 2 * 1.000001, f = A / Math.max(70, r * .75), pla = p.lat, plo = p.lon;
      const i0 = Math.max(0, Math.ceil(g[0] - R)), i1 = Math.min(w - 1, Math.floor(g[0] + R)); for (let j = Math.max(0, Math.ceil(g[1] - R)), j1 = Math.min(w - 1, Math.floor(g[1] + R)); j <= j1; j++) for (let q = j * w + i0, q1 = j * w + i1; q <= q1; q++) {
        if (o[q] >= most) continue; let e = LO[q] - plo; if (e > 180) e -= 360; if (e < -180) e += 360; const x = (LA[q] - pla) * KM, y = e * KM * cl, d2 = x * x + y * y; if (d2 > far2) continue; if (d2 < near2) { o[q] = most; continue; }
        const d = Math.hypot(x, y) * 1000; if (d >= r * 1.6) continue; const n = q * 3; if (DONE[q] !== TURN) { DONE[q] = TURN; const lat = LA[q] * RAD, lon = LO[q] * RAD, c = Math.cos(lat); NX[n] = c * Math.cos(lon); NX[n + 1] = c * Math.sin(lon); NX[n + 2] = Math.sin(lat); }
        const t = d / r * (1 + .55 * WAVE.like(NX[n] * f, NX[n + 1] * f, NX[n + 2] * f)); if (t >= 1.25) continue; const s = t <= .72 ? 1 : (t - 1.25) / (.72 - 1.25), v = k * (.75 * (s * s * (3 - 2 * s))); if (v > o[q]) o[q] = v; }
    } }
    return o;
  }
}
// directions of the grid points of the piece being painted, worked out when a village first asks
const WAVE = new Wave(8); let NORMALS = new Float64Array(0), DONE = new Uint32Array(0), TURN = 0;
const normals = n => { if (DONE.length < n) { NORMALS = new Float64Array(n * 3); DONE = new Uint32Array(n); TURN = 0; } if (++TURN === 4294967295) { DONE.fill(0); TURN = 1; } return NORMALS; };
/** one settlement: solid in the middle, frayed at the edge, never a circle */
const blob = (p, d, r, n) => { const f = A / Math.max(70, r * .75), t = d / r * (1 + .55 * noise(n[0] * f, n[1] * f, n[2] * f)); return .75 * smooth(1.25, .72, t); };
/** the ground under one chunk, or null when the file cannot be read; names only where road signs can stand */
export async function under(link, f, l, x, y) { const S = 2 / (1 << l), n = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S), size = A * Math.PI / 2 / (1 << l) / 1000; return link.around(Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG, size * .85 + (l > 11 ? 2 : 0) /* a town is grown a little beyond the piece */, l >= 9, l > 14, l === 14); }
/** position on the grid of a chunk, also a little outside it */
export const finder = (f, l, x, y) => (la, lo) => { const n = normal(la, lo), F = FACES[f], m = dot(n, F[0]), S = 1 << l, g = k => Math.atan(dot(n, F[k]) / m) * 4 / Math.PI; return m < .3 ? null : [((g(1) + 1) / 2 * S - x) * 128 + 1, ((g(2) + 1) / 2 * S - y) * 128 + 1]; };
