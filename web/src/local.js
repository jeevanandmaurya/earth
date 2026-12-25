// The air, clouds and sea of any place in any month, looked up from the data tree. Pure: (tree, climate maps, month) -> values.
// Nodes say where they apply (grammar: data/atmosphere/haze.yaml); this file turns that into 1 degree grids for the shaders and `at()` for one point.
import { BW, BH } from './raster.js';
import { clamp, lerp } from './math.js';
export const LW = 360, LH = 180; const N = LW * LH, HALF = Math.LN2;
const cyc = d => { d = ((d % 12) + 12) % 12; return Math.min(d, 12 - d); }, PEAK = { summer: 7.5, winter: 1.5, spring: 4.5, autumn: 10.5 };
/** how much an entry applies in a month (1.0 = 1 January) */
export const inSeason = (w, month, south = false) => { let p, h; if (w.season) { p = PEAK[w.season] + (south ? 6 : 0); h = 2.4; } else if (w.months) [p, h] = w.months; else return 1; const d = cyc(month - p) / h, r = w.rest || 0; return r + (1 - r) * Math.exp(-HALF * d * d); };
export class Local {
  constructor(tree, base) {
    const a = tree.spheres.atmosphere, s = tree.spheres.hydrosphere.seas, land = this.land = new Float32Array(N), high = this.high = new Float32Array(N), kg = new Uint8Array(N), codes = tree.climate_index.codes, S = BW / LW; this.tree = tree;
    for (let y = 0, i = 0; y < LH; y++) for (let x = 0; x < LW; x++, i++) { let l = 0, h = 0, n = 0; const c = new Map(); for (let v = 0; v < S; v += 3) for (let u = 0; u < S; u += 3) { const k = (y * S + v) * BW + x * S + u, e = base.h[k]; n++; if (e > 0) { l++; h += e; } const g = base.kg[k]; if (g) c.set(g, (c.get(g) || 0) + 1); } land[i] = l / n; high[i] = h / n; let m = 0; for (const [g, q] of c) if (q > m) { m = q; kg[i] = g; } }
    this.near = blurred(land, s.coast.reach_deg); this.high = blurred(high, .8);
    const comp = (nodes, amount) => Object.entries(nodes).flatMap(([id, n]) => (n.where || []).map(w => this.entry(id, n, w, w[amount], land, kg, codes)));
    const { view, ...kinds } = a.haze; this.view = view; this.haze = comp(kinds, 'aod'); this.regimes = comp(a.clouds, 'weight'); this.waters = comp(s.places, 'weight'); this.swell = comp(s.sea_state, 'weight'); this.coast = s.coast;
    this.F = { aod: 1, ang: 1, sr: 1, sg: 1, sb: 1, g: 1, H: 1, cover: 1, layered: 1, base: 1, top: 1, cirrus: 1, streets: 1, fog: 1, type: 1, wave: 1 }; for (const k in this.F) this.F[k] = new Float32Array(N);
    this.month = -1; this.points = this.spread(a.measured || []); this.dc = new Float32Array(N); this.da = new Float32Array(N); this.dg = new Float32Array(N); this.dw = new Float32Array(N);
  }
  /** the cells each measured place speaks for, and how loudly: fully within a few degrees, faintly to twelve, less over the sea */
  spread(list) {
    return list.map(p => { const [la, lo] = p, ix = [], v = [], cl = Math.max(.15, Math.cos(la * Math.PI / 180)), y0 = Math.max(0, Math.floor(89.5 - la - 14)), y1 = Math.min(LH - 1, Math.ceil(89.5 - la + 14)), wx = Math.min(179, Math.ceil(14 / cl));
      for (let y = y0; y <= y1; y++) for (let x = -wx; x <= wx; x++) { const X = ((Math.round(lo + 179.5) + x) % LW + LW) % LW, i = y * LW + X, a = 89.5 - y - la, b = (((X - 179.5 - lo + 540) % 360 + 360) % 360 - 180) * cl, d = a * a + b * b; if (d > 196) continue; const w = (Math.exp(-d / 5) * 4 + Math.exp(-d / 40) * .5) * (.25 + .75 * Math.min(1, this.near[i] * 1.5)); if (w > .01) { ix.push(i); v.push(w); } }
      return { la, lo, ix: Uint32Array.from(ix), v: Float32Array.from(v), p }; });
  }
  /** pull the regimes towards what was measured. They still say which clouds a place has; the measurements say how much */
  correct(m) {
    const F = this.F, { dc, da, dg, dw } = this; for (const g of [dc, da, dg, dw]) g.fill(0); const x = ((m - 1.5) % 12 + 12) % 12, a = x | 0, b = (a + 1) % 12, t = x - a, at = (p, o) => p[o + a] < 0 || p[o + b] < 0 ? -1 : p[o + a] * (1 - t) + p[o + b] * t;
    for (const q of this.points) { const o = this.at(q.la, q.lo), s = at(q.p, 2) / 100, c = coverOf(s * (.70 + .25 * s), o.layered) - o.cover, k = at(q.p, 14) / 100, g = at(q.p, 26) / 10, r = k > .005 ? Math.log(k / Math.max(.01, o.aod)) : 0, h = k > .005 && g >= 0 ? g - o.ang : 0; for (let j = 0; j < q.ix.length; j++) { const i = q.ix[j], w = q.v[j]; dw[i] += w; dc[i] += w * c; da[i] += w * r; dg[i] += w * h; } }
    for (let i = 0; i < N; i++) if (dw[i] > 0) { const k = 1 / (dw[i] + .12); F.cover[i] = clamp(F.cover[i] + dc[i] * k, -1, 1); F.aod[i] *= Math.exp(da[i] * k); F.ang[i] = clamp(F.ang[i] + dg[i] * k, -.1, 2); }
  }
  entry(id, node, w, amount, land, kg, codes) { // the part that does not change with the month, kept as a list of cells
    const ix = [], v = [], cl = w.climate && new Set(w.climate.map(c => codes.indexOf(c) + 1));
    for (let y = 0; y < LH; y++) { const lat = 89.5 - y; if (w.at && Math.abs(lat - w.at[0]) > w.spread[0] * 3) continue; if (w.belt && Math.abs(lat - w.belt[0]) > w.belt[1] * 3 + Math.abs(w.belt[2] || 0)) continue;
      for (let x = 0; x < LW; x++) { const i = y * LW + x; let k = amount; if (w.on) k *= w.on === 'sea' ? 1 - land[i] : land[i]; if (cl) k *= cl.has(kg[i]) ? land[i] : 0; if (!k) continue; if (w.at) { const d = ((x - 179.5 - w.at[1] + 540) % 360 + 360) % 360 - 180, a = (lat - w.at[0]) / w.spread[0], b = d / w.spread[1]; k *= Math.exp(-HALF * (a * a + b * b)); } if (k > .002 * amount) { ix.push(i); v.push(k); } } }
    return { id, node, w, ix: Uint32Array.from(ix), v: Float32Array.from(v) };
  }
  /** calls f(cell, weight, node) for everything that applies in this month */
  each(list, month, f) { const dec = Math.sin((month - 4.7) / 12 * 2 * Math.PI); for (const e of list) { const n = inSeason(e.w, month), s = inSeason(e.w, month, true), b = e.w.belt; for (let k = 0; k < e.ix.length; k++) { const i = e.ix[k], lat = 89.5 - (i / LW | 0); let q = e.v[k] * (lat < 0 ? s : n); if (b) { const d = (lat - b[0] - (b[2] || 0) * dec) / b[1]; q *= Math.exp(-HALF * d * d); } if (q > 1e-4) f(i, q, e.node); } } }
  /** grids for a month: 0 = 1 January .. 12 */
  fill(month) {
    const F = this.F, m = month + 1; this.month = month; for (const k in F) F[k].fill(0); const cw = new Float32Array(N), tw = new Float32Array(N), hw = new Float32Array(N);
    this.each(this.haze, m, (i, q, n) => { F.aod[i] += q; F.ang[i] += q * n.angstrom; F.sr[i] += q * n.single_scatter[0]; F.sg[i] += q * n.single_scatter[1]; F.sb[i] += q * n.single_scatter[2]; F.g[i] += q * n.forward; F.H[i] += q * n.scale_height_km; });
    this.each(this.regimes, m, (i, q, n) => { cw[i] += q; F.cover[i] += q * n.cover; F.layered[i] += q * n.layered; F.base[i] += q * n.base_km; F.top[i] += q * n.top_km; F.cirrus[i] += q * n.cirrus; F.streets[i] += q * n.streets; F.fog[i] += q * n.fog; });
    this.each(this.waters, m, (i, q, n) => { tw[i] += q; F.type[i] += q * n.type; }); this.each(this.swell, m, (i, q, n) => { hw[i] += q; F.wave[i] += q * n.height_m; });
    for (let i = 0; i < N; i++) { const a = F.aod[i] || 1; for (const k of ['ang', 'sr', 'sg', 'sb', 'g', 'H']) F[k][i] /= a; const c = cw[i] || 1, up = this.high[i] / 1000; for (const k of ['cover', 'layered', 'cirrus', 'streets', 'fog', 'base', 'top']) F[k][i] /= c; F.top[i] = F.base[i] + up + Math.max(.2, (F.top[i] - F.base[i]) * (1 - .08 * up)); F.base[i] += up; { const t = F.type[i] / tw[i]; F.type[i] = Math.max(t, Math.min(4.4, t + this.coast.type * Math.min(1, this.near[i] * 1.6))); } // land alone never makes a brown river plume
      F.wave[i] /= hw[i]; }
    this.correct(m); return F;
  }
  /** one point, from the last filled month */
  at(lat, lon) { const x = lon + 179.5, y = clamp(89.5 - lat, 0, LH - 1.001), x0 = Math.floor(x), y0 = y | 0, u = x - x0, v = y - y0, a = ((x0 % LW) + LW) % LW, b = (a + 1) % LW, r = y0 * LW, o = {}; for (const k in this.F) { const f = this.F[k]; o[k] = (f[r + a] * (1 - u) + f[r + b] * u) * (1 - v) + (f[r + LW + a] * (1 - u) + f[r + LW + b] * u) * v; } return o; }
  /** fog of the filled month: share of mornings, base and top in metres, hours it lasts after sunrise. Where the table of foggy places speaks, it decides; elsewhere the cloud regime does */
  fogAt(lat, lon, usual, fg) { const x = ((this.month - .5) % 12 + 12) % 12, a = x | 0, t = x - a; let W = 0, share = 0, base = 0, top = 0, clears = 0; for (const p of this.tree.spheres.atmosphere.fog_places || []) { const u = (lat - p[0]) / p[2], v = (((lon - p[1] + 540) % 360 + 360) % 360 - 180) / p[3], r = u * u + v * v; if (r > 6) continue; const w = Math.exp(-HALF * r * r * .6); W += w; share += w * (p[7 + a] * (1 - t) + p[7 + (a + 1) % 12] * t) / 30.4; base += w * p[4]; top += w * p[5]; clears += w * p[6]; }
    const k = Math.min(1, W), n = Math.max(W, 1e-9); return { share: lerp(usual, share / n, k), base: k > .2 ? base / n : 0, top: lerp(fg.top_m, top / n, k), clears: lerp(fg.clears_hours_after_sunrise, clears / n, k) }; }
  /** haze as the scattering shader wants it: per km at sea level, (r, g, b) = (680, 550, 440) nm, on a clear day */
  air(p) { const L = [680, 550, 440], b = Math.min(this.view.max_extinction_per_km, p.aod * this.view.clear_day / p.H), ext = L.map(l => b * Math.pow(550 / l, p.ang)), ss = [p.sr, p.sg, p.sb]; return { scatter: ext.map((e, i) => e * ss[i]), extinct: ext, g: p.g, H: p.H, visibility_km: 3.9 / (b + .0136) }; }
  /** byte textures: haze goes beside temperature, clouds in two, sea in one */
  bytes(o = {}) { const F = this.F, A = o.a ||= new Uint8Array(N * 4), B = o.b ||= new Uint8Array(N * 4), S = o.sea ||= new Uint8Array(N * 4), q = x => clamp(x * 255 + .5, 0, 255);
    for (let i = 0, k = 0; i < N; i++, k += 4) { A[k] = q(F.cover[i] * .5 + .5); A[k + 1] = q(F.layered[i]); A[k + 2] = q(F.base[i] / 8); A[k + 3] = q(F.top[i] / 16); B[k] = q(F.cirrus[i] * .5 + .5); B[k + 1] = q(F.streets[i]); B[k + 2] = q(F.fog[i]); B[k + 3] = 255; S[k] = q(F.type[i] / 6); S[k + 1] = q(F.wave[i] / 8); S[k + 2] = q(Math.sqrt(F.aod[i] / 2)); S[k + 3] = q(1 - F.ang[i] / 2); } return o; }
}
/** the weather shader's `cover` that leaves this share of the sky covered (fitted to the shader; tests/sky.test.mjs) */
export const coverOf = (share, layered) => { const s = clamp(share, .02, .97); return .24 - .30 * layered + .10 * layered * layered + (.16 - .07 * layered) * Math.log(s / (1 - s)); };
function blurred(a, r) { const k = Math.max(1, Math.round(r)); let s = a; for (let p = 0; p < 2; p++) { const o = new Float32Array(N); for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) { let t = 0, n = 0; for (let j = -k; j <= k; j++) { const Y = clamp(y + j, 0, LH - 1) * LW; for (let i = -k; i <= k; i++) { t += s[Y + (x + i + LW) % LW]; n++; } } o[y * LW + x] = t / n; } s = o; } return s; }
/** whitecap cover of the open sea for a significant wave height, through the wind that raises it (fully grown sea, Hs = 0.0246 U^2) */
export const windOf = hs => Math.sqrt(Math.max(0, hs) / .0246); export const whitecaps = (hs, [a, b]) => a * Math.pow(windOf(hs), b);
