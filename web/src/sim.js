// The world as an instrument: for films, games and robots. Loaded only when it is asked for: const sim = await earthSim().
//   await sim.look({ lat, lon, up: 1.7, heading: 90, pitch: 0, roll: 0, fov: 60, time: '2026-06-10T10:00:00Z' })   an exact camera (up: metres over the ground, or alt: metres over the sea)
//   const f = await sim.frame()        { width, height, rgba, depth (metres along the view), labels (CLASSES), camera }
//   await sim.vehicle(); await sim.step({ gas: 1, steer: 0 }, .05)     a vehicle in the solid world, in steps of exact length; the camera rides along (sim.mount)
//   await sim.record(points, { fps, seconds }, sink)                   a camera path as numbered files
// The same numbers give the same frame: time stands still between steps, and a frame is only taken when all ground in view has come.
import { target, texture, bindTarget, program, linked } from './gl.js'; import { COMMON, FULL } from './shaders/common.js'; import { curve } from './movie.js'; import { UNDER } from './drive.js'; import { normal, enu, add, scale, dot, cross, toECEF, toGeo, clamp, RAD, DEG } from './math.js'; import { FAMILIES } from './things.js';
/** what a pixel can be: name and colour of the label picture */
export const CLASSES = [['sky', '#86b6e8'], ['ground', '#8a7350'], ['water', '#2f62c9'], ['street', '#7a4b8f'], ['building', '#d0453c'], ['plant', '#3f9c44'], ['vehicle', '#1fc4c9'], ['person', '#f2a01d'], ['animal', '#c97f3a'], ['sign', '#f2e63d'], ['pole', '#b8b8b8'], ['barrier', '#9b6b4f'], ['object', '#e077c8']].map(([name, colour], id) => ({ id, name, colour }));
export const ID = Object.fromEntries(CLASSES.map(c => [c.name, c.id]));
const OWN = { sign: 'sign board tall chev entry street route km', pole: 'pole lamp mast', barrier: 'fence gate rail bollard hedge', building: 'balc ac awning blade porch step hood cornice dormer post chimney tank heater solar dish stair plant rebar', object: 'postbox' }, OF = { airport: 'building', landmarks: 'building', towers: 'building', houses: 'building', woods: 'plant', vehicles: 'vehicle', people: 'person', animals: 'animal', water: 'object', energy: 'building', farm: 'object', street: 'object' }, KIND = {};
for (const f in FAMILIES) for (const n in FAMILIES[f].shapes || {}) KIND[n] = OF[f] || 'object'; for (const c in OWN) for (const n of OWN[c].split(' ')) KIND[n] = c; for (const n of ['boat', 'yacht', 'vessel', 'ship']) KIND[n] = 'vehicle'; for (const n of ['wear', 'wearh']) KIND[n] = 'person';
/** class number of a thing by its recipe ('car|four|...') */
export const classOf = id => ID[KIND[id.split('|')[0]] || 'object'];

