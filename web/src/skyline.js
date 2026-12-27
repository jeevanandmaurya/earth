// One plan a city for all its tall buildings (more than about 12 floors, 36 m): where they stand, how high, of which kind. Every piece of ground of every level asks this plan, so the skyline is the same
// from the street and from the horizon. Facts of single cities: data/anthroposphere/skylines.yaml; the rule for all others and the kinds: data/objects/towers.yaml. Nothing is stored for a single tower.
// Pure: the plan follows from the facts, the map (water, rivers, real main roads) and seeds. Workers, tests and tools.
import { hash, clamp, normal, RAD } from './math.js'; import { DRY, TH } from './raster.js'; import { SIZE, WIDTH } from './roads.js';
const M = 111195, G = 250 /* metres: a square of the plan */, LEAST = 36, KEEP = 30000 /* towers a worker remembers */, U = (h, k) => hash(h, k, 77) / 4294967296, key = (a, b) => (a + 4096) * 8192 + b + 4096;
export const OVER = 100, SLIDE = 48; // metres: what the counts mean by a tower; the furthest a tower moves to make room for a small street
/** corners of a rectangle w x d around x, y; a: direction of w */
export const rect = (x, y, a, w, d, more = 0) => { const c = Math.cos(a), s = Math.sin(a), u = w / 2 + more, v = d / 2 + more; return [[x - u * c + v * s, y - u * s - v * c], [x + u * c + v * s, y + u * s - v * c], [x + u * c - v * s, y + u * s + v * c], [x - u * c - v * s, y - u * s + v * c]]; };
/** does a line from x0, y0 to x1, y1 come into a rectangle? */
export function cuts(x, y, a, w, d, x0, y0, x1, y1) { const c = Math.cos(a), s = Math.sin(a), px = (x0 - x) * c + (y0 - y) * s, py = (y0 - y) * c - (x0 - x) * s, dx = (x1 - x0) * c + (y1 - y0) * s, dy = (y1 - y0) * c - (x1 - x0) * s; let t0 = 0, t1 = 1; for (const [p, q, h] of [[px, dx, w / 2], [py, dy, d / 2]]) { if (Math.abs(q) < 1e-9) { if (Math.abs(p) > h) return false; continue; } const u = (-h - p) / q, v = (h - p) / q; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 > t1) return false; } return true; }
const over = (A, B, gap) => { const x = B.x - A.x, y = B.y - A.y, r = (Math.hypot(A.w, A.d) + Math.hypot(B.w, B.d)) / 2 + gap; if (x * x + y * y > r * r) return false; for (const [P, Q] of [[A, B], [B, A]]) { const c = Math.cos(P.a), s = Math.sin(P.a), k = Math.abs(Math.cos(Q.a - P.a)), n = Math.abs(Math.sin(Q.a - P.a)); if (Math.abs(x * c + y * s) > (P.w + Q.w * k + Q.d * n) / 2 + gap || Math.abs(y * c - x * s) > (P.d + Q.w * n + Q.d * k) / 2 + gap) return false; } return true; };
/** squared distance of x, y from piece i of an array of lines [x0, y0, x1, y1, half width] */
const off2 = (a, i, x, y) => { const X = a[i + 2] - a[i], Y = a[i + 3] - a[i + 1], u = x - a[i], v = y - a[i + 1], l = X * X + Y * Y; let t = l > 0 ? (u * X + v * Y) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const p = X * t - u, q = Y * t - v; return p * p + q * q; };
/** short straight lines, found by the square they lie in */
class Lines {
  constructor(size = G) { this.a = new Float32Array(1280); this.n = 0; this.at = new Map(); this.G = size; }
  put(x0, y0, x1, y1, hw) { const G = this.G, e = Math.min(hw, 60) + 8; if (this.n + 5 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } const i = this.n, a = this.a; a[i] = x0; a[i + 1] = y0; a[i + 2] = x1; a[i + 3] = y1; a[i + 4] = hw; this.n += 5;
    const a1 = Math.floor((Math.max(x0, x1) + e) / G), b0 = Math.floor((Math.min(y0, y1) - e) / G), b1 = Math.floor((Math.max(y0, y1) + e) / G); for (let p = Math.floor((Math.min(x0, x1) - e) / G), all = a1 - p < 1 || b1 === b0; p <= a1; p++) for (let q = b0; q <= b1; q++) { if (!all && !cuts((p + .5) * G, (q + .5) * G, 0, G + 2 * e, G + 2 * e, x0, y0, x1, y1)) continue; const k = key(p, q), l = this.at.get(k); l ? l.push(i) : this.at.set(k, [i]); } }
  /** a line of points in parts of a tile whose corner is at X, Y, as far as it comes within R metres of the middle */
  add(p, X, Y, sx, sy, R, hw, W) { let x0 = X + p[0] * sx, y0 = Y - p[1] * sy; for (let i = 2; i < p.length; i += 2) { const x1 = X + p[i] * sx, y1 = Y - p[i + 1] * sy; if ((x0 < R || x1 < R) && (x0 > -R || x1 > -R) && (y0 < R || y1 < R) && (y0 > -R || y1 > -R)) this.put(x0, y0, x1, y1, W ? (W[i / 2 - 1] + W[i / 2]) / 4 + 12 : hw); x0 = x1; y0 = y1; } }
  /** nearest line within r metres: [distance to its middle, number]. More than one square away nothing is seen */
  near(x, y, r) { const G = this.G, a = Math.floor(x / G), b = Math.floor(y / G); let best = r * r, o = -1; for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) { const u = Math.max(i * G - x, x - i * G - G, 0), v = Math.max(j * G - y, y - j * G - G, 0); if (u * u + v * v >= best) continue; const L = this.at.get(key(i, j)); if (L) for (const s of L) { const d = off2(this.a, s, x, y); if (d < best) { best = d; o = s; } } } return o < 0 ? null : [Math.sqrt(best), o]; }
  /** does a rectangle keep `room` metres from the edge of all lines? */
  free(t, room) { const G = this.G, A = this.a, r = Math.sqrt(t.w * t.w + t.d * t.d) / 2, a1 = Math.floor((t.x + r) / G), b0 = Math.floor((t.y - r) / G), b1 = Math.floor((t.y + r) / G); for (let a = Math.floor((t.x - r) / G); a <= a1; a++) for (let b = b0; b <= b1; b++) { const L = this.at.get(key(a, b)); if (L) for (const s of L) { const e = A[s + 4] + room, z = r + e; if (off2(A, s, t.x, t.y) < z * z && cuts(t.x, t.y, t.a, t.w + 2 * e, t.d + 2 * e, A[s], A[s + 1], A[s + 2], A[s + 3])) return false; } } return true; }
  angle(s) { const A = this.a; return Math.atan2(A[s + 3] - A[s + 1], A[s + 2] - A[s]); }
}
/** the map under one city, in metres east and north of its middle */
class Ground {
  constructor(lat, lon, km, maps) {
    this.lat = lat; this.lon = lon; this.k = M * Math.cos(lat * RAD); this.maps = maps; this.roads = new Lines(); this.rivers = new Lines(); const R = km * 1000 + 500, sx = 7.5 * this.k, sy = 7.5 * M, left = tx => { let l = tx * 7.5 - 180 - lon; if (l > 180) l -= 360; if (l < -190) l += 360; return l * this.k; }, m = normal(lat, lon), far = r => r.n && m[0] * r.n[0] + m[1] * r.n[1] + m[2] * r.n[2] < Math.cos(Math.min(3, (r.r + R * 1.5) / 6371000 * 1.02)); /* lines know a circle round themselves */
    for (const [q, L] of maps.cells) { const X = left(q % 192 >> 2), Y = (90 - (q / 192 >> 2) * 7.5 - lat) * M; for (const l of L) if (l.real && !l.tunnel && !far(l)) this.roads.add(l.p, X, Y, sx, sy, R, WIDTH[l.cl] / 2); }
    for (const t of maps.tiles.values()) if (t) { const X = left(t.tx), Y = (90 - t.ty * 7.5 - lat) * M; for (const r of t.rivers) if (r.W && !far(r)) this.rivers.add(r.p, X, Y, sx, sy, R, 0, r.W); }
  }
  geo(x, y) { return [this.lat + y / M, this.lon + x / this.k]; }
  tile(lat, lon) { const a = (Math.floor((lon + 180) / 7.5) + 48) % 48, b = clamp((90 - lat) / 7.5 | 0, 0, 23); return this.maps.tiles.get(b * 48 + a) || null; }
  /** number of the sample of the 3.7 km maps of a tile */
  at(t, lat, lon) { return (clamp((90 - lat) / 7.5 * 225 - t.ty * 225 + 1, 0, TH - 1) | 0) * TH + (clamp(((lon + 540) % 360) / 7.5 * 225 - t.tx * 225 + 1, 0, TH - 1) | 0); }
  level(x, y) { const la = this.lat + y / M, lo = this.lon + x / this.k, t = this.tile(la, lo); return t ? t.level[this.at(t, la, lo)] : 0; }
  /** is it water? nothing is known: it is */
  wet(x, y) {
    const la = this.lat + y / M, lo = this.lon + x / this.k, t = this.tile(la, lo); if (!t) return true; const v = t.level[this.at(t, la, lo)]; t.far = false; if (v !== DRY && t.height(la, lo) < v + 1.6) return true;
    const L = this.rivers.at.get(key(Math.floor(x / G), Math.floor(y / G))), A = this.rivers.a; if (L) for (const s of L) if (off2(A, s, x, y) < A[s + 4] * A[s + 4]) return true; return false;
  }
  /** water on a square and round it, in steps of 50 m, or null where there is none */
  shore(a, b) { let near = false; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (this.rivers.at.has(key(a + i, b + j))) near = true; const x = a * G, y = b * G; for (let v = -50; v < 320 && !near; v += 90) for (let u = -50; u < 320 && !near; u += 90) near = this.wet(x + u, y + v); if (!near) return null; const B = new Uint8Array(256); let any = false; for (let j = 0; j < 16; j += 2) for (let i = 0; i < 16; i += 2) if (this.wet(x + (i - 2) * 25, y + (j - 2) * 25)) { any = true; B[j * 16 + i] = B[j * 16 + i + 1] = B[j * 16 + 16 + i] = B[j * 16 + 17 + i] = 1; } return any ? B : null; }
}
export class Skyline {
  /** objects: Objects of objects.js; facts: skylines.yaml; places: [[name, lat, lon, people]] */
  constructor(objects, facts, places) {
    this.O = objects; this.cities = []; this.plans = new Map(); this.on = true; const big = (places || []).filter(p => p[3] >= 50000), far = (p, c) => Math.hypot(p[1] - c.lat, ((p[2] - c.lon + 540) % 360 - 180) * Math.cos(c.lat * RAD)) * M / 1000;
    for (const id in facts || {}) { const f = facts[id], [lat, lon] = f.at, to = f.spread_km[1], c = { id, lat, lon, fact: f, people: 0, cover: Math.max(to, 6) }; let km = to; for (const g of f.groups) km = Math.max(km, far([0, g[0], g[1]], c) + g[2] * 1.9); for (const l of f.lone || []) km = Math.max(km, far([0, l[0], l[1]], c)); c.km = km + 1; this.cities.push(c); }
    const known = this.cities.slice(); for (const p of big) { let own = null; for (const c of known) if (Math.abs(p[1] - c.lat) < .4 && far(p, c) < c.cover) { own = c; c.people = Math.max(c.people, p[3] / 1e6); } if (!own) { const n = p[3] / 1e6; this.cities.push({ id: p[0], lat: p[1], lon: p[2], fact: null, people: n, km: wide(n) * 1.1 + 1.5 }); } }
    this.cities.forEach((c, i) => { c.n = i; c.seed = hash(Math.round(c.lat * 1e3), Math.round(c.lon * 1e3), 5); });
  }
  /** cities whose plan reaches into a circle */
  near(lat, lon, km) { const o = [], k = Math.cos(lat * RAD); for (const c of this.cities) { const r = (km + c.km) * 1000 / M, y = c.lat - lat; if (y > r || -y > r) continue; let x = c.lon - lon; if (x > 180) x -= 360; if (x < -180) x += 360; if (Math.abs(x * k) <= r) o.push(c); } return o; }
  /** makes sure the plans around a point are known. get: { tile(tx, ty) -> Tile or null, cell(cx, cy) -> real roads (roads.js) }, both may be promises */
  async ready(lat, lon, km, get) { for (const c of this.near(lat, lon, km)) if (!this.plans.has(c.n)) await (c.busy ||= this.load(c, get).then(m => { if (!this.plans.has(c.n)) this.keep(c, plan(c, this.O, m)); }).finally(() => { c.busy = null; })); }
  keep(c, p) { this.plans.delete(c.n); this.plans.set(c.n, p); let n = 0; for (const q of this.plans.values()) n += q.list.length + 20; for (const [k, q] of this.plans) { if (n < KEEP) break; if (q === p) continue; this.plans.delete(k); n -= q.list.length + 20; } return p; }
  async load(c, get) {
    const m = { tiles: new Map(), cells: new Map() }, dy = (c.km + .6) * 1000 / M, dx = dy / Math.max(.05, Math.cos(c.lat * RAD)), jobs = [], each = (s, w, h, f) => { for (let y = Math.max(0, Math.floor((90 - c.lat - dy) / s)); y <= Math.min(h - 1, Math.floor((90 - c.lat + dy) / s)); y++) for (let x = Math.floor((c.lon - dx + 180) / s); x <= Math.floor((c.lon + dx + 180) / s); x++) f((x + w) % w, y); };
    each(7.5, 48, 24, (x, y) => { m.tiles.set(y * 48 + x, null); jobs.push(Promise.resolve(get.tile(x, y)).then(t => m.tiles.set(y * 48 + x, t))); }); each(SIZE, 192, 96, (x, y) => { m.cells.set(y * 192 + x, []); jobs.push(Promise.resolve(get.cell(x, y)).then(l => m.cells.set(y * 192 + x, l))); }); await Promise.all(jobs); return m;
  }
  /** calls f(tower, place) for every tower within km of a point. view: the streets of the town (View of city.js) for pieces from which the small streets can be seen: there a tower steps aside for them */
  each(lat, lon, km, view, f) {
    if (!this.on) return; for (const c of this.near(lat, lon, km)) { const P = this.plans.get(c.n); if (!P || !P.list.length) continue; const x = ((lon - c.lon + 540) % 360 - 180) * P.k, y = (lat - c.lat) * M, r = km * 1000, a0 = Math.floor((x - r) / G), a1 = Math.floor((x + r) / G), b0 = Math.floor((y - r) / G), b1 = Math.floor((y + r) / G);
      const cell = Q => { if (view && !Q.done) step(P, Q, view); for (const t of Q.list) { const s = view ? t.near : t; if (s.x > x - r && s.x < x + r && s.y > y - r && s.y < y + r) f(t, s, P.lat + s.y / M, P.lon + s.x / P.k); } }; if ((a1 - a0) * (b1 - b0) > P.cells.size) { for (const Q of P.cells.values()) if (Q.a >= a0 && Q.a <= a1 && Q.b >= b0 && Q.b <= b1) cell(Q); } else for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const Q = P.cells.get(key(a, b)); if (Q) cell(Q); } }
  }
}
/** km from the middle of a town of so many million people to its edge */
const wide = n => clamp(Math.sqrt(n * 1e6 / 5500 / Math.PI), 1.3, 20);
/** a tower steps aside for the small streets of its square, at most SLIDE metres; where there is no room it gets slimmer */
function step(P, Q, view) {
  Q.done = true; const e = G / 2 + 90, x = (Q.a + .5) * G, y = (Q.b + .5) * G, S = new Lines(125), la = P.lat + y / M, lo = P.lon + x / P.k, A = P.roads.a, seen = new Set(); for (let b = Q.b - 1; b <= Q.b + 1; b++) for (let a = Q.a - 1; a <= Q.a + 1; a++) for (const s of P.roads.at.get(key(a, b)) || []) if (!seen.has(s)) { seen.add(s); S.put(A[s], A[s + 1], A[s + 2], A[s + 3], A[s + 4]); }
  for (const l of view.lines([lo - e / P.k, la - e / M, lo + e / P.k, la + e / M])) for (let i = 2; i < l.p.length; i += 2) S.put((l.p[i - 1] - P.lon) * P.k, (l.p[i - 2] - P.lat) * M, (l.p[i + 1] - P.lon) * P.k, (l.p[i] - P.lat) * M, l.hw);
  const near = [], had = [], wet = q => Q.wet && rect(q.x, q.y, q.a, q.w, q.d, 6).some(([x, y]) => Q.wet[clamp(Math.floor((y - Q.b * G) / 25) + 3, 0, 15) * 16 + clamp(Math.floor((x - Q.a * G) / 25) + 3, 0, 15)]); for (let b = Q.b - 1; b <= Q.b + 1; b++) for (let a = Q.a - 1; a <= Q.a + 1; a++) if (a !== Q.a || b !== Q.b) near.push(...P.cells.get(key(a, b))?.list || []);
  for (const t of Q.list) {
    const s = S.near(t.x, t.y, 45); let a = t.a; if (s && !t.row) { a = S.angle(s[1]); while (a > Math.PI / 4 + t.a) a -= Math.PI / 2; while (a < t.a - Math.PI / 4) a += Math.PI / 2; } /* its long side stays where it was */
    look: for (const k of [1, .84, .7, .56]) for (let r = 0; r <= SLIDE; r += 8) for (let i = 0, n = r ? 6 + r / 8 : 1; i < n; i++) { const z = (i + (r & 8 ? .5 : 0)) / n * 2 * Math.PI, q = { x: t.x + Math.cos(z) * r, y: t.y + Math.sin(z) * r, a, w: t.w * k, d: t.d * k }; if (!S.free(q, 2.2) || had.some(o => over(o, q, 5)) || r && (near.some(o => over(o, q, 5)) || wet(q))) continue; t.near = q; break look; }
    if (!t.near) { t.near = { x: t.x, y: t.y, a, w: t.w * .56, d: t.d * .56, tight: true }; } had.push(t.near);
  }
}
/** all towers of a city: { list: [tower], cells }. A tower: x, y metres from the middle of the city, a direction of its width (from east to north), w, d, h metres, kind, seed; look: seed of its colours (equal in a group); lat, lon */
export function plan(city, O, maps) { const T = [...maps.tiles.values()].filter(Boolean), was = T.map(t => [t.look, t.far]); for (const t of T) t.look = (x, y) => maps.tiles.get(y * 48 + x) || null; try { return grow(city, O, maps); } finally { T.forEach((t, i) => { [t.look, t.far] = was[i]; }); } }
function grow(city, O, maps) {
  const F = city.fact, g = new Ground(city.lat, city.lon, city.km, maps), Z = O.place(city.lat, city.lon), A = O.kind('tower').amount, S = city.seed, P = city.people, of = k => O.value(A[k], Z), list = [], cells = new Map(), R = wide(P), free = (F?.free || []).map(([la, lo, km, m]) => [(lo - city.lon) * g.k, (la - city.lat) * M, km * 1000, m]); let N = 0, over100 = 0;
  if (!F && Z.keys.includes('europe')) free.push([0, 0, Math.min(1500, R * 280), 42]); // old towns stay low
  const high = new Map(), kindOf = (group, h, m) => { for (let i = 0; i < 7; i++) { const k = O.pick(group, Z, hash(h, i, 3)); if (!k) break; const r = k.rules?.high; if (!r || m >= r[0] && m <= r[1]) return k; } return O.kind(group === 'office' ? m > 300 ? 'tapered' : 'glass_prism' : m > 230 ? 'glass_flats' : 'slim_flats'); };
  const low = (t, h) => { for (const [x, y, r, m] of free) if (h > m && (t.x - x) ** 2 + (t.y - y) ** 2 < r * r) return true; return false; };
  const taken = (t, gap) => { const a = Math.floor(t.x / G), b = Math.floor(t.y / G); for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) { const Q = cells.get(key(i, j)); if (Q) for (const o of Q.list) if (over(o, t, gap)) return true; } return false; };
  const dry = t => { if (g.wet(t.x, t.y)) return false; for (const [x, y] of rect(t.x, t.y, t.a, t.w, t.d, 12)) if (g.wet(x, y)) return false; return true; };
  const add = t => { const a = Math.floor(t.x / G), b = Math.floor(t.y / G), k = key(a, b); let Q = cells.get(k); if (!Q) cells.set(k, Q = { a, b, list: [], wet: null, done: false }); Q.list.push(t); list.push(t); if (t.h > OVER) over100++; [t.lat, t.lon] = g.geo(t.x, t.y); return true; };
  const make = (kind, h, seed, look) => { const v = O.differ(kind, Z, look), [w, d] = kind.size_m, s = kind.parts.slim * Math.min(h, 210 + h * .3); /* very high ones are slimmer */ return { x: 0, y: 0, a: 0, w: clamp(Math.max(w * v.wide, s), 12, 130), d: clamp(Math.max(d * v.deep, s * .85), 11, 120), h, kind, seed, look, vary: v }; };
  /** try to set a tower down at x, y: beside the nearest main road or as the ground lies */
  const stand = (t, x, y, a, h, gap = 8) => { t.x = x; t.y = y; t.a = a; const r = g.roads.near(x, y, 170); if (r) { const s = r[1], A = g.roads.a; let z = g.roads.angle(s); if (z > Math.PI / 2) z -= Math.PI; if (z < -Math.PI / 2) z += Math.PI; t.a = z; if (U(h, 1) < .62) { const nx = -Math.sin(z), ny = Math.cos(z), o = (x - A[s]) * nx + (y - A[s + 1]) * ny, want = Math.sign(o || 1) * (A[s + 4] + 6 + 10 * U(h, 2) + t.d / 2); t.x += nx * (want - o); t.y += ny * (want - o); } } return !low(t, t.h) && !taken(t, gap) && g.roads.free(t, 5) && dry(t); };
  const falls = F ? F.above_150m && F.above_100m > F.above_150m ? 50 / Math.log(F.above_100m / F.above_150m) : of('reach') : of('reach');
  // 1. single ones that everybody knows
  for (const [la, lo, h] of F?.lone || []) { const s = hash(S, N++, 1), kind = kindOf('office', s, h), t = make(kind, h, s, s); t.lone = true; const x = (lo - city.lon) * g.k, y = (la - city.lat) * M; let done = false; for (let i = 0; i < 40 && !done; i++) { const z = i * 2.4, r = Math.sqrt(i) * 22; t.x = x + Math.cos(z) * r; t.y = y + Math.sin(z) * r; const q = g.roads.near(t.x, t.y, 200); t.a = q ? g.roads.angle(q[1]) : 0; done = !taken(t, 8) && g.roads.free(t, 4) && dry(t); } if (done) add(t); }
  // 2. groups: the highest in the middle, falling off outwards
  const total = F ? F.above_100m : Math.floor(of('over_100') * P ** 1.15 + U(S, 9) * .8), top = F ? F.tallest : 100 + falls * Math.log(Math.max(1, total) * 1.3), flats = of('flats') * 100;
  const groups = F ? F.groups : total || of('mid') * P > 3 ? [[city.lat, city.lon, .22 + .36 * Math.sqrt(P), .16 + .24 * Math.sqrt(P), U(S, 10) * 180, Math.ceil(total * .6), top, flats]] : [];
  /** one tower somewhere in an ellipse, u: 0 its middle, 1 its edge */
  const inside = (c, h, i, u, t, gap) => { const z = U(h, i * 3 + 20) * 2 * Math.PI, r = u + i * .035, p = Math.cos(z) * r * c.L, q = Math.sin(z) * r * c.W; return stand(t, c.x + p * c.c - q * c.s, c.y + p * c.s + q * c.c, c.a, hash(h, i, 4), gap) && add(t); };
  const E = groups.map(([la, lo, L, W, dir, n, m, fl]) => { const a = (90 - dir) * RAD; return { x: (lo - city.lon) * g.k, y: (la - city.lat) * M, L: L * 1000, W: W * 1000, a, c: Math.cos(a), s: Math.sin(a), n, m, fl }; });
  for (const c of E) { const land = (x, y) => { let n = 0; for (let i = 0; i < 24; i++) { const z = i * 2.4, r = Math.sqrt((i + .5) / 24), p = Math.cos(z) * r * c.L, q = Math.sin(z) * r * c.W; if (!g.wet(x + p * c.c - q * c.s, y + p * c.s + q * c.c)) n++; } return n / 24; }; let best = land(c.x, c.y); if (best < .4) { const { x, y } = c; for (let i = 1; i < 60 && best < .6; i++) { const z = i * 2.4, r = Math.sqrt(i) * 330, X = x + Math.cos(z) * r, Y = y + Math.sin(z) * r, l = land(X, Y); if (l > best + .1) { best = l; c.x = X; c.y = Y; } } } } // new ground that the height map still has as sea: the group stands on the nearest shore
  for (const c of E) for (let i = 0; i < c.n; i++) { const s = hash(S, N++, 2), h = i ? clamp(100.5 + falls * Math.log(c.n / (i + .4)), 100.5, 100 + (c.m - 100) * .94) : c.m, group = U(s, 1) * 100 < c.fl ? 'flats' : 'office', kind = kindOf(group, s, h), t = make(kind, h, s, s); for (let k = 0; k < 34; k++) if (inside(c, s, k, clamp(Math.sqrt((i + .5) / c.n) * .8 + (U(s, 40 + k) - .5) * .5, 0, 1.05), t, k > 20 ? 4 : 8)) break; }
  // 3. estates of equal blocks in rows, where the town ends
  const build = (x, y, h) => {
    const kind = O.pick('estate', Z, h); if (!kind) return; const v = O.differ(kind, Z, h), m = kind.amount, floors = Math.round(v.floors), tall = floors * kind.parts.floor_m + (kind.parts.podium ? 6 : 1), n = Math.round(m.blocks[0] + (m.blocks[1] - m.blocks[0]) * U(h, 3) ** 1.5), T = make(kind, tall, h, h), r = g.roads.near(x, y, 240); let a = r ? g.roads.angle(r[1]) : U(h, 4) * Math.PI; if (m.south) { a = (U(h, 5) - .5) * .5; } else if (a > Math.PI / 2) a -= Math.PI;
    const gx = T.w + clamp(tall * .22, 12, 26), gy = T.d + clamp(tall * m.apart, 18, 75), cols = Math.max(1, Math.round(Math.sqrt(n * gy / gx))), c = Math.cos(a), s = Math.sin(a); let left = n; for (let i = 0; left > 0 && i < n * 2.2; i++) { const p = (i % cols - (cols - 1) / 2) * gx + (Math.floor(i / cols) & 1) * gx * .15, q = (Math.floor(i / cols) - (n / cols - 1) / 2) * gy, b = { ...T, x: x + p * c - q * s, y: y + p * s + q * c, a, seed: hash(h, i, 6), row: true }; if (low(b, b.h) || taken(b, 9) || !g.roads.free(b, 6) || !dry(b)) continue; add(b); left--; } };
  const ring = (from, to, h, i, e) => { const r = (from + (to - from) * U(h, i * 2 + 60) ** e) * 1000, z = U(h, i * 2 + 61) * 2 * Math.PI; return [Math.cos(z) * r, Math.sin(z) * r]; }, town = (x, y) => { const [la, lo] = g.geo(x, y), t = g.tile(la, lo); return t ? t.urban[g.at(t, la, lo)] / 255 : 0; };
  const estates = Math.min(130, Math.floor(of('estates') * P ** .85 * .8 + U(S, 11))), far = Math.min(city.km - .8, R); for (let i = 0; i < estates; i++) { const h = hash(S, i, 7); for (let k = 0; k < 5; k++) { const [x, y] = ring(far * .4, far * .97, h, k, .75); if (g.wet(x, y) || P > .3 && town(x, y) < .15) continue; build(x, y, h); break; } }
  // 4. all others, a few beside each other: what is left above 100 m, then those below
  const [f0, f1] = F ? F.spread_km : [R * .1, R * .85], bunch = (n, most, tall, inGroups) => { let miss = 0; for (let i = 0; i < n && miss < n * .6 + 40;) { const h = hash(S, N++, 8), k = Math.min(n - i, 1 + Math.floor(U(h, 1) ** 2 * most)), c0 = inGroups && E.length && U(h, 2) < (F ? .5 : .65) ? E[pickBy(E, U(h, 3))] : null, c = c0 ? { ...c0, L: c0.L * 1.5 + 150, W: c0.W * 1.5 + 200 } : null, [x, y] = c ? [0, 0] : ring(f0, f1, h, 1, 1.15); if (!c && (g.wet(x, y) || (P > .3 || F) && town(x, y) < .1)) { miss++; continue; }
      const m = tall(U(h, 4)), kind = kindOf(U(h, 5) * 100 < (c ? c.fl : 88) ? 'flats' : 'office', h, m), e = c || { x, y, L: 60 + 40 * k, W: 60 + 40 * k, a: 0, c: 1, s: 0 }; let got = 0; for (let j = 0; j < k; j++) { const s = hash(h, j, 9), t = make(kind, m > OVER ? m : Math.min(99, m * (1 + (c ? .3 : .06) * (U(s, 1) - .5))), s, c ? s : h); for (let q = 0; q < 9; q++) if (inside(e, s, q, c ? .25 + .75 * U(s, 50 + q) : Math.sqrt(U(s, 50 + q)), t, 8)) { got++; break; } } if (got) i += got; else miss++; } };
  const rest = total - over100; if (rest > 0) bunch(rest, 7, u => clamp(100.5 + falls * .8 * -Math.log(Math.max(u, .004)), 100.5, Math.max(101, 100 + (top - 100) * .8)), false);
  const some = Math.round(F ? F.mid : Math.min(1500, of('mid') * P + U(S, 12) * .6)); bunch(some, 5, u => LEAST + 3 + 56 * u ** 1.5, true);
  list.sort((p, q) => q.h - p.h || p.seed - q.seed); for (const Q of cells.values()) Q.list.sort((p, q) => q.h - p.h || p.seed - q.seed);
  // water beside the towers, for step(): the maps themselves are not kept
  for (const Q of cells.values()) Q.wet = g.shore(Q.a, Q.b);
  return { lat: city.lat, lon: city.lon, k: g.k, list, cells, roads: g.roads, over: over100 };
}
const pickBy = (E, r) => { let t = 0; for (const c of E) t += c.n + .1; r *= t; for (let i = 0; i < E.length; i++) if ((r -= E[i].n + .1) < 0) return i; return 0; };
