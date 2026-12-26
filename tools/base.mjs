// The packed base.bin and its plain form, for the scripts in pipeline/ (see pipeline/basefile.py).
//   node tools/base.mjs plain <out> [base.bin]   reads the packed file (also one from before December 2026) and writes the plain maps: height i16, relief u8, climate u8, water level i16, 12 months of temperature i8, rock u8, zone u8, glacier u8, then volcanoes and reefs
//   node tools/base.mjs pack <in> [base.bin]     packs a file of that form
import { readFileSync, writeFileSync } from 'node:fs'; import { gzipSync, gunzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { W, H, N, MONTHS, MAGIC, CUTS, steps, open } from '../web/src/basefile.js';
const u32 = (...a) => new Uint8Array(new Uint32Array(a).buffer), join = a => { const r = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of a) { r.set(x, o); o += x.length; } return r; }, split = a => { const r = new Uint8Array(a.length * 2); a.forEach((v, i) => { r[i] = v & 255; r[i + a.length] = v >> 8 & 255; }); return r; };
function smooth(m, cuts) {
  const K = cuts.length + 1, C = steps(cuts), S = Array.from({ length: K }, () => new Uint8Array(N)), n = new Int32Array(K), big = [], wide = m.BYTES_PER_ELEMENT > 1;
  for (let y = 0, i = 0; y < H; y++) { let u = y ? m[i - W] : 0, l = u, a = u; for (let x = 0; x < W; x++, i++) { const r = y ? (x + 1 < W ? m[i - W + 1] : u) : 0, k = C[Math.min(1023, Math.abs(l - a) + Math.abs(u - a) + Math.abs(u - r))], lo = Math.min(l, u), hi = Math.max(l, u), e = m[i] - (a >= hi ? lo : a <= lo ? hi : l + u - a), d = wide ? e << 16 >> 16 : e << 24 >> 24; let z = (d << 1 ^ d >> 31) & 65535; if (wide && z > 254) { big.push(z); z = 255; } S[k][n[k]++] = z; l = m[i]; a = u; u = r; } }
  return join([u32(...n, big.length), ...S.map((s, k) => s.subarray(0, n[k])), split(big)]);
}
function runs(m) { const L = [], V = []; for (let i = 0; i < N;) { let j = i + 1; while (j < N && m[j] === m[i]) j++; let c = j - i; while (c > 127) { L.push(c & 127 | 128); c = Math.floor(c / 128); } L.push(c); V.push(m[i]); i = j; } return join([u32(V.length, L.length), Uint8Array.from(L), m.BYTES_PER_ELEMENT > 1 ? split(V) : Uint8Array.from(V)]); }
/** plain maps -> packed bytes, not yet zipped */
export function pack(m, rest) { const t = new Uint8Array(MONTHS), T = m.temp; for (let i = 0; i < MONTHS; i++) t[i] = T[i] - (i % 360 ? T[i - 1] : 0) - (i >= 64800 ? T[i - 64800] - (i % 360 ? T[i - 64801] : 0) : 0); return join([u32(MAGIC), smooth(m.v, CUTS[0]), smooth(m.relief, CUTS[1]), smooth(m.kg, CUTS[2]), ...['level', 'rock', 'zone', 'glacier'].map(k => runs(m[k])), t, rest]); }
/** the layout before December 2026: every map as steps from cell to cell along the rows, two bytes in two planes */
function old(b) {
  let o = 0; const sum = a => { for (let i = 0; i < a.length; i++) if (i % W) a[i] += a[i - 1]; return a; }, u8 = () => sum(b.slice(o, o += N)), i16 = () => { const r = new Int16Array(N); for (let i = 0; i < N; i++) r[i] = b[o + i] | b[o + N + i] << 8; o += 2 * N; return sum(r); };
  const m = { v: i16(), relief: u8(), kg: u8(), level: i16(), temp: new Int8Array(b.slice(o, o += MONTHS).buffer) }; for (const k of ['rock', 'zone', 'glacier']) m[k] = b.length > o ? u8() : new Uint8Array(N); m.end = Math.min(o, b.length); return m;
}
export const read = b => new DataView(b.buffer, b.byteOffset).getUint32(0, true) === MAGIC ? open(b) : old(b);
const [, me, how, file, F = fileURLToPath(new URL('../web/assets/base.bin', import.meta.url))] = process.argv; if (me === fileURLToPath(import.meta.url)) {
  if (how === 'plain') { const b = new Uint8Array(gunzipSync(readFileSync(F))), m = read(b), raw = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength); writeFileSync(file, join([raw(m.v), m.relief, m.kg, raw(m.level), raw(m.temp), m.rock, m.zone, m.glacier, b.subarray(m.end)])); }
  else { const b = new Uint8Array(readFileSync(file)); let o = 0; const take = (A, n) => { const r = new A(b.slice(o, o + n * A.BYTES_PER_ELEMENT).buffer); o += r.byteLength; return r; }, m = { v: take(Int16Array, N), relief: take(Uint8Array, N), kg: take(Uint8Array, N), level: take(Int16Array, N), temp: take(Int8Array, MONTHS) }; for (const k of ['rock', 'zone', 'glacier']) m[k] = b.length > o ? take(Uint8Array, N) : new Uint8Array(N); const z = gzipSync(pack(m, b.length > o ? b.subarray(o) : new Uint8Array(8)), { level: 9 }); writeFileSync(F, z); console.log('base.bin', z.length); }
}
