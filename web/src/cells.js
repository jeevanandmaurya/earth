// Sorts the building mesh of a piece so that only what can be seen is drawn: cells of 75 m, each with its bounds, and inside a cell
// runs by size, so that a draw takes everything, or leaves out what is smaller than a pixel there. Pure functions, and their own small worker.
export const CELL = 75, RUNS = 6; // crowns | thinner than .3 m | than 1 m | the rest | flat ground | simple crowns
const STEP = 8 + RUNS + 1; // per cell: middle x y z, half sizes east north up, 2 spare, first index of each run and the end
/** the runs a draw needs: size m of the smallest thing worth drawing; caster: without flat ground, 'cast' the solid parts or 'crown' the leaves */
const RUN = [[[0, 5]], [[2, 6]], [[3, 6]]], SOLID = [[[1, 4]], [[2, 4]], [[3, 4]]], LEAF = [[[0, 1]], [[5, 6]], [[5, 6]]];
export const runs = (size, caster) => (caster === 'cast' ? SOLID : caster ? LEAF : RUN)[size < .3 ? 0 : size < 1 ? 1 : 2];
/** v: vertices of 32 bytes as house.js writes them, ix: triangles, up: the piece's vertical. Returns { v, i, cells, step } */
export function arrange(v, ix, up) {
  const F = new Float32Array(v), B = new Uint8Array(v), nv = v.byteLength / 32, T = ix.length / 3, h = Math.hypot(up[0], up[1]), E = h > 1e-6 ? [-up[1] / h, up[0] / h, 0] : [1, 0, 0], N = [up[1] * E[2] - up[2] * E[1], up[2] * E[0] - up[0] * E[2], up[0] * E[1] - up[1] * E[0]];
  const P = new Float32Array(nv * 3); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < nv; i++) { const a = F[i * 8], b = F[i * 8 + 1], c = F[i * 8 + 2], x = P[i * 3] = a * E[0] + b * E[1] + c * E[2], y = P[i * 3 + 1] = a * N[0] + b * N[1] + c * N[2]; P[i * 3 + 2] = a * up[0] + b * up[1] + c * up[2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const nx = Math.min(32, Math.max(1, Math.ceil((x1 - x0) / CELL))), ny = Math.min(32, Math.max(1, Math.ceil((y1 - y0) / CELL))), cx = (x1 - x0) / nx || 1, cy = (y1 - y0) / ny || 1, cell = i => Math.min(ny - 1, (P[i * 3 + 1] - y0) / cy | 0) * nx + Math.min(nx - 1, (P[i * 3] - x0) / cx | 0), key = new Uint16Array(T), count = new Uint32Array(nx * ny * RUNS + 1);
  // a crown is lumps of 12 corners and 20 faces: far away each lump becomes an eight-sided one of the same volume
  const mat = i => B[i * 32 + 19] > 127 ? B[i * 32 + 28] : -1, lumps = [];
  for (let t = 0; t < T; t++) { const a = ix[t * 3], b = ix[t * 3 + 1], c = ix[t * 3 + 2], m = mat(a); if (m === 8) { const k = cell(a) * RUNS; for (let j = 0; j < 20; j++) key[t + j] = k; count[k] += 20; lumps.push(a, k + 5); t += 19; continue; }
    let r = 4; if (m !== 7 && m !== 10) { const u0 = P[b * 3] - P[a * 3], u1 = P[b * 3 + 1] - P[a * 3 + 1], u2 = P[b * 3 + 2] - P[a * 3 + 2], w0 = P[c * 3] - P[a * 3], w1 = P[c * 3 + 1] - P[a * 3 + 1], w2 = P[c * 3 + 2] - P[a * 3 + 2], ar = Math.hypot(u1 * w2 - u2 * w1, u2 * w0 - u0 * w2, u0 * w1 - u1 * w0), l = Math.sqrt(Math.max(u0 * u0 + u1 * u1 + u2 * u2, w0 * w0 + w1 * w1 + w2 * w2, (u0 - w0) ** 2 + (u1 - w1) ** 2 + (u2 - w2) ** 2)), w = ar / (l || 1); r = w < .3 ? 1 : w < 1 ? 2 : 3; } key[t] = cell(a) * RUNS + r; count[key[t]]++; }
  const L = lumps.length / 2, V = new ArrayBuffer(v.byteLength + L * 192), G = new Float32Array(V), A = new Uint8Array(V), S = new Int8Array(V), eight = new Uint32Array(L * 24), O = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]], FACE = [0, 1, 2, 1, 3, 2, 3, 4, 2, 4, 0, 2, 1, 0, 5, 3, 1, 5, 4, 3, 5, 0, 4, 5]; A.set(B);
  for (let q = 0; q < L; q++) { const a = lumps[q * 2], m = [0, 0, 0], uv = [0, 0]; let rh = 0, rv = 0; for (let j = 0; j < 12; j++) { for (let k = 0; k < 3; k++) m[k] += P[(a + j) * 3 + k] / 12; uv[0] += F[(a + j) * 8 + 5] / 12; uv[1] += F[(a + j) * 8 + 6] / 12; } for (let j = 0; j < 12; j++) { const o = (a + j) * 3; rh += (P[o] - m[0]) ** 2 + (P[o + 1] - m[1]) ** 2; rv += (P[o + 2] - m[2]) ** 2; } rh = Math.sqrt(rh / 8) * 1.24; rv = Math.sqrt(rv / 4) * 1.24;
    const n = nv + q * 6; O.forEach(([x, y, z], j) => { const p = [m[0] + x * rh, m[1] + y * rh, m[2] + z * rv], f = (n + j) * 8, b = f * 4; for (let k = 0; k < 3; k++) { G[f + k] = E[k] * p[0] + N[k] * p[1] + up[k] * p[2]; S[b + 12 + k] = (E[k] * x + N[k] * y + up[k] * (z * .8 + .2)) * 126; } for (let k = 0; k < 4; k++) { A[b + 16 + k] = B[a * 32 + 16 + k]; A[b + 28 + k] = B[a * 32 + 28 + k]; } G[f + 5] = uv[0] + (x + y * .5) * rh; G[f + 6] = uv[1] + z * rv + y * rh * .5; }); for (let j = 0; j < 24; j++) eight[q * 24 + j] = n + FACE[j]; count[lumps[q * 2 + 1]] += 8; }
  let s = 0; for (let k = 0; k < count.length; k++) { const c = count[k]; count[k] = s; s += c; } const at = count.slice(), I = new Uint32Array(s * 3), cells = [];
  for (let t = 0; t < T; t++) { const o = at[key[t]]++ * 3; I[o] = ix[t * 3]; I[o + 1] = ix[t * 3 + 1]; I[o + 2] = ix[t * 3 + 2]; } for (let q = 0; q < L; q++) { const k = lumps[q * 2 + 1]; I.set(eight.subarray(q * 24, q * 24 + 24), at[k] * 3); at[k] += 8; }
  for (let j = 0; j < ny; j++) for (let i0 = 0; i0 < nx; i0++) { const c = j * nx + (j & 1 ? nx - 1 - i0 : i0), a = count[c * RUNS], b = count[(c + 1) * RUNS]; if (a === b) continue; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a * 3; i < count[c * RUNS + 5] * 3; i++) for (let k = 0; k < 3; k++) { const p = P[I[i] * 3 + k]; if (p < lo[k]) lo[k] = p; if (p > hi[k]) hi[k] = p; } const m = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2); for (let k = 0; k < 3; k++) cells.push(E[k] * m[0] + N[k] * m[1] + up[k] * m[2]); for (let k = 0; k < 3; k++) cells.push((hi[k] - lo[k]) / 2 + .5); cells.push(0, 0); for (let r = 0; r <= RUNS; r++) cells.push(count[c * RUNS + r] * 3); }
  return { v: V, i: I, cells: new Float64Array(cells), step: STEP, E, N };
}
const SAMP = new Set([0x8B5E, 0x8B5F, 0x8DC1, 0x8B62]);
/** set only these uniforms of the program in use; its textures keep the units that program.use gave them */
export function more(gl, p, v) {
  const U = p.done(); if (!p.unit) { p.unit = {}; let u = 0; for (const k in U) if (SAMP.has(U[k].t)) p.unit[k] = u++; }
  for (const k in v) { const q = U[k], x = v[k]; if (!q || x === undefined || x === null) continue; const { l, t } = q; if (t === 0x1406) x.length ? gl.uniform1fv(l, x) : gl.uniform1f(l, x); else if (t === 0x8B50) gl.uniform2fv(l, x); else if (t === 0x8B51) gl.uniform3fv(l, x); else if (t === 0x8B52) gl.uniform4fv(l, x); else if (t === 0x1404) gl.uniform1i(l, x); else if (t === 0x8B5C) gl.uniformMatrix4fv(l, false, x); else { gl.activeTexture(gl.TEXTURE0 + p.unit[k]); gl.bindTexture(x.target, x.tex); } }
}
/** the parts of index buffers to draw, joined where they touch */
export class Ranges {
  constructor(gl) { this.gl = gl; this.x = gl.getExtension('WEBGL_multi_draw'); this.c = new Int32Array(4096); this.o = new Int32Array(4096); this.n = 0; this.end = -1; }
  add(a, b) { if (b <= a) return; if (a === this.end) this.c[this.n - 1] += b - a; else { if (this.n === this.c.length) { for (const k of ['c', 'o']) { const q = new Int32Array(this.n * 2); q.set(this[k]); this[k] = q; } } this.c[this.n] = b - a; this.o[this.n++] = a * 4; } this.end = b; }
  /** draw them from the bound arrays; returns triangles */
  draw() { const { gl, c, o, n } = this; let t = 0; for (let i = 0; i < n; i++) t += c[i]; if (n > 1 && this.x) this.x.multiDrawElementsWEBGL(gl.TRIANGLES, c, 0, gl.UNSIGNED_INT, o, 0, n); else for (let i = 0; i < n; i++) gl.drawElements(gl.TRIANGLES, c[i], gl.UNSIGNED_INT, o[i]); this.n = 0; this.end = -1; return t / 3; }
}
/** choose what a view sees of an arranged mesh standing at b relative to the camera. planes: [x, y, z, w], inside is positive; size(d): smallest thing worth drawing at distance d */
export function visible(m, b, planes, size, caster, R) {
  const { cells: K, step, E, N, up } = m, Q = planes.map(p => { const f = v => Math.abs(p[0] * v[0] + p[1] * v[1] + p[2] * v[2]); return [p[0], p[1], p[2], p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + (p[3] || 0), f(E), f(N), f(up)]; });
  cells: for (let k = 0; k < K.length; k += step) { const x = K[k], y = K[k + 1], z = K[k + 2], a = K[k + 3], c = K[k + 4], h = K[k + 5]; for (const q of Q) if (q[0] * x + q[1] * y + q[2] * z + q[3] < -(a * q[4] + c * q[5] + h * q[6])) continue cells; const d = Math.max(0, Math.hypot(x + b[0], y + b[1], z + b[2]) - Math.hypot(a, c, h)); for (const [i, j] of runs(size(d), caster)) R.add(K[k + 8 + i], K[k + 8 + j]); }
}
if (typeof WorkerGlobalScope !== 'undefined' && typeof document === 'undefined' && self.name === 'cells') onmessage = e => { const { id, v, i, up } = e.data, r = arrange(v, i, up); postMessage({ id, r }, [r.v, r.i.buffer, r.cells.buffer]); };
