// Moving the camera: mouse, touch and keyboard. Runs once per frame, before the picture is drawn (earth.on('move')).
// The rule for the mouse: the ground you grab, or point at while zooming, stays under the cursor.
import { A, B, RAD, clamp, dot, norm, add, toGeo } from './math.js';
const wrap = d => ((d + 540) % 360 + 360) % 360 - 180, M_DEG = 111320, WALK = 5, RUN = 25; // m/s
const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'PageUp', 'PageDown', 'ShiftLeft', 'ShiftRight']);
/** true while the person is typing or using a form control that needs the keys itself */
export const typing = e => { const t = e?.tagName; return t === 'SELECT' || t === 'TEXTAREA' || (t === 'INPUT' && e.type !== 'checkbox'); };

export class Controls {
  /** on: { click(x, y, pointerType), walk(bool), lock(bool) } */
  constructor(earth, cv, on = {}) {
    Object.assign(this, { earth, cv, on, V: earth.view, keys: new Set(), pts: new Map(), stick: [0, 0], speed: [0, 0], turn: 0, tip: 0, hold: null, goal: 0, aim: null, glide: null, drift: [0, 0] }); this.fov = earth.fov;
    const listen = (t, k, f, o) => t.addEventListener(k, f, o);
    listen(cv, 'contextmenu', e => e.preventDefault());
    listen(cv, 'pointerdown', e => this.down(e)); listen(cv, 'pointermove', e => this.drag(e)); listen(cv, 'pointerup', e => this.up(e)); listen(cv, 'pointercancel', e => this.up(e));
    listen(cv, 'wheel', e => { e.preventDefault(); this.wheel(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? 5 : 1), -160, 160) * .0022), e.clientX, e.clientY); }, { passive: false });
    listen(cv, 'dblclick', e => { if (this.V.walk) return; const g = earth.pick(e.clientX, e.clientY); if (g) { this.rest(); earth.flyTo({ lat: g.lat, lon: g.lon, range: this.V.range / 4 }, 1100); } });
    listen(window, 'keydown', e => { if (this.off || e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement) || !MOVE.has(e.code)) return; e.preventDefault(); if (!e.code.startsWith('Shift')) earth.fly = null; this.keys.add(e.code); });
    listen(window, 'keyup', e => { this.keys.delete(e.code); if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') this.keys.clear(); });
    listen(window, 'blur', () => this.keys.clear()); listen(document, 'visibilitychange', () => this.keys.clear());
    listen(document, 'pointerlockchange', () => on.lock?.(this.locked)); listen(document, 'mousemove', e => { if (this.locked) this.look(-e.movementX, -e.movementY); });
    earth.on('move', dt => this.step(dt));
  }
  /** let something else drive the camera (the movie), or take it back */
  yield(off) { this.off = off; this.rest(); this.turn = this.tip = 0; this.hold = null; this.keys.clear(); this.pts.clear(); this.earth.fov = this.fov; if (off && this.locked) document.exitPointerLock(); }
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
  /** on foot: as go(), but the solid world says how far one gets and at what height one then stands */
  walk(right, ahead) {
    const e = this.earth, V = this.V, h = V.heading * RAD, c = Math.cos(h), s = Math.sin(h), land = (lat, lon) => e.landHeight(lat, lon) ?? e.feet ?? 0;
    const o = e.solid.walk(V.lat, V.lon, e.feet ?? land(V.lat, V.lon), ahead * s + right * c, ahead * c - right * s, land); e.feet = o.h;
    V.lat = clamp(V.lat + o.dn / M_DEG, -89.5, 89.5); V.lon += o.de / (M_DEG * Math.max(.05, Math.cos(V.lat * RAD)));
  }
  look(dx, dy) { const V = this.V, k = .14 * this.earth.fov / this.fov; V.heading -= dx * k; V.pitch = clamp(V.pitch + dy * k, -85, 85); }
  orbit(dx, dy) { if (this.V.walk) return this.look(dx, dy); this.V.heading += dx * .25; this.V.tilt = clamp(this.V.tilt - dy * .25, 0, 89); }

  down(e) {
    if (this.locked || this.off) return; try { this.cv.setPointerCapture(e.pointerId); } catch { /* already released */ } this.cv.focus({ preventScroll: true }); this.earth.fly = null; this.rest(); this.pts.set(e.pointerId, [e.clientX, e.clientY]); this.drift = [0, 0];
    if (this.pts.size === 1) { this.moved = 0; this.mode = this.V.walk ? 'look' : e.button || e.ctrlKey || e.shiftKey ? 'orbit' : 'pan'; this.hold = null; if (this.mode === 'pan') { this.hold = this.grab(e.clientX, e.clientY); if (!this.hold && !this.under(e.clientX, e.clientY, 0)) this.mode = 'orbit'; } }
    else if (this.pts.size === 2) { this.moved = 99; this.mode = 'pinch'; this.two = this.pair(); this.hold = this.V.walk ? null : this.grab(this.two.x, this.two.y); }
  }
  pair() { const [a, b] = [...this.pts.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), an: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
  drag(e) {
    const p = this.pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; this.moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY; this.when = performance.now();
    if (this.mode === 'pinch' && this.pts.size === 2) { const n = this.pair(), o = this.two; if (this.V.walk) this.look(n.x - o.x, n.y - o.y); else { this.V.range = clamp(this.V.range * clamp(o.d / n.d, .7, 1.4), 4, 4e7); this.V.heading -= wrap((n.an - o.an) / RAD); if (Math.abs(n.d - o.d) < 5) this.V.tilt = clamp(this.V.tilt - (n.y - o.y) * .35, 0, 89); if (this.hold) { this.hold.x = n.x; this.hold.y = n.y; } } this.two = n; return; }
    if (this.moved < 4) return; if (this.mode === 'look') this.look(dx, dy); else if (this.mode === 'orbit') this.orbit(dx, dy);
    else if (this.hold) { this.hold.x = p[0]; this.hold.y = p[1]; } else if (this.mode === 'pan') { const k = 2 * this.earth.cam.tf / this.cv.clientHeight * this.reach; this.go(-dx * k, dy * k / Math.max(.3, Math.cos(this.V.tilt * RAD))); } // grabbed close to the horizon: a steady pace instead
  }
  up(e) {
    if (!this.pts.delete(e.pointerId)) return; if (this.pts.size) { this.mode = 'none'; this.hold = null; return; }
    if (e.type === 'pointerup' && this.moved < 6 && !e.button) { if (this.V.walk && e.pointerType === 'mouse') this.lock(); else this.on.click?.(e.clientX, e.clientY, e.pointerType); }
    else if (this.hold && this.mode === 'pan' && performance.now() - this.when < 60) this.glide = this.drift; this.hold = null; this.mode = 'none';
  }
  lock() { try { this.cv.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here: dragging still looks around */ } }
  /** walking: narrows the field of view. Flying: eases towards a new distance, keeping the point under the cursor */
  wheel(f, x, y) { const e = this.earth; if (this.V.walk) { e.fov = clamp(e.fov * f, this.fov * .3, this.fov * 1.35); return; } e.fly = null; this.glide = null; this.goal = clamp((this.goal || this.V.range) * f, 4, 4e7); if (!this.aim || Math.hypot(this.aim.sx - x, this.aim.sy - y) > 3) this.aim = { ...(this.grab(x, y) || { none: 1 }), sx: x, sy: y }; }

  step(dt) {
    const e = this.earth, V = this.V, K = c => this.keys.has(c) ? 1 : 0; if (!e.cam || dt <= 0 || this.off) return; dt = Math.min(dt, .1); const ease = 1 - Math.exp(-dt * 11), fast = K('ShiftLeft') || K('ShiftRight');
    let x = K('KeyD') - K('KeyA') + this.stick[0], y = K('KeyW') + K('ArrowUp') - K('KeyS') - K('ArrowDown') + this.stick[1], turn = K('KeyE') - K('KeyQ'); const side = K('ArrowRight') - K('ArrowLeft'); if (V.walk) turn += side; else x += side; const l = Math.max(1, Math.hypot(x, y)), top = V.walk ? (fast ? RUN : WALK) : this.reach * (fast ? 2.4 : .8);
    if (x || y) { this.glide = null; this.aim = null; } // speed is kept in units of the top speed, so it stays even while zooming
    this.speed[0] += (x / l * top - this.speed[0]) * ease; this.speed[1] += (y / l * top - this.speed[1]) * ease; if (!x && !y && Math.hypot(...this.speed) < top * .002) this.speed = [0, 0]; if (this.speed[0] || this.speed[1]) (V.walk && e.solid ? this.walk : this.go).call(this, this.speed[0] * dt, this.speed[1] * dt);
    this.turn += (turn * 75 - this.turn) * ease; if (Math.abs(this.turn) > .05) V.heading += this.turn * dt; const tip = K('KeyR') - K('KeyF'); this.tip += (tip * 45 - this.tip) * ease; if (Math.abs(this.tip) > .05) { if (V.walk) V.pitch = clamp(V.pitch + this.tip * dt, -85, 85); else V.tilt = clamp(V.tilt + this.tip * dt, 0, 89); }
    const zoom = K('Minus') + K('NumpadSubtract') + K('PageDown') - K('Equal') - K('NumpadAdd') - K('PageUp'); if (zoom) { if (V.walk) e.fov = clamp(e.fov * Math.exp(zoom * dt), this.fov * .3, this.fov * 1.35); else { this.goal = 0; this.aim = null; V.range = clamp(V.range * Math.exp(zoom * dt * 1.7), 4, 4e7); } }
    if (this.goal && !V.walk) { const r = Math.log(this.goal / V.range); if (Math.abs(r) < .002) { V.range = this.goal; this.goal = 0; } else V.range *= Math.exp(r * (1 - Math.exp(-dt * 13))); if (this.aim && !this.aim.none) { e.camera(); this.follow({ ...this.aim, x: this.aim.sx, y: this.aim.sy }); } if (!this.goal) this.aim = null; }
    if (this.hold && this.moved >= 4) { e.camera(); const [a, b] = this.follow(this.hold), k = 1 - Math.exp(-dt * 25); this.drift = [this.drift[0] + (a / dt - this.drift[0]) * k, this.drift[1] + (b / dt - this.drift[1]) * k]; }
    else if (this.glide) { const cap = .45 * this.reach / M_DEG, g = this.glide, c = Math.max(.05, Math.cos(V.lat * RAD)), s = Math.hypot(g[0], g[1] * c), k = Math.min(1, cap / (s || 1)) * Math.exp(-dt * 5); g[0] *= k; g[1] *= k; if (s * k < cap * .004) this.glide = null; else { V.lat = clamp(V.lat + g[0] * dt, -89.5, 89.5); V.lon += g[1] * dt; } }
  }
  /** stand on the ground here, or step back up into the air */
  stand(on) { const V = this.V; if (on === V.walk) return; this.rest(); this.hold = null; this.earth.fov = this.fov; if (on) { V.pitch = 2; V.walk = true; this.earth.fly = null; } else { V.walk = false; V.range = 60; V.tilt = 78; if (this.locked) document.exitPointerLock(); } this.on.walk?.(on); }
}
