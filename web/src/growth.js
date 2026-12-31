// The land is grown, not stored: forests, fields, meadows, deserts and towns come out of their causes (fast/grow.wasm, source pipeline/grow). Here the causes of a map tile are put together.
// Causes only: ground, water, climate, soil, people and since when they live there, and for blocks of 15 km the mixture of what grows there. No picture, no map of cells.
// The learner reads the same packets (pipeline/grow/packets.mjs), so it learns from exactly what the app sees.
const LEAKS = ['canopy', 'evergreen'], clamp = (v, a, b) => v < a ? a : v > b ? b : v, NODES = new WeakMap(), N = 452;
/** facts of climate and soil at the nodes round a tile. L: open() of landcolor.js. Plant cover itself is no cause */
function nodes(L, tx, ty) {
  let keep = NODES.get(L); if (!keep) NODES.set(L, keep = { ids: L.names.map((k, i) => i).filter(i => !LEAKS.includes(L.names[i])), g: L.names.length }); const { ids, g } = keep, f = ids.length + 3, s = L.step, r0 = Math.floor((ty * 7.5 - .05) / s - .5), c0 = Math.floor((tx * 7.5 - .05) / s - .5), nr = Math.ceil(7.6 / s) + 2, nc = nr, o = new Float32Array(nr * nc * f);
  for (let j = 0, p = 0; j < nr; j++) for (let i = 0; i < nc; i++, p += f) { const n = clamp(r0 + j, 0, L.rows - 1) * L.cols + (c0 + i + L.cols) % L.cols; let lo = 9, hi = -9, all = 0; for (let m = 0; m < 4; m++) { const F = L.raw(n, m * 3 + .5), v = F[g] * .25 + .4; if (!m) for (let k = 0; k < ids.length; k++) o[p + k] = F[ids[k]]; lo = Math.min(lo, v); hi = Math.max(hi, v); all += v / 4; } o[p + f - 3] = lo; o[p + f - 2] = all; o[p + f - 1] = hi; }
  return { o, r0, c0, nr, nc, f, s };
}
/** rivers as points [x, y, width] in cells of the tile; a first number of -1e9 begins a new one */
function lines(list) { let n = 0; for (const l of list) n += l.p.length / 2 * 3 + 3; const o = new Float32Array(n); let k = 0; for (const l of list) { o[k] = -1e9; k += 3; for (let i = 0; i < l.p.length; i += 2) { o[k++] = l.p[i] * 450 + 1; o[k++] = l.p[i + 1] * 450 + 1; o[k++] = l.W ? l.W[i / 2] : l.w; } } return o; }
/** what the worker that holds the map knows of a tile. t: a Tile (raster.js), base: the coarse world, W: people (world.js) or null */
export function gather(t, base, W) {
  const { tx, ty } = t, lat = y => 90 - ty * 7.5 - (y - .5) / 60, lon = x => tx * 7.5 - 180 + (x - .5) / 60, grid = (n, gap, from, f) => { const o = new Float32Array(n * n); for (let j = 0, k = 0; j < n; j++) { const la = clamp(lat(from + j * gap), -89.99, 89.99); for (let i = 0; i < n; i++, k++) o[k] = f(la, (lon(from + i * gap) + 540) % 360 - 180); } return o; };
  const warm = new Float32Array(578), ice = new Float32Array(12482); { const m = base.warm || (base.warmest(0, 0, 0), base.warm), cold = base.cold ||= (() => { const c = new Int8Array(64800).fill(127); for (let i = 0; i < base.temp.length; i++) { const k = i % 64800; if (base.temp[i] < c[k]) c[k] = base.temp[i]; } return c; })(), at = (a, la, lo) => { const x = lo + 179.5, y = clamp(89.5 - la, 0, 179), i = Math.floor(x), j = Math.min(178, y | 0), u = x - i, v = y - j, p = j * 360 + (i + 360) % 360, r = j * 360 + (i + 361) % 360; return ((a[p] * (1 - u) + a[r] * u) * (1 - v) + (a[p + 360] * (1 - u) + a[r + 360] * u) * v) / 2; }; warm.set(grid(17, 30, -15, (a, b) => at(m, a, b))); warm.set(grid(17, 30, -15, (a, b) => at(cold, a, b)), 289); }
  ice.set(grid(79, 6, -9, (a, b) => base.glacier ? base.iceAt(a, b) : 0)); ice.set(grid(79, 6, -9, (a, b) => base.rock ? base.rock.get(base.idx(a, b)) : 0), 6241);
  return [t.h, t.level, t.kg, t.urban, grid(232, 2, -6, (a, b) => W ? Math.log1p(W.get('people', a, b, 1) || 0) : 0), grid(59, 8, -8, (a, b) => W ? W.get('height', a, b, 2) || 0 : 0), grid(59, 8, -8, (a, b) => W ? W.get('decade', a, b, 2) || 0 : 0), warm, ice, lines(t.rivers)];
}
/** the whole packet. G: from gather(), L: climate and soil, mix: { step, data } the stored mixtures, near: the same of the eight tiles around, row by row (null: sea), start: how their code begins. more: other parts, for the learner */
export function packet(tx, ty, G, L, mix, near, start, more = []) {
  const around = new Uint8Array(64 + near.reduce((a, t) => a + (t ? t.data.length : 0), 0)), sizes = new DataView(around.buffer); { let o = 64; near.forEach((t, k) => { sizes.setInt32(k * 8, t ? t.step : 0, true); sizes.setInt32(k * 8 + 4, t ? t.data.length : 0, true); if (t) { around.set(t.data, o); o += t.data.length; } }); }
  const q = nodes(L, tx, ty), parts = [Float32Array.of(tx, ty, mix.step, q.r0, q.c0, q.nr, q.nc, q.f, q.s), ...G.slice(0, 7), q.o, ...G.slice(7), mix.data, start, around, ...more];
  let n = 4 + 8 * parts.length; const head = [parts.length], at = parts.map(p => { n = n + 15 & ~15; const a = n; n += p.byteLength; head.push(a, p.byteLength); return a; }), o = new Uint8Array(n + 3 & ~3); o.set(new Uint8Array(Uint32Array.from(head).buffer)); parts.forEach((p, i) => o.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at[i])); return o;
}
/** the engine. code: grow.wasm, as bytes or compiled, rules: growth.bin (what was learned, and how strong the unrest is) */
export class Engine {
  constructor(code, rules) { this.x = new WebAssembly.Instance(code instanceof WebAssembly.Module ? code : new WebAssembly.Module(code), {}).exports; this.x.learn(this.put(rules)); }
  put(b) { const p = this.x.room(b.length); new Uint8Array(this.x.memory.buffer, p, b.length).set(b); return b.length; }
  /** { s: shares of the 11 classes in 452 x 452 cells, each sums to 16384; lean: how wood and fields lean in blocks of 8 x 8 cells, see lean() in land.rs } */
  grow(b) { const at = this.x.tile(this.put(b)), m = this.x.memory.buffer; return { s: new Uint16Array(m, at, N * N * 11).slice(), lean: new Float32Array(m, this.x.lean(), 57 * 57 * 2).slice() }; }
}
