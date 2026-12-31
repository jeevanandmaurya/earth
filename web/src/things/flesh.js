// One skin over many parts. A body is given as rods and rings, as people.js and animals.js build it from flat faces for the distance; near the eye each of them is a volume, volumes that
// touch grow into each other as muscles do, and a net of small faces is laid over the whole (surface nets: one point in every cell that the skin passes through, pulled onto the skin).
// Flesh stands in for a Mesh: rod() and ring() are taken as volumes, everything else (boxes, single faces) goes to the mesh behind it as it is.
const lerp = (a, b, t) => a + (b - a) * t;
export class Flesh {
  /** m: the mesh; sets: a head or a hand gets a net of its own with smaller cells, see into(); soft: metres over which parts grow together; fine: cells along the longest side; cut: nothing lies below this height */
  constructor(m, { soft = .03, fine = 80, cut = 0 } = {}) { this.m = m; this.soft = soft; this.fine = fine; this.cut = cut; this.parts = []; this.sets = [[this.parts, fine]]; this.T = m.T; this.paint = null; }
  /** what follows belongs to a net of its own, so many cells long; none: back to the body */
  into(fine) { if (!fine) { this.parts = this.sets[0][0]; return this; } this.parts = []; this.sets.push([this.parts, fine]); return this; }
  tri(...a) { this.m.tri(...a); return this; } quad(...a) { this.m.quad(...a); return this; } box(...a) { this.m.box(...a); return this; }
  /** thin rods stay what they are: a net of cells would lose them */
  rod(a, b, r0, r1, n, col, mat = 0, cap = true) { if (Math.max(r0, r1) < (this.least || 0)) { this.m.rod(a, b, r0, r1, n, col, mat, cap); return this; } const R = Math.max(r0, r1); this.parts.push({ a, b, r0, r1, col, mat, lo: a.map((v, k) => Math.min(v, b[k]) - R), hi: a.map((v, k) => Math.max(v, b[k]) + R) }); return this; }
  /** between two ellipses across an axis (0 or 2): u0, u1 along it; c, r: centre and half sizes in the two other directions */
  ring(axis, u0, c0, r0, u1, c1, r1, col, mat = 0) { if (u1 < u0) return this.ring(axis, u1, c1, r1, u0, c0, r0, col, mat); const [i, j] = axis === 2 ? [0, 1] : [1, 2], lo = [], hi = []; lo[axis] = u0; hi[axis] = u1; [i, j].forEach((k, q) => { lo[k] = Math.min(c0[q] - r0[q], c1[q] - r1[q]); hi[k] = Math.max(c0[q] + r0[q], c1[q] + r1[q]); }); this.parts.push({ axis, i, j, u0, u1, c0, c1, e0: r0, e1: r1, col, mat, lo, hi }); return this; }
  dist(q, x, y, z) {
    if (q.axis === undefined) { const { a, b } = q, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], l = ux * ux + uy * uy + uz * uz, t = l ? Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) / l)) : 0, dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (q.r0 + (q.r1 - q.r0) * t); }
    const p = [x, y, z], u = p[q.axis], h = Math.max(1e-4, q.u1 - q.u0), t = Math.max(0, Math.min(1, (u - q.u0) / h)), A = Math.max(.004, lerp(q.e0[0], q.e1[0], t)), B = Math.max(.004, lerp(q.e0[1], q.e1[1], t)), X = (p[q.i] - lerp(q.c0[0], q.c1[0], t)) / A, Y = (p[q.j] - lerp(q.c0[1], q.c1[1], t)) / B, s = Math.sqrt(X * X + Y * Y), g = s > 1e-6 ? s / Math.sqrt((X / A) ** 2 + (Y / B) ** 2) : Math.min(A, B), dr = (s - 1) * g, du = Math.max(q.u0 - u, u - q.u1);
    return Math.min(0, Math.max(dr, du)) + Math.sqrt(Math.max(0, dr) ** 2 + Math.max(0, du) ** 2);
  }
  /** lays the nets; the mesh has all faces after this */
  close() { for (const [L, fine] of this.sets) this.lay(L, fine); return this.m; }
  lay(L, fine) {
    const k = this.soft; if (!L.length) return this.m; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of L) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q.lo[i]); hi[i] = Math.max(hi[i], q.hi[i]); } lo[2] = Math.max(lo[2], this.cut);
    const c = Math.max(...hi.map((v, i) => v - lo[i])) / fine, pad = 2 * c, o = lo.map(v => v - pad), n = hi.map((v, i) => Math.ceil((v - lo[i] + 2 * pad) / c) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz).fill(9), W = new Int16Array(V.length).fill(-1), near = new Float32Array(V.length).fill(9), mg = 2.2 * c + k;
    L.forEach((q, id) => { const a = q.lo.map((v, i) => Math.max(0, Math.floor((v - mg - o[i]) / c))), b = q.hi.map((v, i) => Math.min(n[i] - 1, Math.ceil((v + mg - o[i]) / c))); for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0], i = (z * ny + y) * nx + x; x <= b[0]; x++, i++) { const d = this.dist(q, o[0] + x * c, o[1] + y * c, o[2] + z * c), v = V[i], h = Math.max(k - Math.abs(d - v), 0) / k; V[i] = Math.min(d, v) - h * h * k * .25; if (d < near[i]) { near[i] = d; W[i] = id; } } });
    { const f = this.cut; for (let z = 0; z < nz && o[2] + z * c < f + c; z++) for (let i = z * ny * nx; i < (z + 1) * ny * nx; i++) V[i] = Math.max(V[i], f - (o[2] + z * c)); } // the ground cuts it off
    const at = new Int32Array(V.length).fill(-1), P = [], C = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0, i = (z * ny + y) * nx; x < nx - 1; x++, i++) { let m = 0; for (let q = 0; q < 8; q++) if (V[i + C[q]] < 0) m |= 1 << q; if (!m || m === 255) continue; let X = 0, Y = 0, Z = 0, s = 0; for (const [a, b] of E) { const u = V[i + C[a]], w = V[i + C[b]]; if (u < 0 === w < 0) continue; const t = u / (u - w); X += lerp(a & 1, b & 1, t); Y += lerp(a >> 1 & 1, b >> 1 & 1, t); Z += lerp(a >> 2, b >> 2, t); s++; } at[i] = P.length; P.push([o[0] + (x + X / s) * c, o[1] + (y + Y / s) * c, o[2] + (z + Z / s) * c]); }
    const face = (a, b, d, e, i, flip) => { const p = [a, b, d, e].map(j => P[at[j]]); if (p.some(v => !v)) return; const q = L[W[i]] || L[0]; let col = q.col, mat = q.mat; if (this.paint) { const g = [0, 1, 2].map(j => (p[0][j] + p[2][j]) / 2), r = this.paint(g, col, mat); if (r) [col, mat] = r; } flip ? this.m.quad(p[3], p[2], p[1], p[0], col, mat) : this.m.quad(...p, col, mat); }, J = nx, K = nx * ny;
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1, i = (z * ny + y) * nx + 1; x < nx - 1; x++, i++) { const s = V[i] < 0; if (V[i + 1] < 0 !== s) face(i - J - K, i - K, i, i - J, s ? i : i + 1, !s); if (V[i + J] < 0 !== s) face(i - 1 - K, i - K, i, i - 1, s ? i : i + J, s); if (V[i + K] < 0 !== s) face(i - 1 - J, i - J, i, i - 1, s ? i : i + K, !s); }
    return this.m;
  }
}
const h3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
/** smooth noise 0..1 */
export function noise3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), g = (a, b, c) => h3(i + a, j + b, k + c); return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v), lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v), w); }
/** distance to the two nearest of scattered points, and which it was: a giraffe's net */
export function cells3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9; for (let c = -1; c < 2; c++) for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const d = Math.hypot(i + p + h3(i + p, j + q, k + c) - x, j + q + h3(i + p + 7, j + q, k + c) - y, k + c + h3(i + p, j + q + 7, k + c) - z); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; }
