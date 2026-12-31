// The light of the lamps as a map around the camera, so that whatever stands in a street is lit by the lamps that stand there. Three squares one above the other in one picture, each eight times as wide
// as the one before, seen straight from above: r light of the street lamps on the ground (lamps.js; the pieces of ground bring it), g light of shop fronts and headlights, b how white the lamps are, a height of the ground.
// From how the light grows from point to point follows where its lamp is: see lampLight() in shaders/glow.js. By day nothing is drawn.
import { sub, dot, norm, cross, scale, clamp, enu } from './math.js'; import { target, texture, bindTarget, deep, buffer } from './gl.js'; import { MOVING } from './drive.js';
const SIDE = 512, STEP = 8, MOST = 1500;
export class Glow {
  constructor(gl, P) { this.gl = gl; this.P = P; this.S = [{}, {}, {}]; this.turn = 0; this.data = new Float32Array(MOST * 4); this.n = 0; }
  make() { const gl = this.gl, o = { w: SIDE, h: SIDE * 3 }; this.to = target(gl, [texture(gl, { ...o, fmt: 'rgba16f' })], texture(gl, { ...o, fmt: 'depth24' })); bindTarget(gl, this.to); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); buffer(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.vb = buffer(gl, this.data); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1); gl.bindVertexArray(null); }
  /** what shines besides the lamps: headlights (kind 1) and shop fronts (kind 0), from the lists of things near the camera: east, north of the middle of the square, bearing, kind */
  sources(street, mid, e, n) {
    let k = 0; const D = this.data, put = (p, yaw, kind) => { if (k < MOST) { D[k * 4] = dot(p, e); D[k * 4 + 1] = dot(p, n); D[k * 4 + 2] = yaw; D[k * 4 + 3] = kind; k++; } }; if (!street) return 0; const o = street.anchor && sub(street.anchor, mid);
    if (o) for (const [id, b] of street.bags) { const kind = id.startsWith('board|') ? 0 : MOVING.test(id) ? 1 : -1; if (kind < 0) continue; for (let i = 0; i < b.n; i += 8) put([b.a[i] + o[0], b.a[i + 1] + o[1], b.a[i + 2] + o[2]], b.a[i + 3], kind + (kind ? 0 : clamp(b.a[i + 4] / 10, .1, .9))); }
    for (const c of street.cars) if (c.p && !c.hidden) put(sub(c.p, mid), Math.atan2(dot(c.ax[0], n), dot(c.ax[0], e)), 1); return k;
  }
  /** one square a picture is drawn anew, the one that needs it most. Returns what the shaders need */
  draw(E, U, cam, street) {
    if (!(U.uPeople > 0) || dot(cam.n, U.uSun) > .05 || cam.height > 60000 || !E.lay || !this.P.glow.ready() || !this.P.shine.ready()) { for (const s of this.S) s.r = 0; return { uGlowOn: 0 }; } const gl = this.gl, S = this.S; if (!this.to) this.make();
    const want = clamp(cam.height * .8, 150, 4000); if (!(want < this.base * 1.5 && want > this.base / 1.5)) this.base = want; const { e, n } = !this.ax || dot(this.ax.u, cam.n) < .9999999 ? this.ax = { ...enu(cam.lat, cam.lon), u: cam.n } : this.ax; if (S.some(s => s.r && s.ax !== this.ax)) for (const s of S) s.r = 0;
    const fwd = sub(cam.fwd, scale(cam.n, dot(cam.fwd, cam.n))), fl = Math.hypot(...fwd), driving = !!E.car; let best = -1, most = 0; S.forEach((s, i) => { const r = Math.min(this.base * STEP ** i, 60000), off = s.r === r ? Math.max(Math.abs(dot(sub(cam.pos, s.mid), e)), Math.abs(dot(sub(cam.pos, s.mid), n))) / r : 99, age = E.frame - (s.at || 0), need = s.r !== r ? 1e4 - i : off > .62 ? 500 : (i ? 0 : driving ? 400 : 0) + (off > .45 ? 100 : 0) + age / [12, 40, 90][i]; if (need > most && need >= 1) { most = need; best = i; } });
    if (best >= 0) E.lay.tones(); for (let i = 0; i < 3; i++) { const s = S[i], r = Math.min(this.base * STEP ** i, 60000); if (i !== best && s.r === r) continue; this.square(E, U, cam, street, i, r, e, n, fl > .01 ? scale(fwd, .3 / Math.max(fl, 1)) : [0, 0, 0]); }
    const A = []; for (const s of S) { const d = sub(cam.pos, s.mid); A.push(dot(d, e), dot(d, n), s.r, dot(d, this.ax.u)); } return { uGlowOn: 1, uGlowH: clamp(E.kits.at(cam.lat, cam.lon).lamp.height_m || 8, 4, 14), uGlowT: this.to.colors[0], uGlowA: A, uGlowE: e, uGlowN: n, uGlowU: this.ax.u };
  }
  square(E, U, cam, street, i, r, e, n, ahead) {
    const gl = this.gl, s = this.S[i], C = cam.pos, u = this.ax.u, off = scale(ahead, r), z = r * 1.5 + 9000, V = { ...U, uPiece: E.lay.piece, uUp: u, uLog: 0, uWaveH: 0, uSea: 0, uLift: dot(off, u), uVP: [e[0] / r, n[0] / r, -u[0] / z, 0, e[1] / r, n[1] / r, -u[1] / z, 0, e[2] / r, n[2] / r, -u[2] / z, 0, -dot(off, e) / r, -dot(off, n) / r, 0, 1] };
    Object.assign(s, { r, mid: C.map((v, k) => v + off[k]), at: E.frame, ax: this.ax }); bindTarget(gl, this.to); gl.viewport(0, i * SIDE, SIDE, SIDE); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, i * SIDE, SIDE, SIDE); gl.clearColor(0, 0, 0, 0); gl.colorMask(true, true, true, true); gl.depthMask(true); deep(gl, false); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.P.glow.use(V); E.planet.draw(C, (N, d, v, part) => { if (part) return false; const b = sub(N.c, s.mid); return Math.abs(dot(b, e)) < r + N.r && Math.abs(dot(b, n)) < r + N.r; });
    if (i < 2) { const k = this.sources(street, s.mid, e, n); if (k) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, k * 4); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.P.shine.use({ uHalf: r }); gl.bindVertexArray(this.va); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k); gl.bindVertexArray(null); gl.disable(gl.BLEND); } }
    gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST);
  }
}