// ---------- files
/** an array as numpy reads it; shape: [height, width, ...] */
export function npy(a, shape) {
  const type = a instanceof Float32Array ? '<f4' : a instanceof Uint8Array || a instanceof Uint8ClampedArray ? '|u1' : (() => { throw Error('npy: bytes or 32 bit floats'); })(); let h = `{'descr': '${type}', 'fortran_order': False, 'shape': (${shape.join(', ')}${shape.length === 1 ? ',' : ''}), }`; h += ' '.repeat(63 - (10 + h.length) % 64) + '\n';
  const o = new Uint8Array(10 + h.length + a.byteLength); o.set([0x93, 78, 85, 77, 80, 89, 1, 0, h.length & 255, h.length >> 8]); for (let i = 0; i < h.length; i++) o[10 + i] = h.charCodeAt(i); o.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 10 + h.length); return o;
}
let CRC = null; const crc = b => { CRC ||= Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ i >>> 1 : i >>> 1; return i >>> 0; }); let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
/** files { name: bytes } as one zip, not made smaller: pictures already are */
export function zip(files) {
  const T = new TextEncoder(), out = [], dir = []; let at = 0, n = 0, long = 0; const put = (L, b) => { L.push(b); return b.length; }, head = (sig, size) => { const v = new DataView(new ArrayBuffer(size)); v.setUint32(0, sig, true); return v; };
  for (const [name, b] of Object.entries(files)) { const N = T.encode(name), c = crc(b), h = head(0x04034b50, 30), d = head(0x02014b50, 46); for (const [v, o] of [[h, 4], [d, 6]]) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, b.length, true); v.setUint32(o + 18, b.length, true); v.setUint16(o + 22, N.length, true); } d.setUint16(4, 20, true); d.setUint32(42, at, true); at += put(out, new Uint8Array(h.buffer)) + put(out, N) + put(out, b); long += put(dir, new Uint8Array(d.buffer)) + put(dir, N); n++; }
  const e = head(0x06054b50, 22); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, long, true); e.setUint32(16, at, true); const all = [...out, ...dir, new Uint8Array(e.buffer)], o = new Uint8Array(at + long + 22); let i = 0; for (const b of all) { o.set(b, i); i += b.length; } return o;
}
// ---------- cameras
/** the axes of a camera: heading from north over east, pitch up, roll to the right, all in degrees */
export function aim(lat, lon, heading = 0, pitch = 0, roll = 0) {
  const E = enu(lat, lon), h = heading * RAD, p = pitch * RAD, r = roll * RAD, F = add(scale(E.n, Math.cos(h)), E.e, Math.sin(h)), fwd = add(scale(F, Math.cos(p)), E.u, Math.sin(p)), up = add(scale(E.u, Math.cos(p)), F, -Math.sin(p)), right = cross(fwd, up); return { fwd, up: add(scale(up, Math.cos(r)), right, Math.sin(r)) };
}
/** points of a path ({ lat, lon, alt, heading, pitch, fov, t? }) as one smooth movement: u 0..1 -> point */
export function path(P) {
  const n = P.length - 1, T = P.map((p, i) => p.t ?? i / Math.max(1, n)), turn = k => { const o = [P[0][k] || 0]; for (let i = 1; i <= n; i++) o.push(o[i - 1] + (((P[i][k] || 0) - o[i - 1]) % 360 + 540) % 360 - 180); return o; }, V = { lat: P.map(p => p.lat), lon: turn('lon'), alt: P.map(p => p.alt), heading: turn('heading'), pitch: P.map(p => p.pitch || 0), roll: P.map(p => p.roll || 0), fov: P.map(p => p.fov || 60) };
  return u => Object.fromEntries(Object.entries(V).map(([k, v]) => [k, n ? curve(v.map((q, i) => [T[i], q]), clamp(u, 0, 1), 0, 0) : v[0]]));
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const MARK = `in vec2 vUV;out vec4 o;uniform sampler2D uDepth;uniform sampler2D uWas;uniform float uK;void main(){ivec2 p=ivec2(gl_FragCoord.xy);if(texelFetch(uDepth,p,0).r==texelFetch(uWas,p,0).r)discard;o=vec4(uK/255.);}`, METRE = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uDepth;void main(){float z=unlogz(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r);o=vec4(z>5e8?1./0.:z);}`;

export class Sim {
  constructor(earth, ctl) { this.e = earth; this.ctl = ctl; this.mount = { x: .4, y: 0, z: null, heading: 0, pitch: 0, fov: 70 }; this.car = null; this.was = { rate: earth.rate, scale: earth.scale, fov: earth.fov, css: earth.canvas.style.cssText }; earth.rate = 0; }
  get classes() { return CLASSES; }
  /** pixels of the pictures */
  size(w, h) { const E = this.e, c = E.canvas, d = Math.min(devicePixelRatio || 1, E.q.max); Object.assign(c.style, { width: w / d + 'px', height: h / d + 'px' }); E.scale = 1; E.sharp = 0; E.resize(); if (E.hdr.w !== w || E.hdr.h !== h) throw Error(`this window can only make ${E.hdr.w} x ${E.hdr.h}`); }
  close() { const E = this.e; this.leave(); E.view.free = undefined; E.rate = this.was.rate; E.scale = this.was.scale; E.fov = this.was.fov; E.canvas.style.cssText = this.was.css; E.exact = false; if (!E.run) E.start(); E.wake(); }
  time(t) { this.e.setTime ? this.e.setTime(+new Date(t)) : this.e.time = +new Date(t); }
  /** all ground, houses and streets of the view have come */
  async ready(most = 90000) { this.e.hurry = true; try { return await this.wait(most); } finally { this.e.hurry = false; } }
  async wait(most) {
    const E = this.e, P = E.planet, t0 = performance.now(), done = () => { const s = P.stats, T = E.plants?.street; return s.missing === 0 && s.waiting === 0 && !P.pending.length && !T?.waits && Object.values(E.P).every(p => p.ready()); }; for (let i = 0; i < 3; i++) { E.wake(); E.render(performance.now()); if (!done()) i = 9; else if (i === 2) return 0; } /* a camera that has only moved a little has all it needs */
    for (let calm = 0; calm < 4;) { E.wake(); if (!E.run) E.render(performance.now()); await wait(20); const s = P.stats, T = E.plants?.street; calm = done() ? calm + 1 : 0; if (performance.now() - t0 > most) throw Error('the ground did not come in time: ' + JSON.stringify({ missing: s.missing, waiting: s.waiting, pending: P.pending.length, streets: !!T?.waits, programs: Object.keys(E.P).filter(k => !E.P[k].ready()) })); } return Math.round(performance.now() - t0);
  }
  async look(p) {
    if (this.car) this.leave(); const E = this.e, v = E.view; if (p.time !== undefined) this.time(p.time); if (p.fov) E.fov = p.fov * RAD; const at = { heading: 0, pitch: 0, roll: 0, ...this.at, ...p }; if (!Number.isFinite(at.lat) || !Number.isFinite(at.lon)) throw Error('look needs lat and lon'); if (p.up !== undefined) delete at.alt; else if (p.alt !== undefined) delete at.up; else if (at.alt === undefined && at.up === undefined) at.up = 1.7;
    this.at = at; E.fly = null; Object.assign(v, { lat: at.lat, lon: at.lon, walk: false, base: undefined, eye: undefined, heading: at.heading, tilt: 0 }); let h = at.alt; if (h === undefined) { let g = E.landHeight(at.lat, at.lon); this.put(at, (g ?? 0) + at.up); await this.ready(); g = E.landHeight(at.lat, at.lon); h = (g ?? 0) + at.up; } this.put(at, h); await this.ready(); return this.camera();
  }
  put(at, h) { const v = this.e.view; v.range = Math.max(2, at.up ?? h); v.free = { pos: toECEF(at.lat, at.lon, h), ...aim(at.lat, at.lon, at.heading, at.pitch, at.roll) }; }
  /** where the camera is and how it sees: enough to put any pixel with its depth back into the world */
  camera() {
    const E = this.e, c = E.camera(), W = E.hdr.w, H = E.hdr.h, f = H / (2 * c.tf), B = enu(c.lat, c.lon), F = c.fwd, down = scale(c.up, -1), R = [c.right, down, F], e = dot(F, B.e), n = dot(F, B.n), flat = cross(F, B.u), right = scale(flat, 1 / Math.max(1e-9, Math.hypot(...flat))), g = E.landHeight(c.lat, c.lon);
    return { lat: c.lat, lon: c.lon, alt: c.alt, ground: g, heading: (Math.atan2(e, n) * DEG + 360) % 360, pitch: Math.asin(clamp(dot(F, B.u), -1, 1)) * DEG, roll: Math.atan2(-dot(c.right, B.u), dot(c.right, right)) * DEG, time: new Date(E.time).toISOString(), width: W, height: H, fx: f, fy: f, cx: W / 2, cy: H / 2, position_ecef_m: c.pos, axes_ecef: R /* right, down, forward */, axes_enu: R.map(a => [dot(a, B.e), dot(a, B.n), dot(a, B.u)]) };
  }
  async tools() {
    if (this.P) return; const gl = this.e.gl; this.P = { mark: program(gl, FULL, MARK), metre: program(gl, FULL, METRE) }; await linked(Object.values(this.P));
  }
  room(w, h) { if (this.lab?.w === w && this.lab.h === h) return; const gl = this.e.gl, T = (fmt, o) => texture(gl, { w, h, fmt, filter: 'nearest', ...o }); for (const t of [this.lab, this.old, this.far]) t?.free(); this.lab = target(gl, [T('rgba8')]); this.old = target(gl, [T('rgba8')], T('depth')); this.far = target(gl, [T('rgba32f')]); }
  /** called by the engine after each group of things: what is new in the depth picture belongs to class k. 0: a new picture begins */
  tag(k) {
    const E = this.e, gl = E.gl, H = E.hdr; if (k) E.full(this.P.mark, this.lab, { uDepth: H.depth, uWas: this.old.depth, uK: k }); else { bindTarget(gl, this.lab); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, H.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.old.fb); gl.blitFramebuffer(0, 0, H.w, H.h, 0, 0, H.w, H.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); bindTarget(gl, H); gl.enable(gl.DEPTH_TEST);
  }
  /** one finished picture. settle: how many times it is drawn, each a part of a pixel aside, until edges and clouds are clean */
  async frame({ depth = true, labels = true, settle = 20 } = {}) {
    await this.ready(); await this.tools(); const E = this.e, gl = E.gl, ran = E.run; E.stop(); try {
      const draw = n => { for (let i = 0; i < n; i++) { E.wake(); E.render((E.last ?? 0) + 250); } }; E.frame = 1000; E.look.prev = null; E.look.i = E.look.ci = 0; draw(settle); const w = E.canvas.width, h = E.canvas.height, o = { width: w, height: h, camera: this.camera() };
      const read = (fb, type, A, k) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); const a = new A(w * h * 4); gl.pixelStorei(gl.PACK_ALIGNMENT, 1); gl.readPixels(0, 0, w, h, gl.RGBA, type, a); const r = new (k === 4 ? Uint8ClampedArray : A)(w * h * k); for (let y = 0; y < h; y++) { const s = (h - 1 - y) * w * 4, d = y * w * k; if (k === 4) r.set(a.subarray(s, s + w * 4), d); else for (let x = 0; x < w; x++) r[d + x] = a[s + x * 4]; } return r; };
      o.rgba = read(null, gl.UNSIGNED_BYTE, Uint8Array, 4); for (let i = 3; i < o.rgba.length; i += 4) o.rgba[i] = 255;
      if (depth || labels) { this.room(w, h); E.exact = true; /* no part of a pixel aside */ if (depth) { draw(1); E.full(this.P.metre, this.far, { uDepth: E.hdr.depth }); o.depth = read(this.far.fb, gl.FLOAT, Float32Array, 1); } if (labels) { E.plants.street.classOf = classOf; E.tag = k => this.tag(k); try { draw(1); } finally { E.tag = null; if (E.plants) E.plants.tag = E.plants.street.tag = null; } o.labels = read(this.lab.fb, gl.UNSIGNED_BYTE, Uint8Array, 1); } E.exact = false; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); return o;
    } finally { E.exact = false; if (ran) E.start(); }
  }
  // ---------- a vehicle
  /** the nearest car, or one put on the nearest street; the camera rides in it from now on */
  async vehicle({ lat, lon, time, mount } = {}) {
    const E = this.e, V = E.view; this.leave(); V.free = undefined; if (time !== undefined) this.time(time); if (lat !== undefined) Object.assign(V, { lat, lon, range: 60, tilt: 40, walk: false, base: undefined }); await this.ready(); this.ctl.robot = true; const c = this.ctl.enter(); if (!c) { this.ctl.robot = false; throw Error('no street near here to drive on'); } this.car = c; c.vx = c.vy = c.vz = 0; c.steer = 0; if (mount) Object.assign(this.mount, mount); this.ride(); await this.ready(); return this.state();
  }
  leave() { if (!this.car) return; this.car = null; this.ctl.robot = false; if (this.ctl.car) this.ctl.leave(); this.e.view.free = undefined; }
  ride() {
    const E = this.e, V = E.view, c = this.car, m = this.mount; E.showCar(c); const [f, l, u] = c.ax, z = m.z ?? c.f.H * .8, pos = add(add(add(c.p, f, m.x), l, m.y), u, z), h = (m.heading || 0) * RAD, p = (m.pitch || 0) * RAD, F = add(scale(f, Math.cos(h)), l, -Math.sin(h)), G = toGeo(pos); c.hidden = m.show ? false : Math.abs(m.x) < c.f.L / 2 && Math.abs(m.y) < c.f.W / 2 && z < c.f.H; if (m.fov) E.fov = m.fov * RAD;
    Object.assign(V, { lat: G.lat, lon: G.lon, walk: false, base: undefined, range: Math.max(2, z), tilt: 0 }); V.free = { pos, fwd: add(scale(F, Math.cos(p)), u, Math.sin(p)), up: add(scale(u, Math.cos(p)), F, -Math.sin(p)) };
  }
  /** dt seconds further, in parts of 1/120 s. go: { gas -1..1, steer -1 (right) .. 1 (left), hand } */
  async step(go = {}, dt = .05) {
    const E = this.e, c = this.car; if (!c) throw Error('no vehicle: call sim.vehicle() first'); const land = (a, b) => E.landHeight(a, b) ?? c.h, n = Math.max(1, Math.round(dt * 120)); if (E.planet.stats.missing) await this.ready(); E.touch.at = null; E.touch.near(E.carPoint(c), c.lat, c.lon, 22 + c.f.L + Math.abs(c.speed) * 1.2);
    const s = E.plants.street.spot(E.carPoint(c)), under = c.on === 'floor' || s && s.dist < s.hw + 5 ? UNDER.road : UNDER.land, G = { gas: clamp(+go.gas || 0, -1, 1), steer: clamp(+go.steer || 0, -1, 1), hand: !!go.hand }; let hit = 0; for (let i = 0; i < n; i++) { c.step(dt / n, G, { solid: E.solid, land, depth: (a, b) => E.waterDepth(a, b), under }); hit = Math.max(hit, c.hit); } E.time += dt * 1000; this.ride(); E.wake(); return this.state(hit);
  }
  /** what a driver could know. road: metres to the middle of the street, its half width and the angle to it */
  state(hit = 0) {
    const E = this.e, c = this.car, s = E.plants.street.spot(E.carPoint(c)), heading = (90 - c.yaw * DEG + 720) % 360, a = s && ((heading - s.heading + 90) % 180 + 180) % 180 - 90; return { time: new Date(E.time).toISOString(), lat: c.lat, lon: c.lon, alt: c.h, heading, speed: c.speed, pitch: c.pitch, roll: c.roll, steer: c.steer, hit, on: c.on, air: !!c.air, length: c.f.L, width: c.f.W, height: c.f.H, road: s && { away: s.dist, half_width: s.hw, angle: a, rank: s.rank } };
  }
  // ---------- files
  async png(a, w, h) { const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(a, w, h), 0, 0); return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); }
  /** a frame as files: picture, depth in metres (npy), classes (npy, and as a coloured picture) and the camera */
  async files(f, name = 'frame') {
    const { width: w, height: h } = f, o = { [`${name}.png`]: await this.png(f.rgba, w, h), [`${name}.json`]: new TextEncoder().encode(JSON.stringify({ ...f.camera, state: f.state }, null, 1)) }; if (f.depth) o[`${name}_depth.npy`] = npy(f.depth, [h, w]);
    if (f.labels) { const C = CLASSES.map(c => [1, 3, 5].map(i => parseInt(c.colour.slice(i, i + 2), 16))), a = new Uint8ClampedArray(w * h * 4); f.labels.forEach((k, i) => { const c = C[k] || C[0]; a[i * 4] = c[0]; a[i * 4 + 1] = c[1]; a[i * 4 + 2] = c[2]; a[i * 4 + 3] = 255; }); o[`${name}_labels.npy`] = npy(f.labels, [h, w]); o[`${name}_labels.png`] = await this.png(a, w, h); } return o;
  }
  /** points: as for path(). sink(name, bytes) keeps a file. on(done, all): how far it is; giving false stops it */
  async record(points, { fps = 24, seconds = 8, depth = false, labels = false, settle = 20, clock = 1 } = {}, sink, on = () => {}) {
    const at = path(points), n = Math.max(1, Math.round(seconds * fps)), t0 = this.e.time; await sink('classes.json', new TextEncoder().encode(JSON.stringify(CLASSES, null, 1)));
    for (let i = 0; i < n; i++) { this.at = undefined; await this.look({ ...at(n > 1 ? i / (n - 1) : 0), time: t0 + i / fps * 1000 * clock }); const f = await this.frame({ depth, labels, settle }); for (const [k, b] of Object.entries(await this.files(f, String(i + 1).padStart(5, '0')))) await sink(k, b); if (on(i + 1, n) === false) return i + 1; } return n;
  }
}
let one = null; export const open = (earth, ctl) => one && one.e === earth ? one : one = new Sim(earth, ctl); export const shut = () => { one?.close(); one = null; };
