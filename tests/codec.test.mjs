// The packs are written in C and read in JavaScript: both must get the same whole numbers, bit for bit. Needs a C compiler; without one the comparison is left out.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { unpack } from '../web/src/raster.js'; import { decode, quant } from '../web/src/wavelet.js';
const file = f => fileURLToPath(new URL(f, import.meta.url)), cc = ['cc', 'gcc', 'clang'].find(c => spawnSync(c, ['--version']).status === 0), N = 454;
const MAIN = `#include <stdio.h>
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif
#include "${file('../pipeline/wavelet.c').replaceAll('\\', '/')}"
int main(int c, char **v) {
#ifdef _WIN32 // else Windows takes byte 26 for the end of the data
  _setmode(0, _O_BINARY); _setmode(1, _O_BINARY);
#endif
  int32_t h[2], q[5][3]; static int16_t a[${N * N}]; uint8_t *b; while (fread(h, 4, 2, stdin) == 2) { if (fread(q, 4, 15, stdin) != 15) return 1; if (h[1]) { b = malloc(h[0] + 16); if (fread(b, 1, h[0], stdin) != (size_t)h[0]) return 1; decode_steps(b, h[0], ${N}, q, a); free(b); fwrite(a, 2, ${N * N}, stdout); }
  else { b = malloc(${N * N * 3 + 4096}); if (fread(a, 2, ${N * N}, stdin) != ${N * N}) return 1; int32_t n = encode_steps(a, ${N}, q, b); fwrite(&n, 4, 1, stdout); fwrite(b, 1, n, stdout); free(b); } } return 0; }
`;
const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength), flat = s => bytes(new Int32Array(s.flat()));
test('the C decoder and the JavaScript one agree', { skip: !cc && 'no C compiler here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'codec-')); try {
    writeFileSync(join(dir, 'm.c'), MAIN); const exe = join(dir, 'm.exe'), b = spawnSync(cc, ['-O2', '-w', '-o', exe, join(dir, 'm.c'), '-lm']); assert.equal(b.status, 0, String(b.stderr)); const run = x => { const r = spawnSync(exe, [], { input: x, maxBuffer: 1 << 28 }); assert.equal(r.status, 0); return r.stdout; };
    const S = []; for (const p of ['8_1', '12_1', '4_4', '5_0']) for (const e of unpack(new Uint8Array(readFileSync(file(`../web/assets/packs/${p}.bin`)))).slice(0, 4)) { S.push([e.wave, e.fine ? quant(e.fine[0] * 4) : quant.first]); if (e.fine) { const d = new DataView(e.fine.buffer, e.fine.byteOffset); let o = 4 + 8 * d.getUint16(2, true), q = o + 64; for (let i = 0; i < 16; i++, o += 4) { const u = d.getUint32(o, true), n = u & 0xFFFFFF; if (n && i % 5 === 0) S.push([e.fine.subarray(q, q + n), quant((u >>> 24) * 4)]); q += n; } } }
    const T = S.filter(s => s[1]); assert.ok(T.length > 20); const out = run(Buffer.concat(T.flatMap(([s, q]) => [bytes(new Int32Array([s.length, 1])), flat(q), bytes(s)]))); assert.equal(out.length, T.length * N * N * 2);
    T.forEach(([s, q], k) => { const a = decode(s, N, q), c = new Int16Array(out.buffer.slice(out.byteOffset + k * N * N * 2, out.byteOffset + (k + 1) * N * N * 2)); for (let i = 0; i < a.length; i++) if (a[i] !== c[i]) assert.fail(`stream ${k}, value ${i}: ${a[i]} in JavaScript, ${c[i]} in C`); });
    const x = new Int16Array(N * N); let r = 7; for (let i = 0; i < x.length; i++) { r = Math.imul(r, 1103515245) + 12345 | 0; x[i] = Math.round(3000 * Math.sin(i / 700) + ((r >>> 16) % 200)); } const one = [...Array(5)].map(() => [1, 1, 1]), enc = run(Buffer.concat([bytes(new Int32Array([0, 0])), flat(one), bytes(x)])), back = decode(new Uint8Array(enc.subarray(4)), N, one); assert.deepEqual([...back], [...x], 'steps of one lose nothing');
  } finally { rmSync(dir, { recursive: true, force: true }); } });
