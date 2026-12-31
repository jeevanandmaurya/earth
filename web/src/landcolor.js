// Land colour from packed facts. No libraries; runs in a page, a worker or Node.
//   const L = open(factsBytes, rulesBytes); L.surfaces(row0, col0, rows, cols, month, out); L.snow(row0, col0, rows, cols, month, out)
// How to mix the results: README.md beside this file.

const P0 = 32768, CTX = 8, UNARY = 14, MODEL = CTX * (2 + UNARY) + 16; // two-speed bit chances per layer

class Decoder {
  constructor(b, at) { this.b = b; this.i = at + 1; this.r = 0xffffffff; this.c = 0; for (let k = 0; k < 4; k++) this.c = (this.c << 8 | b[this.i++]) >>> 0; this.model(); }
  model() { this.p = new Uint16Array(MODEL).fill(P0); this.s = new Uint16Array(MODEL).fill(P0); }
  bit(k) {
    const p = this.p, s = this.s, a = p[k], z = s[k], n = (this.r >>> 12) * (a + z >>> 5); let v;
    if (this.c < n) { this.r = n; p[k] = a + (65536 - a >> 4); s[k] = z + (65536 - z >> 7); v = 0; } else { this.c -= n; this.r -= n; p[k] = a - (a >> 4); s[k] = z - (z >> 7); v = 1; }
    while (this.r < 16777216) { this.r = this.r << 8 >>> 0; this.c = (this.c << 8 | this.b[this.i++]) >>> 0; }
    return v;
  }
}

/** Reads (or, with an encoder that is told the true bits, writes) one layer of whole numbers q where need is set. */
export function code(c, q, need, H, W) {
  c.model(); const w1 = W + 2, big = CTX * (2 + UNARY), enc = c.write === true, up = new Int32Array(w1), now = new Int32Array(w1); let hu = new Uint8Array(w1), hn = new Uint8Array(w1), u = up, n = now;
  for (let y = 0, i = 0; y < H; y++) {
    n[0] = 0; hn.fill(0);
    for (let x = 1; x <= W; x++, i++) {
      if (!need[i]) { n[x] = 0; continue; }
      let N = u[x], w = n[x - 1]; if (!hn[x - 1]) w = hu[x] ? N : 0; if (!hu[x]) N = w; const nw = hu[x - 1] ? u[x - 1] : N, ne = hu[x + 1] ? u[x + 1] : N;
      const hi = w > N ? w : N, lo = w > N ? N : w, g = nw >= hi ? lo : nw <= lo ? hi : w + N - nw, a = Math.abs(w - nw) + Math.abs(N - nw) + Math.abs(ne - N), t = (a < 1 ? 0 : a < 2 ? 1 : a < 3 ? 2 : a < 5 ? 3 : a < 8 ? 4 : a < 13 ? 5 : a < 22 ? 6 : 7) * (2 + UNARY);
      let d = 0; if (enc) d = q[i] - g;
      if (c.bit(t, d !== 0 ? 1 : 0)) {
        const neg = c.bit(t + 1, d < 0 ? 1 : 0); const m = Math.abs(d); let k = 1; while (k <= UNARY && c.bit(t + 1 + k, m > k ? 1 : 0)) k++;
        if (k > UNARY) { let v = 0; for (let j = 11; j >= 0; j--) v = v * 2 + c.bit(big + j, m - k >> j & 1); k += v; } d = neg ? -k : k;
      }
      const v = g + d; if (!enc) q[i] = v; n[x] = v; hn[x] = 1;
    }
    let s = u; u = n; n = s; s = hu; hu = hn; hn = s;
  }
}
/** Same for a yes/no picture. */
export function codeMask(c, q, H, W) {
  c.model(); const enc = c.write === true;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const n = y > 0, k = (x > 0 ? q[i - 1] : 0) | (n ? q[i - W] << 1 | (x > 0 ? q[i - W - 1] << 2 : 0) | (x < W - 1 ? q[i - W + 1] << 3 : 0) : 0) | (x > 1 ? q[i - 2] << 4 : 0) | (y > 1 ? q[i - 2 * W] << 5 : 0);
    const v = c.bit(k, enc ? q[i] : 0); if (!enc) q[i] = v;
  }
}
/** Which coarse cells (k/2 nodes wide) are stored: those with land and, when coarser than a node, their neighbours. */
export function needed(mask, k, R, C) {
  const f = k / 2, H = R / f, W = C / f, m = new Uint8Array(H * W); for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (mask[y * C + x]) m[Math.floor(y / f) * W + Math.floor(x / f)] = 1;
  if (k === 2) return m; const o = new Uint8Array(H * W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) o[j * W + i] = 1;
  return o;
}
/** For every node the nearest land node (steps to the eight neighbours, around the world). */
function nearest(mask, R, C) {
  const src = new Int32Array(R * C).fill(-1), q = new Int32Array(R * C); let n = 0; for (let i = 0; i < R * C; i++) if (mask[i]) { src[i] = i; q[n++] = i; }
  for (let h = 0; h < n; h++) { const i = q[h], y = i / C | 0, x = i - y * C, e = x ? -1 : C - 1, w = x < C - 1 ? 1 : 1 - C, a = src[i]; for (let k = 0; k < 8; k++) { const j = k === 0 ? i + e : k === 1 ? i + w : k === 2 ? i - C : k === 3 ? i + C : k === 4 ? i - C + e : k === 5 ? i - C + w : k === 6 ? i + C + e : i + C + w; if (j >= 0 && j < R * C && src[j] < 0) { src[j] = a; q[n++] = j; } } }
  return src;
}

