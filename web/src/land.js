// What grows on the land comes out of its causes (growth.js), and its colour out of what is there: plant cover, soil, rock, climate and greenness (landcolor.js), then snow. No picture is stored.
import { decode, N, ONE } from './cover.js'; import { open } from './landcolor.js'; import { Engine, packet } from './growth.js';
const K = 11, TREE = 0, SHRUB = 1, GRASS = 2, CROP = 3, BUILT = 4, ICE = 6, WATER = 7, WET = 8, SRGB = new Uint8Array(4097).map((_, i) => { const v = i / 4096; return Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); });
export const COARSE = 3, MANGROVE = 9, SEA = [22, 38, 62], ICY = [235, 237, 240];
/** head: start of every tile, enough for blocks of 8 x 8 cells (15 km). u32 count, 816 bytes of start values, count x { u8 tx, u8 ty, u16 step, u32 bytes }, then the bytes */
export function heads(b) { const d = new DataView(b.buffer, b.byteOffset, b.byteLength), n = d.getUint32(0, true), at = new Map(); let p = 820 + 8 * n; for (let i = 0; i < n; i++) { const o = 820 + 8 * i, m = d.getUint32(o + 4, true); at.set(b[o] + '_' + b[o + 1], { tx: b[o], ty: b[o + 1], step: d.getUint16(o + 2, true), data: b.subarray(p, p + m) }); p += m; } return { start: b.subarray(4, 820), at }; }
/** cells without land take the colour of land near by, or coasts would get a dark rim: averages of ever larger blocks, then back down. C: rgb per cell, W: how much land */
function spread(C, W, n) {
  if (n < 2) return; const m = n + 1 >> 1, c = new Float32Array(m * m * 3), w = new Float32Array(m * m); let holes = false;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, v = W[i]; if (v < .999) holes = true; if (!v) continue; const j = (y >> 1) * m + (x >> 1); w[j] += v; for (let k = 0; k < 3; k++) c[j * 3 + k] += C[i * 3 + k] * v; }
  if (!holes) return; for (let j = 0; j < m * m; j++) if (w[j]) { for (let k = 0; k < 3; k++) c[j * 3 + k] /= w[j]; w[j] = Math.min(1, w[j]); } spread(c, w, m);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, v = W[i]; if (v >= .999) continue; const j = (y >> 1) * m + (x >> 1); for (let k = 0; k < 3; k++) C[i * 3 + k] = C[i * 3 + k] * v + c[j * 3 + k] * (1 - v); }
}
export class Land {
  /** code, learned: the engine that grows the land and its rules, see growth.js. Without them there are only the mixtures of blocks */
  constructor(facts, rules, head, code = null, learned = null) { this.L = open(facts, rules); const h = heads(head); this.at = h.at; this.start = h.start; this.code = code; this.learned = learned; }
  /** made when it is first needed: where others grow the land (landworker.js), never */
  get engine() { if (this.made === undefined) { this.made = null; if (this.code) try { this.made = new Engine(this.code, this.learned); } catch (e) { console.warn('the land cannot be grown here, its patches will be missing:', e.message); } } return this.made; }
  /** what the engine needs to grow a tile, or null where the map has none */
  needs(tx, ty, G) { const h = this.at.get(tx + '_' + ty); return h && G ? packet(tx, ty, G, this.L, h, this.around(tx, ty), this.start) : null; }
  /** shares of the classes in a tile, grown from its causes G (gather() in growth.js): { s, n, d, lean }. Where the engine cannot run, the mixtures, drawn smoothly */
  live(tx, ty, G) {
    const h = this.at.get(tx + '_' + ty); if (!h) return { ...this.shares(tx, ty, 1), lean: null }; if (G && this.engine) return { ...this.engine.grow(this.needs(tx, ty, G)), n: N, d: 1 };
    const { s, n, d } = this.shares(tx, ty), o = new Uint16Array(N * N * K), m = Math.ceil(N / d); for (let y = 0, p = 0; y < N; y++) { const v = Math.max(0, Math.min(m - 1.001, (y + .5) / d - .5)), j = v | 0, g = v - j; for (let x = 0; x < N; x++) { const u = Math.max(0, Math.min(m - 1.001, (x + .5) / d - .5)), i = u | 0, f = u - i, a = (j * n + i) * K, b = a + n * K; let sum = 0, big = p; for (let k = 0; k < K; k++, p++) { const z = (s[a + k] * (1 - f) + s[a + K + k] * f) * (1 - g) + (s[b + k] * (1 - f) + s[b + K + k] * f) * g | 0; o[p] = z; sum += z; if (z > o[big]) big = p; } o[big] += ONE - sum; } } return { s: o, n: N, d: 1, lean: null };
  }
  /** the stored mixtures of the eight tiles around, row by row */
  around(tx, ty) { const o = []; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j) o.push(this.at.get((tx + i + 48) % 48 + '_' + (ty + j)) || null); return o; }
  /** the same land as seen from far away: means of 4 x 4 cells */
  afar({ s }) { const m = N >> 2, o = new Uint16Array(m * m * K); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let k = 0; k < K; k++) { let v = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v += s[((y * 4 + j) * N + x * 4 + i) * K + k]; o[(y * m + x) * K + k] = v / 16; } return { s: o, n: m, d: 4 }; }
  /** by how much a wood, and a field, differs in colour from the open land around it: 16 x 16 points of the tile x 2 x linear r, g, b, in July */
  tints(tx, ty, { s }) { const L = this.L, q = L.step, o = new Float32Array(16 * 16 * 6), OPEN = [SHRUB, GRASS, 5, WET, 10], has = 1 | 1 << CROP | OPEN.reduce((a, k) => a | 1 << k, 0); for (let j = 0, p = 0; j < 16; j++) for (let i = 0; i < 16; i++, p += 6) { const S = L.seasons(Math.floor((ty * 7.5 + (j + .5) * .46875) / q), Math.floor((tx * 7.5 + (i + .5) * .46875) / q), 1, 1, [6], has)[0], w = OPEN.map(() => 30); for (let y = 0; y < 28; y += 3) for (let x = 0; x < 28; x += 3) { const c = ((1 + j * 28 + y) * N + 1 + i * 28 + x) * K; OPEN.forEach((k, a) => { w[a] += s[c + k]; }); } const all = w.reduce((a, b) => a + b); for (let c = 0; c < 3; c++) { let open_ = 0; OPEN.forEach((k, a) => { open_ += w[a] / all * S[k * 3 + c]; }); o[p + c] = S[TREE * 3 + c] - open_; o[p + 3 + c] = S[CROP * 3 + c] - open_; } } return o; }
  /** the stored mixtures of a tile; rest: the bytes that follow the head, for a map that has them (none: coarse). Tiles the map does not have are ice in the far south, sea elsewhere */
  shares(tx, ty, rest, level = rest ? 0 : COARSE) {
    const h = this.at.get(tx + '_' + ty), info = { wide: level ? (N >> level) + 1 : N }; if (!h) { const n = info.wide, s = new Uint16Array(n * n * K); for (let i = ty > 19 ? ICE : WATER; i < s.length; i += K) s[i] = ONE; return { s, n, d: 1 << level }; }
    let data = h.data; if (rest) { data = new Uint8Array(h.data.length + rest.length); data.set(h.data); data.set(rest, h.data.length); } const s = decode({ step: h.step, data }, this.start, level, info); return { s, n: info.wide, d: 1 << level };
  }
  /** linear r, g, b of every cell of a tile in a month (0 .. 11) */
  colours(tx, ty, S, month) { return this.seasons(tx, ty, S, [month])[0]; }
  /** the same for several months */
  seasons(tx, ty, { s, n, d }, months) {
    const L = this.L, q = L.step, c = d / 60, o = (d / 2 - 1) / 60, x0 = tx * 7.5 + o, y0 = ty * 7.5 + o, half = .5, SNOW = L.rules.snow.colour, u0 = x0 / q - half, v0 = y0 / q - half, du = c / q, c0 = Math.floor(u0), r0 = Math.floor(v0), cols = Math.ceil(u0 + du * n) - c0 + 2, rows = Math.ceil(v0 + du * n) - r0 + 2;
    let has = 0; for (let i = 0; i < s.length; i++) if (s[i]) has |= 1 << i % K; if (has === 1 << WATER) has = 1 << TREE | 1 << GRASS; const R = K * 3, all = L.seasons(r0, c0, rows, cols, months, has), row = new Float32Array(cols * R), fr = new Float32Array(cols * 2);
    const real = Math.ceil(N / d); /* a coarse level can have a spare row and column */ return months.map((month, q) => { const S = all[q], F = L.snow(r0, c0, rows, cols, month, new Float32Array(rows * cols * 2)), C = new Float32Array(n * n * 3), W = new Float32Array(n * n); let any = false;
    for (let y = 0; y < real; y++) {
      const v = v0 + y * du - r0, j = v | 0, g = v - j, a = j * cols; for (let i = 0; i < row.length; i++) row[i] = S[a * R + i] * (1 - g) + S[(a + cols) * R + i] * g; for (let i = 0; i < fr.length; i++) fr[i] = F[a * 2 + i] * (1 - g) + F[(a + cols) * 2 + i] * g;
      for (let x = 0; x < real; x++) {
        const i = y * n + x, p = i * K, land = ONE - s[p + WATER]; if (land < 200) continue; any = true; const u = u0 + x * du - c0, b = u | 0, f = u - b, e = b * R; let r = 0, gr = 0, bl = 0;
        for (let k = 0; k < K; k++) { const z = s[p + k]; if (!z || k === WATER) continue; const o0 = e + k * 3, o1 = o0 + R; r += z * (row[o0] * (1 - f) + row[o1] * f); gr += z * (row[o0 + 1] * (1 - f) + row[o1 + 1] * f); bl += z * (row[o0 + 2] * (1 - f) + row[o1 + 2] * f); }
        const sn = fr[b * 2] * (1 - f) + fr[b * 2 + 2] * f, hide = fr[b * 2 + 1] * (1 - f) + fr[b * 2 + 3] * f, w = sn > 0 ? sn * (1 - Math.min(1, hide * (s[p + TREE] + s[p + MANGROVE]) / land)) : 0, m = (1 - w) / land; C[i * 3] = r * m + SNOW[0] * w; C[i * 3 + 1] = gr * m + SNOW[1] * w; C[i * 3 + 2] = bl * m + SNOW[2] * w; W[i] = Math.min(1, land / ONE * 2);
      }
    }
    if (any) spread(C, W, n); else for (let i = 0, m = ((rows >> 1) * cols + (cols >> 1)) * R; i < C.length; i++) C[i] = (S[m + i % 3] + S[m + 6 + i % 3]) / 2; /* islets too small for the map: trees and grass */
    return C; });
  }
  /** what grows in every cell: 452 x 452 x [trees, fields, grass], 0..255. Trees: part of the land; fields and grass: part of the land that is not built on */
  grown({ s }) { const o = new Uint8Array(N * N * 3); for (let i = 0, p = 0; i < o.length; i += 3, p += K) { const land = ONE - s[p + WATER], open = land - s[p + BUILT]; if (land < 200) continue; o[i] = Math.min(255, 255 * (s[p + TREE] + s[p + MANGROVE]) / land + .5); if (open < 200) continue; o[i + 1] = Math.min(255, 255 * s[p + CROP] / open + .5); o[i + 2] = Math.min(255, 255 * (s[p + GRASS] + s[p + WET] + .5 * s[p + SHRUB]) / open + .5); } return o; }
  /** for the ground close by: what grows there, which way it leans, its colour in July, 452 x 452 x rgba, and what sets woods and fields off */
  tile(tx, ty, G, S = null) { S = S ? { ...S, n: N, d: 1 } : this.live(tx, ty, G); /* S: grown already, by another worker */ return { grow: this.grown(S), lean: S.lean, color: this.july(tx, ty, S), tint: this.tints(tx, ty, S), bare: this.bare(tx, ty) }; }
  /** the colour of bare ground in a tile, 16 x 16 x rgb, in July: what loose stones, mounds and walls of field stone are made of */
  bare(tx, ty) { const L = this.L, q = L.step, o = new Uint8Array(768), B = 5 * 3; for (let j = 0, p = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const S = L.seasons(Math.floor((ty * 7.5 + (j + .5) * .46875) / q), Math.floor((tx * 7.5 + (i + .5) * .46875) / q), 1, 1, [6], 1 << 5)[0]; for (let k = 0; k < 3; k++) o[p++] = SRGB[Math.max(0, Math.min(4096, S[B + k] * 4096 + .5 | 0))]; } return o; }
  july(tx, ty, S) { const C = this.colours(tx, ty, S, 6), o = new Uint8ClampedArray(N * N * 4); for (let i = 0, j = 0; i < o.length; i += 4) { for (let k = 0; k < 3; k++) o[i + k] = SRGB[Math.min(4096, C[j++] * 4096 + .5 | 0)]; o[i + 3] = 255; } return o; }
  /** one row of tiles of a picture of the whole world, from world(tx, ty) if that is set (the grown land from afar), else from the mixtures, w x h, in some months: { y: its first line, rows: rgba for each month }. tiles: '1' for every tile with land */
  row(ty, months, w, h, tiles) {
    const y0 = Math.ceil(ty / 24 * h - .5), y1 = Math.ceil((ty + 1) / 24 * h - .5), rows = months.map(() => { const a = new Uint8Array(w * (y1 - y0) * 4), z = ty > 19 ? ICY : SEA; for (let i = 0; i < a.length; i += 4) { a[i] = z[0]; a[i + 1] = z[1]; a[i + 2] = z[2]; a[i + 3] = 255; } return a; });
    for (let tx = 0; tx < 48; tx++) { if (tiles[ty * 48 + tx] !== '1' || ty > 19 && !this.at.has(tx + '_' + ty)) continue; const S = this.world?.(tx, ty) || this.shares(tx, ty), n = S.n, d = S.d, x0 = Math.ceil(tx / 48 * w - .5), x1 = Math.ceil((tx + 1) / 48 * w - .5), put = (v, s) => Math.max(0, Math.min(Math.ceil(N / d) - 1.001, (v * 450 + 1) / s - .5));
      this.seasons(tx, ty, S, months).forEach((C, q) => { const a = rows[q];
        for (let y = y0; y < y1; y++) { const v = put((y + .5) / h * 24 - ty, d), j = v | 0, g = v - j;
          for (let x = x0; x < x1; x++) { const u = put((x + .5) / w * 48 - tx, d), i = u | 0, f = u - i, p = (j * n + i) * 3, t = p + n * 3, o = ((y - y0) * w + x) * 4; for (let k = 0; k < 3; k++) a[o + k] = SRGB[Math.min(4096, ((C[p + k] * (1 - f) + C[p + 3 + k] * f) * (1 - g) + (C[t + k] * (1 - f) + C[t + 3 + k] * f) * g) * 4096 + .5 | 0)]; } } }); }
    return { y: y0, rows };
  }
}
/** the files behind the land and its colour */
export const files = async (store, root, build) => { const f = async n => new Uint8Array(await (await store.get(`${root}${n}?v=${build}`, 120000)).arrayBuffer()); return Promise.all([f('facts.bin'), f('rules.json'), f('cover.bin'), fetch(new URL('./fast/grow.wasm', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && new Uint8Array(b)).catch(() => null), f('growth.bin')]); };
