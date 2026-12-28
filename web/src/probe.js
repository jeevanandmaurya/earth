// The light of the sky and of the ground where one stands, by direction (PROBE_FS of shaders/air.js), made on the graphics card and read back without waiting for it.
// It changes slowly, so it is made anew only when the sun, the place, the clouds or the ground have changed.
import { target, texture, bindTarget } from './gl.js'; import { normal, clamp } from './math.js';
export const SNOW = [.80, .84, .90], LAND = [.12, .13, .08]; // colour of snow, and of land before its own is known
const lin = v => (v / 255) ** 2.2;
export class Probe {
  constructor(gl, P) { this.gl = gl; this.P = P; this.sky = target(gl, [texture(gl, { w: 48, h: 32, fmt: 'rgba16f' })]); this.out = target(gl, [texture(gl, { w: 8, h: 1, fmt: 'rgba16f', filter: 'nearest' })]); this.buf = gl.createBuffer(); this.got = new Float32Array(32); this.now = null; this.to = null; this.key = ''; }
  /** mean colour of the land around the camera, from the piece of ground it is over */
  ground(planet, cam, snow) {
    const q = planet.leaf?.(normal(cam.lat, cam.lon)); let n = q?.[0]; while (n && !n.gc) n = n.up; if (this.n !== n && n) { this.n = n; const g = n.gc, c = [0, 0, 0]; for (let i = 0; i < g.length; i += 3 * 7) for (let k = 0; k < 3; k++) c[k] += lin(g[i + k]); this.land = c.map(v => clamp(v / Math.ceil(g.length / 21), .02, .7)); }
    return (this.land || LAND).map((v, k) => v + (SNOW[k] - v) * snow * .85);
  }
  /** how far the camera opens: by a little more than half of what the light has fallen below that of a high sun, so that dusk is still dusk */
  expo(k = .84, least = .78, most = 5.5) { if (!this.now) return 0; const w = this.now, E = w[28] * .3 + w[29] * .59 + w[30] * .11; return clamp(k * (.75 / Math.max(E, 1e-5)) ** .55, least, most); }
  /** a camera, like the eye, takes the light it is in for white, but only about half way: evenings stay warm. From space there is no such light */
  white(hk) { const w = [28, 29, 30].map(i => Math.max(this.now[i], 1e-5)), m = w[0] * .3 + w[1] * .59 + w[2] * .11, k = .55 * clamp(1.5 - hk / 40, 0, 1), v = w.map(q => clamp((m / q) ** k, .6, 1.7)), l = v[0] * .3 + v[1] * .59 + v[2] * .11; return v.map(q => q / l); }
  /** gives the numbers the shaders ask for (uSH, uSky0). U: what the sky itself is drawn with */
  uniforms(e, U, cam, snow, hk) {
    const gl = this.gl; if (this.sync) { const s = gl.clientWaitSync(this.sync, 0, 0); if (s !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(this.sync); this.sync = null; if (s !== gl.WAIT_FAILED) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.got); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); if (this.got.every(Number.isFinite) && this.got[0] > 0) { this.to = Float32Array.from(this.got); this.now ||= Float32Array.from(this.to); } } } }
    if (hk < 60 && !this.sync) {
      const g = this.ground(e.planet, cam, snow), rim = .42 * clamp(U.uLampsHere * 1.5, 0, 1) * clamp(1.5 - cam.height / 60, 0, 1) /* among houses, not above them */, mu = U.uSun.reduce((a, v, i) => a + v * cam.n[i], 0), key = [Math.round(mu * 400), Math.round(cam.lat * 40), Math.round(cam.lon * 40), ...g.map(v => Math.round(v * 60)), U.uCloudOn, rim.toFixed(1), e.weatherDay, U.uFog[0].toFixed(2), this.to ? 1 : 0].join();
      if (key !== this.key) { this.key = key; const CK = cam.n.map(v => v * 6371.002); e.full(this.P.sky, this.sky, { ...U, uCK: CK, uSkyN: 13 }); e.full(this.P.probe, this.out, { ...U, uSkyG: this.sky.colors[0], uGround: g, uOpen: .75, uRim: rim, uHere: cam.n }); // uOpen: a quarter of the ground lies in some shadow (estimated)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); if (!this.sized) { gl.bufferData(gl.PIXEL_PACK_BUFFER, 128, gl.STREAM_READ); this.sized = true; } gl.readPixels(0, 0, 8, 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
    }
    if (!this.now) return { uSH: new Float32Array(18), uSky0: [1, 1, 1, 0], uWhite: [1, 1, 1] }; let d = 0; for (let i = 0; i < 32; i++) { const q = this.to[i] - this.now[i]; d = Math.max(d, Math.abs(q) / (Math.abs(this.to[i & 3]) + 1e-5)); this.now[i] = d > .5 || e.frame < 5 ? this.to[i] : this.now[i] + q * .15; } if (d > .02 || this.sync) e.wake(); // glides to the new light
    const sh = new Float32Array(18); for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) sh[k * 3 + c] = this.now[k * 4 + c]; return { uSH: sh, uSky0: [this.now[24], this.now[25], this.now[26], 1], uWhite: this.white(hk) };
  }
}
