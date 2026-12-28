// The packed layout of base.bin (docs/DATA.md): whole maps of the Earth, 3600 x 1800 cells. Nothing is lost.
// Smooth maps (height, relief, climate): every cell is guessed from the cells left of it and above it, and only the miss is kept, in one of several streams chosen by how rough the
// ground is just there: calm places make long runs of zeros, and gzip packs each stream by its own habits. Maps of areas (water level, rock, zone, glacier): runs of equal cells.
export const W = 3600, H = 1800, N = W * H, MONTHS = 12 * 360 * 180, MAGIC = 0x32534142;
export const CUTS = [[1, 3, 6, 10, 16, 24, 36, 52, 76, 110, 160, 240, 400], [1, 2, 3, 4, 6, 8, 11, 15, 20, 28, 40], [1]]; // height, relief, climate
/** roughness up to 1023 -> stream */
export const steps = cuts => { const c = new Uint8Array(1024); for (let g = 0, k = 0; g < 1024; g++) { while (k < cuts.length && g >= cuts[k]) k++; c[g] = k; } return c; };
/** b at o: u32 length of every stream, u32 how many misses did not fit a byte, the streams, those misses (low bytes, high bytes) -> fills out, returns the end */
export function smooth(b, o, cuts, out) {
  const v = new DataView(b.buffer, b.byteOffset), K = cuts.length + 1, p = new Int32Array(K); let q = o + 4 * K + 4; for (let k = 0; k < K; k++) { p[k] = q; q += v.getUint32(o + 4 * k, true); }
  const big = v.getUint32(o + 4 * K, true); let up = new Int32Array(W + 1), row = new Int32Array(W + 1), e = q; const C = steps(cuts), two = out.BYTES_PER_ELEMENT > 1;
  for (let y = 0; y < H; y++) { e = line(b, p, C, up, row, e, big, two ? 255 : 256, two ? 32768 : 0, two ? 65535 : 255); row[W] = row[W - 1]; out.set(W === row.length ? row : row.subarray(0, W), y * W); const t = up; up = row; row = t; }
  return q + 2 * big;
}
/** one row from the row above it. In calm places (all neighbours equal) nothing has to be worked out */
function line(b, p, C, up, row, e, big, wide, low, mask) { // numbers turn over at the ends of their range, as they did when packed
  let u = up[0], l = u, a = u, calm = p[0];
  for (let x = 0; x < W; x++) {
    const r = up[x + 1]; let z;
    if (l === a && u === a && r === u) { z = b[calm++]; if (z === 0) { row[x] = l; continue; } if (z === wide) { z = b[e] | b[e + big] << 8; e++; } l = row[x] = (l + (z >>> 1 ^ -(z & 1)) + low & mask) - low; continue; }
    const f = l - a, h = u - a, d = u - r, g = (f < 0 ? -f : f) + (h < 0 ? -h : h) + (d < 0 ? -d : d), k = C[g > 1023 ? 1023 : g]; z = k ? b[p[k]++] : b[calm++]; if (z === wide) { z = b[e] | b[e + big] << 8; e++; }
    l = row[x] = ((l < u ? (a >= u ? l : a <= l ? u : f + u) : (a >= l ? u : a <= u ? l : f + u)) + (z >>> 1 ^ -(z & 1)) + low & mask) - low; a = u; u = r;
  }
  p[0] = calm; return e;
}
/** b at o: u32 number of runs, u32 bytes of their lengths, the lengths (7 bits a byte), the values (low bytes, then high bytes) */
export function runs(b, o, out) {
  const v = new DataView(b.buffer, b.byteOffset), n = v.getUint32(o, true), m = v.getUint32(o + 4, true), wide = out.BYTES_PER_ELEMENT > 1; let p = o + 8, q = p + m;
  for (let k = 0, i = 0; k < n; k++, q++) { let c = 0, s = 0, x; do { x = b[p++]; c += (x & 127) * 2 ** s; s += 7; } while (x > 127); const w = wide ? (b[q] | b[q + n] << 8) << 16 >> 16 : b[q]; if (w) out.fill(w, i, i + c); i += c; }
  return o + 8 + m + n * (wide ? 2 : 1);
}
/** everything but the list of volcanoes and reefs, whose start is `end`. put(name, map): hears of each whole map in turn and may take it into another form; the array is then used again for the next one */
export function open(b, put = null) {
  if (new DataView(b.buffer, b.byteOffset).getUint32(0, true) !== MAGIC) throw Error('base.bin: old or broken'); const r = {}, old = {}, room = k => { const A = k === 'v' || k === 'level' ? Int16Array : Uint8Array; return r[k] = put && old[A.name]?.fill(0) || new A(N); }, had = k => { if (!put) return; const a = r[k], q = put(k, a); if (q !== a) { r[k] = q; old[a.constructor.name] = a; } }; let o = 4;
  ['v', 'relief', 'kg'].forEach((k, i) => { o = smooth(b, o, CUTS[i], room(k)); had(k); }); for (const k of ['level', 'rock', 'zone', 'glacier']) { o = runs(b, o, room(k)); had(k); }
  const t = r.temp = new Int8Array(MONTHS); for (let i = 0; i < MONTHS; i++) t[i] = b[o + i] + (i % 360 ? t[i - 1] : 0) + (i >= 64800 ? t[i - 64800] - (i % 360 ? t[i - 64801] : 0) : 0); r.end = o + MONTHS; return r;
}