export const SURFACES = ['tree', 'shrub', 'grass', 'crop', 'built', 'bare', 'snow_ice', 'water', 'wetland', 'mangrove', 'moss_lichen'];
/** Names of the static effects the rules may use besides the stored layers. */
export const MADE = ['rain_year', 'temp_year', 'temp_year2', 'temp_range', 'latitude', 'rain_year2', 'rain_x_temp', 'rain_season', 'warm_season', 'range_x_rain', 'hot'], MONTHLY = ['ndvi', 'ndvi2', 'rain', 'temp'];

const bytes = b => b instanceof Uint8Array ? b : new Uint8Array(b);

export function open(facts, rules) {
  const b = bytes(facts), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), R = head.rows, C = head.cols, at = 4 + n;
  if (rules && (rules instanceof ArrayBuffer || ArrayBuffer.isView(rules))) rules = JSON.parse(new TextDecoder().decode(bytes(rules)));
  const mask = new Uint8Array(R * C); codeMask(new Decoder(b, at + head.mask), mask, R, C); const need = {};
  const layers = head.layers.map(l => { const f = l.k / 2, H = R / f, W = C / f, q = new Uint16Array(H * W); code(new Decoder(b, at + l.at), q, need[l.k] ||= needed(mask, l.k, R, C), H, W); return { ...l, q, H, W, f }; });
  const src = nearest(mask, R, C), nl = layers.length, id = Object.fromEntries(layers.map((l, i) => [l.name, i])), V = new Float64Array(nl), basis = {}; // V: the facts of one node
  for (const k in head.basis) { const B = head.basis[k]; basis[k] = { mean: B.mean, modes: B.modes, first: id[k + '#0'], n: B.modes.length }; }
  const two = layers.map((l, i) => i).filter(i => layers[i].k === 2), ks = [...new Set(layers.map(l => l.k))].filter(k => k > 2).map(k => ({ k, f: k / 2, H: R * 2 / k, W: C * 2 / k, ls: layers.map((l, i) => i).filter(i => layers[i].k === k) }));
  const Q = layers.map(l => l.q), S = Float64Array.from(layers, l => l.step), O = Float64Array.from(layers, l => l.lo);
  function read(node) {
    for (const i of two) V[i] = Q[i][node] * S[i] + O[i]; const r = node / C | 0, c = node - r * C;
    for (const g of ks) {
      const y = (r + .5) / g.f - .5, x = (c + .5) / g.f - .5; let y0 = Math.floor(y), x0 = Math.floor(x); const v = y - y0, u = x - x0, y1 = Math.min(y0 + 1, g.H - 1); y0 = Math.max(y0, 0); const x1 = (x0 + 1) % g.W; x0 = (x0 + g.W) % g.W;
      const a = y0 * g.W + x0, b = y0 * g.W + x1, d = y1 * g.W + x0, e = y1 * g.W + x1, A = (1 - u) * (1 - v), B = u * (1 - v), D = (1 - u) * v, E = u * v; for (const i of g.ls) { const q = Q[i]; V[i] = (q[a] * A + q[b] * B + q[d] * D + q[e] * E) * S[i] + O[i]; }
    }
  }
  /** Weights of the modes of a yearly course at a month 0..12 (0 = middle of January, 11.5 half way to January again) */
  const at_ = (key, month) => { const B = basis[key], t = (month % 12 + 12) % 12, a = Math.floor(t), z = (a + 1) % 12, u = t - a; return { first: B.first, n: B.n, mean: B.mean[a] * (1 - u) + B.mean[z] * u, w: Float64Array.from(B.modes, m => m[a] * (1 - u) + m[z] * u) }; };
  const value = w => { let v = w.mean; for (let i = 0; i < w.n; i++) v += w.w[i] * V[w.first + i]; return v; };
  const year = { rain: Array.from({ length: 12 }, (_, m) => at_('rain', m)), temp: Array.from({ length: 12 }, (_, m) => at_('temp', m)) }, iH = id.height, extra = layers.map((l, i) => i).filter(i => !layers[i].name.includes('#')), nS = MADE.length + extra.length, F = new Float64Array(nS + 5);
  const names = [...MADE, ...extra.map(i => layers[i].name)];
  function static_(node) { // F[0..nS): effects that do not change with the month, before scaling
    read(node); let s = 0, lo = 1e9, hi = -1e9, tl = 1e9, th = -1e9, ts = 0; const cool = head.lapse * V[iH];
    for (let m = 0; m < 12; m++) { const r = Math.max(value(year.rain[m]), 0), q = r * r, t = value(year.temp[m]) - cool; s += q; if (q < lo) lo = q; if (q > hi) hi = q; ts += t; if (t < tl) tl = t; if (t > th) th = t; }
    const Y = Math.log1p(s), T = ts / 12, G = th - tl; F[0] = Y; F[1] = T; F[2] = T * T; F[3] = G; F[4] = Math.abs(90 - ((node / C | 0) + .5) * head.step); F[5] = Y * Y; F[6] = Y * T; F[7] = (hi - lo) / (s / 12 + 5); F[8] = Math.sqrt(Math.max(th - 10, 0)); F[9] = G * Y; F[10] = Math.max(T - 18, 0); for (let i = 0; i < extra.length; i++) F[11 + i] = V[extra[i]]; return cool;
  }
  const months = m => ({ month: m, ndvi: at_('ndvi', m), rain: at_('rain', m), temp: at_('temp', m), snow: at_('snow', m) });
  function monthly(w, cool) { const g = Math.min(1, Math.max(-.2, value(w.ndvi))), z = (g - .4) / .25; F[nS] = z; F[nS + 1] = z * z; F[nS + 2] = (Math.max(value(w.rain), 0) - 8) / 5; F[nS + 3] = (value(w.temp) - cool - 15) / 12; F[nS + 4] = Math.min(1, Math.max(0, value(w.snow))); }
  const L = { step: head.step, rows: R, cols: C, names, layers, mask, src, F, raw(node, month) { const c = static_(src[node]); monthly(months(month), c); return F; } };
  if (!rules) return L;
  if (rules.names.join() !== names.join()) throw Error('landcolor: rules and facts do not belong together');
  // rules folded: log colour = c0 + sum over effects f of B[f] * clamp(F[f]); clamps are given in raw units
  const nP = nS + 4, n3 = 33, W = new Float64Array(n3 * nP), base = new Float64Array(n3), cl = new Float64Array(nS), ch = new Float64Array(nS), lo = Float64Array.from(rules.low), hi = Float64Array.from(rules.high), ice = rules.ice, sr = rules.snow, G = new Float64Array(nP);
  for (let j = 0; j < n3; j++) { base[j] = rules.B[0][j]; for (let p = 0; p < nP; p++) { let v = rules.B[p + 1][j]; if (p < nS) { base[j] -= v * rules.mean[p] / rules.sd[p]; v /= rules.sd[p]; } W[j * nP + p] = v; } }
  for (let p = 0; p < nS; p++) { cl[p] = rules.mean[p] - 4 * rules.sd[p]; ch[p] = rules.mean[p] + 4 * rules.sd[p]; } const iE = names.indexOf('evergreen');
  function paint(node, w, out, o) {
    const cool = static_(node); monthly(w, cool); for (let p = 0; p < nS; p++) { const v = F[p]; G[p] = v < cl[p] ? cl[p] : v > ch[p] ? ch[p] : v; } for (let p = nS; p < nP; p++) G[p] = F[p];
    for (let j = 0, q = 0; j < n3; j++) { if (j === 18) { out[o + 18] = ice[0]; out[o + 19] = ice[1]; out[o + 20] = ice[2]; j = 20; q += 3 * nP; continue; } let s = base[j]; for (let p = 0; p < nP; p++) s += W[q++] * G[p]; out[o + j] = Math.exp(s < lo[j] ? lo[j] : s > hi[j] ? hi[j] : s); }
  }
  // what each region's own trees, shrubs, grass, fields and bare ground differ by from the rules (pipeline/colour/regions.py): 1.25 degrees, four seasons
  const g = head.regions, T = g ? g.at.map(a => { const q = new Uint16Array(g.rows * g.cols); code(new Decoder(b, at + a), q, new Uint8Array(q.length).fill(1), g.rows, g.cols); return q; }) : null, OWN = [0, 1, 2, 3, 5], cell = new Float64Array(8);
  function place(node) { const y = ((node / C | 0) + .5) / R * g.rows - .5, x = (node % C + .5) / C * g.cols - .5; let y0 = Math.floor(y), x0 = Math.floor(x); const v = y - y0, u = x - x0, y1 = Math.min(y0 + 1, g.rows - 1); y0 = Math.max(y0, 0); const x1 = (x0 + 1) % g.cols; x0 = (x0 + g.cols) % g.cols; cell[0] = y0 * g.cols + x0; cell[1] = y0 * g.cols + x1; cell[2] = y1 * g.cols + x0; cell[3] = y1 * g.cols + x1; cell[4] = (1 - u) * (1 - v) * g.step; cell[5] = u * (1 - v) * g.step; cell[6] = (1 - u) * v * g.step; cell[7] = u * v * g.step; }
  /** after place(node): the colours of a month as they are in this region. has: as in paints */
  function own(out, o, month, has) {
    const t = (month % 12 + 12) % 12 / 3, a = Math.floor(t) % 4, z = (a + 1) % 4, f = t - Math.floor(t); for (let k = 0; k < 5; k++) { const s = OWN[k]; if (!(has >> s & 1)) continue; for (let c = 0; c < 3; c++) { const A = T[a * 15 + k * 3 + c], Z_ = T[z * 15 + k * 3 + c]; let e = 0; for (let i = 0; i < 4; i++) { const p = cell[i]; e += (A[p] * (1 - f) + Z_[p] * f - g.zero) * cell[4 + i]; } out[o + s * 3 + c] *= Math.exp(e); } }
  }
  const Z = new Float64Array(n3);
  /** the same for several months at once: what does not change with the month is worked out once. has: bit k set when surface k is wanted */
  function paints(node, ws, outs, o, has) {
    if (T) place(node); const cool = static_(node); for (let p = 0; p < nS; p++) { const v = F[p]; G[p] = v < cl[p] ? cl[p] : v > ch[p] ? ch[p] : v; }
    for (let k = 0; k < 11; k++) { if (!(has >> k & 1) || k === 6) continue; for (let j = k * 3; j < k * 3 + 3; j++) { let s = base[j]; for (let p = 0, q = j * nP; p < nS; p++) s += W[q++] * G[p]; Z[j] = s; } }
    for (let m = 0; m < ws.length; m++) { const out = outs[m]; monthly(ws[m], cool); for (let k = 0; k < 11; k++) { if (!(has >> k & 1)) continue; if (k === 6) { out[o + 18] = ice[0]; out[o + 19] = ice[1]; out[o + 20] = ice[2]; continue; } for (let j = k * 3; j < k * 3 + 3; j++) { let s = Z[j]; for (let p = nS, q = j * nP + nS; p < nP; p++) s += W[q++] * F[p]; out[o + j] = Math.exp(s < lo[j] ? lo[j] : s > hi[j] ? hi[j] : s); } } if (T) own(out, o, ws[m].month, has); }
  }
  L.seasons = (r0, c0, rows, cols, months_, has = 2047) => { const ws = months_.map(months), outs = months_.map(() => new Float32Array(rows * cols * 33)), seen = new Map(); for (let r = 0, o = 0; r < rows; r++) { const y = Math.min(R - 1, Math.max(0, r0 + r)) * C; for (let c = 0; c < cols; c++, o += 33) { const s = src[y + ((c0 + c) % C + C) % C], h = seen.get(s); if (h === undefined) { paints(s, ws, outs, o, has); seen.set(s, o); } else for (const a of outs) a.copyWithin(o, h, h + 33); } } return outs; };
  /** calls f(land node, place in out) once per different node, then copies to the places that share it */
  function block(r0, c0, rows, cols, width, out, f) {
    const seen = new Map(); for (let r = 0, o = 0; r < rows; r++) { const y = Math.min(R - 1, Math.max(0, r0 + r)) * C; for (let c = 0; c < cols; c++, o += width) { const i = y + ((c0 + c) % C + C) % C, s = src[i]; if (s === i && rows <= R && cols <= C && r0 + r >= 0 && r0 + r < R) { f(s, o); continue; } const h = seen.get(s); if (h === undefined) { f(s, o); seen.set(s, o); } else out.copyWithin(o, h, h + width); } } return out;
  }
  L.surfaces = (r0, c0, rows, cols, month, out = new Float32Array(rows * cols * 33)) => { const w = months(month); return block(r0, c0, rows, cols, 33, out, (s, o) => { paint(s, w, out, o); if (T) { place(s); own(out, o, month, 2047); } }); };
  L.snow = (r0, c0, rows, cols, month, out = new Float32Array(rows * cols * 2)) => { const w = at_('snow', month); block(r0, c0, rows, cols, 2, out, (s, o) => { let v = w.mean; for (let i = 0; i < w.n; i++) { const l = w.first + i; v += w.w[i] * (Q[l][s] * S[l] + O[l]); } v = Math.min(1, Math.max(0, (v - sr.from) / (1 - sr.from))); const l = extra[iE - MADE.length], e = Math.min(1, Q[l][s] * S[l] + O[l]); out[o] = sr.most * Math.pow(v, sr.power); out[o + 1] = sr.hide_evergreen * e + sr.hide_other * (1 - e); }); const a = Math.round(150 / head.step); for (let r = 0; r < rows; r++) if (r0 + r >= a) for (let c = 0; c < cols; c++) { out[(r * cols + c) * 2] = sr.most; out[(r * cols + c) * 2 + 1] = 0; } return out; };
  L.rules = rules; return L;
}
