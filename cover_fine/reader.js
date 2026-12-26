// Reader for the fine cover map. No libraries. The format is described in README.md; the encoder is pipeline/cover_fine/codec.c.
export const CLASSES = ['tree', 'shrub', 'grass', 'crop', 'built', 'bare', 'snow_ice', 'water', 'wetland', 'mangrove', 'moss_lichen'], N = 452, ONE = 16384;
const K = 11, NF = 504, MC = NF + 168, EC = MC + 112, TINY = 32, NC = EC + 32, lg = v => 32 - Math.clz32(v);
/** the tiles in one file packs/X_Y.bin: [{ tx, ty, step, data }]; tile tx, ty covers 7.5 degrees from 180 W + 7.5 tx and 90 N - 7.5 ty */
export function tiles(file) { const d = new DataView(file.buffer, file.byteOffset, file.byteLength), out = []; for (let i = 0, p = 4; i < d.getUint32(0, true); i++, p += 12) { const o = d.getUint32(p + 4, true); out.push({ tx: d.getUint8(p), ty: d.getUint8(p + 1), step: d.getUint16(p + 2, true), data: file.subarray(o, o + d.getUint32(p + 8, true)) }); } return out; }
/** tile: one entry of tiles(); start: the 816 bytes of start.bin. Gives Uint16Array(452 * 452 * 11): shares of the 11 classes, cell after cell, row 0 north; each cell sums to ONE.
 *  Row and column 0 and 451 are the rim: they belong to the neighbour tiles. */
