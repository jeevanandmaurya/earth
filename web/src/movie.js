// A film of the world. The one rule: a place is shown only after everything in view, and along the camera's path, has loaded.
// The following place is fetched while the present one plays (planet.js, `ahead`), and the camera keeps circling here until that is done.
// Only what cannot be fetched from afar (trees being modelled, or a graphics card with no room for two places) loads behind a still picture.
import { lerp, clamp } from './math.js';
/** a, b: camera at the start and end; hour: local solar time; day: [month, day]; s: seconds */
export const SCENES = [ // quick places stand between slow ones, so that mountains load while something light is on screen
  { title: 'Earth', text: 'One world, drawn from real data', a: { lat: 12, lon: 20, range: 2.1e7, tilt: 0, heading: 0 }, b: { lat: 20, lon: 70, range: 1.5e7 }, hour: 12.5, day: [4, 10], s: 12 },
  { title: 'Himalaya', text: 'Mount Everest, 8,849 m, the highest place on Earth', a: { lat: 27.96, lon: 86.90, range: 17000, tilt: 74, heading: 15 }, b: { lat: 27.98, lon: 86.92, range: 13500, heading: 38 }, hour: 9, day: [10, 25], s: 11 },
  { title: 'The Nile', text: 'Through the Sahara to the Mediterranean Sea', a: { lat: 26.2, lon: 31.5, range: 1.0e6, tilt: 38, heading: 0 }, b: { lat: 28.6, lon: 31.2, range: 7.5e5, heading: 6 }, hour: 10, day: [3, 10], s: 11 },
  { title: 'Alps', text: 'Snow peaks between Switzerland and Italy', a: { lat: 45.99, lon: 7.67, range: 9000, tilt: 74, heading: 190 }, b: { lat: 45.982, lon: 7.662, range: 7600, heading: 214 }, hour: 9.5, day: [7, 15], s: 11 },
  { title: 'Southern India', text: 'A country road in Tamil Nadu', a: { lat: 12.8976, lon: 79.4458, range: 420, tilt: 70, heading: 60 }, b: { lat: 12.8984, lon: 79.4470, range: 300, tilt: 72, heading: 74 }, hour: 9, day: [4, 15], s: 11 },
  { title: 'Norway', text: 'Fjords, valleys cut by ice and filled by the sea', a: { lat: 62.10, lon: 7.05, range: 16000, tilt: 70, heading: 60 }, b: { lat: 62.10, lon: 7.08, range: 13500, heading: 80 }, hour: 12, day: [6, 20], s: 11 },
  { title: 'Amazon', text: 'The largest rainforest on Earth', a: { lat: -5.2, lon: -66.5, range: 2500, tilt: 72, heading: 300 }, b: { lat: -5.194, lon: -66.51, range: 1700, tilt: 74, heading: 312 }, hour: 9, day: [8, 10], s: 11 },
  { title: 'Grand Canyon', text: 'Cut by the Colorado River', a: { lat: 36.10, lon: -112.10, range: 20000, tilt: 70, heading: 290 }, b: { lat: 36.11, lon: -112.125, range: 16500, heading: 308 }, hour: 16, day: [5, 10], s: 11 },
  { title: 'Sahara', text: 'The largest hot desert on Earth', a: { lat: 24.7, lon: 12.5, range: 4000, tilt: 74, heading: 200 }, b: { lat: 24.69, lon: 12.49, range: 3000, heading: 215 }, hour: 16.5, day: [3, 10], s: 10 },
  { title: 'Mount Fuji', text: '3,776 m, the highest mountain in Japan', a: { lat: 35.36, lon: 138.73, range: 24000, tilt: 74, heading: 330 }, b: { lat: 35.36, lon: 138.73, range: 19500, heading: 352 }, hour: 8.5, day: [4, 12], s: 11 },
  { title: 'Good night', text: 'The lights of Europe', a: { lat: 44, lon: 8, range: 4.2e6, tilt: 0, heading: 0 }, b: { lat: 36, lon: 14, range: 1.2e7 }, hour: 0, day: [12, 20], s: 13 },
];
const QUIET = 24, STALL = 12, LIMIT = 90; // frames without anything to load; seconds without progress, and in all, before a place is left out
/** share of the way after a share of the time: steady, then slowing to a stop */
const glide = k => k < .6 ? 1.25 * k : k < 1 ? 1 - (1 - k) ** 2 * 1.5625 : 1;
export class Movie {
  /** ui: { freeze(), reveal(scene, i, n), loading(scene, skipped), end(reason) } */
  constructor(earth, ui, scenes = SCENES) { Object.assign(this, { earth, ui, scenes, state: 'off', paused: false, i: 0, t: 0, to: null, goal: 0, hurry: false, high: new Map() }); earth.on('move', dt => this.move(dt)); earth.on('frame', () => this.frame()); }
  get on() { return this.state !== 'off'; }
  start(i = 0) { if (this.on) return; this.keep = this.earth.rate; this.earth.rate = 1; this.paused = false; this.shown = 0; this.state = 'play'; this.i = -1; this.to = i; }
  stop(reason = 'stopped') {
    if (!this.on) return; const e = this.earth, v = e.view; this.state = 'off'; this.to = null; e.ahead = null; e.rate = this.keep;
    if (v.base !== undefined) { const p = e.pick?.(e.canvas.clientWidth / 2, e.canvas.clientHeight / 2); delete v.base; if (p) Object.assign(v, { lat: p.lat, lon: p.lon, range: p.dist }); e.ground = undefined; } // the same camera, now turning about the ground it looks at
    this.ui.end(reason);
  }
  pause(on = !this.paused) { this.paused = on; this.earth.rate = on ? 0 : 1; }
  /** another place, by number of steps; the camera stays here until it has loaded */
  skip(d) { if (!this.on) return; if (this.state === 'load') this.to = clamp((this.to ?? this.i) + d, 0, this.scenes.length); else if (this.to === null) this.aim(clamp((this.hurry ? this.goal : this.i) + d, 0, this.scenes.length), true); }
  /** the place to go to next */
  aim(i, hurry = false) { this.goal = i; this.hurry = hurry; this.over = this.idle = this.sure = this.tight = 0; this.near = false; this.due = ''; this.told = false; this.earth.planet.stats.due = null; }
  /** height of the ground under both ends of a scene: undefined while asking, null if unknown */
  heights(s) { if (!this.high.has(s)) { const q = this.earth.planet.query?.bind(this.earth.planet), at = p => q(p.lat, p.lon).then(r => Math.max(r.height, r.level ?? r.height)); this.high.set(s, q ? undefined : null); if (q) Promise.all([at(s.a), at({ ...s.a, ...s.b })]).then(h => this.high.set(s, h.every(Number.isFinite) ? h : null), () => this.high.set(s, null)); } return this.high.get(s); }
  /** the camera t seconds into a scene. After its end the camera has arrived but goes on turning; seen from space the world goes on turning instead */
  pose(s, t) { const { a, b } = s, k = Math.max(0, t / s.s), g = glide(k), v = { walk: false, pitch: 0, tilt: 0, heading: 0, ...a }; for (const q in b) v[q] = q === 'range' ? Math.exp(lerp(Math.log(a.range), Math.log(b.range), g)) : lerp(a[q], b[q], q === 'heading' || q === 'lon' && a.range > 3e6 ? k : g); const h = this.high.get(s); v.base = h ? lerp(h[0], h[1], g) : undefined; return v; }
  time(s) { return Date.UTC(2026, s.day[0] - 1, s.day[1]) + (s.hour - s.a.lon / 15) * 36e5; }
  move(dt) {
    if (!this.on) return; const e = this.earth, s = this.scenes[this.i]; if (!s) return; e.fly = null; const play = this.state === 'play', next = this.scenes[this.goal]; if (play && !this.paused) this.t += dt; if (!play) { this.wait += dt; this.idle += dt; }
    Object.assign(e.view, this.pose(s, this.t)); if (!play) { e.ahead = (this.near ? [.2] : [.5, 1]).map(k => this.pose(s, k * s.s)); return; }
    if (next) this.heights(next); if (e.planet.stats.full && next && !this.near) { this.near = true; this.sure = 0; e.planet.stats.due = null; } /* no room for all of it: the start of the next scene is enough, the rest follows while it plays */ e.ahead = [this.pose(s, this.t + s.s / 4), ...(next ? (this.near ? [0, .2] : [0, .5, 1]).map(k => this.pose(next, k * next.s)) : [])];
    if (this.to !== null || !(this.hurry || this.t >= s.s && !this.paused)) return; if (!next || this.sure >= QUIET) { this.to = this.goal; return; }
    if (!this.told) { this.told = true; this.ui.loading(next, false); } this.over += dt; this.idle += dt;
    if (e.planet.stats.full) this.tight += dt; if (this.near && this.tight > 4) this.to = this.goal; else if (this.idle > STALL || this.over > LIMIT) { this.ui.loading(next, true); this.aim(this.goal + 1, true); }
  }
  /** after each finished picture */
  frame() {
    if (!this.on) return; const e = this.earth, p = e.planet;
    if (this.to !== null) { const i = this.to, held = this.state === 'load'; this.to = null; if (i >= this.scenes.length) return this.stop(this.shown ? 'finished' : 'slow'); if (!held) this.ui.freeze(); const s = this.scenes[this.i = i]; this.heights(s); this.state = 'load'; this.t = this.wait = this.idle = this.still = 0; this.made = p.stats.made; e.ground = undefined; Object.assign(e.view, this.pose(s, 0)); e.setTime(this.time(s)); e.ahead = null; this.ui.loading(s, false); this.fresh = true; return; }
    if (this.state === 'play') { const d = p.stats.due?.slice(1), n = d?.join(); if (d && n !== this.due) { this.due = n; this.idle = 0; } this.sure = d?.length && d.every(k => !k) && this.high.get(this.scenes[this.goal]) !== undefined ? this.sure + 1 : 0; return; }
    if (this.fresh) { this.fresh = false; return; } // the first picture after a cut has not asked for anything yet
    if (p.stats.made !== this.made) { this.made = p.stats.made; this.idle = 0; }
    this.still = p.stats.waiting === 0 && !p.pending.length && (p.stats.ahead === 0 || p.stats.full) && !e.plants?.queue?.length && this.high.get(this.scenes[this.i]) !== undefined ? this.still + 1 : 0;
    if (this.still >= QUIET) { this.state = 'play'; this.shown++; this.aim(this.i + 1); this.ui.reveal(this.scenes[this.i], this.i, this.scenes.length); } else if (this.idle > STALL || this.wait > LIMIT) { this.ui.loading(this.scenes[this.i], true); this.to = this.i + 1; }
  }
}
