// The picture: local air and clouds for the shaders, sub-pixel jitter, and every pass after the ground is drawn.
import { texture, target } from './gl.js'; import { Local, LW, LH } from './local.js'; import * as M from './math.js';
const { clamp, lerp, smooth, dot } = M, frac = x => x - Math.floor(x), halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };
const FAR = { aod: .11, ang: 1.0, sr: .97, sg: .97, sb: .97, g: .72, H: 1.4 }; // the haze of the whole planet, for views from space
/** how thick fog lies on day D, 0..1: neighbouring places share it, and over the days it comes as often as `share` says */
export const fogOn = (lat, lon, D, share) => { const x = lon / 2 + 400, y = lat / 2 + 200, a = Math.floor(x), b = Math.floor(y), u = x - a, t = y - b, W = [(1 - u) * (1 - t), u * (1 - t), (1 - u) * t, u * t], r = W.reduce((s, w, i) => s + w * (M.hash(a + (i & 1), b + (i >> 1), D, 7) / 4294967296 - .5), 0) / Math.sqrt(W.reduce((s, w) => s + w * w, 0) / 12); return smooth(-.02, .05, share - 1 / (1 + Math.exp(-1.7 * r))); };
export class Look {
  constructor(earth) {
    const gl = this.gl = earth.gl, a = earth.tree.spheres.atmosphere, s = earth.tree.spheres.hydrosphere.seas; this.e = earth; this.local = earth.local || new Local(earth.tree, earth.climate); this.bytes = null; this.i = 0; this.keep = 0; this.ci = 0;
    const T = () => texture(gl, { w: LW, h: LH, wrap: 'repeat', wrapT: 'clamp' }); this.la = T(); this.lb = T(); this.ls = T(); const n = a.night_sky, w = a.weather, au = n.aurora, col = s.water_types;
    Object.assign(earth.U, { uLocA: this.la, uLocB: this.lb, uLocS: this.ls, uWeather2: earth.weatherT.colors[1], uCycTop: w.cyclones.top_km, uLayer: [w.cloud.extinction_per_km, w.cloud.ice_height_km, w.cloud.rain_extinction_per_km, 0], uKd: col.flatMap(t => t.kd), uGlow: col.flatMap(t => t.glow), uCoral: s.sand.coral, uBed: s.sand.cold, uBedT: [s.sand.cold_below_c, s.sand.coral_above_c], uCap: [...s.waves.whitecap, s.waves.foam_albedo], uClear: a.haze.view.clear_day,
      uGlowS: [n.airglow.height_km, n.airglow.thickness_km, n.airglow.brightness, 0], uGlowC: n.airglow.color, uPole: M.normal(...au.magnetic_pole), uOval: [au.oval.colatitude_deg, au.oval.night_shift_deg, ...au.height_km], uAurL: au.low_color, uAurH: au.high_color, uSoft: earth.q.soft });
  }
  /** refresh the month's grids; month as 0..12 */
  month(mo) { this.local.fill(mo); this.bytes = this.local.bytes(this.bytes || {}); const gl = this.gl; for (const [t, k] of [[this.la, 'a'], [this.lb, 'b'], [this.ls, 'sea']]) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LW, LH, gl.RGBA, gl.UNSIGNED_BYTE, this.bytes[k]); } this.e.weatherDay = undefined; }
  /** sub-pixel shift of this frame, so edges are sampled at many places over time */
  jitter(cam) { if (this.e.exact) { cam.jit = [0, 0]; cam.vp0 = cam.vp; return; } const i = this.i = this.i % 16 + 1, jx = (halton(i, 2) - .5) * 2 / this.e.hdr.w, jy = (halton(i, 3) - .5) * 2 / this.e.hdr.h; cam.jit = [jx, jy]; cam.vp0 = cam.vp; cam.vp = cam.vp.map((v, k) => k % 4 === 0 ? v + jx * cam.vp0[k + 3] : k % 4 === 1 ? v + jy * cam.vp0[k + 2] : v); const I = cam.inv; cam.inv = I.map((v, k) => k > 11 && k < 15 ? v - jx * I[k - 12] - jy * I[k - 8] : v); }
  /** uniforms that make the light local */
  uniforms(cam, sun, moon, lit, day, tm, cyc) {
    const L = this.local, w = this.e.tree.spheres.atmosphere, hk = cam.alt / 1000, gk = (cam.alt - cam.height) / 1000, f = smooth(20, 220, hk), p = this.here = L.at(cam.lat, cam.lon), m = {}; for (const k in FAR) m[k] = lerp(p[k], FAR[k], f);
    const air = this.air = L.air(m), h = Math.max(0, gk), od = m.aod * w.haze.view.clear_day * Math.exp(-h / m.H), dust = clamp(1 - m.ang, 0, 1), wh = 1 - Math.exp(-1.6 * od), th = .5 + .5 * Math.exp(-h / 8); this.od = od;
    const amb = [lerp(.80 * th + .10, 1.18 + .14 * dust, wh), lerp(.90 * th + .06, 1.10, wh), lerp(1.02 * th, 1.02 - .30 * dust, wh)];
    // clouds that can be seen from here: the slab the ray march has to cover
    let lo = 9, hi = 1, q = clamp(3 + hk / 35, 3, 14); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = L.at(clamp(cam.lat + j * q / 2, -89, 89), cam.lon + i * q / 2 / Math.max(.2, Math.cos(cam.lat * M.RAD))); lo = Math.min(lo, o.base); hi = Math.max(hi, o.base + (o.top - o.base) * 1.1); }
    const [A, B] = cyc; for (let i = 0; i < 18; i++) if (B[i * 4] > .05 && Math.acos(clamp(dot(cam.n, A.slice(i * 4, i * 4 + 3)), -1, 1)) < A[i * 4 + 3] + q * M.RAD) hi = Math.max(hi, w.weather.cyclones.top_km);
    // morning fog: how likely is a trait of the place, whether today is a hash of place and day
    const fg = w.weather.morning_fog, sl = Math.sin(cam.lat * M.RAD), sd = Math.sin(sun.dec * M.RAD), cl = Math.cos(cam.lat * M.RAD), cd = Math.cos(sun.dec * M.RAD), H0 = Math.acos(clamp(-sl * sd / Math.max(1e-4, cl * cd), -1, 1)) * 12 / Math.PI, lh = frac(day + cam.lon / 360) * 24, hs = lh - (12 - H0), D = Math.floor(day + cam.lon / 360);
    const F = L.fogAt(cam.lat, cam.lon, p.fog, fg), all = F.clears >= 23, low = F.base > 0 ? 0 : this.floor(cam) / 1000;
    this.fog = fogOn(cam.lat, cam.lon, D, F.share) * (all ? 1 : smooth(-5, -1.5, hs) * (1 - smooth(F.clears * .5, F.clears, hs)) * clamp(H0 / 3, 0, 1)) * (1 - smooth(4, 12, hk));
    const thick = lerp(...fg.extinction_per_km, M.hash(D, 77) / 4294967296), ft = F.top / 1000, soft = Math.max(.012, ft * .10), veil = this.fog * (1 - smooth(-.03, .06, hk - low - ft));
    const clear = this.e.view.walk || this.e.show.clearView === false || gk < .25 ? 0 : (1 - smooth(60, 150, hk)) * (1 - smooth(35, 68, this.e.view.tilt)); /* a slanted view is a photograph, with its clouds */
    return { uCloudDim: lerp(.34, .74, clear), uMieS: air.scatter, uMieE: air.extinct, uMieG: air.g, uAirH: [w.air.rayleigh.scale_height_km, air.H, w.air.ozone.centre_km, w.air.ozone.half_width_km], uAmbT: amb, uAod0: Math.max(.01, m.aod * w.haze.view.clear_day), uFarK: f, uDim: lerp(1, .56, smooth(300, 2500, hk)), uMoonC: w.night_sky.moon.light.map(v => v * lit * 1.6), uFog: [this.fog * thick, ft, soft, 6371 + low], uFogB: F.base / 1000, uFogSun: veil * .85,
      uSlab: [Math.max(.05, lo), hi], uRainOn: hi - lo > 4 && hk < 25 ? 1 : 0, uFar: smooth(110, 320, hk), uCloudK: 1 - smooth(50, 140, hk), uAO: this.e.q.ao && hk < 30 ? 1 : 0, uWaveH: p.wave * .5, uAur: this.aurora(cam, sun, day, hk) * w.night_sky.aurora.brightness, uMeter: 1 - smooth(300, 3000, hk), uSee: [Math.max(.05, this.e.view.range / 1000), clear] };
  }
  /** the low ground around the camera, where cold air and its fog gather */
  floor(cam) { const o = this.fl; if (o && Math.hypot(cam.lat - o.lat, (cam.lon - o.lon) * Math.cos(cam.lat * M.RAD)) < .004 && ++o.n % 40) return o.v += (o.to - o.v) * .06; const own = cam.alt - cam.height, hs = [own]; for (let i = 0; i < 12; i++) { const a = i * 2.39996, r = (.8 + i * .45) / 111, q = this.e.planet.surface(M.normal(clamp(cam.lat + r * Math.cos(a), -89.9, 89.9), cam.lon + r * Math.sin(a) / Math.max(.05, Math.cos(cam.lat * M.RAD)))); if (q) hs.push(M.toGeo(q.p).h - Math.min(0, q.water)); } hs.sort((a, b) => a - b); const to = Math.max(0, hs[Math.min(2, hs.length - 1)]), near = o && Math.abs(cam.lat - o.lat) + Math.abs(cam.lon - o.lon) < .1; this.fl = { lat: cam.lat, lon: cam.lon, n: 0, to, v: near ? o.v : to }; return this.fl.v; }
  aurora(cam, sun, day, hk) { const m = Math.abs(dot(cam.n, this.e.U.uPole)), ml = Math.asin(clamp(m, 0, 1)) / M.RAD; if (hk < 400 && (ml < 50 || dot(cam.n, sun.dir) > .02)) return 0; const k = Math.floor(day), u = i => .45 + 1.1 * (M.hash(i, 911) / 4294967296) ** 1.6; return lerp(u(k), u(k + 1), day - k); } // quiet and lively nights
  sky(U) { // the transmittance table follows the local haze
    const k = [...U.uMieE, U.uAirH[1]]; if (!this.sk || k.some((v, i) => Math.abs(v - this.sk[i]) > .015 * Math.abs(this.sk[i]) + 1e-6)) { this.sk = k; this.e.full(this.e.P.trans, this.e.transT, U); } }
  resize(T, w, h) { const gl = this.gl, e = this.e.q.cloud; for (const t of ['cl', 'shade', 'c0', 'c1', 'h0', 'h1']) this[t]?.free(); const C = () => target(gl, [T(w / e, h / e, 'rgba16f'), T(w / e, h / e, 'rgba16f')]); this.cl = target(gl, [T(w / e, h / e, 'rgba32ui', { filter: 'nearest' })]); this.c0 = C(); this.c1 = C(); { const S = () => T(w / Math.max(2, e), h / Math.max(2, e), 'rgba16f'); this.shade = target(gl, this.e.q.ao ? [S(), S()] : [S()]); } this.h0 = target(gl, [T(w, h, 'rgba16f')]); this.h1 = target(gl, [T(w, h, 'rgba16f')]); this.prev = null; }
  /** clouds, shade, composition, history, tone */
  passes(U, cam, tm, sid) {
    const E = this.e, P = E.P, q = E.q, hdr = E.hdr, on = E.show.clouds, pv = this.prev, mv = pv ? M.sub(cam.pos, pv.pos) : [0, 0, 0], jump = pv ? Math.abs(tm - pv.tm) : 1e12, cut = !pv || M.len(mv) > Math.max(60, cam.height * 2) || dot(cam.fwd, pv.fwd) < .5 || jump > 6e5 && E.rate < 600;
    const F = { ...U, uColor: hdr.colors[0], uDepth: hdr.depth, uRes: [hdr.w, hdr.h], uPrev: (pv || cam).vp0, uMove: mv, uJit: cam.jit }; this.ci ^= 1; const c = this.ci ? this.c1 : this.c0, cp = this.ci ? this.c0 : this.c1, h = this.ci ? this.h1 : this.h0, hp = this.ci ? this.h0 : this.h1;
    if (on) { E.full(P.cloud, this.cl, { ...F, uSteps: U.uFar >= 1 ? 1 : q.steps }); E.full(P.cloudacc, c, { ...F, uRaw: this.cl.colors[0], uHist: cp.colors[0], uHistT: cp.colors[1], uKeep: cut || jump > 3e5 ? 0 : jump > 3e4 ? 4 : 20 }); }
    E.full(P.shade, this.shade, { ...F, uRes: [this.shade.w, this.shade.h] });
    E.full(P.compose, E.out, { ...F, uCloud: c.colors[0], uCloudT: c.colors[1], uShade: this.shade.colors[0], uBack: this.shade.colors[1] || this.shade.colors[0], uBackOn: this.shade.colors[1] ? 1 : 0, uSid: sid });
    if (E.show.plants && E.plants?.street.anchor && cam.height < 3500) E.plants.street.wires(U, M.sub(E.plants.street.anchor, cam.pos), cam.n, hdr); // drawn before the history pass, which smooths them
    E.full(P.taa, h, { ...F, uColor: E.out.colors[0], uHist: hp.colors[0], uKeep: cut ? 0 : 14 });
    E.full(P.bloom, E.b1, { ...F, uColor: h.colors[0], uDir: [4.4 / hdr.w, 0] }); E.full(P.bloom, E.b2, { ...F, uColor: E.b1.colors[0], uDir: [0, 4.4 / hdr.h] }); if (!E.veil) E.full(P.final, null, { ...F, uColor: h.colors[0], uBloom: E.b2.colors[0], uRes: [E.canvas.width, E.canvas.height] });
    this.prev = { pos: cam.pos, vp0: cam.vp0, fwd: cam.fwd, tm };
  }
}
