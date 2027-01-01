// The land is grown, not stored: forests, fields, meadows, deserts and towns come out of their causes (fast/grow.wasm, source pipeline/grow). Here the causes of a map tile are put together.
// Causes only: ground, water, climate, soil, people and since when they live there, and for blocks of 15 km the mixture of what grows there. No picture, no map of cells.
// The learner reads the same packets (pipeline/grow/packets.mjs), so it learns from exactly what the app sees.
import { A, DEG, faceRow, tanQ } from './math.js';
const LEAKS = ['canopy', 'evergreen'], clamp = (v, a, b) => v < a ? a : v > b ? b : v, NODES = new WeakMap(), N = 452;
/** facts of climate and soil at the nodes round a tile. L: open() of landcolor.js. Plant cover itself is no cause */
function nodes(L, tx, ty) {
  let keep = NODES.get(L); if (!keep) NODES.set(L, keep = { ids: L.names.map((k, i) => i).filter(i => !LEAKS.includes(L.names[i])), g: L.names.length }); const { ids, g } = keep, f = ids.length + 3, s = L.step, r0 = Math.floor((ty * 7.5 - .05) / s - .5), c0 = Math.floor((tx * 7.5 - .05) / s - .5), nr = Math.ceil(7.6 / s) + 2, nc = nr, o = new Float32Array(nr * nc * f);
  for (let j = 0, p = 0; j < nr; j++) for (let i = 0; i < nc; i++, p += f) { const n = clamp(r0 + j, 0, L.rows - 1) * L.cols + (c0 + i + L.cols) % L.cols; let lo = 9, hi = -9, all = 0; for (let m = 0; m < 4; m++) { const F = L.raw(n, m * 3 + .5), v = F[g] * .25 + .4; if (!m) for (let k = 0; k < ids.length; k++) o[p + k] = short(F[ids[k]]); lo = Math.min(lo, v); hi = Math.max(hi, v); all += v / 4; } o[p + f - 3] = short(lo); o[p + f - 2] = short(all); o[p + f - 1] = short(hi); }
  return { o, r0, c0, nr, nc, f, s };
}
/** rivers as points [x, y, width] in cells of the tile; a first number of -1e9 begins a new one */
function lines(list) { let n = 0; for (const l of list) n += l.p.length / 2 * 3 + 3; const o = new Float32Array(n); let k = 0; for (const l of list) { o[k] = -1e9; k += 3; for (let i = 0; i < l.p.length; i += 2) { o[k++] = l.p[i] * 450 + 1; o[k++] = l.p[i + 1] * 450 + 1; o[k++] = l.W ? l.W[i / 2] : l.w; } } return o; }
/** a number without its last bits. The stored facts can only be read with exactly the causes they were written with, and browsers differ in the last bit of a logarithm */
const short = v => { const c = Math.fround(v * 4097); return Math.fround(c - Math.fround(c - Math.fround(v))); };
/** what the worker that holds the map knows of a tile. t: a Tile (raster.js), base: the coarse world, W: people (world.js) or null */
export function gather(t, base, W) {
  const { tx, ty } = t, lat = y => 90 - ty * 7.5 - (y - .5) / 60, lon = x => tx * 7.5 - 180 + (x - .5) / 60, grid = (n, gap, from, f) => { const o = new Float32Array(n * n); for (let j = 0, k = 0; j < n; j++) { const la = clamp(lat(from + j * gap), -89.99, 89.99); for (let i = 0; i < n; i++, k++) o[k] = f(la, (lon(from + i * gap) + 540) % 360 - 180); } return o; };
  const warm = new Float32Array(578), ice = new Float32Array(12482); { const m = base.warm || (base.warmest(0, 0, 0), base.warm), cold = base.cold ||= (() => { const c = new Int8Array(64800).fill(127); for (let i = 0; i < base.temp.length; i++) { const k = i % 64800; if (base.temp[i] < c[k]) c[k] = base.temp[i]; } return c; })(), at = (a, la, lo) => { const x = lo + 179.5, y = clamp(89.5 - la, 0, 179), i = Math.floor(x), j = Math.min(178, y | 0), u = x - i, v = y - j, p = j * 360 + (i + 360) % 360, r = j * 360 + (i + 361) % 360; return ((a[p] * (1 - u) + a[r] * u) * (1 - v) + (a[p + 360] * (1 - u) + a[r + 360] * u) * v) / 2; }; warm.set(grid(17, 30, -15, (a, b) => at(m, a, b))); warm.set(grid(17, 30, -15, (a, b) => at(cold, a, b)), 289); }
  ice.set(grid(79, 6, -9, (a, b) => base.glacier ? base.iceAt(a, b) : 0)); ice.set(grid(79, 6, -9, (a, b) => base.rock ? base.rock.get(base.idx(a, b)) : 0), 6241);
  return [t.h, t.level, t.kg, t.urban, grid(232, 2, -6, (a, b) => W ? short(Math.log1p(W.get('people', a, b, 1) || 0)) : 0), grid(59, 8, -8, (a, b) => W ? short(W.get('height', a, b, 2) || 0) : 0), grid(59, 8, -8, (a, b) => W ? short(W.get('decade', a, b, 2) || 0) : 0), warm, ice, lines(t.courses || t.rivers)];
}
/** parts one behind the other, each at a multiple of 16, with a list of where they are */
function parcel(parts) {
  let n = 4 + 8 * parts.length; const head = [parts.length], at = parts.map(p => { n = n + 15 & ~15; const a = n; n += p.byteLength; head.push(a, p.byteLength); return a; }), o = new Uint8Array(n + 3 & ~3); o.set(new Uint8Array(Uint32Array.from(head).buffer)); parts.forEach((p, i) => o.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at[i])); return o;
}
/** the whole packet. G: from gather(), L: climate and soil, mix: { step, data } the stored mixtures, near: the same of the eight tiles around, row by row (null: sea), start: how their code begins. more: other parts, for the learner */
export function packet(tx, ty, G, L, mix, near, start, more = []) {
  const around = new Uint8Array(64 + near.reduce((a, t) => a + (t ? t.data.length : 0), 0)), sizes = new DataView(around.buffer); { let o = 64; near.forEach((t, k) => { sizes.setInt32(k * 8, t ? t.step : 0, true); sizes.setInt32(k * 8 + 4, t ? t.data.length : 0, true); if (t) { around.set(t.data, o); o += t.data.length; } }); }
  const q = nodes(L, tx, ty), parts = [Float32Array.of(tx, ty, mix.step, q.r0, q.c0, q.nr, q.nc, q.f, q.s), ...G.slice(0, 7), q.o, ...G.slice(7), mix.data, start, around, ...more];
  return parcel(parts);
}
/** growth.bin: u32 n, what was learned (net.rs), u32 count, for each tile u8 tx, u8 ty, u16 0, u32 length, then what had to be stored for each, because no cause tells it */
export function learned(b) { const d = new DataView(b.buffer, b.byteOffset, b.byteLength), n = d.getUint32(0, true), c = d.getUint32(4 + n, true), at = new Map(); let p = 8 + n + 8 * c; for (let i = 0, o = 8 + n; i < c; i++, o += 8) { const m = d.getUint32(o + 4, true); at.set(b[o] + '_' + b[o + 1], b.subarray(p, p += m)); } return { net: b.slice(4, 4 + n), at }; }
/** the engine. code: grow.wasm, as bytes or compiled, net: what was learned */
export class Engine {
  constructor(code, net) { this.x = new WebAssembly.Instance(code instanceof WebAssembly.Module ? code : new WebAssembly.Module(code), {}).exports; this.x.learn(this.put(net)); }
  put(b) { const p = this.x.room(b.length); new Uint8Array(this.x.memory.buffer, p, b.length).set(b); return b.length; }
  /** { s: shares of the 11 classes in 452 x 452 cells, each sums to 16384; lean: how wood and fields lean in blocks of 8 x 8 cells, see lean() in land.rs } */
  grow(b) { const at = this.x.tile(this.put(b)); if (this.x.astray()) console.warn('the stored facts of a tile do not fit its causes: it is shown without them'); const m = this.x.memory.buffer; return { s: new Uint16Array(m, at, N * N * 11).slice(), lean: new Float32Array(m, this.x.lean(), 57 * 57 * 2).slice() }; }
}
/** the facts of the whole Earth, for World in pipeline/grow/src/world.rs. facts, rules, cover: the files */
export function earth(facts, rules, cover) {
  const n = new DataView(facts.buffer, facts.byteOffset).getUint32(0, true), text = new TextDecoder(), h = JSON.parse(text.decode(facts.subarray(4, 4 + n))), r = JSON.parse(text.decode(rules)), id = Object.fromEntries(h.layers.map((l, i) => [l.name, i])), extra = h.layers.map((l, i) => i).filter(i => !h.layers[i].name.includes('#')), ns = 11 + extra.length, KEYS = ['ndvi', 'rain', 'snow', 'temp'], F = Float64Array; if (r.names.length !== ns || id.evergreen !== id.canopy + 1) throw Error('growth: rules and facts do not belong together');
  return parcel([F.of(h.rows, h.cols, h.layers.length, ns, h.mask, h.step, h.lapse, id.evergreen, ...KEYS.flatMap(k => [id[k + '#0'], h.basis[k].modes.length]), id.height), F.from(h.layers.flatMap(l => [l.k, l.lo, l.step, l.at])), F.from(KEYS.flatMap(k => [...h.basis[k].mean, ...h.basis[k].modes.flat()])), F.from([...r.mean, ...r.sd, ...r.B.flat(), ...r.low, ...r.high, ...r.ice, r.snow.power, r.snow.hide_evergreen, r.snow.hide_other, r.snow.most, r.snow.from, ...r.snow.colour]), F.from(extra), facts.subarray(4 + n), cover, F.from(h.regions ? [h.regions.rows, h.regions.cols, h.regions.step, h.regions.zero, ...h.regions.at] : [])]);
}
/** the whole Earth, see globeworker.js. code: grow.wasm */
export class Globe {
  constructor(code, facts, rules, cover) { this.X = new WebAssembly.Instance(new WebAssembly.Module(code), {}).exports; this.put(earth(facts, rules, cover)); this.X.world(this.bytes); }
  put(b) { this.bytes = b.byteLength; const at = this.X.room(b.byteLength); new Uint8Array(this.X.memory.buffer, at, b.byteLength).set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); }
  got(at) { return new Uint8Array(this.X.memory.buffer, at, this.X.size()); }
  /** one picture for each month 0 .. 11, in the order asked for */
  months(list) { const k = [...new Set(list)].sort((a, b) => a - b), all = this.got(this.X.globe(k.reduce((s, m) => s | 1 << m, 0))), n = all.length / k.length; return list.map(m => all.slice(k.indexOf(m) * n, (k.indexOf(m) + 1) * n)); }
  /** colours of the eleven surfaces at a place, linear r, g, b each; month 0 .. 12, 0: the middle of January */
  surfaces(la, lo, month) { return new Float32Array(this.got(this.X.surfaces(la, lo, month)).slice().buffer); }
  /** at: latitude, longitude of points `cell` metres apart; 6 bytes for each */
  far(at, cell) { this.put(at); return this.got(this.X.far(at.length / 2, cell)).slice(); }
}
/** latitude and longitude of the 131 x 131 points of a piece of ground, as Terrain.lay sets them, and how many metres lie between two */
export function grid(f, l, x, y) { const n = 131, S = 2 / (1 << l), st = S / 128, U = Float64Array.from({ length: n }, (_, k) => tanQ(-1 + x * S + (k - 1) * st)), P = new Float64Array(n * 3), q = new Float64Array(n * n * 2); for (let j = 0, o = 0; j < n; j++) { faceRow(f, U, tanQ(-1 + y * S + (j - 1) * st), n, P, 0); for (let i = 0; i < n; i++) { q[o++] = Math.asin(Math.max(-1, Math.min(1, P[i * 3 + 2]))) * DEG; q[o++] = Math.atan2(P[i * 3 + 1], P[i * 3]) * DEG; } } return [q, A * Math.PI / 2 / (1 << l) / 128]; }
