// A film of the world: flights, drives along real roads and streets, and dives from space to the ground without a cut.
// The one rule: a place is shown only after everything in view, and along the camera's path, has loaded.
// The following scene is fetched while the present one plays (planet.js, `ahead`), and the camera keeps moving gently here until that is done.
// A scene marked `join` goes on from the camera of the one before it; the others begin behind a still picture that fades away.
import { lerp, clamp, smooth, RAD, DEG, normal, toGeo } from './math.js';
const M = 111320, POSE = { range: 1000, tilt: 0, heading: 0, fov: 45 }, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
/** older, simpler scenes: a, b instead of keys */
const keysOf = s => s.keys || (s.keys = [[0, s.a], [1, s.b]]);
/** a smooth curve through keys [time, value] that never overshoots; v0, v1: speed at the ends, by default that of the first and last stretch */
export function curve(K, u, v0, v1) {
  const n = K.length - 1; if (!n) return K[0][1]; const d = i => (K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]), m = i => { if (!i) return v0 ?? d(0); if (i === n) return v1 ?? d(n - 1); const a = d(i - 1), b = d(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  if (u <= K[0][0]) return K[0][1] + (u - K[0][0]) * m(0); if (u >= K[n][0]) return K[n][1] + (u - K[n][0]) * m(n); let i = 0; while (u > K[i + 1][0]) i++;
  const h = K[i + 1][0] - K[i][0], t = (u - K[i][0]) / h, q = 1 - t; return K[i][1] * (1 + 2 * t) * q * q + m(i) * h * t * q * q + K[i + 1][1] * t * t * (3 - 2 * t) - m(i + 1) * h * t * t * q;
}
/** a road as a path: metres along it -> { lat, lon, heading } */
export function path(P) {
  if (P.way) return P.way; const c = Math.cos(P[0][0] * RAD), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], (P[i][1] - P[i - 1][1]) * c) * M);
  const L = S.at(-1), on = s => { s = clamp(s, 0, L); let i = 1; while (i < P.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1]), g = k => P[clamp(k, 0, P.length - 1)]; return [0, 1].map(k => { const a = g(i - 2)[k], b = g(i - 1)[k], e = g(i)[k], f = g(i + 1)[k]; return .5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - f) * t * t + (3 * b - a - 3 * e + f) * t * t * t); }); };
  const at = s => { const p = on(s), a = on(s - 18), b = on(s + 26); return { lat: p[0], lon: p[1], heading: Math.atan2((b[1] - a[1]) * c, b[0] - a[0]) * DEG }; }; at.length_m = L; return P.way = at;
}
const TRACKS = { // [lat, lon] along real roads (assets/roads) and streets of the town plan; tests/movie.test.mjs checks that they still lie on them
  tokyo: [[35.671055,139.757765],[35.671323,139.758038],[35.6716,139.758297],[35.671881,139.758549],[35.672162,139.758802],[35.672442,139.759055],[35.67272,139.759313],[35.672995,139.759574],[35.673266,139.759843],[35.673537,139.760112],[35.673807,139.760381],[35.67407,139.760661],[35.674338,139.760935]],
  florence: [[43.777126,11.253671],[43.777463,11.25383],[43.777803,11.253976],[43.778144,11.254114],[43.778482,11.254269],[43.778824,11.254409],[43.779167,11.25454],[43.77951,11.254668],[43.779854,11.254795],[43.780196,11.254934],[43.780531,11.255099],[43.78087,11.255249],[43.781213,11.255383],[43.781555,11.255517],[43.781902,11.255627],[43.782246,11.255755]],
  havana: [[23.124805,-82.366896],[23.124495,-82.366744],[23.124185,-82.366592],[23.123879,-82.366429],[23.123573,-82.366268],[23.123261,-82.366119],[23.122947,-82.365977],[23.122636,-82.365829],[23.122309,-82.365725],[23.121982,-82.365624]],
  pass: [[41.98134,72.870385],[41.981643,72.870025],[41.981945,72.869665],[41.982247,72.869305],[41.982549,72.868946],[41.982851,72.868586],[41.983156,72.868231],[41.983488,72.867923],[41.983853,72.867694],[41.984232,72.867506],[41.984612,72.867318],[41.984991,72.867131],[41.98537,72.866943],[41.985746,72.866744],[41.986114,72.866521],[41.986475,72.866278],[41.986834,72.866028],[41.987192,72.865778],[41.987551,72.865527],[41.987909,72.865277],[41.988267,72.865027],[41.988626,72.864776]],
};
/** keys: [share of the time, camera]; drive: a road with a speed in m/s, whose keys may turn the camera aside (heading is then measured from the road) */
const fly = (title, text, hour, day, s, keys, more) => ({ title, text, hour, day, s, keys, ...more });
const drive = (title, text, hour, day, s, track, speed, keys, more) => ({ title, text, hour, day, s, track: TRACKS[track], speed, keys, ...more });
const TOKYO = drive('Tokyo', 'A street between the towers', 13, [5, 12], 15, 'tokyo', 13, [[0, { range: 15, tilt: 79, fov: 60 }], [.55, { range: 13, tilt: 80 }], [1, { range: 15, tilt: 78 }]], { join: true });
const FLORENCE = drive('Florence', 'A street in Tuscany', 17, [6, 5], 14, 'florence', 13, [[0, { range: 16, tilt: 80, fov: 58, heading: -8 }], [.6, { range: 14, tilt: 80, heading: 4 }], [1, { range: 38, tilt: 72, heading: 8 }]], { join: true });
const HAVANA = drive('Havana', 'Colours at the end of the day', 17.1, [12, 20], 14, 'havana', 11, [[0, { range: 14, tilt: 81, fov: 58, heading: 3 }], [1, { range: 18, tilt: 79, heading: -3 }]]);
/** the camera of a drive after a share of its time */
const spot = (d, k) => { const v = place(d, k * d.s); return { lat: v.lat, lon: v.lon, range: v.range, tilt: v.tilt, heading: (v.heading % 360 + 540) % 360 - 180, fov: v.fov }; };
/** down from space: the globe turns to the place first, then the ground comes up, and the camera lifts its eyes at the end */
const dive = (to, text, s, day, hour, from) => { const e = spot(to, 0), h = e.heading; return fly(to.title, text, hour, day, s, [[0, { lat: from.lat, lon: e.lon + wrap(from.lon - e.lon), range: from.range, tilt: from.tilt || 0, heading: from.heading || 0, fov: from.fov || 45 }], [.24, { lat: e.lat, lon: e.lon, range: from.range * .55, tilt: 0 }], [.62, { range: 9000, tilt: 18, heading: h * .55 }], [.82, { range: 700, tilt: 52, heading: h * .9 }], [1, { ...e }]], { join: true, at: e.lon, stop: true }); };
export const SCENES = [
  fly('Earth', 'One world, drawn from real data', 7.7, [5, 12], 14, [[0, { lat: 8, lon: 60, range: 1.35e7, tilt: 30, heading: -25, fov: 42 }], [1, { lat: 20, lon: 100, range: 1.5e7, tilt: 0, heading: 0, fov: 45 }]]),
  dive(TOKYO, 'From space to the street', 19, [5, 12], 13, { lat: 20, lon: 100, range: 1.5e7 }), TOKYO,
  fly('Grand Canyon', 'Cut by the Colorado River over millions of years', 17.6, [5, 10], 13, [[0, { lat: 36.096, lon: -112.095, range: 8200, tilt: 78, heading: 282, fov: 50 }], [1, { lat: 36.108, lon: -112.135, range: 5200, tilt: 82, heading: 304 }]]),
  fly('Matterhorn', '4,478 m, between Switzerland and Italy', 6.2, [7, 15], 13, [[0, { lat: 45.976, lon: 7.658, range: 11000, tilt: 76, heading: 168, fov: 45 }], [1, { range: 5200, tilt: 81, heading: 212, fov: 40 }]]),
  fly('Norway', 'Fjords, valleys cut by ice and filled by the sea', 19.5, [6, 20], 14, [[0, { lat: 62.099, lon: 7.088, range: 5700, tilt: 78, heading: 80, fov: 52 }], [1, { lat: 62.1, lon: 7.116, range: 4700, tilt: 80.5, heading: 69 }]]),
  drive('Tian Shan', 'A mountain road in Kyrgyzstan', 9.5, [7, 10], 14, 'pass', 17, [[0, { range: 14, tilt: 81, fov: 58 }], [.45, { range: 22, tilt: 77, heading: -10 }], [1, { range: 90, tilt: 68, heading: 12 }]]),
  fly('Himalaya', 'Mount Everest, 8,849 m, the highest place on Earth', 7.4, [6, 5], 13, [[0, { lat: 27.985, lon: 86.918, range: 7000, tilt: 80, heading: 2, fov: 42 }], [1, { range: 10500, tilt: 77, heading: 34 }]]),
  fly('Leaving the ground', 'Asia from above the air', 13, [6, 5], 13, [[0, { lat: 27.985, lon: 86.918, range: 10500, tilt: 77, heading: 34, fov: 42 }], [.32, { lat: 27.985, lon: 86.918, range: 60000, tilt: 58, heading: 26 }], [.66, { lat: 29, lon: 80, range: 2.6e6, tilt: 12, heading: 8 }], [1, { lat: 32, lon: 58, range: 1.3e7, tilt: 0, heading: 0, fov: 45 }]], { join: true, stop: true, at: 45 }),
  dive(FLORENCE, 'And down again', 18, [6, 5], 17, { lat: 32, lon: 58, range: 1.3e7 }), FLORENCE,
  fly('Namib', 'The oldest desert, its dunes red with iron', 16.3, [5, 10], 12, [[0, { lat: -24.752, lon: 15.318, range: 1900, tilt: 80, heading: 105, fov: 52 }], [1, { lat: -24.756, lon: 15.334, range: 1200, tilt: 82, heading: 126 }]]),
  fly('Bora Bora', 'A sunken volcano inside a ring of coral', 10, [8, 20], 12, [[0, { lat: -16.50, lon: -151.74, range: 26000, tilt: 40, heading: -20, fov: 45 }], [1, { range: 9500, tilt: 69, heading: 18 }]]),
  fly('Mount Fuji', '3,776 m, the highest mountain in Japan', 6.3, [4, 12], 12, [[0, { lat: 35.362, lon: 138.73, range: 12000, tilt: 82, heading: 318, fov: 42 }], [1, { range: 21000, tilt: 79, heading: 346 }]]),
  HAVANA,
  fly('Good night', 'The lights we live by', 21.5, [12, 20], 20, [[0, { ...spot(HAVANA, 1) }], [.24, { range: 420, tilt: 62 }], [.5, { lat: 23.128, lon: -82.37, range: 12000, tilt: 34 }], [.74, { lat: 27, lon: -83, range: 9e5, tilt: 12, heading: 0, fov: 45 }], [1, { lat: 33, lon: -88, range: 9.5e6, tilt: 0 }]], { join: true, at: -82.4, dusk: [.3, .72] }),
];
const QUIET = 24, STALL = 12, LIMIT = 90, BLEND = 3; // frames without anything to load; seconds without progress, and in all, before a place is left out; seconds in which a joined scene takes over the camera
/** the camera t seconds into a scene, without the height of the ground. After its end the camera has arrived but goes on turning; seen from space the world goes on turning instead */
export function place(s, t) {
  const K = keysOf(s), u = t / s.s, v = { walk: false, pitch: 0 }, far = K.at(-1)[1].range > 3e6 || K.length < 2 && K[0][1].range > 3e6;
  for (const q of ['lat', 'lon', 'range', 'tilt', 'heading', 'fov']) { let k = K.filter(e => e[1][q] !== undefined).map(e => [e[0], q === 'range' ? Math.log(e[1][q]) : e[1][q]]); if (!k.length) { if (POSE[q] === undefined) continue; k = [[0, POSE[q]]]; }
    const turns = q === 'heading' && !s.stop || q === 'lon' && far; let end = 0; if (turns && !s.track && k.length > 1 && k.at(-1)[0] === 1) { const [a, b] = k.slice(-2), lim = (q === 'lon' ? 1.2 : 1.5) * s.s; /* degrees a second */ end = clamp((b[1] - a[1]) / (b[0] - a[0]), -lim, lim); } const x = curve(k, u, s.join ? 0 : undefined, end); v[q] = q === 'range' ? Math.exp(x) : x; }
  if (s.track) { const at = path(s.track), r = s.join ? 2 : 0, x = Math.max(0, t - s.s), run = Math.min(t, s.s), m = s.speed * ((run < r ? run * run / (2 * r) : run - r / 2) + 3 * (1 - Math.exp(-x / 3))) + 1.2 * x, p = at(20 + m); v.lat = p.lat; v.lon = p.lon; v.heading += p.heading; } // after its time it only creeps on
  return v;
}
/** from one camera to another */
const mix = (a, b, k) => { const v = { ...b }; for (const q of ['lat', 'tilt', 'fov']) v[q] = lerp(a[q], b[q], k); for (const q of ['lon', 'heading']) v[q] = a[q] + wrap(b[q] - a[q]) * k; v.range = Math.exp(lerp(Math.log(a.range), Math.log(b.range), k)); if (a.base !== undefined && b.base !== undefined) v.base = lerp(a.base, b.base, k); return v; };
export class Movie {
  /** ui: { freeze(), reveal(scene, i, n, joined), loading(scene, skipped), end(reason) } */
  constructor(earth, ui, scenes = SCENES) { Object.assign(this, { earth, ui, scenes, state: 'off', paused: false, i: 0, t: 0, to: null, goal: 0, hurry: false, high: new Map(), flow: 1, from: null }); earth.on('move', dt => this.move(dt)); earth.on('frame', () => this.frame()); }
  get on() { return this.state !== 'off'; }
  start(i = 0) { if (this.on) return; this.keep = this.earth.rate; this.lens = this.earth.fov; this.earth.rate = 1; this.paused = false; this.shown = 0; this.state = 'play'; this.i = -1; this.to = i; this.from = null; this.alt = undefined; }
  stop(reason = 'stopped') {
    if (!this.on) return; const e = this.earth, v = e.view; this.state = 'off'; this.to = null; e.ahead = null; e.rate = this.keep; e.fov = this.lens;
    if (v.base !== undefined) { const p = e.pick?.(e.canvas.clientWidth / 2, e.canvas.clientHeight / 2); delete v.base; if (p) Object.assign(v, { lat: p.lat, lon: p.lon, range: p.dist }); e.ground = undefined; } // the same camera, now turning about the ground it looks at
    this.ui.end(reason);
  }
  pause(on = !this.paused) { this.paused = on; this.earth.rate = on ? 0 : 1; }
  /** another place, by number of steps; the camera stays here until it has loaded */
  skip(d) { if (!this.on) return; if (this.state === 'load') this.to = clamp((this.to ?? this.i) + d, 0, this.scenes.length); else if (this.to === null) this.aim(clamp((this.hurry ? this.goal : this.i) + d, 0, this.scenes.length), true); }
  /** the place to go to next */
  aim(i, hurry = false) { this.goal = i; this.hurry = hurry; this.over = this.idle = this.sure = this.tight = 0; this.near = false; this.due = ''; this.told = false; this.earth.planet.stats.due = null; }
  /** height of the ground under every key of a scene: undefined while asking, null if unknown or not needed */
  heights(s) {
    if (!this.high.has(s)) { const q = this.earth.planet.query?.bind(this.earth.planet), K = keysOf(s), P = s.track ? [] : K.map(k => place(s, k[0] * s.s)), at = p => q(p.lat, p.lon).then(r => Math.max(r.height, r.level ?? r.height)); this.high.set(s, q && P.length ? undefined : null);
      if (q && P.length) Promise.all(P.map(at)).then(h => this.high.set(s, h.every(Number.isFinite) ? h : null), () => this.high.set(s, null)); } return this.high.get(s); }
  /** the camera t seconds into a scene, over the ground */
  pose(s, t) { const v = place(s, t), h = this.high.get(s); v.base = h ? curve(keysOf(s).map((k, i) => [k[0], h[i]]), clamp(t / s.s, 0, 1), s.join ? 0 : undefined, 0) : undefined; return v; }
  /** the camera now: a joined scene takes over from the one before it, which goes on moving meanwhile */
  now(t = this.t) { const v = this.pose(this.scenes[this.i], t), f = this.from; if (!f || t >= BLEND) return v; const k = clamp(t / BLEND, 0, 1); return mix(this.pose(f.s, f.t + t), v, k * k * k * (k * (k * 6 - 15) + 10)); }
  /** the views a scene needs, by shares of its time: close together where it dives */
  stops(s) { const K = keysOf(s), n = K.length, r = K.map(k => k[1].range).filter(Boolean); return s.track ? [0, .3, .65, 1] : Math.max(...r) / Math.min(...r) > 20 ? [0, .25, .45, .6, .72, .84, 1] : [0, .5, 1]; }
  time(s) { return Date.UTC(2026, s.day[0] - 1, s.day[1]) + (s.hour - (s.at ?? place(s, 0).lon) / 15) * 36e5; }
  /** puts the camera there, on ground that rises and falls softly under it */
  put(v, dt) {
    const e = this.earth; let want = v.base; if (want === undefined || v.range < 1500) { const s = e.planet.surface?.(normal(v.lat, v.lon)); if (s) { const h = toGeo(s.p).h; want = Math.max(h, h - Math.min(0, s.water)); } }
    if (want !== undefined) { this.alt = this.alt === undefined || !dt ? want : this.alt + (want - this.alt) * (1 - Math.exp(-dt * 3.5)); v.base = this.alt; } e.fov = v.fov * RAD; delete v.fov; Object.assign(e.view, v);
  }
  move(dt) {
    if (!this.on) return; const e = this.earth, s = this.scenes[this.i]; if (!s) return; e.fly = null; const S = e.planet.stats, play = this.state === 'play', next = this.scenes[this.goal];
    if (play && !this.paused) { const lack = S.lack ?? 0, dive = this.stops(s).length > 4, f = lack <= 5 ? 1 : Math.max(dive && s.keys.at(-1)[1].range < 3e6 ? .2 : .5, 1 - (lack - 5) / 40); this.flow += (f - this.flow) * (1 - Math.exp(-dt * (f < this.flow ? 3 : 1.2))); this.t += dt * this.flow; } // where the ground ahead is not ready the camera takes its time
    if (!play) { this.wait += dt; this.idle += dt; }
    this.put(this.now(), play ? dt : 0); if (play && this.clock && !this.paused) { const c = this.clock, d = s.dusk || [0, .75], k = smooth(d[0] * s.s, d[1] * s.s, this.t); e.time = lerp(c[0], c[1], k); if (k >= 1) this.clock = null; }
    const all = this.stops(s); if (!play) { e.ahead = (this.near ? [.2] : all.slice(1)).map(k => this.pose(s, k * s.s)); return; }
    if (next) this.heights(next); if (S.full && next && !this.near) { this.near = true; this.sure = 0; S.due = null; } /* no room for all of it: the start of the next scene is enough, the rest follows while it plays */
    const mine = [this.now(this.t + 1.4), ...all.filter(k => k * s.s > this.t + 1.4).slice(0, 2).map(k => this.pose(s, k * s.s))]; this.own = mine.length; e.ahead = [...mine, ...(next ? (this.near ? [0, .2] : this.stops(next)).map(k => this.pose(next, k * next.s)) : [])];
    if (this.to !== null || !(this.hurry || this.t >= s.s && !this.paused)) return; if (!next || this.sure >= QUIET) { this.to = this.goal; return; }
    if (!this.told) { this.told = true; this.ui.loading(next, false); } this.over += dt; this.idle += dt;
    if (S.full) this.tight += dt; if (this.near && this.tight > 4) this.to = this.goal; else if (this.idle > STALL || this.over > LIMIT) { this.ui.loading(next, true); this.aim(this.goal + 1, true); }
  }
  /** after each finished picture */
  frame() {
    if (!this.on) return; const e = this.earth, p = e.planet;
    if (this.to !== null) {
      const i = this.to, held = this.state === 'load', last = this.i; this.to = null; if (i >= this.scenes.length) return this.stop(this.shown ? 'finished' : 'slow'); const s = this.scenes[i];
      if (s.join && !held && !this.hurry && i === last + 1 && last >= 0) { this.from = { s: this.scenes[last], t: this.t }; this.clock = [e.time, this.time(s)]; this.i = i; this.t = 0; this.shown++; this.aim(i + 1); this.ui.reveal(s, i, this.scenes.length, true); return; }
      if (!held) this.ui.freeze(); this.i = i; this.from = this.clock = null; this.flow = 1; this.alt = undefined; this.heights(s); this.state = 'load'; this.t = this.wait = this.idle = this.still = 0; this.made = p.stats.made; p.stats.lack = 0; e.ground = undefined; this.put(this.now(), 0); e.setTime(this.time(s)); e.ahead = null; this.ui.loading(s, false); this.fresh = true; return;
    }
    if (this.state === 'play') { const D = p.stats.due, d = D?.slice(this.own), n = d?.join(); p.stats.lack = p.stats.full || !D ? p.stats.missing : D[0]; /* with no room left there is nothing to wait for but what is in view */ if (d && n !== this.due) { this.due = n; this.idle = 0; } this.sure = d?.length && d.every(k => !k) && this.high.get(this.scenes[this.goal]) !== undefined ? this.sure + 1 : 0; return; }
    if (this.fresh) { this.fresh = false; return; } // the first picture after a cut has not asked for anything yet
    if (p.stats.made !== this.made) { this.made = p.stats.made; this.idle = 0; }
    this.still = p.stats.waiting === 0 && !p.pending.length && (p.stats.ahead === 0 || p.stats.full) && !e.plants?.queue?.length && !e.plants?.street?.waits && this.high.get(this.scenes[this.i]) !== undefined ? this.still + 1 : 0;
    if (this.still >= QUIET) { this.state = 'play'; this.shown++; this.aim(this.i + 1); this.ui.reveal(this.scenes[this.i], this.i, this.scenes.length, false); } else if (this.idle > STALL || this.wait > LIMIT) { this.ui.loading(this.scenes[this.i], true); this.to = this.i + 1; }
  }
}
