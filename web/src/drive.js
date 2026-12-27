// Driving. A vehicle is a few facts (length, width, height, wheelbase); weight, power and turning follow from them, so the same rule drives a small car and a bus.
// Four wheels feel the ground or the bridge below them; a row of circles along the body meets the walls, trees and cars of solid.js. Pure: no page, no card.
import { clamp, RAD } from './math.js'; import { STEP, MERGE } from './solid.js';
const G = 9.81, M = 111320, HOP = .3, TURN = 6.283185307 / 512;
export const FOUR = /^(car|drive|truck|bus)\|/, MOVING = /^(drive|truck|bus|slow|ride)\|/;
/** the heading in the turn number of an instance: vehicles carry the lean of the road in it as well (lean() of things/vehicles.js) */
export const headingOf = w => w > 500 ? ((w - 1000) % 512) * TURN : w;
/** facts of a vehicle from its recipe: name|form|length,width,height,... ; long: how much this one is stretched. Weight and power by size: estimated, fits a small car (1.3 t, 80 kW) and a city bus (11 t, 200 kW); three wheels carry a motorbike's engine */
export function factsOf(id, long = 1) {
  const [name, form, n] = id.split('|'), q = n.split(','), L = +q[0] * long, W = +q[1], H = +q[2], kg = 115 * L * W * H;
  return { name, L, W, H, base: form === 'four' && +q[4] > 1 ? +q[4] * long : L * .58, kg, watt: 8e4 * (kg / 1300) ** .45 * (form === 'three' ? .13 : 1), r: W / 2 };
}
/** grip and rolling resistance (m/s2) of what is under the wheels: estimated */
export const UNDER = { road: { grip: .9, roll: .15 }, land: { grip: .55, roll: .9 } };

