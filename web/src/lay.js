// Draws the ground with no more triangles than the screen can show. A piece has 65x65 points whatever it shows; where leaving out every second, fourth ... point moves nothing by a visible amount, it is left out.
import { sub, clamp } from './math.js'; import { buffer } from './gl.js'; import { anchor } from './farm.js';
const N = 64, STEP = [1, 2, 4, 8, 16, 32];
/** how far (m) the ground may move when only every 2nd, 4th ... point is kept: [0, e2, e4, ...]. pos: 65x65 (x, y, z, height above the water). Near a waterline a small change of height moves the shore a long way, so there it counts more */
export function errors(pos, wet) {
  const o = [0]; let sum = 0; for (let k = 1; k < STEP.length; k++) { const s = STEP[k], h = s / 2; let m = 0; for (let j = 0; j <= N; j += h) for (let i = (j / h) & 1 ? 0 : h; i <= N; i += (j / h) & 1 ? h : s) { const a = i % s, b = j % s, p = (j * 65 + i) * 4; let d = a && b ? (((i - a) / s + (j - b) / s) & 1 ? h * 65 - h : h * 65 + h) : a ? h : h * 65; d *= 4; let x = pos[p] - .5 * (pos[p - d] + pos[p + d]), y = pos[p + 1] - .5 * (pos[p + 1 - d] + pos[p + 1 + d]), z = pos[p + 2] - .5 * (pos[p + 2 - d] + pos[p + 2 + d]), e = x * x + y * y + z * z; if (wet) { const w = pos[p + 3], c = pos[p + 3] - .5 * (pos[p + 3 - d] + pos[p + 3 + d]), f = Math.abs(w) < 4 ? 12 : Math.abs(w) < 40 ? 3 : 1; e = Math.max(e, c * c * f * f); } if (e > m) m = e; } sum += Math.sqrt(m); o.push(sum); } return o;
}
/** the grid once, and one list of triangles for every step, each with its skirt */
export function grid() {
  const v = [], id = (i, j) => j * 65 + i, L = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) v.push(i, j, 0); const E0 = [i => [N - i, 0], i => [i, N], i => [0, i], i => [N, N - i]]; for (const f of E0) for (let i = 0; i <= N; i++) { const [a, b] = f(i); v.push(a, b, 1); }
  for (const s of STEP) { const x = []; for (let j = 0; j < N; j += s) for (let i = 0; i < N; i += s) { const a = id(i, j), b = id(i + s, j), c = id(i, j + s), d = id(i + s, j + s); (i / s + j / s) & 1 ? x.push(a, b, c, b, d, c) : x.push(a, b, d, a, d, c); } E0.forEach((f, q) => { for (let i = s; i <= N; i += s) { const [a, b] = f(i - s), [c, d] = f(i), k = 4225 + q * 65 + i; x.push(id(a, b), id(c, d), k - s, id(c, d), k, k - s); } }); L.push(x); } return { v: new Float32Array(v), L };
}
export class Lay {
  constructor(gl, planet, least = 1) {
    this.gl = gl; this.p = planet; this.min = STEP.indexOf(least); const { v, L } = grid(); this.vb = buffer(gl, v); let o = 0; this.at = L.map(x => { const r = [o * 2, x.length]; o += x.length; return r; }); const all = new Uint16Array(o); o = 0; for (const x of L) { all.set(x, o); o += x.length; }
    this.inst = new Float32Array(planet.layers * 18); this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); this.eb = buffer(gl, all, gl.ELEMENT_ARRAY_BUFFER); this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW); for (let i = 1; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); this.G = STEP.map(() => []);
  }
  /** pick(node, distance, visible) chooses pieces, tol(node, distance) says how many metres a point of it may move. Returns triangles drawn */
  draw(C, pick, tol) {
    const gl = this.gl, P = this.p, I = this.inst, now = performance.now(), G = this.G; let k = 0, tris = 0, left = 24; for (const g of G) g.length = 0;
    for (const x of P.list) { const [n, d, v] = x; if (n.seen < P.frame - 1 && n.up?.seen >= P.frame - 2) n.born = now; n.seen = P.frame; if (!pick(n, d, v)) continue; if (n.err?.[6] !== n.gen && left > 0) { left--; n.err = errors(n.pos, n.wet); n.err[6] = n.gen; } let s = this.min; if (n.err?.[6] === n.gen) { const t = tol(n, d); while (s < 5 && n.err[s + 1] <= t) s++; } G[s].push(n); }
    for (const g of G) for (const n of g) { const o = k++ * 18, c = sub(n.c, C); I[o] = c[0]; I[o + 1] = c[1]; I[o + 2] = c[2]; I[o + 3] = n.layer; I[o + 4] = n.size / 128; I[o + 5] = clamp((now - n.born) / 350, 0, 1); I[o + 6] = n.f < 4 ? n.f & 1 : 2; I[o + 7] = n.l >= 4 ? 1 : 0; for (let i = 0; i < 3; i++) { I[o + 8 + i] = n.org[i]; I[o + 11 + i] = n.orb[i]; } const a = n.anc ||= anchor(n.c); for (let i = 0; i < 4; i++) I[o + 14 + i] = a[i]; }
    if (!k) return 0; gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I, 0, k * 18); let at = 0;
    G.forEach((g, s) => { if (!g.length) return; let o = at * 72; [4, 4, 3, 3, 4].forEach((n, i) => { gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, 72, o); o += n * 4; }); gl.drawElementsInstanced(gl.TRIANGLES, this.at[s][1], gl.UNSIGNED_SHORT, this.at[s][0], g.length); at += g.length; tris += this.at[s][1] / 3 * g.length; }); gl.bindVertexArray(null); return tris;
  }
}
