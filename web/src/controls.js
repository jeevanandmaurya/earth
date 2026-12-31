// Moving the camera: mouse, touch and keyboard. Runs once per frame, before the picture is drawn (earth.on('move')).
// The rule for the mouse: the ground you grab, or point at while zooming, stays under the cursor.
import { CLOSE, A, B, RAD, clamp, dot, norm, add, sub, enu, toGeo } from './math.js';
import { Car, FOUR, UNDER, headingOf, factsOf } from './drive.js'; import { samples } from './things/vehicles.js';
const wrap = d => ((d + 540) % 360 + 360) % 360 - 180, M_DEG = 111320, WALK = 5, RUN = 25; // m/s
const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'PageUp', 'PageDown', 'ShiftLeft', 'ShiftRight']);
/** true while the person is typing or using a form control that needs the keys itself */
export const typing = e => { const t = e?.tagName; return t === 'SELECT' || t === 'TEXTAREA' || (t === 'INPUT' && e.type !== 'checkbox'); };

export class Controls {
  /** on: { click(x, y, pointerType), walk(bool), lock(bool), drive(car or null), beside(bool) } */
  constructor(earth, cv, on = {}) {
    Object.assign(this, { earth, cv, on, V: earth.view, keys: new Set(), pts: new Map(), stick: [0, 0], speed: [0, 0], turn: 0, tip: 0, hold: null, goal: 0, aim: null, glide: null, drift: [0, 0] }); this.fov = earth.fov;
    const listen = (t, k, f, o) => t.addEventListener(k, f, o);
    listen(cv, 'contextmenu', e => e.preventDefault());
    listen(cv, 'pointerdown', e => this.down(e)); listen(cv, 'pointermove', e => this.drag(e)); listen(cv, 'pointerup', e => this.up(e)); listen(cv, 'pointercancel', e => this.up(e));
    listen(cv, 'wheel', e => { e.preventDefault(); this.wheel(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? 5 : 1), -160, 160) * .0022), e.clientX, e.clientY); }, { passive: false });
    listen(cv, 'dblclick', e => { if (this.V.walk) return; const g = earth.pick(e.clientX, e.clientY); if (g) { this.rest(); earth.flyTo({ lat: g.lat, lon: g.lon, range: this.V.range / 4 }, 1100); } });
    listen(window, 'keydown', e => { if (this.off || e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement) || !MOVE.has(e.code) && !(this.car && e.code === 'Space')) return; e.preventDefault(); if (!e.code.startsWith('Shift')) earth.fly = null; this.keys.add(e.code); });
    listen(window, 'keyup', e => { this.keys.delete(e.code); if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') this.keys.clear(); });
    listen(window, 'blur', () => this.keys.clear()); listen(document, 'visibilitychange', () => this.keys.clear());
    listen(document, 'pointerlockchange', () => on.lock?.(this.locked)); listen(document, 'mousemove', e => { if (this.locked) this.look(-e.movementX, -e.movementY); });
    earth.on('move', dt => this.step(dt));
  }
  /** let something else drive the camera (the movie), or take it back */
  yield(off) { if (off) this.leave(); this.off = off; this.rest(); this.turn = this.tip = 0; this.hold = null; this.keys.clear(); this.pts.clear(); this.earth.fov = this.fov; if (off && this.locked) document.exitPointerLock(); }
  get locked() { return document.pointerLockElement === this.cv; }
  /** stop everything that is still moving by itself */
  rest() { this.glide = this.aim = null; this.goal = 0; this.speed = [0, 0]; }
  /** where the ray under a screen point meets the level surface at height h, or null for sky */
  under(x, y, h) {
    const c = this.earth.cam, d = norm(add(add(c.fwd, c.right, (x / this.cv.clientWidth * 2 - 1) * c.tf * c.asp), c.up, (1 - y / this.cv.clientHeight * 2) * c.tf)), a = A + h, b = B + h, p = [c.pos[0] / a, c.pos[1] / a, c.pos[2] / b], v = [d[0] / a, d[1] / a, d[2] / b], q = dot(p, v), D = dot(v, v), s = q * q - D * (dot(p, p) - 1); if (s < 0 || q >= 0) return null; const t = (-q - Math.sqrt(s)) / D; return t > 0 ? { ...toGeo(add(c.pos, d, t)), dist: t } : null;
  }
  get reach() { return Math.max(this.V.range, this.earth.cam.height); }
  /** shift the view until the held ground point is under its screen point again; returns the shift in degrees */
  follow(o) {
    const V = this.V, la = V.lat, lo = V.lon; for (let i = 0; i < 2; i++) { const q = this.under(o.x, o.y, o.h); if (!q || q.dist > this.reach * 12) break; const lim = 3 * this.reach / M_DEG; V.lat = clamp(V.lat + clamp(o.lat - q.lat, -lim, lim), -89.5, 89.5); V.lon += clamp(wrap(o.lon - q.lon), -Math.min(lim / Math.max(.05, Math.cos(V.lat * RAD)), 40), Math.min(lim / Math.max(.05, Math.cos(V.lat * RAD)), 40)); this.earth.camera(); }
    return [V.lat - la, wrap(V.lon - lo)];
  }
  grab(x, y) { const g = this.earth.pick(x, y); return g && g.dist < this.reach * 8 ? { lat: g.lat, lon: g.lon, h: g.h, x, y } : null; }
  /** move by metres to the right and forward of the view */
  go(right, ahead) { const V = this.V, h = V.heading * RAD, c = Math.cos(h), s = Math.sin(h); V.lat = clamp(V.lat + (ahead * c - right * s) / M_DEG, -89.5, 89.5); V.lon += (ahead * s + right * c) / (M_DEG * Math.max(.05, Math.cos(V.lat * RAD))); }
  /** Nobody starts inside a house or with the nose at a wall, nor does one grow around a walker while the town is still loading: then one stands on the pavement of the nearest street, looking along it, or else at the nearest free spot. Walls let nobody in, so this is only asked when houses have come or one was set down here */
  settle() {
    const e = this.earth, V = this.V, S = e.solid; if (!S || this.settled === S.count) return; if (this.speed[0] || this.speed[1]) this.began = true; const gap = this.began ? .1 : 1.5; if (S.count) this.settled = S.count; const h = e.feet ?? e.landHeight(V.lat, V.lon); if (h === null || h === undefined || !S.indoors(V.lat, V.lon, h + 1, gap)) return;
    const s = e.plants?.street?.spot(e.carPoint({ lat: V.lat, lon: V.lon, h })), first = []; if (s && s.dist < 90) { const g = toGeo(s.p), a = s.heading * RAD, c = Math.max(.05, Math.cos(g.lat * RAD)); for (const w of [s.hw + 1, -s.hw - 1, 0]) first.push([g.lat - Math.sin(a) * w / M_DEG, g.lon + Math.cos(a) * w / (M_DEG * c)]); }
    const to = S.outdoors(V.lat, V.lon, h, first); if (!to) return; if (first.includes(to)) { const d = wrap(s.heading - V.heading); V.heading += Math.abs(d) > 90 ? d - Math.sign(d) * 180 : d; } V.lat = to[0]; V.lon = to[1]; e.feet = e.landHeight(to[0], to[1]) ?? h; this.speed = [0, 0];
  }
  /** on foot: as go(), but the solid world says how far one gets and at what height one then stands */
  walk(right, ahead) {
    const e = this.earth, V = this.V, h = V.heading * RAD, c = Math.cos(h), s = Math.sin(h), land = (lat, lon) => e.landHeight(lat, lon) ?? e.feet ?? 0; e.touch.near(e.carPoint({ lat: V.lat, lon: V.lon, h: e.feet ?? land(V.lat, V.lon) }), V.lat, V.lon, 25);
    const o = e.solid.walk(V.lat, V.lon, e.feet ?? land(V.lat, V.lon), ahead * s + right * c, ahead * c - right * s, land); e.feet = o.h;
    V.lat = clamp(V.lat + o.dn / M_DEG, -89.5, 89.5); V.lon += o.de / (M_DEG * Math.max(.05, Math.cos(V.lat * RAD)));
  }
  /** the traffic comes back once one has gone some way from the vehicle, not in one's face */
  traffic() { const c = this.left; if (!c || this.car) return; const V = this.V; if (!V.walk || Math.hypot(V.lat - c.lat, (V.lon - c.lon) * Math.cos(c.lat * RAD)) * M_DEG > 70) { this.left = null; this.earth.plants.street.calm = false; } }
  look(dx, dy) { const V = this.V, k = .14 * this.earth.fov / this.fov; V.heading -= dx * k; V.pitch = clamp(V.pitch + dy * k, -85, 85); }
  orbit(dx, dy) { if (this.car) { this.swing = wrap(this.swing + dx * .25); this.nod = clamp(this.nod - dy * .25, -45, 12); this.swung = performance.now(); return; } if (this.V.walk) return this.look(dx, dy); this.V.heading += dx * .25; this.V.tilt = clamp(this.V.tilt - dy * .25, 0, 89); }

  down(e) {
    if (this.locked || this.off) return; try { this.cv.setPointerCapture(e.pointerId); } catch { /* already released */ } this.cv.focus({ preventScroll: true }); this.earth.fly = null; this.rest(); this.pts.set(e.pointerId, [e.clientX, e.clientY]); this.drift = [0, 0];
    if (this.pts.size === 1) { this.moved = 0; this.mode = this.car ? 'orbit' : this.V.walk ? 'look' : e.button || e.ctrlKey || e.shiftKey ? 'orbit' : 'pan'; this.hold = null; if (this.mode === 'pan') { this.hold = this.grab(e.clientX, e.clientY); if (!this.hold && !this.under(e.clientX, e.clientY, 0)) this.mode = 'orbit'; } }
    else if (this.pts.size === 2) { this.moved = 99; this.mode = 'pinch'; this.two = this.pair(); this.hold = this.V.walk || this.car ? null : this.grab(this.two.x, this.two.y); }
  }
  pair() { const [a, b] = [...this.pts.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), an: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
  drag(e) {
    const p = this.pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; this.moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY; this.when = performance.now();
    if (this.mode === 'pinch' && this.pts.size === 2) { const n = this.pair(), o = this.two; if (this.car) { this.orbit(n.x - o.x, n.y - o.y); this.wheel(o.d / n.d); } else if (this.V.walk) this.look(n.x - o.x, n.y - o.y); else { this.V.range = clamp(this.V.range * clamp(o.d / n.d, .7, 1.4), CLOSE, 4e7); this.V.heading -= wrap((n.an - o.an) / RAD); if (Math.abs(n.d - o.d) < 5) this.V.tilt = clamp(this.V.tilt - (n.y - o.y) * .35, 0, 89); if (this.hold) { this.hold.x = n.x; this.hold.y = n.y; } } this.two = n; return; }
    if (this.moved < 4) return; if (this.mode === 'look') this.look(dx, dy); else if (this.mode === 'orbit') this.orbit(dx, dy);
    else if (this.hold) { this.hold.x = p[0]; this.hold.y = p[1]; } else if (this.mode === 'pan') { const k = 2 * this.earth.cam.tf / this.cv.clientHeight * this.reach; this.go(-dx * k, dy * k / Math.max(.3, Math.cos(this.V.tilt * RAD))); } // grabbed close to the horizon: a steady pace instead
  }
  up(e) {
    if (!this.pts.delete(e.pointerId)) return; if (this.pts.size) { this.mode = 'none'; this.hold = null; return; }
    if (e.type === 'pointerup' && this.moved < 6 && !e.button) { if (this.car) { /* a click means nothing at the wheel */ } else if (this.V.walk && e.pointerType === 'mouse') this.lock(); else this.on.click?.(e.clientX, e.clientY, e.pointerType); }
    else if (this.hold && this.mode === 'pan' && performance.now() - this.when < 60) this.glide = this.drift; this.hold = null; this.mode = 'none';
  }
  lock() { try { this.cv.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here: dragging still looks around */ } }
  /** walking: narrows the field of view. Flying: eases towards a new distance, keeping the point under the cursor */
  wheel(f, x, y) { const e = this.earth; if (this.car) { this.away = clamp(this.away * f, 5, 45); return; } if (this.V.walk) { e.fov = clamp(e.fov * f, this.fov * .3, this.fov * 1.35); return; } e.fly = null; this.glide = null; this.goal = clamp((this.goal || this.V.range) * f, CLOSE, 4e7); if (!this.aim || Math.hypot(this.aim.sx - x, this.aim.sy - y) > 3) this.aim = { ...(this.grab(x, y) || { none: 1 }), sx: x, sy: y }; }

  step(dt) {
    const e = this.earth, V = this.V, K = c => this.keys.has(c) ? 1 : 0; if (!e.cam || dt <= 0 || this.off) return; dt = Math.min(dt, .1); if (this.car) return this.steer(dt, K); this.traffic(); if (V.walk) this.settle(); else { this.settled = -1; this.began = false; } const ease = 1 - Math.exp(-dt * 11), fast = K('ShiftLeft') || K('ShiftRight');
    let x = K('KeyD') - K('KeyA') + this.stick[0], y = K('KeyW') + K('ArrowUp') - K('KeyS') - K('ArrowDown') + this.stick[1], turn = K('KeyE') - K('KeyQ'); const side = K('ArrowRight') - K('ArrowLeft'); if (V.walk) turn += side; else x += side; const l = Math.max(1, Math.hypot(x, y)), top = V.walk ? (fast ? RUN : WALK) : this.reach * (fast ? 2.4 : .8);
    if (x || y) { this.glide = null; this.aim = null; } // speed is kept in units of the top speed, so it stays even while zooming
    this.speed[0] += (x / l * top - this.speed[0]) * ease; this.speed[1] += (y / l * top - this.speed[1]) * ease; if (!x && !y && Math.hypot(...this.speed) < top * .002) this.speed = [0, 0]; if (this.speed[0] || this.speed[1]) (V.walk && e.solid ? this.walk : this.go).call(this, this.speed[0] * dt, this.speed[1] * dt);
    this.turn += (turn * 75 - this.turn) * ease; if (Math.abs(this.turn) > .05) V.heading += this.turn * dt; const tip = K('KeyR') - K('KeyF'); this.tip += (tip * 45 - this.tip) * ease; if (Math.abs(this.tip) > .05) { if (V.walk) V.pitch = clamp(V.pitch + this.tip * dt, -85, 85); else V.tilt = clamp(V.tilt + this.tip * dt, 0, 89); }
    const zoom = K('Minus') + K('NumpadSubtract') + K('PageDown') - K('Equal') - K('NumpadAdd') - K('PageUp'); if (zoom) { if (V.walk) e.fov = clamp(e.fov * Math.exp(zoom * dt), this.fov * .3, this.fov * 1.35); else { this.goal = 0; this.aim = null; V.range = clamp(V.range * Math.exp(zoom * dt * 1.7), CLOSE, 4e7); } }
    if (e.held) { e.held = false; if (this.goal < V.range) this.goal = 0; } // a wall is in the way: no closer
    if (this.goal && this.goal < V.range) e.zoomFrom = V.range;
    if (this.goal && !V.walk) { const r = Math.log(this.goal / V.range); if (Math.abs(r) < .002) { V.range = this.goal; this.goal = 0; } else V.range *= Math.exp(r * (1 - Math.exp(-dt * 13))); if (this.aim && !this.aim.none) { e.camera(); this.follow({ ...this.aim, x: this.aim.sx, y: this.aim.sy }); } if (!this.goal) this.aim = null; }
    if (this.hold && this.moved >= 4) { e.camera(); const [a, b] = this.follow(this.hold), k = 1 - Math.exp(-dt * 25); this.drift = [this.drift[0] + (a / dt - this.drift[0]) * k, this.drift[1] + (b / dt - this.drift[1]) * k]; }
    else if (this.glide) { const cap = .45 * this.reach / M_DEG, g = this.glide, c = Math.max(.05, Math.cos(V.lat * RAD)), s = Math.hypot(g[0], g[1] * c), k = Math.min(1, cap / (s || 1)) * Math.exp(-dt * 5); g[0] *= k; g[1] *= k; if (s * k < cap * .004) this.glide = null; else { V.lat = clamp(V.lat + g[0] * dt, -89.5, 89.5); V.lon += g[1] * dt; } }
  }
  /** get into the nearest vehicle of four wheels; when none stands within reach one is set on the nearest street, of a kind seen around here. Returns the car, or null */
  enter() {
    const e = this.earth, V = this.V, st = e.plants?.street; if (this.car || !e.solid || !st || this.off) return this.car || null; const h = e.feet ?? e.landHeight(V.lat, V.lon); if (h === null || h === undefined) return null; const C = e.carPoint({ lat: V.lat, lon: V.lon, h }); let car = null, had = null;
    for (const c of st.cars) { const d = Math.hypot(...sub(e.carPoint(c), C)); if (d < (had ? had.d : 60)) had = { c, d }; } const v = e.touch.vehicle(C, had ? had.d : 60), place = (p, yaw, id, paint, long) => { const g = toGeo(p); return new Car(id, { lat: g.lat, lon: g.lon, h: g.h, yaw }, paint, long); };
    if (v) { const { F, i } = v; car = place([C[0] + v.p[0], C[1] + v.p[1], C[2] + v.p[2]], headingOf(F[i + 3]), v.id, F[i + 7], F[i + 4]); F[i + 4] = F[i + 5] = F[i + 6] = 0; st.vanish(v.id, [C[0] + v.p[0], C[1] + v.p[1], C[2] + v.p[2]]); /* it leaves its place */ }
    else if (had) car = had.c; else { const s = st.spot(C); if (!s || s.dist > 600) return null; const like = e.touch.vehicle(s.p, 900); car = place(s.p, (90 - s.heading) * RAD, like ? like.id : samples.find(q => FOUR.test(q)), like ? like.F[like.i + 7] : 0xb8bcc0, like ? like.F[like.i + 4] : 1); }
    car.id = car.id.replace(/^car\|/, 'drive|'); car.f = factsOf(car.id, car.long); /* the same mesh with its lamps lit */ if (!st.cars.includes(car)) st.cars.push(car); if (st.cars.length > 12) { const old = st.cars.shift(); if (old.b) e.gl.deleteBuffer(old.b); }
    this.pullOut(car); this.rest(); this.hold = null; e.fly = null; this.car = e.car = car; st.calm = true; this.swing = this.nod = this.swung = 0; this.away ||= 0; this.away = Math.max(this.away, 5.5 + car.f.L * .6); this.footing = UNDER.road; this.asked = 0; this.inside = false; V.walk = false; V.pitch = 0; e.fov = this.fov; this.face = 90 - car.yaw / RAD; if (this.locked) document.exitPointerLock(); e.touch.when = -1e9; this.on.drive?.(car); return car;
  }
  /** from its place at the kerb into the lane beside it, on the side this country drives on, facing along the street the way it stood */
  pullOut(car) {
    const e = this.earth, st = e.plants.street, p = e.carPoint(car), s = st.spot(p); if (!s || s.dist > s.hw + 9) return; const left = st.kits.byKey(s.kit).left, B = enu(car.lat, car.lon), d = sub(p, s.p), x = dot(d, B.e), y = dot(d, B.n), way = Math.cos(car.yaw - (90 - s.heading) * RAD) < 0 ? -1 : 1, a = (90 - s.heading) * RAD, c = Math.cos(a), k = Math.sin(a), off = y * c - x * k; if (Math.abs(off) > s.hw + 4) return;
    const to = (left ? 1 : -1) * way * clamp(s.hw - (s.hw > 3.3 ? 2.3 : .9) - car.f.W / 2, 0, Math.min(s.hw / 2, 1.9)) /* clear of the cars at the kerb (things/vehicles.js) */, m = to - off, lat = car.lat + m * c / M_DEG, lon = car.lon - m * k / (M_DEG * Math.max(.05, Math.cos(car.lat * RAD))), h = e.landHeight(lat, lon); if (h === null) return; car.lat = lat; car.lon = lon; if (Math.abs(h - car.h) < 1) car.h = h; car.yaw = a + (way < 0 ? Math.PI : 0); car.pitch = car.roll = 0;
  }
  /** get out on the left side, on foot */
  leave() {
    const e = this.earth, V = this.V, c = this.car; if (!c) return; c.vx = c.vy = 0; c.hidden = false; const d = c.f.W / 2 + .7, s = Math.sin(c.yaw), k = Math.cos(c.yaw); this.car = e.car = null; this.left = c; V.base = V.eye = undefined; V.lat = c.lat + k * d / M_DEG; V.lon = c.lon - s * d / (M_DEG * Math.max(.05, Math.cos(c.lat * RAD))); V.heading = 90 - c.yaw / RAD; V.pitch = 0; V.walk = true; e.feet = c.h; e.ground = c.h; e.fov = this.fov; e.touch.when = -1e9; this.rest(); this.on.drive?.(null); this.on.walk?.(true);
  }
  /** one moment at the wheel: the keys, the vehicle, then the camera behind it or in its seat */
  steer(dt, K) {
    if (this.robot) return; /* sim.js holds the wheel */
    const e = this.earth, V = this.V, c = this.car, now = performance.now(), land = (lat, lon) => e.landHeight(lat, lon) ?? c.h, v0 = Math.abs(c.speed); e.touch.near(e.carPoint(c), c.lat, c.lon, 22 + c.f.L + v0 * 1.2);
    if (now - this.asked > 160) { this.asked = now; const s = e.plants.street.spot(e.carPoint(c)); this.footing = c.on === 'floor' || s && s.dist < s.hw + 5 ? UNDER.road : UNDER.land; }
    const go = { gas: clamp(K('KeyW') + K('ArrowUp') - K('KeyS') - K('ArrowDown') + this.stick[1], -1, 1), steer: clamp(K('KeyA') + K('ArrowLeft') - K('KeyD') - K('ArrowRight') - this.stick[0], -1, 1), hand: !!K('Space') };
    c.step(dt, go, { solid: e.solid, land, depth: (a, b) => e.waterDepth(a, b), under: this.footing }); if (c.hit > 1) this.on.hit?.(c.hit);
    const v = c.speed, back = now - this.swung > 1500 && !this.pts.size && Math.abs(v) > 2 ? Math.exp(-dt * 3) : 1; this.swing *= back; this.nod *= back; this.face += wrap(90 - c.yaw / RAD - this.face) * (1 - Math.exp(-dt * (this.inside ? 30 : 4.5)));
    V.lat = c.lat; V.lon = c.lon; V.heading = this.face + this.swing; c.hidden = this.inside;
    if (this.inside) { V.walk = true; V.base = c.h; V.eye = c.f.H * .82; V.pitch = clamp(Math.atan(c.pitch * Math.cos(this.swing * RAD)) / RAD - this.nod, -85, 85); }
    else { V.walk = false; V.eye = undefined; const up = c.f.H * .75; V.base = c.h + up; V.tilt = clamp(77 + this.nod - Math.atan(c.pitch) / RAD * .5, 20, 88); const t = V.tilt * RAD, h = V.heading * RAD, r = this.away, k = e.solid.sight(c.lat, c.lon, c.h + up, -Math.sin(h) * Math.sin(t) * r, -Math.cos(h) * Math.sin(t) * r, Math.cos(t) * r), want = Math.max(4, r * k - .4); V.range = want < V.range ? want : V.range + (want - V.range) * (1 - Math.exp(-dt * 3)); }
    e.showCar(c);
  }
  /** stand on the ground here, or step back up into the air */
  stand(on) { const V = this.V; if (this.car) { this.leave(); if (on) return; } if (on === V.walk) return; this.rest(); this.hold = null; this.earth.fov = this.fov; if (on) { V.pitch = 2; V.walk = true; this.earth.fly = null; } else { V.walk = false; V.range = 60; V.tilt = 78; if (this.locked) document.exitPointerLock(); } this.on.walk?.(on); }
}