export class Car {
  /** at: { lat, lon, h, yaw } yaw from east towards north, as all things stand */
  constructor(id, at, paint = 0xffffff, long = 1) { Object.assign(this, { id, paint, long, f: factsOf(id, long), lat: at.lat, lon: at.lon, h: at.h, yaw: at.yaw, vx: 0, vy: 0, vz: 0, steer: 0, pitch: 0, roll: 0, dive: 0, sway: 0, air: false, hit: 0, on: 'ground' }); }
  get speed() { return this.vx * Math.cos(this.yaw) + this.vy * Math.sin(this.yaw); }
  /** one moment. go: { gas -1..1, steer -1 (right) .. 1 (left), hand }; world: { solid, land(lat, lon) height, depth(lat, lon) of water, under } */
  step(dt, go, world) {
    const { solid, land, depth, under = UNDER.road } = world, F = this.f, A = under.grip * G, east = M * Math.max(.05, Math.cos(this.lat * RAD)); let c = Math.cos(this.yaw), s = Math.sin(this.yaw), v = this.vx * c + this.vy * s, side = this.vy * c - this.vx * s; const was = v; this.hit = 0;
    // ---- along: engine, brakes, air, rolling, slope
    if (!this.air) {
      const braking = go.gas && Math.sign(go.gas) !== Math.sign(v) && Math.abs(v) > .5; let a = 0;
      if (go.hand) a = 0; else if (go.gas > 0 && !braking) a = go.gas * Math.min(F.watt / (F.kg * Math.max(v, 3)), .7 * A); else if (go.gas < 0 && !braking) a = v > -7 ? go.gas * Math.min(2.5, .5 * A) : 0;
      const hill = -G * Math.sin(Math.atan(this.pitch)), stop = (braking ? .9 * A * Math.abs(go.gas) : 0) + (go.hand ? .6 * A : 0) + under.roll + .5 * 1.2 * .32 * F.W * F.H / F.kg * v * v + (go.gas ? 0 : .5);
      if (!go.gas && Math.abs(v) < .4 && Math.abs(hill) < .8 * A) v = 0; else { v += (a + hill) * dt; v = Math.sign(v) * Math.max(0, Math.abs(v) - stop * dt); }
      // ---- across: the wheels turn no further than the ground can hold, and stop a slide only as fast as it grips
      const most = Math.min(.6, Math.atan(F.base * .85 * A / Math.max(1, v * v))), want = clamp(go.steer, -1, 1) * most; this.steer += clamp(want - this.steer, -2.2 * dt, 2.2 * dt); this.steer = clamp(this.steer, -most, most);
      const turn = v * Math.tan(this.steer) / F.base * (go.hand ? 1.5 : 1); this.yaw += turn * dt; const vx = v * c - side * s, vy = v * s + side * c; c = Math.cos(this.yaw); s = Math.sin(this.yaw); v = vx * c + vy * s; side = vy * c - vx * s; side -= clamp(side, -1, 1) === side && !go.hand ? side * Math.min(1, dt * 14) : Math.sign(side) * Math.min(Math.abs(side), A * (go.hand ? .45 : 1.15) * dt);
      const k = 1 - Math.exp(-dt * 6); this.dive += (clamp((v - was) / dt, -9, 6) * .006 - this.dive) * k; this.sway += (clamp(turn * v, -9, 9) * .007 - this.sway) * k; // the body leans back when it speeds up and outwards in a bend
      this.vx = v * c - side * s; this.vy = v * s + side * c;
    }
    // ---- through the world, in short steps
    const len = Math.hypot(this.vx, this.vy) * dt, n = Math.max(1, Math.ceil(len / HOP)), at = [0, 0], d = dt / n, h0 = this.h; let z = 0; solid?.look(this.lat, this.lon, h0, len + F.L); const some = solid && solid.near.length;
    const ground = (u, w) => land(this.lat + w / M, this.lon + u / east) - h0, reach = F.L / 2 - F.r, balls = Math.max(1, Math.ceil(2 * reach / F.r)), wx = F.base / 2, wy = F.W * .42;
    const feel = (u, w, z) => { // the height below each wheel, and from them how the vehicle lies
      const H = [], rise = this.on === 'floor' ? MERGE : STEP; let floor = false; for (const [x, y] of [[wx, wy], [wx, -wy], [-wx, wy], [-wx, -wy]]) { const a = u + x * c - y * s, b = w + x * s + y * c, g = ground(a, b); if (some) { H.push(solid.support(a, b, z + this.pitch * x + this.roll * y, g, rise)); floor ||= solid.found === 'floor'; } else H.push(g); }
      if (floor) { const W = [[wx, wy], [wx, -wy], [-wx, wy], [-wx, -wy]].map(([x, y]) => z + this.pitch * x + this.roll * y), hang = H.map((h, i) => h < W[i] - .8), k = hang.filter(Boolean).length; if (k && k < 3) hang.forEach((q, i) => { if (q) H[i] = W[i]; }); } // one or two wheels over a gap: the others carry it
      return { z: (H[0] + H[1] + H[2] + H[3]) / 4, pitch: (H[0] + H[1] - H[2] - H[3]) / (4 * wx), roll: (H[0] - H[1] + H[2] - H[3]) / (4 * wy), floor };
    };
    for (let i = 0; i < n; i++) {
      const to = [at[0] + this.vx * d, at[1] + this.vy * d]; let px = 0, py = 0, spin = 0, shut = false;
      if (some) for (let b = 0; b <= balls; b++) { const o = -reach + 2 * reach * b / balls, ox = o * c, oy = o * s, t = [to[0] + ox, to[1] + oy]; if (!solid.clear([at[0] + ox, at[1] + oy], t, z, F.r)) shut = true; const x = t[0] - to[0] - ox, y = t[1] - to[1] - oy; if (x * x + y * y > px * px + py * py) { px = x; py = y; spin = (ox * y - oy * x) / (reach * reach + 1); } }
      const l = Math.hypot(px, py); if (l > 1e-4) { const nx = px / l, ny = py / l, q = this.vx * nx + this.vy * ny; if (q < 0) { this.hit = Math.max(this.hit, -q); this.vx -= nx * q * 1.15; this.vy -= ny * q * 1.15; this.vx *= .985; this.vy *= .985; } if (l < 1) { to[0] += px; to[1] += py; this.yaw += clamp(spin, -.03, .03); c = Math.cos(this.yaw); s = Math.sin(this.yaw); } else shut = true; }
      const q = feel(to[0], to[1], z); if (!q.floor && depth && depth(this.lat + to[1] / M, this.lon + to[0] / east) > .6 || q.pitch * Math.sign(this.speed || 1) > .9 || some && solid.low(to[0], to[1], z, this.on === 'floor' ? MERGE : STEP)) shut = true; // deep water, a cliff, a deck too low to pass under
      if (shut) { this.hit = Math.max(this.hit, Math.hypot(this.vx, this.vy)); this.vx *= -.1; this.vy *= -.1; continue; }
      at[0] = to[0]; at[1] = to[1]; const free = z + this.vz * d - G * d * d / 2;
      if (free > q.z + .06) { z = free; this.vz -= G * d; this.air = true; } else { const y = this.air ? q.z : z + (q.z - z) * (1 - Math.exp(-d * 22)); this.vz = clamp((y - z) / d, -12, 9); z = y; if (this.air) this.vz = 0; this.air = false; const k = 1 - Math.exp(-d * 14); this.pitch += (q.pitch - this.pitch) * k; this.roll += (q.roll - this.roll) * k; } this.on = q.floor ? 'floor' : 'ground';
    }
    this.lat += at[1] / M; this.lon += at[0] / east; this.h = h0 + z; this.yaw = (this.yaw % 6.283185307 + 6.283185307) % 6.283185307; return this;
  }
  /** its own axes in the world: forward, left, up. B: east, north, up of the place */
  axes([e, n, u]) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), P = this.pitch + this.dive, R = this.roll + this.sway, mix = (a, b, k) => { const v = [0, 1, 2].map(i => e[i] * a + n[i] * b + u[i] * k), l = Math.hypot(...v); return v.map(q => q / l); }, f = mix(c, s, P), l0 = mix(-s, c, R), up = [f[1] * l0[2] - f[2] * l0[1], f[2] * l0[0] - f[0] * l0[2], f[0] * l0[1] - f[1] * l0[0]], l = Math.hypot(...up), U = up.map(v => v / l);
    return [f, [U[1] * f[2] - U[2] * f[1], U[2] * f[0] - U[0] * f[2], U[0] * f[1] - U[1] * f[0]], U];
  }
}
