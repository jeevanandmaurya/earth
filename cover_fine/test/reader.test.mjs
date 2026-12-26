// node --test cover_fine/test/reader.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { gunzipSync, crc32 } from 'node:zlib'; import { tiles, decode, CLASSES, N, ONE } from '../reader.js';
const at = p => new URL(p, import.meta.url), read = p => new Uint8Array(readFileSync(at(p))), start = read('../v1/start.bin'), K = CLASSES.length, all = readdirSync(at('../v1/packs')).flatMap(f => tiles(read('../v1/packs/' + f)).map(t => ({ ...t, f })));
const want = JSON.parse(readFileSync(at('crc.json'))), report = JSON.parse(readFileSync(at('../v1/error.json')));
test('every tile gives exactly the numbers the encoder saw', () => {
  assert.equal(all.length, Object.keys(want).length); const ms = [];
  for (const t of all) { assert.equal(t.f, `${t.tx / 3 | 0}_${t.ty / 3 | 0}.bin`); const a = performance.now(), s = decode(t, start); ms.push(performance.now() - a); assert.equal(s.length, N * N * K); assert.equal(crc32(new Uint8Array(s.buffer)), want[t.tx + '_' + t.ty], `tile ${t.tx}_${t.ty}`); }
  ms.sort((a, b) => a - b); console.log(`${all.length} tiles, ms per tile: middle ${ms[ms.length >> 1].toFixed(1)}, 95 % ${ms[ms.length * .95 | 0].toFixed(1)}, slowest ${ms.at(-1).toFixed(1)}`); });
test('close to the exact shares of WorldCover on six tiles', () => {
  const ex = gunzipSync(read('exact.bin.gz')), size = 2 + N * N * K; assert.equal(ex.length % size, 0);
  for (let o = 0; o < ex.length; o += size) { const tx = ex[o], ty = ex[o + 1], s = decode(all.find(t => t.tx === tx && t.ty === ty), start), sum = new Float64Array(K), bias = new Float64Array(K); let land = 0;
    for (let i = 0; i < N * N; i++) { let one = 0; const w = 1 - ex[o + 2 + 7 * N * N + i] / 250; land += w; for (let k = 0; k < K; k++) { const v = s[i * K + k]; one += v; const d = v / ONE - ex[o + 2 + k * N * N + i] / 250; sum[k] += Math.abs(d) * w; bias[k] += d / (N * N); } assert.equal(one, ONE); }
    const mis = sum.reduce((a, b) => a + b) / land * 50; console.log(`tile ${tx}_${ty}: ${mis.toFixed(1)} % of the land in a wrong class; largest shift of the mean of a class over the tile ${Math.max(...bias.map(b => Math.abs(b) * 100)).toFixed(2)} %`);
    assert.ok(mis < 2.5 * report.wrong_place, 'far off'); bias.forEach((b, k) => assert.ok(Math.abs(b) < .005, `mean of ${CLASSES[k]} is off`)); } });