export function decode({ step, data }, start) {
  const quick = new Uint16Array(NC), slow = new Uint16Array(NC); for (let i = 0; i < NC; i++) quick[i] = slow[i] = start[i] << 8;
  const Z = new Uint32Array(2); let pos = 1; Z[0] = 0xFFFFFFFF; for (let i = 0; i < 4; i++) Z[1] = Z[1] << 8 | data[pos++];         // Z: range and code of the range decoder; in a typed array because plain variables this large are slow
  const bit = c => { const a = quick[c], b = slow[c]; let p = a + b >> 5, r = 0; p = p < 1 ? 1 : p > 4095 ? 4095 : p; let range = Z[0], code = Z[1]; const m = Math.imul(range >>> 12, p) >>> 0;
    if (code < m) { range = m; quick[c] = a + (65535 - a >> 4); slow[c] = b + (65535 - b >> 7); } else { code = code - m >>> 0; range = range - m >>> 0; quick[c] = a - (a >> 4); slow[c] = b - (b >> 7); r = 1; }
    while (range < 16777216) { range = range << 8 >>> 0; code = (code << 8 | (pos < data.length ? data[pos] : 0)) >>> 0; pos++; } Z[0] = range; Z[1] = code; return r; };
  const num = (z, m) => { if (!bit(z)) return 0; const neg = bit(EC); let i = 1; while (i < 9 && bit(m + (i < 8 ? i - 1 : 7))) i++; if (i === 9) { let k = 0, v = 1; while (bit(EC + 1 + (k < 12 ? k : 12))) k++; while (k--) v = v << 1 | bit(EC + 14); i = v + 8; } return neg ? -i : i; };
  const size = [N]; while (size[size.length - 1] > 1) size.push(size[size.length - 1] + 1 >> 1);
  let L = new Uint16Array(K), H = new Uint16Array(1); for (let k = 0; k < K; k++) { let v = 0; for (let i = 0; i < 15; i++) v = v << 1 | bit(EC + 16); L[k] = v; if (v) H[0] |= 1 << k; }      // H: which classes a node has
  const act = new Int32Array(K), zc = new Int32Array(K), mc = new Int32Array(K), G = new Int32Array(2 * K), R = new Int32Array(3 * K), at = new Int32Array(4), V0 = new Int32Array(K), V1 = new Int32Array(K), V2 = new Int32Array(K), V3 = new Int32Array(K);
  for (let l = size.length - 2; l >= 0; l--) {                                                                    // from one node to 452 x 452
    const m = size[l + 1], n = size[l], O = new Uint16Array(n * n * K), M = new Uint16Array(n * n), E = new Uint8Array((m + 2) * (m + 2)), st = Math.max(8, step >> l), f = l < 4 ? l : 3, up = m * K;
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const p = (y * m + x) * K, X = 2 * x + 1 < n ? 1 : 0, Y = 2 * y + 1 < n ? 1 : 0, q = 2 * y * n + 2 * x; at[0] = q; at[1] = q + X; at[2] = q + Y * n; at[3] = at[2] + X;                  // a child outside the grid ends up below its neighbour
      let na = 0; for (let h = H[y * m + x]; h; h &= h - 1) { const k = 31 - Math.clz32(h & -h), v = L[p + k]; let j = na++; while (j && L[p + act[j - 1]] < v) { act[j] = act[j - 1]; j--; } act[j] = k; }      // classes here, largest first
      if (na === 1) { for (let c = 0; c < 4; c++) { O[at[c] * K + act[0]] = ONE; M[at[c]] = 1 << act[0]; } continue; }
      const W = x ? p - K : p, Ea = x + 1 < m ? p + K : p, U = y ? p - up : p, D = y + 1 < m ? p + up : p; let g = 0;
      for (let i = 0; i < na; i++) { const k = act[i], v = L[p + k]; G[k] = X ? (L[W + k] - L[Ea + k]) * 5 / 64 | 0 : 0; G[K + k] = Y ? (L[U + k] - L[D + k]) * 5 / 64 | 0 : 0; R[k] = R[K + k] = R[2 * K + k] = 0; g += v * (ONE - v) >> 14; }
      const e = (y + 1) * (m + 2) + x, nb = E[e] + E[e - m - 1] + (E[e - m] + 1 >> 1), gb = Math.min(13, lg((g * 64 / st | 0) * 4));
      if (bit((f * 14 + gb) * 9 + (nb > 7 ? 8 : nb > 5 ? 7 : nb > 4 ? 6 : nb))) {
        const a2 = nb > 5 ? 2 : nb > 1 ? 1 : 0; let sum = 0;
        for (let i = 0, rem = ONE; i < na; i++) { const k = act[i], v = L[p + k], b = Math.min(13, lg(((v * (rem - v) / rem | 0) * 64 / st | 0) * 4)); zc[i] = NF + (f * 14 + b) * 3 + a2; mc[i] = MC + b * 8; rem -= v; }
        for (let j = 0; j < 3; j++) { let s = 0, rem = ONE; const r = j * K; for (let i = 0; i < na - 1; i++) { const k = act[i], v = L[p + k], q = num(zc[i], mc[i]), n = Math.abs(q), d = s ? q * st + (-v * s / rem | 0) : q * st; sum += n; rem -= v; if (d) { R[r + k] = d; s += d; } } R[r + act[na - 1]] = -s; }
        E[e + 1] = sum > 3 ? 4 : sum + 1;
      }
      for (let i = 0; i < na; i++) { const k = act[i], v = L[p + k], h = G[k] + R[k], u = G[K + k] + R[K + k], d = R[2 * K + k]; V0[i] = v + h + u + d; V1[i] = v - h + u - d; V2[i] = v + h - u - d; V3[i] = v - h - u + d; }
      for (let c = 3; c >= 0; c--) {
        const o = at[c] * K, V = c === 0 ? V0 : c === 1 ? V1 : c === 2 ? V2 : V3; let t = 0, h = 0;
        for (let i = 0; i < na; i++) if (V[i] < TINY) V[i] = 0; else t += V[i];
        const off = ONE - t; if (off <= 256 && off >= -256 && V[0] >= 256) V[0] += off; else { let left = ONE; for (let i = 1; i < na; i++) left -= V[i] = V[i] * ONE / t | 0; V[0] = left; }
        for (let i = 0; i < na; i++) { const k = act[i], v = V[i]; O[o + k] = v; if (v) h |= 1 << k; }
        M[at[c]] = h;
      }
    }
    L = O; H = M;
  }
  return L;
}
