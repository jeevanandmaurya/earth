// The light of the sky and of the ground where one stands, by direction (PROBE_FS of shaders/air.js), made on the graphics card and fetched without ever waiting for it.
// It changes slowly, so it is made anew only when the sun, the place, the clouds or the ground have changed.
import { target, texture, bindTarget, program } from './gl.js'; import { normal, clamp } from './math.js';
export const SNOW = [.80, .84, .90], LAND = [.12, .13, .08]; // colour of snow, and of land before its own is known
const lin = v => (v / 255) ** 2.2;
// Eight numbers of red, green and blue, each as sign and BITS - 1 bits of its logarithm from 2^-20 to 2^12: true to half a percent
const BITS = 13, ALL = 24 * BITS, TOP = 2 ** (BITS - 1) - 1;
const BIT_VS = `flat out int vQ;void main(){vQ=gl_VertexID/3;int k=gl_VertexID%3;gl_Position=vec4(k==1?3.:-1.,k==2?3.:-1.,0.,1.);}`;
const BIT_FS = `flat in int vQ;out vec4 o;uniform sampler2D uNum;void main(){int i=vQ/${BITS},b=vQ%${BITS};float v=texelFetch(uNum,ivec2(i/3,0),0)[i%3];int m=int(clamp((log2(max(abs(v),1e-6))+20.)/32.,0.,1.)*${TOP}.+.5);if(b==${BITS - 1}?v>=0.:((m>>b)&1)==0)discard;o=vec4(1.);}`;
/** the numbers (4 for each of the 8, the last one always 1) out of the bits */
export function unbits(A) { const N = new Float32Array(32).fill(1); for (let i = 0; i < 24; i++) { let m = 0; for (let b = 0; b < BITS - 1; b++) m |= A[i * BITS + b] << b; N[(i / 3 | 0) * 4 + i % 3] = m ? 2 ** (m / TOP * 32 - 20) * (A[i * BITS + BITS - 1] ? -1 : 1) : 0; } return N; }
/** can this be light? The mean of a sky is above nought, no direction shines more than the whole allows (3 and 5 are the squares of the largest values of the sums), and nothing on the ground is brighter than the sun. One wrong bit in a high place made the whole picture pink or green */
export function light(N) { for (let c = 0; c < 3; c++) { const m = N[c]; if (!(m > 0 && m < 4) || !(N[24 + c] >= 0 && N[24 + c] < 1.5) || !(N[28 + c] >= 0 && N[28 + c] < 2.5) || m > 12 * N[(c + 1) % 3] + 1e-3) return false; for (let k = 1; k < 6; k++) if (!(Math.abs(N[k * 4 + c]) <= m * (k < 3 ? 1.8 : 2.4) + 1e-4)) return false; } return true; }
export class Probe {
  constructor(gl, P) { this.gl = gl; this.P = P; this.sky = target(gl, [texture(gl, { w: 48, h: 32, fmt: 'rgba16f' })]); this.out = target(gl, [texture(gl, { w: 8, h: 1, fmt: 'rgba16f', filter: 'nearest' })]); this.dot = target(gl, [texture(gl, { w: 1, h: 1 })]); this.none = gl.createVertexArray(); this.bits = program(gl, BIT_VS, BIT_FS); this.Q = []; this.said = new Uint8Array(ALL); this.asked = -1; this.heard = 0; /* bits asked for (-1: nothing to ask) and answered */ this.now = null; this.to = null; this.next = 0; this.key = ''; }
  /** mean colour of the land around the camera, from the piece of ground it is over */
  ground(planet, cam, snow) {
    const q = planet.leaf?.(normal(cam.lat, cam.lon)); let n = q?.[0]; while (n && !n.gc) n = n.up; if (this.n !== n && n) { this.n = n; const g = n.gc, c = [0, 0, 0]; for (let i = 0; i < g.length; i += 3 * 7) for (let k = 0; k < 3; k++) c[k] += lin(g[i + k]); this.land = c.map(v => clamp(v / Math.ceil(g.length / 21), .02, .7)); }
    return (this.land || LAND).map((v, k) => v + (SNOW[k] - v) * snow * .85);
  }
  /** how far the camera opens: by a little more than half of what the light has fallen below that of a high sun, so that dusk is still dusk */
  expo(k = .84, least = .78, most = 5.5) { if (!this.now) return 0; const w = this.now, E = w[28] * .3 + w[29] * .59 + w[30] * .11; return clamp(k * (.75 / Math.max(E, 1e-5)) ** .55, least, most); }
  /** a camera, like the eye, takes the light it is in for white, but only about half way: evenings stay warm. From space there is no such light */
  white(hk, lamps = null) { const w = [28, 29, 30].map((i, k) => Math.max(this.now[i], 1e-5) + (lamps ? lamps[k] : 0)), m = w[0] * .3 + w[1] * .59 + w[2] * .11, k = .55 * clamp(1.5 - hk / 40, 0, 1), v = w.map(q => clamp((m / q) ** k, .6, 1.7)), l = v[0] * .3 + v[1] * .59 + v[2] * .11; return v.map(q => q / l); }
  /** Fetches the numbers from the graphics card. To read a buffer or a pixel stops the page until the browser has worked off all that was ordered before: measured up to 5.6 s. Only the answer
   *  "was anything drawn" comes by itself. So each number is asked for bit by bit: a dot is drawn if the bit is set. Some questions in a picture, the answers some pictures later */
  read(now) {
    const gl = this.gl, B = this.bits; if (this.asked < 0 || !B.ready()) return;
    if (this.asked < ALL) { bindTarget(gl, this.dot); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); B.use({ uNum: this.out.colors[0] }); gl.bindVertexArray(this.none); for (const end = Math.min(ALL, this.asked + 48); this.asked < end; this.asked++) { gl.beginQuery(gl.ANY_SAMPLES_PASSED, this.Q[this.asked] = gl.createQuery()); gl.drawArrays(gl.TRIANGLES, this.asked * 3, 3); gl.endQuery(gl.ANY_SAMPLES_PASSED); } gl.bindVertexArray(null); return; }
    for (let n = 0; this.heard < ALL && n < 96; n++) { const q = this.Q[this.heard]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return; this.said[this.heard++] = gl.getQueryParameter(q, gl.QUERY_RESULT) ? 1 : 0; gl.deleteQuery(q); } /* a question asked a second time can get the answer of the first: each is asked with a new object */
    if (this.heard < ALL) return; if (!this.first || this.said.some((v, i) => v !== this.first[i])) { this.first = this.said.slice(); this.asked = this.heard = 0; return; } /* now and then a card gives a wrong answer, and one wrong bit made the whole picture pink until the light changed: only what was heard twice is believed */ this.first = null; this.asked = -1; this.next = now + 250; const got = unbits(this.said); if (!light(got)) { this.wrong = (this.wrong || 0) + 1; this.asked = this.heard = 0; } else { this.to = got; this.now ||= Float32Array.from(got); }
  }
  /** gives the numbers the shaders ask for (uSH, uSky0). U: what the sky itself is drawn with */
  uniforms(e, U, cam, snow, hk) {
    const gl = this.gl;
    if (hk < 60 && this.asked < 0 && performance.now() > this.next) {
      const g = this.ground(e.planet, cam, snow), rim = .42 * clamp(U.uLampsHere * 1.5, 0, 1) * clamp(1.5 - cam.height / 60, 0, 1) /* among houses, not above them */, mu = U.uSun.reduce((a, v, i) => a + v * cam.n[i], 0), key = [Math.round(mu * 400), Math.round(cam.lat * 40), Math.round(cam.lon * 40), ...g.map(v => Math.round(v * 60)), U.uCloudOn, rim.toFixed(1), e.weatherDay, U.uFog[0].toFixed(2), this.to ? 1 : 0].join();
      if (key !== this.key) { this.key = key; const CK = cam.n.map(v => v * 6371.002); e.full(this.P.sky, this.sky, { ...U, uCK: CK, uSkyN: 13 }); e.full(this.P.probe, this.out, { ...U, uSkyG: this.sky.colors[0], uGround: g, uOpen: .75, uRim: rim, uHere: cam.n }); // uOpen: a quarter of the ground lies in some shadow (estimated)
        this.asked = this.heard = 0; }
    }
    if (!this.now) return { uSH: new Float32Array(18), uSky0: [1, 1, 1, 0], uWhite: [1, 1, 1] }; let d = 0; for (let i = 0; i < 32; i++) { const q = this.to[i] - this.now[i]; d = Math.max(d, Math.abs(q) / (Math.abs(this.to[i & 3]) + 1e-5)); this.now[i] = d > .5 || e.frame < 5 ? this.to[i] : this.now[i] + q * .15; } if (d > .02 || this.asked >= 0) e.wake(); // glides to the new light
    const sh = new Float32Array(18); for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) sh[k * 3 + c] = this.now[k * 4 + c]; return { uSH: sh, uSky0: [this.now[24], this.now[25], this.now[26], 1], uWhite: this.white(hk, U.uPeople > 0 && U.uSun.reduce((a, v, i) => a + v * cam.n[i], 0) < .02 ? e.planet.lampLight(cam.n) : null) };
  }
}
